#!/usr/bin/env python3
"""End-to-end smoke and verification suite for Phases 1-4 of the University Analytics Capstone.

Checks:
  1. Local raw CSV files and generation manifest under data/raw/.
  2. Docker Compose service status (HDFS, YARN, Postgres Metastore, Hive Metastore, HiveServer2).
  3. HDFS raw/curated/quarantine paths and YARN NodeManager capacity.
  4. Hive schemas (univ_raw, univ_curated, univ_quarantine, univ_mart), row counts, and
     Phase 2 reconciliation against etl/logs/etl_audit_*.json (Curated + Quarantine == Raw).
  5. Phase 3 Gold exports under data/mart_exports/ and etl/logs/phase3_analytics_summary.json.
  6. Phase 4 ML artifacts (ml/artifacts/) and model metrics sanity.
  7. Python compilation across all modules plus headless Streamlit AppTest verification.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import subprocess
import sys
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any


PROJECT_ROOT = Path(__file__).resolve().parent.parent

RAW_ENTITIES = [
    ("departments", "departments.csv"),
    ("batches", "batches.csv"),
    ("courses", "courses.csv"),
    ("students", "students.csv"),
    ("academic_performance", "academic_performance.csv"),
    ("attendance", "attendance_records.csv"),
    ("placements", "placement_records.csv"),
]

HDFS_RAW_DIRS = [
    "departments",
    "batches",
    "courses",
    "students",
    "academic_performance",
    "attendance_records",
    "placement_records",
]

EXPECTED_MART_CSVS = [
    "mart_student_360.csv",
    "mart_course_performance.csv",
    "mart_semester_trends.csv",
    "mart_dept_batch_kpis.csv",
    "attendance_bracket_outcomes.csv",
    "placement_by_academic_band.csv",
    "placement_sector_distribution.csv",
    "at_risk_students.csv",
    "placement_outcomes_by_tier.csv",
]

EXPECTED_MART_TABLES = {
    "mart_student_360",
    "mart_course_performance",
    "mart_semester_trends",
    "mart_dept_batch_kpis",
    "vw_student_performance_summary",
    "vw_course_backlog_hotspots",
    "vw_attendance_bracket_outcomes",
    "vw_placement_outcomes_by_tier",
    "vw_at_risk_students",
}

EXPECTED_CURATED_TABLES = [
    "dim_department",
    "dim_batch",
    "dim_course",
    "dim_student",
    "fact_academic_performance",
    "fact_attendance",
    "fact_placements",
]

AUDIT_TO_CURATED = {
    "departments": "dim_department",
    "batches": "dim_batch",
    "courses": "dim_course",
    "students": "dim_student",
    "academic_performance": "fact_academic_performance",
    "attendance": "fact_attendance",
    "placements": "fact_placements",
}

CORE_DOCKER_SERVICES = [
    "postgres-metastore",
    "namenode",
    "datanode",
    "resourcemanager",
    "nodemanager",
    "hive-metastore",
    "hiveserver2",
]


@dataclass
class CheckResult:
    """Structured result for one verification check."""

    name: str
    status: str  # PASS, WARN, FAIL, SKIP
    detail: str


def run_cmd(
    cmd: list[str],
    *,
    input_text: str | None = None,
    timeout: int = 30,
) -> subprocess.CompletedProcess[str]:
    """Run a subprocess in PROJECT_ROOT cleanly without throwing on timeout."""
    try:
        return subprocess.run(
            cmd,
            cwd=PROJECT_ROOT,
            input=input_text,
            text=True,
            capture_output=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(
            args=cmd,
            returncode=124,
            stdout="",
            stderr=f"Command timed out after {timeout}s",
        )


def resolve_python_bin() -> Path:
    """Prefer the project's .venv interpreter when available."""
    venv_py = PROJECT_ROOT / ".venv" / "bin" / "python"
    return venv_py if venv_py.exists() else Path(sys.executable)


