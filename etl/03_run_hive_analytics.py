#!/usr/bin/env python3
"""
Phase 3: Gold-Layer Analytics Runner, Mart Verifier & Phase 4 Export Generator
1. Executes sql/hive/03_create_mart_views.sql against HiveServer2 via Beeline.
2. Verifies all univ_mart ORC tables and views exist and are non-empty.
3. Executes sql/hive/04_analytical_queries.sql and logs structured KPI results.
4. Exports clean CSV and JSON datasets to data/mart_exports/ for Phase 4 BI/ML/Frontend.
"""

from __future__ import annotations

import argparse
import csv
import json
import subprocess
from pathlib import Path
from typing import Any

MART_TABLES = [
    "mart_student_360",
    "mart_course_performance",
    "mart_semester_trends",
    "mart_dept_batch_kpis",
]

MART_VIEWS = [
    "vw_student_performance_summary",
    "vw_course_backlog_hotspots",
    "vw_attendance_bracket_outcomes",
    "vw_placement_outcomes_by_tier",
    "vw_at_risk_students",
]

EXPORT_QUERIES: dict[str, str] = {
    "mart_student_360.csv": "SELECT * FROM univ_mart.mart_student_360 ORDER BY student_key;",
    "mart_dept_batch_kpis.csv": (
        "SELECT * FROM univ_mart.mart_dept_batch_kpis "
        "ORDER BY department_code, batch_year, program_code;"
    ),
    "mart_course_performance.csv": (
        "SELECT * FROM univ_mart.mart_course_performance "
        "ORDER BY backlog_rate_pct DESC, course_id;"
    ),
    "mart_semester_trends.csv": (
        "SELECT * FROM univ_mart.mart_semester_trends "
        "ORDER BY department_code, program_code, academic_year, semester_no;"
    ),
    "attendance_bracket_outcomes.csv": (
        "SELECT * FROM univ_mart.vw_attendance_bracket_outcomes ORDER BY attendance_bracket;"
    ),
    "placement_outcomes_by_tier.csv": (
        "SELECT * FROM univ_mart.vw_placement_outcomes_by_tier "
        "ORDER BY department_code, placement_year, placement_status, package_tier;"
    ),
    "placement_sector_distribution.csv": (
        "SELECT accepted_industry AS industry_sector, package_tier, COUNT(*) AS placed_students, "
        "CAST(ROUND(AVG(CAST(accepted_ctc_lpa AS DOUBLE)), 2) AS DECIMAL(6,2)) AS avg_ctc_lpa, "
        "CAST(ROUND(PERCENTILE_APPROX(CAST(accepted_ctc_lpa AS DOUBLE), 0.5), 2) AS DECIMAL(6,2)) AS median_ctc_lpa, "
        "CAST(MAX(accepted_ctc_lpa) AS DECIMAL(6,2)) AS max_ctc_lpa "
        "FROM univ_mart.mart_student_360 WHERE placement_status = 'PLACED' "
        "GROUP BY accepted_industry, package_tier ORDER BY placed_students DESC, avg_ctc_lpa DESC;"
    ),
    "placement_by_academic_band.csv": (
        "SELECT "
        "  CASE WHEN current_cgpa < 6.00 THEN '1. <6.00' "
        "       WHEN current_cgpa < 7.00 THEN '2. 6.00-6.99' "
        "       WHEN current_cgpa < 8.00 THEN '3. 7.00-7.99' ELSE '4. >=8.00' END AS cgpa_band, "
        "  CASE WHEN active_backlogs = 0 THEN '0 Backlogs' "
        "       WHEN active_backlogs = 1 THEN '1 Backlog' ELSE '2+ Backlogs' END AS backlog_bucket, "
        "  COUNT(*) AS total_students, "
        "  SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) AS placed_students, "
        "  CAST(ROUND(100.0 * SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2)) AS placement_rate_pct, "
        "  CAST(ROUND(AVG(CAST(overall_attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_attendance_pct, "
        "  CAST(ROUND(AVG(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END), 2) AS DECIMAL(6,2)) AS avg_ctc_lpa, "
        "  CAST(MAX(CASE WHEN placement_status = 'PLACED' THEN highest_ctc_lpa END) AS DECIMAL(6,2)) AS max_ctc_lpa "
        "FROM univ_mart.mart_student_360 "
        "WHERE placement_status != 'NOT_IN_PLACEMENT_CYCLE' "
        "GROUP BY "
        "  CASE WHEN current_cgpa < 6.00 THEN '1. <6.00' "
        "       WHEN current_cgpa < 7.00 THEN '2. 6.00-6.99' "
        "       WHEN current_cgpa < 8.00 THEN '3. 7.00-7.99' ELSE '4. >=8.00' END, "
        "  CASE WHEN active_backlogs = 0 THEN '0 Backlogs' "
        "       WHEN active_backlogs = 1 THEN '1 Backlog' ELSE '2+ Backlogs' END "
        "ORDER BY cgpa_band, backlog_bucket;"
    ),
    "at_risk_students.csv": (
        "SELECT * FROM univ_mart.vw_at_risk_students "
        "ORDER BY risk_tier, overall_attendance_pct ASC, current_cgpa ASC;"
    ),
}


