(function () {
  // 1. Multilingual name cycle (subtle, like vaibhaav.in)
  const scriptsEl = document.getElementById('name-scripts');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (scriptsEl) {
    const names = [
      'सम्पूर्ण गुप्ता',
      'सम्पूर्णगुप्तः',
      'サンプルン・グプタ',
      '샘푸른 굽타',
      'سمپورن گپتا',
      'Sampurn Gupta',
    ];
    let idx = 0;
    scriptsEl.textContent = names[0];
    if (!reducedMotion) {
      setInterval(() => {
        idx = (idx + 1) % names.length;
        scriptsEl.style.opacity = '0';
        setTimeout(() => {
          scriptsEl.textContent = names[idx];
          scriptsEl.style.opacity = '1';
        }, 90);
      }, 1050);
    }
  }

  // 2. Expandable rows (click/tap/Enter/Space + hover-to-preview for Projects & Education)
  const toggles = document.querySelectorAll('.entry-toggle[aria-controls]');
  toggles.forEach((btn) => {
    const panelId = btn.getAttribute('aria-controls');
    const panel = panelId ? document.getElementById(panelId) : null;
    if (!panel) return;

    btn.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    let pinned = false;

    btn.addEventListener('click', () => {
      pinned = !pinned;
      btn.setAttribute('aria-expanded', String(pinned));
      panel.hidden = !pinned;
    });

    const item = btn.closest('.entry-item');
    const inHoverSection =
      item && item.closest('#section-experience, #section-projects, #section-recognition, #section-education');
    if (inHoverSection) {
      item.addEventListener('mouseenter', () => {
        btn.setAttribute('aria-expanded', 'true');
        panel.hidden = false;
      });
      item.addEventListener('mouseleave', () => {
        if (!pinned) {
          btn.setAttribute('aria-expanded', 'false');
          panel.hidden = true;
        }
      });
    }
  });

  // 3. Skill lookup
  const skillButtons = document.querySelectorAll('.skill-interactive[data-skill]');
  const matchesBox = document.getElementById('skill-matches');
  const entries = Array.from(document.querySelectorAll('.entry-item[data-tech]'));

  function showSkillMatches(skill, activeBtn) {
    if (!matchesBox) return;
    skillButtons.forEach((b) => b.classList.toggle('is-active', b === activeBtn));

    const matched = entries.filter((el) => {
      const list = (el.getAttribute('data-tech') || '').split(',').map((s) => s.trim());
      return list.includes(skill);
    });

    const note = activeBtn?.getAttribute('data-note') || '';
    if (matched.length === 0 && !note) {
      matchesBox.hidden = true;
      matchesBox.textContent = '';
      return;
    }

    matchesBox.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'skill-matches-label';
    label.textContent = `${skill} (Used in): `;
    matchesBox.appendChild(label);

    matched.forEach((el, idx) => {
      const titleEl = el.querySelector('.entry-title');
      const title = titleEl ? titleEl.textContent.trim() : el.id;
      const link = document.createElement('a');
      link.href = `#${el.id}`;
      link.className = 'skill-match-link';
      link.textContent = title;
      link.addEventListener('click', () => {
        const toggle = el.querySelector('.entry-toggle[aria-controls]');
        const panelId = toggle?.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        if (toggle && panel) {
          toggle.setAttribute('aria-expanded', 'true');
          panel.hidden = false;
        }
      });
      matchesBox.appendChild(link);
      if (idx < matched.length - 1) {
        matchesBox.appendChild(document.createTextNode(' · '));
      }
    });
    if (note) {
      if (matched.length > 0) matchesBox.appendChild(document.createTextNode(' · '));
      matchesBox.appendChild(document.createTextNode(note));
    }
    matchesBox.hidden = false;
  }

  skillButtons.forEach((btn) => {
    const skill = btn.getAttribute('data-skill');
    if (!skill) return;
    btn.addEventListener('mouseenter', () => showSkillMatches(skill, btn));
    btn.addEventListener('focus', () => showSkillMatches(skill, btn));
    btn.addEventListener('click', () => showSkillMatches(skill, btn));
  });

  // 4. JS-assembled Email
  const emailBtn = document.getElementById('email-btn');
  if (emailBtn) {
    emailBtn.addEventListener('click', async () => {
      const u = emailBtn.getAttribute('data-u') || '';
      const d = emailBtn.getAttribute('data-d') || '';
      if (!u || !d) return;
      const addr = `${u}@${d}`;
      emailBtn.textContent = addr;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(addr);
          emailBtn.setAttribute('aria-label', `Copied ${addr} to clipboard`);
        }
      } catch {
        // Clipboard optional; email is still revealed in button text
      }
    });
  }
  // 4b. Top-left Résumé pill fallback when resumeUrl is TODO
  const resumePill = document.getElementById('resume-pill');
  if (resumePill && resumePill.getAttribute('data-todo') === 'true') {
    resumePill.addEventListener('click', () => {
      const prev = resumePill.textContent;
      resumePill.textContent = 'Résumé link coming soon';
      setTimeout(() => {
        resumePill.textContent = prev;
      }, 2200);
    });
  }

  // 5. Lazy-load Flappy Bird when scrolled near
  const flappyMount = document.getElementById('flappy-mount');
  if (flappyMount) {
    let flappyLoaded = false;
    const loadFlappy = () => {
      if (flappyLoaded) return;
      flappyLoaded = true;
      const script = document.createElement('script');
      script.src = '/flappy.js';
      script.defer = true;
      document.body.appendChild(script);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect();
            loadFlappy();
          }
        },
        { rootMargin: '250px' }
      );
      io.observe(flappyMount);
    } else {
      loadFlappy();
    }
  }
  // 6. Text streaming reveal across all page content
  function startTextStream() {
    if (reducedMotion) return;
    const blocks = Array.from(
      document.querySelectorAll(
        '.intro-text, .intro-links, .section-heading, .entry-item, .skill-row, .photos-grid, .flappy-mount, .footer-links'
      )
    );
    if (blocks.length === 0) return;

    const introEl = document.querySelector('.intro-text');
    const fullIntro = introEl ? introEl.textContent : '';
    if (introEl && fullIntro) {
      introEl.textContent = '';
    }

    blocks.forEach((el) => el.classList.add('stream-pending'));

    let delay = 0;
    const timers = [];
    let finished = false;

    function finishAll() {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      if (introEl && fullIntro) introEl.textContent = fullIntro;
      blocks.forEach((el) => {
        el.classList.remove('stream-pending');
        el.classList.add('stream-visible');
      });
    }

    // Stream intro text character-by-character quickly (~600ms), then cascade rows
    if (introEl && fullIntro) {
      introEl.classList.remove('stream-pending');
      introEl.classList.add('stream-visible');
      const chunk = Math.max(2, Math.ceil(fullIntro.length / 28));
      for (let i = chunk; i <= fullIntro.length + chunk; i += chunk) {
        const end = Math.min(fullIntro.length, i);
        timers.push(
          setTimeout(() => {
            if (!finished) introEl.textContent = fullIntro.slice(0, end);
          }, delay)
        );
        delay += 22;
      }
    }

    blocks.forEach((el) => {
      if (el === introEl) return;
      timers.push(
        setTimeout(() => {
          if (!finished) {
            el.classList.remove('stream-pending');
            el.classList.add('stream-visible');
          }
        }, delay)
      );
      delay += el.classList.contains('section-heading') ? 75 : 42;
    });

    window.addEventListener('pointerdown', finishAll, { once: true });
    window.addEventListener('keydown', finishAll, { once: true });
  }

  if (document.getElementById('terminal-welcome')) {
    window.addEventListener('welcomeclosed', startTextStream, { once: true });
  } else {
    startTextStream();
  }
})();
