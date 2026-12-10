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

          const allLinks = [...(item.links || [])];
          if (item.caseStudy?.slug) {
            allLinks.unshift({ label: 'Case Study →', url: `/projects/${item.caseStudy.slug}.html`, internal: true });
          }

          const linksHtml = allLinks.length
            ? `<div class="entry-links">${allLinks
                .map((l) =>
                  l.internal
                    ? `<a class="case-study-btn" href="${escapeHtml(l.url)}">${escapeHtml(l.label)}</a>`
                    : `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)}</a>`
                )
                .join('')}</div>`
            : '';

          const techAttr = hasTech ? ` data-tech="${escapeHtml(item.tech.join(','))}"` : '';
          const isExpandable = hasDetails || hasTech || Boolean(item.result);
          const panelId = `panel-${secId}-${idx}`;

          const headerInner = `
          <div class="entry-row">
            <div class="entry-main">
              <span class="entry-title">${escapeHtml(item.title)}</span>${subtitleHtml ? ` <span class="entry-sep">·</span> ${subtitleHtml}` : ''}
            </div>
            ${metaHtml}
          </div>`;

          const headerHtml = isExpandable
            ? `<button type="button" class="entry-toggle" aria-expanded="true" aria-controls="${panelId}">${headerInner}</button>`
            : headerInner;

          const extraHtml = isExpandable
            ? `<div class="entry-extra" id="${panelId}">${resultHtml}${detailsHtml}${techHtml}${linksHtml}</div>`
            : linksHtml;

          return `
        <article class="entry-item" id="entry-${secId}-${idx}"${techAttr}>
          ${headerHtml}
          ${extraHtml}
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

function renderSkills(skills, sections, skillNotes = {}) {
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
        .map((skill) => {
          const note = skillNotes[skill];
          if (usedTech.has(skill) || note) {
            const noteAttr = note ? ` data-note="${escapeHtml(note)}"` : '';
            return `<button type="button" class="skill-chip skill-interactive" data-skill="${escapeHtml(skill)}"${noteAttr}>${escapeHtml(skill)}</button>`;
          }
          return `<span class="skill-chip skill-plain">${escapeHtml(skill)}</span>`;
        })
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

function photoSlug(filename) {
  const base = path.basename(filename, path.extname(filename));
  return base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function renderPhotos(photos) {
  return photos
    .map((p, idx) => {
      const hasSrc = p.src && p.src !== 'TODO';
      let resolvedSrc = '';
      if (hasSrc) {
        resolvedSrc = `/photos/${photoSlug(p.src)}.webp`;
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
  return seasons.order
    .map((key, idx) => {
      const item = seasons.items?.[key];
      const label = item?.label || key;
      return `<button type="button" role="radio" class="season-btn" data-season="${escapeHtml(key)}" data-index="${idx}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" aria-checked="${idx === 0 ? 'true' : 'false'}" tabindex="${idx === 0 ? '0' : '-1'}"><span class="season-dot" aria-hidden="true"></span></button>`;
    })
    .join('\n            ');
}

function renderJsonLd(content) {
  const domain = content.meta.domain || 'sampurn.tech';
  const baseUrl = `https://${domain}`;
  const social = content.meta?.social || {};
  const sameAs = [social.github, social.linkedin, social.leetcode, social.codechef].filter(Boolean);
  const allSkills = (content.skills || []).flatMap((g) => g.items || []);
  const projectsSec = (content.sections || []).find((s) => s.id === 'projects');
  const expSec = (content.sections || []).find((s) => s.id === 'experience');
  const eduSec = (content.sections || []).find((s) => s.id === 'education');

  const projectSchemas = (projectsSec?.items || []).map((p) => {
    const codeLink = (p.links || []).find((l) => l.label.toLowerCase().includes('code'))?.url;
    const demoLink = (p.links || []).find((l) => !l.label.toLowerCase().includes('code'))?.url;
    return {
      '@type': 'SoftwareSourceCode',
      name: p.title,
      description: [p.subtitle, p.result].filter(Boolean).join(' — '),
      ...(codeLink ? { codeRepository: codeLink } : {}),
      ...(demoLink ? { url: demoLink } : {}),
      ...(Array.isArray(p.tech) && p.tech.length ? { programmingLanguage: p.tech } : {}),
      author: { '@id': `${baseUrl}/#person` },
    };
  });

  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': `${baseUrl}/#person`,
        name: content.meta.name,
        jobTitle: content.meta.role,
        description: content.meta.intro.replace(/\s+/g, ' ').trim(),
        url: `${baseUrl}/`,
        image: `${baseUrl}/og-image-v2.png`,
        address: {
          '@type': 'PostalAddress',
          addressLocality: content.meta.location || 'India',
          addressCountry: 'IN',
        },
        alumniOf: {
          '@type': 'CollegeOrUniversity',
          name: 'BML Munjal University',
        },
        knowsAbout: allSkills,
        sameAs,
      },
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        url: `${baseUrl}/`,
        name: `${content.meta.name} · ${content.meta.role}`,
        description: content.meta.intro.replace(/\s+/g, ' ').trim(),
        publisher: { '@id': `${baseUrl}/#person` },
      },
      {
        '@type': 'ProfilePage',
        '@id': `${baseUrl}/#profile`,
        url: `${baseUrl}/`,
        name: `${content.meta.name} · Portfolio`,
        mainEntity: { '@id': `${baseUrl}/#person` },
        hasPart: projectSchemas,
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Who is ${content.meta.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `${content.meta.name} is a ${content.meta.role} based in ${content.meta.location}. ${content.meta.intro.replace(/\s+/g, ' ').trim()}`,
            },
          },
          {
            '@type': 'Question',
            name: `What projects has ${content.meta.name} built?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: (projectsSec?.items || [])
                .map((p) => `${p.title}: ${p.subtitle}${p.result ? ` (${p.result})` : ''}`)
                .join('; '),
            },
          },
          {
            '@type': 'Question',
            name: `What is ${content.meta.name}'s experience and education?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: [
                ...(expSec?.items || []).map((e) => `${e.title} at ${e.subtitle} (${e.date})`),
                ...(eduSec?.items || []).map((ed) => `${ed.title}, ${ed.subtitle} (${ed.date}, ${ed.result})`),
              ].join('; '),
            },
          },
        ],
      },
    ],
  };
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

