export interface ExecutiveKpis {
  total_students: number;
  avg_cgpa: number;
  avg_attendance_pct: number;
  students_below_75_att: number;
  students_with_active_backlogs: number;
  at_risk_students: number;
  high_risk_students: number;
  valid_outlier_students: number;
  placement_cycle_students: number;
  placed_students: number;
  overall_placement_rate_pct: number;
  avg_accepted_ctc_lpa: number;
  median_accepted_ctc_lpa: number;
  max_ctc_lpa: number;
  corr_student_att_vs_cgpa: number;
  corr_course_att_vs_marks: number;
  cgpa_spread_min: number;
  cgpa_spread_max: number;
}

export interface CohortMetricRow {
  cohort_id: string;
  department_code: string;
  department_name: string;
  school_name: string;
  program_code: string;
  total_students: number;
  avg_cgpa: number;
  avg_attendance_pct: number;
  active_backlog_pct: number;
  placement_cycle_students: number;
  placed_students: number;
  placement_rate_pct: number;
  avg_accepted_ctc_lpa: number;
  max_ctc_lpa: number;
  outlier_students: number;
}

export interface SectorSummaryRow {
  industry_sector: string;
  placed_students: number;
  avg_ctc_lpa: number;
  max_ctc_lpa: number;
}

export interface TriageStudentRow {
  student_id: string;
  full_name: string;
  department_code: string;
  program_code: string;
  batch_year: number;
  admission_type: string;
  entry_exam_percentile: number;
  scholarship_flag: boolean;
  current_cgpa: number;
  overall_attendance_pct: number;
  active_backlogs: number;
  cleared_backlogs: number;
  placement_status: string;
  accepted_industry: string;
  accepted_ctc_lpa: number;
  package_tier: string;
  risk_tier: string;
  risk_reasons: string;
  outlier_flag: boolean;
  outlier_tier: string;
}

export interface AuditEntityRow {
  entity: string;
  raw_rows: number;
  curated_rows: number;
  quarantine_rows: number;
  delta: number;
}

export interface QuarantineRuleRow {
  rule_code: string;
  count: number;
}

export interface LinearPipeSpec {
  num_medians: number[];
  num_means: number[];
  num_scales: number[];
  categories: string[][];
  intercept: number;
  coefs: number[];
}

export interface MlModelBundleSpec {
  clf: LinearPipeSpec;
  reg: LinearPipeSpec;
  meta: {
    departments: string[];
    programs: string[];
    admission_types: string[];
  };
  metrics: {
    placement_classifier?: {
      roc_auc?: number;
      accuracy?: number;
      f1_score?: number;
    };
    ctc_regressor?: {
      mae_lpa?: number;
      r2_score?: number;
    };
  };
}

export interface SimulatorPreset {
  id: string;
  label: string;
  subtitle: string;
  student: TriageStudentRow;
}

export interface VisualStudentPoint {
  id: string;
  dept: string;
  school: string;
  prog: string;
  batch: number;
  grad: number;
  cgpa: number;
  marks: number;
  att: number;
  backlogs: number;
  cleared: number;
  status: string;
  ctc: number;
  tier: string;
  risk: string;
}

export interface SemesterTrendPoint {
  department_code: string;
  program_code: string;
  batch_year: number;
  academic_year: string;
  semester_no: number;
  enrolled_students: number;
  avg_sgpa: number;
  avg_cgpa: number;
  avg_total_marks: number;
  pass_rate_pct: number;
  backlog_rate_pct: number;
  avg_attendance_pct: number;
}

export interface CoursePoint {
  course_code: string;
  course_name: string;
  department_code: string;
  semester_offered: number;
  course_type: string;
  total_attempts: number;
  avg_internal_marks: number;
  avg_external_marks: number;
  avg_total_marks: number;
  backlog_rate_pct: number;
  avg_course_attendance_pct: number;
}

export interface ExecutiveBundle {
  generated_at: string;
  kpis: ExecutiveKpis;
  cohorts: CohortMetricRow[];
  sectors: SectorSummaryRow[];
  triage_students: TriageStudentRow[];
  unmapped_sector_count: number;
  audit: {
    ingestion_date: string;
    all_reconciled: boolean;
    tot_raw: number;
    tot_curated: number;
    tot_quarantined: number;
    tot_delta: number;
    reconciliation: AuditEntityRow[];
    quarantine_by_rule: QuarantineRuleRow[];
  };
  ml_spec: MlModelBundleSpec | null;
  presets: SimulatorPreset[];
  visual_students: VisualStudentPoint[];
  semester_trends: SemesterTrendPoint[];
  course_points: CoursePoint[];
}
