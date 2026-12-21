import { useMemo } from "react";
import type * as echarts from "echarts";
import { Sliders, Sparkles } from "lucide-react";
import type { MlModelBundleSpec, SimulatorPreset } from "../types";
import { type SimulatorInput, simulateOutcome } from "../utils/mlSimulator";
import type { AppTheme } from "../utils/themes";
import { EChartCard } from "./EChartCard";

interface WhatIfSimulatorSectionProps {
  theme: AppTheme;
  input: SimulatorInput;
  onChange: (next: SimulatorInput) => void;
  mlSpec: MlModelBundleSpec | null;
  presets: SimulatorPreset[];
  activeLabel: string | null;
  onSelectPreset: (preset: SimulatorPreset) => void;
}

const PRESET_LABELS: Record<string, string> = {
  critical: "Struggling Student",
  warning: "Borderline Student",
  unmapped: "Missing Sector Case",
  star: "Top Achiever",
};

const RISK_TEXT: Record<string, string> = {
  HIGH_RISK: "Needs Urgent Help",
  MEDIUM_RISK: "Needs Attention",
  LOW_RISK: "Minor Watch",
  ON_TRACK: "On Track",
};

function formatReasonPlain(raw: string): string {
  if (raw === "NONE") return "Good marks, good attendance, and 0 backlogs";
  if (raw === "ATTENDANCE < 65%") return "Attendance below 65%";
  if (raw === "ATTENDANCE 65–75%") return "Attendance between 65% and 75%";
  if (raw === "CGPA < 5.5") return "CGPA below 5.5";
  if (raw === "CGPA 5.5–6.5") return "CGPA between 5.5 and 6.5";
  if (raw.startsWith("ACTIVE_BACKLOGS = ")) {
    const n = raw.replace("ACTIVE_BACKLOGS = ", "");
    return `${n} backlog${n === "1" ? "" : "s"} still pending`;
  }
  return raw;
}

function formatDriverPlain(feature: string): string {
  if (feature.startsWith("Dept: ")) return `Branch: ${feature.slice(6)}`;
  if (feature.startsWith("Program: ")) return `Degree: ${feature.slice(9)}`;
  if (feature.startsWith("Admission: ")) return `Entry Type: ${feature.slice(11)}`;
  if (feature === "Entry Percentile") return "Entrance Score";
  return feature;
}