function renderLlmsTxt(content, { full = false } = {}) {
  const domain = content.meta.domain || 'sampurn.tech';
  const baseUrl = `https://${domain}`;
  const social = content.meta?.social || {};
  const lines = [
    `# ${content.meta.name}`,
    '',
    `> ${content.meta.role} (${content.meta.location}). ${content.meta.intro.replace(/\s+/g, ' ').trim()}`,
    '',
    `- Portfolio: ${baseUrl}/`,
    `- Full AI Context: ${baseUrl}/llms-full.txt`,
    social.github ? `- GitHub: ${social.github}` : '',
    social.linkedin ? `- LinkedIn: ${social.linkedin}` : '',
    social.leetcode ? `- LeetCode: ${social.leetcode}` : '',
    social.codechef ? `- CodeChef: ${social.codechef}` : '',
    content.resumeUrl && content.resumeUrl !== 'TODO' ? `- Résumé: ${content.resumeUrl}` : '',
    '',
  ].filter((l) => l !== null && l !== undefined);

  for (const sec of content.sections || []) {
    lines.push(`## ${sec.heading}`);
    lines.push('');
    for (const item of sec.items || []) {
      const head = [item.title, item.subtitle].filter(Boolean).join(' — ');
      const meta = [item.date, item.result].filter(Boolean).join(' · ');
      const linkStr = (item.links || []).map((l) => `[${l.label}](${l.url})`).join(', ');
      lines.push(`- **${head}**${meta ? ` (${meta})` : ''}${linkStr ? ` — ${linkStr}` : ''}`);
      if (full && Array.isArray(item.details) && item.details.length) {
        for (const d of item.details) lines.push(`  - ${d}`);
      }
      if (full && Array.isArray(item.tech) && item.tech.length) {
        lines.push(`  - Tech: ${item.tech.join(', ')}`);
      }
    }
    lines.push('');
  }

  lines.push('## Skills');
  lines.push('');
  for (const g of content.skills || []) {
    lines.push(`- **${g.category}:** ${(g.items || []).join(', ')}`);
  }
  lines.push('');

  const projSec = (content.sections || []).find((s) => s.id === 'projects');
  const caseStudies = (projSec?.items || []).filter((it) => it.caseStudy?.slug);
  if (caseStudies.length > 0) {
    lines.push('## Case Studies');
    lines.push('');
    for (const csItem of caseStudies) {
      const cs = csItem.caseStudy;
      lines.push(`- [${csItem.title} Case Study](${baseUrl}/projects/${cs.slug}.html): ${cs.tagline}`);
      if (full) {
        for (const sec of cs.sections || []) {
          lines.push(`  - **${sec.heading}**`);
          for (const b of sec.bullets || []) {
            lines.push(`    - ${b}`);
          }
        }
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

function renderCaseStudyJsonLd(item, content) {
  const cs = item.caseStudy;
  const domain = content.meta.domain || 'sampurn.tech';
  const baseUrl = `https://${domain}`;
  const pageUrl = `${baseUrl}/projects/${cs.slug}.html`;
  const codeLink = (item.links || []).find((l) => l.label.toLowerCase().includes('code'))?.url;
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        headline: `${item.title} — Case Study`,
        description: cs.tagline || item.subtitle || '',
        url: pageUrl,
        image: `${baseUrl}/og-image-v2.png`,
        author: { '@type': 'Person', name: content.meta.name, url: `${baseUrl}/` },
        ...(Array.isArray(item.tech) && item.tech.length ? { keywords: item.tech.join(', ') } : {}),
        ...(codeLink ? { mainEntity: { '@type': 'SoftwareSourceCode', name: item.title, codeRepository: codeLink } } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: content.meta.name, item: `${baseUrl}/` },
          { '@type': 'ListItem', position: 2, name: `${item.title} Case Study`, item: pageUrl },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: (cs.sections || []).slice(0, 4).map((sec) => ({
          '@type': 'Question',
          name: `${item.title}: ${sec.heading}?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: (sec.bullets || []).join(' '),
          },
        })),
      },
    ],
  };
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

function renderCaseStudyPage(item, content, seasonStyles, seasonConfigJson) {
  const cs = item.caseStudy;
  const domain = content.meta.domain || 'sampurn.tech';
  const title = `${item.title} · Case Study · ${content.meta.name}`;
  const desc = cs.tagline || item.subtitle || '';
  const caseJsonLd = renderCaseStudyJsonLd(item, content);
  const linksHtml = (item.links || [])
    .map(
      (l) =>
        `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)}</a>`
    )
    .join('\n        ');
  const techHtml = (item.tech || [])
    .map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`)
    .join(' ');
  const sectionsHtml = (cs.sections || [])
    .map(
      (sec) => `
      <section class="portfolio-section">
        <h2 class="section-heading">${escapeHtml(sec.heading)}</h2>
        <ul class="case-bullets">
          ${(sec.bullets || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('\n          ')}
        </ul>
      </section>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <meta name="author" content="${escapeHtml(content.meta.name)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <link rel="canonical" href="https://${escapeHtml(domain)}/projects/${escapeHtml(cs.slug)}.html">
  <link rel="alternate" type="text/plain" title="LLMs.txt" href="https://${escapeHtml(domain)}/llms.txt">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:url" content="https://${escapeHtml(domain)}/projects/${escapeHtml(cs.slug)}.html">
  <meta property="og:image" content="https://${escapeHtml(domain)}/og-image-v2.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(desc)}">
  <meta name="twitter:image" content="https://${escapeHtml(domain)}/og-image-v2.png">
  <script type="application/ld+json">${caseJsonLd}</script>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/style.css">
  <style id="season-palettes">${seasonStyles}</style>
  <script>
    window.__SEASON_CONFIG__ = ${seasonConfigJson};
    (function () {
      var cfg = window.__SEASON_CONFIG__;
      var p = new URLSearchParams(location.search).get('season');
      var s = (p && cfg.order.indexOf(p) !== -1) ? p : null;
      if (!s) {
        try {
          var saved = localStorage.getItem('portfolio-season');
          if (saved && cfg.order.indexOf(saved) !== -1) s = saved;
        } catch (e) {}
      }
      if (!s) s = cfg.order[Math.floor(Math.random() * cfg.order.length)] || 'autumn';
      document.documentElement.setAttribute('data-season', s);
    })();
  </script>
</head>
<body>
  <div class="top-bars">
    <div class="top-left-nav">
      <a class="resume-pill" href="/">← Portfolio</a>
    </div>
    <nav class="top-nav" aria-label="Season controls">
      <div id="season-chooser" class="season-chooser" role="radiogroup" aria-label="Season">
        <span class="season-track" aria-hidden="true"></span>
        <span id="season-thumb" class="season-thumb" aria-hidden="true">❄️</span>
        ${renderSeasonChooser(content.seasons)}
        <span id="season-label" class="season-label" aria-live="polite">Winter</span>
      </div>
    </nav>
  </div>

  <main class="page-shell case-shell">
    <header class="case-header">
      <p class="case-kicker">${escapeHtml(item.date || 'Case Study')}${item.result ? ` · ${escapeHtml(item.result)}` : ''}</p>
      <h1 class="case-title">${escapeHtml(item.title)}</h1>
      <p class="case-tagline">${escapeHtml(desc)}</p>
      ${techHtml ? `<div class="entry-tech">${techHtml}</div>` : ''}
      ${linksHtml ? `<nav class="intro-links" aria-label="Project links">${linksHtml}</nav>` : ''}
    </header>

    ${sectionsHtml}

    <footer class="site-footer">
      <div class="footer-links">
        <a href="/">← Back to ${escapeHtml(content.meta.name)}</a>
      </div>
    </footer>
  </main>

  <script src="/theme.js" defer></script>
</body>
</html>`;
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

  let ogW = 1200;
  let ogH = 630;
  const ogPath = path.join(PUBLIC_DIR, 'og-image-v2.png');
  if (fs.existsSync(ogPath)) {
    try {
      const meta = await sharp(ogPath).metadata();
      if (meta.width && meta.height) {
        ogW = meta.width;
        ogH = meta.height;
      }
    } catch {}
  }

  const html = template
    .replaceAll('{{TITLE}}', escapeHtml(`${content.meta.name} · ${content.meta.role}`))
    .replaceAll('{{DESCRIPTION}}', escapeHtml(content.meta.intro))
    .replaceAll('{{DOMAIN}}', escapeHtml(content.meta.domain || 'sampurn.tech'))
    .replace('{{OG_WIDTH}}', String(ogW))
    .replace('{{OG_HEIGHT}}', String(ogH))
    .replace('{{JSON_LD}}', renderJsonLd(content))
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
    .replace('{{SKILLS_HTML}}', renderSkills(content.skills, content.sections, content.skillNotes))
    .replace('{{PHOTOS_HTML}}', renderPhotos(content.photos))
    .replace('{{FOOTER_LINKS}}', renderFooterLinks(content));

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, 'llms.txt'), renderLlmsTxt(content, { full: false }), 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, 'llms-full.txt'), renderLlmsTxt(content, { full: true }), 'utf8');

  // Generate project case-study pages
  const seasonStyles = renderSeasonStyles(content.seasons);
  const projectsSec = (content.sections || []).find((s) => s.id === 'projects');
  const caseItems = (projectsSec?.items || []).filter((it) => it.caseStudy?.slug);
  if (caseItems.length > 0) {
    const projectsDir = path.join(DIST_DIR, 'projects');
    fs.mkdirSync(projectsDir, { recursive: true });
    for (const item of caseItems) {
      const pageHtml = renderCaseStudyPage(item, content, seasonStyles, seasonConfigJson);
      fs.writeFileSync(path.join(projectsDir, `${item.caseStudy.slug}.html`), pageHtml, 'utf8');
    }
  }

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
        await processPhoto(path.join(photosSrcDir, file), path.join(photosDestDir, `${photoSlug(file)}.webp`));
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