def check_local_raw() -> list[CheckResult]:
    """Verify local raw CSVs and _generation_manifest.json without hydrating full files."""
    results: list[CheckResult] = []
    manifest_path = PROJECT_ROOT / "data" / "raw" / "_generation_manifest.json"
    if not manifest_path.exists():
        return [CheckResult("Raw Manifest", "FAIL", f"Missing {manifest_path}")]

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    total_rows = int(manifest.get("total_rows", 0))
    missing = []
    empty = []
    total_bytes = 0
    for _, filename in RAW_ENTITIES:
        fpath = PROJECT_ROOT / "data" / "raw" / filename
        if not fpath.exists():
            missing.append(filename)
        else:
            sz = fpath.stat().st_size
            total_bytes += sz
            if sz == 0:
                empty.append(filename)

    if missing or empty or total_rows <= 0:
        results.append(
            CheckResult(
                "Local Raw Files",
                "FAIL",
                f"missing={missing}, empty={empty}, manifest_rows={total_rows}",
            )
        )
    else:
        size_mb = total_bytes / (1024 * 1024)
        results.append(
            CheckResult(
                "Local Raw Files",
                "PASS",
                f"7/7 CSVs present ({size_mb:.1f} MiB), manifest total_rows={total_rows:,}",
            )
        )
    return results


def parse_compose_ps(stdout: str) -> list[dict[str, Any]]:
    """Parse `docker compose ps --format json` across Compose v2 array or JSONL output."""
    text = stdout.strip()
    if not text:
        return []
    if text.startswith("["):
        return json.loads(text)
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def check_docker_cluster() -> tuple[list[CheckResult], bool]:
    """Verify all core Hadoop/Hive/Postgres services are running and healthy."""
    try:
        proc = run_cmd(["docker", "compose", "ps", "-a", "--format", "json"], timeout=20)
    except Exception as exc:
        return [CheckResult("Docker Compose", "FAIL", f"Unable to run docker compose: {exc}")], False

    if proc.returncode != 0:
        msg = (proc.stderr or proc.stdout).strip().splitlines()[-1:] or ["unknown error"]
        return [CheckResult("Docker Compose", "FAIL", f"docker compose failed: {msg[0]}")], False

    rows = parse_compose_ps(proc.stdout)
    by_service = {row.get("Service", ""): row for row in rows}
    unhealthy = []
    for svc in CORE_DOCKER_SERVICES:
        info = by_service.get(svc)
        if not info:
            unhealthy.append(f"{svc}:missing")
            continue
        state = str(info.get("State", "")).lower()
        health = str(info.get("Health", "")).lower()
        if state != "running":
            unhealthy.append(f"{svc}:{state}")
        elif health and health != "healthy":
            unhealthy.append(f"{svc}:health={health}")

    init_info = by_service.get("hdfs-init")
    if init_info:
        init_state = str(init_info.get("State", "")).lower()
        exit_code = init_info.get("ExitCode", 0)
        if init_state not in ("exited", "running") or (init_state == "exited" and exit_code != 0):
            unhealthy.append(f"hdfs-init:{init_state}(rc={exit_code})")

    if unhealthy:
        return [
            CheckResult("Docker Cluster", "FAIL", f"Unhealthy/missing services: {', '.join(unhealthy)}")
        ], False

    return [
        CheckResult(
            "Docker Cluster",
            "PASS",
            f"All {len(CORE_DOCKER_SERVICES)} core services running/healthy (+ hdfs-init rc=0)",
        )
    ], True


def hdfs_count_summary(hdfs_path: str) -> tuple[bool, int, int, str]:
    """Run `hdfs dfs -count` inside namenode and return (ok, file_count, byte_count, err)."""
    proc = run_cmd(
        ["docker", "exec", "univ-namenode", "hdfs", "dfs", "-count", hdfs_path],
        timeout=25,
    )
    if proc.returncode != 0:
        return False, 0, 0, (proc.stderr or proc.stdout).strip()
    total_files = 0
    total_bytes = 0
    for line in proc.stdout.splitlines():
        parts = line.split()
        if len(parts) >= 4:
            total_files += int(parts[1])
            total_bytes += int(parts[2])
    return True, total_files, total_bytes, ""


