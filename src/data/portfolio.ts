export interface QuickFact {
  label: string;
  value: string;
  subvalue: string;
}

export interface TimelineSlice {
  id: string;
  trackId: 'google' | 'projects' | 'education';
  shortLabel: string;
  /** 1-indexed calendar start/end (inclusive end month) */
  startYear: number;
  startMonth: number;
  endYear: number;
  endMonth: number;
  /** If true, slice automatically expands to the visitor's current month */
  ongoing?: boolean;
  /** Perfetto nested sub-row index within a track (0 = primary, 1 = stacked) */
  subRow?: number;
  /** For very short 1-month slices, render exact-width bar with outside label */
  externalLabel?: boolean;
  variant: 'accent' | 'slice1' | 'slice2' | 'slice3';
  trackLabel: string;
  duration: string;
  title: string;
  impact: string;
  bullets: string[];
  tags: string[];
  links: { label: string; url: string }[];
}

export interface TimelineTrack {
  id: 'google' | 'projects' | 'education';
  name: string;
  subtitle: string;
  subRows?: number;
}

export interface TimelineYearTick {
  year: number;
  label: string;
  pct: number;
}

/**
 * Shared dynamic two-speed Perfetto timeline scale (Jan 2021 – current month):
 * - 2021–2023 (months 0..36)       -> 0%..28%  (compact early college span)
 * - 2024–Now  (months 36..total)   -> 28%..100% (expanded recent Google & project work)
 * Year ticks, slice edges, and the hover playhead all share these exact functions.
 */
export const TIMELINE_START_YEAR = 2021;
const TIMELINE_MIN_MONTHS = 64; // At least through Apr 2026 (L3 start)
const TIMELINE_SPLIT_MONTH = 36; // Jan 2024
const TIMELINE_SPLIT_PCT = 28;

export function getTimelineTotalMonths(refDate: Date = new Date()): number {
  const year = refDate.getFullYear();
  const month = refDate.getMonth() + 1; // 1..12 inclusive
  return Math.max(TIMELINE_MIN_MONTHS, (year - TIMELINE_START_YEAR) * 12 + month);
}

export function monthIndexToPct(monthIndex: number, totalMonths: number): number {
  const clamped = Math.max(0, Math.min(totalMonths, monthIndex));
  if (clamped <= TIMELINE_SPLIT_MONTH) {
    return (clamped / TIMELINE_SPLIT_MONTH) * TIMELINE_SPLIT_PCT;
  }
  return (
    TIMELINE_SPLIT_PCT +
    ((clamped - TIMELINE_SPLIT_MONTH) / (totalMonths - TIMELINE_SPLIT_MONTH)) *
      (100 - TIMELINE_SPLIT_PCT)
  );
}

export function pctToMonthIndex(pct: number, totalMonths: number): number {
  const clamped = Math.max(0, Math.min(99.999, pct));
  if (clamped <= TIMELINE_SPLIT_PCT) {
    return (clamped / TIMELINE_SPLIT_PCT) * TIMELINE_SPLIT_MONTH;
  }
  return (
    TIMELINE_SPLIT_MONTH +
    ((clamped - TIMELINE_SPLIT_PCT) / (100 - TIMELINE_SPLIT_PCT)) *
      (totalMonths - TIMELINE_SPLIT_MONTH)
  );
}

export function getSliceSpan(
  slice: Pick<TimelineSlice, 'startYear' | 'startMonth' | 'endYear' | 'endMonth' | 'ongoing'>,
  totalMonths: number
): { leftPct: number; widthPct: number } {
  const startIdx = (slice.startYear - TIMELINE_START_YEAR) * 12 + (slice.startMonth - 1);
  // End month is inclusive; ongoing slices grow automatically to totalMonths (current month)
  const endIdx = slice.ongoing
    ? totalMonths
    : (slice.endYear - TIMELINE_START_YEAR) * 12 + slice.endMonth;
  const safeEndIdx = Math.max(startIdx + 1, endIdx);
  const leftPct = Number(monthIndexToPct(startIdx, totalMonths).toFixed(3));
  const rightPct = Number(monthIndexToPct(safeEndIdx, totalMonths).toFixed(3));
  return { leftPct, widthPct: Number((rightPct - leftPct).toFixed(3)) };
}

