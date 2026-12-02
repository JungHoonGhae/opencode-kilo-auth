import { KILO_API_BASE, KILO_OPENROUTER_BASE } from "./constants.js"

export function getKiloUrlFromToken(defaultUrl: string, token: string): string {
  if (!token) return defaultUrl

  const parts = token.split(":")
  if (parts.length > 1 && parts[0].startsWith("http")) {
    return parts[0]
  }

  return defaultUrl
}

export function isValidKiloToken(token: string): boolean {
  if (!token || typeof token !== "string") return false
  return token.length > 10
}

export function getApiKey(options: { kiloToken?: string; apiKey?: string }): string | undefined {
  return options.kiloToken ?? options.apiKey
}

export function resolveKiloBaseURL(options?: {
  baseURL?: string
  organizationId?: string
  token?: string
}): string {
  const explicitBaseURL =
    typeof options?.baseURL === "string" && options.baseURL.trim() !== ""
      ? options.baseURL.trim().replace(/\/+$/, "")
      : undefined

  const defaultBaseURL = options?.organizationId
    ? `${KILO_API_BASE}/api/organizations/${options.organizationId}`
    : KILO_OPENROUTER_BASE

  const baseURL = explicitBaseURL ?? defaultBaseURL
  return options?.token ? getKiloUrlFromToken(baseURL, options.token) : baseURL
}
