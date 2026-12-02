# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-02

### Breaking Changes

- **OpenCode 2 (`@opencode/plugin`) Migration** — Ported from `@opencode-ai/plugin` v1 to `@opencode/plugin` v2 (`Plugin.define({ id, setup(ctx) })`). OpenCode 2 users should configure `"plugins": ["opencode-kilo-auth@latest"]`. OpenCode 1.x users should pin `opencode-kilo-auth@^1.1.4`.
- **Minimum Versions** — Requires OpenCode `>= 2.0.24` (`@opencode/plugin@^2.0.24`) and Node.js `>= 20`.

### Added

- **Live Kilo Model Catalog Auto-Registration (#5)** — Fetches live models from the Kilo Gateway API (`fetchKiloModelCatalog()`) and registers them directly into OpenCode's provider catalog via `ctx.provider.transform`, so `/models` reflects live Kilo API models (including new `:free` and `kilo-auto/*` models) instead of lagging behind `models.dev`.
- **OpenCode 2 Integration & Auth Registration (#8)** — Registers Kilo Gateway authentication methods (Device Authorization OAuth, API Key, and `KILO_API_KEY` env var) via `ctx.integration.transform`, using OpenCode's native `@opencode/ai/providers/openrouter` provider package.
- **Automatic Credential & Catalog Refresh** — Subscribes to `credential.switched` and `credential.updated` events and periodically refreshes live models with graceful offline fallback to existing catalog models.
- **Plugin Options Support** — Supports OpenCode 2 object-form plugin options (`baseURL`, `organizationId`, `refreshIntervalMs`).
- **Automated Test Suite** — Added unit and integration tests covering device auth, model transformation/schema validation, live catalog registration, offline fallback, and credential switching.

### Changed

- Removed unused runtime dependencies (`@opencode-ai/plugin`, `@openrouter/ai-sdk-provider`, `ai`, `open`) in favor of OpenCode 2's built-in OpenRouter provider runtime and browser URL handling.
- Converted Kilo/OpenRouter per-token pricing into OpenCode 2 `Model.Cost` (`USDPerMillionTokens`), ignoring dynamic-routing negative sentinels (`-1`).
- Updated `README.md`, `AI_INSTALL_GUIDE.md`, and `AGENTS.md` for OpenCode 2.

## [1.0.0] - 2026-02-16

### Added

- **Initial Release** - Kilo Auth plugin for OpenCode
- **Device Authorization Flow** - OAuth-like device flow for Kilo Gateway authentication
- **API Key Authentication** - Direct API key authentication method
- **Free Models Support** - Access to free models like `z-ai/glm-5:free`, `minimax/minimax-m2.5:free`
- **Model Fetching** - Automatically fetch available models from Kilo Gateway API (341+ models)
- **OpenRouter SDK Integration** - Uses `@openrouter/ai-sdk-provider` for API communication
- **Provider Registration** - Registers `kilo` provider with OpenCode plugin system

### Technical Details

- Plugin exports auth hook for `kilo` provider
- Supports both anonymous (free models) and authenticated access
- Compatible with OpenCode's plugin system via `@opencode-ai/plugin`
- TypeScript support with full type definitions

### Models Available

Free models (no authentication required):
- `z-ai/glm-5:free`
- `minimax/minimax-m2.5:free`
- And more free tier models

Authenticated models (requires Kilo Gateway account):
- Full access to 341+ models via OpenRouter
- Claude, GPT, Gemini, Llama, and more

### Legal

- Independent community plugin, not affiliated with Kilo.ai or OpenCode
- Users must comply with Kilo.ai's terms of service
