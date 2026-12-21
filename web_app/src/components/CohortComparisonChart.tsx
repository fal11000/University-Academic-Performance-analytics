import { useMemo, useState } from "react";
import type * as echarts from "echarts";
import type { CohortMetricRow } from "../types";
import type { AppTheme } from "../utils/themes";
import { EChartCard } from "./EChartCard";

export type CohortMetricKey =
  | "avg_cgpa"
  | "placement_rate_pct"
  | "avg_accepted_ctc_lpa"
  | "active_backlog_pct";

const METRIC_META: Record<
  CohortMetricKey,
  { label: string; shortLabel: string; chartTag: string; unit: string; min?: number; max?: number }
> = {
  avg_cgpa: {
    label: "Average CGPA (out of 10)",
    shortLabel: "Average CGPA",
    chartTag: "Horizontal Bar Chart",
    unit: "",
    min: 6.0,
    max: 8.6,
  },
  placement_rate_pct: {
    label: "Students Placed (%)",
    shortLabel: "Placement Rate (%)",
    chartTag: "Area Line Chart",
    unit: "%",
    min: 0,
    max: 100,
  },
  avg_accepted_ctc_lpa: {
    label: "Average Salary (LPA)",
    shortLabel: "Average Salary (LPA)",
    chartTag: "Column Chart",
    unit: " LPA",
    min: 0,
  },
  active_backlog_pct: {
    label: "Students with Active Backlogs (%)",
    shortLabel: "Backlog Share (%)",
    chartTag: "Pie Chart",
    unit: "%",
    min: 0,
  },
};

interface CohortComparisonChartProps {
  theme: AppTheme;
  cohorts: CohortMetricRow[];
  metric: CohortMetricKey;
  onMetricChange: (metric: CohortMetricKey) => void;
  univAvgCgpa: number;
  univPlacementRate: number;
  univAvgCtc: number;
}

