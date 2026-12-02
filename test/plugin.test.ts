import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Credential, Integration, Model, Provider, type Plugin } from "@opencode/plugin"
import type {
  IntegrationEditor,
  IntegrationMethod,
  IntegrationMethodRegistration,
  IntegrationOAuthMethodRegistration,
} from "@opencode/plugin/promise/integration"
import type { ProviderEditor, ProviderRecord } from "@opencode/plugin/promise/provider"
import { Schema } from "effect"
import DefaultPlugin, { createKiloPlugin, KiloGatewayPlugin } from "../src/index.js"
import {
  HEADER_ORGANIZATIONID,
  KILO_API_BASE,
  KILO_DEVICE_AUTH_METHOD_ID,
  KILO_ENV_VAR,
  KILO_OPENCODE_PACKAGE,
  KILO_OPENROUTER_BASE,
  KILO_PLUGIN_ID,
  KILO_PROVIDER_ID,
  KILO_PROVIDER_NAME,
  KILO_REFERER,
  KILO_TITLE,
} from "../src/constants.js"

const decodeProviderInfo = Schema.decodeUnknownSync(Provider.Info)
const decodeModelInfo = Schema.decodeUnknownSync(Model.Info)

interface MockEvent {
  type: "credential.switched" | "credential.updated"
  data: {
    integrationID: string
    credentialID?: string | null
  }
}