export function getTimelineYearTicks(totalMonths: number): TimelineYearTick[] {
  const lastYear = TIMELINE_START_YEAR + Math.floor((totalMonths - 1) / 12);
  const ticks: TimelineYearTick[] = [];
  for (let year = TIMELINE_START_YEAR; year <= lastYear; year++) {
    const pct = Number(monthIndexToPct((year - TIMELINE_START_YEAR) * 12, totalMonths).toFixed(3));
    const remainingPct = 100 - pct;
    const isLast = year === lastYear;
    let label = String(year);
    if (isLast) {
      if (remainingPct >= 11) label = `${year} →`;
      else if (remainingPct < 7) label = `’${String(year).slice(-2)}`;
    }
    ticks.push({ year, label, pct });
  }
  return ticks;
}

export interface StackCategory {
  title: string;
  items: string[];
}

export interface OomLaneDef {
  title: string;
  range: string;
  minRx: number;
  maxRx: number;
}

export interface ProcessNodeDef {
  label: string;
  info: string;
  lane: number;
  rx: number;
  ry: number;
}

export const PROFILE = {
  brand: 'Andre Melendez',
  name: 'Andre Melendez',
  orgLine: 'Google · Platforms & Devices',
  roleLine: 'Software Engineer · Android Platform Performance & System Health',
  location: 'Mountain View, CA',
  email: 'andre.melendez5835@gmail.com',
  resumeUrl: '/resume.pdf',
  portraitUrl: '/portrait.webp',
  portraitAlt: 'Portrait of Andre Melendez',
  arcdPreviewUrl: '/arcd.webp',
  buildNumber: 'Build AM26.12',
  metaDescription:
    'Andre Melendez — Software Engineer on Google’s Android Platform Performance & System Health team working on image loading libraries (Glide), Bitmaps, and AOSP.',
  introParagraphs: [
    'I work on Google’s Android Platform Performance & System Health team, focused on image loading libraries like Glide and Bitmap pipelines across AOSP — chasing the milliseconds and megabytes that keep Android scrolling smooth.',
    'Away from traces and profilers, you’ll usually find me on a basketball court, out on a trail, at the gym, catching up on anime, or hanging out with my Shih-Tzu.',
  ],
  quickFacts: [
    {
      label: 'Education',
      value: 'B.S. CS · UTEP ’25',
      subvalue: '3.68 Major GPA',
    },
    {
      label: 'Current Focus',
      value: 'Glide · Bitmaps · AOSP',
      subvalue: 'Java & Kotlin',
    },
    {
      label: 'Based In',
      value: 'Mountain View, CA',
      subvalue: 'English & Español',
    },
  ] satisfies QuickFact[],
  socials: {
    github: 'https://github.com/Andre-210',
    linkedin: 'https://www.linkedin.com/in/andre-mele/',
    instagram: 'https://instagram.com/andre_mele210',
    email: 'andre.melendez5835@gmail.com',
  },
  footerText: '© 2026 Andre Melendez · Mountain View, CA',
};

export const TIMELINE_TRACKS: TimelineTrack[] = [
  { id: 'google', name: 'Google', subtitle: 'Android · Platforms & Devices', subRows: 1 },
  { id: 'projects', name: 'Projects', subtitle: 'Systems, Security & ML', subRows: 2 },
  { id: 'education', name: 'Education', subtitle: 'El Paso, TX', subRows: 1 },
];

