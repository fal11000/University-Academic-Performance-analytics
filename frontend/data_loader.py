"""
Phase 4: Cached Data & Model Loader for Streamlit Dashboard.
Primary mode reads directly from data/mart_exports/ and etl/logs/ for sub-second UX.
Optional helper executes live read-only queries against HiveServer2 (univ_mart) via Beeline.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
import streamlit as st

PROJECT_ROOT = Path(__file__).resolve().parent.parent
EXPORTS_DIR = PROJECT_ROOT / "data" / "mart_exports"
LOGS_DIR = PROJECT_ROOT / "etl" / "logs"
ARTIFACTS_DIR = PROJECT_ROOT / "ml" / "artifacts"


def _normalize_bool_col(series: pd.Series) -> pd.Series:
    return series.astype(str).str.strip().str.lower().eq("true")


def _fill_unmapped_label(series: pd.Series, fallback: str = "Unmapped / Pending Audit") -> pd.Series:
    """Replace NaN/blank/'NULL' strings with a clean human-readable audit label."""
    cleaned = series.fillna("").astype(str).str.strip()
    is_missing = cleaned.eq("") | cleaned.str.lower().isin(["null", "none", "nan", "n/a"])
    return cleaned.where(~is_missing, fallback)


@st.cache_data(ttl=300)
def load_mart_datasets() -> dict[str, pd.DataFrame]:
    """Load exported Gold mart CSV tables with normalized types."""
    students = pd.read_csv(EXPORTS_DIR / "mart_student_360.csv")
    for bool_col in ("scholarship_flag", "at_risk_flag", "outlier_flag"):
        if bool_col in students.columns:
            students[bool_col] = _normalize_bool_col(students[bool_col])
    if "accepted_industry" in students.columns:
        placed_mask = students["placement_status"].astype(str).str.upper().eq("PLACED")
        students.loc[placed_mask, "accepted_industry"] = _fill_unmapped_label(
            students.loc[placed_mask, "accepted_industry"]
        )
    for num_col in (
        "current_cgpa",
        "latest_sgpa",
        "avg_marks",
        "overall_attendance_pct",
        "active_backlogs",
        "cleared_backlogs",
        "accepted_ctc_lpa",
        "highest_ctc_lpa",
        "entry_exam_percentile",
    ):
        if num_col in students.columns:
            students[num_col] = pd.to_numeric(students[num_col], errors="coerce")

    place_sectors = pd.read_csv(EXPORTS_DIR / "placement_sector_distribution.csv")
    if "industry_sector" in place_sectors.columns:
        place_sectors["industry_sector"] = _fill_unmapped_label(place_sectors["industry_sector"])

    return {
        "students": students,
        "dept_batch": pd.read_csv(EXPORTS_DIR / "mart_dept_batch_kpis.csv"),
        "courses": pd.read_csv(EXPORTS_DIR / "mart_course_performance.csv"),
        "trends": pd.read_csv(EXPORTS_DIR / "mart_semester_trends.csv"),
        "att_brackets": pd.read_csv(EXPORTS_DIR / "attendance_bracket_outcomes.csv"),
        "place_tiers": pd.read_csv(EXPORTS_DIR / "placement_outcomes_by_tier.csv"),
        "place_sectors": place_sectors,
        "place_acad_bands": pd.read_csv(EXPORTS_DIR / "placement_by_academic_band.csv"),
        "at_risk": pd.read_csv(EXPORTS_DIR / "at_risk_students.csv"),
    }


@st.cache_data(ttl=300)
def load_executive_and_audit_logs() -> dict[str, Any]:
    """Load university executive KPIs, latest Phase 2 ETL audit, and Phase 3 summary."""
    exec_kpis = json.loads((EXPORTS_DIR / "university_executive_kpis.json").read_text(encoding="utf-8"))

    audit_files = sorted(LOGS_DIR.glob("etl_audit_*.json"), reverse=True)
    etl_audit = json.loads(audit_files[0].read_text(encoding="utf-8")) if audit_files else {}

    phase3_summary_path = LOGS_DIR / "phase3_analytics_summary.json"
    phase3_summary = (
        json.loads(phase3_summary_path.read_text(encoding="utf-8"))
        if phase3_summary_path.exists()
        else {}
    )
    return {
        "exec_kpis": exec_kpis,
        "etl_audit": etl_audit,
        "phase3_summary": phase3_summary,
    }


@st.cache_resource
def load_ml_bundle() -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Load pre-trained placement/CTC model bundle and evaluation metrics."""
    bundle_path = ARTIFACTS_DIR / "placement_risk_bundle.joblib"
    metrics_path = ARTIFACTS_DIR / "model_metrics.json"
    if not bundle_path.exists():
        return None, None
    bundle = joblib.load(bundle_path)
    metrics = json.loads(metrics_path.read_text(encoding="utf-8")) if metrics_path.exists() else {}
    return bundle, metrics


def run_live_hive_query(sql_query: str, container: str = "univ-hiveserver2") -> pd.DataFrame:
    """Optional live query runner against univ_mart on HiveServer2 via Beeline."""
    clean_sql = sql_query.strip()
    if not clean_sql.endswith(";"):
        clean_sql += ";"
    clean_sql += "\n"

    subprocess.run(
        ["docker", "exec", "-i", container, "bash", "-c", "cat > /tmp/_ui_query.hql"],
        input=clean_sql.encode("utf-8"),
        capture_output=True,
        check=True,
    )
    proc = subprocess.run(
        [
            "docker", "exec", "-e", "HADOOP_CLIENT_OPTS=-Xmx256m", container,
            "beeline", "-u", "jdbc:hive2://localhost:10000/univ_mart", "-n", "hive",
            "--silent=true", "--outputformat=tsv2", "-f", "/tmp/_ui_query.hql",
        ],
        capture_output=True,
        check=True,
    )
    lines = [line for line in proc.stdout.decode("utf-8", errors="replace").splitlines() if line.strip()]
    if not lines:
        return pd.DataFrame()
    headers = [col.split(".", 1)[-1] for col in lines[0].split("\t")]
    rows = [line.split("\t") for line in lines[1:]]
    return pd.DataFrame(rows, columns=headers)