function createMockHost(initial?: {
  options?: Record<string, unknown>
  activeConnection?: { type: "credential"; id: string; label: string; method: "oauth" | "key" }
  resolvedCredential?: Credential.Value
  existingProviders?: ProviderRecord[]
}) {
  let activeConnection = initial?.activeConnection
  let resolvedCredential = initial?.resolvedCredential

  const integrations = new Map<string, { id: string; name: string }>()
  const integrationMethods = new Map<string, IntegrationMethodRegistration[]>()
  const providerTransforms: Array<(editor: ProviderEditor) => void> = []
  let providerRecords = new Map<string, ProviderRecord>(
    (initial?.existingProviders ?? []).map((record) => [record.provider.id, record]),
  )
  let providerReloadCount = 0

  const eventWaiters: Array<(event: MockEvent | null) => void> = []
  const queuedEvents: MockEvent[] = []
  let eventStreamAborted = false

  const emitEvent = (event: MockEvent) => {
    const waiter = eventWaiters.shift()
    if (waiter) {
      waiter(event)
    } else {
      queuedEvents.push(event)
    }
  }

  const runProviderTransforms = () => {
    const working = new Map<string, ProviderRecord>(
      (initial?.existingProviders ?? []).map((record) => [
        record.provider.id,
        {
          provider: structuredClone(record.provider),
          models: new Map(record.models),
          sourceConnection: record.sourceConnection,
        },
      ]),
    )

    const editor: ProviderEditor = {
      list: () => Array.from(working.values()),
      get: (id) => working.get(id),
      add: ({ info, models, sourceConnection }) => {
        working.set(info.id, {
          provider: decodeProviderInfo(info),
          models: new Map(models.map((m) => [m.id, decodeModelInfo(m)])),
          sourceConnection,
        })
      },
      update: (id, update) => {
        const record = working.get(id)
        if (!record) return
        const copy = structuredClone(record.provider) as Parameters<typeof update>[0]
        update(copy)
        working.set(id, { ...record, provider: decodeProviderInfo(copy) })
      },
      remove: (id) => {
        working.delete(id)
      },
      models: {
        set: (id, models) => {
          const record = working.get(id)
          if (!record) return
          working.set(id, {
            ...record,
            models: new Map(models.map((m) => [m.id, decodeModelInfo(m)])),
          })
        },
        update: (providerID, modelID, update) => {
          const record = working.get(providerID)
          const existing = record?.models.get(modelID)
          if (!record || !existing) return
          const copy = structuredClone(existing) as Parameters<typeof update>[0]
          update(copy)
          const nextModels = new Map(record.models)
          nextModels.set(modelID, decodeModelInfo(copy))
          working.set(providerID, { ...record, models: nextModels })
        },
        remove: (providerID, modelID) => {
          const record = working.get(providerID)
          if (!record) return
          const nextModels = new Map(record.models)
          nextModels.delete(modelID)
          working.set(providerID, { ...record, models: nextModels })
        },
      },
    }

    for (const transform of providerTransforms) {
      transform(editor)
    }

    providerRecords = working
  }

  const integrationEditor: IntegrationEditor = {
    list: () => Array.from(integrations.values()),
    get: (id) => integrations.get(id),
    update: (id, update) => {
      const current = integrations.get(id) ?? { id, name: id }
      update(current)
      integrations.set(id, current)
    },
    remove: (id) => {
      integrations.delete(id)
      integrationMethods.delete(id)
    },
    method: {
      list: (id) => (integrationMethods.get(id) ?? []).map((entry) => entry.method),
      update: (input) => {
        const list = integrationMethods.get(input.integrationID) ?? []
        const filtered = list.filter((entry) => {
          if (entry.method.type !== input.method.type) return true
          if ("id" in entry.method && "id" in input.method) {
            return entry.method.id !== input.method.id
          }
          return false
        })
        filtered.push(input)
        integrationMethods.set(input.integrationID, filtered)
      },
      remove: (id, method: IntegrationMethod) => {
        const list = integrationMethods.get(id) ?? []
        integrationMethods.set(
          id,
          list.filter((entry) => entry.method.type !== method.type),
        )
      },
    },
  }

  const ctx = {
    options: initial?.options ?? {},
    integration: {
      transform: async (cb: (editor: IntegrationEditor) => void) => {
        cb(integrationEditor)
        return { dispose: async () => {} }
      },
      reload: async () => {},
      connection: {
        active: async (integrationID: string) =>
          integrationID === KILO_PROVIDER_ID ? activeConnection : undefined,
        resolve: async () => resolvedCredential,
        status: async () => {},
      },
    },
    provider: {
      transform: async (cb: (editor: ProviderEditor) => void) => {
        providerTransforms.push(cb)
        runProviderTransforms()
        return { dispose: async () => {} }
      },
      reload: async () => {
        providerReloadCount++
        runProviderTransforms()
      },
    },
    event: {
      subscribe: (opts?: { signal?: AbortSignal }) => {
        opts?.signal?.addEventListener(
          "abort",
          () => {
            eventStreamAborted = true
            while (eventWaiters.length > 0) {
              eventWaiters.shift()?.(null)
            }
          },
          { once: true },
        )

        return {
          async *[Symbol.asyncIterator]() {
            while (!opts?.signal?.aborted) {
              if (queuedEvents.length > 0) {
                yield queuedEvents.shift()!
                continue
              }
              const next = await new Promise<MockEvent | null>((resolve) => {
                eventWaiters.push(resolve)
              })
              if (!next) break
              yield next
            }
          },
        }
      },
    },
  } as unknown as Plugin.Context

  return {
    ctx,
    getIntegration: (id: string) => integrations.get(id),
    getMethods: (id: string) => integrationMethods.get(id) ?? [],
    getProvider: (id: string) => providerRecords.get(id),
    getReloadCount: () => providerReloadCount,
    isEventStreamAborted: () => eventStreamAborted,
    setConnection: (
      connection: typeof activeConnection,
      credential: Credential.Value | undefined,
    ) => {
      activeConnection = connection
      resolvedCredential = credential
    },
    emitEvent,
  }
}