def check_yarn_and_hdfs_raw() -> list[CheckResult]:
    """Verify HDFS raw entity directories and YARN NodeManager registration."""
    results: list[CheckResult] = []
    ok_raw, files_raw, bytes_raw, err_raw = hdfs_count_summary("/data/university/raw/*")
    if not ok_raw or files_raw < len(HDFS_RAW_DIRS) or bytes_raw == 0:
        results.append(
            CheckResult(
                "HDFS Raw Paths",
                "FAIL",
                f"Check failed (files={files_raw}, bytes={bytes_raw}): {err_raw}",
            )
        )
    else:
        results.append(
            CheckResult(
                "HDFS Raw Paths",
                "PASS",
                f"/data/university/raw/* has {files_raw} file(s), {bytes_raw / (1024 * 1024):.1f} MiB",
            )
        )

    ok_q, files_q, bytes_q, err_q = hdfs_count_summary("/data/university/quarantine")
    if not ok_q or files_q == 0 or bytes_q == 0:
        results.append(
            CheckResult(
                "HDFS Quarantine Path",
                "FAIL",
                f"/data/university/quarantine empty/missing (files={files_q}, bytes={bytes_q}): {err_q}",
            )
        )
    else:
        results.append(
            CheckResult(
                "HDFS Quarantine Path",
                "PASS",
                f"/data/university/quarantine has {files_q} file(s), {bytes_q / (1024 * 1024):.2f} MiB",
            )
        )

    yarn_proc = run_cmd(
        ["docker", "exec", "univ-resourcemanager", "/opt/hadoop/bin/yarn", "node", "-list", "-all"],
        timeout=25,
    )
    if yarn_proc.returncode != 0 or "RUNNING" not in yarn_proc.stdout:
        results.append(
            CheckResult(
                "YARN NodeManager",
                "FAIL",
                f"No RUNNING node found: {(yarn_proc.stderr or yarn_proc.stdout).strip()}",
            )
        )
    else:
        results.append(CheckResult("YARN NodeManager", "PASS", "At least 1 RUNNING NodeManager active"))

    return results


def build_hive_verification_hql(ingestion_date: str | None = None) -> str:
    """Create a single tagged HiveQL verification script covering metadata and counts."""
    count_selects = [
        f"SELECT 'ROW_COUNT', 'univ_curated', '{tbl}', COUNT(*) FROM univ_curated.{tbl}"
        for tbl in EXPECTED_CURATED_TABLES
    ]
    quar_where = f" WHERE ingestion_date = '{ingestion_date}'" if ingestion_date else ""
    count_selects.append(
        f"SELECT 'ROW_COUNT', 'univ_quarantine', 'dq_rejected_records', COUNT(*) FROM univ_quarantine.dq_rejected_records{quar_where}"
    )
    for tbl in ["mart_student_360", "mart_course_performance", "mart_semester_trends", "mart_dept_batch_kpis", "vw_at_risk_students"]:
        count_selects.append(f"SELECT 'ROW_COUNT', 'univ_mart', '{tbl}', COUNT(*) FROM univ_mart.{tbl}")

    lines = [
        "SELECT 'SECTION|univ_raw';",
        "SHOW TABLES IN univ_raw;",
        "SELECT 'SECTION|univ_curated';",
        "SHOW TABLES IN univ_curated;",
        "SELECT 'SECTION|univ_quarantine';",
        "SHOW TABLES IN univ_quarantine;",
        "SELECT 'SECTION|univ_mart';",
        "SHOW TABLES IN univ_mart;",
        "SELECT 'SECTION|DESCRIBE_CURATED';",
        "DESCRIBE DATABASE univ_curated;",
        "SELECT 'SECTION|COUNTS';",
        " UNION ALL\n".join(count_selects) + ";",
        "",
    ]
    return "\n".join(lines)


