import { Integration, Plugin, Provider, type Credential, type Model } from "@opencode/plugin"
import { authenticateWithDeviceAuth } from "./auth.js"
import {
  HEADER_ORGANIZATIONID,
  KILO_DEVICE_AUTH_METHOD_ID,
  KILO_ENV_VAR,
  KILO_OPENCODE_PACKAGE,
  KILO_PLUGIN_ID,
  KILO_PROVIDER_ID,
  KILO_PROVIDER_NAME,
  KILO_REFERER,
  KILO_TITLE,
  MODELS_REFRESH_INTERVAL_MS,
} from "./constants.js"
import { fetchKiloModelCatalog } from "./models.js"
import { resolveKiloBaseURL } from "./provider.js"
import type { KiloPluginOptions } from "./types.js"

interface KiloConnectionState {
  hasConnection: boolean
  token?: string
  organizationId?: string
  baseURL: string
  models: Model.Info[]
  modelsFingerprint: string
}

export interface KiloPluginDependencies {
  fetch?: typeof fetch
  pollIntervalMs?: number
  refreshIntervalMs?: number
  apiBase?: string
}

function readPluginOptions(raw: Record<string, unknown>): KiloPluginOptions {
  const baseURL =
    typeof raw.baseURL === "string" && raw.baseURL.trim() !== ""
      ? raw.baseURL.trim().replace(/\/+$/, "")
      : undefined
  const organizationId =
    typeof raw.organizationId === "string" && raw.organizationId.trim() !== ""
      ? raw.organizationId.trim()
      : undefined
  const refreshIntervalMs =
    typeof raw.refreshIntervalMs === "number" &&
    Number.isFinite(raw.refreshIntervalMs) &&
    raw.refreshIntervalMs >= 0
      ? raw.refreshIntervalMs
      : undefined

  return { baseURL, organizationId, refreshIntervalMs }
}

function readStringMetadata(
  metadata: Readonly<Record<string, unknown>> | undefined,
  keys: readonly string[],
): string | undefined {
  if (!metadata) return undefined
  for (const key of keys) {
    const value = metadata[key]
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim()
    }
  }
  return undefined
}

function extractCredentialDetails(credential: Credential.Value | undefined): {
  token?: string
  organizationId?: string
} {
  if (!credential) return {}

  if (credential.type === "oauth") {
    return {
      token: credential.access,
      organizationId: readStringMetadata(credential.metadata, ["accountId", "organizationId"]),
    }
  }

  if (credential.type === "key") {
    return {
      token: credential.key,
      organizationId: readStringMetadata(credential.metadata, ["accountId", "organizationId"]),
    }
  }

  return {}
}

function fingerprintModels(models: readonly Model.Info[]): string {
  return models
    .map((model) => `${model.id}:${model.name}:${model.limit.context}:${model.limit.output}`)
    .join("|")
}

