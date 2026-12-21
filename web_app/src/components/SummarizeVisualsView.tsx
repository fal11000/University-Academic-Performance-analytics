import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type * as echarts from "echarts";
import {
  Activity,
  Award,
  BarChart2,
  BarChart3,
  BookOpen,
  Compass,
  Filter,
  Flame,
  GraduationCap,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  PieChart,
  Presentation,
  RotateCcw,
  Rows3,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import type { ExecutiveBundle } from "../types";
import type { AppTheme } from "../utils/themes";
import {
  buildBatchAreaSeries,
  buildBranchStackedBars,
  buildCourseScatter,
  buildDonutBreakdown,
  buildHeatmapData,
  buildHistogram,
  buildKdeCurves,
  buildScatterGroups,
  buildSemesterLineSeries,
  DEFAULT_VISUAL_FILTERS,
  filterVisualStudents,
  hasActiveVisualFilters,
  type VisualLensFilters,
} from "../utils/visualAnalytics";
import { EChartCard } from "./EChartCard";
import { prefersReducedMotion } from "../utils/motion";

interface SummarizeVisualsViewProps {
  theme: AppTheme;
  bundle: ExecutiveBundle;
}

type GalleryTemplateId = "bento" | "deck" | "story" | "chapters";
type StoryChapterId = "all" | "academics" | "distribution" | "placements" | "cohorts";
type VisualCardId = "heatmap" | "line" | "scatter" | "donut" | "histogram" | "kde" | "area" | "bars";

interface VisualCardShellProps {
  id: VisualCardId;
  slideNo: string;
  theme: AppTheme;
  title: string;
  subtitle: string;
  badge: string;
  icon: ReactNode;
  accentTopBorder: string;
  template: GalleryTemplateId;
  controls?: ReactNode;
  footerInsight?: string;
  fullWidth?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  isHighlighted?: boolean;
  cardRef?: (el: HTMLElement | null) => void;
  isEmpty?: boolean;
  emptyText?: string;
  children: ReactNode;
}

function VisualCardShell({
  slideNo,
  theme,
  title,
  subtitle,
  badge,
  icon,
  accentTopBorder,
  template,
  controls,
  footerInsight,
  fullWidth = false,
  isExpanded = false,
  onToggleExpand,
  isHighlighted = false,
  cardRef,
  isEmpty = false,
  emptyText = "No matching records for this filter combination.",
  children,
}: VisualCardShellProps) {
  const spanFull = template === "story" || isExpanded || (template === "bento" && fullWidth);
  const canExpand = template !== "story" && onToggleExpand;

  return (
    <article
      ref={cardRef}
      className={`group relative flex scroll-mt-24 flex-col justify-between overflow-hidden border-t-[3px] p-5 transition duration-200 ${accentTopBorder} ${
        theme.surfaceCard
      } ${theme.isDark ? "hover:border-slate-700" : "hover:shadow-md"} ${
        spanFull ? "lg:col-span-2" : ""
      } ${isHighlighted ? "target-spotlight" : ""}`}
    >
      {/* Card Header */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${theme.subCard} ${theme.accentText}`}
          >
            {icon}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${theme.infoPill}`}
              >
                {badge}
              </span>
              {template === "deck" && (
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${theme.neutralPill}`}
                >
                  Slide {slideNo}
                </span>
              )}
              {template === "story" && (
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${theme.positivePill}`}
                >
                  Chapter {slideNo}
                </span>
              )}
            </div>
            <h3 className={`mt-1.5 text-base font-bold tracking-tight ${theme.textPrimary}`}>{title}</h3>
            <p className={`mt-0.5 text-xs leading-relaxed ${theme.textMuted}`}>{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          {controls}
          {canExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              title={isExpanded ? "Restore grid size" : "Expand card full-width"}
              aria-label={isExpanded ? "Restore card width" : "Expand card full width"}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                theme.isDark
                  ? "border-slate-700 bg-slate-800/80 text-slate-300 hover:border-cyan-400 hover:text-white"
                  : "border-black/10 bg-black/[0.03] text-stone-600 hover:border-black/25 hover:text-stone-900"
              }`}
            >
              {isExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Chart Canvas (graphs themselves stay unchanged) */}
      {isEmpty ? (
        <div
          className={`flex h-64 items-center justify-center rounded-xl text-xs font-medium ${theme.subCard} ${theme.textMuted}`}
        >
          {emptyText}
        </div>
      ) : (
        <div className={`rounded-xl p-1 ${theme.isDark ? "bg-slate-950/35" : "bg-black/[0.015]"}`}>
          {children}
        </div>
      )}

      {/* Live Key Insight Footer Strip */}
      {footerInsight && !isEmpty && (
        <div
          className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs ${theme.subCard} ${theme.textSecondary}`}
        >
          <Sparkles className={`h-3.5 w-3.5 shrink-0 ${theme.accentText}`} />
          <span>{footerInsight}</span>
        </div>
      )}
    </article>
  );
}

const TEMPLATE_OPTIONS: Array<{
  id: GalleryTemplateId;
  label: string;
  caption: string;
  icon: typeof LayoutGrid;
}> = [
  { id: "bento", label: "Editorial Bento", caption: "Featured wide + paired grid", icon: LayoutGrid },
  { id: "deck", label: "Slide Deck (2×4)", caption: "Symmetric projector slides", icon: Presentation },
  { id: "story", label: "Widescreen Story", caption: "Full-width annual report", icon: Rows3 },
  { id: "chapters", label: "Chapter Studio", caption: "Focus 2 visuals at a time", icon: BookOpen },
];

const CHAPTER_TABS: Array<{ id: StoryChapterId; label: string; cards: VisualCardId[] }> = [
  { id: "all", label: "All 8 Visuals", cards: ["heatmap", "line", "scatter", "donut", "histogram", "kde", "area", "bars"] },
  { id: "academics", label: "1 · Grades & Attendance", cards: ["heatmap", "line"] },
  { id: "distribution", label: "2 · Student Spread & Marks", cards: ["scatter", "histogram"] },
  { id: "placements", label: "3 · Placements & Salaries", cards: ["donut", "kde"] },
  { id: "cohorts", label: "4 · Batch & Branch Risk", cards: ["area", "bars"] },
];

const COHORT_PRESETS: Array<{ id: string; label: string; filters: VisualLensFilters }> = [
  { id: "campus", label: "Full Campus", filters: DEFAULT_VISUAL_FILTERS },
  { id: "scholars", label: "Top Scholars (8.5+)", filters: { ...DEFAULT_VISUAL_FILTERS, cgpaBand: "8.5+" } },
  { id: "lowatt", label: "Low Attendance (<65%)", filters: { ...DEFAULT_VISUAL_FILTERS, attBand: "<65" } },
  { id: "btech_top", label: "B.Tech Regular (85%+ Att)", filters: { ...DEFAULT_VISUAL_FILTERS, program: "BTECH", attBand: "85+" } },
  { id: "grad2026", label: "Class of 2026", filters: { ...DEFAULT_VISUAL_FILTERS, gradYear: "2026" } },
];

const QUICK_JUMP_ITEMS: Array<{ id: VisualCardId; short: string }> = [
  { id: "heatmap", short: "01 Heatmap" },
  { id: "line", short: "02 Trends" },
  { id: "scatter", short: "03 Scatter" },
  { id: "donut", short: "04 Donut" },
  { id: "histogram", short: "05 Histogram" },
  { id: "kde", short: "06 Density" },
  { id: "area", short: "07 Area" },
  { id: "bars", short: "08 Branch Bars" },
];

