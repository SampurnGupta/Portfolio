# Sampurn Gupta · Seasonal Garden Portfolio

A calm, static, single-page personal portfolio with a seasonal garden aesthetic. Built with vanilla HTML, CSS, JavaScript, and a single Node build script (`build.js`) — no framework and no runtime server.

## Features

- **Wave-Blooming Terminal Welcome (`src/terminal.js`, `src/garden.js`):** Season-matched terminal overlay framed by concentric waves of Type Garden roses and a **Visitor** butterfly; stays open until the visitor clicks, taps, or presses any key (shown once per session, skipped under `prefers-reduced-motion`).
- **Type Garden Name & Multilingual Cycle (`src/garden.js`, `src/details.js`):** Canvas-grown Type Garden stems, veined leaves, roses, and a **Visitor** butterfly around `Sampurn Gupta` (with selectable/accessible HTML text underneath), paired with a fast multilingual name cycle (`सम्पूर्ण गुप्ता`, `サンプルン・グプタ`, `샘푸른 굽타`, `سمپورن گپتا`, `Sampurn Gupta`).
- **5-Checkpoint Weather Slider (`src/theme.js`, `src/weather.js`):** Top-right slideable pill across **Winter** (snow), **Spring** (pink petals), **Summer** (golden motes), **Monsoon** (rain), and **Autumn** (maple/oak/ginkgo leaves). Only the reached checkpoint's icon pops into view with its name below, plus a `Weather: on/off` toggle.
- **Top-Left Résumé Pill (`template.html`, `src/details.js`):** Matches the top-right weather controls and links directly to `resumeUrl` once configured.
- **Scannable Rows & Hover-to-Expand (`build.js`, `src/details.js`):** Clean single-line rows across Experience, Projects, Recognition & Responsibilities, and Education. Hovering (or clicking/pressing Enter/Space) expands results, details, tech tags, and links in Experience, Projects, and Education.
- **Interactive Skill Lookup (`src/details.js`):** Hovering, focusing, or tapping any skill displays `<skill> (Used in): ...` with jump links to matching entries.
- **Playful Butterflies (`src/butterflies.js`):** Two season-tinted butterflies perch on margins/headings, flutter autonomously between perches, and dart away on pointer proximity (`pointer-events: none`, static under reduced motion).
- **Lazy-Loaded Flappy Bird (`src/flappy.js`):** Loads via `IntersectionObserver` when scrolled near; stores only local best score in `localStorage` (`Space` scrolls normally unless focused).
- **WebP & EXIF-Stripping Photo Pipeline (`build.js`):** Resizes real photos in `src/photos/` to max `960px` wide WebP in `dist/photos/` and strips all EXIF/location metadata.

---

## Local Development

```bash
npm ci            # Installs exact locked dependencies from package-lock.json
npm run build     # Validates content.json and generates dist/
npm run check     # Runs Playwright checks across 320–1920px viewports
```

To preview `dist/` locally:

```bash
npx serve dist
```

Append `?season=winter` (or `spring`, `summer`, `monsoon`, `autumn`) to preview any season immediately.

---

## Editing Guide

All portfolio copy, links, and seasonal palettes live in **`content.json`** (single source of truth).

### 1. Adding or Editing an Entry
Open `content.json` and add an object inside `sections[].items`:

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
2. Update `photos[]` in `content.json`:
   ```json
   {
     "src": "photos/my-photo.jpg",
     "alt": "Descriptive alt text",
     "caption": "Short lowercase caption"
   }
   ```
3. Run `npm run build`.

### 3. Changing Seasons or Palettes
Edit `seasons` in `content.json`:
- `defaultByMonth` maps JavaScript month indices (`0` = Jan … `11` = Dec) to a season key (`winter`, `spring`, `summer`, `monsoon`, `autumn`).
- `items[season].palette` controls `--bg`, sky gradient, text/muted/accent colors (keep ≥ 4.5:1 contrast), bloom/stem colors, and butterfly tint.

### 4. Updating the Résumé
Do **not** commit a PDF containing a phone number to this repository.
1. Upload a phone-number-free PDF to Google Drive and set `resumeUrl` in `content.json` to its share link (while `resumeUrl` is `"TODO"`, the top-left `Résumé` pill shows `"Résumé link coming soon"` on click).
2. For future updates, use Google Drive's **File → Manage versions → Upload new version** so the link in `content.json` never needs to change.

---

## Pending Tasks Before Merging to `main`

- [ ] **Résumé link:** Set `resumeUrl` in `content.json` to a phone-number-free Google Drive share URL.
- [ ] **sew.ai internship:** Replace `TODO: dates` and `TODO: two shareable lines` in `content.json`.
- [ ] **Photos:** Add 3 real photos to `src/photos/` and update `photos[]` (`src`, `alt`, `caption`) in `content.json`.
- [ ] **Verify details & links:** Confirm public email (`sampurngupta.work@gmail.com`), domain (`sampurngupta.dev` vs `sampurn.tech`), Smart India Hackathon proof, and private-window access for DevPrompt paper / RAG demo links.
- [ ] **Merge & deploy:** Once ready, merge `redesign` into `main` and push.

---

## Deployment

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs `npm ci`, `npm run build`, and `npm run check` on every push to `main`. GitHub Pages only deploys if the build and all Playwright checks pass, leaving the previous live site untouched on any failure.
