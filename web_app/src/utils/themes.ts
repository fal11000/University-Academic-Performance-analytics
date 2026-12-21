export type ThemeId = "dark-glass" | "academic-light" | "mint-teal" | "warm-editorial";

export interface AppTheme {
  id: ThemeId;
  label: string;
  shortLabel: string;
  isDark: boolean;
  swatchColor: string;
  pageBg: string;
  coverOverlay: string;
  gridClass: string;
  headerBar: string;
  surfaceCard: string;
  surfaceCardInteractive: string;
  subCard: string;
  tableHead: string;
  tableBody: string;
  tableRowHover: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentText: string;
  heroAccentSpan: string;
  primaryButton: string;
  secondaryButton: string;
  pillBadge: string;
  navLink: string;
  navLinkActive: string;
  inputClass: string;
  tabActive: string;
  tabInactive: string;
  chipActive: string;
  chipInactive: string;
  auditBanner: string;
  sectorBanner: string;
  positivePill: string;
  warningPill: string;
  dangerPill: string;
  infoPill: string;
  neutralPill: string;
  spotlightRing: string;
  spotlightGlow: string;
  kpiTopBorders: [string, string, string, string];
  sliderAccents: {
    cgpa: string;
    att: string;
    backlog: string;
    other: string;
  };
  chart: {
    text: string;
    textStrong: string;
    splitLine: string;
    axisLine: string;
    tooltipBg: string;
    tooltipBorder: string;
    tooltipText: string;
    tooltipTitle: string;
    markLine: string;
    gaugeTrack: string;
    gaugePointer: string;
    gaugeDetail: string;
    barGradients: {
      avg_cgpa: [string, string];
      placement_rate_pct: [string, string];
      avg_accepted_ctc_lpa: [string, string];
      active_backlog_pct: [string, string];
    };
    good: string;
    bad: string;
    warn: string;
  };
}

