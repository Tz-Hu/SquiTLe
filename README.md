<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="public/brand/squitle-pixel.png" width="76" alt="SquiTLe icon">
</p>

<h1 align="center">SquiTLe</h1>

<p align="center">
  <strong>Schedule quickly in TimeLine</strong><br>
  A local-first personal timeline planner — open and plan right away, no sign-up required, with login-free WebDAV multi-device sync.
</p>

<p align="center">
  <a href="https://squitle.tzhush.top">Use Online</a> ·
  <a href="#quick-start">Self-Host</a> ·
  <a href="#sync--privacy">WebDAV Sync</a>
</p>

![SquiTLe in English dark mode](docs/assets/squitle-showcase-v08.jpg)

## Highlights

- **Timeline + TodoList in one model**: Projects, task tracks, milestones, dependencies, recurring tasks, and todos share one data model — drag directly on the timeline to reschedule.
- **Desktop & mobile ready**: Full Gantt view on desktop; adaptive calendar/agenda, landscape split view, and full-month bars on phones.
- **Local-first + login-free WebDAV sync**: Stored locally in your browser with JSON backup anytime; connect your own WebDAV / Nutstore file for multi-device sync without any account system.
- **Customizable**: Chinese & English UI, light/dark themes, frosted-glass intensity, and custom color palettes.

## Quick Start

- **Use online**: Open [squitle.tzhush.top](https://squitle.tzhush.top) — nothing to install.
- **Self-host locally** (Node.js ≥ 22.13, pnpm 11):

```bash
pnpm install
pnpm dev
```

Open **Settings → Data & Sync** and enter your own WebDAV / Nutstore credentials to sync across devices — no database or account server needed. Run `pnpm check` before committing.

## Sync & Privacy

| Mode | Where your data lives | Notes |
| --- | --- | --- |
| Local only | Current browser `localStorage` | Export JSON backups anytime |
| WebDAV / Nutstore | Your own WebDAV file | Built-in, login-free; credentials are stored locally in your browser and proxied per request through this server without being persisted on the server (use a dedicated app password) |
| SquiTLe Cloud (official site) | `squitle.tzhush.top` | Optional hosted cloud sync on the official site |

> This MIT repository is the **personal self-hosted edition** and intentionally excludes the official site's multi-user account management and production deployment setup. To add your own account-based cloud sync in a fork, implement `app/api/sync/*`. If you publish a customized fork, please replace the SquiTLe name and logo.

## Docs & Feedback

- [Data & Sync](docs/data-and-sync.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)
- Issues & feedback: [tzhu_sh@163.com](mailto:tzhu_sh@163.com)
- License: [MIT](LICENSE)
