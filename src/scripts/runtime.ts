import {
  PROCESS_GRAPH_EDGES,
  PROCESS_GRAPH_NODES,
  TIMELINE_SLICES,
  type TimelineSlice,
} from '../data/portfolio';

interface AmbientNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface LiveProcessNode {
  label: string;
  info: string;
  x: number;
  y: number;
}

export function initPortfolioRuntime(): void {
  const root = document.getElementById('portfolio-root');
  if (!root) return;

  const ambientCanvas = document.getElementById('ambient-graph-canvas') as HTMLCanvasElement | null;
  const heroCanvas = document.getElementById('hero-hwui-canvas') as HTMLCanvasElement | null;
  const floatCanvas = document.getElementById('float-hwui-canvas') as HTMLCanvasElement | null;
  const procCanvas = document.getElementById('process-graph-canvas') as HTMLCanvasElement | null;
  const procStatus = document.getElementById('proc-graph-status');
  const drawer = document.getElementById('dev-drawer');
  const backdrop = document.getElementById('dev-backdrop');
  const lbSwitch = document.getElementById('toggle-layout-bounds');
  const hwuiSwitch = document.getElementById('toggle-hwui-overlay');
  const ambientSwitch = document.getElementById('toggle-ambient-graph');
  const floatHwui = document.getElementById('floating-hwui');
  const tapSwitch = document.getElementById('toggle-tap-latency');
  const statusToast = document.getElementById('status-toast');
  const statusToastText = document.getElementById('status-toast-text');
  const seedButtons = document.querySelectorAll<HTMLButtonElement>('.seed-btn');
  const motionBtns = document.querySelectorAll<HTMLButtonElement>('.motion-btn');
  const sliceButtons = document.querySelectorAll<HTMLButtonElement>('.trace-slice');
  const filterBtns = document.querySelectorAll<HTMLButtonElement>('.track-filter-btn');
  const trackRows = document.querySelectorAll<HTMLElement>('.trace-track-row');

  const sliceMap = new Map<string, TimelineSlice>(TIMELINE_SLICES.map((s) => [s.id, s]));

  const MAX_SAMPLES = 72;
  const frameDeltas = new Array<number>(MAX_SAMPLES).fill(16.6);
  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let tapLatencyEnabled = false;
  let ambientGraphEnabled = !prefersReducedMotion;
  let motionScale = prefersReducedMotion ? 0 : 1;
  let toastTimer: number | undefined;
  let totalFrames = 0;
  let jankFrames = 0;
  let lastTs = performance.now();
  let uiCounter = 0;

  const AMBIENT_COUNT = 34;
  const AMBIENT_DIST_SQ = 155 * 155;
  const ambientNodes: AmbientNode[] = [];
  let ambientW = 0;
  let ambientH = 0;

  let procNodes: LiveProcessNode[] = [];
  let selectedProcIdx = 2;
  let dragProcIdx = -1;

  function getToken(name: string): string {
    return getComputedStyle(root!).getPropertyValue(name).trim();
  }

  function showToast(msg: string, durationMs = 2200): void {
    if (!statusToast || !statusToastText) return;
    statusToastText.textContent = msg;
    statusToast.style.opacity = '1';
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      statusToast.style.opacity = '0';
    }, durationMs);
  }

  // --- AMBIENT CANVAS NODE GRAPH ---
  function initAmbientGraph(): void {
    if (!ambientCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    ambientW = window.innerWidth;
    ambientH = window.innerHeight;
    ambientCanvas.width = Math.round(ambientW * dpr);
    ambientCanvas.height = Math.round(ambientH * dpr);
    const ctx = ambientCanvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (ambientNodes.length === 0) {
      for (let i = 0; i < AMBIENT_COUNT; i++) {
        ambientNodes.push({
          x: Math.random() * ambientW,
          y: Math.random() * ambientH,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.35,
        });
      }
    }
  }

  function stepAmbientGraph(): void {
    if (!ambientCanvas) return;
    const ctx = ambientCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, ambientW, ambientH);
    if (!ambientGraphEnabled) return;

    const nodeColor = getToken('--m3-graph-node') || 'rgba(255,255,255,0.22)';
    const edgeColor = getToken('--m3-graph-edge') || 'rgba(255,255,255,0.08)';
    const speed = motionScale;

    for (let i = 0; i < ambientNodes.length; i++) {
      const n = ambientNodes[i];
      n.x += n.vx * speed;
      n.y += n.vy * speed;
      if (n.x < 0) n.x = ambientW;
      else if (n.x > ambientW) n.x = 0;
      if (n.y < 0) n.y = ambientH;
      else if (n.y > ambientH) n.y = 0;
    }

    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < ambientNodes.length; i++) {
      const a = ambientNodes[i];
      for (let j = i + 1; j < ambientNodes.length; j++) {
        const b = ambientNodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        if (dx * dx + dy * dy < AMBIENT_DIST_SQ) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
    }
    ctx.stroke();

    ctx.fillStyle = nodeColor;
    for (let i = 0; i < ambientNodes.length; i++) {
      const n = ambientNodes[i];
      ctx.beginPath();
      ctx.arc(n.x, n.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- INTERACTIVE ANDROID PROCESS GRAPH ---
  function resetProcessGraph(): void {
    const w = (procCanvas && procCanvas.clientWidth) || 440;
    const h = (procCanvas && procCanvas.height) || 164;
    procNodes = PROCESS_GRAPH_NODES.map((n) => ({
      label: n.label,
      info: n.info,
      x: w * n.xRatio,
      y: h * n.yRatio,
    }));
    selectedProcIdx = 2;
    if (procStatus && procNodes[selectedProcIdx]) {
      procStatus.textContent = procNodes[selectedProcIdx].info;
    }
    drawProcessGraph();
  }

  function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  }

  function drawProcessGraph(): void {
    if (!procCanvas || procCanvas.offsetParent === null) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = procCanvas.clientWidth || 440;
    const cssH = procCanvas.height;
    if (procCanvas.width !== Math.round(cssW * dpr)) {
      procCanvas.width = Math.round(cssW * dpr);
    }
    const ctx = procCanvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const accent = getToken('--m3-accent') || '#3ddc84';
    const accentOn = getToken('--m3-accent-on') || '#042111';
    const fg = getToken('--m3-on-surface') || '#edf1f4';
    const surface = getToken('--m3-surface-high') || '#1b2024';
    const border = getToken('--m3-border-strong') || 'rgba(255,255,255,0.22)';

    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const layout = procNodes.map((n) => {
      const boxW = Math.max(82, ctx.measureText(n.label).width + 20);
      const halfW = boxW / 2;
      const x = Math.max(halfW + 6, Math.min(cssW - halfW - 6, n.x));
      const y = Math.max(18, Math.min(cssH - 18, n.y));
      return { n, boxW, x, y };
    });

    for (const [u, v] of PROCESS_GRAPH_EDGES) {
      const a = layout[u];
      const b = layout[v];
      if (!a || !b) continue;
      const highlighted = u === selectedProcIdx || v === selectedProcIdx;
      ctx.strokeStyle = highlighted ? accent : border;
      ctx.globalAlpha = highlighted ? 0.85 : 0.55;
      ctx.lineWidth = highlighted ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < layout.length; i++) {
      const { n, boxW, x, y } = layout[i];
      const isSel = i === selectedProcIdx;
      const boxH = 26;
      const rx = x - boxW / 2;
      const ry = y - boxH / 2;

      ctx.fillStyle = isSel ? accent : surface;
      ctx.strokeStyle = isSel ? accent : border;
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, rx, ry, boxW, boxH, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSel ? accentOn : fg;
      ctx.fillText(n.label, x, y);
    }
  }

  function getCanvasPoint(canvas: HTMLCanvasElement, e: PointerEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  if (procCanvas) {
    procCanvas.addEventListener('pointerdown', (e) => {
      const pt = getCanvasPoint(procCanvas, e);
      for (let i = procNodes.length - 1; i >= 0; i--) {
        const n = procNodes[i];
        if (Math.abs(pt.x - n.x) < 52 && Math.abs(pt.y - n.y) < 18) {
          dragProcIdx = i;
          selectedProcIdx = i;
          if (procStatus) procStatus.textContent = n.info;
          procCanvas.setPointerCapture(e.pointerId);
          drawProcessGraph();
          break;
        }
      }
    });

    procCanvas.addEventListener('pointermove', (e) => {
      if (dragProcIdx < 0) return;
      const pt = getCanvasPoint(procCanvas, e);
      const cssW = procCanvas.clientWidth || 440;
      const cssH = procCanvas.height;
      procNodes[dragProcIdx].x = Math.max(46, Math.min(cssW - 46, pt.x));
      procNodes[dragProcIdx].y = Math.max(18, Math.min(cssH - 18, pt.y));
      drawProcessGraph();
    });

    const endDrag = () => {
      dragProcIdx = -1;
    };
    procCanvas.addEventListener('pointerup', endDrag);
    procCanvas.addEventListener('pointercancel', endDrag);
  }

  document.getElementById('proc-graph-reset')?.addEventListener('click', resetProcessGraph);

  // --- HWUI FRAME PROFILER CANVASES ---
  function drawHwuiCanvas(canvas: HTMLCanvasElement | null): void {
    if (!canvas || canvas.offsetParent === null) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 280;
    const cssH = canvas.height;
    if (canvas.width !== Math.round(cssW * dpr)) {
      canvas.width = Math.round(cssW * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const maxMs = 44;
    const okColor = getToken('--m3-ok') || '#3ddc84';
    const warnColor = getToken('--m3-warn') || '#fbbc04';
    const badColor = getToken('--m3-bad') || '#f28b82';
    const lineColor = getToken('--m3-border-strong') || 'rgba(255,255,255,0.25)';

    const budgetY = cssH - (16.6 / maxMs) * (cssH - 8) - 2;
    ctx.strokeStyle = okColor;
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, budgetY);
    ctx.lineTo(cssW, budgetY);
    ctx.stroke();

    const budget120Y = cssH - (8.3 / maxMs) * (cssH - 8) - 2;
    ctx.strokeStyle = lineColor;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(0, budget120Y);
    ctx.lineTo(cssW, budget120Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    const gap = 2;
    const barW = Math.max(2, (cssW - gap * (MAX_SAMPLES - 1)) / MAX_SAMPLES);
    for (let i = 0; i < frameDeltas.length; i++) {
      const ms = frameDeltas[i];
      const clamped = Math.min(ms, maxMs);
      const h = Math.max(3, (clamped / maxMs) * (cssH - 8));
      const x = i * (barW + gap);
      const y = cssH - h - 2;

      ctx.fillStyle = ms > 24 ? badColor : ms > 18.5 ? warnColor : okColor;
      ctx.fillRect(x, y, barW, h);
    }
  }

  function drawAllCanvases(): void {
    drawHwuiCanvas(heroCanvas);
    drawHwuiCanvas(floatCanvas);
    drawProcessGraph();
  }

  // --- THEME & DYNAMIC SEED ---
  function applyTheme(theme: 'dark' | 'light', persist = true): void {
    root!.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    document.getElementById('theme-icon-sun')?.classList.toggle('hidden', !isDark);
    document.getElementById('theme-icon-moon')?.classList.toggle('hidden', isDark);
    document.getElementById('toggle-dark-mode')?.setAttribute('aria-checked', String(isDark));
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0e1113' : '#f6f8f9');
    if (persist) {
      try {
        localStorage.setItem('am_theme', theme);
      } catch (_) {}
    }
    drawAllCanvases();
  }

  function applySeed(seed: string, persist = true): void {
    root!.setAttribute('data-seed', seed);
    seedButtons.forEach((btn) => {
      const active = btn.dataset.seedPick === seed;
      btn.style.borderColor = active ? 'var(--m3-accent)' : 'var(--m3-border)';
      btn.style.backgroundColor = active ? 'var(--m3-accent-container)' : 'var(--m3-surface-high)';
    });
    if (persist) {
      try {
        localStorage.setItem('am_seed', seed);
      } catch (_) {}
    }
    drawAllCanvases();
  }

  initAmbientGraph();
  resetProcessGraph();
  if (ambientSwitch) {
    ambientSwitch.setAttribute('aria-checked', String(ambientGraphEnabled));
  }

  const currentTheme = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const currentSeed = root.getAttribute('data-seed') || 'android';
  applyTheme(currentTheme, false);
  applySeed(currentSeed, false);

  document.getElementById('nav-theme-btn')?.addEventListener('click', () => {
    applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });

  document.getElementById('toggle-dark-mode')?.addEventListener('click', () => {
    applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  });

  seedButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.seedPick) applySeed(btn.dataset.seedPick, true);
    });
  });

  // Copy Email buttons on floating rail / mobile dock
  document.querySelectorAll<HTMLButtonElement>('.copy-email-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const email = btn.dataset.email || 'andre.melendez5835@gmail.com';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(
          () => showToast(`Copied ${email}`),
          () => showToast(`Email: ${email}`)
        );
      } else {
        showToast(`Email: ${email}`);
      }
    });
  });

  // Animator Duration Scale
  motionBtns.forEach((btn) => {
    const val = btn.dataset.motion ?? '1';
    if (parseFloat(val) === motionScale) {
      btn.style.backgroundColor = 'var(--m3-accent)';
      btn.style.color = 'var(--m3-accent-on)';
    } else {
      btn.style.backgroundColor = 'var(--m3-surface-high)';
      btn.style.color = 'var(--m3-on-surface)';
    }

    btn.addEventListener('click', () => {
      motionScale = parseFloat(val);
      root.style.setProperty('--motion-scale', val);
      motionBtns.forEach((b) => {
        const active = b === btn;
        b.style.backgroundColor = active ? 'var(--m3-accent)' : 'var(--m3-surface-high)';
        b.style.color = active ? 'var(--m3-accent-on)' : 'var(--m3-on-surface)';
      });
    });
  });

  // Developer Options Drawer
  function setDrawerOpen(open: boolean): void {
    drawer?.classList.toggle('translate-x-full', !open);
    backdrop?.classList.toggle('opacity-0', !open);
    backdrop?.classList.toggle('pointer-events-none', !open);
  }

  document.getElementById('open-dev-options')?.addEventListener('click', () => setDrawerOpen(true));
  document.getElementById('close-dev-options')?.addEventListener('click', () => setDrawerOpen(false));
  backdrop?.addEventListener('click', () => setDrawerOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setDrawerOpen(false);
  });

  // Toggles
  lbSwitch?.addEventListener('click', () => {
    const next = lbSwitch.getAttribute('aria-checked') !== 'true';
    lbSwitch.setAttribute('aria-checked', String(next));
    root.classList.toggle('layout-bounds-on', next);
  });

  ambientSwitch?.addEventListener('click', () => {
    ambientGraphEnabled = ambientSwitch.getAttribute('aria-checked') !== 'true';
    ambientSwitch.setAttribute('aria-checked', String(ambientGraphEnabled));
    stepAmbientGraph();
  });

  function setHwuiOverlay(on: boolean): void {
    hwuiSwitch?.setAttribute('aria-checked', String(on));
    floatHwui?.classList.toggle('hidden', !on);
    if (on) drawAllCanvases();
  }
  hwuiSwitch?.addEventListener('click', () => setHwuiOverlay(hwuiSwitch.getAttribute('aria-checked') !== 'true'));
  document.getElementById('nav-fps-btn')?.addEventListener('click', () => {
    setHwuiOverlay(floatHwui?.classList.contains('hidden') ?? true);
  });
  document.getElementById('close-floating-hwui')?.addEventListener('click', () => setHwuiOverlay(false));

  tapSwitch?.addEventListener('click', () => {
    tapLatencyEnabled = tapSwitch.getAttribute('aria-checked') !== 'true';
    tapSwitch.setAttribute('aria-checked', String(tapLatencyEnabled));
  });

  document.addEventListener(
    'pointerdown',
    () => {
      if (!tapLatencyEnabled) return;
      const start = performance.now();
      requestAnimationFrame(() => {
        const delta = (performance.now() - start).toFixed(1);
        showToast(`Input → Paint: ${delta} ms`, 1600);
      });
    },
    { passive: true }
  );

  // --- SINGLE rAF LOOP ---
  const navFpsText = document.getElementById('nav-fps-text');
  const floatFpsBadge = document.getElementById('float-fps-badge');
  const metricFps = document.getElementById('metric-fps');
  const metricP95 = document.getElementById('metric-p95');
  const heroFrameMs = document.getElementById('hero-frame-ms');
  const navJankText = document.getElementById('nav-jank-text');
  const metricJank = document.getElementById('metric-jank');

  function tick(now: number): void {
    if (!document.hidden) {
      const dt = Math.min(120, Math.max(4, now - lastTs));
      lastTs = now;
      frameDeltas.shift();
      frameDeltas.push(dt);
      totalFrames++;
      if (dt > 20.5) jankFrames++;

      stepAmbientGraph();
      drawHwuiCanvas(heroCanvas);
      drawHwuiCanvas(floatCanvas);

      uiCounter++;
      if (uiCounter % 6 === 0) {
        const recent = frameDeltas.slice(-24);
        const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
        const fps = Math.min(144, Math.round(1000 / avg));
        const sorted = [...frameDeltas].sort((a, b) => a - b);
        const p95 = sorted[Math.floor(sorted.length * 0.95)];
        const jankPct = totalFrames ? ((jankFrames / totalFrames) * 100).toFixed(1) : '0.0';

        if (navFpsText) navFpsText.textContent = `${fps} fps`;
        if (floatFpsBadge) floatFpsBadge.textContent = `${fps} fps`;
        if (metricFps) metricFps.textContent = String(fps);
        if (metricP95) metricP95.textContent = p95.toFixed(1);
        if (heroFrameMs) {
          heroFrameMs.textContent = `${dt.toFixed(1)} ms`;
          heroFrameMs.style.color = dt > 20.5 ? 'var(--m3-bad)' : 'var(--m3-ok)';
        }

        const jankColor = jankFrames > 0 ? 'var(--m3-warn)' : 'var(--m3-ok)';
        if (navJankText) {
          navJankText.textContent = `${jankFrames} jank`;
          navJankText.style.color = jankColor;
        }
        if (metricJank) {
          metricJank.textContent = `${jankFrames} / ${jankPct}%`;
          metricJank.style.color = jankColor;
        }
      }
    } else {
      lastTs = now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Synthetic 48ms jank injector
  function triggerJank(): void {
    const end = performance.now() + 48;
    while (performance.now() < end) {
      Math.sqrt(1234567);
    }
  }
  document.getElementById('inject-jank-hero')?.addEventListener('click', triggerJank);
  document.getElementById('inject-jank-drawer')?.addEventListener('click', triggerJank);

  // Browser Telemetry
  const metricDom = document.getElementById('metric-dom');
  if (metricDom) metricDom.textContent = String(document.querySelectorAll('*').length);

  const metricFcp = document.getElementById('metric-fcp');
  try {
    const paintEntries = performance.getEntriesByType('paint');
    const fcp = paintEntries.find((e) => e.name === 'first-contentful-paint');
    if (metricFcp) metricFcp.textContent = fcp ? `${Math.round(fcp.startTime)}ms` : '<50ms';
  } catch (_) {
    if (metricFcp) metricFcp.textContent = '<50ms';
  }

  if ('PerformanceObserver' in window) {
    try {
      let clsTotal = 0;
      const metricCls = document.getElementById('metric-cls');
      const clsObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const layoutShift = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
          if (!layoutShift.hadRecentInput && typeof layoutShift.value === 'number') {
            clsTotal += layoutShift.value;
          }
        }
        if (metricCls) metricCls.textContent = clsTotal.toFixed(2);
      });
      clsObs.observe({ type: 'layout-shift', buffered: true });
    } catch (_) {}
  }

  window.addEventListener(
    'resize',
    () => {
      initAmbientGraph();
      resetProcessGraph();
      drawAllCanvases();
    },
    { passive: true }
  );

  // --- PERFETTO TIMELINE INTERACTIVITY ---
  function selectSlice(id: string): void {
    const data = sliceMap.get(id);
    if (!data) return;

    sliceButtons.forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.slice === id));
    });

    const trackEl = document.getElementById('insp-track');
    const durationEl = document.getElementById('insp-duration');
    const titleEl = document.getElementById('insp-title');
    const impactEl = document.getElementById('insp-impact');
    const bulletsEl = document.getElementById('insp-bullets');
    const tagsEl = document.getElementById('insp-tags');
    const linksEl = document.getElementById('insp-links');

    if (trackEl) trackEl.textContent = data.trackLabel;
    if (durationEl) durationEl.textContent = data.duration;
    if (titleEl) titleEl.textContent = data.title;
    if (impactEl) impactEl.textContent = data.impact;

    if (bulletsEl) {
      bulletsEl.innerHTML = '';
      for (const bullet of data.bullets) {
        const li = document.createElement('li');
        li.textContent = bullet;
        bulletsEl.appendChild(li);
      }
    }

    if (tagsEl) {
      tagsEl.innerHTML = '';
      for (const tag of data.tags) {
        const span = document.createElement('span');
        span.className = 'px-2.5 py-1 rounded-md text-xs font-mono-tech m3-surface-high';
        span.style.color = 'var(--m3-on-surface)';
        span.textContent = tag;
        tagsEl.appendChild(span);
      }
    }

    if (linksEl) {
      linksEl.innerHTML = '';
      for (const link of data.links) {
        const a = document.createElement('a');
        a.href = link.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.className = 'underline';
        a.style.color = 'var(--m3-accent-text)';
        a.textContent = link.label;
        linksEl.appendChild(a);
      }
    }
  }

  sliceButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.slice) selectSlice(btn.dataset.slice);
    });
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.trackFilter ?? 'all';
      filterBtns.forEach((b) => {
        const active = b === btn;
        b.style.backgroundColor = active ? 'var(--m3-accent)' : 'var(--m3-surface)';
        b.style.color = active ? 'var(--m3-accent-on)' : 'var(--m3-on-surface-muted)';
      });
      trackRows.forEach((row) => {
        row.classList.toggle('hidden', target !== 'all' && row.dataset.track !== target);
      });
    });
  });
}
