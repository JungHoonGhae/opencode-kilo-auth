# Kilo Auth Plugin for OpenCode

[![skills.sh](https://skills-badge.vercel.app/badge/JungHoonGhae/opencode-kilo-auth?style=flat-square&label=installs)](https://skills.sh/JungHoonGhae/opencode-kilo-auth)
[![npm version](https://img.shields.io/npm/v/opencode-kilo-auth.svg)](https://www.npmjs.com/package/opencode-kilo-auth)
[![npm downloads](https://img.shields.io/npm/dw/opencode-kilo-auth.svg)](https://www.npmjs.com/package/opencode-kilo-auth)
[![GitHub stars](https://img.shields.io/github/stars/JungHoonGhae/opencode-kilo-auth)](https://github.com/JungHoonGhae/opencode-kilo-auth/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/JungHoonGhae/opencode-kilo-auth/blob/main/LICENSE)

| [<img alt="GitHub Follow" src="https://img.shields.io/github/followers/JungHoonGhae?style=flat-square&logo=github&labelColor=black&color=24292f" width="156px" />](https://github.com/JungHoonGhae) | Follow [@JungHoonGhae](https://github.com/JungHoonGhae) on GitHub for more projects. |
| :-----| :----- |
| [<img alt="X link" src="https://img.shields.io/badge/Follow-%40lucas_ghae-000000?style=flat-square&logo=x&labelColor=black" width="156px" />](https://x.com/lucas_ghae) | Follow [@lucas_ghae](https://x.com/lucas_ghae) on X for updates. |

Use Kilo Gateway with your existing OpenCode 2 installation — no separate fork needed.

> **Disclaimer**: This is an independent community plugin. It is not affiliated with, endorsed by, or sponsored by Kilo.ai or OpenCode. Kilo™ and OpenCode™ are trademarks of their respective owners.

> **OpenCode Version Compatibility (Breaking Change in v2.0.0)**: `opencode-kilo-auth` v2 targets **OpenCode 2** (`>= 2.0.24`, `@opencode/plugin@^2.0.24`). If you are still on OpenCode 1.x, install `opencode-kilo-auth@^1.1.4` instead.

## Why this plugin?

Kilo Gateway gives access to 440+ AI models, including free tier options such as `kilo-auto/free` and `:free` variants. To use it from the terminal previously, you had to install a separate Kilo CLI fork or manually copy model definitions into your config.

This plugin adds Kilo Gateway directly to your OpenCode 2 installation with device authorization, API key login, and **automatic live model catalog registration** straight from the Kilo API.

## Support

If this plugin helps you, consider supporting its maintenance:

<a href="https://www.buymeacoffee.com/lucas.ghae">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="50">
</a>

## Features

- 🔄 **Live model catalog** — Automatically fetches and registers 440+ live Kilo Gateway models into OpenCode (`/models` stays fresh without manual config)
- 🆓 **Free models out of the box** — Use free tier models like `kilo-auto/free` immediately with zero authentication required
- 🔐 **Device Authorization & API Key** — Sign in with `/connect` (Device Authorization OAuth or API key) or set `KILO_API_KEY`
- 🏢 **Organization support** — Automatically routes organization credentials or configured `organizationId`
- ⚡ **Drop-in OpenCode 2 plugin** — Built on `@opencode/plugin` (`Plugin.define`) with graceful offline fallback

## Requirements

| Requirement | Version |
|-------------|---------|
| OpenCode | `>= 2.0.24` (OpenCode 1.x users: use `opencode-kilo-auth@^1.1.4`) |
| Node.js | `>= 20` |

## Installation

Install with the OpenCode 2 CLI:

```bash
opencode plugin add opencode-kilo-auth@latest
```

Or add it to your `~/.config/opencode/opencode.jsonc` (or `opencode.json`):

```jsonc
{
  "plugins": ["opencode-kilo-auth@latest"]
}
```

### Optional Plugin Settings

You can also use the OpenCode 2 object form to customize options:

```jsonc
{
  "plugins": [
    {
      "package": "opencode-kilo-auth@latest",
      "options": {
        // Override Kilo API base URL (default: https://api.kilo.ai/api/openrouter)
        "baseURL": "https://api.kilo.ai/api/openrouter",
        // Optional Kilo organization ID
        "organizationId": "org_...",
        // Live model refresh interval in ms (default: 900000 = 15 min, 0 disables polling)
        "refreshIntervalMs": 900000
      }
    }
  ]
}
```

## Authentication & Usage

1. **Free models (no login required)**: Run `/models` in OpenCode and choose any Kilo Gateway free model (e.g. `kilo/kilo-auto/free`).
2. **Full catalog (Device Authorization or API Key)**:
   ```text
   /connect
   # Select "Kilo Gateway"
   # Choose "Kilo Gateway (Device Authorization)" or "Kilo Gateway (API Key)"
   /models
   ```
   Or via CLI:
   ```bash
   opencode auth login kilo
   ```
   Or via environment variable:
   ```bash
   export KILO_API_KEY="your-kilo-api-key"
   ```

## Documentation

| Resource | Link |
|----------|------|
| AI Install Guide | [AI_INSTALL_GUIDE.md](https://github.com/JungHoonGhae/opencode-kilo-auth/blob/main/AI_INSTALL_GUIDE.md) |
| Changelog | [CHANGELOG.md](https://github.com/JungHoonGhae/opencode-kilo-auth/blob/main/CHANGELOG.md) |
| npm Package | [npmjs.com/package/opencode-kilo-auth](https://www.npmjs.com/package/opencode-kilo-auth) |
| GitHub | [github.com/JungHoonGhae/opencode-kilo-auth](https://github.com/JungHoonGhae/opencode-kilo-auth) |
| Kilo Gateway | [kilo.ai](https://kilo.ai) |

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT - See [LICENSE](https://github.com/JungHoonGhae/opencode-kilo-auth/blob/main/LICENSE) for details.
