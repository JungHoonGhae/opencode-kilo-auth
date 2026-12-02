export interface DeviceAuthInitiateResponse {
  code: string
  verificationUrl: string
  expiresIn: number
}

export interface DeviceAuthPollResponse {
  status: "pending" | "approved" | "denied" | "expired"
  token?: string
  userEmail?: string
}

export interface Organization {
  id: string
  name: string
  role: string
}

export interface KiloProfile {
  email: string
  name?: string
  organizations?: Organization[]
}

export interface KiloBalance {
  balance: number
}

export interface PollOptions<T> {
  interval: number
  maxAttempts: number
  pollFn: () => Promise<PollResult<T>>
  signal?: AbortSignal
}

export interface PollResult<T> {
  continue: boolean
  data?: T
  error?: Error
}

export interface KiloProviderOptions {
  kiloToken?: string
  kiloOrganizationId?: string
  kiloModel?: string
  openRouterSpecificProvider?: string
  baseURL?: string
  headers?: Record<string, string>
  apiKey?: string
  name?: string
  fetch?: typeof fetch
  timeout?: number | false
}

export interface KiloMetadata {
  taskId?: string
  projectId?: string
  mode?: string
}

export interface FetchKiloModelsOptions {
  kiloToken?: string
  kiloOrganizationId?: string
  baseURL?: string
  fetch?: typeof fetch
  timeoutMs?: number
}

export interface KiloPluginOptions {
  baseURL?: string
  organizationId?: string
  refreshIntervalMs?: number
}
