import type { LinearPipeSpec, MlModelBundleSpec } from "../types";

const FALLBACK_ML_SPEC: MlModelBundleSpec = {
  clf: {
    num_medians: [7.93, 78.92, 0, 0, 82.145, 0],
    num_means: [7.648146, 77.176889, 0.571359, 0.79622, 82.012628, 0.141023],
    num_scales: [1.222638, 13.920576, 1.680771, 2.320024, 9.072298, 0.348045],
    categories: [
      ["AI_DS", "CIVIL", "CSE", "ECE", "EEE", "IT", "MBA", "MECH"],
      ["BTECH", "MBA", "MTECH"],
      ["COUNSELING", "LATERAL", "MANAGEMENT", "MERIT"],
    ],
    intercept: 0.407943,
    coefs: [
      0.787062, 0.626133, -1.517235, 0.132737, -0.007435, -0.008462,
      0.425383, -0.548061, 0.615446, -0.02805, -0.264358, 0.273559, 0.270407, -0.383889,
      -0.007141, 0.270407, 0.097171,
      0.082741, 0.169459, 0.083205, 0.025033,
    ],
  },
  reg: {
    num_medians: [8.27, 83.35, 0, 0, 83.35, 0],
    num_means: [8.125606, 82.4785, 0.030217, 0.099893, 83.183893, 0.170281],
    num_scales: [0.732333, 9.883624, 0.208623, 0.57589, 8.87479, 0.375879],
    categories: [
      ["AI_DS", "CIVIL", "CSE", "ECE", "EEE", "IT", "MBA", "MECH"],
      ["BTECH", "MBA", "MTECH"],
      ["COUNSELING", "LATERAL", "MANAGEMENT", "MERIT"],
    ],
    intercept: 11.129032,
    coefs: [
      2.114121, 0.1468, 0.195385, 0.046455, -0.481478, 0.060945,
      3.208146, -1.98434, 2.232502, -1.179574, -1.464256, 0.377051, 0.842361, -2.031889,
      -0.148376, 0.842361, -0.693984,
      -0.026936, -0.180434, 0.131968, 0.075402,
    ],
  },
  meta: {
    departments: ["AI_DS", "CIVIL", "CSE", "ECE", "EEE", "IT", "MECH"],
    programs: ["BTECH", "MTECH"],
    admission_types: ["COUNSELING", "LATERAL", "MANAGEMENT", "MERIT"],
  },
  metrics: {
    placement_classifier: { roc_auc: 0.8822, accuracy: 0.8246, f1_score: 0.8801 },
    ctc_regressor: { mae_lpa: 1.733, r2_score: 0.5996 },
  },
};

export interface SimulatorInput {
  department_code: string;
  program_code: string;
  admission_type: string;
  current_cgpa: number;
  overall_attendance_pct: number;
  active_backlogs: number;
  cleared_backlogs: number;
  entry_exam_percentile: number;
  scholarship_flag: boolean;
}

export interface FeatureImpact {
  feature: string;
  impact: number;
}

export interface SimulationOutcome {
  placement_prob_pct: number;
  expected_ctc_lpa: number;
  risk_tier: "HIGH_RISK" | "MEDIUM_RISK" | "LOW_RISK" | "ON_TRACK";
  risk_reasons: string[];
  drivers: FeatureImpact[];
}

const NUMERIC_NAMES = [
  "Current CGPA",
  "Attendance %",
  "Active Backlogs",
  "Cleared Backlogs",
  "Entry Percentile",
  "Merit Scholarship",
];

function evaluatePipe(pipe: LinearPipeSpec, input: SimulatorInput): { rawScore: number; drivers: FeatureImpact[] } {
  const numVals = [
    input.current_cgpa,
    input.overall_attendance_pct,
    input.active_backlogs,
    input.cleared_backlogs,
    input.entry_exam_percentile,
    input.scholarship_flag ? 1 : 0,
  ];
  const catVals = [input.department_code, input.program_code, input.admission_type];
  const catLabels = ["Dept", "Program", "Admission"];

  let score = pipe.intercept;
  const drivers: FeatureImpact[] = [];
  let coefIdx = 0;

  for (let i = 0; i < NUMERIC_NAMES.length; i++) {
    const val = Number.isFinite(numVals[i]) ? numVals[i] : pipe.num_medians[i];
    const scaled = (val - pipe.num_means[i]) / (pipe.num_scales[i] || 1);
    const contrib = scaled * pipe.coefs[coefIdx];
    score += contrib;
    if (Math.abs(contrib) > 0.005) {
      drivers.push({ feature: NUMERIC_NAMES[i], impact: Number(contrib.toFixed(4)) });
    }
    coefIdx++;
  }

  for (let c = 0; c < pipe.categories.length; c++) {
    const cats = pipe.categories[c];
    for (let k = 0; k < cats.length; k++) {
      const isActive = catVals[c] === cats[k] ? 1 : 0;
      const contrib = isActive * pipe.coefs[coefIdx];
      score += contrib;
      if (isActive === 1 && Math.abs(contrib) > 0.001) {
        drivers.push({ feature: `${catLabels[c]}: ${cats[k]}`, impact: Number(contrib.toFixed(4)) });
      }
      coefIdx++;
    }
  }

  drivers.sort((a, b) => a.impact - b.impact);
  return { rawScore: score, drivers };
}

export function computeRuleRisk(cgpa: number, attendancePct: number, activeBacklogs: number): {
  tier: "HIGH_RISK" | "MEDIUM_RISK" | "LOW_RISK" | "ON_TRACK";
  reasons: string[];
} {
  const reasons: string[] = [];
  if (attendancePct < 65) reasons.push("ATTENDANCE < 65%");
  else if (attendancePct < 75) reasons.push("ATTENDANCE 65–75%");
  if (cgpa < 5.5) reasons.push("CGPA < 5.5");
  else if (cgpa < 6.5) reasons.push("CGPA 5.5–6.5");
  if (activeBacklogs > 0) reasons.push(`ACTIVE_BACKLOGS = ${activeBacklogs}`);

  let tier: "HIGH_RISK" | "MEDIUM_RISK" | "LOW_RISK" | "ON_TRACK";
  if (attendancePct < 65 || cgpa < 5.5 || activeBacklogs >= 2) {
    tier = "HIGH_RISK";
  } else if (attendancePct < 75 || cgpa < 6.5 || activeBacklogs === 1) {
    tier = "MEDIUM_RISK";
  } else if (attendancePct < 80 || cgpa < 7.0) {
    tier = "LOW_RISK";
  } else {
    tier = "ON_TRACK";
  }
  return { tier, reasons: reasons.length > 0 ? reasons : ["NONE"] };
}

export function simulateOutcome(mlSpec: MlModelBundleSpec | null, input: SimulatorInput): SimulationOutcome {
  const spec = mlSpec?.clf && mlSpec?.reg ? mlSpec : FALLBACK_ML_SPEC;
  const clfRes = evaluatePipe(spec.clf, input);
  const prob = 100 / (1 + Math.exp(-clfRes.rawScore));
  const regRes = evaluatePipe(spec.reg, input);
  const ctc = Math.max(3.2, regRes.rawScore);
  const risk = computeRuleRisk(input.current_cgpa, input.overall_attendance_pct, input.active_backlogs);

  return {
    placement_prob_pct: Number(prob.toFixed(1)),
    expected_ctc_lpa: Number(ctc.toFixed(2)),
    risk_tier: risk.tier,
    risk_reasons: risk.reasons,
    drivers: clfRes.drivers,
  };
}