describe("KiloGatewayPlugin (OpenCode v2)", () => {
  it("exports a valid Plugin.define entrypoint as default and named export", () => {
    assert.equal(DefaultPlugin, KiloGatewayPlugin)
    assert.equal(KiloGatewayPlugin.id, KILO_PLUGIN_ID)
    assert.equal(typeof KiloGatewayPlugin.setup, "function")
  })

  it("registers integration auth methods and replaces stale models with live Kilo API catalog", async () => {
    const staleModel = Model.Info.default(Provider.ID.make(KILO_PROVIDER_ID), Model.ID.make("stale/old-model"))
    const host = createMockHost({
      existingProviders: [
        {
          provider: {
            ...Provider.Info.empty(Provider.ID.make(KILO_PROVIDER_ID)),
            name: "Kilo (models.dev)",
            package: "@opencode/ai/providers/openai-compatible",
          },
          models: new Map([[staleModel.id, staleModel]]),
        },
      ],
    })

    const plugin = createKiloPlugin({
      refreshIntervalMs: 0,
      fetch: async () =>
        new Response(
          JSON.stringify({
            data: [
              {
                id: "kilo-auto/free",
                name: "Auto Free",
                context_length: 256_000,
                pricing: { prompt: "0", completion: "0" },
                architecture: { input_modalities: ["text"], output_modalities: ["text"] },
                supported_parameters: ["tools", "temperature"],
              },
              {
                id: "nvidia/nemotron-3.5-super-vl:free",
                name: "NVIDIA: Nemotron 3.5 Super VL (free)",
                context_length: 1_000_000,
                pricing: { prompt: "0", completion: "0" },
                architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] },
                supported_parameters: ["tools", "reasoning"],
              },
            ],
          }),
          { status: 200 },
        ),
    })

    const cleanup = await plugin.setup(host.ctx)
    assert.equal(typeof cleanup, "function")

    // Integration methods
    assert.equal(host.getIntegration(KILO_PROVIDER_ID)?.name, KILO_PROVIDER_NAME)
    const methods = host.getMethods(KILO_PROVIDER_ID)
    const oauthMethod = methods.find(
      (m): m is IntegrationOAuthMethodRegistration => m.method.type === "oauth",
    )
    assert.ok(oauthMethod)
    assert.equal(oauthMethod.method.id, KILO_DEVICE_AUTH_METHOD_ID)
    assert.ok(methods.some((m) => m.method.type === "key"))
    assert.ok(
      methods.some((m) => m.method.type === "env" && m.method.names.includes(KILO_ENV_VAR)),
    )

    // OAuth refresh & label helpers
    const validCred = Credential.OAuth.make({
      type: "oauth",
      methodID: Integration.MethodID.make(KILO_DEVICE_AUTH_METHOD_ID),
      access: "tok",
      refresh: "tok",
      expires: Date.now() + 60_000,
      metadata: { email: "alice@kilo.ai" },
    })
    assert.equal(await oauthMethod.refresh?.(validCred), validCred)
    assert.equal(oauthMethod.label?.(validCred), "alice@kilo.ai")

    const expiredCred = Credential.OAuth.make({
      type: "oauth",
      methodID: Integration.MethodID.make(KILO_DEVICE_AUTH_METHOD_ID),
      access: "tok",
      refresh: "tok",
      expires: Date.now() - 1_000,
    })
    await assert.rejects(() => oauthMethod.refresh!(expiredCred), /expired/)

    // Provider registration & live model catalog
    const record = host.getProvider(KILO_PROVIDER_ID)
    assert.ok(record)
    assert.equal(record.provider.name, KILO_PROVIDER_NAME)
    assert.equal(record.provider.activation, "enabled")
    assert.equal(record.provider.package, KILO_OPENCODE_PACKAGE)
    assert.equal(record.provider.integrationID, KILO_PROVIDER_ID)
    assert.equal(record.provider.settings?.baseURL, KILO_OPENROUTER_BASE)
    assert.equal(record.provider.settings?.apiKey, false)
    assert.equal(record.provider.headers?.["HTTP-Referer"], KILO_REFERER)
    assert.equal(record.provider.headers?.["X-Title"], KILO_TITLE)

    // Stale model replaced by live Kilo API models
    assert.equal(record.models.has("stale/old-model"), false)
    assert.equal(record.models.has("kilo-auto/free"), true)
    assert.equal(record.models.has("nvidia/nemotron-3.5-super-vl:free"), true)

    await cleanup?.()
    assert.equal(host.isEventStreamAborted(), true)
  })

  it("preserves existing catalog models when live Kilo API is unreachable", async () => {
    const fallbackModel = Model.Info.default(
      Provider.ID.make(KILO_PROVIDER_ID),
      Model.ID.make("fallback/model"),
    )
    const host = createMockHost({
      existingProviders: [
        {
          provider: {
            ...Provider.Info.empty(Provider.ID.make(KILO_PROVIDER_ID)),
            settings: { apiKey: "user-config-key" },
          },
          models: new Map([[fallbackModel.id, fallbackModel]]),
        },
      ],
    })

    const plugin = createKiloPlugin({
      refreshIntervalMs: 0,
      fetch: async () => {
        throw new Error("offline")
      },
    })

    const cleanup = await plugin.setup(host.ctx)
    const record = host.getProvider(KILO_PROVIDER_ID)
    assert.ok(record)
    assert.equal(record.models.has("fallback/model"), true)
    assert.equal(record.provider.settings?.apiKey, "user-config-key")

    await cleanup?.()
  })

  it("reloads provider with organization baseURL and refreshed catalog on credential switch", async () => {
    const fetchedUrls: string[] = []
    const host = createMockHost()

    const plugin = createKiloPlugin({
      refreshIntervalMs: 0,
      fetch: async (input) => {
        const url = String(input)
        fetchedUrls.push(url)
        const isOrg = url.includes("/api/organizations/org-42")
        return new Response(
          JSON.stringify({
            data: [
              {
                id: isOrg ? "org/private-model" : "kilo-auto/free",
                name: isOrg ? "Org Private Model" : "Auto Free",
                context_length: 128_000,
              },
            ],
          }),
          { status: 200 },
        )
      },
    })

    const cleanup = await plugin.setup(host.ctx)
    assert.equal(host.getProvider(KILO_PROVIDER_ID)?.provider.settings?.apiKey, false)
    assert.equal(host.getProvider(KILO_PROVIDER_ID)?.models.has("kilo-auto/free"), true)

    // Switch to authenticated OAuth credential with org accountId
    host.setConnection(
      {
        type: "credential",
        id: "cred_1",
        label: "Org User",
        method: "oauth",
      },
      Credential.OAuth.make({
        type: "oauth",
        methodID: Integration.MethodID.make(KILO_DEVICE_AUTH_METHOD_ID),
        access: "kilo-org-token",
        refresh: "kilo-org-token",
        expires: Date.now() + 60_000,
        metadata: { accountId: "org-42" },
      }),
    )

    // Ignore unrelated integration event
    host.emitEvent({ type: "credential.switched", data: { integrationID: "openai" } })
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(host.getReloadCount(), 0)

    // Emit kilo credential switch
    host.emitEvent({ type: "credential.switched", data: { integrationID: KILO_PROVIDER_ID } })
    await new Promise((r) => setTimeout(r, 30))

    assert.equal(host.getReloadCount(), 1)
    const updated = host.getProvider(KILO_PROVIDER_ID)
    assert.ok(updated)
    assert.equal(updated.provider.settings?.baseURL, `${KILO_API_BASE}/api/organizations/org-42`)
    assert.equal("apiKey" in (updated.provider.settings ?? {}), false)
    assert.equal(updated.provider.headers?.[HEADER_ORGANIZATIONID], "org-42")
    assert.equal(updated.models.has("org/private-model"), true)
    assert.equal(fetchedUrls[1], `${KILO_API_BASE}/api/organizations/org-42/models`)

    await cleanup?.()
  })
})
