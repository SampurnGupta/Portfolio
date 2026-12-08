# Portfolio rebuild: implementation plan

For Sampurn Gupta. To be executed by an AI coding agent.

## 1. Goal and ground rules

Rebuild the portfolio as a static, responsive, single page with a garden theme that changes with the seasons. It should feel calm and load fast.

- Stack: vanilla HTML, CSS and JavaScript, plus one Node build script. No framework, no server at runtime.
- No analytics, cookies, visitor counter or leaderboard. localStorage holds only the viewer's chosen season and game best score.
- All wording and links live in `content.json`. No text inside images.
- One consistent style for every section and entry.
- Never invent facts, dates, numbers or links. Use a visible `TODO` and report it.
- Never commit a phone number or the supplied résumé PDF. That PDF contains a phone number.
- Respect `prefers-reduced-motion` everywhere.

## 2. Working protocol for the agent

Work on a branch named `redesign` in the existing `SampurnGupta/Portfolio` repository. Do not push to `main` until Sampurn approves.

For **every** step below:

1. Implement only that step.
2. Run `npm run build` and serve `dist/` locally.
3. Open it in headless Chrome (Playwright) at 360×800, 768×1024 and 1440×900.
4. Check: no console errors, no failed requests, no horizontal scroll, and the step's own checks pass.
5. Save screenshots to a git-ignored `.checks/` folder and actually look at them.
6. If anything fails, fix it and rerun all checks, including earlier steps' checks.
7. Only then commit (`step N: summary`) and push. Confirm the push succeeded.

Keep the checks in `tests/check.mjs`, growing it with each step. If a check cannot pass after three attempts, or push access fails, stop and report. Never weaken or skip a check.

## 3. Page flow

1. Terminal welcome (once per session, skippable)
2. Header: garden name, India time, season chooser
3. Intro and links
4. Experience
5. Projects
6. Recognition and responsibilities
7. Education and skills
8. Photos
9. Flappy Bird
10. Footer: LeetCode, CodeChef, source

## 4. File structure

```
content.json
build.js
template.html
src/
  style.css
  theme.js        season chooser and palettes
  weather.js      leaves, snow, petals, motes, rain
  garden.js       vines for name and terminal
  butterflies.js
  terminal.js     welcome screen
  details.js      expand rows, skill lookup, email
  flappy.js
  fonts/  photos/
tests/check.mjs
.github/workflows/deploy.yml
dist/             generated, not committed
```

## 5. Content

The résumé (V21 Updated) is the source of truth, over the old `content.json`.

Shape: `meta`, `resumeUrl`, `terminal.lines`, `seasons`, `sections[]`, `skills[]`, `photos[]`. Each section has `heading` and `items[]`. Each item has `title`, `subtitle`, `date`, `result`, `details[]`, `tech[]`, `links[]`. Empty fields are hidden.

| Entry | Headline result |
| --- | --- |
| sew.ai, Software Engineer Intern | TODO: dates and two shareable lines |
| Technical Operations Lead, Institute of Innovation & Entrepreneurship (Sep 2025 – Aug 2026) | \~30% faster publishing turnaround |
| Application Developer Intern, YRRNA Systems Lab, IIT Kanpur (May – Jul 2025) | \~25% lower average network latency |
| Tangent (Oct 2026) | 10 Dockerized FastAPI microservices over a 70+ asset engine |
| DevPrompt (May 2026) | \~15.3% better Tool F1 (p=0.0016) |
| MultiModal RAG Chatbot (Mar 2026) | 6 input types with cited, streamed answers |

Take the detail bullets and tech lists from the résumé.

Recognition: Eightfold AI Hackathon 2nd Runner-Up (top 3 of 200+ teams); Promptwars x Outliers Hackathon 2nd place; Smart India Hackathon 2023 National Finalist; Student Academic Representative 2024–25; Head of Sponsorship, Propel PitchFest 2025; Lead, Melange.

Education: B.Tech CSE, BML Munjal University, 2023–2027, CGPA 8.58/10. School marks are left off.

Links, taken from the résumé:

- GitHub: https://github.com/SampurnGupta
- LinkedIn: https://www.linkedin.com/in/sampurngupta/
- LeetCode: https://leetcode.com/u/DivyaSam/
- CodeChef: https://www.codechef.com/users/vivas\_tale\_53
- Tangent demo: https://tangent-livid.vercel.app/
- Tangent code: https://github.com/SampurnGupta/Tangent
- DevPrompt paper: https://1drv.ms/b/c/53909cc74b48d2b2/IQB1hYebXJnoT5LrYM7paeNTAV-2yVolAR7jsui2hBOk\_74?e=hseu6G
- DevPrompt code: https://github.com/SampurnGupta/DevPrompt
- RAG demo: https://drive.google.com/file/d/1KwTjX9jo\_n7EZrOCceDUMyLp50t33AFd/view?usp=sharing
- RAG code: https://github.com/SampurnGupta/multimodal-rag-chatbot

`resumeUrl` is a `TODO` until Sampurn supplies a Google Drive link to a copy **without the phone number**. Hide the button while it is a TODO. Email is assembled in JavaScript.

## 6. Design

### Type and layout

Newsreader for the name and headings, Instrument Sans for body, JetBrains Mono for the terminal and game. All self-hosted. One left-aligned column, max 640px, fluid type, tap targets at least 44px.

### Season chooser

The visitor picks one of five seasons: Winter, Spring, Summer, Monsoon or Autumn. This is the only theme control. It replaces the color slider and the five time-of-day themes.

Choosing a season changes the palette, sky gradient, falling element, bloom colors and butterfly tint together. Layout and fonts stay the same. Every palette needs 4.5:1 text contrast. The chooser works by mouse, touch and keyboard.

