# AI Installation Guide for opencode-kilo-auth

This guide helps AI assistants quickly install and configure the Kilo Gateway plugin for **OpenCode 2** (`>= 2.0.24`).

> **Automatic Model Registration in v2.0.0+**: Starting with `opencode-kilo-auth` v2.0.0, the plugin **automatically fetches and registers the live Kilo Gateway model catalog** (440+ models, including all current free models) directly into OpenCode 2. You no longer need to manually copy models from `models.json` into `opencode.json`.

## Quick Setup Prompts (OpenCode 2)

Copy and paste one of these prompts to your AI assistant:

### Option 1: Standard OpenCode 2 Setup (Recommended)

```
Install the opencode-kilo-auth@latest plugin in my OpenCode 2 configuration (~/.config/opencode/opencode.jsonc or opencode.json) under the "plugins" array (or run `opencode plugin add opencode-kilo-auth@latest`). Do not manually copy models into providers.kilo.models — v2 automatically registers the live Kilo Gateway catalog.
```

### Option 2: Setup with Custom Options (Organization / Custom Base URL)

```
Add opencode-kilo-auth@latest to my OpenCode 2 config (~/.config/opencode/opencode.jsonc) using the object plugin form with my Kilo organizationId: [YOUR_ORG_ID].
```

## Configuration Template (OpenCode 2)

Update `~/.config/opencode/opencode.jsonc` (or `~/.config/opencode/opencode.json`):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-kilo-auth@latest"]
}
```

With optional plugin settings:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "opencode-kilo-auth@latest",
      "options": {
        "organizationId": "org_...",
        "refreshIntervalMs": 900000
      }
    }
  ]
}
```

## Post-Installation

1. Start OpenCode 2 and select a model with `/models` (free models like `kilo/kilo-auto/free` work immediately without authentication).
2. To unlock all paid models with your Kilo account, run `/connect` in OpenCode (or `opencode auth login kilo` in the CLI):
   - Select **Kilo Gateway**
   - Choose **Kilo Gateway (Device Authorization)** or **Kilo Gateway (API Key)**
   - Alternatively, export `KILO_API_KEY` in your shell environment.

## Current Catalog Highlights

Because Kilo Gateway rotates free and frontier models frequently, the plugin fetches the live catalog from `https://api.kilo.ai/api/openrouter/models` automatically. A daily snapshot is also tracked in [`models.json`](https://raw.githubusercontent.com/JungHoonGhae/opencode-kilo-auth/main/models.json).

Examples of popular auto-routing & free models on Kilo Gateway:

- `kilo-auto/free` — Auto-routing across available free models (no credits required)
- `kilo-auto/balanced` — Auto-routing balancing price and capability
- `kilo-auto/efficient` — Auto-routing to the lowest-cost capable model
- Free `:free` tier models (rotated regularly; check `/models` or `models.json` for the live list)

## Legacy OpenCode 1.x Setup

If you are still running **OpenCode 1.x**, pin the v1 plugin line (`opencode-kilo-auth@^1.1.4`) using the legacy `"plugin"` array key and optionally import models from `models.json`:

```json
{
  "plugin": ["opencode-kilo-auth@^1.1.4"]
}
```
