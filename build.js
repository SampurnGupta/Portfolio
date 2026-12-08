import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const CONTENT_PATH = path.join(ROOT, 'content.json');
const TEMPLATE_PATH = path.join(ROOT, 'template.html');
const SRC_DIR = path.join(ROOT, 'src');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function validateContent(data) {
  const required = ['meta', 'resumeUrl', 'terminal', 'seasons', 'sections', 'skills', 'photos'];
  for (const key of required) {
    if (!(key in data)) {
      throw new Error(`content.json is missing required top-level key: "${key}"`);
    }
  }
  if (!data.meta?.name || !data.meta?.role || !data.meta?.intro) {
    throw new Error('content.json meta must include name, role, and intro');
  }
  if (!Array.isArray(data.terminal?.lines) || data.terminal.lines.length === 0) {
    throw new Error('content.json terminal.lines must be a non-empty array');
  }
  if (!Array.isArray(data.seasons?.order) || data.seasons.order.length !== 5) {
    throw new Error('content.json seasons.order must contain 5 seasons');
  }
  if (!Array.isArray(data.sections) || data.sections.length === 0) {
    throw new Error('content.json sections must be a non-empty array');
  }
  for (const sec of data.sections) {
    if (!sec.heading || !Array.isArray(sec.items)) {
      throw new Error('Each section in content.json must have heading and items[]');
    }
    for (const item of sec.items) {
      if (!item.title) {
        throw new Error(`Item in section "${sec.heading}" is missing title`);
      }
    }
  }
  if (!Array.isArray(data.skills)) {
    throw new Error('content.json skills must be an array');
  }
  if (!Array.isArray(data.photos)) {
    throw new Error('content.json photos must be an array');
  }
}

function renderIntroLinks(content) {
  const social = content.meta?.social || {};
  const links = [];
  if (social.github) {
    links.push(`<a href="${escapeHtml(social.github)}" target="_blank" rel="noopener noreferrer">GitHub</a>`);
  }
  if (social.linkedin) {
    links.push(`<a href="${escapeHtml(social.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>`);
  }
  if (content.resumeUrl && content.resumeUrl !== 'TODO') {
    links.push(`<a href="${escapeHtml(content.resumeUrl)}" target="_blank" rel="noopener noreferrer">Résumé</a>`);
  }
  if (social.emailUser && social.emailDomain) {
    links.push(
      `<button type="button" class="link-btn" id="email-btn" data-u="${escapeHtml(social.emailUser)}" data-d="${escapeHtml(social.emailDomain)}">Email</button>`
    );
  }
  return links.join('\n          ');
}