export function createKiloPlugin(deps: KiloPluginDependencies = {}): Plugin.Plugin {
  return Plugin.define({
    id: KILO_PLUGIN_ID,
    async setup(ctx) {
      const options = readPluginOptions(ctx.options)
      const controller = new AbortController()
      const refreshIntervalMs =
        deps.refreshIntervalMs ?? options.refreshIntervalMs ?? MODELS_REFRESH_INTERVAL_MS

      const resolveConnectionState = async (): Promise<
        Omit<KiloConnectionState, "models" | "modelsFingerprint">
      > => {
        try {
          const connection = await ctx.integration.connection.active(KILO_PROVIDER_ID)
          const credential = connection
            ? await ctx.integration.connection.resolve(connection).catch((error: unknown) => {
                console.error("Failed to resolve Kilo Gateway credential:", error)
                return undefined
              })
            : undefined

          const { token, organizationId: credentialOrgId } = extractCredentialDetails(credential)
          const organizationId = credentialOrgId ?? options.organizationId
          const baseURL = resolveKiloBaseURL({
            baseURL: options.baseURL,
            organizationId,
            token,
          })

          return {
            hasConnection: connection !== undefined,
            token,
            organizationId,
            baseURL,
          }
        } catch (error: unknown) {
          console.error("Failed to inspect active Kilo Gateway connection:", error)
          return {
            hasConnection: false,
            organizationId: options.organizationId,
            baseURL: resolveKiloBaseURL({
              baseURL: options.baseURL,
              organizationId: options.organizationId,
            }),
          }
        }
      }

      const loadModels = async (
        connectionState: Omit<KiloConnectionState, "models" | "modelsFingerprint">,
      ): Promise<Model.Info[]> => {
        return fetchKiloModelCatalog({
          kiloToken: connectionState.token,
          kiloOrganizationId: connectionState.organizationId,
          baseURL: connectionState.baseURL,
          fetch: deps.fetch,
        })
      }

      await ctx.integration.transform((editor) => {
        editor.update(KILO_PROVIDER_ID, (integration) => {
          integration.name = KILO_PROVIDER_NAME
        })

        editor.method.update({
          integrationID: KILO_PROVIDER_ID,
          method: {
            id: KILO_DEVICE_AUTH_METHOD_ID,
            type: "oauth",
            label: "Kilo Gateway (Device Authorization)",
          },
          authorize: async () =>
            authenticateWithDeviceAuth({
              apiBase: deps.apiBase,
              pollIntervalMs: deps.pollIntervalMs,
              fetch: deps.fetch,
              signal: controller.signal,
            }),
          refresh: async (credential) => {
            if (credential.expires > 0 && credential.expires <= Date.now()) {
              throw new Error("Kilo Gateway token expired. Please sign in again.")
            }
            return credential
          },
          label: (credential) => readStringMetadata(credential.metadata, ["email"]),
        })

        editor.method.update({
          integrationID: KILO_PROVIDER_ID,
          method: {
            type: "key",
            label: "Kilo Gateway (API Key)",
          },
        })

        editor.method.update({
          integrationID: KILO_PROVIDER_ID,
          method: {
            type: "env",
            names: [KILO_ENV_VAR],
          },
        })
      })

      const initialConnection = await resolveConnectionState()
      const initialModels = await loadModels(initialConnection)

      const state: KiloConnectionState = {
        ...initialConnection,
        models: initialModels,
        modelsFingerprint: fingerprintModels(initialModels),
      }

      const providerID = Provider.ID.make(KILO_PROVIDER_ID)
      const integrationID = Integration.ID.make(KILO_PROVIDER_ID)

      await ctx.provider.transform((editor) => {
        const existing = editor.get(KILO_PROVIDER_ID)
        const baseInfo = existing?.provider ?? Provider.Info.empty(providerID)
        const existingSettings = baseInfo.settings ?? {}
        const hasConfiguredApiKey =
          typeof existingSettings.apiKey === "string" && existingSettings.apiKey.trim() !== ""
        const { apiKey: existingApiKey, ...restSettings } = existingSettings

        const settings: Provider.Settings = {
          ...restSettings,
          baseURL: state.baseURL,
          ...(state.hasConnection
            ? {}
            : hasConfiguredApiKey
              ? { apiKey: existingApiKey }
              : { apiKey: false }),
        }

        const headers: Record<string, string> = {
          ...baseInfo.headers,
          "HTTP-Referer": KILO_REFERER,
          "X-Title": KILO_TITLE,
          ...(state.organizationId ? { [HEADER_ORGANIZATIONID]: state.organizationId } : {}),
        }

        const info: Provider.Info = {
          ...baseInfo,
          id: providerID,
          integrationID,
          name: KILO_PROVIDER_NAME,
          activation: "enabled",
          package: KILO_OPENCODE_PACKAGE,
          settings,
          headers,
        }

        const models =
          state.models.length > 0
            ? state.models
            : existing
              ? Array.from(existing.models.values())
              : []

        editor.add({ info, models })
      })

      let refreshInFlight: Promise<void> | undefined

      const refresh = async (): Promise<void> => {
        if (controller.signal.aborted) return
        if (refreshInFlight) return refreshInFlight

        refreshInFlight = (async () => {
          const nextConnection = await resolveConnectionState()
          const nextModels = await loadModels(nextConnection)
          if (controller.signal.aborted) return

          const connectionChanged =
            nextConnection.hasConnection !== state.hasConnection ||
            nextConnection.baseURL !== state.baseURL ||
            nextConnection.organizationId !== state.organizationId

          const effectiveModels =
            nextModels.length > 0 ? nextModels : connectionChanged ? [] : state.models
          const nextFingerprint = fingerprintModels(effectiveModels)
          const modelsChanged = nextFingerprint !== state.modelsFingerprint

          state.hasConnection = nextConnection.hasConnection
          state.token = nextConnection.token
          state.organizationId = nextConnection.organizationId
          state.baseURL = nextConnection.baseURL
          state.models = effectiveModels
          state.modelsFingerprint = nextFingerprint

          if (connectionChanged || modelsChanged) {
            await ctx.provider.reload()
          }
        })()
          .catch((error: unknown) => {
            console.error("Failed to refresh Kilo Gateway catalog:", error)
          })
          .finally(() => {
            refreshInFlight = undefined
          })

        return refreshInFlight
      }

      void (async () => {
        try {
          for await (const event of ctx.event.subscribe({
            types: ["credential.switched", "credential.updated"],
            signal: controller.signal,
          })) {
            if (event.data.integrationID === KILO_PROVIDER_ID) {
              await refresh()
            }
          }
        } catch (error: unknown) {
          if (!controller.signal.aborted) {
            console.error("Kilo Gateway event subscription ended unexpectedly:", error)
          }
        }
      })()

      let timer: ReturnType<typeof setInterval> | undefined
      if (refreshIntervalMs > 0) {
        timer = setInterval(() => {
          void refresh()
        }, refreshIntervalMs)
        timer.unref?.()
      }

      return () => {
        controller.abort()
        if (timer) {
          clearInterval(timer)
        }
      }
    },
  })
}

export const KiloGatewayPlugin: Plugin.Plugin = createKiloPlugin()

export default KiloGatewayPlugin
