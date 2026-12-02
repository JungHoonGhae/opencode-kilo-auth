import { Model, Provider } from "@opencode/plugin"
import { z } from "zod"
import {
  CONTENT_TYPE,
  KILO_PROVIDER_ID,
  MODELS_FETCH_TIMEOUT_MS,
  USER_AGENT,
} from "./constants.js"
import { resolveKiloBaseURL } from "./provider.js"
import type { FetchKiloModelsOptions } from "./types.js"

const openRouterArchitectureSchema = z.object({
  input_modalities: z.array(z.string()).nullish(),
  output_modalities: z.array(z.string()).nullish(),
  tokenizer: z.string().nullish(),
})

const openRouterPricingSchema = z.object({
  prompt: z.string().nullish(),
  completion: z.string().nullish(),
  input_cache_write: z.string().nullish(),
  input_cache_read: z.string().nullish(),
})

const openRouterModelSchema = z.object({
  id: z.string(),
  name: z.string(),
  created: z.number().optional(),
  description: z.string().optional(),
  context_length: z.number(),
  max_completion_tokens: z.number().nullish(),
  pricing: openRouterPricingSchema.optional(),
  architecture: openRouterArchitectureSchema.optional(),
  top_provider: z
    .object({
      context_length: z.number().nullish(),
      max_completion_tokens: z.number().nullish(),
    })
    .optional(),
  supported_parameters: z.array(z.string()).optional(),
})

const openRouterModelsResponseSchema = z.object({
  data: z.array(openRouterModelSchema),
})

export type OpenRouterModel = z.infer<typeof openRouterModelSchema>

function parseApiPricePerMillion(price: string | null | undefined): number | undefined {
  if (!price) return undefined
  const parsed = Number.parseFloat(price)
  if (!Number.isFinite(parsed) || parsed < 0) return undefined
  return Math.round(parsed * 1_000_000 * 1e6) / 1e6
}

function buildModelCost(pricing: OpenRouterModel["pricing"]): Model.Cost[] {
  const input = parseApiPricePerMillion(pricing?.prompt)
  const output = parseApiPricePerMillion(pricing?.completion)
  if (input === undefined || output === undefined) {
    return []
  }

  const cacheRead = parseApiPricePerMillion(pricing?.input_cache_read) ?? 0
  const cacheWrite = parseApiPricePerMillion(pricing?.input_cache_write) ?? 0

  return [
    Model.Cost.make({
      input: Model.Cost.fields.input.make(input),
      output: Model.Cost.fields.output.make(output),
      cache: {
        read: Model.Cost.fields.cache.fields.read.make(cacheRead),
        write: Model.Cost.fields.cache.fields.write.make(cacheWrite),
      },
    }),
  ]
}

export function transformToOpenCodeModel(
  model: OpenRouterModel,
  providerID: Provider.ID = Provider.ID.make(KILO_PROVIDER_ID),
): Model.Info {
  const inputModalities = model.architecture?.input_modalities ?? []
  const outputModalities = model.architecture?.output_modalities ?? []
  const supportedParameters = model.supported_parameters ?? []

  const supportsTools = supportedParameters.includes("tools")
  const supportsTemperature = supportedParameters.includes("temperature")

  const contextLength = Math.max(
    1,
    Math.trunc(model.top_provider?.context_length || model.context_length || 128_000),
  )
  const maxOutputTokens = Math.max(
    1,
    Math.trunc(
      model.top_provider?.max_completion_tokens ||
        model.max_completion_tokens ||
        Math.ceil(contextLength * 0.2),
    ),
  )

  const family =
    model.id === "kilo/auto" || model.id.startsWith("kilo-auto/")
      ? "kilo-auto"
      : extractFamily(model.id)

  const modelID = Model.ID.make(model.id)
  const released =
    typeof model.created === "number" && Number.isFinite(model.created) && model.created > 0
      ? Math.trunc(model.created * 1000)
      : 0

  return {
    ...Model.Info.default(providerID, modelID),
    name: model.name,
    ...(family ? { family: Model.Family.make(family) } : {}),
    capabilities: {
      tools: supportsTools,
      input: mapModalities(inputModalities),
      output: mapModalities(outputModalities),
      temperature: supportsTemperature,
    },
    time: {
      released,
    },
    cost: buildModelCost(model.pricing),
    status: "active",
    enabled: true,
    limit: {
      context: contextLength,
      output: maxOutputTokens,
    },
  }
}

export async function fetchKiloModelCatalog(
  options?: FetchKiloModelsOptions,
): Promise<Model.Info[]> {
  const token = options?.kiloToken
  const finalBaseURL = resolveKiloBaseURL({
    baseURL: options?.baseURL,
    organizationId: options?.kiloOrganizationId,
    token,
  })
  const modelsURL = `${finalBaseURL}/models`
  const fetchFn = options?.fetch ?? fetch
  const timeoutMs = options?.timeoutMs ?? MODELS_FETCH_TIMEOUT_MS

  try {
    const response = await fetchFn(modelsURL, {
      headers: {
        "User-Agent": USER_AGENT,
        "Content-Type": CONTENT_TYPE,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    })

    if (!response.ok) {
      throw new Error(`Failed to fetch models: ${response.status} ${response.statusText}`)
    }

    const json: unknown = await response.json()
    const result = openRouterModelsResponseSchema.safeParse(json)

    if (!result.success) {
      console.error("Kilo models response validation failed:", result.error.format())
      return []
    }

    const providerID = Provider.ID.make(KILO_PROVIDER_ID)
    const models: Model.Info[] = []
    const seen = new Set<string>()

    for (const model of result.data.data) {
      if (model.architecture?.output_modalities?.includes("image")) {
        continue
      }
      if (seen.has(model.id)) {
        continue
      }
      seen.add(model.id)
      models.push(transformToOpenCodeModel(model, providerID))
    }

    return models
  } catch (error: unknown) {
    console.error("Error fetching Kilo models:", error)
    return []
  }
}

export async function fetchKiloModels(
  options?: FetchKiloModelsOptions,
): Promise<Record<string, Model.Info>> {
  const catalog = await fetchKiloModelCatalog(options)
  const models: Record<string, Model.Info> = {}
  for (const model of catalog) {
    models[model.id] = model
  }
  return models
}

function extractFamily(modelId: string): string | undefined {
  const parts = modelId.split("/")
  if (parts.length < 2) return undefined

  const modelName = parts[1].toLowerCase()

  if (modelName.includes("claude")) return "claude"
  if (modelName.includes("gpt")) return "gpt"
  if (modelName.includes("gemini")) return "gemini"
  if (modelName.includes("llama")) return "llama"
  if (modelName.includes("mistral")) return "mistral"
  if (modelName.includes("deepseek")) return "deepseek"
  if (modelName.includes("qwen")) return "qwen"
  if (modelName.includes("glm")) return "glm"
  if (modelName.includes("minimax")) return "minimax"
  if (modelName.includes("kimi")) return "kimi"
  if (modelName.includes("grok")) return "grok"
  if (modelName.includes("nemotron")) return "nemotron"

  return undefined
}

function mapModalities(modalities: string[]): Array<"text" | "audio" | "image" | "video" | "pdf"> {
  const result: Array<"text" | "audio" | "image" | "video" | "pdf"> = []

  for (const modality of modalities) {
    if (
      (modality === "text" ||
        modality === "image" ||
        modality === "audio" ||
        modality === "video" ||
        modality === "pdf") &&
      !result.includes(modality)
    ) {
      result.push(modality)
    }
  }

  if (!result.includes("text")) {
    result.unshift("text")
  }

  return result
}
