import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import react from "@vitejs/plugin-react";
import { defineConfig, type Connect } from "vite";

const PROJECT_ROOT = path.resolve(__dirname, "..");
const EXPORTS_DIR = path.join(PROJECT_ROOT, "data", "mart_exports");
const LOGS_DIR = path.join(PROJECT_ROOT, "etl", "logs");
const ARTIFACTS_DIR = path.join(PROJECT_ROOT, "ml", "artifacts");

function parseCsvRows(csvText: string): Record<string, string>[] {
  const lines = csvText.replace(/\r\n/g, "\n").split("\n").filter((ln) => ln.length > 0);
  if (lines.length === 0) return [];

  const splitRow = (line: string): string[] => {
    const cols: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cols.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    cols.push(cur);
    return cols;
  };

  const headers = splitRow(lines[0]).map((h) => h.trim());
  const out: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = splitRow(lines[i]);
    const rec: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      rec[headers[j]] = (values[j] ?? "").trim();
    }
    out.push(rec);
  }
  return out;
}

function cleanIndustry(val: string | undefined): string {
  const raw = (val ?? "").trim();
  if (!raw || ["null", "none", "nan", "n/a"].includes(raw.toLowerCase())) {
    return "Unmapped / Pending Audit";
  }
  return raw;
}

function num(val: string | number | undefined, fallback = 0): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  const parsed = Number.parseFloat((val ?? "").trim());
  return Number.isFinite(parsed) ? parsed : fallback;
}

function pearsonR(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i];
    sy += ys[i];
  }
  const mx = sx / n;
  const my = sy / n;
  let numSum = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    numSum += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom > 0 ? Number((numSum / denom).toFixed(4)) : 0;
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Number(sorted[mid].toFixed(2));
  return Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(2));
}

let cachedMlSpec: unknown = null;

function loadLiveMlSpec(): unknown {
  if (cachedMlSpec) return cachedMlSpec;
  const metricsPath = path.join(ARTIFACTS_DIR, "model_metrics.json");
  const bundlePath = path.join(ARTIFACTS_DIR, "placement_risk_bundle.joblib");
  const metrics = fs.existsSync(metricsPath)
    ? JSON.parse(fs.readFileSync(metricsPath, "utf-8"))
    : {};

  const pyCandidates = [
    path.join(PROJECT_ROOT, ".venv", "bin", "python"),
    "python3",
  ];
  if (fs.existsSync(bundlePath)) {
    const script = `
import json, joblib, numpy as np
b = joblib.load(${JSON.stringify(bundlePath)})
def dump_pipe(pipe):
    pre = pipe.named_steps["preprocessor"]
    mdl = pipe.named_steps["model"]
    num_t = pre.named_transformers_["num"]
    cat_t = pre.named_transformers_["cat"].named_steps["ohe"]
    return {
        "num_medians": [float(x) for x in num_t.named_steps["imputer"].statistics_],
        "num_means": [float(x) for x in num_t.named_steps["scaler"].mean_],
        "num_scales": [float(x) for x in num_t.named_steps["scaler"].scale_],
        "categories": [list(c) for c in cat_t.categories_],
        "intercept": float(np.ravel(mdl.intercept_)[0]),
        "coefs": [float(x) for x in np.ravel(mdl.coef_)],
    }
print(json.dumps({"clf": dump_pipe(b["placement_classifier"]), "reg": dump_pipe(b["ctc_regressor"]), "meta": b["metadata"]}))
`;
    for (const pyBin of pyCandidates) {
      if (pyBin.startsWith("/") && !fs.existsSync(pyBin)) continue;
      try {
        const rawOut = execFileSync(pyBin, ["-c", script], {
          cwd: PROJECT_ROOT,
          encoding: "utf-8",
          timeout: 15000,
        });
        const parsed = JSON.parse(rawOut.trim());
        if (parsed?.meta) {
          parsed.meta = {
            ...parsed.meta,
            departments: (parsed.meta.departments ?? []).filter((d: string) => d !== "MBA"),
            programs: (parsed.meta.programs ?? []).filter((p: string) => p !== "MBA"),
          };
        }
        cachedMlSpec = { ...parsed, metrics };
        return cachedMlSpec;
      } catch {
        // Try next candidate cleanly
      }
    }
  }
  return null;
}