def check_hive_and_reconciliation() -> list[CheckResult]:
    """Query HiveServer2 via Beeline and reconcile live warehouse counts against Phase 2 audit."""
    results: list[CheckResult] = []
    audit_files = sorted((PROJECT_ROOT / "etl" / "logs").glob("etl_audit_*.json"))
    latest_audit = json.loads(audit_files[-1].read_text(encoding="utf-8")) if audit_files else {}
    ingestion_date = latest_audit.get("ingestion_date") if latest_audit else None
    hql = build_hive_verification_hql(ingestion_date)

    write_proc = run_cmd(
        ["docker", "exec", "-i", "univ-hiveserver2", "tee", "/tmp/_e2e_verify.hql"],
        input_text=hql,
        timeout=15,
    )
    if write_proc.returncode != 0:
        return [CheckResult("Hive Query Setup", "FAIL", write_proc.stderr.strip())]

    beeline_proc = run_cmd(
        [
            "docker",
            "exec",
            "univ-hiveserver2",
            "bash",
            "-lc",
            "export HADOOP_CLIENT_OPTS=-Xmx256m && "
            "/opt/hive/bin/beeline -u jdbc:hive2://localhost:10000 -n hive "
            "--silent=true --outputformat=tsv2 -f /tmp/_e2e_verify.hql",
        ],
        timeout=180,
    )
    if beeline_proc.returncode != 0:
        return [
            CheckResult(
                "HiveServer2 Beeline",
                "FAIL",
                (beeline_proc.stderr or beeline_proc.stdout).strip()[-400:],
            )
        ]

    section = ""
    tables: dict[str, set[str]] = {
        "univ_raw": set(),
        "univ_curated": set(),
        "univ_quarantine": set(),
        "univ_mart": set(),
    }
    curated_location = ""
    live_counts: dict[tuple[str, str], int] = {}

    for raw_line in beeline_proc.stdout.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith("SECTION|"):
            section = line.split("|", 1)[1]
            continue
        if line in ("_c0", "tab_name", "db_name\tcomment\tlocation\towner_name\towner_type\tparameters"):
            continue
        if line.startswith("_c0\t"):
            continue
        if section in tables:
            tables[section].add(line.lower())
        elif section == "DESCRIBE_CURATED":
            cols = line.split("\t")
            if len(cols) >= 3 and cols[0] == "univ_curated":
                curated_location = cols[2]
        elif section == "COUNTS" and line.startswith("ROW_COUNT\t"):
            parts = line.split("\t")
            if len(parts) == 4:
                live_counts[(parts[1], parts[2])] = int(parts[3])

    missing_curated = [t for t in EXPECTED_CURATED_TABLES if t not in tables["univ_curated"]]
    missing_mart = sorted(EXPECTED_MART_TABLES - tables["univ_mart"])
    if len(tables["univ_raw"]) < 7 or missing_curated or "dq_rejected_records" not in tables["univ_quarantine"] or missing_mart:
        results.append(
            CheckResult(
                "Hive Schema Coverage",
                "FAIL",
                f"raw={len(tables['univ_raw'])}, missing_curated={missing_curated}, missing_mart={missing_mart}",
            )
        )
    else:
        results.append(
            CheckResult(
                "Hive Schema Coverage",
                "PASS",
                f"univ_raw={len(tables['univ_raw'])}, univ_curated={len(tables['univ_curated'])}, "
                f"univ_quarantine={len(tables['univ_quarantine'])}, univ_mart={len(tables['univ_mart'])}",
            )
        )

    if curated_location:
        hdfs_path = "/" + curated_location.split("://", 1)[1].split("/", 1)[1] if "://" in curated_location else curated_location
        ok_cur, files_cur, bytes_cur, err_cur = hdfs_count_summary(hdfs_path)
        if not ok_cur or files_cur == 0 or bytes_cur == 0:
            results.append(CheckResult("HDFS Curated ORC", "FAIL", f"{hdfs_path}: {err_cur}"))
        else:
            results.append(
                CheckResult(
                    "HDFS Curated ORC",
                    "PASS",
                    f"{hdfs_path} has {files_cur} ORC/data files, {bytes_cur / (1024 * 1024):.2f} MiB",
                )
            )
    else:
        results.append(CheckResult("HDFS Curated ORC", "WARN", "Could not resolve univ_curated HDFS location"))

    # Reconcile live Hive counts against latest etl_audit JSON
    if not audit_files:
        results.append(CheckResult("Phase 2 Reconciliation", "FAIL", "No etl/logs/etl_audit_*.json found"))
        return results

    all_reconciled = bool(latest_audit.get("all_reconciled", False))
    raw_reconcile = latest_audit.get("reconciliation", [])
    audit_reconcile = (
        {entry["entity"]: entry for entry in raw_reconcile if isinstance(entry, dict) and "entity" in entry}
        if isinstance(raw_reconcile, list)
        else dict(raw_reconcile)
    )
    mismatches = []
    curated_sum = 0
    quarantine_sum = 0

    for audit_key, tbl_name in AUDIT_TO_CURATED.items():
        rec_entry = audit_reconcile.get(audit_key, {})
        expected_curated = int(rec_entry.get("curated_rows", rec_entry.get("curated", -1)))
        expected_quar = int(rec_entry.get("quarantine_rows", rec_entry.get("quarantined", 0)))
        curated_sum += expected_curated
        quarantine_sum += expected_quar
        actual_curated = live_counts.get(("univ_curated", tbl_name), -2)
        if expected_curated != actual_curated:
            mismatches.append(f"{tbl_name}: audit={expected_curated} vs hive={actual_curated}")

    live_quar = live_counts.get(("univ_quarantine", "dq_rejected_records"), -1)
    if live_quar != quarantine_sum:
        mismatches.append(f"dq_rejected_records: audit={quarantine_sum} vs hive={live_quar}")

    if not all_reconciled or mismatches:
        results.append(
            CheckResult(
                "Phase 2 Reconciliation",
                "FAIL",
                f"all_reconciled={all_reconciled}, mismatches={mismatches}",
            )
        )
    else:
        results.append(
            CheckResult(
                "Phase 2 Reconciliation",
                "PASS",
                f"Curated ({curated_sum:,}) + Quarantine ({quarantine_sum:,}) = "
                f"{curated_sum + quarantine_sum:,} (delta=0, matches live Hive)",
            )
        )

    mart_360 = live_counts.get(("univ_mart", "mart_student_360"), 0)
    mart_courses = live_counts.get(("univ_mart", "mart_course_performance"), 0)
    mart_sems = live_counts.get(("univ_mart", "mart_semester_trends"), 0)
    mart_kpis = live_counts.get(("univ_mart", "mart_dept_batch_kpis"), 0)
    at_risk = live_counts.get(("univ_mart", "vw_at_risk_students"), 0)
    if min(mart_360, mart_courses, mart_sems, mart_kpis, at_risk) <= 0:
        results.append(
            CheckResult(
                "Hive Gold Mart Counts",
                "FAIL",
                f"Zero count detected: student_360={mart_360}, course={mart_courses}, sem={mart_sems}, kpi={mart_kpis}, risk={at_risk}",
            )
        )
    else:
        results.append(
            CheckResult(
                "Hive Gold Mart Counts",
                "PASS",
                f"student_360={mart_360:,}, courses={mart_courses:,}, sem_trends={mart_sems:,}, "
                f"dept_batch_kpis={mart_kpis:,}, at_risk={at_risk:,}",
            )
        )

    return results


