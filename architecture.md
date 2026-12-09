# Architecture Overview (v2 · Static Seasonal Garden)

## Stack

| Layer | Choice | Why |
|---|---|---|
| **Build** | Node.js (`build.js`) + `sharp` | Single build step; validates `content.json`, pre-renders HTML, copies vendor ESM, converts photos to EXIF-free WebP. |
| **Frontend** | Vanilla HTML + CSS + ES6+ + Canvas | Zero framework overhead; fast initial load; full no-JS fallback. |
| **Weather** | `falling-leaves@0.1.0`, `@nicolhetti/falling-snowflakes@0.1.0` | Exact-pinned MIT packages copied to `dist/vendor/` during build. |
| **Fonts** | Self-hosted `Newsreader`, `Instrument Sans`, `JetBrains Mono` | Latin `.woff2` subsets in `src/fonts/`, zero external font requests. |
| **Testing** | Playwright (`tests/check.mjs`) | Verifies `320×800`, `360×800`, `768×1024`, `1440×900`, `1920×1080`, contrast, no-JS rendering, interactive controls, and WebP/EXIF stripping. |
| **Hosting** | GitHub Pages via GitHub Actions | `deploy.yml` gates deployment on `npm run build` + `npm run check`. |

## Folder Structure

```text
Portfolio/
├── content.json                  # Single source of truth for copy, links, and palettes
├── template.html                 # HTML shell with early season-init script
├── build.js                      # Static generator + Sharp WebP/EXIF pipeline
├── 404.html                      # Terminal-styled 404 page
├── package.json                  # Pinned dependencies & scripts
├── package-lock.json             # Locked dependency tree
├── src/
│   ├── style.css                 # Layout, typography, seasonal CSS vars, slider
│   ├── theme.js                  # 5-checkpoint season slider & localStorage persistence
│   ├── weather.js                # Per-season falling effects & reduced-motion guard
│   ├── garden.js                 # Type Garden canvas engine + Visitor butterfly
│   ├── terminal.js               # Click/key-to-enter welcome overlay
│   ├── butterflies.js            # Playful margin-perching butterflies
│   ├── details.js                # Multilingual name, hover/click rows, skill lookup, email
│   ├── flappy.js                 # Lazy-loaded delta-time Flappy Bird (local best only)
│   ├── fonts/                    # Self-hosted woff2 fonts
│   └── photos/                   # Source photos processed into dist/photos/*.webp
├── public/                       # Static root assets (favicon.svg, og-image.png, robots.txt, sitemap.xml)
├── tests/check.mjs               # Playwright + Sharp verification suite
├── .github/workflows/deploy.yml  # CI build, check, and GitHub Pages deploy
└── dist/                         # Generated static output (git-ignored)
```