export const TIMELINE_SLICES: TimelineSlice[] = [
  {
    id: 'tech-exchange',
    trackId: 'google',
    shortLabel: 'Tech Exch',
    startYear: 2024,
    startMonth: 1,
    endYear: 2024,
    endMonth: 5,
    variant: 'slice2',
    trackLabel: 'Google · Academic Program',
    duration: 'Jan 2024 – May 2024 · Online',
    title: 'Google Tech Exchange Scholar',
    impact: 'Applied ML & Cloud Engineering with Google SWEs',
    bullets: [
      'Completed intensive applied computer science and engineering coursework taught alongside Google software engineers.',
      'Built production-minded ML and cloud projects (ARCD Vertex AI app and a PyTorch Character-Level LLM) using Google Cloud Shell and Colab.',
    ],
    tags: ['Google Cloud', 'PyTorch', 'Vertex AI', 'BigQuery', 'Python'],
    links: [],
  },
  {
    id: 'google-intern',
    trackId: 'google',
    shortLabel: 'SWE Intern',
    startYear: 2025,
    startMonth: 5,
    endYear: 2025,
    endMonth: 8,
    variant: 'slice1',
    trackLabel: 'Google · Android Orchestration Frameworks',
    duration: 'May 2025 – Aug 2025 · Mountain View, CA',
    title: 'Software Engineering Intern — Android Process Graph & Protobuf Diagnostics',
    impact: 'Protobuf metadata deploying on 2B+ devices',
    bullets: [
      'Extended Android Protocol Buffers to capture critical process relationship metadata, shipping contributions slated for 2B+ Android devices.',
      'Built a Python decoding pipeline to transform Android Protobuf payloads into structured JSON for interactive inspection.',
      'Developed an Angular + TypeScript + D3.js web application rendering interactive process dependency graphs grouped by OOM score so Android Framework engineers can inspect Binder IPC relationships visually.',
    ],
    tags: ['Protobuf', 'Python', 'Java', 'TypeScript', 'Angular', 'D3.js', 'Jasmine'],
    links: [],
  },
  {
    id: 'google-l3',
    trackId: 'google',
    shortLabel: 'L3 Android Perf',
    startYear: 2026,
    startMonth: 4,
    endYear: 2026,
    endMonth: 12,
    ongoing: true,
    variant: 'accent',
    trackLabel: 'Google · Platforms & Devices',
    duration: 'Apr 2026 – Present · Mountain View, CA',
    title: 'Software Engineer (L3) — Android Platform Performance & System Health',
    impact: 'Image Loading, Bitmaps & AOSP System Health',
    bullets: [
      'Engineering performance and memory-efficiency improvements for Android image loading libraries (such as Glide) and Bitmap pipelines within Google’s Platforms & Devices org.',
      'Working primarily in Java and Kotlin across AOSP and Android libraries to optimize Bitmap decoding, caching, and allocation behavior — reducing memory pressure, GC pauses, and UI frame jank.',
      'Leveraging ADB, Protobuf, and SQL for device-level profiling, telemetry analysis, and regression tracking across Android hardware tiers.',
    ],
    tags: ['Java', 'Kotlin', 'AOSP', 'ADB', 'Glide', 'Android Bitmaps', 'Protobuf', 'SQL'],
    links: [],
  },
  {
    id: 'arcd',
    trackId: 'projects',
    shortLabel: 'ARCD GenAI',
    startYear: 2024,
    startMonth: 1,
    endYear: 2024,
    endMonth: 5,
    subRow: 0,
    variant: 'slice2',
    trackLabel: 'Google Tech Exchange · 2024',
    duration: 'Jan 2024 – May 2024',
    title: 'ARCD — Generative AI Interior Design Web App',
    impact: '1,000+ generated design concepts',
    bullets: [
      'Built an interactive concept-generation tool pairing BigQuery prompt templates (15 room types × 100 design styles) with Google’s Vertex Vision AI API.',
      'Designed custom CSS/HTML UI components inside Python Streamlit to accelerate early visual iteration.',
    ],
    tags: ['Python', 'Vertex Vision AI', 'BigQuery', 'Google Cloud', 'Streamlit'],
    links: [{ label: 'View on GitHub →', url: 'https://github.com/Andre-210/ARCD' }],
  },
  {
    id: 'llm',
    trackId: 'projects',
    shortLabel: 'Char-LLM',
    startYear: 2024,
    startMonth: 5,
    endYear: 2024,
    endMonth: 5,
    subRow: 1,
    externalLabel: true,
    variant: 'slice3',
    trackLabel: 'Google Tech Exchange · 2024',
    duration: 'May 2024',
    title: 'Character-Level Shakespeare Language Model',
    impact: 'Built from scratch in PyTorch with Google SWE mentorship',
    bullets: [
      'Implemented a character-level neural sequence prediction model in Python and PyTorch.',
      'Optimized GPU training batches and tensor memory management in Google Colab following engineering best practices.',
    ],
    tags: ['Python', 'PyTorch', 'Google Colab'],
    links: [],
  },
  {
    id: 'dem',
    trackId: 'projects',
    shortLabel: 'Docker Exploit Mapper',
    startYear: 2025,
    startMonth: 1,
    endYear: 2025,
    endMonth: 12,
    subRow: 0,
    variant: 'slice1',
    trackLabel: 'Department of Defense · DEVCOM',
    duration: 'Jan 2025 – Dec 2025 · Capstone Lead',
    title: 'Docker Exploit Mapper (DEM) — Team Lead (7 Engineers)',
    impact: 'Saves DEVCOM analysts 40+ hrs/month',
    bullets: [
      'Led a 7-engineer team building an automated container security assessment web platform for DEVCOM penetration testers.',
      'Engineered automated container discovery and Neo4j topology visualization using Docker API and Nmap, integrated with Trivy, Grype, and Dockle CVE/compliance scanners.',
      'Enabled controlled exploit validation workflows via Metasploit and Gobuster, automating repetitive manual assessments.',
    ],
    tags: ['Docker API', 'Neo4j', 'Trivy', 'Grype', 'Dockle', 'Nmap', 'Metasploit'],
    links: [],
  },
  {
    id: 'epcc',
    trackId: 'education',
    shortLabel: 'EPCC (4.0)',
    startYear: 2021,
    startMonth: 1,
    endYear: 2022,
    endMonth: 5,
    variant: 'slice3',
    trackLabel: 'Education & Community Leadership',
    duration: '2021 – May 2022 · El Paso, TX',
    title: 'El Paso Community College (4.0 GPA) & EPA Park Restoration',
    impact: '4.00 GPA · Managed $10,000 EPA Grant',
    bullets: [
      'Graduated with an Associate of Multidisciplinary Studies with a 4.00/4.00 overall GPA.',
      'Served as Secretary for the Keystone Heritage Park Restoration Project (Insights & U.S. EPA), managing documentation, equipment, and milestones for a $10,000 grant.',
    ],
    tags: ['4.0 GPA', 'U.S. EPA Grant', 'Project Operations'],
    links: [],
  },
  {
    id: 'utep',
    trackId: 'education',
    shortLabel: 'UTEP · B.S. Computer Science (Minor: Economics · 3.68 GPA)',
    startYear: 2022,
    startMonth: 8,
    endYear: 2025,
    endMonth: 12,
    variant: 'slice2',
    trackLabel: 'University of Texas at El Paso',
    duration: 'Aug 2022 – Dec 2025 · El Paso, TX',
    title: 'B.S. in Computer Science (Minor in Economics)',
    impact: 'Major GPA: 3.68 / 4.00',
    bullets: [
      'Core coursework in Operating Systems, Computer Architecture, Advanced Data Structures, Programming Language Concepts, Software Engineering Requirements, and Automata.',
      'Balanced rigorous systems coursework with Economics minor and technical leadership on DEVCOM capstone.',
    ],
    tags: ['Java', 'C', 'Python', 'SQL', 'Operating Systems'],
    links: [],
  },
];