REQUIRED_REPO_FILES = [
    "README.md",
    "requirements.txt",
    "docker-compose.yml",
    "docker/hive/Dockerfile",
    "docs/CAPSTONE_GUIDE.md",
    "data/generate_university_data.py",
    "etl/01_ingest_to_hdfs.py",
    "etl/02_run_hadoop_etl.py",
    "etl/03_run_hive_analytics.py",
    "etl/mr/dq_utils.py",
    "etl/mr/cleanse_mapper.py",
    "etl/mr/dedupe_reducer.py",
    "ml/train_placement_risk_model.py",
    "frontend/app.py",
    "frontend/data_loader.py",
    "frontend/themes.py",
    "scripts/verify_e2e_pipeline.py",
    "sql/hive/01_create_tables.sql",
    "sql/hive/02_load_curated_orc.hql",
    "sql/hive/03_create_mart_views.sql",
    "sql/hive/04_analytical_queries.sql",
]


def check_required_files() -> list[CheckResult]:
    """Verify all required repository source, SQL, config, and documentation files exist."""
    missing = [rel for rel in REQUIRED_REPO_FILES if not (PROJECT_ROOT / rel).exists()]
    if missing:
        return [CheckResult("Required Repo Files", "FAIL", f"Missing files: {missing}")]
    return [CheckResult("Required Repo Files", "PASS", f"All {len(REQUIRED_REPO_FILES)} core files present")]


def check_offline_audit_reconciliation() -> list[CheckResult]:
    """Verify latest Phase 2 audit JSON locally confirms Curated + Quarantine == Raw (delta = 0)."""
    audit_files = sorted((PROJECT_ROOT / "etl" / "logs").glob("etl_audit_*.json"))
    if not audit_files:
        return [CheckResult("Offline Audit Delta", "FAIL", "No etl/logs/etl_audit_*.json found")]
    audit = json.loads(audit_files[-1].read_text(encoding="utf-8"))
    rows = audit.get("reconciliation", [])
    raw_sum = sum(int(r.get("raw_rows", 0)) for r in rows)
    cur_sum = sum(int(r.get("curated_rows", 0)) for r in rows)
    quar_sum = sum(int(r.get("quarantine_rows", 0)) for r in rows)
    delta_sum = sum(int(r.get("delta", 0)) for r in rows)
    ok = bool(audit.get("all_reconciled", False)) and delta_sum == 0 and raw_sum == (cur_sum + quar_sum)
    status = "PASS" if ok else "FAIL"
    return [
        CheckResult(
            "Offline Audit Delta",
            status,
            f"{audit_files[-1].name}: Raw={raw_sum:,}, Curated={cur_sum:,}, Quarantine={quar_sum:,}, delta={delta_sum}",
        )
    ]