function renderSections(sections) {
  return sections
    .map((sec) => {
      const secId = escapeHtml(sec.id || sec.heading.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
      const itemsHtml = sec.items
        .map((item, idx) => {
          const hasDetails = Array.isArray(item.details) && item.details.length > 0;
          const hasTech = Array.isArray(item.tech) && item.tech.length > 0;
          const hasLinks = Array.isArray(item.links) && item.links.length > 0;

          const subtitleHtml = item.subtitle
            ? `<span class="entry-subtitle">${escapeHtml(item.subtitle)}</span>`
            : '';
          const metaParts = [];
          if (item.date) metaParts.push(escapeHtml(item.date));
          const metaHtml = metaParts.length
            ? `<span class="entry-meta">${metaParts.join(' · ')}</span>`
            : '';

          const resultHtml = item.result
            ? `<p class="entry-result">${escapeHtml(item.result)}</p>`
            : '';

          const detailsHtml = hasDetails
            ? `<ul class="entry-details">${item.details
                .map((d) => `<li>${escapeHtml(d)}</li>`)
                .join('')}</ul>`
            : '';

          const techHtml = hasTech
            ? `<div class="entry-tech">${item.tech
                .map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`)
                .join(' ')}</div>`
            : '';

          const linksHtml = hasLinks
            ? `<div class="entry-links">${item.links
                .map(
                  (l) =>
                    `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)}</a>`
                )
                .join('')}</div>`
            : '';

          const techAttr = hasTech ? ` data-tech="${escapeHtml(item.tech.join(','))}"` : '';
          const isExpandable = hasDetails || hasTech;
          const panelId = `panel-${secId}-${idx}`;

          const headerInner = `
          <div class="entry-row">
            <div class="entry-main">
              <span class="entry-title">${escapeHtml(item.title)}</span>
              ${subtitleHtml ? ` · ${subtitleHtml}` : ''}
            </div>
            ${metaHtml}
          </div>
          ${resultHtml}`;

          const headerHtml = isExpandable
            ? `<button type="button" class="entry-toggle" aria-expanded="true" aria-controls="${panelId}">${headerInner}</button>`
            : headerInner;

          const extraHtml = isExpandable
            ? `<div class="entry-extra" id="${panelId}">${detailsHtml}${techHtml}</div>`
            : '';

          return `
        <article class="entry-item" id="entry-${secId}-${idx}"${techAttr}>
          ${headerHtml}
          ${extraHtml}
          ${linksHtml}
        </article>`;
        })
        .join('\n');

      return `
      <section id="section-${secId}" class="portfolio-section" aria-labelledby="heading-${secId}">
        <h2 id="heading-${secId}" class="section-heading">${escapeHtml(sec.heading)}</h2>
        ${itemsHtml}
      </section>`;
    })
    .join('\n');
}

function renderSkills(skills, sections) {
  const usedTech = new Set();
  for (const sec of sections) {
    for (const item of sec.items) {
      for (const t of item.tech || []) {
        usedTech.add(t);
      }
    }
  }
  return skills
    .map((group) => {
      const itemsHtml = (group.items || [])
        .map((skill) =>
          usedTech.has(skill)
            ? `<button type="button" class="skill-chip skill-interactive" data-skill="${escapeHtml(skill)}">${escapeHtml(skill)}</button>`
            : `<span class="skill-chip skill-plain">${escapeHtml(skill)}</span>`
        )
        .join(' ');
      return `
        <div class="skill-row">
          <span class="skill-cat">${escapeHtml(group.category)}</span>
          <span class="skill-items">${itemsHtml}</span>
        </div>`;
    })
    .join('\n');
}

export async function processPhoto(inputPath, outputPath) {
  await sharp(inputPath)
    .rotate() // Apply orientation before stripping EXIF
    .resize({ width: 960, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(outputPath);
}

function renderPhotos(photos) {
  return photos
    .map((p, idx) => {
      const hasSrc = p.src && p.src !== 'TODO';
      let resolvedSrc = '';
      if (hasSrc) {
        const base = path.basename(p.src, path.extname(p.src));
        resolvedSrc = `/photos/${base}.webp`;
      }
      const mediaHtml = resolvedSrc
        ? `<img class="photo-img" src="${escapeHtml(resolvedSrc)}" alt="${escapeHtml(p.alt || '')}" loading="lazy">`
        : `<div class="photo-placeholder" aria-label="${escapeHtml(p.alt || `Photo placeholder ${idx + 1}`)}">Photo ${idx + 1} placeholder</div>`;
      const captionHtml = p.caption
        ? `<figcaption class="photo-caption">${escapeHtml(p.caption)}</figcaption>`
        : '';
      return `
        <figure class="photo-card">
          ${mediaHtml}
          ${captionHtml}
        </figure>`;
    })
    .join('\n');
}

function renderSeasonStyles(seasons) {
  return seasons.order
    .map((key) => {
      const p = seasons.items?.[key]?.palette;
      if (!p) return '';
      return `:root[data-season="${escapeHtml(key)}"] {
  --bg: ${p.bg};
  --sky-gradient: ${p.sky};
  --text: ${p.text};
  --muted: ${p.muted};
  --accent: ${p.accent};
  --border: ${p.border};
  --surface: ${p.surface};
  --hover-bg: ${p.hoverBg};
  --bloom-1: ${p.bloom1};
  --bloom-2: ${p.bloom2};
  --stem: ${p.stem};
  --butterfly-tint: ${p.butterfly};
}`;
    })
    .join('\n');
}

function renderResumePill(content) {
  if (content.resumeUrl && content.resumeUrl !== 'TODO') {
    return `<a id="resume-pill" class="resume-pill" href="${escapeHtml(content.resumeUrl)}" target="_blank" rel="noopener noreferrer">Résumé ↗</a>`;
  }
  return `<button type="button" id="resume-pill" class="resume-pill" data-todo="true" title="Résumé link pending">Résumé</button>`;
}

function renderSeasonChooser(seasons) {
  const icons = {
    winter: '❄️',
    spring: '🌸',
    summer: '☀️',
    monsoon: '🌧️',
    autumn: '🍂',
  };
  return seasons.order
    .map((key, idx) => {
      const item = seasons.items?.[key];
      const label = item?.label || key;
      const icon = icons[key] || '🌿';
      return `<button type="button" role="radio" class="season-btn" data-season="${escapeHtml(key)}" data-index="${idx}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" aria-checked="${idx === 0 ? 'true' : 'false'}" tabindex="${idx === 0 ? '0' : '-1'}"><span class="season-icon" aria-hidden="true">${icon}</span></button>`;
    })
    .join('\n            ');
}

function renderFooterLinks(content) {
  const social = content.meta?.social || {};
  const links = [];
  if (social.leetcode) {
    links.push(`<a href="${escapeHtml(social.leetcode)}" target="_blank" rel="noopener noreferrer">LeetCode</a>`);
  }
  if (social.codechef) {
    links.push(`<a href="${escapeHtml(social.codechef)}" target="_blank" rel="noopener noreferrer">CodeChef</a>`);
  }
  if (social.github) {
    links.push(
      `<a href="${escapeHtml(social.github)}/Portfolio" target="_blank" rel="noopener noreferrer">Source</a>`
    );
  }
  return links.join('\n        ');
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

async function build() {
  let content;
  try {
    const raw = fs.readFileSync(CONTENT_PATH, 'utf8');
    content = JSON.parse(raw);
    validateContent(content);
  } catch (err) {
    console.error(`Build failed: ${err.message}`);
    process.exit(1);
  }

  const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');

  const seasonConfigJson = JSON.stringify({
    order: content.seasons.order,
    defaultByMonth: content.seasons.defaultByMonth,
    items: Object.fromEntries(
      content.seasons.order.map((k) => [
        k,
        {
          label: content.seasons.items[k].label,
          weather: content.seasons.items[k].weather,
          palette: content.seasons.items[k].palette,
        },
      ])
    ),
  });

  const html = template
    .replaceAll('{{TITLE}}', escapeHtml(`${content.meta.name} · ${content.meta.role}`))
    .replaceAll('{{DESCRIPTION}}', escapeHtml(content.meta.intro))
    .replaceAll('{{DOMAIN}}', escapeHtml(content.meta.domain || 'sampurngupta.dev'))
    .replace('{{SEASON_STYLES}}', renderSeasonStyles(content.seasons))
    .replace('{{SEASON_CONFIG}}', seasonConfigJson)
    .replace('{{TERMINAL_LINES}}', JSON.stringify(content.terminal.lines))
    .replaceAll('{{NAME}}', escapeHtml(content.meta.name))
    .replaceAll('{{ROLE}}', escapeHtml(content.meta.role))
    .replaceAll('{{LOCATION}}', escapeHtml(content.meta.location || ''))
    .replace('{{RESUME_PILL}}', renderResumePill(content))
    .replace('{{SEASON_CHOOSER}}', renderSeasonChooser(content.seasons))
    .replaceAll('{{INTRO}}', escapeHtml(content.meta.intro))
    .replace('{{INTRO_LINKS}}', renderIntroLinks(content))
    .replace('{{SECTIONS_HTML}}', renderSections(content.sections))
    .replace('{{SKILLS_HTML}}', renderSkills(content.skills, content.sections))
    .replace('{{PHOTOS_HTML}}', renderPhotos(content.photos))
    .replace('{{FOOTER_LINKS}}', renderFooterLinks(content));

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf8');

  // Copy src/ static files (excluding src/photos which are processed to WebP)
  for (const entry of fs.readdirSync(SRC_DIR, { withFileTypes: true })) {
    if (entry.name === 'photos') continue;
    const srcPath = path.join(SRC_DIR, entry.name);
    const destPath = path.join(DIST_DIR, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }

  // Process any real photos in src/photos/ -> dist/photos/*.webp (resized, stripped of EXIF/location)
  const photosSrcDir = path.join(SRC_DIR, 'photos');
  const photosDestDir = path.join(DIST_DIR, 'photos');
  if (fs.existsSync(photosSrcDir)) {
    fs.mkdirSync(photosDestDir, { recursive: true });
    for (const file of fs.readdirSync(photosSrcDir)) {
      if (/\.(jpe?g|png|webp|avif|tiff?)$/i.test(file)) {
        const base = path.basename(file, path.extname(file));
        await processPhoto(path.join(photosSrcDir, file), path.join(photosDestDir, `${base}.webp`));
      }
    }
  }

  // Copy public/ static assets (favicon, og-image, robots, sitemap, etc.)
  copyDirRecursive(PUBLIC_DIR, DIST_DIR);

  // Copy root 404.html if present
  const root404 = path.join(ROOT, '404.html');
  if (fs.existsSync(root404)) {
    fs.copyFileSync(root404, path.join(DIST_DIR, '404.html'));
  }

  // Copy ESM vendor files for falling-leaves and @nicolhetti/falling-snowflakes
  const vendorPackages = [
    { pkg: 'falling-leaves', out: 'falling-leaves' },
    { pkg: '@nicolhetti/falling-snowflakes', out: 'falling-snowflakes' },
  ];
  for (const { pkg, out } of vendorPackages) {
    const srcDist = path.join(ROOT, 'node_modules', pkg, 'dist');
    const destVendor = path.join(DIST_DIR, 'vendor', out);
    fs.mkdirSync(destVendor, { recursive: true });
    for (const file of fs.readdirSync(srcDist)) {
      if (file.endsWith('.js') && (file === 'index.js' || file.startsWith('chunk-'))) {
        fs.copyFileSync(path.join(srcDist, file), path.join(destVendor, file));
      }
    }
  }

  console.log('Build succeeded: dist/ generated.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
