import type { CoursePoint, SemesterTrendPoint, VisualStudentPoint } from "../types";

export interface VisualLensFilters {
  cgpaBand: "ALL" | "<6.5" | "6.5-7.5" | "7.5-8.5" | "8.5+";
  attBand: "ALL" | "<65" | "65-75" | "75-85" | "85+";
  school: string;
  program: string;
  gradYear: string;
}

export const DEFAULT_VISUAL_FILTERS: VisualLensFilters = {
  cgpaBand: "ALL",
  attBand: "ALL",
  school: "ALL",
  program: "ALL",
  gradYear: "ALL",
};

export const SCHOOL_DEPTS: Record<string, string[]> = {
  "School of Computing": ["AI_DS", "CSE", "IT"],
  "School of Engineering": ["CIVIL", "ECE", "EEE", "MECH"],
};

export function hasActiveVisualFilters(f: VisualLensFilters): boolean {
  return (
    f.cgpaBand !== "ALL" ||
    f.attBand !== "ALL" ||
    f.school !== "ALL" ||
    f.program !== "ALL" ||
    f.gradYear !== "ALL"
  );
}

export function filterVisualStudents(
  students: VisualStudentPoint[],
  filters: VisualLensFilters
): VisualStudentPoint[] {
  return students.filter((s) => {
    if (filters.cgpaBand === "<6.5" && s.cgpa >= 6.5) return false;
    if (filters.cgpaBand === "6.5-7.5" && (s.cgpa < 6.5 || s.cgpa >= 7.5)) return false;
    if (filters.cgpaBand === "7.5-8.5" && (s.cgpa < 7.5 || s.cgpa >= 8.5)) return false;
    if (filters.cgpaBand === "8.5+" && s.cgpa < 8.5) return false;

    if (filters.attBand === "<65" && s.att >= 65) return false;
    if (filters.attBand === "65-75" && (s.att < 65 || s.att >= 75)) return false;
    if (filters.attBand === "75-85" && (s.att < 75 || s.att >= 85)) return false;
    if (filters.attBand === "85+" && s.att < 85) return false;

    if (filters.school !== "ALL" && s.school !== filters.school) return false;
    if (filters.program !== "ALL" && s.prog !== filters.program) return false;
    if (filters.gradYear !== "ALL" && String(s.grad) !== filters.gradYear) return false;
    return true;
  });
}

export interface HeatmapCellStat {
  x: number;
  y: number;
  count: number;
  avgCgpa: number | null;
  placementRate: number | null;
  cycleCount: number;
  placedCount: number;
}

export function buildHeatmapData(students: VisualStudentPoint[]) {
  const xLabels = ["0 Backlogs", "1 Backlog", "2+ Backlogs"];
  const yLabels = ["Below 65%", "65% – 75%", "75% – 85%", "85% & Above"];
  const buckets = Array.from({ length: 12 }, () => ({
    count: 0,
    cgpaSum: 0,
    cycle: 0,
    placed: 0,
  }));

  for (const s of students) {
    const x = s.backlogs === 0 ? 0 : s.backlogs === 1 ? 1 : 2;
    const y = s.att < 65 ? 0 : s.att < 75 ? 1 : s.att < 85 ? 2 : 3;
    const b = buckets[y * 3 + x];
    b.count++;
    b.cgpaSum += s.cgpa;
    if (s.status !== "NOT_IN_PLACEMENT_CYCLE") {
      b.cycle++;
      if (s.status === "PLACED") b.placed++;
    }
  }

  const cells: HeatmapCellStat[] = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 3; x++) {
      const b = buckets[y * 3 + x];
      cells.push({
        x,
        y,
        count: b.count,
        avgCgpa: b.count > 0 ? Number((b.cgpaSum / b.count).toFixed(2)) : null,
        placementRate: b.cycle > 0 ? Number(((100 * b.placed) / b.cycle).toFixed(1)) : null,
        cycleCount: b.cycle,
        placedCount: b.placed,
      });
    }
  }
  return { xLabels, yLabels, cells };
}

export interface SemesterSeriesRow {
  semester: number;
  avgCgpa: number;
  avgAtt: number;
  passRate: number;
  enrolled: number;
}

