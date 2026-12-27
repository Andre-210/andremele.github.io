import {
  DEM_NODE_INFO,
  OOM_LANES,
  PROCESS_GRAPH_EDGES,
  PROCESS_GRAPH_NODES,
  SKILL_TO_SLICES,
  TIMELINE_SLICES,
  TIMELINE_START_YEAR,
  TRACK_DEFAULT_SLICE,
  getSliceSpan,
  getTimelineTotalMonths,
  getTimelineYearTicks,
  pctToMonthIndex,
  type TimelineSlice,
  type TimelineTrack,
} from '../data/portfolio';

interface AmbientNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
}

interface LiveProcessNode {
  label: string;
  info: string;
  lane: number;
  rx: number;
  ry: number;
}

interface DrawnProcessNode {
  n: LiveProcessNode;
  boxW: number;
  boxH: number;
  x: number;
  y: number;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseHexRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const num = parseInt(clean, 16);
    if (!Number.isNaN(num)) {
      return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
    }
  }
  return { r: 20, g: 108, b: 67 };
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
  const openDevBtn = document.getElementById('open-dev-options');
  const buildNumBtn = document.getElementById('build-number-btn');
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

  // 7-Tap Android Developer Options Easter Egg state
  let buildTaps = 0;
  let devUnlocked = false;

  const AMBIENT_COUNT = 40;
  const AMBIENT_DIST_SQ = 155 * 155;
  const POINTER_RADIUS = 195;
  const POINTER_RADIUS_SQ = POINTER_RADIUS * POINTER_RADIUS;
  const GLOW_RADIUS = 330;
  const ambientNodes: AmbientNode[] = [];
  let ambientW = 0;
  let ambientH = 0;

  // Smooth pointer-reactive state (supports mouse & touch)
  let pointerX = -9999;
  let pointerY = -9999;
  let glowX = -9999;
  let glowY = -9999;
  let pointerActive = false;
  let glowAlpha = 0;

  // Cached theme colors (refreshed only on theme/seed changes)
  let cachedAccentRgb: RgbColor = { r: 20, g: 108, b: 67 };
  let cachedNodeColor = 'rgba(34, 29, 22, 0.19)';
  let cachedEdgeColor = 'rgba(34, 29, 22, 0.085)';
  let cachedIsDark = false;

  let procNodes: LiveProcessNode[] = [];
  let procLayout: DrawnProcessNode[] = [];
  let selectedProcIdx = 2;
  let dragProcIdx = -1;

  function getToken(name: string): string {
    return getComputedStyle(root!).getPropertyValue(name).trim();
  }

  function refreshCachedColors(): void {
    cachedIsDark = root!.getAttribute('data-theme') === 'dark';
    cachedAccentRgb = parseHexRgb(getToken('--m3-accent') || '#146c43');
    cachedNodeColor = getToken('--m3-graph-node') || 'rgba(34, 29, 22, 0.19)';
    cachedEdgeColor = getToken('--m3-graph-edge') || 'rgba(34, 29, 22, 0.085)';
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

  // Passive pointer listeners for mouse & touch reactivity
  function updatePointer(e: PointerEvent): void {
    pointerX = e.clientX;
    pointerY = e.clientY;
    if (!pointerActive) {
      glowX = pointerX;
      glowY = pointerY;
    }
    pointerActive = true;
  }

  window.addEventListener('pointermove', updatePointer, { passive: true });
  window.addEventListener('pointerdown', updatePointer, { passive: true });
  window.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerType === 'touch') pointerActive = false;
    },
    { passive: true }
  );
  document.addEventListener('mouseleave', () => {
    pointerActive = false;
  });
  window.addEventListener('blur', () => {
    pointerActive = false;
  });

  // --- AMBIENT CANVAS NODE GRAPH + POINTER GLOW ---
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
        const vx = (Math.random() - 0.5) * 0.34;
        const vy = (Math.random() - 0.5) * 0.34;
        ambientNodes.push({
          x: Math.random() * ambientW,
          y: Math.random() * ambientH,
          vx,
          vy,
          baseVx: vx,
          baseVy: vy,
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

    const speed = motionScale;
    const { r, g, b } = cachedAccentRgb;

    const targetAlpha = pointerActive ? 1 : 0;
    glowAlpha += (targetAlpha - glowAlpha) * (pointerActive ? 0.12 : 0.06);
    if (pointerActive) {
      glowX += (pointerX - glowX) * 0.14;
      glowY += (pointerY - glowY) * 0.14;
    }

    // 1. Subtle Material You radial cursor glow
    if (glowAlpha > 0.015) {
      const peakAlpha = (cachedIsDark ? 0.12 : 0.085) * glowAlpha;
      const grad = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, GLOW_RADIUS);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${peakAlpha.toFixed(4)})`);
      grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(peakAlpha * 0.35).toFixed(4)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(glowX - GLOW_RADIUS, glowY - GLOW_RADIUS, GLOW_RADIUS * 2, GLOW_RADIUS * 2);
    }

    // 2. Soft magnetic pointer node physics
    const interact = glowAlpha > 0.05 && speed > 0;
    for (let i = 0; i < ambientNodes.length; i++) {
      const n = ambientNodes[i];

      if (interact) {
        const dx = glowX - n.x;
        const dy = glowY - n.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < POINTER_RADIUS_SQ && distSq > 1) {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - dist / POINTER_RADIUS;
          const force = dist > 82 ? 0.03 * falloff : -0.05 * falloff;
          n.vx += (dx / dist) * force * glowAlpha;
          n.vy += (dy / dist) * force * glowAlpha;
        }
      }

      n.vx += (n.baseVx - n.vx) * 0.04;
      n.vy += (n.baseVy - n.vy) * 0.04;

      n.x += n.vx * speed;
      n.y += n.vy * speed;
      if (n.x < 0) n.x = ambientW;
      else if (n.x > ambientW) n.x = 0;
      if (n.y < 0) n.y = ambientH;
      else if (n.y > ambientH) n.y = 0;
    }

    // 3. Base edges
    ctx.strokeStyle = cachedEdgeColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < ambientNodes.length; i++) {
      const a = ambientNodes[i];
      for (let j = i + 1; j < ambientNodes.length; j++) {
        const bNode = ambientNodes[j];
        const dx = a.x - bNode.x;
        const dy = a.y - bNode.y;
        if (dx * dx + dy * dy < AMBIENT_DIST_SQ) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(bNode.x, bNode.y);
        }
      }
    }
    ctx.stroke();

    // 4. Accent proximity links & brightened nodes near cursor
    const maxLinkAlpha = (cachedIsDark ? 0.34 : 0.25) * glowAlpha;
    for (let i = 0; i < ambientNodes.length; i++) {
      const n = ambientNodes[i];
      let nearFactor = 0;

      if (glowAlpha > 0.02) {
        const dx = glowX - n.x;
        const dy = glowY - n.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < POINTER_RADIUS_SQ) {
          nearFactor = 1 - Math.sqrt(distSq) / POINTER_RADIUS;
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(nearFactor * maxLinkAlpha).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(glowX, glowY);
          ctx.stroke();
        }
      }

      ctx.fillStyle =
        nearFactor > 0.05
          ? `rgba(${r}, ${g}, ${b}, ${(0.35 + nearFactor * 0.5 * glowAlpha).toFixed(3)})`
          : cachedNodeColor;
      ctx.beginPath();
      ctx.arc(n.x, n.y, nearFactor > 0.05 ? 2 + nearFactor * 1.3 : 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- INTERACTIVE OOM-GROUPED ANDROID PROCESS GRAPH (HiDPI + ResizeObserver + Directed Binder IPCs) ---
  function resetProcessGraph(): void {
    procNodes = PROCESS_GRAPH_NODES.map((n) => ({ ...n }));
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

  function drawArrowHead(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    size: number
  ): void {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }

  function drawProcessGraph(): void {
    if (!procCanvas || procCanvas.offsetParent === null) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = procCanvas.clientWidth || 440;
    const cssH = procCanvas.clientHeight || 216;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (procCanvas.width !== targetW || procCanvas.height !== targetH) {
      procCanvas.width = targetW;
      procCanvas.height = targetH;
    }
    const ctx = procCanvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const accent = getToken('--m3-accent') || '#146c43';
    const accentOn = getToken('--m3-accent-on') || '#ffffff';
    const fg = getToken('--m3-on-surface') || '#1c1a17';
    const subtle = getToken('--m3-on-surface-subtle') || '#787266';
    const surface = getToken('--m3-surface-solid') || '#fdfbf7';
    const surfaceHigh = getToken('--m3-surface-high') || '#eeeae0';
    const border = getToken('--m3-border-strong') || 'rgba(34,29,22,0.22)';
    const borderSoft = getToken('--m3-border') || 'rgba(34,29,22,0.10)';

    const headerH = 38;
    const laneW = cssW / OOM_LANES.length;
    const compact = cssW < 380;

    // 1. OOM Score Swimlanes
    for (let l = 0; l < OOM_LANES.length; l++) {
      const lx = l * laneW;
      if (l === 1) {
        ctx.fillStyle = surfaceHigh;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(lx, 0, laneW, cssH);
        ctx.globalAlpha = 1;
      }
      if (l > 0) {
        ctx.strokeStyle = borderSoft;
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(lx, 4);
        ctx.lineTo(lx, cssH - 4);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = fg;
      ctx.fillText(OOM_LANES[l].title, lx + laneW / 2, 13);
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = subtle;
      ctx.fillText(OOM_LANES[l].range, lx + laneW / 2, 28);
    }

    ctx.strokeStyle = borderSoft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(6, headerH);
    ctx.lineTo(cssW - 6, headerH);
    ctx.stroke();

    // 2. Process Node Positions clamped inside their OOM score lane
    ctx.font = compact
      ? '11px ui-monospace, SFMono-Regular, Menlo, monospace'
      : '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const boxH = compact ? 24 : 26;
    const padX = compact ? 12 : 16;
    procLayout = procNodes.map((n) => {
      const lane = OOM_LANES[n.lane] ?? OOM_LANES[0];
      const boxW = Math.min(laneW - 10, Math.max(compact ? 68 : 78, ctx.measureText(n.label).width + padX));
      const halfW = boxW / 2;
      const halfH = boxH / 2;
      const minX = lane.minRx * cssW + halfW + 4;
      const maxX = lane.maxRx * cssW - halfW - 4;
      const x =
        minX <= maxX
          ? Math.max(minX, Math.min(maxX, n.rx * cssW))
          : ((lane.minRx + lane.maxRx) / 2) * cssW;
      const y = Math.max(headerH + halfH + 8, Math.min(cssH - halfH - 8, n.ry * cssH));
      return { n, boxW, boxH, x, y };
    });

    // 3. Directed Binder IPC Arrows
    for (const [u, v] of PROCESS_GRAPH_EDGES) {
      const a = procLayout[u];
      const b = procLayout[v];
      if (!a || !b) continue;
      const highlighted = u === selectedProcIdx || v === selectedProcIdx;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;

      const trimX = Math.abs(ux) > 0.001 ? (b.boxW / 2 + 4) / Math.abs(ux) : 9999;
      const trimY = Math.abs(uy) > 0.001 ? (b.boxH / 2 + 4) / Math.abs(uy) : 9999;
      const trim = Math.min(trimX, trimY, dist * 0.45);
      const tx = b.x - ux * trim;
      const ty = b.y - uy * trim;

      ctx.strokeStyle = highlighted ? accent : border;
      ctx.fillStyle = highlighted ? accent : border;
      ctx.globalAlpha = highlighted ? 0.9 : 0.55;
      ctx.lineWidth = highlighted ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      drawArrowHead(ctx, a.x, a.y, tx, ty, highlighted ? 6.5 : 5);
    }
    ctx.globalAlpha = 1;

    // 4. Process Nodes
    for (let i = 0; i < procLayout.length; i++) {
      const { n, boxW, boxH: h, x, y } = procLayout[i];
      const isSel = i === selectedProcIdx;
      ctx.fillStyle = isSel ? accent : surface;
      ctx.strokeStyle = isSel ? accent : border;
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, x - boxW / 2, y - h / 2, boxW, h, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSel ? accentOn : fg;
      ctx.fillText(n.label, x, y);
    }
  }

  if (procCanvas) {
    if ('ResizeObserver' in window) {
      const procResizeObs = new ResizeObserver(() => drawProcessGraph());
      procResizeObs.observe(procCanvas);
    }

    procCanvas.addEventListener('pointerdown', (e) => {
      const rect = procCanvas.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      for (let i = procLayout.length - 1; i >= 0; i--) {
        const item = procLayout[i];
        if (Math.abs(pt.x - item.x) <= item.boxW / 2 + 4 && Math.abs(pt.y - item.y) <= item.boxH / 2 + 4) {
          dragProcIdx = i;
          selectedProcIdx = i;
          if (procStatus) procStatus.textContent = item.n.info;
          procCanvas.setPointerCapture(e.pointerId);
          drawProcessGraph();
          break;
        }
      }
    });

    procCanvas.addEventListener('pointermove', (e) => {
      if (dragProcIdx < 0) return;
      const rect = procCanvas.getBoundingClientRect();
      const cssW = procCanvas.clientWidth || 440;
      const cssH = procCanvas.clientHeight || 216;
      const node = procNodes[dragProcIdx];
      const lane = OOM_LANES[node.lane] ?? OOM_LANES[0];
      node.rx = Math.max(lane.minRx + 0.04, Math.min(lane.maxRx - 0.04, (e.clientX - rect.left) / cssW));
      node.ry = Math.max(0.24, Math.min(0.90, (e.clientY - rect.top) / cssH));
      drawProcessGraph();
    });

    const endDrag = () => {
      dragProcIdx = -1;
    };
    procCanvas.addEventListener('pointerup', endDrag);
    procCanvas.addEventListener('pointercancel', endDrag);
  }

  document.getElementById('proc-graph-reset')?.addEventListener('click', resetProcessGraph);

  // --- HWUI FRAME PROFILER CANVASES (HiDPI Retina-safe) ---
  function drawHwuiCanvas(canvas: HTMLCanvasElement | null): void {
    if (!canvas || canvas.offsetParent === null) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 280;
    const cssH = canvas.clientHeight || 108;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const maxMs = 44;
    const okColor = getToken('--m3-ok') || '#157347';
    const warnColor = getToken('--m3-warn') || '#b45309';
    const badColor = getToken('--m3-bad') || '#c5221f';
    const lineColor = getToken('--m3-border-strong') || 'rgba(34,29,22,0.22)';

    const budgetY = cssH - (16.6 / maxMs) * (cssH - 8) - 2;
    ctx.strokeStyle = okColor;
    ctx.globalAlpha = 0.6;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, budgetY);
    ctx.lineTo(cssW, budgetY);
    ctx.stroke();

    const budget120Y = cssH - (8.3 / maxMs) * (cssH - 8) - 2;
    ctx.strokeStyle = lineColor;
    ctx.globalAlpha = 0.5;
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
      ctx.fillStyle = ms > 24 ? badColor : ms > 18.5 ? warnColor : okColor;
      ctx.fillRect(i * (barW + gap), cssH - h - 2, barW, h);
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
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#111110' : '#f6f3ec');
    if (persist) {
      try {
        localStorage.setItem('am_theme', theme);
      } catch (_) {}
    }
    refreshCachedColors();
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
    refreshCachedColors();
    drawAllCanvases();
  }

  function unlockDevOptions(openDrawerNow: boolean): void {
    devUnlocked = true;
    openDevBtn?.classList.remove('hidden');
    openDevBtn?.classList.add('inline-flex');
    if (buildNumBtn) {
      buildNumBtn.textContent = 'Build AM26.12 · Developer';
      buildNumBtn.style.color = 'var(--m3-accent-text)';
    }
    try {
      sessionStorage.setItem('am_dev_unlocked', '1');
    } catch (_) {}
    if (openDrawerNow) setDrawerOpen(true);
  }

  initAmbientGraph();
  resetProcessGraph();
  if (ambientSwitch) {
    ambientSwitch.setAttribute('aria-checked', String(ambientGraphEnabled));
  }

  const currentTheme = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  const currentSeed = root.getAttribute('data-seed') || 'android';
  applyTheme(currentTheme, false);
  applySeed(currentSeed, false);

  try {
    if (sessionStorage.getItem('am_dev_unlocked') === '1') {
      unlockDevOptions(false);
    }
  } catch (_) {}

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

  // Developer Options Drawer + 7-Tap Easter Egg
  function setDrawerOpen(open: boolean): void {
    drawer?.classList.toggle('translate-x-full', !open);
    backdrop?.classList.toggle('opacity-0', !open);
    backdrop?.classList.toggle('pointer-events-none', !open);
  }

  buildNumBtn?.addEventListener('click', () => {
    if (devUnlocked) {
      showToast('No need, you are already a developer.', 2000);
      setDrawerOpen(true);
      return;
    }
    buildTaps++;
    const remaining = 7 - buildTaps;
    if (remaining > 0) {
      const word = remaining === 1 ? 'step' : 'steps';
      showToast(`You are now ${remaining} ${word} away from being a developer.`, 1800);
    } else {
      showToast('You are now a developer!', 2800);
      unlockDevOptions(true);
    }
  });

  openDevBtn?.addEventListener('click', () => setDrawerOpen(true));
  document.getElementById('close-dev-options')?.addEventListener('click', () => setDrawerOpen(false));
  backdrop?.addEventListener('click', () => setDrawerOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setDrawerOpen(false);
  });

  // Developer Options Toggles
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
        showToast(`Input → Paint: ${delta} ms`, 1400);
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
      drawAllCanvases();
    },
    { passive: true }
  );

  // --- UNIFIED PERFETTO TRACE, VISUAL PANELS, SKILL CROSS-HIGHLIGHT & DEM INTERACTIVITY ---
  const traceSection = document.getElementById('timeline');
  const traceScroll = document.getElementById('trace-scroll-container');
  const traceGridInner = document.getElementById('trace-grid-inner');
  const traceRulerArea = document.getElementById('trace-ruler-area');
  const tracePlayhead = document.getElementById('trace-playhead');
  const tracePlayheadLabel = document.getElementById('trace-playhead-label');
  const inspTagsWrap = document.getElementById('insp-tags-wrap');
  const visualPanels = document.querySelectorAll<HTMLElement>('.slice-visual-panel');
  const skillFilterBadge = document.getElementById('skill-filter-badge');
  const skillFilterLabel = document.getElementById('skill-filter-label');
  const skillChips = document.querySelectorAll<HTMLButtonElement>('.skill-chip');
  const demNodeBtns = document.querySelectorAll<HTMLButtonElement>('.dem-node-btn');
  const demNodeStatus = document.getElementById('dem-node-status');

  let activeSliceId = 'google-l3';
  let activeTrackFilter: 'all' | TimelineTrack['id'] = 'all';
  let activeSkill: string | null = null;

  function ensureSliceVisibleHorizontally(id: string): void {
    if (!traceScroll || traceScroll.scrollWidth <= traceScroll.clientWidth) return;
    const btn = document.querySelector<HTMLElement>(`.trace-slice[data-slice="${id}"]`);
    if (!btn) return;
    const containerRect = traceScroll.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (btnRect.left < containerRect.left + 120 || btnRect.right > containerRect.right - 16) {
      const targetLeft = traceScroll.scrollLeft + (btnRect.left - containerRect.left) - containerRect.width * 0.45;
      traceScroll.scrollTo({ left: Math.max(0, targetLeft), behavior: motionScale > 0 ? 'smooth' : 'auto' });
    }
  }

  function selectSlice(id: string, opts?: { syncHash?: boolean; scrollHorizontal?: boolean }): void {
    const data = sliceMap.get(id);
    if (!data) return;
    activeSliceId = id;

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

    if (inspTagsWrap) {
      inspTagsWrap.classList.toggle('hidden', id === 'google-l3');
    }

    if (linksEl) {
      linksEl.innerHTML = '';
      for (const link of data.links) {
        const a = document.createElement('a');
        a.href = link.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.className = 'underline font-medium';
        a.style.color = 'var(--m3-accent-text)';
        a.textContent = link.label;
        linksEl.appendChild(a);
      }
    }

    visualPanels.forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.visual !== id);
    });

    if (opts?.syncHash !== false) {
      try {
        history.replaceState(null, '', `#work=${id}`);
      } catch (_) {}
    }

    if (opts?.scrollHorizontal) {
      ensureSliceVisibleHorizontally(id);
    }

    if (id === 'google-intern') {
      requestAnimationFrame(() => drawProcessGraph());
    }
  }

  function applyTrackFilter(target: 'all' | TimelineTrack['id'], opts?: { autoSelect?: boolean }): void {
    activeTrackFilter = target;
    filterBtns.forEach((b) => {
      const active = b.dataset.trackFilter === target;
      b.style.backgroundColor = active ? 'var(--m3-accent)' : 'var(--m3-surface)';
      b.style.color = active ? 'var(--m3-accent-on)' : 'var(--m3-on-surface-muted)';
    });
    trackRows.forEach((row) => {
      row.classList.toggle('hidden', target !== 'all' && row.dataset.track !== target);
    });

    const currentSlice = sliceMap.get(activeSliceId);
    if (target !== 'all' && currentSlice?.trackId !== target && opts?.autoSelect !== false) {
      const nextId = TRACK_DEFAULT_SLICE[target];
      if (nextId) selectSlice(nextId, { scrollHorizontal: true });
    }
  }

  function applySkillHighlight(skill: string | null, opts?: { scrollToTrace?: boolean }): void {
    activeSkill = skill;
    const matches = skill ? SKILL_TO_SLICES[skill] ?? [] : [];

    skillChips.forEach((chip) => {
      chip.setAttribute('aria-pressed', String(Boolean(skill && chip.dataset.skill === skill)));
    });

    if (!skill || matches.length === 0) {
      sliceButtons.forEach((btn) => {
        btn.classList.remove('skill-dimmed', 'skill-matched');
      });
      if (skillFilterBadge) {
        skillFilterBadge.classList.add('hidden');
        skillFilterBadge.classList.remove('inline-flex');
      }
      return;
    }

    applyTrackFilter('all', { autoSelect: false });

    sliceButtons.forEach((btn) => {
      const isMatch = Boolean(btn.dataset.slice && matches.includes(btn.dataset.slice));
      btn.classList.toggle('skill-matched', isMatch);
      btn.classList.toggle('skill-dimmed', !isMatch);
    });

    if (skillFilterBadge && skillFilterLabel) {
      skillFilterLabel.textContent = `${skill} (${matches.length})`;
      skillFilterBadge.classList.remove('hidden');
      skillFilterBadge.classList.add('inline-flex');
    }

    selectSlice(matches[0], { scrollHorizontal: true });

    if (opts?.scrollToTrace && traceSection) {
      traceSection.scrollIntoView({ behavior: motionScale > 0 ? 'smooth' : 'auto', block: 'start' });
    }
  }

  sliceButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.slice) selectSlice(btn.dataset.slice);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-jump-slice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.jumpSlice;
      if (!targetId) return;
      if (activeTrackFilter !== 'all') applyTrackFilter('all', { autoSelect: false });
      selectSlice(targetId, { scrollHorizontal: true });
    });
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = (btn.dataset.trackFilter ?? 'all') as 'all' | TimelineTrack['id'];
      if (activeSkill) applySkillHighlight(null);
      applyTrackFilter(target);
    });
  });

  skillFilterBadge?.addEventListener('click', () => applySkillHighlight(null));

  skillChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const skill = chip.dataset.skill;
      if (!skill) return;
      if (activeSkill === skill) {
        applySkillHighlight(null);
        return;
      }
      const matches = SKILL_TO_SLICES[skill];
      if (!matches || matches.length === 0) {
        showToast(`${skill} · used across coursework & side projects`, 2200);
        return;
      }
      applySkillHighlight(skill, { scrollToTrace: true });
      const word = matches.length === 1 ? 'slice' : 'slices';
      showToast(`${skill} · highlighted in ${matches.length} trace ${word}`, 2000);
    });
  });

  // Interactive DEM Container Tiles
  demNodeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nodeId = btn.dataset.demNode;
      if (!nodeId) return;
      demNodeBtns.forEach((b) => {
        const active = b === btn;
        b.setAttribute('aria-pressed', String(active));
        b.style.borderColor = active ? 'var(--m3-accent)' : 'var(--m3-border)';
      });
      if (demNodeStatus && DEM_NODE_INFO[nodeId]) {
        demNodeStatus.textContent = DEM_NODE_INFO[nodeId];
      }
    });
  });

  // --- DYNAMIC LIVE DATE SYNC (Automatically expands ongoing L3 slice & year ticks into 2027+) ---
  const liveNow = new Date();
  const liveTotalMonths = getTimelineTotalMonths(liveNow);
  const footerYearEl = document.getElementById('footer-year');
  if (footerYearEl) footerYearEl.textContent = String(liveNow.getFullYear());

  const buildTotalMonths = Number(traceGridInner?.dataset.buildMonths ?? '0');
  if (liveTotalMonths !== buildTotalMonths && traceRulerArea) {
    const liveTicks = getTimelineYearTicks(liveTotalMonths);

    // 1. Rebuild year ruler ticks
    traceRulerArea.innerHTML = '';
    for (const tick of liveTicks) {
      const span = document.createElement('span');
      span.className = `absolute top-0 bottom-0 flex items-center whitespace-nowrap ${tick.pct > 0 ? 'border-l pl-1.5' : 'pl-2'}`;
      span.style.left = `${tick.pct}%`;
      span.style.borderColor = 'var(--m3-border)';
      span.textContent = tick.label;
      traceRulerArea.appendChild(span);
    }

    // 2. Rebuild vertical year gridlines inside each track lane
    document.querySelectorAll<HTMLElement>('.trace-track-lane').forEach((lane) => {
      lane.querySelectorAll('.trace-gridline').forEach((el) => el.remove());
      const firstSlice = lane.querySelector('.trace-slice');
      for (const tick of liveTicks) {
        if (tick.pct <= 0) continue;
        const line = document.createElement('span');
        line.setAttribute('aria-hidden', 'true');
        line.className = 'trace-gridline pointer-events-none absolute top-0 bottom-0 border-l';
        line.style.left = `${tick.pct}%`;
        line.style.borderColor = 'var(--m3-border)';
        lane.insertBefore(line, firstSlice);
      }
    });

    // 3. Recompute exact left/width percentages for every slice (expanding ongoing slices to current month)
    sliceButtons.forEach((btn) => {
      const slice = btn.dataset.slice ? sliceMap.get(btn.dataset.slice) : undefined;
      if (!slice) return;
      const { leftPct, widthPct } = getSliceSpan(slice, liveTotalMonths);
      btn.style.left = `${leftPct}%`;
      btn.style.width = `${widthPct}%`;
    });
  }

  // Perfetto-style Vertical Hover Playhead across all 3 tracks
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (traceGridInner && traceRulerArea && tracePlayhead && tracePlayheadLabel) {
    traceGridInner.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'touch') return;
        const gridRect = traceGridInner.getBoundingClientRect();
        const rulerRect = traceRulerArea.getBoundingClientRect();
        const xInGrid = e.clientX - gridRect.left;
        const xInRuler = e.clientX - rulerRect.left;
        if (xInRuler < 0 || xInRuler > rulerRect.width) {
          tracePlayhead.style.opacity = '0';
          return;
        }
        const frac = Math.max(0, Math.min(0.999, xInRuler / rulerRect.width));
        const monthIdx = Math.min(liveTotalMonths - 1, Math.floor(pctToMonthIndex(frac * 100, liveTotalMonths)));
        const year = TIMELINE_START_YEAR + Math.floor(monthIdx / 12);
        const month = MONTHS[monthIdx % 12];
        tracePlayhead.style.left = `${xInGrid.toFixed(1)}px`;
        tracePlayhead.style.opacity = '1';
        tracePlayheadLabel.textContent = `${month} ${year}`;
        if (xInRuler < 32) {
          tracePlayheadLabel.style.transform = 'translateX(0%)';
        } else if (rulerRect.width - xInRuler < 32) {
          tracePlayheadLabel.style.transform = 'translateX(-100%)';
        } else {
          tracePlayheadLabel.style.transform = 'translateX(-50%)';
        }
      },
      { passive: true }
    );
    traceGridInner.addEventListener('pointerleave', () => {
      tracePlayhead.style.opacity = '0';
    });
  }

  // Keyboard Left/Right navigation across visible Perfetto slices
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const tag = (document.activeElement?.tagName ?? '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (drawer && !drawer.classList.contains('translate-x-full')) return;

    const inTraceFocus = Boolean(traceSection && traceSection.contains(document.activeElement));
    const traceRect = traceSection?.getBoundingClientRect();
    const traceInView = Boolean(traceRect && traceRect.top < window.innerHeight * 0.75 && traceRect.bottom > 120);
    if (!inTraceFocus && !traceInView) return;

    const visibleSlices = Array.from(sliceButtons)
      .filter((btn) => {
        const row = btn.closest('.trace-track-row');
        return Boolean(row && !row.classList.contains('hidden'));
      })
      .sort((a, b) => (parseFloat(a.style.left) || 0) - (parseFloat(b.style.left) || 0));

    if (visibleSlices.length === 0) return;
    const currentIdx = visibleSlices.findIndex((btn) => btn.dataset.slice === activeSliceId);
    const step = e.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = currentIdx === -1 ? 0 : (currentIdx + step + visibleSlices.length) % visibleSlices.length;
    const nextId = visibleSlices[nextIdx]?.dataset.slice;
    if (!nextId) return;
    e.preventDefault();
    selectSlice(nextId, { scrollHorizontal: true });
  });

  // Honor #work=<sliceId> deep link on load, else default to google-l3
  const hashMatch = (window.location.hash || '').match(/^#work=([a-z0-9-]+)$/i);
  const initialSlice = hashMatch && sliceMap.has(hashMatch[1]) ? hashMatch[1] : 'google-l3';
  selectSlice(initialSlice, { syncHash: false });

  // Mobile UX: open trace scrolled to recent work (2024–2026) instead of 2021
  requestAnimationFrame(() => {
    if (traceScroll && traceScroll.scrollWidth > traceScroll.clientWidth) {
      if (initialSlice === 'google-l3') {
        traceScroll.scrollLeft = traceScroll.scrollWidth - traceScroll.clientWidth;
      } else {
        ensureSliceVisibleHorizontally(initialSlice);
      }
    }
  });
}
