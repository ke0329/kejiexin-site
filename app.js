/**
 * KEJIEXIN Personal Website Main Script
 * - Larger Q-Bouncy WebGL Headshot (quadHalf: 0.76, 17 aligned expressions, UV-space blush)
 * - 5-city (26 photos) portfolio + city filter wall + full-screen lightbox
 * - Real CS2 MP4 highlight video theater (集锦一 / 集锦二) + Steam ID copy
 * - 3 beautified social cards (小红书, 抖音/TikTok, Instagram)
 */
(function () {
  'use strict';

  const DATA = window.KE_SITE_DATA;
  const PHOTO_BY_ID = Object.fromEntries(DATA.photos.map((p) => [p.id, p]));

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // ======================== Toast Helper ========================
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // ======================== Lightbox (Photos & QR Zoom) ========================
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lbImg');
  const lbCaption = document.getElementById('lbCaption');
  const lbClose = document.getElementById('lbClose');
  const lbPrev = document.getElementById('lbPrev');
  const lbNext = document.getElementById('lbNext');

  let lbItems = [];
  let lbIndex = 0;

  function renderLightboxItem() {
    const item = lbItems[lbIndex];
    if (!item) return;
    lbImg.src = item.src;
    lbImg.alt = item.caption || '';
    lbCaption.textContent = item.caption || '';
    const multi = lbItems.length > 1;
    lbPrev.classList.toggle('hidden', !multi);
    lbNext.classList.toggle('hidden', !multi);
  }

  function openLightbox(items, startIndex) {
    lbItems = items;
    lbIndex = startIndex || 0;
    renderLightboxItem();
    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
  }

  function closeLightbox() {
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
  }

  lbClose.addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  lbPrev.addEventListener('click', () => {
    if (lbItems.length < 2) return;
    lbIndex = (lbIndex - 1 + lbItems.length) % lbItems.length;
    renderLightboxItem();
  });
  lbNext.addEventListener('click', () => {
    if (lbItems.length < 2) return;
    lbIndex = (lbIndex + 1) % lbItems.length;
    renderLightboxItem();
  });
  window.addEventListener('keydown', (e) => {
    if (!lightbox.classList.contains('open')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') lbPrev.click();
    if (e.key === 'ArrowRight') lbNext.click();
  });

  const ALL_PHOTO_LB_ITEMS = DATA.photos.map((p) => ({
    src: p.src,
    caption: `${p.title}，${p.location}，${p.desc}`
  }));

  function openPhotoById(id) {
    const idx = DATA.photos.findIndex((p) => p.id === id);
    openLightbox(ALL_PHOTO_LB_ITEMS, Math.max(0, idx));
  }

  // ======================== 1. Dual-Row Scroll Marquee (All 5 Cities) ========================
  const row1El = document.getElementById('marqueeRow1');
  const row2El = document.getElementById('marqueeRow2');
  const marqueeRow1Ids = ['hk-peninsula', 'sh-disney', 'nj-pigeons', 'xm-twintowers', 'bj-corner-tower', 'sh-bund', 'bj-hogwarts'];
  const marqueeRow2Ids = ['hk-victoria', 'sh-lujiazui', 'nj-wutong-bus', 'xm-bookstore', 'bj-taihe-hall', 'nj-old-street', 'bj-universal-globe'];

  function buildMarqueeRow(ids, container) {
    const items = ids.map((id) => PHOTO_BY_ID[id]).filter(Boolean);
    const repeated = [...items, ...items, ...items];
    repeated.forEach((p) => {
      const tile = document.createElement('div');
      tile.className = 'marquee-tile';
      tile.innerHTML = `<img src="${p.src}" alt="${p.title}" loading="lazy" />`;
      tile.addEventListener('click', () => openPhotoById(p.id));
      container.appendChild(tile);
    });
  }
  buildMarqueeRow(marqueeRow1Ids, row1El);
  buildMarqueeRow(marqueeRow2Ids, row2El);

  // ======================== 2. About Scroll Char-Reveal Text ========================
  const textContainer = document.getElementById('animatedText');
  DATA.profile.aboutText.split('').forEach((char) => {
    const span = document.createElement('span');
    span.className = 'char';
    const ph = document.createElement('span');
    ph.className = 'char-placeholder';
    ph.textContent = char === ' ' ? '\u00A0' : char;
    const vis = document.createElement('span');
    vis.className = 'char-visible';
    vis.textContent = char === ' ' ? '\u00A0' : char;
    span.appendChild(ph);
    span.appendChild(vis);
    textContainer.appendChild(span);
  });

  // ======================== 3. Hobbies / Interests Sheet ========================
  const hobbiesList = document.getElementById('hobbiesList');
  DATA.hobbies.forEach((item, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'service-item-wrap fade-in';
    wrap.style.setProperty('--fade-y', '28px');
    wrap.dataset.delay = String(i * 75);
    wrap.innerHTML = `
      ${i > 0 ? '<div class="service-divider"></div>' : ''}
      <div class="service-item">
        <span class="service-number">${item.number}</span>
        <div class="service-info">
          <div class="service-head">
            <span class="service-name">${item.name}</span>
            <span class="service-en">${item.en}</span>
          </div>
          <p class="service-desc">${item.description}</p>
        </div>
      </div>
    `;
    hobbiesList.appendChild(wrap);
  });

  // ======================== 4. 5-City Portfolio Chapters + 26-Photo Filterable Wall ========================
  const chaptersEl = document.getElementById('portfolioChapters');
  DATA.portfolioChapters.forEach((ch, index) => {
    const col1Photos = ch.col1.map((id) => PHOTO_BY_ID[id]).filter(Boolean);
    const pRight = PHOTO_BY_ID[ch.col2];
    const col1Html = col1Photos.map((p) => `
      <div class="photo-frame" data-photo-id="${p.id}">
        <img src="${p.src}" alt="${p.title}" loading="lazy" />
        <span class="photo-badge">${p.title} · ${p.location}</span>
      </div>
    `).join('');

    const container = document.createElement('div');
    container.className = 'project-card-container';
    container.innerHTML = `
      <article class="project-card" style="top: ${index * 16}px;" data-project-index="${index}">
        <div class="project-card-header">
          <div class="project-card-meta">
            <span class="project-card-number">${ch.number}</span>
            <div class="project-card-info">
              <span class="project-card-category">${ch.category}</span>
              <h3 class="project-card-name">${ch.name}</h3>
            </div>
          </div>
          <p class="project-card-summary">${ch.summary}</p>
        </div>
        <div class="project-card-images">
          <div class="project-card-col1 ${col1Photos.length === 1 ? 'single-photo' : ''}">
            ${col1Html}
          </div>
          <div class="project-card-col2">
            <div class="photo-frame" data-photo-id="${pRight.id}">
              <img src="${pRight.src}" alt="${pRight.title}" loading="lazy" />
              <span class="photo-badge">${pRight.title} · ${pRight.location}</span>
            </div>
          </div>
        </div>
      </article>
    `;
    container.querySelectorAll('[data-photo-id]').forEach((el) => {
      el.addEventListener('click', () => openPhotoById(el.dataset.photoId));
    });
    chaptersEl.appendChild(container);
  });

  // City Filter Tabs + Full 26-Photo Wall
  const cityFilterBar = document.getElementById('cityFilterBar');
  const allPhotosGrid = document.getElementById('allPhotosGrid');
  const galleryHeading = document.getElementById('galleryHeading');
  let activeCity = '全部';

  function renderCityPhotos() {
    const filtered = activeCity === '全部'
      ? DATA.photos
      : DATA.photos.filter((p) => p.city === activeCity);
    const lbSubset = filtered.map((p) => ({
      src: p.src,
      caption: `${p.title}，${p.location}，${p.desc}`
    }));

    galleryHeading.textContent = activeCity === '全部'
      ? `全部 ${filtered.length} 张城市旅拍墙`
      : `${activeCity}旅拍（${filtered.length} 张）`;

    allPhotosGrid.innerHTML = '';
    filtered.forEach((p, idx) => {
      const fig = document.createElement('figure');
      fig.className = 'gallery-thumb';
      fig.innerHTML = `
        <img src="${p.src}" alt="${p.title}" loading="lazy" />
        <figcaption>${p.title} · ${p.location}</figcaption>
      `;
      fig.addEventListener('click', () => openLightbox(lbSubset, idx));
      allPhotosGrid.appendChild(fig);
    });
  }

  DATA.cities.forEach((city) => {
    const count = city === '全部'
      ? DATA.photos.length
      : DATA.photos.filter((p) => p.city === city).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'city-tab' + (city === activeCity ? ' active' : '');
    btn.textContent = `${city} (${count})`;
    btn.addEventListener('click', () => {
      activeCity = city;
      cityFilterBar.querySelectorAll('.city-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderCityPhotos();
    });
    cityFilterBar.appendChild(btn);
  });
  renderCityPhotos();

  // ======================== 5. Game Player (Real CS2 MP4 Clips + Steam ID Copy) ========================
  const playlistEl = document.getElementById('videoPlaylist');
  const realVideo = document.getElementById('realVideoPlayer');
  const theaterBadge = document.getElementById('theaterBadge');
  const theaterHint = document.getElementById('theaterHint');
  const clipMapPill = document.getElementById('clipMapPill');
  const clipTitle = document.getElementById('clipTitle');
  const clipSummary = document.getElementById('clipSummary');
  const btnCopySteam = document.getElementById('btnCopySteam');

  let activeClipIdx = 0;

  function selectClip(idx, autoplay) {
    activeClipIdx = idx;
    const clip = DATA.gamingVideos[idx];
    if (!clip) return;

    clipMapPill.textContent = clip.map;
    clipTitle.textContent = clip.title;
    clipSummary.textContent = clip.summary;
    theaterBadge.textContent = `CS2 实录 · ${clip.title}`;
    theaterHint.textContent = `地图 ${clip.map}`;

    playlistEl.querySelectorAll('.playlist-item').forEach((btn, i) => {
      btn.classList.toggle('active', i === idx);
      const badge = btn.querySelector('.playlist-badge');
      if (badge) badge.textContent = i === idx ? '播放中' : '点击切换';
    });

    const cleanSrc = encodeURI(clip.videoSrc);
    if (autoplay) {
      if (realVideo.getAttribute('data-clean-src') !== cleanSrc || realVideo.preload !== 'auto') {
        realVideo.pause();
        realVideo.setAttribute('data-clean-src', cleanSrc);
        realVideo.preload = 'auto';
        realVideo.src = cleanSrc;
        realVideo.load();
      }
      realVideo.play().catch(() => {});
    } else if (realVideo.getAttribute('data-clean-src') !== cleanSrc) {
      realVideo.pause();
      realVideo.setAttribute('data-clean-src', cleanSrc);
      realVideo.preload = 'none';
      realVideo.src = cleanSrc;
    }
  }

  // Lazy-load video metadata only when user scrolls near the gaming section
  const gamingSectionEl = document.getElementById('gaming');
  if (gamingSectionEl && realVideo) {
    const vidObs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        if (realVideo.preload === 'none') {
          realVideo.preload = 'metadata';
          const curSrc = realVideo.getAttribute('data-clean-src');
          if (curSrc && !realVideo.src.includes('#t=')) {
            realVideo.src = `${curSrc}#t=0.8`;
          }
        }
        vidObs.disconnect();
      }
    }, { rootMargin: '200px 0px' });
    vidObs.observe(gamingSectionEl);
  }

  DATA.gamingVideos.forEach((clip, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'playlist-item' + (idx === 0 ? ' active' : '');
    btn.innerHTML = `
      <strong>${clip.title}</strong>
      <span class="playlist-badge">${idx === 0 ? '播放中' : '点击切换'}</span>
    `;
    btn.addEventListener('click', () => selectClip(idx, true));
    playlistEl.appendChild(btn);
  });
  selectClip(0, false);

  if (btnCopySteam) {
    btnCopySteam.addEventListener('click', async () => {
      const id = DATA.profile.steamId;
      try {
        await navigator.clipboard.writeText(id);
        showToast(`已复制 Steam ID：${id}`);
      } catch (_) {
        showToast(`Steam ID：${id}`);
      }
    });
  }

  // ======================== 6. Beautified 3 Social Cards (No Twitter) ========================
  const socialGrid = document.getElementById('socialGrid');
  DATA.socials.forEach((s, idx) => {
    const card = document.createElement('article');
    card.className = 'social-card fade-in';
    card.style.setProperty('--fade-y', '22px');
    card.dataset.delay = String(idx * 35);

    const primaryAction = s.href
      ? `<a class="social-btn primary" href="${s.href}" target="_blank" rel="noopener noreferrer">${s.actionLabel} ↗</a>`
      : `<button class="social-btn primary" type="button" data-zoom-social="${s.id}">${s.actionLabel}</button>`;

    card.innerHTML = `
      <div class="social-card-head">
        <span class="social-platform">${s.platform}</span>
        <span class="social-tag">${s.badge}</span>
      </div>
      <div class="social-mockup" data-zoom-social="${s.id}">
        <img src="${s.cardImg}" alt="${s.platform} 个人名片" loading="lazy" />
        <span class="social-zoom-hint">点击放大</span>
      </div>
      <div class="social-meta">
        <div class="social-name">${s.displayName}</div>
        <div class="social-handle">${s.handle}</div>
      </div>
      <div class="social-actions">
        <button class="social-btn" type="button" data-copy="${s.copyValue}">复制账号</button>
        ${primaryAction}
      </div>
    `;

    card.querySelectorAll('[data-zoom-social]').forEach((el) => {
      el.addEventListener('click', () => {
        openLightbox([{ src: s.cardImg, caption: `${s.platform}，${s.displayName}，${s.handle}` }], 0);
      });
    });
    card.querySelector('[data-copy]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(s.copyValue);
        showToast(`已复制 ${s.platform} 账号：${s.copyValue}`);
      } catch (_) {
        showToast(`${s.platform} 账号：${s.copyValue}`);
      }
    });

    socialGrid.appendChild(card);
  });

  // ======================== Scroll Effects & Active Nav ========================
  const fadeObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const delay = parseInt(entry.target.dataset.delay || '0', 10);
        setTimeout(() => entry.target.classList.add('visible'), delay);
        fadeObserver.unobserve(entry.target);
      }
    });
  }, { rootMargin: '160px 0px', threshold: 0 });
  document.querySelectorAll('.fade-in').forEach((el) => fadeObserver.observe(el));

  const marqueeSection = document.getElementById('marqueeSection');
  const portfolioSection = document.getElementById('portfolio');
  const navLinkEls = Array.from(document.querySelectorAll('.nav-link[data-section]'));
  const navSectionIds = ['home', 'about', 'portfolio', 'gaming', 'contact'];

  function onScroll() {
    if (marqueeSection) {
      const rect = marqueeSection.getBoundingClientRect();
      const top = window.scrollY + rect.top;
      const scrolled = window.scrollY - top + window.innerHeight;
      const offset = scrolled * 0.24;
      row1El.style.transform = `translateX(${offset - 360}px)`;
      row2El.style.transform = `translateX(${-(offset - 120)}px)`;
    }

    if (textContainer) {
      const rect = textContainer.getBoundingClientRect();
      const viewH = window.innerHeight;
      const start = viewH * 0.85;
      const end = viewH * 0.22;
      const progress = clamp((start - rect.top) / Math.max(rect.height + (start - end), 1), 0, 1);
      const chars = textContainer.querySelectorAll('.char-visible');
      const total = chars.length;
      chars.forEach((el, i) => {
        const cp = i / total;
        const cStart = Math.max(0, cp - 0.10);
        const cEnd = Math.min(1, cp + 0.05);
        let op = 0.22;
        if (progress >= cEnd) op = 1;
        else if (progress > cStart) op = 0.22 + 0.78 * ((progress - cStart) / (cEnd - cStart));
        el.style.opacity = op;
      });
    }

    if (portfolioSection && window.innerWidth > 900 && window.innerHeight > 780) {
      const rect = portfolioSection.getBoundingClientRect();
      const maxScroll = Math.max(1, portfolioSection.scrollHeight - window.innerHeight);
      const progress = clamp(-rect.top / maxScroll, 0, 1);
      const cards = document.querySelectorAll('.project-card');
      const total = cards.length;
      cards.forEach((card) => {
        const idx = parseInt(card.dataset.projectIndex, 10);
        const rStart = idx / total;
        const targetScale = 1 - (total - 1 - idx) * 0.02;
        let sc = 1;
        if (progress > rStart) {
          sc = 1 - (1 - targetScale) * ((progress - rStart) / Math.max(0.01, 1 - rStart));
        }
        card.style.transform = `scale(${clamp(sc, targetScale, 1)})`;
      });
    }

    let currentSec = 'home';
    const marker = window.scrollY + window.innerHeight * 0.32;
    navSectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.offsetTop <= marker) currentSec = id;
    });
    navLinkEls.forEach((a) => {
      a.classList.toggle('active', a.dataset.section === currentSec);
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ======================== Interactive WebGL Headshot ========================
  const EXPRESSIONS = [
    { id: 'neutral',         file: './assets/expressions/neutral.webp' },
    { id: 'smile',           file: './assets/expressions/smile.webp' },
    { id: 'laugh',           file: './assets/expressions/laugh.webp' },
    { id: 'surprised',       file: './assets/expressions/surprised.webp' },
    { id: 'scared',          file: './assets/expressions/scared.webp' },
    { id: 'angry',           file: './assets/expressions/angry.webp' },
    { id: 'pain',            file: './assets/expressions/pain.webp' },
    { id: 'closed',          file: './assets/expressions/closed.webp' },
    { id: 'wink',            file: './assets/expressions/wink.webp' },
    { id: 'look_up',         file: './assets/expressions/look_up.webp' },
    { id: 'look_down',       file: './assets/expressions/look_down.webp' },
    { id: 'look_left',       file: './assets/expressions/look_left.webp' },
    { id: 'look_right',      file: './assets/expressions/look_right.webp' },
    { id: 'look_up_left',    file: './assets/expressions/look_up_left.webp' },
    { id: 'look_up_right',   file: './assets/expressions/look_up_right.webp' },
    { id: 'look_down_left',  file: './assets/expressions/look_down_left.webp' },
    { id: 'look_down_right', file: './assets/expressions/look_down_right.webp' }
  ];
  const SCREEN_GAZE_TO_ASSET = {
    center:     'neutral',
    up:         'look_up',
    down:       'look_down',
    left:       'look_left',
    right:      'look_right',
    up_left:    'look_up_left',
    up_right:   'look_up_right',
    down_left:  'look_down_left',
    down_right: 'look_down_right'
  };

  const canvas = document.getElementById('head-canvas');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingText = document.getElementById('loading-text');

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load ' + src));
      img.src = src;
    });
  }

  // Enlarged rest quad (quadHalf: 0.76); lighter 32x32 mesh on mobile for 60fps smoothness
  const isMobileViewport = window.innerWidth <= 760;
  const engine = new window.WebGLHeadEngine(canvas, { gridN: isMobileViewport ? 32 : 52, quadHalf: 0.76 });

  const drag = {
    active: false,
    pointerId: null,
    grabUV: { u: 0.5, v: 0.5 },
    startNDC: { x: 0, y: 0 },
    startClient: { x: 0, y: 0 },
    currDeltaNDC: { x: 0, y: 0 },
    currDistPx: 0,
    peakDistPx: 0,
    peakPullNorm: 0,
    hasDeformed: false,
    recentDragTimestamps: []
  };

  const blushState = {
    phase: 'idle',
    u: 0.5,
    v: 0.5,
    dirX: 1.0,
    dirY: 0.0,
    stretch: 0.0,
    radius: 0.140,
    intensity: 0.0,
    peakTarget: 0.0,
    phaseTimer: 0.0,
    peakDuration: 0.22,
    holdDuration: 0.34,
    fadeDuration: 4.2,
    peakStartIntensity: 0.0
  };

  function beginNewBlushAt(u, v) {
    blushState.u = u;
    blushState.v = v;
    blushState.dirX = 1.0;
    blushState.dirY = 0.0;
    blushState.stretch = 0.0;
    blushState.radius = 0.140;
    blushState.intensity = 0.08;
    blushState.peakTarget = 0.62;
    blushState.phase = 'building';
    blushState.phaseTimer = 0;
  }

  function triggerBlushReboundPeak(peakPullNorm) {
    const target = clamp(0.62 + peakPullNorm * 0.36, 0.62, 0.98);
    blushState.peakTarget = clamp(Math.max(target, blushState.intensity + 0.16), 0.62, 0.98);
    blushState.peakStartIntensity = blushState.intensity;
    blushState.phase = 'peaking';
    blushState.phaseTimer = 0;
    blushState.peakDuration = 0.22;
    blushState.holdDuration = 0.32 + peakPullNorm * 0.18;
    blushState.fadeDuration = 3.8 + peakPullNorm * 1.4;
  }

  function updateBlush(dt) {
    if (blushState.phase === 'idle') {
      blushState.intensity = 0;
      return;
    }
    if (blushState.phase === 'building') {
      const dragCap = clamp(0.32 + drag.peakPullNorm * 0.34, 0.32, 0.66);
      const buildRate = 1.65 + drag.peakPullNorm * 1.4;
      blushState.intensity += (dragCap - blushState.intensity) * (1 - Math.exp(-buildRate * dt));
      blushState.radius = 0.140 + drag.peakPullNorm * 0.028;
      blushState.stretch = clamp(drag.peakPullNorm, 0, 1);
      const dLen = Math.hypot(drag.currDeltaNDC.x, drag.currDeltaNDC.y);
      if (dLen > 0.004) {
        blushState.dirX = drag.currDeltaNDC.x / dLen;
        blushState.dirY = -drag.currDeltaNDC.y / dLen;
      }
      return;
    }
    if (blushState.phase === 'peaking') {
      blushState.phaseTimer += dt;
      const t = clamp(blushState.phaseTimer / blushState.peakDuration, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      blushState.intensity = blushState.peakStartIntensity + (blushState.peakTarget - blushState.peakStartIntensity) * ease;
      blushState.stretch *= Math.exp(-5.0 * dt);
      if (t >= 1) {
        blushState.intensity = blushState.peakTarget;
        blushState.phase = 'holding';
        blushState.phaseTimer = 0;
      }
      return;
    }
    if (blushState.phase === 'holding') {
      blushState.phaseTimer += dt;
      blushState.stretch *= Math.exp(-5.0 * dt);
      if (blushState.phaseTimer >= blushState.holdDuration) {
        blushState.phase = 'fading';
        blushState.phaseTimer = 0;
      }
      return;
    }
    if (blushState.phase === 'fading') {
      blushState.phaseTimer += dt;
      const t = clamp(blushState.phaseTimer / blushState.fadeDuration, 0, 1);
      blushState.intensity = blushState.peakTarget * Math.pow(1 - t, 1.85);
      blushState.stretch *= Math.exp(-4.0 * dt);
      if (t >= 1 || blushState.intensity < 0.002) {
        blushState.intensity = 0;
        blushState.phase = 'idle';
        blushState.phaseTimer = 0;
      }
    }
  }

  const exprState = {
    current: 'neutral',
    prev: 'neutral',
    mix: 1.0,
    blendSpeed: 13.0,
    postReleaseExpr: null,
    postReleaseTimer: 0,
    hoverGaze: 'center',
    blinkActive: false,
    blinkTimer: 0,
    nextBlinkIn: 3.4
  };

  function setTargetExpression(nextId) {
    if (nextId === exprState.current) return;
    exprState.prev = exprState.current;
    exprState.current = nextId;
    exprState.mix = 0.0;
  }

  function updateExpression(dt) {
    if (exprState.mix < 1.0) {
      exprState.mix = Math.min(1.0, exprState.mix + dt * exprState.blendSpeed);
    }

    let desired = 'neutral';
    if (drag.active && drag.hasDeformed) {
      const pullNorm = clamp(Math.hypot(drag.currDeltaNDC.x, drag.currDeltaNDC.y) / 0.34, 0, 1);
      desired = pullNorm >= 0.44 ? 'pain' : 'surprised';
      exprState.blinkActive = false;
    } else if (exprState.postReleaseTimer > 0 && exprState.postReleaseExpr) {
      exprState.postReleaseTimer -= dt;
      desired = exprState.postReleaseExpr;
      if (exprState.postReleaseTimer <= 0) {
        exprState.postReleaseExpr = null;
        exprState.postReleaseTimer = 0;
      }
    } else {
      exprState.nextBlinkIn -= dt;
      if (!exprState.blinkActive && exprState.nextBlinkIn <= 0) {
        exprState.blinkActive = true;
        exprState.blinkTimer = 0.13;
      }
      if (exprState.blinkActive) {
        exprState.blinkTimer -= dt;
        desired = 'closed';
        if (exprState.blinkTimer <= 0) {
          exprState.blinkActive = false;
          exprState.nextBlinkIn = 2.8 + Math.random() * 3.4;
        }
      } else {
        desired = SCREEN_GAZE_TO_ASSET[exprState.hoverGaze] || 'neutral';
      }
    }

    setTargetExpression(desired);
    engine.setExpressionBlend(exprState.prev, exprState.current, exprState.mix);
  }

  function computeGazeDirection(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = (clientX - cx) / Math.max(rect.width * 0.5, 1);
    const dy = (clientY - cy) / Math.max(rect.height * 0.5, 1);
    if (Math.hypot(dx, dy) < 0.20) return 'center';

    const oct = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    switch (oct) {
      case 0:  return 'right';
      case 1:  return 'down_right';
      case 2:  return 'down';
      case 3:  return 'down_left';
      case 4:
      case -4: return 'left';
      case -3: return 'up_left';
      case -2: return 'up';
      case -1: return 'up_right';
      default: return 'center';
    }
  }

  function releaseDrag(reason) {
    if (!drag.active) return;

    const pid = drag.pointerId;
    if (pid !== null && canvas.hasPointerCapture && canvas.hasPointerCapture(pid)) {
      try { canvas.releasePointerCapture(pid); } catch (_) {}
    }

    const wasDeformed = drag.hasDeformed;
    const peakPull = drag.peakPullNorm;

    if (wasDeformed && engine.stats.maxDisp < 0.012) {
      engine.setGrab(true, drag.grabUV.u, drag.grabUV.v, drag.currDeltaNDC.x, drag.currDeltaNDC.y);
      engine.stepPhysics(0.018);
    }

    drag.active = false;
    drag.pointerId = null;
    drag.currDeltaNDC.x = 0;
    drag.currDeltaNDC.y = 0;
    drag.currDistPx = 0;
    drag.hasDeformed = false;

    engine.setGrab(false, 0.5, 0.5, 0, 0);
    canvas.classList.remove('is-grabbing');

    if (wasDeformed) {
      triggerBlushReboundPeak(peakPull);
      const now = performance.now();
      drag.recentDragTimestamps.push(now);
      drag.recentDragTimestamps = drag.recentDragTimestamps.filter((t) => now - t < 4000);

      if (drag.recentDragTimestamps.length >= 3 && peakPull >= 0.25) {
        exprState.postReleaseExpr = 'angry';
        exprState.postReleaseTimer = 0.85;
      } else if (peakPull >= 0.44) {
        exprState.postReleaseExpr = 'pain';
        exprState.postReleaseTimer = 0.56;
      } else {
        exprState.postReleaseExpr = 'surprised';
        exprState.postReleaseTimer = 0.48;
      }
    }

    if (reason === 'blur' || reason === 'visibility' || reason === 'cancel') {
      exprState.hoverGaze = 'center';
      canvas.classList.remove('can-grab');
    }
  }

  let touchCandidate = null;

  function beginActiveDrag(pointerId, hit, startX, startY, clientX, clientY) {
    drag.active = true;
    drag.pointerId = pointerId;
    drag.grabUV.u = hit.u;
    drag.grabUV.v = hit.v;
    drag.startNDC.x = startX;
    drag.startNDC.y = startY;
    drag.startClient.x = clientX;
    drag.startClient.y = clientY;
    drag.currDeltaNDC.x = 0;
    drag.currDeltaNDC.y = 0;
    drag.currDistPx = 0;
    drag.peakDistPx = 0;
    drag.peakPullNorm = 0;
    drag.hasDeformed = false;

    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(pointerId); } catch (_) {}
    }
    engine.setGrab(true, hit.u, hit.v, 0, 0);
    canvas.classList.add('is-grabbing');
    canvas.classList.remove('can-grab');
    needsRender = true;
  }

  canvas.addEventListener('touchmove', (e) => {
    if (drag.active) {
      e.preventDefault();
    }
  }, { passive: false });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    if (drag.active) return;
    const { x, y } = engine.clientToNDC(e.clientX, e.clientY);
    const hit = engine.pickUVAtNDC(x, y);
    if (!hit) return;

    if (e.pointerType === 'touch') {
      // Defer capture on touch so vertical swipes scroll the page smoothly without getting stuck
      touchCandidate = {
        pointerId: e.pointerId,
        hit,
        startNDC: { x, y },
        startClient: { x: e.clientX, y: e.clientY }
      };
      return;
    }

    e.preventDefault();
    beginActiveDrag(e.pointerId, hit, x, y, e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    if (touchCandidate && e.pointerId === touchCandidate.pointerId) {
      const dxPx = Math.abs(e.clientX - touchCandidate.startClient.x);
      const dyPx = Math.abs(e.clientY - touchCandidate.startClient.y);
      if (dxPx >= 6 || dyPx >= 6) {
        if (dyPx > dxPx * 1.15) {
          // Vertical scroll gesture: release immediately so page scrolls natively
          touchCandidate = null;
          return;
        }
        // Horizontal / diagonal cheek pull: lock into Q-bouncy face stretch
        const tc = touchCandidate;
        touchCandidate = null;
        beginActiveDrag(tc.pointerId, tc.hit, tc.startNDC.x, tc.startNDC.y, tc.startClient.x, tc.startClient.y);
      } else {
        return;
      }
    }

    if (!drag.active) {
      if (e.pointerType === 'touch') return;
      const { x, y } = engine.clientToNDC(e.clientX, e.clientY);
      const hit = engine.pickUVAtNDC(x, y);
      canvas.classList.toggle('can-grab', Boolean(hit));
      exprState.hoverGaze = computeGazeDirection(e.clientX, e.clientY);
      return;
    }

    if (drag.pointerId !== null && e.pointerId !== drag.pointerId) return;
    if (e.pointerType === 'mouse' && typeof e.buttons === 'number' && (e.buttons & 1) === 0) {
      releaseDrag('buttons-released');
      return;
    }

    const { x, y } = engine.clientToNDC(e.clientX, e.clientY);
    const dxNDC = x - drag.startNDC.x;
    const dyNDC = y - drag.startNDC.y;
    const distPx = Math.hypot(e.clientX - drag.startClient.x, e.clientY - drag.startClient.y);
    const pullNorm = clamp(Math.hypot(dxNDC, dyNDC) / 0.34, 0, 1);

    drag.currDeltaNDC.x = dxNDC;
    drag.currDeltaNDC.y = dyNDC;
    drag.currDistPx = distPx;
    if (distPx > drag.peakDistPx) drag.peakDistPx = distPx;
    if (pullNorm > drag.peakPullNorm) drag.peakPullNorm = pullNorm;

    if (!drag.hasDeformed && distPx >= 2.5) {
      drag.hasDeformed = true;
      beginNewBlushAt(drag.grabUV.u, drag.grabUV.v);
    }
    engine.setGrab(true, drag.grabUV.u, drag.grabUV.v, dxNDC, dyNDC);
  });

  window.addEventListener('pointerup', (e) => {
    if (touchCandidate && e.pointerId === touchCandidate.pointerId) touchCandidate = null;
    if (drag.active && (drag.pointerId === null || e.pointerId === drag.pointerId)) releaseDrag('pointerup');
  });
  window.addEventListener('pointercancel', (e) => {
    if (touchCandidate && e.pointerId === touchCandidate.pointerId) touchCandidate = null;
    if (drag.active && (drag.pointerId === null || e.pointerId === drag.pointerId)) releaseDrag('cancel');
  });
  canvas.addEventListener('lostpointercapture', () => {
    if (drag.active) releaseDrag('lostcapture');
  });
  canvas.addEventListener('pointerleave', () => {
    if (!drag.active) canvas.classList.remove('can-grab');
  });
  document.addEventListener('mouseleave', () => {
    if (!drag.active) exprState.hoverGaze = 'center';
  });
  window.addEventListener('blur', () => releaseDrag('blur'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseDrag('visibility');
  });
  window.addEventListener('pagehide', () => releaseDrag('blur'));
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    releaseDrag('contextlost');
  });

  document.querySelectorAll('.contact-btn, .nav-guestbook').forEach((btn) => {
    btn.addEventListener('pointerenter', () => {
      if (!drag.active) {
        exprState.postReleaseExpr = 'smile';
        exprState.postReleaseTimer = 0.7;
      }
    });
  });

  let ready = false;
  let needsRender = true;
  let lastTs = performance.now();
  let headVisible = true;

  window.addEventListener('resize', () => { needsRender = true; }, { passive: true });

  new IntersectionObserver((es) => {
    headVisible = es[0].isIntersecting;
    if (headVisible) needsRender = true;
  }, { threshold: 0 }).observe(canvas);

  function frame(now) {
    const dtRaw = (now - lastTs) / 1000;
    lastTs = now;
    const dt = clamp(dtRaw, 0, 0.05);

    if (ready && headVisible) {
      const prevExpr = exprState.current;
      const prevMix = exprState.mix;
      const prevBlush = blushState.intensity;

      const physicsActive = engine.stepPhysics(dt);
      updateBlush(dt);
      updateExpression(dt);

      const blushChanged = blushState.intensity > 0 || prevBlush > 0;
      const exprChanged = exprState.current !== prevExpr || exprState.mix !== prevMix;

      if (physicsActive || blushChanged || exprChanged || needsRender) {
        engine.setBlush(
          blushState.u, blushState.v, blushState.dirX, blushState.dirY,
          blushState.stretch, blushState.intensity, blushState.radius
        );
        engine.render();
        needsRender = false;
      }
    }

    requestAnimationFrame(frame);
  }

  function loadInlineTextureBundle() {
    if (window.KE_HEAD_TEXTURES) return Promise.resolve(window.KE_HEAD_TEXTURES);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './assets/head-textures-inline.js';
      script.onload = () => {
        if (window.KE_HEAD_TEXTURES) resolve(window.KE_HEAD_TEXTURES);
        else reject(new Error('Inline texture bundle missing KE_HEAD_TEXTURES'));
      };
      script.onerror = () => reject(new Error('Failed to load ./assets/head-textures-inline.js'));
      document.head.appendChild(script);
    });
  }

  async function boot() {
    try {
      const isFileProtocol = window.location.protocol === 'file:';
      let inlineTextures = null;
      if (isFileProtocol) {
        if (loadingText) loadingText.textContent = '正在加载离线表情纹理...';
        inlineTextures = await loadInlineTextureBundle();
      }

      const loadEssential = async (bundle) => {
        const skinSrc = (bundle && bundle.skin_mask) || './assets/skin_mask.webp';
        const neutralSrc = (bundle && bundle.neutral) || './assets/expressions/neutral.webp';
        const [skinImg, neutralImg] = await Promise.all([loadImage(skinSrc), loadImage(neutralSrc)]);
        engine.registerSkinMaskImage(skinImg);
        engine.registerExpressionImage('neutral', neutralImg);
      };

      try {
        await loadEssential(inlineTextures);
      } catch (err) {
        if (!inlineTextures && err && (err.name === 'SecurityError' || /tainted|cross-origin/i.test(String(err.message)))) {
          inlineTextures = await loadInlineTextureBundle();
          await loadEssential(inlineTextures);
        } else {
          throw err;
        }
      }

      // Show headshot IMMEDIATELY after just ~50 KB (neutral + skin_mask)!
      ready = true;
      needsRender = true;
      engine.render();
      if (loadingOverlay) loadingOverlay.classList.add('hidden');
      requestAnimationFrame(frame);

      // Silently lazy-load remaining 16 expressions in small batches in the background
      const rest = EXPRESSIONS.filter((item) => item.id !== 'neutral');
      const BATCH_SIZE = 4;
      for (let i = 0; i < rest.length; i += BATCH_SIZE) {
        const batch = rest.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map((item) => {
          const exprSrc = (inlineTextures && inlineTextures[item.id]) || item.file;
          return loadImage(exprSrc)
            .then((img) => {
              engine.registerExpressionImage(item.id, img);
              needsRender = true;
            })
            .catch(() => {});
        }));
      }
    } catch (err) {
      console.error(err);
      if (loadingText) {
        loadingText.textContent = window.location.protocol === 'file:'
          ? '加载失败，请确认 assets/head-textures-inline.js 存在，或双击 start.bat 启动。'
          : '加载失败，请刷新重试。';
      }
    }
  }

  boot();

  // Lightweight async visitor beacon (never blocks page load; skipped on file://)
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    setTimeout(async () => {
      let deviceId = '';
      try {
        deviceId = localStorage.getItem('kejiexin_device_id_v1') || '';
        if (!deviceId) {
          deviceId = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
          localStorage.setItem('kejiexin_device_id_v1', deviceId);
        }
      } catch (_) {}
      let modelHint = '';
      try {
        if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
          const hv = await navigator.userAgentData.getHighEntropyValues(['model']);
          if (hv && hv.model) modelHint = String(hv.model);
        }
      } catch (_) {}
      fetch('/api/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          page: window.location.pathname || '/',
          referrer: document.referrer || '',
          screen: `${window.screen.width}x${window.screen.height}`,
          dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
          modelHint,
          deviceId
        })
      }).catch(() => {});
    }, 600);
  }
})();
