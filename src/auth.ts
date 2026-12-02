import { Credential, Integration } from "@opencode/plugin"
import type { IntegrationOAuthAuthorization } from "@opencode/plugin/promise/integration"
import {
  KILO_API_BASE,
  KILO_DEVICE_AUTH_METHOD_ID,
  POLL_INTERVAL_MS,
  TOKEN_EXPIRATION_MS,
} from "./constants.js"
import { poll } from "./polling.js"
import type { DeviceAuthInitiateResponse, DeviceAuthPollResponse } from "./types.js"

export interface DeviceAuthOptions {
  apiBase?: string
  pollIntervalMs?: number
  fetch?: typeof fetch
  signal?: AbortSignal
}

export async function initiateDeviceAuth(options?: {
  apiBase?: string
  fetch?: typeof fetch
}): Promise<DeviceAuthInitiateResponse> {
  const apiBase = (options?.apiBase ?? KILO_API_BASE).replace(/\/+$/, "")
  const fetchFn = options?.fetch ?? fetch

  const response = await fetchFn(`${apiBase}/api/device-auth/codes`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
  })

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error("Too many pending authorization requests. Please try again later.")
    }
    throw new Error(`Failed to initiate device authorization: ${response.status}`)
  }

  const data = (await response.json()) as Partial<DeviceAuthInitiateResponse>
  if (
    typeof data.code !== "string" ||
    !data.code ||
    typeof data.verificationUrl !== "string" ||
    !data.verificationUrl ||
    typeof data.expiresIn !== "number" ||
    !Number.isFinite(data.expiresIn) ||
    data.expiresIn <= 0
  ) {
    throw new Error("Invalid device authorization response from Kilo Gateway")
  }

  return {
    code: data.code,
    verificationUrl: data.verificationUrl,
    expiresIn: data.expiresIn,
  }
}

export async function pollDeviceAuth(
  code: string,
  options?: {
    apiBase?: string
    fetch?: typeof fetch
  },
): Promise<DeviceAuthPollResponse> {
  const apiBase = (options?.apiBase ?? KILO_API_BASE).replace(/\/+$/, "")
  const fetchFn = options?.fetch ?? fetch

  const response = await fetchFn(`${apiBase}/api/device-auth/codes/${encodeURIComponent(code)}`)

  if (response.status === 202) {
    return { status: "pending" }
  }

  if (response.status === 403) {
    return { status: "denied" }
  }

  if (response.status === 410) {
    return { status: "expired" }
  }

  if (!response.ok) {
    throw new Error(`Failed to poll device authorization: ${response.status}`)
  }

  const data = (await response.json()) as DeviceAuthPollResponse
  return data
}

export async function authenticateWithDeviceAuth(
  options?: DeviceAuthOptions,
): Promise<IntegrationOAuthAuthorization> {
  const apiBase = options?.apiBase ?? KILO_API_BASE
  const pollIntervalMs = options?.pollIntervalMs ?? POLL_INTERVAL_MS
  const fetchFn = options?.fetch ?? fetch

  const authData = await initiateDeviceAuth({ apiBase, fetch: fetchFn })
  const { code, verificationUrl, expiresIn } = authData
  const expiresAt = Date.now() + expiresIn * 1000
  const maxAttempts = Math.max(1, Math.ceil((expiresIn * 1000) / pollIntervalMs))

  const callback = poll<DeviceAuthPollResponse>({
    interval: pollIntervalMs,
    maxAttempts,
    signal: options?.signal,
    pollFn: async () => {
      const pollResult = await pollDeviceAuth(code, { apiBase, fetch: fetchFn })

      if (pollResult.status === "approved") {
        return {
          continue: false,
          data: pollResult,
        }
      }

      if (pollResult.status === "denied") {
        return {
          continue: false,
          error: new Error("Authorization denied by user"),
        }
      }

      if (pollResult.status === "expired") {
        return {
          continue: false,
          error: new Error("Authorization code expired"),
        }
      }

      return {
        continue: true,
      }
    },
  }).then((result): Credential.OAuth => {
    if (!result.token) {
      throw new Error("Kilo Gateway authorization completed without a token")
    }

    return Credential.OAuth.make({
      type: "oauth",
      methodID: Integration.MethodID.make(KILO_DEVICE_AUTH_METHOD_ID),
      refresh: result.token,
      access: result.token,
      expires: Date.now() + TOKEN_EXPIRATION_MS,
      ...(result.userEmail ? { metadata: { email: result.userEmail } } : {}),
    })
  })

  // Prevent spurious Node unhandledRejection if caller inspects url/instructions before awaiting callback
  callback.catch(() => {})

  return {
    mode: "auto",
    url: verificationUrl,
    instructions: `Open ${verificationUrl} and enter code: ${code}`,
    expiresAt,
    callback,
  }
}
