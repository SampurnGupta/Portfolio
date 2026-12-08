# Sampurn Gupta · Seasonal Garden Portfolio

A calm, static, single-page personal portfolio with a seasonal garden aesthetic. Built with vanilla HTML, CSS, JavaScript, and a single Node build script (`build.js`) — no framework and no runtime server.

## Local Development

```bash
npm install
npm run build   # Generates dist/ from content.json and template.html
npm run check   # Runs Playwright checks across 320–1920px viewports
```

To preview `dist/` locally, serve it with any static server (e.g. `npx serve dist`).

---

## Editing Guide

All portfolio copy, links, and seasonal palettes live in **`content.json`** (single source of truth).

### 1. Adding or Editing an Entry
Open `content.json` and add an object inside the desired section under `sections[].items`:

```json
{
  "title": "Project or Role Name",
  "subtitle": "Organization or one-line summary",
  "date": "May 2026",
  "result": "Headline metric or outcome",
  "details": ["First bullet", "Second bullet"],
  "tech": ["python", "fastapi"],
  "links": [
    { "label": "Demo", "url": "https://example.com" },
    { "label": "Code", "url": "https://github.com/..." }
  ]
}
```
Empty fields (`""` or `[]`) are hidden automatically. Any skill in `skills[]` that matches an entry's `tech[]` becomes interactive automatically.

### 2. Adding Photos
1. Place your image files (`.jpg`, `.png`, `.webp`) in `src/photos/`.
2. Add or update entries in `content.json` under `photos[]`:
   ```json
   {
     "src": "photos/my-photo.jpg",
     "alt": "Descriptive alt text",
     "caption": "Short lowercase caption"
   }
   ```
3. Run `npm run build`. `build.js` automatically resizes photos (max 960px wide), converts them to WebP in `dist/photos/`, and strips all EXIF/location metadata.

### 3. Changing Seasons or Palettes
Edit `seasons` in `content.json`:
- `defaultByMonth` maps JavaScript month indices (`0` = Jan … `11` = Dec) to a season key (`winter`, `spring`, `summer`, `monsoon`, `autumn`).
- `items[season].palette` controls `--bg`, sky gradient, text/muted/accent colors (keep ≥ 4.5:1 contrast), SVG bloom/stem colors, and butterfly tint.
- Append `?season=winter` (or `spring`, `summer`, `monsoon`, `autumn`) to the URL to preview any season immediately.

### 4. Updating the Résumé
Do **not** commit a PDF containing a phone number to this repository.
1. Upload a phone-number-free PDF to Google Drive and set `resumeUrl` in `content.json` to its share link (while `resumeUrl` is `"TODO"`, the button stays hidden).
2. For future updates, use Google Drive's **File → Manage versions → Upload new version** so the link in `content.json` never needs to change.

---

## Deployment

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds `dist/` and runs `npm run check` on every push to `main`. GitHub Pages only deploys if the build and all Playwright checks pass, leaving the previous live site untouched on any failure.