export function WhatIfSimulatorSection({
  theme,
  input,
  onChange,
  mlSpec,
  presets,
  activeLabel,
  onSelectPreset,
}: WhatIfSimulatorSectionProps) {
  const departments = (mlSpec?.meta.departments ?? ["AI_DS", "CIVIL", "CSE", "ECE", "EEE", "IT", "MECH"]).filter(
    (d) => d !== "MBA"
  );
  const programs = (mlSpec?.meta.programs ?? ["BTECH", "MTECH"]).filter((p) => p !== "MBA");
  const admissionTypes = mlSpec?.meta.admission_types ?? ["COUNSELING", "LATERAL", "MANAGEMENT", "MERIT"];

  const current = useMemo(() => simulateOutcome(mlSpec, input), [mlSpec, input]);
  const remediated = useMemo(
    () =>
      simulateOutcome(mlSpec, {
        ...input,
        overall_attendance_pct: Math.max(input.overall_attendance_pct, 80),
        active_backlogs: 0,
        cleared_backlogs: input.cleared_backlogs + input.active_backlogs,
      }),
    [mlSpec, input]
  );

  const gaugeOption = useMemo<echarts.EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      title: {
        text: "Predicted Placement Chance (%)",
        left: "center",
        top: 2,
        textStyle: {
          color: theme.chart.textStrong,
          fontSize: 12,
          fontWeight: 700,
          fontFamily: "Inter, sans-serif",
        },
      },
      series: [
        {
          type: "gauge",
          center: ["50%", "58%"],
          startAngle: 205,
          endAngle: -25,
          min: 0,
          max: 100,
          progress: {
            show: true,
            width: 16,
            itemStyle: {
              color:
                current.placement_prob_pct >= 72
                  ? theme.chart.good
                  : current.placement_prob_pct >= 45
                    ? theme.chart.warn
                    : theme.chart.bad,
            },
          },
          axisLine: {
            lineStyle: { width: 16, color: [[1, theme.chart.gaugeTrack]] },
          },
          axisTick: { show: false },
          splitLine: { length: 8, lineStyle: { color: theme.chart.axisLine, width: 2 } },
          axisLabel: { color: theme.chart.text, distance: 22, fontSize: 10 },
          pointer: { length: "62%", width: 5, itemStyle: { color: theme.chart.gaugePointer } },
          title: {
            offsetCenter: [0, "65%"],
            color: theme.chart.text,
            fontSize: 12,
          },
          detail: {
            valueAnimation: true,
            offsetCenter: [0, "34%"],
            formatter: "{value}%",
            color: theme.chart.gaugeDetail,
            fontSize: 28,
            fontWeight: 800,
            fontFamily: "JetBrains Mono, monospace",
          },
          data: [{ value: current.placement_prob_pct, name: "Placement Chance" }],
        },
      ],
    }),
    [current.placement_prob_pct, theme]
  );

  const driverOption = useMemo<echarts.EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      title: {
        text: "How Each Factor Shifts Placement Odds",
        left: "center",
        top: 2,
        textStyle: {
          color: theme.chart.textStrong,
          fontSize: 12,
          fontWeight: 700,
          fontFamily: "Inter, sans-serif",
        },
      },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: theme.chart.tooltipBg,
        borderColor: theme.chart.tooltipBorder,
        textStyle: { color: theme.chart.tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { name?: string; value?: number } | undefined;
          if (!first) return "";
          const v = Number(first.value ?? 0);
          return `<div><b>${first.name}</b></div><div>${v >= 0 ? "Boosts chance" : "Lowers chance"}: <b>${v >= 0 ? "+" : ""}${v.toFixed(2)}</b></div>`;
        },
      },
      grid: { left: 174, right: 56, top: 44, bottom: 48, containLabel: false },
      xAxis: {
        type: "value",
        name: "Impact on Placement Score (Negative Hurts · Positive Helps)",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: { color: theme.chart.textStrong, fontWeight: 700, fontSize: 11 },
        splitLine: { lineStyle: { color: theme.chart.splitLine } },
        axisLabel: { color: theme.chart.text, fontSize: 10 },
      },
      yAxis: {
        type: "category",
        name: "Student Factor",
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 152,
        nameTextStyle: { color: theme.chart.textStrong, fontWeight: 700, fontSize: 11 },
        data: current.drivers.map((d) => formatDriverPlain(d.feature)),
        axisLine: { lineStyle: { color: theme.chart.axisLine } },
        axisLabel: { color: theme.chart.textStrong, fontSize: 11, margin: 10 },
      },
      series: [
        {
          type: "bar",
          barWidth: 14,
          data: current.drivers.map((d) => ({
            value: d.impact,
            itemStyle: {
              color: d.impact >= 0 ? theme.chart.good : theme.chart.bad,
              borderRadius: d.impact >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4],
            },
          })),
          label: {
            show: true,
            position: "right",
            color: theme.chart.textStrong,
            fontSize: 10,
            fontFamily: "JetBrains Mono, monospace",
            formatter: (p: { value: unknown }) => {
              const v = Number(p.value);
              return `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
            },
          },
        },
      ],
    }),
    [current.drivers, theme]
  );

  const probDelta = remediated.placement_prob_pct - current.placement_prob_pct;

  const getRiskPill = (tier: string) => {
    if (tier === "HIGH_RISK") return theme.dangerPill;
    if (tier === "MEDIUM_RISK") return theme.warningPill;
    if (tier === "LOW_RISK") return theme.infoPill;
    return theme.positivePill;
  };

  return (
    <div className={`p-5 ${theme.surfaceCard}`}>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2.5">
          <Sliders className={`h-5 w-5 ${theme.accentText}`} />
          <div>
            <h3 className={`text-base font-bold ${theme.textPrimary}`}>
              Placement &amp; Salary What-If Simulator
            </h3>
            <p className={`text-xs ${theme.textMuted}`}>
              {activeLabel ? (
                <>
                  Testing sample student: <strong className={theme.accentText}>{activeLabel}</strong>
                </>
              ) : (
                "Move the sliders below to see how attendance, marks, and backlogs change job chances"
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPreset(p)}
              className={`rounded-lg px-2.5 py-1 text-left transition ${theme.tabInactive}`}
            >
              <div className={`text-[11px] font-bold ${theme.textPrimary}`}>
                {PRESET_LABELS[p.id] ?? p.label}
              </div>
              <div className={`font-mono text-[10px] ${theme.textMuted}`}>{p.subtitle}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls Column */}
        <div className={`space-y-4 p-4 lg:col-span-5 ${theme.subCard}`}>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="sim-dept" className={`mb-1 block text-[11px] font-semibold uppercase ${theme.textMuted}`}>
                Branch
              </label>
              <select
                id="sim-dept"
                value={input.department_code}
                onChange={(e) => onChange({ ...input, department_code: e.target.value })}
                className={`w-full px-2 py-1.5 text-xs ${theme.inputClass}`}
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sim-program" className={`mb-1 block text-[11px] font-semibold uppercase ${theme.textMuted}`}>
                Degree
              </label>
              <select
                id="sim-program"
                value={input.program_code}
                onChange={(e) => onChange({ ...input, program_code: e.target.value })}
                className={`w-full px-2 py-1.5 text-xs ${theme.inputClass}`}
              >
                {programs.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sim-admission" className={`mb-1 block text-[11px] font-semibold uppercase ${theme.textMuted}`}>
                Entry Type
              </label>
              <select
                id="sim-admission"
                value={input.admission_type}
                onChange={(e) => onChange({ ...input, admission_type: e.target.value })}
                className={`w-full px-2 py-1.5 text-xs ${theme.inputClass}`}
              >
                {admissionTypes.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Primary Sliders */}
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <label htmlFor="sim-cgpa" className={`font-semibold ${theme.textSecondary}`}>
                Current CGPA (out of 10)
              </label>
              <span className={`font-mono font-bold tabular-nums ${theme.accentText}`}>
                {input.current_cgpa.toFixed(2)}
              </span>
            </div>
            <input
              id="sim-cgpa"
              type="range"
              min={2.0}
              max={10.0}
              step={0.05}
              value={input.current_cgpa}
              onChange={(e) => onChange({ ...input, current_cgpa: Number.parseFloat(e.target.value) })}
              className={`w-full ${theme.sliderAccents.cgpa}`}
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <label htmlFor="sim-att" className={`font-semibold ${theme.textSecondary}`}>
                Class Attendance (%)
              </label>
              <span className="font-mono font-bold text-emerald-500 tabular-nums">
                {input.overall_attendance_pct.toFixed(1)}%
              </span>
            </div>
            <input
              id="sim-att"
              type="range"
              min={30}
              max={100}
              step={0.5}
              value={input.overall_attendance_pct}
              onChange={(e) => onChange({ ...input, overall_attendance_pct: Number.parseFloat(e.target.value) })}
              className={`w-full ${theme.sliderAccents.att}`}
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <label htmlFor="sim-active-backlogs" className={`font-semibold ${theme.textSecondary}`}>
                Pending Backlogs
              </label>
              <span className="font-mono font-bold text-rose-500 tabular-nums">{input.active_backlogs}</span>
            </div>
            <input
              id="sim-active-backlogs"
              type="range"
              min={0}
              max={8}
              step={1}
              value={input.active_backlogs}
              onChange={(e) => onChange({ ...input, active_backlogs: Number.parseInt(e.target.value, 10) })}
              className={`w-full ${theme.sliderAccents.backlog}`}
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <label htmlFor="sim-cleared" className={theme.textMuted}>
                Backlogs Cleared
              </label>
              <span className={`font-mono font-semibold ${theme.textPrimary}`}>{input.cleared_backlogs}</span>
            </div>
            <input
              id="sim-cleared"
              type="range"
              min={0}
              max={6}
              step={1}
              value={input.cleared_backlogs}
              onChange={(e) => onChange({ ...input, cleared_backlogs: Number.parseInt(e.target.value, 10) })}
              className={`w-full ${theme.sliderAccents.other}`}
            />
          </div>
        </div>

        {/* Live Output Gauge + Drivers */}
        <div className="space-y-4 lg:col-span-7">
          <div className="grid gap-4 md:grid-cols-2">
            <div className={`p-3 ${theme.subCard}`}>
              <EChartCard key={theme.id} option={gaugeOption} height={240} />
            </div>

            <div className="flex flex-col justify-between space-y-3">
              <div className={`p-4 ${theme.subCard}`}>
                <div className={`text-[11px] font-semibold uppercase tracking-wider ${theme.textMuted}`}>
                  Student Support Status
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className={`rounded-lg px-3 py-1 text-sm font-bold ${getRiskPill(current.risk_tier)}`}>
                    {RISK_TEXT[current.risk_tier] ?? current.risk_tier}
                  </span>
                </div>
                <div className={`mt-2 text-xs ${theme.textMuted}`}>
                  Why:{" "}
                  <span className={theme.textPrimary}>
                    {current.risk_reasons.map(formatReasonPlain).join(" · ")}
                  </span>
                </div>
              </div>

              <div className={`p-4 ${theme.subCard}`}>
                <div className={`text-[11px] font-semibold uppercase tracking-wider ${theme.textMuted}`}>
                  Estimated Starting Salary (if placed)
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-500 tabular-nums">
                  {current.expected_ctc_lpa.toFixed(2)} LPA
                </div>
                <div className={`mt-1 flex items-center gap-1.5 text-xs ${theme.textMuted}`}>
                  <Sparkles className={`h-3.5 w-3.5 shrink-0 ${theme.accentText}`} />
                  <span>
                    If backlogs cleared &amp; attendance hits 80%+:{" "}
                    <strong className={theme.accentText}>
                      {remediated.placement_prob_pct.toFixed(1)}%
                    </strong>{" "}
                    ({probDelta >= 0 ? "+" : ""}
                    {probDelta.toFixed(1)}%) · {remediated.expected_ctc_lpa.toFixed(2)} LPA
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className={`p-4 ${theme.subCard}`}>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h4 className={`text-xs font-bold uppercase tracking-wider ${theme.textSecondary}`}>
                What Helps or Hurts Placement Chances Most
              </h4>
              {mlSpec?.metrics?.placement_classifier?.roc_auc && (
                <span className={`font-mono text-[11px] ${theme.textMuted}`}>
                  Model Accuracy Score: {(mlSpec.metrics.placement_classifier.roc_auc * 100).toFixed(1)}%
                </span>
              )}
            </div>
            <EChartCard key={theme.id} option={driverOption} height={260} />
          </div>
        </div>
      </div>
    </div>
  );
}
