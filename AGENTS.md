# AGENTS.md

Guidance for AI agents working with this repository.

## Overview

OpenCode 2 plugin for Kilo Gateway authentication and live model catalog discovery. Provides device authorization flow, API key / `KILO_API_KEY` authentication, and automatic live model registration from the Kilo Gateway API.

## Build & Test Commands

```bash
npm install                          # Install dependencies
npm run typecheck                    # Type-check only (tsc --noEmit)
npm run build                        # Compile TypeScript to dist/
npm test                             # Run unit and integration tests
```

## TypeScript Configuration

- `strict: true` enabled
- `target: ES2022`, `module: ESNext`, `moduleResolution: bundler`
- Relative ESM imports with `.js` extensions for compiled Node/OpenCode runtime compatibility

## Code Style

### Imports
- Use `import type { ... }` for type-only imports
- Named imports preferred

### Exports
- Named exports for utilities and `KiloGatewayPlugin` / `createKiloPlugin`
- Default export in `src/index.ts` required by OpenCode 2 (`Plugin.define`)

### Naming
- `camelCase` for functions, variables, parameters
- `PascalCase` for types, interfaces, classes
- `UPPER_SNAKE_CASE` for constants
- `kebab-case` for file names

### Error Handling
- Defensive try/catch with graceful degradation (offline model fetch falls back to existing catalog)
- Catch `unknown`, log, and convert to clear domain errors
- Never empty catch blocks

## Module Structure

```
src/
├── index.ts        # Main entry, Plugin.define registration, lifecycle & refresh
├── auth.ts         # Device authorization flow returning OpenCode v2 IntegrationOAuthAuthorization
├── models.ts       # Fetch and transform live models from Kilo API to Model.Info
├── provider.ts     # Base URL and token resolution helpers
├── constants.ts    # API URLs, headers, and plugin constants
├── types.ts        # Shared TypeScript interfaces
└── polling.ts      # Abort-aware polling utility for device flow
test/
├── auth.test.ts    # Device auth unit tests
├── models.test.ts  # Model transformation, pricing & live catalog fetch tests
└── plugin.test.ts  # OpenCode v2 plugin lifecycle & integration tests
```

## Key Design Patterns

### 1. OpenCode 2 Plugin Definition
Default-exports `Plugin.define({ id: "opencode-kilo-auth", setup(ctx) })` using `@opencode/plugin` (`^2.0.24`).

### 2. Integration & Auth Registration
Registers `kilo` integration via `ctx.integration.transform` with:
- Device Authorization OAuth (`mode: "auto"`, polling Kilo device auth endpoints)
- API Key (`type: "key"`)
- Environment variable (`KILO_API_KEY`)

### 3. Live Model Catalog Registration
Fetches live models from `https://api.kilo.ai/api/openrouter/models` (or org/custom `baseURL`), transforms them to `@opencode/plugin` `Model.Info` records, and registers the `kilo` provider via `ctx.provider.transform` using OpenCode 2's built-in `@opencode/ai/providers/openrouter` package. Subscribes to `credential.switched` / `credential.updated` events and refreshes periodically.

## API Endpoints

- Base URL: `https://api.kilo.ai`
- OpenRouter proxy: `https://api.kilo.ai/api/openrouter`
- Models catalog: `https://api.kilo.ai/api/openrouter/models`
- Device auth initiate: `POST https://api.kilo.ai/api/device-auth/codes`
- Device auth poll: `GET https://api.kilo.ai/api/device-auth/codes/:code`

## Documentation

- [README.md](README.md) — Installation & usage
- [AI_INSTALL_GUIDE.md](AI_INSTALL_GUIDE.md) — AI assistant setup guide
- [CHANGELOG.md](CHANGELOG.md) — Version history
