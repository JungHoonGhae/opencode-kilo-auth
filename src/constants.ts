/**
 * Kilo Gateway Configuration Constants
 * Centralized configuration for all API endpoints, headers, and settings
 */

/** Plugin identifier registered with OpenCode 2 */
export const KILO_PLUGIN_ID = "opencode-kilo-auth"

/** Provider and integration identifier for Kilo Gateway */
export const KILO_PROVIDER_ID = "kilo"

/** Display name for Kilo Gateway provider and integration */
export const KILO_PROVIDER_NAME = "Kilo Gateway"

/** OAuth device authorization method identifier */
export const KILO_DEVICE_AUTH_METHOD_ID = "device"

/** Environment variable name for Kilo API key */
export const KILO_ENV_VAR = "KILO_API_KEY"

/** OpenCode 2 built-in AI provider package for OpenRouter-compatible APIs */
export const KILO_OPENCODE_PACKAGE = "@opencode/ai/providers/openrouter"

/** Attribution headers sent to Kilo Gateway */
export const KILO_REFERER = "https://kilo.ai"
export const KILO_TITLE = "Kilo Gateway"

/** Environment variable for custom Kilo API URL */
export const ENV_KILO_API_URL = "KILO_API_URL"

/** Default Kilo API URL */
export const DEFAULT_KILO_API_URL = "https://api.kilo.ai"

/** Base URL for Kilo API - can be overridden by KILO_API_URL env var */
export const KILO_API_BASE = process.env[ENV_KILO_API_URL] || DEFAULT_KILO_API_URL

/** Default base URL for OpenRouter-compatible endpoint */
export const KILO_OPENROUTER_BASE = `${KILO_API_BASE}/api/openrouter`

/** Device auth polling interval in milliseconds */
export const POLL_INTERVAL_MS = 3000

/** Default model for authenticated users */
export const DEFAULT_MODEL = "kilo-auto/balanced"

/** Default model for anonymous/free usage */
export const DEFAULT_FREE_MODEL = "kilo-auto/free"

/** Token expiration duration in milliseconds (1 year) */
export const TOKEN_EXPIRATION_MS = 365 * 24 * 60 * 60 * 1000

/** User-Agent header value for requests */
export const USER_AGENT = "opencode-kilo-gateway"

/** Content-Type header value for requests */
export const CONTENT_TYPE = "application/json"

/** Default provider name */
export const DEFAULT_PROVIDER_NAME = KILO_PROVIDER_ID

/** Default API key for anonymous requests */
export const ANONYMOUS_API_KEY = "anonymous"

/** Fetch timeout for model requests in milliseconds (10 seconds) */
export const MODELS_FETCH_TIMEOUT_MS = 10 * 1000

/** Default background refresh interval for live models in milliseconds (15 minutes) */
export const MODELS_REFRESH_INTERVAL_MS = 15 * 60 * 1000

/**
 * Header constants for Kilo API requests
 */
export const HEADER_ORGANIZATIONID = "X-KILO-ORGANIZATIONID"
export const HEADER_TASKID = "X-KILO-TASKID"
export const HEADER_PROJECTID = "X-KILO-PROJECTID"
export const HEADER_TESTER = "X-KILO-TESTER"
export const HEADER_EDITORNAME = "X-KILO-EDITORNAME"

/** Default editor name value */
export const DEFAULT_EDITOR_NAME = "OpenCode"

/** Environment variable name for custom editor name */
export const ENV_EDITOR_NAME = "KILO_EDITOR_NAME"

/** Tester header value for suppressing warnings */
export const TESTER_SUPPRESS_VALUE = "SUPPRESS"