function buildExecutiveBundle() {
  const studentsRaw = parseCsvRows(
    fs.readFileSync(path.join(EXPORTS_DIR, "mart_student_360.csv"), "utf-8")
  );

  // Aggregate Department x Program metrics live from mart_student_360.csv
  const cohortMap = new Map<
    string,
    {
      department_code: string;
      department_name: string;
      school_name: string;
      program_code: string;
      total: number;
      cgpaSum: number;
      attSum: number;
      backlogCnt: number;
      outlierCnt: number;
      cycleCnt: number;
      placedCnt: number;
      ctcSum: number;
      maxCtc: number;
    }
  >();

  const sectorMap = new Map<string, { placed: number; ctcSum: number; maxCtc: number }>();
  const triageStudents = [];
  const visualStudents = [];
  let unmappedSectorCount = 0;

  let strugglePreset = null;
  let warningPreset = null;
  let unmappedPreset = null;
  let starPreset = null;

  let totalStudents = 0;
  let cgpaSum = 0;
  let attSum = 0;
  let below75Att = 0;
  let activeBacklogStudents = 0;
  let atRiskStudents = 0;
  let highRiskStudents = 0;
  let validOutlierStudents = 0;
  let placementCycleStudents = 0;
  let placedStudents = 0;
  const placedCtcs: number[] = [];
  let maxCtcGlobal = 0;
  const studentAttList: number[] = [];
  const studentCgpaList: number[] = [];

  for (const row of studentsRaw) {
    const deptCode = row.department_code;
    const progCode = row.program_code;
    if (deptCode === "MBA" || progCode === "MBA") {
      continue;
    }
    const cohortKey = `${deptCode}::${progCode}`;
    const cgpa = num(row.current_cgpa);
    const att = num(row.overall_attendance_pct);
    const activeBl = Math.round(num(row.active_backlogs));
    const clearedBl = Math.round(num(row.cleared_backlogs));
    const outlierFlag = row.outlier_flag.toLowerCase() === "true";
    const isPlaced = row.placement_status === "PLACED";
    const inCycle = row.placement_status !== "NOT_IN_PLACEMENT_CYCLE";
    const ctc = num(row.accepted_ctc_lpa);
    const highCtc = num(row.highest_ctc_lpa);
    const cleanSec = isPlaced ? cleanIndustry(row.accepted_industry) : row.placement_status;

    totalStudents++;
    cgpaSum += cgpa;
    attSum += att;
    studentAttList.push(att);
    studentCgpaList.push(cgpa);
    if (att < 75.0) below75Att++;
    if (activeBl > 0) activeBacklogStudents++;
    if (row.at_risk_flag.toLowerCase() === "true") atRiskStudents++;
    if (row.risk_tier === "HIGH_RISK") highRiskStudents++;
    if (outlierFlag) validOutlierStudents++;
    if (inCycle) placementCycleStudents++;
    if (isPlaced) {
      placedStudents++;
      placedCtcs.push(ctc);
      maxCtcGlobal = Math.max(maxCtcGlobal, highCtc || ctc);
    }

    if (isPlaced) {
      if (cleanSec === "Unmapped / Pending Audit") {
        unmappedSectorCount++;
      }
      const sEntry = sectorMap.get(cleanSec) ?? { placed: 0, ctcSum: 0, maxCtc: 0 };
      sEntry.placed++;
      sEntry.ctcSum += ctc;
      sEntry.maxCtc = Math.max(sEntry.maxCtc, highCtc || ctc);
      sectorMap.set(cleanSec, sEntry);
    }

    const cEntry = cohortMap.get(cohortKey) ?? {
      department_code: deptCode,
      department_name: row.department_name,
      school_name: row.school_name,
      program_code: progCode,
      total: 0,
      cgpaSum: 0,
      attSum: 0,
      backlogCnt: 0,
      outlierCnt: 0,
      cycleCnt: 0,
      placedCnt: 0,
      ctcSum: 0,
      maxCtc: 0,
    };
    cEntry.total++;
    cEntry.cgpaSum += cgpa;
    cEntry.attSum += att;
    if (activeBl > 0) cEntry.backlogCnt++;
    if (outlierFlag) cEntry.outlierCnt++;
    if (inCycle) cEntry.cycleCnt++;
    if (isPlaced) {
      cEntry.placedCnt++;
      cEntry.ctcSum += ctc;
      cEntry.maxCtc = Math.max(cEntry.maxCtc, highCtc || ctc);
    }
    cohortMap.set(cohortKey, cEntry);

    const formatted = {
      student_id: row.student_id,
      full_name: row.full_name,
      department_code: deptCode,
      program_code: progCode,
      batch_year: Math.round(num(row.batch_year)),
      admission_type: row.admission_type,
      entry_exam_percentile: num(row.entry_exam_percentile),
      scholarship_flag: row.scholarship_flag.toLowerCase() === "true",
      current_cgpa: cgpa,
      overall_attendance_pct: att,
      active_backlogs: activeBl,
      cleared_backlogs: clearedBl,
      placement_status: row.placement_status,
      accepted_industry: cleanSec,
      accepted_ctc_lpa: ctc,
      package_tier: row.package_tier,
      risk_tier: row.risk_tier,
      risk_reasons: row.risk_reasons,
      outlier_flag: outlierFlag,
      outlier_tier: row.outlier_tier || "NORMAL",
    };

    visualStudents.push({
      id: row.student_id,
      dept: deptCode,
      school: row.school_name,
      prog: progCode,
      batch: Math.round(num(row.batch_year)),
      grad: Math.round(num(row.graduation_year)),
      cgpa: Number(cgpa.toFixed(2)),
      marks: Number(num(row.avg_marks).toFixed(2)),
      att: Number(att.toFixed(2)),
      backlogs: activeBl,
      cleared: clearedBl,
      status: row.placement_status,
      ctc: Number(ctc.toFixed(2)),
      tier: row.package_tier,
      risk: row.risk_tier,
    });

    if (outlierFlag || (isPlaced && cleanSec === "Unmapped / Pending Audit")) {
      triageStudents.push(formatted);
    }

    if (!strugglePreset && formatted.outlier_tier === "CRITICAL_STRUGGLE_OUTLIER" && activeBl >= 2) {
      strugglePreset = formatted;
    }
    if (!warningPreset && formatted.risk_tier === "MEDIUM_RISK" && activeBl === 1 && att >= 65 && att < 75) {
      warningPreset = formatted;
    }
    if (!unmappedPreset && isPlaced && cleanSec === "Unmapped / Pending Audit") {
      unmappedPreset = formatted;
    }
    if (!starPreset && formatted.outlier_tier === "ELITE_STAR_AND_CTC") {
      starPreset = formatted;
    }
  }

  const cohorts = Array.from(cohortMap.values())
    .map((c) => ({
      cohort_id: `${c.department_code} · ${c.program_code}`,
      department_code: c.department_code,
      department_name: c.department_name,
      school_name: c.school_name,
      program_code: c.program_code,
      total_students: c.total,
      avg_cgpa: Number((c.cgpaSum / c.total).toFixed(2)),
      avg_attendance_pct: Number((c.attSum / c.total).toFixed(2)),
      active_backlog_pct: Number(((100 * c.backlogCnt) / c.total).toFixed(2)),
      placement_cycle_students: c.cycleCnt,
      placed_students: c.placedCnt,
      placement_rate_pct: c.cycleCnt > 0 ? Number(((100 * c.placedCnt) / c.cycleCnt).toFixed(2)) : 0,
      avg_accepted_ctc_lpa: c.placedCnt > 0 ? Number((c.ctcSum / c.placedCnt).toFixed(2)) : 0,
      max_ctc_lpa: Number(c.maxCtc.toFixed(2)),
      outlier_students: c.outlierCnt,
    }))
    .sort((a, b) => b.avg_cgpa - a.avg_cgpa);

  const cgpas = cohorts.map((c) => c.avg_cgpa);

  const semTrendsPath = path.join(EXPORTS_DIR, "mart_semester_trends.csv");
  const semesterTrends = fs.existsSync(semTrendsPath)
    ? parseCsvRows(fs.readFileSync(semTrendsPath, "utf-8"))
        .filter((r) => r.department_code !== "MBA" && r.program_code !== "MBA")
        .map((r) => ({
          department_code: r.department_code,
          program_code: r.program_code,
          batch_year: Math.round(num(r.batch_year)),
          academic_year: r.academic_year,
          semester_no: Math.round(num(r.semester_no)),
          enrolled_students: Math.round(num(r.enrolled_students)),
          avg_sgpa: num(r.avg_sgpa),
          avg_cgpa: num(r.avg_cgpa),
          avg_total_marks: num(r.avg_total_marks),
          pass_rate_pct: num(r.pass_rate_pct),
          backlog_rate_pct: num(r.backlog_rate_pct),
          avg_attendance_pct: num(r.avg_attendance_pct),
        }))
    : [];

  const coursePerfPath = path.join(EXPORTS_DIR, "mart_course_performance.csv");
  const coursePoints = fs.existsSync(coursePerfPath)
    ? parseCsvRows(fs.readFileSync(coursePerfPath, "utf-8"))
        .filter((r) => r.department_code !== "MBA")
        .map((r) => ({
          course_code: r.course_code,
          course_name: r.course_name,
          department_code: r.department_code,
          semester_offered: Math.round(num(r.semester_offered)),
          course_type: r.course_type,
          total_attempts: Math.round(num(r.total_attempts)),
          avg_internal_marks: num(r.avg_internal_marks),
          avg_external_marks: num(r.avg_external_marks),
          avg_total_marks: num(r.avg_total_marks),
          backlog_rate_pct: num(r.backlog_rate_pct),
          avg_course_attendance_pct: num(r.avg_course_attendance_pct),
        }))
    : [];

  const kpis = {
    total_students: totalStudents,
    avg_cgpa: totalStudents > 0 ? Number((cgpaSum / totalStudents).toFixed(2)) : 0,
    avg_attendance_pct: totalStudents > 0 ? Number((attSum / totalStudents).toFixed(2)) : 0,
    students_below_75_att: below75Att,
    students_with_active_backlogs: activeBacklogStudents,
    at_risk_students: atRiskStudents,
    high_risk_students: highRiskStudents,
    valid_outlier_students: validOutlierStudents,
    placement_cycle_students: placementCycleStudents,
    placed_students: placedStudents,
    overall_placement_rate_pct:
      placementCycleStudents > 0
        ? Number(((100 * placedStudents) / placementCycleStudents).toFixed(2))
        : 0,
    avg_accepted_ctc_lpa:
      placedCtcs.length > 0
        ? Number((placedCtcs.reduce((s, v) => s + v, 0) / placedCtcs.length).toFixed(2))
        : 0,
    median_accepted_ctc_lpa: medianOf(placedCtcs),
    max_ctc_lpa: Number(maxCtcGlobal.toFixed(2)),
    corr_student_att_vs_cgpa: pearsonR(studentAttList, studentCgpaList),
    corr_course_att_vs_marks: pearsonR(
      coursePoints.map((c) => c.avg_course_attendance_pct),
      coursePoints.map((c) => c.avg_total_marks)
    ),
    cgpa_spread_min: cgpas.length > 0 ? Number(Math.min(...cgpas).toFixed(2)) : 0,
    cgpa_spread_max: cgpas.length > 0 ? Number(Math.max(...cgpas).toFixed(2)) : 0,
  };

  const sectors = Array.from(sectorMap.entries())
    .map(([industry_sector, stats]) => ({
      industry_sector,
      placed_students: stats.placed,
      avg_ctc_lpa: Number((stats.ctcSum / Math.max(stats.placed, 1)).toFixed(2)),
      max_ctc_lpa: Number(stats.maxCtc.toFixed(2)),
    }))
    .sort((a, b) => b.placed_students - a.placed_students);

  // Latest ETL audit log
  const auditFiles = fs
    .readdirSync(LOGS_DIR)
    .filter((f) => f.startsWith("etl_audit_") && f.endsWith(".json"))
    .sort();
  const auditJson =
    auditFiles.length > 0
      ? JSON.parse(fs.readFileSync(path.join(LOGS_DIR, auditFiles[auditFiles.length - 1]), "utf-8"))
      : {};
  const recon = (auditJson.reconciliation ?? []) as Array<{
    entity: string;
    raw_rows: number;
    curated_rows: number;
    quarantine_rows: number;
    delta: number;
  }>;
  const ruleMap = new Map<string, number>();
  for (const item of auditJson.quarantine_breakdown ?? []) {
    ruleMap.set(item.dq_rule_code, (ruleMap.get(item.dq_rule_code) ?? 0) + Number(item.count));
  }

  const presets = [
    strugglePreset && {
      id: "critical",
      label: "Critical Struggle",
      subtitle: `${strugglePreset.student_id} · ${strugglePreset.department_code}`,
      student: strugglePreset,
    },
    warningPreset && {
      id: "warning",
      label: "Borderline Warning",
      subtitle: `${warningPreset.student_id} · ${warningPreset.department_code}`,
      student: warningPreset,
    },
    unmappedPreset && {
      id: "unmapped",
      label: "Unmapped Sector Anomaly",
      subtitle: `${unmappedPreset.student_id} · ${unmappedPreset.department_code}`,
      student: unmappedPreset,
    },
    starPreset && {
      id: "star",
      label: "Elite Super-Dream",
      subtitle: `${starPreset.student_id} · ${starPreset.department_code}`,
      student: starPreset,
    },
  ].filter(Boolean);

  return {
    generated_at: new Date().toISOString(),
    kpis,
    cohorts,
    sectors,
    triage_students: triageStudents,
    unmapped_sector_count: unmappedSectorCount,
    audit: {
      ingestion_date: auditJson.ingestion_date ?? "N/A",
      all_reconciled: Boolean(auditJson.all_reconciled),
      tot_raw: recon.reduce((s, r) => s + r.raw_rows, 0),
      tot_curated: recon.reduce((s, r) => s + r.curated_rows, 0),
      tot_quarantined: recon.reduce((s, r) => s + r.quarantine_rows, 0),
      tot_delta: recon.reduce((s, r) => s + r.delta, 0),
      reconciliation: recon,
      quarantine_by_rule: Array.from(ruleMap.entries())
        .map(([rule_code, count]) => ({ rule_code, count }))
        .sort((a, b) => b.count - a.count),
    },
    ml_spec: loadLiveMlSpec(),
    presets,
    visual_students: visualStudents,
    semester_trends: semesterTrends,
    course_points: coursePoints,
  };
}

function attachMartMiddleware(middlewares: Connect.Server) {
  middlewares.use("/api/executive-bundle.json", (_req: IncomingMessage, res: ServerResponse) => {
    try {
      const payload = buildExecutiveBundle();
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(payload));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: String(err) }));
    }
  });
}

export default defineConfig(({ command }) => ({
  base: command === "build" ? "./" : "/",
  root: __dirname,
  plugins: [
    react(),
    {
      name: "mart-exports-bridge",
      configureServer(server) {
        attachMartMiddleware(server.middlewares);
      },
      configurePreviewServer(server) {
        attachMartMiddleware(server.middlewares);
      },
      generateBundle() {
        const payload = buildExecutiveBundle();
        this.emitFile({
          type: "asset",
          fileName: "api/executive-bundle.json",
          source: JSON.stringify(payload),
        });
      },
    },
  ],
  server: {
    host: "localhost",
    port: 5175,
    strictPort: false,
  },
}));
