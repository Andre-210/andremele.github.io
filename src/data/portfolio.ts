export interface QuickFact {
  label: string;
  value: string;
  subvalue: string;
}

export interface TimelineSlice {
  id: string;
  trackId: 'google' | 'projects' | 'education';
  shortLabel: string;
  leftPct: number;
  widthPct: number;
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
  tid: string;
}

export interface StackCategory {
  title: string;
  items: string[];
}

export interface ProcessNodeDef {
  label: string;
  info: string;
  xRatio: number;
  yRatio: number;
}

export const PROFILE = {
  brand: 'andre.mele',
  name: 'Andre Melendez',
  orgLine: 'Google · Platforms & Devices',
  roleLine: 'L3 Software Engineer · Android Platform Performance & System Health',
  location: 'Mountain View, CA',
  email: 'andre.melendez5835@gmail.com',
  resumeUrl: '/resume.pdf',
  portraitUrl: '/portrait.webp',
  portraitAlt: 'Portrait of Andre Melendez',
  metaDescription:
    'Andre Melendez — L3 Software Engineer on Google’s Android Platform Performance & System Health team working on image loading libraries (Glide), Bitmaps, and AOSP.',
  introParagraphs: [
    'Right now I’m on Google’s Android Platform Performance & System Health team working on image loading libraries like Glide and Bitmap pipelines across AOSP — chasing the milliseconds and megabytes that keep Android scrolling smooth.',
    'Away from traces and profilers, you’ll usually catch me on a basketball court, hiking, at the gym, watching anime, or hanging out with my Shih-Tzu.',
  ],
  quickFacts: [
    {
      label: 'EDUCATION',
      value: 'B.S. CS · UTEP ’25',
      subvalue: '3.68 Major GPA',
    },
    {
      label: 'FOCUS',
      value: 'Glide · Bitmaps · AOSP',
      subvalue: 'Java & Kotlin',
    },
    {
      label: 'LOCATION & LANG',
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
  { id: 'google', name: 'Google · Android', tid: 'tid: 1001 · P&D' },
  { id: 'projects', name: 'Systems & AI Builds', tid: 'tid: 2048 · labs' },
  { id: 'education', name: 'Education & Ops', tid: 'tid: 3010 · utep' },
];

export const TIMELINE_SLICES: TimelineSlice[] = [
  {
    id: 'tech-exchange',
    trackId: 'google',
    shortLabel: 'Tech Exch',
    leftPct: 50,
    widthPct: 11,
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
    leftPct: 69,
    widthPct: 13,
    variant: 'slice1',
    trackLabel: 'Google · Android Orchestration Frameworks',
    duration: 'May 2025 – Aug 2025 · Mountain View, CA',
    title: 'Software Engineering Intern — Orchestration Frameworks',
    impact: 'Protobuf metadata deploying on 2B+ devices',
    bullets: [
      'Extended Android Protocol Buffers to capture critical process relationship metadata, shipping contributions slated for 2B+ Android devices.',
      'Built a Python decoding pipeline to transform Android Protobuf payloads into structured JSON for interactive inspection.',
      'Developed an Angular + TypeScript + D3.js web application rendering interactive process dependency graphs, streamlining Android Framework debugging workflows.',
    ],
    tags: ['Protobuf', 'Python', 'Java', 'TypeScript', 'Angular', 'D3.js', 'Jasmine'],
    links: [],
  },
  {
    id: 'google-l3',
    trackId: 'google',
    shortLabel: 'L3 Android Perf',
    leftPct: 83,
    widthPct: 15.5,
    variant: 'accent',
    trackLabel: 'Google · Platforms & Devices',
    duration: '2026 – Present · Mountain View, CA',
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
    leftPct: 49,
    widthPct: 12,
    variant: 'slice2',
    trackLabel: 'Systems & AI Builds · Google Tech Exchange',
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
    leftPct: 62,
    widthPct: 10,
    variant: 'slice3',
    trackLabel: 'Systems & AI Builds · Google Tech Exchange',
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
    leftPct: 73,
    widthPct: 19,
    variant: 'slice1',
    trackLabel: 'Department of Defense · DEVCOM',
    duration: 'Jan 2025 – Dec 2025 · Capstone Lead',
    title: 'Docker Exploit Mapper (DEM) — Team Lead (7 Engineers)',
    impact: 'Saves DEVCOM analysts 40+ hrs/month',
    bullets: [
      'Led a 7-engineer team building a container security assessment web platform for DEVCOM penetration testers.',
      'Engineered automated container discovery and Neo4j topology visualization using Docker API and Nmap, integrated with Trivy, Grype, and Dockle CVE/compliance scanners.',
      'Enabled controlled exploit validation workflows via Metasploit and Gobuster, automating repetitive manual assessments.',
    ],
    tags: ['Docker API', 'Neo4j', 'Trivy', 'Grype', 'Dockle', 'Nmap', 'Metasploit'],
    links: [],
  },
  {
    id: 'epcc',
    trackId: 'education',
    shortLabel: 'EPCC (4.0) · EPA Project',
    leftPct: 2,
    widthPct: 22,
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
    leftPct: 26,
    widthPct: 57,
    variant: 'slice2',
    trackLabel: 'Education · University of Texas at El Paso',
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

export const PROCESS_GRAPH_NODES: ProcessNodeDef[] = [
  { label: 'system_server', info: 'system_server · core Android services & Binder hub', xRatio: 0.16, yRatio: 0.30 },
  { label: 'AMS / Proc', info: 'ActivityManager · process lifecycle & OOM adj', xRatio: 0.44, yRatio: 0.20 },
  { label: 'app_process', info: 'app_process · Glide image loader & Bitmap pool', xRatio: 0.39, yRatio: 0.72 },
  { label: 'RenderThread', info: 'RenderThread · HWUI draw & texture upload', xRatio: 0.70, yRatio: 0.28 },
  { label: 'BitmapPool', info: 'BitmapPool · reusable native/managed image memory', xRatio: 0.67, yRatio: 0.80 },
  { label: 'SurfaceFlinger', info: 'SurfaceFlinger · 60/120Hz VSync composition', xRatio: 0.84, yRatio: 0.54 },
];

export const PROCESS_GRAPH_EDGES: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 3],
  [2, 4],
  [3, 5],
  [4, 5],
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