const CGPA_BUTTONS: Array<{ id: VisualLensFilters["cgpaBand"]; label: string }> = [
  { id: "ALL", label: "All CGPA" },
  { id: "<6.5", label: "< 6.5" },
  { id: "6.5-7.5", label: "6.5 – 7.5" },
  { id: "7.5-8.5", label: "7.5 – 8.5" },
  { id: "8.5+", label: "8.5+" },
];

const ATT_BUTTONS: Array<{ id: VisualLensFilters["attBand"]; label: string }> = [
  { id: "ALL", label: "All Attendance" },
  { id: "<65", label: "< 65%" },
  { id: "65-75", label: "65 – 75%" },
  { id: "75-85", label: "75 – 85%" },
  { id: "85+", label: "85%+" },
];

const SCHOOL_BUTTONS = [
  { id: "ALL", label: "All Schools" },
  { id: "School of Computing", label: "Computing" },
  { id: "School of Engineering", label: "Engineering" },
];

const PROGRAM_BUTTONS = [
  { id: "ALL", label: "All Degrees" },
  { id: "BTECH", label: "B.Tech" },
  { id: "MTECH", label: "M.Tech" },
];

const GRAD_YEARS = ["ALL", "2025", "2026", "2027", "2028", "2029"];

export function SummarizeVisualsView({ theme, bundle }: SummarizeVisualsViewProps) {
  const [filters, setFilters] = useState<VisualLensFilters>(DEFAULT_VISUAL_FILTERS);
  const [layoutTemplate, setLayoutTemplate] = useState<GalleryTemplateId>("bento");
  const [activeChapter, setActiveChapter] = useState<StoryChapterId>("academics");
  const [expandedCard, setExpandedCard] = useState<VisualCardId | null>(null);
  const [highlightedCard, setHighlightedCard] = useState<VisualCardId | null>(null);
  const [heatmapMetric, setHeatmapMetric] = useState<"placementRate" | "avgCgpa">("placementRate");
  const [scatterMode, setScatterMode] = useState<"students" | "courses">("students");
  const [donutMode, setDonutMode] = useState<"status" | "tier">("status");
  const [histMode, setHistMode] = useState<"cgpa" | "ctc">("cgpa");
  const [kdeMetric, setKdeMetric] = useState<"cgpa" | "ctc">("cgpa");
  const [kdeGroup, setKdeGroup] = useState<"school" | "outcome">("school");
  const [barMode, setBarMode] = useState<"risk" | "backlogs">("risk");

  const cardRefs = useRef<Record<VisualCardId, HTMLElement | null>>({
    heatmap: null,
    line: null,
    scatter: null,
    donut: null,
    histogram: null,
    kde: null,
    area: null,
    bars: null,
  });
  const spotTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spotTimerRef.current !== null) window.clearTimeout(spotTimerRef.current);
    };
  }, []);

  const filteredStudents = useMemo(
    () => filterVisualStudents(bundle.visual_students, filters),
    [bundle.visual_students, filters]
  );

  const filtersActive = hasActiveVisualFilters(filters);

  // Palette helpers aligned cleanly with active theme
  const palette = theme.isDark
    ? ["#38bdf8", "#34d399", "#f59e0b", "#a855f7", "#f43f5e", "#94a3b8"]
    : ["#0d9488", "#2563eb", "#d97706", "#7c3aed", "#dc2626", "#64748b"];

  const axisTitleStyle = {
    color: theme.chart.textStrong,
    fontWeight: 700,
    fontSize: 11,
  };

  const chartTitle = (text: string) => ({
    text,
    left: "center" as const,
    top: 2,
    textStyle: {
      color: theme.chart.textStrong,
      fontSize: 12,
      fontWeight: 700,
      fontFamily: "Inter, sans-serif",
    },
  });

  // 1. HEATMAP: Attendance Band x Backlogs vs Placement Rate / Avg CGPA
  const heatmapStats = useMemo(() => buildHeatmapData(filteredStudents), [filteredStudents]);
  const heatmapOption = useMemo<echarts.EChartsOption>(() => {
    const isRate = heatmapMetric === "placementRate";
    const seriesData = heatmapStats.cells
      .map((c) => {
        const val = isRate ? c.placementRate : c.avgCgpa;
        return val === null ? [c.x, c.y, "-"] : [c.x, c.y, val];
      });

    return {
      backgroundColor: "transparent",
      title: chartTitle(
        isRate
          ? "Placement Rate (%) by Class Attendance & Pending Backlogs"
          : "Average CGPA by Class Attendance & Pending Backlogs"
      ),
      tooltip: {
        position: "top",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: (p: unknown) => {
          const item = p as { value?: [number, number, number | string] };
          const x = item.value?.[0] ?? 0;
          const y = item.value?.[1] ?? 0;
          const cell = heatmapStats.cells.find((c) => c.x === x && c.y === y);
          if (!cell || cell.count === 0) return "No students in this group";
          return `
            <div style="font-weight:700;color:${theme.chart.tooltipTitle}">${heatmapStats.yLabels[y]} · ${heatmapStats.xLabels[x]}</div>
            <div>Students in bucket: <b>${cell.count.toLocaleString()}</b></div>
            <div>Average CGPA: <b>${cell.avgCgpa ?? "N/A"}</b></div>
            <div>Placement Rate: <b>${cell.placementRate !== null ? `${cell.placementRate}%` : "Before final year"}</b> (${cell.placedCount}/${cell.cycleCount})</div>
          `;
        },
      },
      grid: { left: 122, right: 32, top: 44, bottom: 86, containLabel: false },
      xAxis: {
        type: "category",
        name: "Pending Backlogs",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: axisTitleStyle,
        data: heatmapStats.xLabels,
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 12 },
        splitArea: { show: true },
      },
      yAxis: {
        type: "category",
        name: "Class Attendance",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 98,
        nameTextStyle: axisTitleStyle,
        data: heatmapStats.yLabels,
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 12, margin: 10 },
        splitArea: { show: true },
      },
      visualMap: {
        min: isRate ? 0 : 4.5,
        max: isRate ? 100 : 9.2,
        calculable: false,
        orient: "horizontal",
        left: "center",
        bottom: 2,
        itemWidth: 14,
        itemHeight: 160,
        textStyle: { color: theme.chart.text, fontSize: 11 },
        text: [isRate ? "Higher %" : "Higher CGPA", isRate ? "Lower %" : "Lower CGPA"],
        inRange: {
          color: theme.isDark
            ? ["#7f1d1d", "#b45309", "#0f766e", "#10b981"]
            : ["#ffe4e6", "#fef3c7", "#99f6e4", "#34d399"],
        },
      },
      series: [
        {
          name: isRate ? "Placement Rate" : "Avg CGPA",
          type: "heatmap",
          data: seriesData,
          label: {
            show: true,
            fontWeight: 700,
            fontFamily: "JetBrains Mono, monospace",
            color: theme.isDark ? "#f8fafc" : "#1c1917",
            formatter: (p: unknown) => {
              const item = p as { value?: unknown[] };
              const v = item.value?.[2];
              if (v === "-" || v === undefined || v === null) return "—";
              return isRate ? `${Number(v).toFixed(1)}%` : Number(v).toFixed(2);
            },
          },
          emphasis: {
            itemStyle: { shadowBlur: 10, shadowColor: "rgba(0,0,0,0.28)" },
          },
        },
      ],
    };
  }, [heatmapStats, heatmapMetric, theme]);

  // 2. LINE CHART: Semester-by-Semester CGPA & Attendance Trend
  const semesterSeries = useMemo(
    () => buildSemesterLineSeries(bundle.semester_trends, filteredStudents, filters),
    [bundle.semester_trends, filteredStudents, filters]
  );
  const lineOption = useMemo<echarts.EChartsOption>(() => {
    return {
      backgroundColor: "transparent",
      title: chartTitle("Semester-wise Avg CGPA & Attendance Trend"),
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 24,
        textStyle: { color: theme.chart.textStrong, fontSize: 11 },
      },
      grid: { left: 58, right: 66, top: 64, bottom: 48, containLabel: false },
      xAxis: {
        type: "category",
        name: "Academic Semester",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: axisTitleStyle,
        data: semesterSeries.map((r) => `Sem ${r.semester}`),
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontSize: 11 },
      },
      yAxis: [
        {
          type: "value",
          name: "Avg CGPA (0–10)",
          nameLocation: "middle",
          nameRotate: 90,
          nameGap: 38,
          min: 6.0,
          max: 9.0,
          nameTextStyle: axisTitleStyle,
          splitLine: { lineStyle: { color: theme.chart.splitLine } },
          axisLabel: { color: theme.chart.text, fontSize: 11 },
        },
        {
          type: "value",
          name: "Attendance (%)",
          nameLocation: "middle",
          nameRotate: 90,
          nameGap: 48,
          min: 60,
          max: 95,
          nameTextStyle: axisTitleStyle,
          splitLine: { show: false },
          axisLabel: { color: theme.chart.text, fontSize: 11, formatter: "{value}%" },
        },
      ],
      series: [
        {
          name: "Avg CGPA (out of 10)",
          type: "line",
          smooth: true,
          symbolSize: 7,
          data: semesterSeries.map((r) => r.avgCgpa),
          lineStyle: { width: 3, color: theme.chart.barGradients.avg_cgpa[0] },
          itemStyle: { color: theme.chart.barGradients.avg_cgpa[0] },
        },
        {
          name: "Avg Attendance (%)",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          data: semesterSeries.map((r) => r.avgAtt),
          lineStyle: { width: 2.5, type: "dashed", color: theme.chart.good },
          itemStyle: { color: theme.chart.good },
        },
      ],
    };
  }, [semesterSeries, theme]);

  // 3. SCATTER PLOT: Attendance % vs CGPA (or Internal vs External Course Marks)
  const scatterGroups = useMemo(() => buildScatterGroups(filteredStudents, 600), [filteredStudents]);
  const courseScatterPoints = useMemo(
    () => buildCourseScatter(bundle.course_points, filters),
    [bundle.course_points, filters]
  );
  const scatterOption = useMemo<echarts.EChartsOption>(() => {
    if (scatterMode === "courses") {
      return {
        backgroundColor: "transparent",
        title: chartTitle("Course Internal vs. External Marks (Size = Backlog Rate)"),
        tooltip: {
          trigger: "item",
          backgroundColor: theme.chart.tooltipBg,
          borderColor: theme.chart.tooltipBorder,
          textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
          formatter: (p: unknown) => {
            const d = (p as { data?: [number, number, string, string, number] }).data;
            if (!d) return "";
            return `
              <div style="font-weight:700;color:${theme.chart.tooltipTitle}">${d[2]} (${d[3]})</div>
              <div>Internal Marks Avg: <b>${d[0].toFixed(1)}</b></div>
              <div>External Marks Avg: <b>${d[1].toFixed(1)}</b></div>
              <div>Backlog Rate: <b>${d[4].toFixed(1)}%</b></div>
            `;
          },
        },
        grid: { left: 62, right: 22, top: 52, bottom: 50, containLabel: false },
        xAxis: {
          type: "value",
          name: "Average Internal Marks",
          scale: true,
          nameLocation: "middle",
          nameGap: 30,
          nameTextStyle: axisTitleStyle,
          splitLine: { lineStyle: { color: theme.chart.splitLine } },
          axisLabel: { color: theme.chart.text, fontSize: 11 },
        },
        yAxis: {
          type: "value",
          name: "Average External Marks",
          scale: true,
          nameLocation: "middle",
          nameRotate: 90,
          nameGap: 42,
          nameTextStyle: axisTitleStyle,
          splitLine: { lineStyle: { color: theme.chart.splitLine } },
          axisLabel: { color: theme.chart.text, fontSize: 11 },
        },
        series: [
          {
            name: "Courses",
            type: "scatter",
            symbolSize: (val: number[]) => Math.max(7, Math.min(20, 6 + (val[4] ?? 0) * 0.65)),
            itemStyle: { color: theme.chart.barGradients.avg_accepted_ctc_lpa[0], opacity: 0.78 },
            data: courseScatterPoints.map((c) => [
              c.avg_internal_marks,
              c.avg_external_marks,
              `${c.course_code} ${c.course_name}`,
              c.department_code,
              c.backlog_rate_pct,
            ]),
          },
        ],
      };
    }

    return {
      backgroundColor: "transparent",
      title: chartTitle("Student Attendance (%) vs. CGPA by Outcome"),
      tooltip: {
        trigger: "item",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: (p: unknown) => {
          const item = p as { seriesName?: string; data?: [number, number, string, string, number] };
          const d = item.data;
          if (!d) return "";
          return `
            <div style="font-weight:700;color:${theme.chart.tooltipTitle}">${d[2]} (${d[3]}) · ${item.seriesName}</div>
            <div>Attendance: <b>${d[0].toFixed(1)}%</b></div>
            <div>CGPA: <b>${d[1].toFixed(2)}</b></div>
            ${d[4] > 0 ? `<div>Salary: <b>${d[4].toFixed(2)} LPA</b></div>` : ""}
          `;
        },
      },
      legend: { top: 24, textStyle: { color: theme.chart.textStrong, fontSize: 11 } },
      grid: { left: 60, right: 22, top: 68, bottom: 50, containLabel: false },
      xAxis: {
        type: "value",
        name: "Overall Attendance (%)",
        min: 25,
        max: 100,
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: axisTitleStyle,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, fontSize: 11, formatter: "{value}%" },
      },
      yAxis: {
        type: "value",
        name: "Current CGPA (0–10)",
        min: 2,
        max: 10,
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 40,
        nameTextStyle: axisTitleStyle,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, fontSize: 11 },
      },
      series: [
        {
          name: "Placed",
          type: "scatter",
          symbolSize: 6,
          itemStyle: { color: theme.chart.good, opacity: 0.72 },
          data: scatterGroups.placed.map((s) => [s.att, s.cgpa, s.id, s.dept, s.ctc]),
        },
        {
          name: "Unplaced / Not Eligible",
          type: "scatter",
          symbolSize: 6,
          itemStyle: { color: theme.chart.bad, opacity: 0.65 },
          data: scatterGroups.unplaced.map((s) => [s.att, s.cgpa, s.id, s.dept, s.ctc]),
        },
        {
          name: "Other / Junior",
          type: "scatter",
          symbolSize: 5,
          itemStyle: { color: theme.chart.warn, opacity: 0.55 },
          data: scatterGroups.other.map((s) => [s.att, s.cgpa, s.id, s.dept, s.ctc]),
        },
      ],
    };
  }, [scatterMode, scatterGroups, courseScatterPoints, theme]);

  // 4. DONUT / PIE CHART: Placement Status / Salary Package Tiers
  const donutStats = useMemo(() => buildDonutBreakdown(filteredStudents), [filteredStudents]);
  const donutOption = useMemo<echarts.EChartsOption>(() => {
    const items = donutMode === "status" ? donutStats.statusPie : donutStats.tierPie;
    const total = items.reduce((sum, x) => sum + x.value, 0);
    return {
      backgroundColor: "transparent",
      title: chartTitle(
        donutMode === "status"
          ? "Student Share by Placement Outcome"
          : "Placed Student Share by Salary Tier"
      ),
      tooltip: {
        trigger: "item",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: "{b}: <b>{c}</b> ({d}%)",
      },
      legend: {
        bottom: 0,
        textStyle: { color: theme.chart.textStrong, fontSize: 11 },
      },
      color: palette,
      series: [
        {
          name: donutMode === "status" ? "Placement Status" : "Salary Tier",
          type: "pie",
          radius: ["44%", "68%"],
          center: ["50%", "49%"],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: theme.isDark ? "#0f172a" : "#ffffff", borderWidth: 2 },
          label: {
            color: theme.chart.textStrong,
            fontSize: 11,
            formatter: "{d}%",
          },
          data: items,
        },
      ],
      graphic: [
        {
          type: "text",
          left: "center",
          top: "44%",
          style: {
            text: total.toLocaleString(),
            fill: theme.chart.textStrong,
            font: "800 20px 'JetBrains Mono', monospace",
            textAlign: "center",
          },
        },
        {
          type: "text",
          left: "center",
          top: "53%",
          style: {
            text: donutMode === "status" ? "Students" : "Placed",
            fill: theme.chart.text,
            font: "600 11px Inter, sans-serif",
            textAlign: "center",
          },
        },
      ],
    };
  }, [donutStats, donutMode, palette, theme]);

  // 5. HISTOGRAM: Distribution of CGPA or Salary (with Mean & Median Markers)
  const histStats = useMemo(() => {
    if (histMode === "cgpa") {
      return buildHistogram(
        filteredStudents.map((s) => s.cgpa),
        2.0,
        10.0,
        0.5,
        1
      );
    }
    const ctcs = filteredStudents.filter((s) => s.status === "PLACED").map((s) => s.ctc);
    return buildHistogram(ctcs, 0, 28, 2, 0);
  }, [filteredStudents, histMode]);

  const histOption = useMemo<echarts.EChartsOption>(() => {
    if (!histStats) return {};
    const [gStart, gEnd] =
      histMode === "cgpa" ? theme.chart.barGradients.avg_cgpa : theme.chart.barGradients.avg_accepted_ctc_lpa;
    return {
      backgroundColor: "transparent",
      title: chartTitle(
        histMode === "cgpa"
          ? "Student Count Across CGPA Ranges"
          : "Placed Student Count Across Salary Ranges (LPA)"
      ),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: (p: unknown) => {
          const first = (Array.isArray(p) ? p[0] : p) as { name?: string; value?: number };
          return `<div><b>Range: ${first.name}${histMode === "ctc" ? " LPA" : ""}</b></div><div>Students: <b>${first.value?.toLocaleString()}</b></div>`;
        },
      },
      grid: { left: 66, right: 22, top: 56, bottom: 74, containLabel: false },
      xAxis: {
        type: "category",
        name: histMode === "cgpa" ? "CGPA Range (out of 10)" : "Accepted Salary Range (LPA)",
        nameLocation: "middle",
        nameGap: 50,
        nameTextStyle: axisTitleStyle,
        data: histStats.labels,
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.text, fontSize: 10, rotate: 30 },
      },
      yAxis: {
        type: "value",
        name: "Number of Students",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 48,
        nameTextStyle: axisTitleStyle,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, fontSize: 11 },
      },
      series: [
        {
          name: "Count",
          type: "bar",
          barWidth: "86%",
          data: histStats.counts,
          itemStyle: {
            borderRadius: [4, 4, 0, 0],
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: gStart },
                { offset: 1, color: gEnd },
              ],
            },
          },
          markLine: {
            symbol: "none",
            data: [
              {
                xAxis: histStats.meanLabel,
                lineStyle: { color: theme.chart.warn, width: 2, type: "dashed" },
                label: {
                  color: theme.chart.warn,
                  fontWeight: 700,
                  fontSize: 10,
                  formatter: `Avg ${histStats.mean}`,
                },
              },
              {
                xAxis: histStats.medianLabel,
                lineStyle: { color: theme.chart.good, width: 2, type: "dotted" },
                label: {
                  color: theme.chart.good,
                  fontWeight: 700,
                  fontSize: 10,
                  position: "insideEndTop",
                  formatter: `Mid ${histStats.median}`,
                },
              },
            ],
          },
        },
      ],
    };
  }, [histStats, histMode, theme]);

  // 6. KDE / SMOOTH DENSITY PLOT: CGPA or CTC LPA across Schools or Placed vs Unplaced
  const kdeData = useMemo(() => {
    const isCgpa = kdeMetric === "cgpa";
    const pickVal = (s: (typeof filteredStudents)[number]) => (isCgpa ? s.cgpa : s.ctc);
    const base = isCgpa
      ? filteredStudents
      : filteredStudents.filter((s) => s.status === "PLACED");

    const groups =
      kdeGroup === "school"
        ? [
            {
              name: "Computing",
              values: base.filter((s) => s.school === "School of Computing").map(pickVal),
              color: palette[0],
            },
            {
              name: "Engineering",
              values: base.filter((s) => s.school === "School of Engineering").map(pickVal),
              color: palette[2],
            },
          ]
        : [
            {
              name: "Placed",
              values: base.filter((s) => s.status === "PLACED").map(pickVal),
              color: theme.chart.good,
            },
            {
              name: "Unplaced / Not Eligible",
              values: base
                .filter((s) => s.status === "UNPLACED" || s.status === "NOT_ELIGIBLE")
                .map(pickVal),
              color: theme.chart.bad,
            },
          ];

    return buildKdeCurves(groups, isCgpa ? 3.5 : 0.0, isCgpa ? 10.0 : 28.0, 68);
  }, [filteredStudents, kdeMetric, kdeGroup, palette, theme.chart.good, theme.chart.bad]);

  const kdeOption = useMemo<echarts.EChartsOption>(() => {
    return {
      backgroundColor: "transparent",
      title: chartTitle(
        `${kdeMetric === "cgpa" ? "CGPA" : "Salary (LPA)"} Density Curves by ${
          kdeGroup === "school" ? "School" : "Placement Status"
        }`
      ),
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
      },
      legend: { top: 24, textStyle: { color: theme.chart.textStrong, fontSize: 12 } },
      grid: { left: 68, right: 36, top: 68, bottom: 50, containLabel: false },
      xAxis: {
        type: "category",
        name: kdeMetric === "cgpa" ? "CGPA Value (out of 10)" : "Accepted Salary (LPA)",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: axisTitleStyle,
        boundaryGap: false,
        data: kdeData.xs.map((x) => `${x}${kdeMetric === "ctc" ? " LPA" : ""}`),
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.text, fontSize: 11, interval: 7 },
      },
      yAxis: {
        type: "value",
        name: "Probability Density",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 50,
        nameTextStyle: axisTitleStyle,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, fontSize: 10 },
      },
      series: kdeData.series.map((s) => ({
        name: `${s.name} (${s.sampleSize.toLocaleString()})`,
        type: "line",
        smooth: true,
        showSymbol: false,
        data: s.values,
        lineStyle: { width: 2.5, color: s.color },
        itemStyle: { color: s.color },
        areaStyle: { color: s.color, opacity: 0.16 },
      })),
    };
  }, [kdeData, kdeMetric, theme]);

  // 7. AREA PLOT: Batch Volume & Placement Progress across Graduation Years
  const areaSeries = useMemo(() => buildBatchAreaSeries(filteredStudents), [filteredStudents]);
  const areaOption = useMemo<echarts.EChartsOption>(() => {
    return {
      backgroundColor: "transparent",
      title: chartTitle("Graduating Class Volume & Cumulative Placements"),
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
      },
      legend: { top: 24, textStyle: { color: theme.chart.textStrong, fontSize: 11 } },
      grid: { left: 66, right: 48, top: 68, bottom: 50, containLabel: false },
      xAxis: {
        type: "category",
        name: "Graduating Class",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: axisTitleStyle,
        boundaryGap: false,
        data: areaSeries.map((r) => r.label),
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "Number of Students",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 48,
        nameTextStyle: axisTitleStyle,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, fontSize: 11 },
      },
      series: [
        {
          name: "Total Intake",
          type: "line",
          smooth: true,
          data: areaSeries.map((r) => r.total),
          lineStyle: { width: 2.5, color: palette[1] },
          itemStyle: { color: palette[1] },
          areaStyle: { color: palette[1], opacity: 0.18 },
        },
        {
          name: "Placed in Year",
          type: "line",
          smooth: true,
          data: areaSeries.map((r) => r.placed),
          lineStyle: { width: 2.5, color: theme.chart.good },
          itemStyle: { color: theme.chart.good },
          areaStyle: { color: theme.chart.good, opacity: 0.24 },
        },
        {
          name: "Cumulative Placed",
          type: "line",
          smooth: true,
          data: areaSeries.map((r) => r.cumulativePlaced),
          lineStyle: { width: 2, type: "dashed", color: theme.chart.warn },
          itemStyle: { color: theme.chart.warn },
        },
      ],
    };
  }, [areaSeries, palette, theme]);

  // 8. STACKED / GROUPED BAR CHART: Branch Support Status & Backlogs
  const branchBars = useMemo(() => buildBranchStackedBars(filteredStudents), [filteredStudents]);
  const stackedOption = useMemo<echarts.EChartsOption>(() => {
    const depts = branchBars.map((b) => b.dept);
    if (barMode === "backlogs") {
      return {
        backgroundColor: "transparent",
        title: chartTitle("Active vs. Cleared Backlogs by Branch"),
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: theme.chart.tooltipBg,
          borderColor: theme.chart.tooltipBorder,
          textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        },
        legend: { top: 24, textStyle: { color: theme.chart.textStrong, fontSize: 11 } },
        grid: { left: 66, right: 18, top: 68, bottom: 50, containLabel: false },
        xAxis: {
          type: "category",
          name: "University Branch",
          nameLocation: "middle",
          nameGap: 30,
          nameTextStyle: axisTitleStyle,
          data: depts,
          axisLine: { lineStyle: { color: theme.chart.axisLine } },
          axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 11 },
        },
        yAxis: {
          type: "value",
          name: "Backlog Events",
          nameLocation: "middle",
          nameRotate: 90,
          nameGap: 48,
          nameTextStyle: axisTitleStyle,
          splitLine: { lineStyle: { color: theme.chart.splitLine } },
          axisLabel: { color: theme.chart.text, fontSize: 11 },
        },
        series: [
          {
            name: "Active Backlogs",
            type: "bar",
            data: branchBars.map((b) => b.activeBacklogs),
            itemStyle: { color: theme.chart.bad, borderRadius: [4, 4, 0, 0] },
          },
          {
            name: "Cleared Backlogs",
            type: "bar",
            data: branchBars.map((b) => b.clearedBacklogs),
            itemStyle: { color: theme.chart.good, borderRadius: [4, 4, 0, 0] },
          },
        ],
      };
    }

    return {
      backgroundColor: "transparent",
      title: chartTitle("Student Support Tier Breakdown by Branch (%)"),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const items = (Array.isArray(params) ? params : [params]) as Array<{
            axisValue?: string;
            seriesName?: string;
            value?: number;
          }>;
          const head = `<div style="font-weight:700;color:${theme.chart.tooltipTitle}">${items[0]?.axisValue ?? ""}</div>`;
          const rows = items
            .map((it) => `<div>${it.seriesName}: <b>${Number(it.value ?? 0).toFixed(1)}%</b></div>`)
            .join("");
          return head + rows;
        },
      },
      legend: { top: 24, textStyle: { color: theme.chart.textStrong, fontSize: 11 } },
      grid: { left: 66, right: 18, top: 68, bottom: 50, containLabel: false },
      xAxis: {
        type: "category",
        name: "University Branch",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: axisTitleStyle,
        data: depts,
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        max: 100,
        name: "Share of Students (%)",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 48,
        nameTextStyle: axisTitleStyle,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, fontSize: 11, formatter: "{value}%" },
      },
      series: [
        {
          name: "On Track",
          type: "bar",
          stack: "risk",
          data: branchBars.map((b) => b.onTrackPct),
          itemStyle: { color: theme.chart.good },
        },
        {
          name: "Minor Watch",
          type: "bar",
          stack: "risk",
          data: branchBars.map((b) => b.lowRiskPct),
          itemStyle: { color: palette[1] },
        },
        {
          name: "Needs Attention",
          type: "bar",
          stack: "risk",
          data: branchBars.map((b) => b.mediumRiskPct),
          itemStyle: { color: theme.chart.warn },
        },
        {
          name: "Needs Urgent Help",
          type: "bar",
          stack: "risk",
          data: branchBars.map((b) => b.highRiskPct),
          itemStyle: { color: theme.chart.bad, borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [branchBars, barMode, palette, theme]);

  // Live cohort telemetry for Hero Snapshot Ribbon & card takeaway strips
  const liveSnapshot = useMemo(() => {
    const count = filteredStudents.length;
    const sharePct =
      bundle.visual_students.length > 0
        ? ((100 * count) / bundle.visual_students.length).toFixed(1)
        : "0.0";
    if (count === 0) {
      return {
        count: 0,
        sharePct: "0.0",
        avgCgpa: "—",
        avgAtt: "—",
        placementRate: "—",
        avgCtc: "—",
        placedCount: 0,
      };
    }
    let cgpaSum = 0;
    let attSum = 0;
    let cycleCnt = 0;
    let placedCnt = 0;
    let ctcSum = 0;
    for (const s of filteredStudents) {
      cgpaSum += s.cgpa;
      attSum += s.att;
      if (s.status !== "NOT_IN_PLACEMENT_CYCLE") cycleCnt++;
      if (s.status === "PLACED") {
        placedCnt++;
        ctcSum += s.ctc;
      }
    }
    return {
      count,
      sharePct,
      avgCgpa: (cgpaSum / count).toFixed(2),
      avgAtt: `${(attSum / count).toFixed(1)}%`,
      placementRate: cycleCnt > 0 ? `${((100 * placedCnt) / cycleCnt).toFixed(1)}%` : "N/A",
      avgCtc: placedCnt > 0 ? `${(ctcSum / placedCnt).toFixed(2)} LPA` : "N/A",
      placedCount: placedCnt,
    };
  }, [filteredStudents, bundle.visual_students.length]);

  const cardHeight = (cardId: VisualCardId, defaultFull = false): number => {
    if (layoutTemplate === "story") return 410;
    if (expandedCard === cardId) return 420;
    if (layoutTemplate === "deck") return 335;
    if (layoutTemplate === "chapters") return 375;
    return defaultFull ? 360 : 345;
  };

  const visibleCards = useMemo(() => {
    if (layoutTemplate !== "chapters") return null;
    return new Set(CHAPTER_TABS.find((c) => c.id === activeChapter)?.cards ?? []);
  }, [layoutTemplate, activeChapter]);

  const showCard = (id: VisualCardId) => !visibleCards || visibleCards.has(id);

  const jumpToCard = (id: VisualCardId) => {
    const needsChapterSwitch =
      layoutTemplate === "chapters" && visibleCards && !visibleCards.has(id);
    if (needsChapterSwitch) {
      const owner = CHAPTER_TABS.find((c) => c.id !== "all" && c.cards.includes(id));
      if (owner) setActiveChapter(owner.id);
    }
    window.setTimeout(
      () => {
        const el = cardRefs.current[id];
        el?.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "center",
        });
        if (spotTimerRef.current !== null) window.clearTimeout(spotTimerRef.current);
        setHighlightedCard(id);
        spotTimerRef.current = window.setTimeout(() => {
          setHighlightedCard(null);
        }, 1700);
      },
      needsChapterSwitch ? 60 : 0
    );
  };

  const toggleExpand = (id: VisualCardId) =>
    setExpandedCard((prev) => (prev === id ? null : id));

  // Concise live takeaways displayed in card footers
  const heatmapTakeaway = useMemo(() => {
    const cleanBest = heatmapStats.cells.find((c) => c.x === 0 && c.y === 3);
    const lowStruggle = heatmapStats.cells.find((c) => c.x === 2 && c.y === 0);
    if (cleanBest && cleanBest.count > 0) {
      return `85%+ attendance & 0 backlogs: ${cleanBest.avgCgpa ?? "—"} avg CGPA${
        cleanBest.placementRate !== null ? `, ${cleanBest.placementRate}% placed` : ""
      }${
        lowStruggle && lowStruggle.count > 0
          ? ` vs ${lowStruggle.avgCgpa ?? "—"} CGPA at <65% attendance & 2+ backlogs`
          : ""
      }.`;
    }
    return `Cross-tabulating ${filteredStudents.length.toLocaleString()} matching student records across 16 cells.`;
  }, [heatmapStats.cells, filteredStudents.length]);

  const lineTakeaway =
    semesterSeries.length > 0
      ? `Sem ${semesterSeries[0].semester} (${semesterSeries[0].avgCgpa} CGPA, ${semesterSeries[0].avgAtt}% att) to Sem ${
          semesterSeries[semesterSeries.length - 1].semester
        } (${semesterSeries[semesterSeries.length - 1].avgCgpa} CGPA, ${
          semesterSeries[semesterSeries.length - 1].avgAtt
        }% att).`
      : undefined;

  const donutTakeaway = useMemo(() => {
    const items = donutMode === "status" ? donutStats.statusPie : donutStats.tierPie;
    if (items.length === 0) return undefined;
    const top = [...items].sort((a, b) => b.value - a.value)[0];
    const sum = items.reduce((s, i) => s + i.value, 0);
    return `Largest slice: ${top.name} with ${top.value.toLocaleString()} students (${
      sum > 0 ? ((100 * top.value) / sum).toFixed(1) : "0"
    }%).`;
  }, [donutMode, donutStats]);

  const areaTakeaway =
    areaSeries.length > 0
      ? `${areaSeries.length} graduating classes tracked · Cumulative placements reach ${areaSeries[
          areaSeries.length - 1
        ].cumulativePlaced.toLocaleString()} offers.`
      : undefined;

  const barTakeaway = useMemo(() => {
    if (branchBars.length === 0) return undefined;
    if (barMode === "backlogs") {
      const topBl = [...branchBars].sort((a, b) => b.activeBacklogs - a.activeBacklogs)[0];
      return `Highest active backlogs in selection: ${topBl.dept} (${topBl.activeBacklogs.toLocaleString()} active vs ${topBl.clearedBacklogs.toLocaleString()} cleared).`;
    }
    const safest = [...branchBars].sort((a, b) => b.onTrackPct - a.onTrackPct)[0];
    return `Highest On-Track share: ${safest.dept} (${safest.onTrackPct.toFixed(1)}% of students on track).`;
  }, [branchBars, barMode]);

  const presetMatches = (preset: VisualLensFilters) =>
    preset.cgpaBand === filters.cgpaBand &&
    preset.attBand === filters.attBand &&
    preset.school === filters.school &&
    preset.program === filters.program &&
    preset.gradYear === filters.gradYear;

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Studio Hero Banner with Live Filtered Telemetry + Template Selector */}
      <section className={`relative overflow-hidden rounded-3xl border p-6 sm:p-7 ${theme.surfaceCard}`}>
        <div className={`pointer-events-none absolute inset-0 opacity-65 ${theme.coverOverlay}`} />
        <div className={`pointer-events-none absolute inset-0 opacity-30 ${theme.gridClass}`} />

        <div className="relative space-y-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${theme.pillBadge}`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Visual Summary Studio</span>
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${theme.neutralPill}`}
                >
                  Theme: {theme.label}
                </span>
              </div>

              <h1 className={`text-2xl font-extrabold tracking-tight sm:text-3xl ${theme.textPrimary}`}>
                Summarize by Visuals:{" "}
                <span className={theme.heroAccentSpan}>8 Interactive Views</span>
              </h1>
              <p className={`max-w-2xl text-sm leading-relaxed ${theme.textSecondary}`}>
                Switch presentation templates below or slice{" "}
                <strong className={theme.textPrimary}>
                  {bundle.visual_students.length.toLocaleString()}
                </strong>{" "}
                B.Tech &amp; M.Tech records live across heatmaps, trends, scatter clouds, histograms, and
                smooth density curves.
              </p>
            </div>

            {/* Presentation Layout Template Switcher */}
            <div className={`w-full rounded-2xl p-3 lg:w-auto lg:min-w-[360px] ${theme.subCard}`}>
              <div className={`mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span className="flex items-center gap-1.5">
                  <Compass className={`h-3.5 w-3.5 ${theme.accentText}`} />
                  Layout Template
                </span>
                <span className={theme.accentText}>
                  {TEMPLATE_OPTIONS.find((t) => t.id === layoutTemplate)?.caption}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2">
                {TEMPLATE_OPTIONS.map((tpl) => {
                  const Icon = tpl.icon;
                  const active = layoutTemplate === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setLayoutTemplate(tpl.id);
                        setExpandedCard(null);
                      }}
                      className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-left text-xs font-bold transition ${
                        active ? theme.tabActive : theme.tabInactive
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{tpl.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4 Live Cohort Telemetry Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className={`border-t-[3px] p-3.5 ${theme.kpiTopBorders[0]} ${theme.subCard}`}>
              <div className={`flex items-center justify-between text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span>Matching Cohort</span>
                <Users className={`h-3.5 w-3.5 ${theme.accentText}`} />
              </div>
              <div className={`mt-1.5 font-mono text-xl font-extrabold tabular-nums ${theme.textPrimary}`}>
                {liveSnapshot.count.toLocaleString()}
              </div>
              <div className={`mt-0.5 text-[11px] ${theme.textMuted}`}>
                {liveSnapshot.sharePct}% of campus students
              </div>
            </div>

            <div className={`border-t-[3px] p-3.5 ${theme.kpiTopBorders[1]} ${theme.subCard}`}>
              <div className={`flex items-center justify-between text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span>Average CGPA</span>
                <GraduationCap className={`h-3.5 w-3.5 ${theme.accentText}`} />
              </div>
              <div className={`mt-1.5 font-mono text-xl font-extrabold tabular-nums ${theme.textPrimary}`}>
                {liveSnapshot.avgCgpa}
              </div>
              <div className={`mt-0.5 text-[11px] ${theme.textMuted}`}>Out of 10.0 grade scale</div>
            </div>

            <div className={`border-t-[3px] p-3.5 ${theme.kpiTopBorders[2]} ${theme.subCard}`}>
              <div className={`flex items-center justify-between text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span>Avg Attendance</span>
                <Activity className={`h-3.5 w-3.5 ${theme.accentText}`} />
              </div>
              <div className={`mt-1.5 font-mono text-xl font-extrabold tabular-nums ${theme.textPrimary}`}>
                {liveSnapshot.avgAtt}
              </div>
              <div className={`mt-0.5 text-[11px] ${theme.textMuted}`}>75% minimum threshold</div>
            </div>

            <div className={`border-t-[3px] p-3.5 ${theme.kpiTopBorders[3]} ${theme.subCard}`}>
              <div className={`flex items-center justify-between text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span>Placement &amp; Pay</span>
                <Award className={`h-3.5 w-3.5 ${theme.accentText}`} />
              </div>
              <div className={`mt-1.5 font-mono text-xl font-extrabold tabular-nums ${theme.textPrimary}`}>
                {liveSnapshot.placementRate}
              </div>
              <div className={`mt-0.5 text-[11px] ${theme.textMuted}`}>
                Avg Salary: <strong className={theme.textPrimary}>{liveSnapshot.avgCtc}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Story Presets + 4 Interactive Summary Lenses */}
      <section className={`space-y-4 p-5 ${theme.surfaceCard}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Filter className={`h-4 w-4 ${theme.accentText}`} />
            <span className={`text-sm font-bold ${theme.textPrimary}`}>Interactive Summary Lenses</span>
            <span className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${theme.infoPill}`}>
              {filteredStudents.length.toLocaleString()} / {bundle.visual_students.length.toLocaleString()} students
            </span>
          </div>

          {filtersActive && (
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_VISUAL_FILTERS)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${theme.warningPill}`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset All Filters</span>
            </button>
          )}
        </div>

        {/* One-Click Quick Story Presets */}
        <div className={`flex flex-wrap items-center gap-1.5 rounded-xl p-2.5 ${theme.subCard}`}>
          <span className={`mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
            <Zap className={`h-3.5 w-3.5 ${theme.accentText}`} />
            Quick Story Presets:
          </span>
          {COHORT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setFilters(preset.filters)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                presetMatches(preset.filters) ? theme.tabActive : theme.tabInactive
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {/* By CGPA Bracket */}
          <div className={`p-3 ${theme.subCard}`}>
            <div className={`mb-2 text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
              By CGPA Bracket
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CGPA_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, cgpaBand: btn.id }))}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    filters.cgpaBand === btn.id ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* By Attendance */}
          <div className={`p-3 ${theme.subCard}`}>
            <div className={`mb-2 text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
              By Attendance
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ATT_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, attBand: btn.id }))}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    filters.attBand === btn.id ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* By Branch / School */}
          <div className={`p-3 ${theme.subCard}`}>
            <div className={`mb-2 text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
              By Branch / School
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SCHOOL_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, school: btn.id }))}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    filters.school === btn.id ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* By Program & Batch */}
          <div className={`p-3 ${theme.subCard}`}>
            <div className={`mb-2 text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
              By Program &amp; Graduation Year
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PROGRAM_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, program: btn.id }))}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    filters.program === btn.id ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              <span className={`mx-1 text-xs ${theme.textMuted}`}>·</span>
              {GRAD_YEARS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, gradYear: yr }))}
                  className={`rounded-lg px-2 py-1 font-mono text-xs font-semibold transition ${
                    filters.gradYear === yr ? theme.chipActive : theme.chipInactive
                  }`}
                >
                  {yr === "ALL" ? "All Years" : yr}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Chapter Selector (when in Chapter Studio) + Quick Jump Visual Strip */}
      <section className={`flex flex-col gap-3 rounded-2xl p-3.5 ${theme.surfaceCard}`}>
        {layoutTemplate === "chapters" && (
          <div
            className={`flex flex-wrap items-center gap-1.5 border-b pb-3 ${
              theme.isDark ? "border-slate-800/80" : "border-black/10"
            }`}
          >
            <span className={`mr-1 text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
              Chapters:
            </span>
            {CHAPTER_TABS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setActiveChapter(ch.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  activeChapter === ch.id ? theme.tabActive : theme.tabInactive
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`text-[11px] font-bold uppercase tracking-wider ${theme.textMuted}`}>
            Jump &amp; Spotlight Any Visual:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_JUMP_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpToCard(item.id)}
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                  highlightedCard === item.id ? theme.tabActive : theme.chipInactive
                }`}
              >
                {item.short}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Dynamic Template Grid (ALL 8 Graphs Preserved Exact) */}
      <section
        className={`grid gap-6 pb-8 ${
          layoutTemplate === "story" ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"
        }`}
      >
        {/* 1. Heatmap */}
        {showCard("heatmap") && (
          <VisualCardShell
            id="heatmap"
            slideNo="01"
            theme={theme}
            template={layoutTemplate}
            fullWidth
            badge="1 · Heatmap"
            icon={<Flame className="h-4 w-4" />}
            accentTopBorder={theme.kpiTopBorders[0]}
            isExpanded={expandedCard === "heatmap"}
            onToggleExpand={() => toggleExpand("heatmap")}
            isHighlighted={highlightedCard === "heatmap"}
            cardRef={(el) => {
              cardRefs.current.heatmap = el;
            }}
            title="How Attendance & Backlogs Shape Grades and Placements"
            subtitle="Students with 85%+ attendance and 0 backlogs hold much stronger grades and higher placement rates."
            footerInsight={heatmapTakeaway}
            isEmpty={filteredStudents.length === 0}
            controls={
              <>
                <button
                  type="button"
                  onClick={() => setHeatmapMetric("placementRate")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    heatmapMetric === "placementRate" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Placement Rate (%)
                </button>
                <button
                  type="button"
                  onClick={() => setHeatmapMetric("avgCgpa")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    heatmapMetric === "avgCgpa" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Average CGPA
                </button>
              </>
            }
          >
            <EChartCard key={`hm-${theme.id}`} option={heatmapOption} height={cardHeight("heatmap", true)} />
          </VisualCardShell>
        )}

        {/* 2. Line Chart */}
        {showCard("line") && (
          <VisualCardShell
            id="line"
            slideNo="02"
            theme={theme}
            template={layoutTemplate}
            badge="2 · Line Chart"
            icon={<TrendingUp className="h-4 w-4" />}
            accentTopBorder={theme.kpiTopBorders[1]}
            isExpanded={expandedCard === "line"}
            onToggleExpand={() => toggleExpand("line")}
            isHighlighted={highlightedCard === "line"}
            cardRef={(el) => {
              cardRefs.current.line = el;
            }}
            title="Semester-by-Semester Grade & Attendance Progress"
            subtitle="Tracks average CGPA and attendance percentage cleanly from Semester 1 to Semester 8."
            footerInsight={lineTakeaway}
            isEmpty={semesterSeries.length === 0}
          >
            <EChartCard key={`ln-${theme.id}`} option={lineOption} height={cardHeight("line")} />
          </VisualCardShell>
        )}

        {/* 3. Scatter Plot */}
        {showCard("scatter") && (
          <VisualCardShell
            id="scatter"
            slideNo="03"
            theme={theme}
            template={layoutTemplate}
            badge="3 · Scatter Plot"
            icon={<Sparkles className="h-4 w-4" />}
            accentTopBorder={theme.kpiTopBorders[2]}
            isExpanded={expandedCard === "scatter"}
            onToggleExpand={() => toggleExpand("scatter")}
            isHighlighted={highlightedCard === "scatter"}
            cardRef={(el) => {
              cardRefs.current.scatter = el;
            }}
            title={
              scatterMode === "students"
                ? "Attendance vs. CGPA Across Individual Students"
                : "Course Difficulty: Internal vs. External Marks"
            }
            subtitle={
              scatterMode === "students"
                ? "Shows how regular attendance clusters toward placed job offers across selected students."
                : "Larger bubbles highlight courses with higher backlog rates across schools."
            }
            footerInsight={
              scatterMode === "students"
                ? `Showing ${scatterGroups.placed.length} placed, ${scatterGroups.unplaced.length} unplaced/ineligible, and ${scatterGroups.other.length} other sampled students.`
                : `Plotting ${courseScatterPoints.length} courses sized dynamically by backlog rate percentage.`
            }
            isEmpty={scatterMode === "students" ? filteredStudents.length === 0 : courseScatterPoints.length === 0}
            controls={
              <>
                <button
                  type="button"
                  onClick={() => setScatterMode("students")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    scatterMode === "students" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Students (Att vs CGPA)
                </button>
                <button
                  type="button"
                  onClick={() => setScatterMode("courses")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    scatterMode === "courses" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Courses (Marks)
                </button>
              </>
            }
          >
            <EChartCard key={`sc-${theme.id}`} option={scatterOption} height={cardHeight("scatter")} />
          </VisualCardShell>
        )}

        {/* 4. Pie / Donut Chart */}
        {showCard("donut") && (
          <VisualCardShell
            id="donut"
            slideNo="04"
            theme={theme}
            template={layoutTemplate}
            badge="4 · Donut Chart"
            icon={<PieChart className="h-4 w-4" />}
            accentTopBorder={theme.kpiTopBorders[3]}
            isExpanded={expandedCard === "donut"}
            onToggleExpand={() => toggleExpand("donut")}
            isHighlighted={highlightedCard === "donut"}
            cardRef={(el) => {
              cardRefs.current.donut = el;
            }}
            title={donutMode === "status" ? "Placement Status Share" : "Salary Package Tier Breakdown"}
            subtitle="Shows what share of matching students are placed, still looking, or studying further."
            footerInsight={donutTakeaway}
            isEmpty={(donutMode === "status" ? donutStats.statusPie : donutStats.tierPie).length === 0}
            controls={
              <>
                <button
                  type="button"
                  onClick={() => setDonutMode("status")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    donutMode === "status" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Placement Status
                </button>
                <button
                  type="button"
                  onClick={() => setDonutMode("tier")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    donutMode === "tier" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Salary Tiers
                </button>
              </>
            }
          >
            <EChartCard key={`dn-${theme.id}`} option={donutOption} height={cardHeight("donut")} />
          </VisualCardShell>
        )}

        {/* 5. Histogram */}
        {showCard("histogram") && (
          <VisualCardShell
            id="histogram"
            slideNo="05"
            theme={theme}
            template={layoutTemplate}
            badge="5 · Histogram"
            icon={<BarChart2 className="h-4 w-4" />}
            accentTopBorder={theme.kpiTopBorders[0]}
            isExpanded={expandedCard === "histogram"}
            onToggleExpand={() => toggleExpand("histogram")}
            isHighlighted={highlightedCard === "histogram"}
            cardRef={(el) => {
              cardRefs.current.histogram = el;
            }}
            title={histMode === "cgpa" ? "CGPA Spread Across Students" : "Accepted Salary (LPA) Spread"}
            subtitle={
              histStats
                ? `Exact binned counts with vertical markers at Average (${histStats.mean}) and Middle value (${histStats.median}).`
                : "No matching records to bin."
            }
            footerInsight={
              histStats
                ? `Mean ${histStats.mean}${histMode === "ctc" ? " LPA" : ""} vs Median ${histStats.median}${
                    histMode === "ctc" ? " LPA" : ""
                  } across ${histStats.counts.reduce((a, b) => a + b, 0).toLocaleString()} records.`
                : undefined
            }
            isEmpty={!histStats}
            controls={
              <>
                <button
                  type="button"
                  onClick={() => setHistMode("cgpa")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    histMode === "cgpa" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  CGPA
                </button>
                <button
                  type="button"
                  onClick={() => setHistMode("ctc")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    histMode === "ctc" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Salary (LPA)
                </button>
              </>
            }
          >
            <EChartCard key={`hg-${theme.id}`} option={histOption} height={cardHeight("histogram")} />
          </VisualCardShell>
        )}

        {/* 6. KDE Smooth Density Plot */}
        {showCard("kde") && (
          <VisualCardShell
            id="kde"
            slideNo="06"
            theme={theme}
            template={layoutTemplate}
            fullWidth
            badge="6 · Smooth Density (KDE)"
            icon={<Activity className="h-4 w-4" />}
            accentTopBorder={theme.kpiTopBorders[1]}
            isExpanded={expandedCard === "kde"}
            onToggleExpand={() => toggleExpand("kde")}
            isHighlighted={highlightedCard === "kde"}
            cardRef={(el) => {
              cardRefs.current.kde = el;
            }}
            title={`Where Most ${kdeMetric === "cgpa" ? "CGPA" : "Salary (LPA)"} Values Cluster`}
            subtitle="Smooth probability curves reveal distribution peaks clearly across schools or between placed vs. unplaced cohorts."
            footerInsight={`Comparing ${kdeData.series
              .map((s) => `${s.name} (n=${s.sampleSize.toLocaleString()})`)
              .join(" vs ")} along smooth Gaussian KDE curves.`}
            isEmpty={kdeData.series.length === 0}
            controls={
              <>
                <button
                  type="button"
                  onClick={() => setKdeMetric("cgpa")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    kdeMetric === "cgpa" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  CGPA Curve
                </button>
                <button
                  type="button"
                  onClick={() => setKdeMetric("ctc")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    kdeMetric === "ctc" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Salary Curve
                </button>
                <button
                  type="button"
                  onClick={() => setKdeGroup(kdeGroup === "school" ? "outcome" : "school")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${theme.chipActive}`}
                >
                  {kdeGroup === "school" ? "Comparing: Schools" : "Comparing: Placed vs Unplaced"}
                </button>
              </>
            }
          >
            <EChartCard key={`kde-${theme.id}`} option={kdeOption} height={cardHeight("kde", true)} />
          </VisualCardShell>
        )}

        {/* 7. Area Plot */}
        {showCard("area") && (
          <VisualCardShell
            id="area"
            slideNo="07"
            theme={theme}
            template={layoutTemplate}
            badge="7 · Area Plot"
            icon={<Layers className="h-4 w-4" />}
            accentTopBorder={theme.kpiTopBorders[2]}
            isExpanded={expandedCard === "area"}
            onToggleExpand={() => toggleExpand("area")}
            isHighlighted={highlightedCard === "area"}
            cardRef={(el) => {
              cardRefs.current.area = el;
            }}
            title="Student Volume & Cumulative Placements by Class"
            subtitle="Compares cohort size against yearly and cumulative job placements from Class of 2025 to 2029."
            footerInsight={areaTakeaway}
            isEmpty={areaSeries.length === 0}
          >
            <EChartCard key={`ar-${theme.id}`} option={areaOption} height={cardHeight("area")} />
          </VisualCardShell>
        )}

        {/* 8. Grouped / Stacked Bar Chart */}
        {showCard("bars") && (
          <VisualCardShell
            id="bars"
            slideNo="08"
            theme={theme}
            template={layoutTemplate}
            badge={barMode === "risk" ? "8 · Stacked Bar" : "8 · Grouped Bar"}
            icon={<BarChart3 className="h-4 w-4" />}
            accentTopBorder={theme.kpiTopBorders[3]}
            isExpanded={expandedCard === "bars"}
            onToggleExpand={() => toggleExpand("bars")}
            isHighlighted={highlightedCard === "bars"}
            cardRef={(el) => {
              cardRefs.current.bars = el;
            }}
            title={
              barMode === "risk"
                ? "Student Support Status Share by Branch"
                : "Active vs. Cleared Backlogs by Branch"
            }
            subtitle={
              barMode === "risk"
                ? "Compares how many students in each branch are On Track versus needing extra support."
                : "Side-by-side count of pending backlogs against backlogs students have already cleared."
            }
            footerInsight={barTakeaway}
            isEmpty={branchBars.length === 0}
            controls={
              <>
                <button
                  type="button"
                  onClick={() => setBarMode("risk")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    barMode === "risk" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Support Tiers (%)
                </button>
                <button
                  type="button"
                  onClick={() => setBarMode("backlogs")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    barMode === "backlogs" ? theme.tabActive : theme.tabInactive
                  }`}
                >
                  Backlogs (Active vs Cleared)
                </button>
              </>
            }
          >
            <EChartCard key={`sb-${theme.id}`} option={stackedOption} height={cardHeight("bars")} />
          </VisualCardShell>
        )}
      </section>
    </main>
  );
}