export const TRACK_DEFAULT_SLICE: Record<TimelineTrack['id'], string> = {
  google: 'google-l3',
  projects: 'dem',
  education: 'utep',
};

export const SKILL_TO_SLICES: Record<string, string[]> = {
  Java: ['google-l3', 'google-intern', 'utep'],
  Kotlin: ['google-l3'],
  Python: ['google-intern', 'dem', 'arcd', 'llm', 'tech-exchange', 'utep'],
  TypeScript: ['google-intern'],
  SQL: ['google-l3', 'utep'],
  C: ['utep'],
  JavaScript: ['google-intern'],
  AOSP: ['google-l3'],
  ADB: ['google-l3'],
  Glide: ['google-l3'],
  'Android Bitmaps': ['google-l3'],
  Protobuf: ['google-l3', 'google-intern'],
  Docker: ['dem'],
  Angular: ['google-intern'],
  'D3.js': ['google-intern'],
  PyTorch: ['llm', 'tech-exchange'],
  Jasmine: ['google-intern'],
  'HTML / CSS': ['arcd'],
  BigQuery: ['arcd', 'tech-exchange'],
  Neo4j: ['dem'],
  'Google Cloud': ['arcd', 'tech-exchange'],
  'Vertex AI': ['arcd', 'tech-exchange'],
  'Git / GitHub': ['google-l3', 'google-intern', 'dem', 'arcd'],
};

