import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Model } from "@opencode/plugin"
import { Schema } from "effect"
import { KILO_API_BASE, KILO_OPENROUTER_BASE, KILO_PROVIDER_ID } from "../src/constants.js"
import { fetchKiloModelCatalog, fetchKiloModels, transformToOpenCodeModel } from "../src/models.js"

const decodeModelInfo = Schema.decodeUnknownSync(Model.Info)

describe("models", () => {
  it("transforms paid OpenRouter/Kilo model into valid OpenCode v2 Model.Info", () => {
    const transformed = transformToOpenCodeModel({
      id: "anthropic/claude-sonnet-5.5",
      name: "Anthropic: Claude Sonnet 5.5",
      created: 1790618686,
      context_length: 1_000_000,
      top_provider: {
        context_length: 1_000_000,
        max_completion_tokens: 128_000,
      },
      pricing: {
        prompt: "0.000002",
        completion: "0.00001",
        input_cache_read: "0.0000001",
        input_cache_write: "0.0000025",
      },
      architecture: {
        input_modalities: ["text", "image", "file", "pdf"],
        output_modalities: ["text"],
      },
      supported_parameters: ["tools", "temperature", "reasoning"],
    })

    // Validate against real @opencode/schema Model.Info
    const validated = decodeModelInfo(transformed)
    assert.equal(validated.id, "anthropic/claude-sonnet-5.5")
    assert.equal(validated.modelID, "anthropic/claude-sonnet-5.5")
    assert.equal(validated.providerID, KILO_PROVIDER_ID)
    assert.equal(validated.family, "claude")
    assert.equal(validated.capabilities.tools, true)
    assert.equal(validated.capabilities.temperature, true)
    assert.deepEqual(validated.capabilities.input, ["text", "image", "pdf"])
    assert.deepEqual(validated.capabilities.output, ["text"])
    assert.equal(validated.limit.context, 1_000_000)
    assert.equal(validated.limit.output, 128_000)
    assert.equal(validated.time.released, 1790618686 * 1000)
    assert.equal(validated.cost.length, 1)
    assert.equal(validated.cost[0]?.input, 2)
    assert.equal(validated.cost[0]?.output, 10)
    assert.equal(validated.cost[0]?.cache.read, 0.1)
    assert.equal(validated.cost[0]?.cache.write, 2.5)
  })

  it("handles free models and negative dynamic pricing sentinels cleanly", () => {
    const freeModel = transformToOpenCodeModel({
      id: "kilo-auto/free",
      name: "Auto Free",
      context_length: 256_000,
      pricing: { prompt: "0", completion: "0" },
      architecture: { input_modalities: ["text"], output_modalities: ["text"] },
      supported_parameters: ["tools"],
    })
    assert.equal(freeModel.family, "kilo-auto")
    assert.equal(freeModel.cost.length, 1)
    assert.equal(freeModel.cost[0]?.input, 0)
    assert.equal(freeModel.cost[0]?.output, 0)

    const dynamicModel = transformToOpenCodeModel({
      id: "kilo-auto/efficient",
      name: "Auto Efficient",
      context_length: 1_000_000,
      pricing: { prompt: "-1", completion: "-1" },
      supported_parameters: ["tools", "temperature"],
    })
    const validated = decodeModelInfo(dynamicModel)
    assert.equal(validated.cost.length, 0)
    assert.equal(validated.family, "kilo-auto")
  })

  it("fetches live models, filters image-output models, and sends bearer token when provided", async () => {
    const requests: Array<{ url: string; auth: string | null }> = []
    const mockFetch: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers)
      requests.push({ url: String(input), auth: headers.get("Authorization") })
      return new Response(
        JSON.stringify({
          data: [
            {
              id: "kilo-auto/free",
              name: "Auto Free",
              context_length: 256_000,
              architecture: { input_modalities: ["text"], output_modalities: ["text"] },
              supported_parameters: ["tools"],
            },
            {
              id: "kilo-auto/free",
              name: "Duplicate Auto Free",
              context_length: 256_000,
            },
            {
              id: "black-forest-labs/flux-pro",
              name: "Flux Pro",
              context_length: 4096,
              architecture: { input_modalities: ["text"], output_modalities: ["image"] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )
    }

    const catalog = await fetchKiloModelCatalog({
      kiloToken: "kilo-test-token",
      fetch: mockFetch,
    })

    assert.equal(requests.length, 1)
    assert.equal(requests[0]?.url, `${KILO_OPENROUTER_BASE}/models`)
    assert.equal(requests[0]?.auth, "Bearer kilo-test-token")
    assert.equal(catalog.length, 1)
    assert.equal(catalog[0]?.id, "kilo-auto/free")

    const byId = await fetchKiloModels({
      kiloOrganizationId: "org_123",
      fetch: mockFetch,
    })
    assert.equal(requests[1]?.url, `${KILO_API_BASE}/api/organizations/org_123/models`)
    assert.equal(byId["kilo-auto/free"]?.name, "Auto Free")
  })

  it("degrades gracefully to empty list on HTTP, network, or schema errors", async () => {
    const httpError = await fetchKiloModelCatalog({
      fetch: async () => new Response("server error", { status: 503, statusText: "Unavailable" }),
    })
    assert.deepEqual(httpError, [])

    const invalidPayload = await fetchKiloModelCatalog({
      fetch: async () => new Response(JSON.stringify({ wrong: true }), { status: 200 }),
    })
    assert.deepEqual(invalidPayload, [])

    const networkError = await fetchKiloModelCatalog({
      fetch: async () => {
        throw new Error("ECONNREFUSED")
      },
    })
    assert.deepEqual(networkError, [])
  })
})
