import { useMemo, useState } from "react";
import type * as echarts from "echarts";
import { Briefcase, TrendingUp } from "lucide-react";
import type { VisualStudentPoint } from "../types";
import type { AppTheme } from "../utils/themes";
import { EChartCard } from "./EChartCard";

interface DegreeSalarySectionProps {
  theme: AppTheme;
  students: VisualStudentPoint[];
}

interface BranchBoxStat {
  dept: string;
  count: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  avg: number;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function computeBranchSalaryStats(students: VisualStudentPoint[], program: "BTECH" | "MTECH"): BranchBoxStat[] {
  const byDept = new Map<string, number[]>();
  for (const s of students) {
    if (s.prog === program && s.status === "PLACED") {
      const arr = byDept.get(s.dept) ?? [];
      arr.push(s.ctc);
      byDept.set(s.dept, arr);
    }
  }
  return Array.from(byDept.entries())
    .map(([dept, vals]) => {
      const sorted = [...vals].sort((a, b) => a - b);
      const positive = sorted.filter((v) => v > 0);
      const sum = sorted.reduce((acc, v) => acc + v, 0);
      return {
        dept,
        count: sorted.length,
        min: Number((positive[0] ?? sorted[0]).toFixed(2)),
        q1: Number(quantile(sorted, 0.25).toFixed(2)),
        median: Number(quantile(sorted, 0.5).toFixed(2)),
        q3: Number(quantile(sorted, 0.75).toFixed(2)),
        max: Number(sorted[sorted.length - 1].toFixed(2)),
        avg: Number((sum / sorted.length).toFixed(2)),
      };
    })
    .sort((a, b) => b.avg - a.avg);
}

const CGPA_BRACKETS = [
  { label: "< 6.5", min: 0, max: 6.5 },
  { label: "6.5–7.0", min: 6.5, max: 7.0 },
  { label: "7.0–7.5", min: 7.0, max: 7.5 },
  { label: "7.5–8.0", min: 7.5, max: 8.0 },
  { label: "8.0–8.5", min: 8.0, max: 8.5 },
  { label: "8.5–9.0", min: 8.5, max: 9.0 },
  { label: "9.0+", min: 9.0, max: 10.1 },
];

const TIER_ORDER = [
  { raw: "TIER_1 (>=15 LPA)", label: "Top (15+ LPA)" },
  { raw: "TIER_2 (10-14.99 LPA)", label: "Strong (10–14.99)" },
  { raw: "TIER_3 (6-9.99 LPA)", label: "Mid (6–9.99)" },
  { raw: "STANDARD (<6 LPA)", label: "Starter (<6 LPA)" },
];

export function DegreeSalarySection({ theme, students }: DegreeSalarySectionProps) {
  const [tierView, setTierView] = useState<"BTECH" | "MTECH">("BTECH");

  const btechStats = useMemo(() => computeBranchSalaryStats(students, "BTECH"), [students]);
  const mtechStats = useMemo(() => computeBranchSalaryStats(students, "MTECH"), [students]);

  const degreeMeans = useMemo(() => {
    const stats = (prog: "BTECH" | "MTECH") => {
      const vals = students.filter((s) => s.prog === prog && s.status === "PLACED");
      if (vals.length === 0) return { avg: 0, count: 0 };
      return {
        avg: Number((vals.reduce((sum, x) => sum + x.ctc, 0) / vals.length).toFixed(2)),
        count: vals.length,
      };
    };
    return { btech: stats("BTECH"), mtech: stats("MTECH") };
  }, [students]);

  const cgpaTrendStats = useMemo(() => {
    const avgFor = (prog: "BTECH" | "MTECH", min: number, max: number) => {
      const vals = students
        .filter((s) => s.prog === prog && s.status === "PLACED" && s.cgpa >= min && s.cgpa < max)
        .map((s) => s.ctc);
      if (vals.length === 0) return null;
      return {
        avg: Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)),
        count: vals.length,
      };
    };
    return CGPA_BRACKETS.map((b) => ({
      label: b.label,
      btech: avgFor("BTECH", b.min, b.max),
      mtech: avgFor("MTECH", b.min, b.max),
    }));
  }, [students]);

  const tierBreakdown = useMemo(() => {
    const countFor = (prog: "BTECH" | "MTECH") =>
      TIER_ORDER.map((t) => ({
        name: t.label,
        value: students.filter((s) => s.prog === prog && s.status === "PLACED" && s.tier === t.raw).length,
      }));
    return {
      BTECH: countFor("BTECH"),
      MTECH: countFor("MTECH"),
    };
  }, [students]);

  const axisNameStyle = { color: theme.chart.textStrong, fontWeight: 700, fontSize: 11 };
  const titleObj = (text: string) => ({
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

  // 1. B.Tech vs Salary: Vertical Gradient Bar Chart + Top Offer Diamonds
  const btechOption = useMemo<echarts.EChartsOption>(() => {
    const [bStart, bEnd] = theme.chart.barGradients.avg_accepted_ctc_lpa;
    const btechPeak = Math.max(...btechStats.map((b) => b.max), 0);
    return {
      backgroundColor: "transparent",
      title: titleObj("B.Tech vs. Salary (LPA) — Avg Package & Highest Offers"),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const row = first?.dataIndex !== undefined ? btechStats[first.dataIndex] : undefined;
          if (!row) return "";
          return `
            <div style="font-weight:700;color:${theme.chart.tooltipTitle}">${row.dept} · B.Tech (${row.count} placed)</div>
            <div>Average Salary: <b>${row.avg.toFixed(2)} LPA</b></div>
            <div>Median Salary: <b>${row.median.toFixed(2)} LPA</b></div>
            <div>Highest Offer: <b>${row.max.toFixed(2)} LPA</b></div>
          `;
        },
      },
      legend: { top: 24, textStyle: { color: theme.chart.textStrong, fontSize: 11 } },
      grid: { left: 68, right: 24, top: 68, bottom: 48, containLabel: false },
      xAxis: {
        type: "category",
        name: "B.Tech Branch",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: axisNameStyle,
        data: btechStats.map((b) => b.dept),
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "Accepted Salary (LPA)",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 48,
        nameTextStyle: axisNameStyle,
        min: 0,
        max: 30,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, formatter: "{value} LPA" },
      },
      series: [
        {
          name: "B.Tech Avg Salary",
          type: "bar",
          barMaxWidth: 38,
          data: btechStats.map((b) => b.avg),
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: bStart },
                { offset: 1, color: bEnd },
              ],
            },
          },
          label: {
            show: true,
            position: "insideTop",
            distance: 5,
            color: "#ffffff",
            fontWeight: 700,
            fontSize: 10,
            fontFamily: "JetBrains Mono, monospace",
            formatter: (p: { value: unknown }) => `${Number(p.value).toFixed(2)}`,
          },
          markLine: {
            symbol: "none",
            lineStyle: { type: "dashed", color: theme.chart.markLine, width: 1.5 },
            label: {
              color: theme.chart.markLine,
              fontSize: 11,
              position: "insideEndTop",
              formatter: `B.Tech Avg: ${degreeMeans.btech.avg.toFixed(2)} LPA`,
            },
            data: [{ yAxis: degreeMeans.btech.avg }],
          },
        },
        {
          name: "Top Offer",
          type: "scatter",
          symbol: "diamond",
          symbolSize: (val: number) => (val >= btechPeak - 0.01 ? 15 : 11),
          data: btechStats.map((b) => b.max),
          itemStyle: {
            color: theme.chart.warn,
            borderColor: theme.isDark ? "#0f172a" : "#ffffff",
            borderWidth: 1.5,
          },
          label: {
            show: true,
            position: "top",
            distance: 4,
            color: theme.chart.warn,
            fontSize: 10,
            fontWeight: 700,
            fontFamily: "JetBrains Mono, monospace",
            formatter: (p: { value: unknown }) => `${Number(p.value).toFixed(2)}`,
          },
        },
      ],
    };
  }, [btechStats, degreeMeans.btech.avg, theme]);

  // 2. M.Tech vs Salary: Smooth Area Line + Peak Offer Scatter
  const mtechOption = useMemo<echarts.EChartsOption>(() => {
    const mColor = theme.chart.good;
    return {
      backgroundColor: "transparent",
      title: titleObj("M.Tech vs. Salary (LPA) — Avg Curve & Highest Offers"),
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const row = first?.dataIndex !== undefined ? mtechStats[first.dataIndex] : undefined;
          if (!row) return "";
          return `
            <div style="font-weight:700;color:${theme.chart.tooltipTitle}">${row.dept} · M.Tech (${row.count} placed)</div>
            <div>Average Salary: <b>${row.avg.toFixed(2)} LPA</b></div>
            <div>Median Salary: <b>${row.median.toFixed(2)} LPA</b></div>
            <div>Highest Offer: <b>${row.max.toFixed(2)} LPA</b></div>
          `;
        },
      },
      legend: { top: 24, textStyle: { color: theme.chart.textStrong, fontSize: 11 } },
      grid: { left: 68, right: 20, top: 68, bottom: 48, containLabel: false },
      xAxis: {
        type: "category",
        name: "M.Tech Branch",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: axisNameStyle,
        data: mtechStats.map((m) => m.dept),
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontWeight: 600, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "Accepted Salary (LPA)",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 48,
        nameTextStyle: axisNameStyle,
        min: 0,
        max: 30,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, formatter: "{value}" },
      },
      series: [
        {
          name: "Avg Salary",
          type: "line",
          smooth: true,
          symbolSize: 8,
          data: mtechStats.map((m) => m.avg),
          lineStyle: { width: 3, color: mColor },
          itemStyle: { color: mColor },
          areaStyle: { color: mColor, opacity: 0.2 },
          label: {
            show: true,
            position: "bottom",
            color: theme.chart.textStrong,
            fontSize: 10,
            fontWeight: 600,
            fontFamily: "JetBrains Mono, monospace",
            formatter: (p: { value: unknown }) => `${Number(p.value).toFixed(1)}`,
          },
        },
        {
          name: "Median Salary",
          type: "line",
          smooth: true,
          symbolSize: 6,
          data: mtechStats.map((m) => m.median),
          lineStyle: { width: 2, type: "dashed", color: theme.chart.barGradients.avg_accepted_ctc_lpa[0] },
          itemStyle: { color: theme.chart.barGradients.avg_accepted_ctc_lpa[0] },
        },
        {
          name: "Top Offer",
          type: "scatter",
          symbol: "diamond",
          symbolSize: 11,
          data: mtechStats.map((m) => m.max),
          itemStyle: { color: theme.chart.warn },
          label: {
            show: true,
            position: "top",
            color: theme.chart.warn,
            fontSize: 10,
            fontWeight: 700,
            fontFamily: "JetBrains Mono, monospace",
            formatter: (p: { value: unknown }) => `${Number(p.value).toFixed(2)}`,
          },
        },
      ],
    };
  }, [mtechStats, theme]);

  // 3. CGPA Brackets vs Salary (B.Tech vs M.Tech Dual Curve)
  const cgpaVsSalaryOption = useMemo<echarts.EChartsOption>(() => {
    const bLine = theme.isDark ? "#38bdf8" : "#2563eb";
    const mLine = theme.chart.good;
    return {
      backgroundColor: "transparent",
      title: titleObj("How CGPA Lifts Average Salary: B.Tech vs. M.Tech"),
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
      },
      legend: { top: 24, textStyle: { color: theme.chart.textStrong, fontSize: 11 } },
      grid: { left: 66, right: 24, top: 68, bottom: 48, containLabel: false },
      xAxis: {
        type: "category",
        name: "CGPA Bracket (out of 10)",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: axisNameStyle,
        boundaryGap: false,
        data: cgpaTrendStats.map((c) => c.label),
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "Average Salary (LPA)",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 46,
        nameTextStyle: axisNameStyle,
        min: 4,
        max: 18,
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, formatter: "{value} LPA" },
      },
      series: [
        {
          name: "B.Tech Avg Salary",
          type: "line",
          smooth: true,
          symbolSize: 8,
          data: cgpaTrendStats.map((c) => c.btech?.avg ?? null),
          lineStyle: { width: 3, color: bLine },
          itemStyle: { color: bLine },
          areaStyle: { color: bLine, opacity: 0.14 },
        },
        {
          name: "M.Tech Avg Salary",
          type: "line",
          smooth: true,
          symbolSize: 8,
          data: cgpaTrendStats.map((c) => c.mtech?.avg ?? null),
          lineStyle: { width: 3, color: mLine },
          itemStyle: { color: mLine },
          areaStyle: { color: mLine, opacity: 0.14 },
        },
      ],
    };
  }, [cgpaTrendStats, theme]);

  // 4. Nightingale Rose Chart: Salary Tiers for B.Tech vs M.Tech
  const roseOption = useMemo<echarts.EChartsOption>(() => {
    const data = tierBreakdown[tierView];
    const total = data.reduce((sum, x) => sum + x.value, 0);
    const palette = theme.isDark
      ? ["#10b981", "#38bdf8", "#f59e0b", "#f43f5e"]
      : ["#0d9488", "#2563eb", "#d97706", "#e11d48"];
    return {
      backgroundColor: "transparent",
      title: titleObj(
        `${tierView === "BTECH" ? "B.Tech" : "M.Tech"} Salary Package Tiers (${total.toLocaleString()} Placed)`
      ),
      tooltip: {
        trigger: "item",
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: "{b}: <b>{c}</b> students ({d}%)",
      },
      legend: { bottom: 0, textStyle: { color: theme.chart.textStrong, fontSize: 11 } },
      color: palette,
      series: [
        {
          name: `${tierView} Salary Tiers`,
          type: "pie",
          roseType: "area",
          radius: ["22%", "64%"],
          center: ["50%", "50%"],
          itemStyle: { borderRadius: 6, borderColor: theme.isDark ? "#0f172a" : "#ffffff", borderWidth: 2 },
          label: {
            color: theme.chart.textStrong,
            fontSize: 11,
            formatter: "{b}\n{d}%",
          },
          data,
        },
      ],
    };
  }, [tierBreakdown, tierView, theme]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="inline-flex items-center gap-2 text-xl font-extrabold tracking-tight sm:text-2xl">
          <Briefcase className={`h-5 w-5 shrink-0 ${theme.accentText}`} />
          <span className={theme.heroAccentSpan}>Degree &amp; Salary Deep Dive</span>
        </h3>

        <div className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs ${theme.subCard}`}>
          <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
          <span className={theme.textSecondary}>
            B.Tech Avg <b className={theme.textPrimary}>{degreeMeans.btech.avg.toFixed(2)} LPA</b> · M.Tech Avg{" "}
            <b className={theme.textPrimary}>{degreeMeans.mtech.avg.toFixed(2)} LPA</b>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Card 1: B.Tech vs Salary (Bar Chart) */}
        <div className={`p-5 ${theme.surfaceCard}`}>
          <div className="mb-3">
            <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${theme.infoPill}`}>
              Bar Chart · B.Tech vs Salary
            </span>
            <h4 className={`mt-1 text-base font-bold ${theme.textPrimary}`}>
              B.Tech Average Salary by Branch
            </h4>
            <p className={`text-xs ${theme.textMuted}`}>
              Compares average accepted salary across {degreeMeans.btech.count.toLocaleString()} placed B.Tech students ({degreeMeans.btech.avg.toFixed(2)} LPA overall average).
            </p>
          </div>
          <EChartCard key={`bt-${theme.id}`} option={btechOption} height={350} />
        </div>

        {/* Card 2: M.Tech vs Salary (Area + Peak Scatter) */}
        <div className={`p-5 ${theme.surfaceCard}`}>
          <div className="mb-3">
            <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${theme.positivePill}`}>
              Area + Peak Scatter · M.Tech vs Salary
            </span>
            <h4 className={`mt-1 text-base font-bold ${theme.textPrimary}`}>
              M.Tech Salary Curve &amp; Top Offers by Branch
            </h4>
            <p className={`text-xs ${theme.textMuted}`}>
              Tracks average and median salary curves plus highest package diamonds across {degreeMeans.mtech.count.toLocaleString()} placed M.Tech students.
            </p>
          </div>
          <EChartCard key={`mt-${theme.id}`} option={mtechOption} height={350} />
        </div>

        {/* Card 3: CGPA vs Salary Dual Curve */}
        <div className={`p-5 ${theme.surfaceCard}`}>
          <div className="mb-3">
            <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${theme.warningPill}`}>
              Dual Area Line · CGPA vs Salary
            </span>
            <h4 className={`mt-1 text-base font-bold ${theme.textPrimary}`}>
              Does Higher CGPA Pay More in B.Tech &amp; M.Tech?
            </h4>
            <p className={`text-xs ${theme.textMuted}`}>
              Compares average accepted package across CGPA brackets from below 6.5 up to 9.0+.
            </p>
          </div>
          <EChartCard key={`cs-${theme.id}`} option={cgpaVsSalaryOption} height={340} />
        </div>

        {/* Card 4: Nightingale Rose Package Tiers */}
        <div className={`p-5 ${theme.surfaceCard}`}>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${theme.infoPill}`}>
                Nightingale Rose · Package Tiers
              </span>
              <h4 className={`mt-1 text-base font-bold ${theme.textPrimary}`}>
                Salary Bracket Breakdown: B.Tech vs. M.Tech
              </h4>
              <p className={`text-xs ${theme.textMuted}`}>
                Compare how offers split across Starter, Mid, Strong, and Top (15+ LPA) bands.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTierView("BTECH")}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  tierView === "BTECH" ? theme.tabActive : theme.tabInactive
                }`}
              >
                B.Tech
              </button>
              <button
                type="button"
                onClick={() => setTierView("MTECH")}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  tierView === "MTECH" ? theme.tabActive : theme.tabInactive
                }`}
              >
                M.Tech
              </button>
            </div>
          </div>
          <EChartCard key={`rs-${theme.id}`} option={roseOption} height={340} />
        </div>
      </div>
    </div>
  );
}