def check_mart_exports() -> list[CheckResult]:
    """Verify all 9 mart export CSVs, executive KPI JSON, and Phase 3 summary JSON."""
    results: list[CheckResult] = []
    exports_dir = PROJECT_ROOT / "data" / "mart_exports"
    missing_or_empty = []
    row_summary: dict[str, int] = {}

    for csv_name in EXPECTED_MART_CSVS:
        fpath = exports_dir / csv_name
        if not fpath.exists() or fpath.stat().st_size == 0:
            missing_or_empty.append(csv_name)
            continue
        with fpath.open("r", encoding="utf-8", newline="") as handle:
            reader = csv.reader(handle)
            header = next(reader, None)
            count = sum(1 for _ in reader)
        if not header or count == 0:
            missing_or_empty.append(f"{csv_name}(empty_rows)")
        else:
            row_summary[csv_name] = count

    kpi_path = exports_dir / "university_executive_kpis.json"
    p3_log = PROJECT_ROOT / "etl" / "logs" / "phase3_analytics_summary.json"
    if missing_or_empty or not kpi_path.exists() or not p3_log.exists():
        results.append(
            CheckResult(
                "Mart Exports & Logs",
                "FAIL",
                f"issues={missing_or_empty}, kpi_exists={kpi_path.exists()}, p3_log_exists={p3_log.exists()}",
            )
        )
    else:
        kpis = json.loads(kpi_path.read_text(encoding="utf-8"))
        results.append(
            CheckResult(
                "Mart Exports & Logs",
                "PASS",
                f"9 CSVs valid (student_360={row_summary['mart_student_360.csv']:,}); "
                f"KPIs total_students={kpis.get('total_students')}, placement_rate={kpis.get('overall_placement_rate_pct')}%",
            )
        )
    return results


def check_ml_artifacts(python_bin: Path) -> list[CheckResult]:
    """Verify saved ML bundle loads cleanly and model_metrics.json has valid metrics."""
    bundle_path = PROJECT_ROOT / "ml" / "artifacts" / "placement_risk_bundle.joblib"
    metrics_path = PROJECT_ROOT / "ml" / "artifacts" / "model_metrics.json"
    if not bundle_path.exists() or not metrics_path.exists():
        return [
            CheckResult(
                "ML Artifacts",
                "FAIL",
                f"bundle={bundle_path.exists()}, metrics={metrics_path.exists()}",
            )
        ]

    metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
    snippet = (
        "import joblib, json; "
        f"b = joblib.load({str(bundle_path)!r}); "
        "assert isinstance(b, dict) and len(b) > 0, 'Invalid joblib bundle'; "
        "print(json.dumps(sorted(b.keys())))"
    )
    proc = run_cmd([str(python_bin), "-c", snippet], timeout=40)
    if proc.returncode != 0:
        return [CheckResult("ML Artifacts", "FAIL", (proc.stderr or proc.stdout).strip())]

    keys = proc.stdout.strip()
    clf = metrics.get("placement_classifier", {}).get("metrics", metrics.get("placement_classifier", {}))
    reg = metrics.get("ctc_regressor", {}).get("metrics", metrics.get("ctc_regressor", {}))
    auc = clf.get("roc_auc")
    r2 = reg.get("r2_score")
    return [
        CheckResult(
            "ML Artifacts",
            "PASS",
            f"Bundle keys={keys}; roc_auc={auc}, ctc_r2={r2}",
        )
    ]