export function CohortComparisonChart({
  theme,
  cohorts,
  metric,
  onMetricChange,
  univAvgCgpa,
  univPlacementRate,
  univAvgCtc,
}: CohortComparisonChartProps) {
  const [schoolFilter, setSchoolFilter] = useState<string>("ALL");
  const [showPeakOffers, setShowPeakOffers] = useState<boolean>(true);

  const schools = useMemo(() => {
    const uniq = Array.from(new Set(cohorts.map((c) => c.school_name))).sort();
    return ["ALL", ...uniq];
  }, [cohorts]);

  const filtered = useMemo(() => {
    const base =
      schoolFilter === "ALL" ? cohorts : cohorts.filter((c) => c.school_name === schoolFilter);
    const active =
      metric === "placement_rate_pct" || metric === "avg_accepted_ctc_lpa"
        ? base.filter((c) => c.placement_cycle_students > 0)
        : base;
    return [...active].sort((a, b) => a[metric] - b[metric]);
  }, [cohorts, schoolFilter, metric]);

  const meta = METRIC_META[metric];
  const [gradStart, gradEnd] = theme.chart.barGradients[metric];

  const option = useMemo<echarts.EChartsOption>(() => {
    const axisNameStyle = { color: theme.chart.textStrong, fontWeight: 700, fontSize: 11 };
    const titleObj = (text: string) => ({
      text,
      left: "center" as const,
      top: 2,
      textStyle: {
        color: theme.chart.textStrong,
        fontSize: 13,
        fontWeight: 700,
        fontFamily: "Inter, sans-serif",
      },
    });

    const tooltipHeader = (row: CohortMetricRow) => `
      <div style="font-weight:700;margin-bottom:4px;color:${theme.chart.tooltipTitle}">${row.department_name} (${row.program_code})</div>
      <div>Students: <b>${row.total_students.toLocaleString()}</b> (${row.outlier_students} standout or at-risk)</div>
      <div>Avg CGPA: <b>${row.avg_cgpa.toFixed(2)}</b> · Avg Attendance: <b>${row.avg_attendance_pct.toFixed(1)}%</b></div>
      <div>Backlog Share: <b>${row.active_backlog_pct.toFixed(1)}%</b></div>
      ${
        row.placement_cycle_students > 0
          ? `<div>Placement Rate: <b>${row.placement_rate_pct.toFixed(1)}%</b> (${row.placed_students}/${row.placement_cycle_students})</div>
             <div>Avg Salary: <b>${row.avg_accepted_ctc_lpa.toFixed(2)} LPA</b> (Max ${row.max_ctc_lpa.toFixed(2)} LPA)</div>`
          : ""
      }
    `;

    // 1. Average CGPA -> Horizontal Gradient Bar Chart
    if (metric === "avg_cgpa") {
      const labels = filtered.map((c) => c.cohort_id);
      const values = filtered.map((c) => c.avg_cgpa);
      return {
        backgroundColor: "transparent",
        title: titleObj("Average CGPA (out of 10) by Branch & Degree"),
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: theme.chart.tooltipBg,
          borderColor: theme.chart.tooltipBorder,
          textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
          formatter: (params: unknown) => {
            const arr = Array.isArray(params) ? params : [params];
            const first = arr[0] as { dataIndex?: number } | undefined;
            const row = first?.dataIndex !== undefined ? filtered[first.dataIndex] : undefined;
            return row ? tooltipHeader(row) : "";
          },
        },
        grid: { left: 132, right: 64, top: 54, bottom: 54, containLabel: false },
        xAxis: {
          type: "value",
          name: meta.label,
          nameLocation: "middle",
          nameGap: 32,
          nameTextStyle: axisNameStyle,
          min: meta.min,
          max: meta.max,
          splitLine: { lineStyle: { color: theme.chart.splitLine } },
          axisLabel: { color: theme.chart.text },
        },
        yAxis: {
          type: "category",
          name: "Branch & Degree",
          nameLocation: "middle",
          nameRotate: 90,
          nameGap: 108,
          nameTextStyle: axisNameStyle,
          data: labels,
          axisLine: { lineStyle: { color: theme.chart.axisLine } },
          axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 11, margin: 10 },
        },
        series: [
          {
            name: meta.label,
            type: "bar",
            barMaxWidth: 20,
            showBackground: true,
            backgroundStyle: {
              color: theme.isDark ? "rgba(148,163,184,0.08)" : "rgba(120,113,108,0.07)",
              borderRadius: [0, 8, 8, 0],
            },
            data: values,
            itemStyle: {
              borderRadius: [0, 8, 8, 0],
              color: {
                type: "linear",
                x: 0,
                y: 0,
                x2: 1,
                y2: 0,
                colorStops: [
                  { offset: 0, color: gradEnd },
                  { offset: 1, color: gradStart },
                ],
              },
            },
            label: {
              show: true,
              position: "right",
              distance: 8,
              color: theme.chart.textStrong,
              fontWeight: 700,
              fontSize: 11,
              fontFamily: "JetBrains Mono, monospace",
              formatter: (p: { value: unknown }) => `${Number(p.value).toFixed(2)}`,
            },
            markLine: {
              symbol: "none",
              lineStyle: { type: "dashed", color: theme.chart.markLine, width: 1.5 },
              label: {
                color: theme.chart.markLine,
                fontSize: 11,
                fontWeight: 700,
                formatter: `Campus Avg: ${univAvgCgpa.toFixed(2)}`,
              },
              data: [{ xAxis: univAvgCgpa }],
            },
          },
        ],
      };
    }

    // 2. Placement Rate (%) -> Smooth Area Line Chart
    if (metric === "placement_rate_pct") {
      const desc = [...filtered].reverse();
      return {
        backgroundColor: "transparent",
        title: titleObj("Placement Rate (%) Across Branches & Degrees"),
        tooltip: {
          trigger: "axis",
          backgroundColor: theme.chart.tooltipBg,
          borderColor: theme.chart.tooltipBorder,
          textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
          formatter: (params: unknown) => {
            const arr = Array.isArray(params) ? params : [params];
            const first = arr[0] as { dataIndex?: number } | undefined;
            const row = first?.dataIndex !== undefined ? desc[first.dataIndex] : undefined;
            return row ? tooltipHeader(row) : "";
          },
        },
        grid: { left: 72, right: 36, top: 56, bottom: 92, containLabel: false },
        xAxis: {
          type: "category",
          name: "Branch & Degree",
          nameLocation: "middle",
          nameGap: 68,
          nameTextStyle: axisNameStyle,
          boundaryGap: desc.length === 1,
          data: desc.map((c) => c.cohort_id),
          axisLine: { lineStyle: { color: theme.chart.axisLine } },
          axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 10, rotate: 32 },
        },
        yAxis: {
          type: "value",
          name: "Students Placed (%)",
          nameLocation: "middle",
          nameRotate: 90,
          nameGap: 50,
          nameTextStyle: axisNameStyle,
          min: 0,
          max: 100,
          splitLine: { lineStyle: { color: theme.chart.splitLine } },
          axisLabel: { color: theme.chart.text, formatter: "{value}%" },
        },
        series: [
          {
            name: "Placement Rate (%)",
            type: "line",
            smooth: true,
            symbolSize: 10,
            data: desc.map((c) => c.placement_rate_pct),
            lineStyle: { width: 3, color: theme.chart.good },
            itemStyle: { color: theme.chart.good },
            areaStyle: { color: theme.chart.good, opacity: 0.22 },
            label: {
              show: true,
              position: "top",
              color: theme.chart.textStrong,
              fontWeight: 700,
              fontSize: 10,
              fontFamily: "JetBrains Mono, monospace",
              formatter: (p: { value: unknown }) => `${Number(p.value).toFixed(1)}%`,
            },
            markLine: {
              symbol: "none",
              lineStyle: { type: "dashed", color: theme.chart.markLine, width: 1.5 },
              label: {
                color: theme.chart.markLine,
                fontSize: 11,
                position: "insideEndTop",
                formatter: `Campus Avg: ${univPlacementRate.toFixed(2)}%`,
              },
              data: [{ yAxis: univPlacementRate }],
            },
          },
        ],
      };
    }

    // 3. Average Salary (LPA) -> Vertical Gradient Column Chart (+ Optional Peak Offer Diamonds)
    if (metric === "avg_accepted_ctc_lpa") {
      const desc = [...filtered].reverse();
      const maxCohortPeak = Math.max(...desc.map((c) => c.max_ctc_lpa), 0);
      const stemColor = theme.isDark ? "rgba(251,191,36,0.38)" : "rgba(180,83,9,0.28)";
      const peakStems: Array<
        [
          {
            coord: [string, number];
            lineStyle: { width: number; type: "dashed"; color: string };
            label: { show: boolean };
          },
          { coord: [string, number]; label: { show: boolean } },
        ]
      > = desc.map((c) => [
        {
          coord: [c.cohort_id, c.avg_accepted_ctc_lpa],
          lineStyle: { width: 1.4, type: "dashed", color: stemColor },
          label: { show: false },
        },
        {
          coord: [c.cohort_id, c.max_ctc_lpa],
          label: { show: false },
        },
      ]);

      return {
        backgroundColor: "transparent",
        title: titleObj(
          showPeakOffers
            ? "Average & Top Salary (LPA) by Branch & Degree"
            : "Average Salary (LPA) by Branch & Degree"
        ),
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: theme.chart.tooltipBg,
          borderColor: theme.chart.tooltipBorder,
          textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
          formatter: (params: unknown) => {
            const arr = Array.isArray(params) ? params : [params];
            const first = arr[0] as { dataIndex?: number } | undefined;
            const row = first?.dataIndex !== undefined ? desc[first.dataIndex] : undefined;
            return row ? tooltipHeader(row) : "";
          },
        },
        legend: showPeakOffers
          ? { top: 26, textStyle: { color: theme.chart.textStrong, fontSize: 11 } }
          : undefined,
        grid: {
          left: 72,
          right: 26,
          top: showPeakOffers ? 68 : 56,
          bottom: 92,
          containLabel: false,
        },
        xAxis: {
          type: "category",
          name: "Branch & Degree",
          nameLocation: "middle",
          nameGap: 68,
          nameTextStyle: axisNameStyle,
          data: desc.map((c) => c.cohort_id),
          axisLine: { lineStyle: { color: theme.chart.axisLine } },
          axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 10, rotate: 32 },
        },
        yAxis: {
          type: "value",
          name: showPeakOffers ? "Salary Package (LPA)" : "Average Salary (LPA)",
          nameLocation: "middle",
          nameRotate: 90,
          nameGap: 50,
          nameTextStyle: axisNameStyle,
          min: 0,
          max: showPeakOffers ? 30 : undefined,
          splitLine: { lineStyle: { color: theme.chart.splitLine } },
          axisLabel: { color: theme.chart.text, formatter: "{value} LPA" },
        },
        series: [
          {
            name: "Average Salary (LPA)",
            type: "bar",
            barMaxWidth: 34,
            data: desc.map((c) => c.avg_accepted_ctc_lpa),
            itemStyle: {
              borderRadius: [6, 6, 0, 0],
              color: {
                type: "linear",
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: gradStart },
                  { offset: 1, color: gradEnd },
                ],
              },
            },
            label: {
              show: true,
              position: showPeakOffers ? "insideTop" : "top",
              distance: showPeakOffers ? 5 : 4,
              color: showPeakOffers ? "#ffffff" : theme.chart.textStrong,
              fontWeight: 700,
              fontSize: 10,
              fontFamily: "JetBrains Mono, monospace",
              formatter: (p: { value: unknown }) => `${Number(p.value).toFixed(2)}`,
            },
            markLine: {
              symbol: "none",
              silent: true,
              data: [
                {
                  yAxis: univAvgCtc,
                  lineStyle: { type: "dashed", color: theme.chart.markLine, width: 1.5 },
                  label: {
                    color: theme.chart.markLine,
                    fontSize: 11,
                    position: "insideEndTop",
                    formatter: `Campus Avg: ${univAvgCtc.toFixed(2)} LPA`,
                  },
                },
                ...(showPeakOffers ? peakStems : []),
              ],
            },
          },
          ...(showPeakOffers
            ? [
                {
                  name: "Top Offer (LPA)",
                  type: "scatter" as const,
                  symbol: "diamond",
                  z: 5,
                  symbolSize: (val: number) => (val >= maxCohortPeak - 0.01 ? 15 : 11),
                  data: desc.map((c) => c.max_ctc_lpa),
                  itemStyle: {
                    color: theme.chart.warn,
                    borderColor: theme.isDark ? "#0f172a" : "#ffffff",
                    borderWidth: 1.5,
                  },
                  label: {
                    show: true,
                    position: "top" as const,
                    distance: 4,
                    color: theme.chart.warn,
                    fontWeight: 700,
                    fontSize: 9.5,
                    fontFamily: "JetBrains Mono, monospace",
                    formatter: (p: { value: unknown }) => `${Number(p.value).toFixed(2)}`,
                  },
                },
              ]
            : []),
        ],
      };
    }

    // 4. Backlog Share (%) -> Classic Pie Chart
    const pieColors = theme.isDark
      ? ["#f43f5e", "#f59e0b", "#fb7185", "#a855f7", "#38bdf8", "#34d399", "#fbbf24", "#818cf8"]
      : ["#e11d48", "#d97706", "#c2410c", "#7c3aed", "#2563eb", "#0d9488", "#ca8a04", "#4f46e5"];

    const descBacklog = [...filtered].reverse();
    const pieData =
      descBacklog.length === 1
        ? (() => {
            const c = descBacklog[0];
            const withBl = Math.round((c.active_backlog_pct / 100) * c.total_students);
            const clean = Math.max(0, c.total_students - withBl);
            return [
              { name: `${c.cohort_id} · With Backlogs (${c.active_backlog_pct.toFixed(1)}%)`, value: withBl },
              { name: `${c.cohort_id} · Backlog-Free (${(100 - c.active_backlog_pct).toFixed(1)}%)`, value: clean },
            ];
          })()
        : descBacklog.map((c) => ({
            name: c.cohort_id,
            value: Math.max(1, Math.round((c.active_backlog_pct / 100) * c.total_students)),
            ratePct: c.active_backlog_pct,
            totalStudents: c.total_students,
          }));

    return {
      backgroundColor: "transparent",
      title: titleObj(
        descBacklog.length === 1
          ? `Active Backlog Split in ${descBacklog[0].cohort_id}`
          : "Share of Students with Active Backlogs Across Branches"
      ),
      tooltip: {
        trigger: "item",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: (p: unknown) => {
          const item = p as {
            name?: string;
            value?: number;
            percent?: number;
            data?: { ratePct?: number; totalStudents?: number };
          };
          if (item.data?.ratePct !== undefined) {
            return `
              <div style="font-weight:700;color:${theme.chart.tooltipTitle}">${item.name}</div>
              <div>Students with Backlogs: <b>${item.value?.toLocaleString()}</b> of ${item.data.totalStudents?.toLocaleString()}</div>
              <div>Branch Backlog Rate: <b>${item.data.ratePct.toFixed(1)}%</b></div>
              <div>Share of Displayed Backlogs: <b>${item.percent}%</b></div>
            `;
          }
          return `<div><b>${item.name}</b></div><div>Students: <b>${item.value?.toLocaleString()}</b> (${item.percent}%)</div>`;
        },
      },
      legend: {
        type: "scroll",
        bottom: 0,
        textStyle: { color: theme.chart.textStrong, fontSize: 11 },
      },
      color: pieColors,
      series: [
        {
          name: "Backlog Share",
          type: "pie",
          radius: "64%",
          center: ["50%", "49%"],
          itemStyle: {
            borderRadius: 6,
            borderColor: theme.isDark ? "#0f172a" : "#ffffff",
            borderWidth: 2,
          },
          label: {
            color: theme.chart.textStrong,
            fontSize: 11,
            fontWeight: 600,
            formatter: "{b}: {d}%",
          },
          data: pieData,
        },
      ],
    };
  }, [
    filtered,
    metric,
    meta,
    theme,
    gradStart,
    gradEnd,
    univAvgCgpa,
    univPlacementRate,
    univAvgCtc,
    showPeakOffers,
  ]);

  return (
    <div className={`p-5 ${theme.surfaceCard}`}>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className={`text-base font-bold tracking-tight ${theme.textPrimary}`}>
            Branch &amp; Degree Comparison
          </h3>
          <p className={`text-xs ${theme.textMuted}`}>
            Each view highlights {filtered.length} branch groups with a tailored chart ({meta.chartTag})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(METRIC_META) as CohortMetricKey[]).map((key) => {
            const active = metric === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onMetricChange(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active ? theme.tabActive : theme.tabInactive
                }`}
              >
                {METRIC_META[key].shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${theme.textMuted}`}>
            Filter by School:
          </span>
          {schools.map((sch) => (
            <button
              key={sch}
              type="button"
              onClick={() => setSchoolFilter(sch)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                schoolFilter === sch ? theme.chipActive : theme.chipInactive
              }`}
            >
              {sch === "ALL" ? "All Schools" : sch.replace("School of ", "")}
            </button>
          ))}
        </div>

        {metric === "avg_accepted_ctc_lpa" && (
          <button
            type="button"
            onClick={() => setShowPeakOffers((v) => !v)}
            className={`rounded-full px-3 py-0.5 text-[11px] font-bold transition ${
              showPeakOffers ? theme.warningPill : theme.chipInactive
            }`}
          >
            {showPeakOffers
              ? `Showing Top Offers (Peak ${Math.max(...filtered.map((c) => c.max_ctc_lpa), 0).toFixed(2)} LPA)`
              : "+ Show Top Offers (up to 27.91 LPA)"}
          </button>
        )}
      </div>

      <EChartCard
        key={`${theme.id}-${metric}`}
        option={option}
        height={metric === "avg_cgpa" ? Math.max(380, filtered.length * 30 + 64) : 410}
      />
    </div>
  );
}