### Seasons

On a first visit the current month selects the season. After that the visitor's choice is remembered. Palettes and month mapping live in `content.json`.

| Season (default months) | Look | Falling element | Source |
| --- | --- | --- | --- |
| Winter (Dec – Feb) | Deep navy and purple | Snow | `@nicolhetti/falling-snowflakes@0.1.0` |
| Spring (Mar) | Light blush and green | Pink petals | `falling-leaves@0.1.0`, `oval` shape |
| Summer (Apr – Jun) | Warm cream and soft orange | Slow golden motes | Snowflakes package, `dot` shape, gold |
| Monsoon (Jul – Sep) | Cool grey and blue | Light rain | Small custom canvas code |
| Autumn (Oct – Nov) | Orange and brown | Leaves | `falling-leaves@0.1.0` |

Install the two packages ([falling-leaves](https://npm.io/package/falling-leaves), MIT; the snowflakes fork, MIT) with exact versions. There is no bundler, so `build.js` copies their ESM `dist` files into `dist/vendor/`, and `weather.js` imports them as modules. Set `zIndex` so particles sit behind the text; the default covers the page. Use at most 25 particles on phones and 50 on desktop. Call `destroy()` before switching seasons. No motion with reduced motion, and keep an off button. Support `?season=winter` for testing. Do not use `falling-seasons`: its code is about 200 KB gzipped.

### Garden name and terminal border

Reference: https://type-garden.vercel.app/

Before writing code, open the reference in headless Chrome, type several words, try Space and Backspace, and save screenshots over time. Note how stems grow, branch and bloom. Its description says a garden grows from typed letters, Space cuts stems and Backspace withers them.

Apply that look to two places: the name and the terminal outline. Write original code and artwork. Do not copy its source or assets unless a licence or the author's permission allows it; report what you find.

The name stays real HTML text. `garden.js` grows SVG stems and blooms from the measured letters and from the terminal border, so a changed name still works. Blooms take the season's colors. Growth runs once in about 1.5 s, then stays still. Nothing may cover letters or terminal text. Show Sampurn screenshots beside the reference before moving on.

### Terminal welcome

Uses the chosen season's palette, so there is no harsh black contrast. Remove the starfield, particle figure and comet cursor completely.

```
$ whoami
Sampurn Gupta, final-year CS student
$ cat now.txt
Interning at sew.ai. Building LLM systems that check their own claims.
$ ./enter
Come on in. Mind the butterflies.
```

Total run under 4 s, including a short pause at the end. Any key, click or tap skips it. Shown once per session, never with reduced motion. The page is already loaded underneath.

### Two butterflies

- They perch on headings, row edges or empty margins, never over a link, button or the text being read.
- When the cursor or finger comes near, each flies a curved path to a new visible perch.
- They stay inside the screen and follow their perch on scroll and resize.
- They ignore pointer events, so they never block clicks.
- With reduced motion they sit still.

### Details and skills

Rows open on click, tap, Enter or Space, with `aria-expanded`. Hovering, focusing or tapping a skill lists the entries whose `tech` includes it. Skills with no match are plain text.

### Photos

A responsive grid with three clearly labelled placeholders. Delete the old three images. Each entry has `src`, `alt`, `caption`. The build resizes real photos to WebP and strips location metadata.

### Flappy Bird

Keep the game. Delete the leaderboard, score form, seeded names and score routes. Keep only a local best score. Load it when scrolled near. Space scrolls the page normally unless the game has focus.

## 7. Implementation steps

Each step follows the protocol in section 2.

| Step | Work | Passes when |
| --- | --- | --- |
| 0 | Create branch, add Playwright and the check script, record current screenshots | Check script runs and the branch is pushed |
| 1 | Static build; move content to the new shape; remove Express, SSE, splash, matrix, command drawer, visitor counter, leaderboard | All entries appear with JavaScript off; invalid JSON fails the build |
| 2 | Typography and responsive layout | No overflow from 320 to 1920px |
| 3 | Expandable rows, skill lookup, email, résumé button | Mouse, keyboard and touch all work; links match section 5 |
| 4 | Season chooser and five palettes | Contrast passes in all five; choice survives reload |
| 5 | Install packages; falling effect per season | Each season shows its effect; switching leaves one set of particles; none with reduced motion |
| 6 | Study the Type Garden reference; garden name | Name is selectable text; no overlap at three sizes |
| 7 | Terminal welcome with garden frame | Under 4 s; skip works; absent on second load |
| 8 | Butterflies | Both stay on screen after scroll and resize; links stay clickable |
| 9 | Flappy Bird | Plays by key and tap; no network calls |
| 10 | Photo placeholders and image processing | A test photo comes out resized with no location data |
| 11 | Metadata, 404, sitemap, README editing guide, deploy workflow | Lighthouse 90+ in all four categories on mobile |

After step 11, report the results, screenshots and remaining TODOs. Merge and deploy only after Sampurn approves. Deploy with GitHub Pages through Actions, so a failed build leaves the old site live. README must explain adding an entry, adding photos, changing seasons and updating the résumé through Drive's Manage versions.

## 8. To confirm with Sampurn

- [ ] sew.ai dates and two lines that are safe to publish
- [ ] Résumé Drive link, phone number removed
- [ ] Public email: the résumé and old site use different addresses
- [ ] Domain: the résumé links to sampurn.tech, the old site says sampurngupta.dev
- [ ] Whether to still show "open to roles"
- [ ] Proof for the "top 0.5%" Smart India Hackathon figure
- [ ] DevPrompt paper and RAG demo links open in a private window