export function buildSemesterLineSeries(
  trends: SemesterTrendPoint[],
  students: VisualStudentPoint[],
  filters: VisualLensFilters
): SemesterSeriesRow[] {
  const validKeys = new Set(students.map((s) => `${s.dept}::${s.prog}::${s.batch}`));
  const allowedDepts = filters.school !== "ALL" ? new Set(SCHOOL_DEPTS[filters.school] ?? []) : null;

  const filtered = trends.filter((t) => {
    if (allowedDepts && !allowedDepts.has(t.department_code)) return false;
    if (filters.program !== "ALL" && t.program_code !== filters.program) return false;
    if (validKeys.size > 0 && (filters.cgpaBand !== "ALL" || filters.attBand !== "ALL" || filters.gradYear !== "ALL")) {
      if (!validKeys.has(`${t.department_code}::${t.program_code}::${t.batch_year}`)) return false;
    }
    return true;
  });

  const semMap = new Map<
    number,
    { weight: number; cgpaSum: number; attSum: number; passSum: number }
  >();

  for (const row of filtered) {
    const w = Math.max(row.enrolled_students, 1);
    const cur = semMap.get(row.semester_no) ?? { weight: 0, cgpaSum: 0, attSum: 0, passSum: 0 };
    cur.weight += w;
    cur.cgpaSum += row.avg_cgpa * w;
    cur.attSum += row.avg_attendance_pct * w;
    cur.passSum += row.pass_rate_pct * w;
    semMap.set(row.semester_no, cur);
  }

  return Array.from(semMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([semester, agg]) => ({
      semester,
      avgCgpa: Number((agg.cgpaSum / agg.weight).toFixed(2)),
      avgAtt: Number((agg.attSum / agg.weight).toFixed(2)),
      passRate: Number((agg.passSum / agg.weight).toFixed(2)),
      enrolled: agg.weight,
    }));
}

export function buildScatterGroups(students: VisualStudentPoint[], maxTotal = 640) {
  const placed: VisualStudentPoint[] = [];
  const unplaced: VisualStudentPoint[] = [];
  const other: VisualStudentPoint[] = [];

  for (const s of students) {
    if (s.status === "PLACED") placed.push(s);
    else if (s.status === "UNPLACED" || s.status === "NOT_ELIGIBLE") unplaced.push(s);
    else other.push(s);
  }

  const strideSample = (arr: VisualStudentPoint[], cap: number) => {
    if (arr.length <= cap) return arr;
    const step = arr.length / cap;
    const out: VisualStudentPoint[] = [];
    for (let i = 0; i < cap; i++) {
      out.push(arr[Math.floor(i * step)]);
    }
    return out;
  };

  const total = Math.max(students.length, 1);
  return {
    placed: strideSample(placed, Math.max(40, Math.round((placed.length / total) * maxTotal))),
    unplaced: strideSample(unplaced, Math.max(30, Math.round((unplaced.length / total) * maxTotal))),
    other: strideSample(other, Math.max(30, Math.round((other.length / total) * maxTotal))),
  };
}

export function buildCourseScatter(courses: CoursePoint[], filters: VisualLensFilters): CoursePoint[] {
  const allowedDepts = filters.school !== "ALL" ? new Set(SCHOOL_DEPTS[filters.school] ?? []) : null;
  return courses.filter((c) => (allowedDepts ? allowedDepts.has(c.department_code) : true));
}