export const THEMES: Record<ThemeId, AppTheme> = {
  "dark-glass": {
    id: "dark-glass",
    label: "Dark Glass",
    shortLabel: "Dark",
    isDark: true,
    swatchColor: "#22d3ee",
    pageBg: "bg-[#070B14] bg-[radial-gradient(ellipse_at_top,_rgba(14,165,233,0.14),_transparent_55%)] text-slate-100",
    coverOverlay:
      "bg-[radial-gradient(ellipse_at_top_left,_rgba(34,211,238,0.16),_transparent_50%),radial-gradient(ellipse_at_bottom_right,_rgba(99,102,241,0.18),_transparent_52%)]",
    gridClass: "hero-grid-bg-dark",
    headerBar: "border-b border-slate-800/80 bg-[#070B14]/85 backdrop-blur-md",
    surfaceCard: "rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl backdrop-blur-md",
    surfaceCardInteractive:
      "rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-lg backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-cyan-400/50 hover:bg-slate-900/95",
    subCard: "rounded-xl border border-slate-800 bg-slate-950/65",
    tableHead: "bg-slate-950/90 text-slate-400",
    tableBody: "divide-y divide-slate-800/70 bg-slate-900/40",
    tableRowHover: "hover:bg-slate-800/45",
    textPrimary: "text-white",
    textSecondary: "text-slate-300",
    textMuted: "text-slate-400",
    accentText: "text-cyan-300",
    heroAccentSpan: "bg-gradient-to-r from-cyan-300 via-sky-200 to-indigo-300 bg-clip-text text-transparent",
    primaryButton:
      "bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 text-slate-950 shadow-[0_0_36px_-8px_rgba(34,211,238,0.6)] hover:shadow-[0_0_48px_-6px_rgba(34,211,238,0.8)]",
    secondaryButton:
      "border border-slate-700 bg-slate-900/80 text-slate-100 hover:border-cyan-400/60 hover:bg-slate-800",
    pillBadge: "border border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
    navLink: "text-slate-300 hover:bg-slate-800 hover:text-white",
    navLinkActive: "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/40",
    inputClass:
      "rounded-lg border border-slate-700 bg-slate-950/85 text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none",
    tabActive: "bg-cyan-400 text-slate-950 shadow-sm",
    tabInactive: "border border-slate-700/80 bg-slate-800/70 text-slate-300 hover:text-white",
    chipActive: "bg-indigo-500/25 text-indigo-300 ring-1 ring-indigo-400/50",
    chipInactive: "bg-slate-800/60 text-slate-400 hover:text-slate-200",
    auditBanner: "rounded-2xl border border-emerald-500/30 bg-emerald-950/20",
    sectorBanner: "rounded-2xl border border-amber-500/30 bg-amber-950/15",
    positivePill: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40",
    warningPill: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40",
    dangerPill: "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/40",
    infoPill: "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/40",
    neutralPill: "bg-slate-800/80 text-slate-300 ring-1 ring-slate-700",
    spotlightRing: "rgba(34, 211, 238, 0.85)",
    spotlightGlow: "rgba(34, 211, 238, 0.36)",
    kpiTopBorders: ["border-t-cyan-400", "border-t-indigo-400", "border-t-emerald-400", "border-t-amber-400"],
    sliderAccents: {
      cgpa: "accent-cyan-400",
      att: "accent-emerald-400",
      backlog: "accent-rose-400",
      other: "accent-indigo-400",
    },
    chart: {
      text: "#94a3b8",
      textStrong: "#e2e8f0",
      splitLine: "rgba(148,163,184,0.14)",
      axisLine: "#334155",
      tooltipBg: "#0f172a",
      tooltipBorder: "#334155",
      tooltipText: "#f8fafc",
      tooltipTitle: "#38bdf8",
      markLine: "#fbbf24",
      gaugeTrack: "rgba(148,163,184,0.16)",
      gaugePointer: "#f8fafc",
      gaugeDetail: "#f8fafc",
      barGradients: {
        avg_cgpa: ["#38bdf8", "#818cf8"],
        placement_rate_pct: ["#10b981", "#34d399"],
        avg_accepted_ctc_lpa: ["#a855f7", "#38bdf8"],
        active_backlog_pct: ["#f43f5e", "#f59e0b"],
      },
      good: "#10b981",
      bad: "#f43f5e",
      warn: "#f59e0b",
    },
  },

  "academic-light": {
    id: "academic-light",
    label: "Clean Academic Light",
    shortLabel: "Light",
    isDark: false,
    swatchColor: "#1d4ed8",
    pageBg: "bg-[#F4F7FB] bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.08),_transparent_58%)] text-slate-900",
    coverOverlay:
      "bg-[radial-gradient(ellipse_at_top_left,_rgba(37,99,235,0.12),_transparent_52%),radial-gradient(ellipse_at_bottom_right,_rgba(217,119,6,0.10),_transparent_50%)]",
    gridClass: "hero-grid-bg-light",
    headerBar: "border-b border-slate-200/90 bg-white/90 backdrop-blur-md shadow-sm",
    surfaceCard: "rounded-2xl border border-slate-200/90 bg-white shadow-sm",
    surfaceCardInteractive:
      "rounded-2xl border border-slate-200/90 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-blue-500/60 hover:shadow-md",
    subCard: "rounded-xl border border-slate-200 bg-slate-50/90",
    tableHead: "bg-slate-100/90 text-slate-600",
    tableBody: "divide-y divide-slate-200/80 bg-white",
    tableRowHover: "hover:bg-blue-50/50",
    textPrimary: "text-slate-900",
    textSecondary: "text-slate-700",
    textMuted: "text-slate-500",
    accentText: "text-blue-700",
    heroAccentSpan: "bg-gradient-to-r from-blue-700 via-indigo-700 to-amber-600 bg-clip-text text-transparent",
    primaryButton:
      "bg-gradient-to-r from-blue-700 to-indigo-700 text-white shadow-md shadow-blue-700/20 hover:from-blue-800 hover:to-indigo-800",
    secondaryButton:
      "border border-slate-300 bg-white text-slate-800 shadow-sm hover:border-blue-500 hover:bg-blue-50/50",
    pillBadge: "border border-blue-200 bg-blue-50 text-blue-800",
    navLink: "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
    navLinkActive: "bg-blue-50 text-blue-800 ring-1 ring-blue-300",
    inputClass:
      "rounded-lg border border-slate-300 bg-white text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none",
    tabActive: "bg-blue-700 text-white shadow-sm",
    tabInactive: "border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200/70",
    chipActive: "bg-blue-100 text-blue-800 ring-1 ring-blue-300",
    chipInactive: "bg-slate-100 text-slate-600 hover:bg-slate-200",
    auditBanner: "rounded-2xl border border-emerald-200 bg-emerald-50/75",
    sectorBanner: "rounded-2xl border border-amber-200 bg-amber-50/75",
    positivePill: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300",
    warningPill: "bg-amber-100 text-amber-800 ring-1 ring-amber-300",
    dangerPill: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
    infoPill: "bg-blue-100 text-blue-800 ring-1 ring-blue-300",
    neutralPill: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
    spotlightRing: "rgba(29, 78, 216, 0.78)",
    spotlightGlow: "rgba(37, 99, 235, 0.28)",
    kpiTopBorders: ["border-t-blue-600", "border-t-indigo-600", "border-t-emerald-600", "border-t-amber-500"],
    sliderAccents: {
      cgpa: "accent-blue-700",
      att: "accent-emerald-600",
      backlog: "accent-rose-600",
      other: "accent-indigo-600",
    },
    chart: {
      text: "#475569",
      textStrong: "#0f172a",
      splitLine: "rgba(15,23,42,0.08)",
      axisLine: "#cbd5e1",
      tooltipBg: "#ffffff",
      tooltipBorder: "#cbd5e1",
      tooltipText: "#0f172a",
      tooltipTitle: "#1d4ed8",
      markLine: "#b45309",
      gaugeTrack: "rgba(15,23,42,0.10)",
      gaugePointer: "#1e293b",
      gaugeDetail: "#0f172a",
      barGradients: {
        avg_cgpa: ["#1d4ed8", "#0284c7"],
        placement_rate_pct: ["#059669", "#10b981"],
        avg_accepted_ctc_lpa: ["#4f46e5", "#0ea5e9"],
        active_backlog_pct: ["#dc2626", "#d97706"],
      },
      good: "#059669",
      bad: "#dc2626",
      warn: "#d97706",
    },
  },

  "mint-teal": {
    id: "mint-teal",
    label: "Mint / Teal",
    shortLabel: "Mint",
    isDark: false,
    swatchColor: "#0d9488",
    pageBg: "bg-[#EDFBF7] bg-[radial-gradient(ellipse_at_top,_rgba(13,148,136,0.10),_transparent_58%)] text-slate-900",
    coverOverlay:
      "bg-[radial-gradient(ellipse_at_top_left,_rgba(20,184,166,0.15),_transparent_52%),radial-gradient(ellipse_at_bottom_right,_rgba(244,63,94,0.08),_transparent_50%)]",
    gridClass: "hero-grid-bg-light",
    headerBar: "border-b border-teal-200/80 bg-[#F4FDFB]/90 backdrop-blur-md",
    surfaceCard: "rounded-2xl border border-teal-200/80 bg-white/95 shadow-sm",
    surfaceCardInteractive:
      "rounded-2xl border border-teal-200/80 bg-white/95 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-teal-500/70 hover:shadow-md",
    subCard: "rounded-xl border border-teal-100 bg-teal-50/45",
    tableHead: "bg-teal-50/90 text-teal-900/70",
    tableBody: "divide-y divide-teal-100 bg-white",
    tableRowHover: "hover:bg-teal-50/50",
    textPrimary: "text-slate-900",
    textSecondary: "text-slate-700",
    textMuted: "text-slate-500",
    accentText: "text-teal-700",
    heroAccentSpan: "bg-gradient-to-r from-teal-700 via-emerald-600 to-cyan-700 bg-clip-text text-transparent",
    primaryButton:
      "bg-gradient-to-r from-teal-700 to-emerald-600 text-white shadow-md shadow-teal-700/20 hover:from-teal-800 hover:to-emerald-700",
    secondaryButton:
      "border border-teal-300 bg-white text-teal-950 hover:border-teal-500 hover:bg-teal-50",
    pillBadge: "border border-teal-300 bg-teal-50 text-teal-800",
    navLink: "text-slate-600 hover:bg-teal-100/60 hover:text-teal-950",
    navLinkActive: "bg-teal-100 text-teal-900 ring-1 ring-teal-400/60",
    inputClass:
      "rounded-lg border border-teal-200 bg-white text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none",
    tabActive: "bg-teal-700 text-white shadow-sm",
    tabInactive: "border border-teal-200 bg-teal-50/70 text-teal-900 hover:bg-teal-100",
    chipActive: "bg-teal-600 text-white",
    chipInactive: "bg-teal-50 text-teal-800 hover:bg-teal-100",
    auditBanner: "rounded-2xl border border-emerald-300/80 bg-emerald-50/80",
    sectorBanner: "rounded-2xl border border-amber-300/80 bg-amber-50/75",
    positivePill: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300",
    warningPill: "bg-amber-100 text-amber-800 ring-1 ring-amber-300",
    dangerPill: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
    infoPill: "bg-teal-100 text-teal-800 ring-1 ring-teal-300",
    neutralPill: "bg-teal-50 text-teal-900 ring-1 ring-teal-200",
    spotlightRing: "rgba(13, 148, 136, 0.80)",
    spotlightGlow: "rgba(20, 184, 166, 0.30)",
    kpiTopBorders: ["border-t-teal-600", "border-t-emerald-500", "border-t-cyan-600", "border-t-rose-500"],
    sliderAccents: {
      cgpa: "accent-teal-700",
      att: "accent-emerald-600",
      backlog: "accent-rose-600",
      other: "accent-cyan-700",
    },
    chart: {
      text: "#334155",
      textStrong: "#0f172a",
      splitLine: "rgba(13,148,136,0.11)",
      axisLine: "#99f6e4",
      tooltipBg: "#ffffff",
      tooltipBorder: "#5eead4",
      tooltipText: "#0f172a",
      tooltipTitle: "#0f766e",
      markLine: "#ea580c",
      gaugeTrack: "rgba(13,148,136,0.12)",
      gaugePointer: "#0f172a",
      gaugeDetail: "#0f172a",
      barGradients: {
        avg_cgpa: ["#0f766e", "#14b8a6"],
        placement_rate_pct: ["#059669", "#10b981"],
        avg_accepted_ctc_lpa: ["#0284c7", "#0d9488"],
        active_backlog_pct: ["#e11d48", "#f97316"],
      },
      good: "#059669",
      bad: "#e11d48",
      warn: "#ea580c",
    },
  },

  "warm-editorial": {
    id: "warm-editorial",
    label: "Warm Editorial",
    shortLabel: "Warm",
    isDark: false,
    swatchColor: "#c2410c",
    pageBg: "bg-[#FBF6EE] bg-[radial-gradient(ellipse_at_top,_rgba(217,119,6,0.10),_transparent_58%)] text-stone-900",
    coverOverlay:
      "bg-[radial-gradient(ellipse_at_top_left,_rgba(194,65,12,0.12),_transparent_52%),radial-gradient(ellipse_at_bottom_right,_rgba(126,34,206,0.08),_transparent_52%)]",
    gridClass: "hero-grid-bg-light",
    headerBar: "border-b border-stone-200/90 bg-[#FFFDF8]/90 backdrop-blur-md",
    surfaceCard: "rounded-2xl border border-stone-200/90 bg-[#FFFDF9] shadow-sm",
    surfaceCardInteractive:
      "rounded-2xl border border-stone-200/90 bg-[#FFFDF9] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-orange-500/60 hover:shadow-md",
    subCard: "rounded-xl border border-stone-200/80 bg-amber-50/45",
    tableHead: "bg-stone-100/90 text-stone-600",
    tableBody: "divide-y divide-stone-200/75 bg-[#FFFDF9]",
    tableRowHover: "hover:bg-amber-50/60",
    textPrimary: "text-stone-900",
    textSecondary: "text-stone-700",
    textMuted: "text-stone-500",
    accentText: "text-orange-700",
    heroAccentSpan: "bg-gradient-to-r from-orange-700 via-amber-600 to-rose-700 bg-clip-text text-transparent",
    primaryButton:
      "bg-gradient-to-r from-orange-700 to-amber-600 text-white shadow-md shadow-orange-700/20 hover:from-orange-800 hover:to-amber-700",
    secondaryButton:
      "border border-stone-300 bg-[#FFFDF9] text-stone-800 hover:border-orange-600 hover:bg-amber-50",
    pillBadge: "border border-orange-200 bg-orange-50 text-orange-800",
    navLink: "text-stone-600 hover:bg-stone-200/60 hover:text-stone-900",
    navLinkActive: "bg-orange-100 text-orange-900 ring-1 ring-orange-300",
    inputClass:
      "rounded-lg border border-stone-300 bg-white text-stone-900 placeholder-stone-400 focus:border-orange-600 focus:outline-none",
    tabActive: "bg-orange-700 text-white shadow-sm",
    tabInactive: "border border-stone-200 bg-stone-100 text-stone-700 hover:bg-stone-200/70",
    chipActive: "bg-orange-700 text-white",
    chipInactive: "bg-stone-100 text-stone-700 hover:bg-stone-200",
    auditBanner: "rounded-2xl border border-emerald-300/80 bg-emerald-50/75",
    sectorBanner: "rounded-2xl border border-amber-300/80 bg-amber-50/85",
    positivePill: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300",
    warningPill: "bg-amber-100 text-amber-800 ring-1 ring-amber-300",
    dangerPill: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
    infoPill: "bg-orange-100 text-orange-800 ring-1 ring-orange-300",
    neutralPill: "bg-stone-100 text-stone-700 ring-1 ring-stone-200",
    spotlightRing: "rgba(194, 65, 12, 0.82)",
    spotlightGlow: "rgba(217, 119, 6, 0.32)",
    kpiTopBorders: ["border-t-orange-600", "border-t-amber-500", "border-t-emerald-600", "border-t-rose-600"],
    sliderAccents: {
      cgpa: "accent-orange-700",
      att: "accent-emerald-700",
      backlog: "accent-rose-700",
      other: "accent-amber-700",
    },
    chart: {
      text: "#57534e",
      textStrong: "#1c1917",
      splitLine: "rgba(87,83,78,0.11)",
      axisLine: "#d6d3d1",
      tooltipBg: "#fffdf9",
      tooltipBorder: "#d6d3d1",
      tooltipText: "#1c1917",
      tooltipTitle: "#c2410c",
      markLine: "#7c2d12",
      gaugeTrack: "rgba(87,83,78,0.12)",
      gaugePointer: "#1c1917",
      gaugeDetail: "#1c1917",
      barGradients: {
        avg_cgpa: ["#c2410c", "#d97706"],
        placement_rate_pct: ["#15803d", "#0d9488"],
        avg_accepted_ctc_lpa: ["#9333ea", "#c2410c"],
        active_backlog_pct: ["#be123c", "#ea580c"],
      },
      good: "#15803d",
      bad: "#be123c",
      warn: "#d97706",
    },
  },
};

export const THEME_LIST: AppTheme[] = [
  THEMES["dark-glass"],
  THEMES["academic-light"],
  THEMES["mint-teal"],
  THEMES["warm-editorial"],
];