def run_cmd(cmd: list[str], stdin_bytes: bytes | None = None) -> subprocess.CompletedProcess[bytes]:
    proc = subprocess.run(cmd, input=stdin_bytes, capture_output=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(
            f"Command failed (rc={proc.returncode}): {' '.join(cmd)}\n"
            f"STDOUT:\n{proc.stdout.decode('utf-8', errors='replace')[-1500:]}\n"
            f"STDERR:\n{proc.stderr.decode('utf-8', errors='replace')[-1500:]}"
        )
    return proc


def run_beeline_sql(sql_text: str, hiveserver2_container: str, database: str = "univ_mart") -> str:
    """Execute HiveQL via temp script inside container using low-memory Beeline client."""
    if not sql_text.endswith("\n"):
        sql_text += "\n"
    run_cmd(
        ["docker", "exec", "-i", hiveserver2_container, "bash", "-c", "cat > /tmp/_mart_exec.hql"],
        stdin_bytes=sql_text.encode("utf-8"),
    )
    cmd = [
        "docker", "exec", "-e", "HADOOP_CLIENT_OPTS=-Xmx256m", hiveserver2_container,
        "beeline", "-u", f"jdbc:hive2://localhost:10000/{database}", "-n", "hive",
        "--silent=true", "--outputformat=tsv2", "-f", "/tmp/_mart_exec.hql",
    ]
    return run_cmd(cmd).stdout.decode("utf-8", errors="replace")


def parse_tsv(tsv_output: str) -> tuple[list[str], list[list[str]]]:
    lines = [line for line in tsv_output.splitlines() if line.strip()]
    if not lines:
        return [], []
    headers = [col.split(".", 1)[-1] for col in lines[0].split("\t")]
    rows = [line.split("\t") for line in lines[1:]]
    return headers, rows


def export_query_to_csv(sql_query: str, out_path: Path, hiveserver2_container: str) -> int:
    out_raw = run_beeline_sql(sql_query, hiveserver2_container, database="univ_mart")
    headers, rows = parse_tsv(out_raw)
    if not headers:
        raise RuntimeError(f"Export query returned no columns for {out_path.name}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(headers)
        for row in rows:
            writer.writerow(["" if val == "NULL" else val for val in row])
    return len(rows)


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Build univ_mart Gold views/tables and export Phase 4 datasets.")
    parser.add_argument("--hiveserver2-container", default="univ-hiveserver2", help="Docker HiveServer2 container")
    parser.add_argument("--export-dir", type=Path, default=project_root / "data" / "mart_exports", help="Local CSV/JSON export path")
    parser.add_argument("--skip-build", action="store_true", help="Skip re-running 03_create_mart_views.sql")
    args = parser.parse_args()

    create_marts_sql = project_root / "sql" / "hive" / "03_create_mart_views.sql"
    analytical_sql = project_root / "sql" / "hive" / "04_analytical_queries.sql"
    logs_dir = project_root / "etl" / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)

    if not args.skip_build:
        print("=== Step 1: Building univ_mart Gold ORC Tables & Views ===")
        run_beeline_sql(create_marts_sql.read_text(encoding="utf-8"), args.hiveserver2_container, database="univ_mart")
        print("  [OK] Executed 03_create_mart_views.sql")

    print("\n=== Step 2: Verifying univ_mart Objects & Row Counts ===")
    _, tbl_rows = parse_tsv(run_beeline_sql("SHOW TABLES IN univ_mart;", args.hiveserver2_container))
    present_objs = {r[0] for r in tbl_rows if r}
    expected_objs = set(MART_TABLES + MART_VIEWS)
    missing = sorted(expected_objs - present_objs)
    if missing:
        raise RuntimeError(f"Missing univ_mart objects: {missing}")

    mart_counts: dict[str, int] = {}
    for group in (MART_TABLES, MART_VIEWS):
        count_sql = " UNION ALL ".join(
            f"SELECT '{obj}' AS mart_object, COUNT(*) AS row_count FROM univ_mart.{obj}"
            for obj in group
        ) + ";"
        _, cnt_rows = parse_tsv(run_beeline_sql(count_sql, args.hiveserver2_container))
        for r in cnt_rows:
            if len(r) == 2 and r[0] != "mart_object":
                mart_counts[r[0]] = int(r[1])

    for obj in MART_TABLES + MART_VIEWS:
        cnt = mart_counts.get(obj, 0)
        print(f"  [OK] univ_mart.{obj:<32} -> {cnt:,} rows")
        if cnt <= 0:
            raise RuntimeError(f"Expected non-empty mart object: univ_mart.{obj}")

    print("\n=== Step 3: Running Analytical Reporting Queries (04_analytical_queries.sql) ===")
    queries_raw = run_beeline_sql(analytical_sql.read_text(encoding="utf-8"), args.hiveserver2_container)
    (logs_dir / "phase3_analytical_queries_output.tsv").write_text(queries_raw, encoding="utf-8")
    print("  [OK] Executed 04_analytical_queries.sql -> saved etl/logs/phase3_analytical_queries_output.tsv")

    print("\n=== Step 4: Exporting Phase 4 Ready CSV & JSON Artifacts ===")
    export_counts: dict[str, int] = {}
    for fname, query in EXPORT_QUERIES.items():
        n_rows = export_query_to_csv(query, args.export_dir / fname, args.hiveserver2_container)
        export_counts[fname] = n_rows
        print(f"  [OK] {fname:<35} -> {n_rows:,} rows")

    # Executive KPIs & statistical correlations JSON for Phase 4 dashboard cards
    exec_sql = (
        "WITH course_corr AS ("
        "  SELECT CAST(ROUND(CORR(a.avg_crs_att, CAST(p.total_marks AS DOUBLE)), 4) AS DECIMAL(6,4)) AS corr_course_att_vs_marks "
        "  FROM univ_curated.fact_academic_performance p "
        "  INNER JOIN ("
        "    SELECT student_key, course_key, academic_year, semester_no, AVG(CAST(attendance_pct AS DOUBLE)) AS avg_crs_att "
        "    FROM univ_curated.fact_attendance GROUP BY student_key, course_key, academic_year, semester_no"
        "  ) a ON p.student_key = a.student_key AND p.course_key = a.course_key "
        "     AND p.academic_year = a.academic_year AND p.semester_no = a.semester_no "
        "  WHERE p.attempt_no = 1"
        "), student_kpis AS ("
        "  SELECT "
        "    COUNT(*) AS total_students, "
        "    CAST(ROUND(AVG(CAST(current_cgpa AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_cgpa, "
        "    CAST(ROUND(AVG(CAST(overall_attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_attendance_pct, "
        "    SUM(CASE WHEN overall_attendance_pct < 75.00 THEN 1 ELSE 0 END) AS students_below_75_att, "
        "    SUM(CASE WHEN active_backlogs > 0 THEN 1 ELSE 0 END) AS students_with_active_backlogs, "
        "    SUM(CASE WHEN at_risk_flag = true THEN 1 ELSE 0 END) AS at_risk_students, "
        "    SUM(CASE WHEN risk_tier = 'HIGH_RISK' THEN 1 ELSE 0 END) AS high_risk_students, "
        "    SUM(CASE WHEN outlier_flag = true THEN 1 ELSE 0 END) AS valid_outlier_students, "
        "    SUM(CASE WHEN placement_status != 'NOT_IN_PLACEMENT_CYCLE' THEN 1 ELSE 0 END) AS placement_cycle_students, "
        "    SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) AS placed_students, "
        "    CAST(ROUND(100.0 * SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) / "
        "         NULLIF(SUM(CASE WHEN placement_status != 'NOT_IN_PLACEMENT_CYCLE' THEN 1 ELSE 0 END), 0), 2) AS DECIMAL(5,2)) AS overall_placement_rate_pct, "
        "    CAST(ROUND(AVG(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END), 2) AS DECIMAL(6,2)) AS avg_accepted_ctc_lpa, "
        "    CAST(ROUND(PERCENTILE_APPROX(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END, 0.5), 2) AS DECIMAL(6,2)) AS median_accepted_ctc_lpa, "
        "    CAST(MAX(CASE WHEN placement_status = 'PLACED' THEN highest_ctc_lpa END) AS DECIMAL(6,2)) AS max_ctc_lpa, "
        "    CAST(ROUND(CORR(CAST(overall_attendance_pct AS DOUBLE), CAST(current_cgpa AS DOUBLE)), 4) AS DECIMAL(6,4)) AS corr_student_att_vs_cgpa "
        "  FROM univ_mart.mart_student_360"
        ") "
        "SELECT s.*, c.corr_course_att_vs_marks FROM student_kpis s CROSS JOIN course_corr c;"
    )
    ex_headers, ex_rows = parse_tsv(run_beeline_sql(exec_sql, args.hiveserver2_container))
    exec_kpis = dict(zip(ex_headers, ex_rows[0])) if ex_rows else {}

    summary_payload: dict[str, Any] = {
        "executive_kpis": exec_kpis,
        "univ_mart_row_counts": mart_counts,
        "exported_csv_rows": export_counts,
    }
    (args.export_dir / "university_executive_kpis.json").write_text(json.dumps(exec_kpis, indent=2), encoding="utf-8")
    (logs_dir / "phase3_analytics_summary.json").write_text(json.dumps(summary_payload, indent=2), encoding="utf-8")

    print("\n================ PHASE 3 EXECUTIVE SUMMARY ================")
    for k, v in exec_kpis.items():
        print(f"  {k:<32}: {v}")
    print(f"\nPhase 3 complete! Summary saved to {logs_dir / 'phase3_analytics_summary.json'}")


if __name__ == "__main__":
    main()