export function buildDonutBreakdown(students: VisualStudentPoint[]) {
  const statusLabels: Record<string, string> = {
    PLACED: "Placed",
    UNPLACED: "Unplaced",
    NOT_ELIGIBLE: "Not Eligible",
    HIGHER_STUDIES: "Higher Studies",
    OPTED_OUT: "Opted Out",
    NOT_IN_PLACEMENT_CYCLE: "Before Final Year",
  };

  const tierLabels: Record<string, string> = {
    "TIER_1 (>=15 LPA)": "Top Package (15+ LPA)",
    "TIER_2 (10-14.99 LPA)": "Strong Package (10–14.99 LPA)",
    "TIER_3 (6-9.99 LPA)": "Mid Package (6–9.99 LPA)",
    "STANDARD (<6 LPA)": "Starter Package (<6 LPA)",
  };

  const statusCounts = new Map<string, number>();
  const tierCounts = new Map<string, number>();

  for (const s of students) {
    const label = statusLabels[s.status] ?? s.status;
    statusCounts.set(label, (statusCounts.get(label) ?? 0) + 1);
    if (s.status === "PLACED") {
      const tLabel = tierLabels[s.tier] ?? "Other Package";
      tierCounts.set(tLabel, (tierCounts.get(tLabel) ?? 0) + 1);
    }
  }

  return {
    statusPie: Array.from(statusCounts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    tierPie: Array.from(tierCounts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
  };
}

export interface HistogramSummary {
  labels: string[];
  counts: number[];
  mean: number;
  median: number;
  meanLabel: string;
  medianLabel: string;
  count: number;
}

export function buildHistogram(
  values: number[],
  minVal: number,
  maxVal: number,
  step: number,
  decimals = 1
): HistogramSummary | null {
  if (values.length === 0) return null;
  const numBins = Math.round((maxVal - minVal) / step);
  const counts = new Array<number>(numBins).fill(0);
  const labels: string[] = [];

  for (let i = 0; i < numBins; i++) {
    const lo = minVal + i * step;
    const hi = lo + step;
    labels.push(`${lo.toFixed(decimals)}–${hi.toFixed(decimals)}`);
  }

  let sum = 0;
  for (const v of values) {
    sum += v;
    const rawIdx = Math.floor((v - minVal) / step);
    const idx = Math.min(numBins - 1, Math.max(0, rawIdx));
    counts[idx]++;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const mean = sum / values.length;

  const binLabelFor = (val: number) => {
    const idx = Math.min(numBins - 1, Math.max(0, Math.floor((val - minVal) / step)));
    return labels[idx];
  };

  return {
    labels,
    counts,
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    meanLabel: binLabelFor(mean),
    medianLabel: binLabelFor(median),
    count: values.length,
  };
}

export interface KdeGroupInput {
  name: string;
  values: number[];
  color: string;
}

export function buildKdeCurves(
  groups: KdeGroupInput[],
  minX: number,
  maxX: number,
  gridPoints = 64
) {
  const step = (maxX - minX) / (gridPoints - 1);
  const xs = Array.from({ length: gridPoints }, (_, i) => Number((minX + i * step).toFixed(2)));

  const series = groups
    .filter((g) => g.values.length >= 2)
    .map((g) => {
      const vals = g.values;
      const n = vals.length;
      const mean = vals.reduce((a, b) => a + b, 0) / n;
      const variance = vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
      const std = Math.sqrt(variance) || (maxX - minX) * 0.08;
      const bw = Math.min((maxX - minX) * 0.16, Math.max((maxX - minX) * 0.035, 1.06 * std * Math.pow(n, -0.2)));
      const invNorm = 1 / (n * bw * Math.sqrt(2 * Math.PI));

      const ys = xs.map((x) => {
        let density = 0;
        for (let i = 0; i < n; i++) {
          const z = (x - vals[i]) / bw;
          density += Math.exp(-0.5 * z * z);
        }
        return Number((density * invNorm).toFixed(4));
      });

      return { name: g.name, color: g.color, values: ys, sampleSize: n };
    });

  return { xs, series };
}

export function buildBatchAreaSeries(students: VisualStudentPoint[]) {
  const map = new Map<number, { total: number; placed: number; zeroBacklog: number; cycle: number }>();
  for (const s of students) {
    const entry = map.get(s.grad) ?? { total: 0, placed: 0, zeroBacklog: 0, cycle: 0 };
    entry.total++;
    if (s.backlogs === 0) entry.zeroBacklog++;
    if (s.status !== "NOT_IN_PLACEMENT_CYCLE") {
      entry.cycle++;
      if (s.status === "PLACED") entry.placed++;
    }
    map.set(s.grad, entry);
  }

  let runningPlaced = 0;
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([gradYear, st]) => {
      runningPlaced += st.placed;
      return {
        label: `Class of ${gradYear}`,
        total: st.total,
        placed: st.placed,
        cumulativePlaced: runningPlaced,
        noBacklogPct: st.total > 0 ? Number(((100 * st.zeroBacklog) / st.total).toFixed(1)) : 0,
      };
    });
}

export function buildBranchStackedBars(students: VisualStudentPoint[]) {
  const map = new Map<
    string,
    {
      total: number;
      onTrack: number;
      lowRisk: number;
      mediumRisk: number;
      highRisk: number;
      activeBacklogs: number;
      clearedBacklogs: number;
    }
  >();

  for (const s of students) {
    const entry = map.get(s.dept) ?? {
      total: 0,
      onTrack: 0,
      lowRisk: 0,
      mediumRisk: 0,
      highRisk: 0,
      activeBacklogs: 0,
      clearedBacklogs: 0,
    };
    entry.total++;
    if (s.risk === "ON_TRACK") entry.onTrack++;
    else if (s.risk === "LOW_RISK") entry.lowRisk++;
    else if (s.risk === "MEDIUM_RISK") entry.mediumRisk++;
    else entry.highRisk++;
    entry.activeBacklogs += s.backlogs;
    entry.clearedBacklogs += s.cleared;
    map.set(s.dept, entry);
  }

  return Array.from(map.entries())
    .map(([dept, st]) => ({
      dept,
      total: st.total,
      onTrackPct: Number(((100 * st.onTrack) / st.total).toFixed(1)),
      lowRiskPct: Number(((100 * st.lowRisk) / st.total).toFixed(1)),
      mediumRiskPct: Number(((100 * st.mediumRisk) / st.total).toFixed(1)),
      highRiskPct: Number(((100 * st.highRisk) / st.total).toFixed(1)),
      activeBacklogs: st.activeBacklogs,
      clearedBacklogs: st.clearedBacklogs,
    }))
    .sort((a, b) => b.onTrackPct - a.onTrackPct);
}