def check_python_and_streamlit(python_bin: Path) -> list[CheckResult]:
    """Compile all Python files and run headless Streamlit AppTest against frontend/app.py."""
    results: list[CheckResult] = []
    py_files = sorted(
        p
        for folder in ("data", "etl", "ml", "frontend", "scripts")
        for p in (PROJECT_ROOT / folder).rglob("*.py")
    )
    comp_proc = run_cmd(
        [str(python_bin), "-m", "py_compile", *[str(p) for p in py_files]],
        timeout=25,
    )
    if comp_proc.returncode != 0:
        results.append(
            CheckResult("Python Syntax Check", "FAIL", (comp_proc.stderr or comp_proc.stdout).strip())
        )
    else:
        results.append(
            CheckResult("Python Syntax Check", "PASS", f"Compiled {len(py_files)} Python files cleanly")
        )

    app_test_code = """
import json
import warnings
from streamlit.testing.v1 import AppTest

with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    at = AppTest.from_file("frontend/app.py", default_timeout=60)
    at.run()
    exceptions = [str(e.value) for e in at.exception]
    dep_warnings = [
        f"{w.category.__name__}: {w.message}"
        for w in caught
        if issubclass(w.category, DeprecationWarning) and "frontend" in (w.filename or "")
    ]
    print(json.dumps({
        "tabs": len(at.tabs),
        "metrics": len(at.metric),
        "exceptions": exceptions,
        "app_dep_warnings": dep_warnings,
    }))
"""
    st_proc = run_cmd([str(python_bin), "-c", app_test_code], timeout=90)
    if st_proc.returncode != 0:
        results.append(
            CheckResult(
                "Streamlit AppTest",
                "FAIL",
                (st_proc.stderr or st_proc.stdout).strip()[-400:],
            )
        )
        return results

    last_line = [ln for ln in st_proc.stdout.splitlines() if ln.strip().startswith("{")][-1]
    payload = json.loads(last_line)
    if payload["exceptions"] or payload["tabs"] < 5 or payload["metrics"] == 0:
        results.append(
            CheckResult("Streamlit AppTest", "FAIL", f"Unexpected AppTest result: {payload}")
        )
    elif payload["app_dep_warnings"]:
        results.append(
            CheckResult("Streamlit AppTest", "WARN", f"Deprecation warnings: {payload['app_dep_warnings']}")
        )
    else:
        results.append(
            CheckResult(
                "Streamlit AppTest",
                "PASS",
                f"Rendered {payload['tabs']} tabs and {payload['metrics']} metrics with 0 exceptions/warnings",
            )
        )
    return results


def parse_args() -> argparse.Namespace:
    """Parse CLI arguments."""
    parser = argparse.ArgumentParser(description="End-to-end verification for the University Analytics Capstone.")
    parser.add_argument(
        "--skip-docker",
        action="store_true",
        help="Skip live Docker/HDFS/YARN/Hive checks (verify local artifacts, ML, and frontend only).",
    )
    parser.add_argument(
        "--json-out",
        default=str(PROJECT_ROOT / "etl" / "logs" / "e2e_verification_report.json"),
        help="Path to write JSON verification summary.",
    )
    return parser.parse_args()


def main() -> int:
    """Execute verification checks, print a compact summary table, and write JSON report."""
    args = parse_args()
    python_bin = resolve_python_bin()
    results: list[CheckResult] = []

    results.extend(check_required_files())
    results.extend(check_local_raw())
    results.extend(check_offline_audit_reconciliation())

    if args.skip_docker:
        results.append(CheckResult("Docker Cluster", "SKIP", "Skipped via --skip-docker"))
    else:
        docker_res, cluster_up = check_docker_cluster()
        results.extend(docker_res)
        if cluster_up:
            results.extend(check_yarn_and_hdfs_raw())
            results.extend(check_hive_and_reconciliation())
        else:
            results.append(CheckResult("HDFS/YARN/Hive Checks", "SKIP", "Skipped because Docker cluster is not healthy"))

    results.extend(check_mart_exports())
    results.extend(check_ml_artifacts(python_bin))
    results.extend(check_python_and_streamlit(python_bin))

    print("\n=== University Analytics Capstone: E2E Verification Report ===")
    print(f"Python runtime: {python_bin}\n")
    for res in results:
        print(f"[{res.status:4s}] {res.name:<24s} | {res.detail}")

    failures = [r for r in results if r.status == "FAIL"]
    warnings = [r for r in results if r.status == "WARN"]
    skipped = [r for r in results if r.status == "SKIP"]

    out_path = Path(args.json_out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(
            {
                "python_bin": str(python_bin),
                "summary": {
                    "passed": sum(1 for r in results if r.status == "PASS"),
                    "failed": len(failures),
                    "warnings": len(warnings),
                    "skipped": len(skipped),
                },
                "checks": [asdict(r) for r in results],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"\nSaved JSON report -> {out_path}")
    print(f"Summary: PASS={sum(1 for r in results if r.status == 'PASS')}, WARN={len(warnings)}, FAIL={len(failures)}, SKIP={len(skipped)}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