export const DEM_NODE_INFO: Record<string, string> = {
  'api-gateway': 'api-gateway · Nmap :8080 open · Trivy: 2 medium CVEs · Gobuster enum ready',
  'worker-node': 'worker-node · privileged:true · Grype: 1 critical CVE · Metasploit check ready',
  'redis-cache': 'redis-cache · internal bridge only · Dockle CIS: PASS · 0 high/critical CVEs',
};

export const OOM_LANES: OomLaneDef[] = [
  { title: 'System', range: 'oom -900', minRx: 0.01, maxRx: 0.33 },
  { title: 'Foreground', range: 'oom 0–100', minRx: 0.335, maxRx: 0.665 },
  { title: 'Svc / Cached', range: 'oom 200+', minRx: 0.67, maxRx: 0.99 },
];

export const PROCESS_GRAPH_NODES: ProcessNodeDef[] = [
  { label: 'system_server', info: 'system_server · oom -900 (System) · 3 Binder IPC links', lane: 0, rx: 0.165, ry: 0.40 },
  { label: 'network.stack', info: 'network.stack · oom -800 (Persistent) · 1 Binder IPC link', lane: 0, rx: 0.165, ry: 0.78 },
  { label: 'app.main', info: 'app.main · oom 0 (Foreground) · 2 Binder IPC links', lane: 1, rx: 0.50, ry: 0.40 },
  { label: 'ui.launcher', info: 'ui.launcher · oom 100 (Visible) · 1 Binder IPC link', lane: 1, rx: 0.50, ry: 0.78 },
  { label: 'bound.service', info: 'bound.service · oom 200 (Service) · 4 Binder IPC links', lane: 2, rx: 0.835, ry: 0.40 },
  { label: 'cached.worker', info: 'cached.worker · oom 900 (Cached) · 1 Binder IPC link', lane: 2, rx: 0.835, ry: 0.78 },
];

// Directed Binder IPC relationships: [clientProcessIdx, targetProcessIdx]
export const PROCESS_GRAPH_EDGES: [number, number][] = [
  [2, 0], // app.main -> system_server
  [2, 4], // app.main -> bound.service
  [3, 0], // ui.launcher -> system_server
  [4, 0], // bound.service -> system_server
  [4, 1], // bound.service -> network.stack
  [5, 4], // cached.worker -> bound.service
];

export const STACK_CATEGORIES: StackCategory[] = [
  {
    title: 'Languages',
    items: ['Java', 'Kotlin', 'Python', 'TypeScript', 'SQL', 'C', 'JavaScript'],
  },
  {
    title: 'Android & Systems',
    items: ['AOSP', 'ADB', 'Glide', 'Android Bitmaps', 'Protobuf', 'Docker'],
  },
  {
    title: 'Frameworks & Viz',
    items: ['Angular', 'D3.js', 'PyTorch', 'React Native', 'Jasmine', 'HTML / CSS'],
  },
  {
    title: 'Data, Cloud & Tooling',
    items: ['BigQuery', 'Neo4j', 'Google Cloud', 'Vertex AI', 'MySQL', 'Git / GitHub'],
  },
];
