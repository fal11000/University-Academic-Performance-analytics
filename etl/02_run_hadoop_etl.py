#!/usr/bin/env python3
"""
Phase 2 - Step 3 & 4: Hadoop Streaming + Hive ORC ETL Orchestrator & Audit Report
1. Runs Hadoop MapReduce Streaming jobs (hadoop-streaming-3.3.6.jar on YARN) to
   cleanse, normalize, deduplicate, validate FK/DQ rules, and tag clean vs quarantine rows.
   - Dimension pass runs first and extracts valid key lookups for Distributed Cache (-files).
   - Fact pass runs next using Distributed Cache lookups for O(1) orphan detection.
2. Executes sql/hive/02_load_curated_orc.hql via Beeline to populate ORC partitioned/bucketed
   curated warehouse tables (univ_curated.*) and univ_quarantine.dq_rejected_records.
3. Generates a full reconciliation & data-quality audit summary across Raw, Quarantine, and Curated.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

STREAMING_JAR = "/opt/hadoop/share/hadoop/tools/lib/hadoop-streaming-3.3.6.jar"
CONTAINER_MR_DIR = "/tmp/univ_mr_etl"

# (entity, raw_hdfs_dir, staging_hdfs_dir, mr_reducers, lookup_files)
DIM_JOBS = [
    ("departments", "/data/university/raw/departments", "/data/university/staging/mr/departments", 1, []),
    ("batches", "/data/university/raw/batches", "/data/university/staging/mr/batches", 1, []),
    ("courses", "/data/university/raw/courses", "/data/university/staging/mr/courses", 1, ["valid_departments.txt"]),
    ("students", "/data/university/raw/students", "/data/university/staging/mr/students", 1, ["valid_departments.txt", "valid_batches.txt"]),
]

FACT_JOBS = [
    (
        "academic_performance",
        "/data/university/raw/academic_performance",
        "/data/university/staging/mr/academic_performance",
        1,
        ["valid_departments.txt", "valid_batches.txt", "valid_courses.txt", "valid_students.txt"],
    ),
    (
        "attendance",
        "/data/university/raw/attendance",
        "/data/university/staging/mr/attendance",
        1,
        ["valid_departments.txt", "valid_batches.txt", "valid_courses.txt", "valid_students.txt"],
    ),
    (
        "placements",
        "/data/university/raw/placements",
        "/data/university/staging/mr/placements",
        1,
        ["valid_departments.txt", "valid_batches.txt", "valid_students.txt"],
    ),
]

AUDIT_ENTITY_MAP = [
    ("departments", "univ_raw.raw_departments", "raw_departments", "univ_curated.dim_department"),
    ("batches", "univ_raw.raw_batches", "raw_batches", "univ_curated.dim_batch"),
    ("courses", "univ_raw.raw_courses", "raw_courses", "univ_curated.dim_course"),
    ("students", "univ_raw.raw_students", "raw_students", "univ_curated.dim_student"),
    ("academic_performance", "univ_raw.raw_academic_performance", "raw_academic_performance", "univ_curated.fact_academic_performance"),
    ("attendance", "univ_raw.raw_attendance", "raw_attendance", "univ_curated.fact_attendance"),
    ("placements", "univ_raw.raw_placements", "raw_placements", "univ_curated.fact_placements"),
]


def run_cmd(cmd: list[str], stdin_bytes: bytes | None = None, check: bool = True) -> subprocess.CompletedProcess[bytes]:
    proc = subprocess.run(cmd, input=stdin_bytes, capture_output=True, check=False)
    if check and proc.returncode != 0:
        stderr = proc.stderr.decode("utf-8", errors="replace")
        stdout = proc.stdout.decode("utf-8", errors="replace")
        raise RuntimeError(
            f"Command failed (rc={proc.returncode}): {' '.join(cmd)}\n"
            f"STDOUT:\n{stdout[-1500:]}\nSTDERR:\n{stderr[-1500:]}"
        )
    return proc


def stage_mr_scripts(mr_dir: Path, namenode_container: str) -> None:
    """Copy Python 2/3 compatible MapReduce scripts into NameNode container /tmp (avoids VirtioFS)."""
    run_cmd(["docker", "exec", namenode_container, "mkdir", "-p", CONTAINER_MR_DIR])
    for fname in ("dq_utils.py", "cleanse_mapper.py", "dedupe_reducer.py"):
        local_file = mr_dir / fname
        payload = local_file.read_bytes()
        run_cmd(
            ["docker", "exec", "-i", namenode_container, "bash", "-c", f"cat > {CONTAINER_MR_DIR}/{fname} && chmod +x {CONTAINER_MR_DIR}/{fname}"],
            stdin_bytes=payload,
        )


def run_mr_job(
    entity: str,
    input_hdfs: str,
    output_hdfs: str,
    num_reducers: int,
    lookup_files: list[str],
    namenode_container: str,
    mr_framework: str = "local",
) -> None:
    """Execute one idempotent Hadoop Streaming MapReduce job (local over HDFS or YARN)."""
    print(f"  [MR:{mr_framework}] Running Hadoop Streaming job for '{entity}' (reducers={num_reducers})...")
    # Remove prior staging output idempotently
    run_cmd(["docker", "exec", namenode_container, "/opt/hadoop/bin/hdfs", "dfs", "-rm", "-r", "-f", output_hdfs])

    files_list = [
        f"{CONTAINER_MR_DIR}/dq_utils.py",
        f"{CONTAINER_MR_DIR}/cleanse_mapper.py",
        f"{CONTAINER_MR_DIR}/dedupe_reducer.py",
    ] + [f"{CONTAINER_MR_DIR}/{lf}" for lf in lookup_files]

    client_xmx = "-Xmx256m" if mr_framework == "yarn" else "-Xmx768m"
    cmd = [
        "docker", "exec", "-e", f"HADOOP_CLIENT_OPTS={client_xmx}", namenode_container,
        "/opt/hadoop/bin/hadoop", "jar", STREAMING_JAR,
        "-D", f"mapreduce.framework.name={mr_framework}",
        "-D", f"mapreduce.job.name=univ-etl-{entity}",
        "-D", f"mapreduce.job.reduces={num_reducers}",
        "-D", "mapreduce.input.fileinputformat.split.minsize=134217728",
        "-D", "yarn.app.mapreduce.am.resource.mb=320",
        "-D", "yarn.app.mapreduce.am.command-opts=-Xmx200m",
        "-D", "mapreduce.map.memory.mb=384",
        "-D", "mapreduce.map.java.opts=-Xmx256m",
        "-D", "mapreduce.reduce.memory.mb=384",
        "-D", "mapreduce.reduce.java.opts=-Xmx256m",
        "-files", ",".join(files_list),
        "-cmdenv", f"ETL_ENTITY={entity}",
        "-mapper", "/usr/bin/python3 cleanse_mapper.py",
        "-reducer", "/usr/bin/python3 dedupe_reducer.py",
        "-input", input_hdfs,
        "-output", output_hdfs,
    ]
    run_cmd(cmd)
    print(f"  [OK] MapReduce '{entity}' output written to {output_hdfs}")


def export_dimension_lookup(staging_hdfs: str, target_filename: str, namenode_container: str) -> int:
    """Extract clean business keys (col 2 of 'C' rows) into container /tmp lookup file for Fact -files."""
    target_path = f"{CONTAINER_MR_DIR}/{target_filename}"
    cmd = [
        "docker", "exec", namenode_container, "bash", "-c",
        f"/opt/hadoop/bin/hdfs dfs -cat '{staging_hdfs}/part-*' | awk -F'\\t' '$1==\"C\" {{print $2}}' | sort -u > '{target_path}' && wc -l < '{target_path}'",
    ]
    proc = run_cmd(cmd)
    key_count = int(proc.stdout.decode("utf-8").strip())
    print(f"       Exported {key_count:,} valid keys -> {target_filename}")
    return key_count


def run_beeline_sql(
    sql_text: str,
    hiveserver2_container: str,
    database: str = "default",
    hivevars: dict[str, str] | None = None,
) -> str:
    if not sql_text.endswith("\n"):
        sql_text += "\n"
    run_cmd(
        ["docker", "exec", "-i", hiveserver2_container, "bash", "-c", "cat > /tmp/_etl_exec.hql"],
        stdin_bytes=sql_text.encode("utf-8"),
    )
    cmd = [
        "docker", "exec", "-e", "HADOOP_CLIENT_OPTS=-Xmx256m", hiveserver2_container,
        "beeline", "-u", f"jdbc:hive2://localhost:10000/{database}", "-n", "hive",
        "--silent=true", "--outputformat=tsv2",
    ]
    if hivevars:
        for k, v in hivevars.items():
            cmd.extend(["--hivevar", f"{k}={v}"])
    cmd.extend(["-f", "/tmp/_etl_exec.hql"])
    proc = run_cmd(cmd)
    return proc.stdout.decode("utf-8", errors="replace")


def parse_tsv_rows(output: str, expected_cols: int, header_first_col: str) -> list[list[str]]:
    rows: list[list[str]] = []
    for line in output.splitlines():
        s = line.strip()
        if not s:
            continue
        parts = s.split("\t")
        if len(parts) != expected_cols or parts[0] == header_first_col:
            continue
        rows.append(parts)
    return rows


def collect_audit_summary(hiveserver2_container: str, namenode_container: str, ingestion_date: str) -> dict[str, Any]:
    """Run validation queries across Raw, Quarantine, and Curated Hive tables."""
    # 1. Raw counts
    raw_sql = " UNION ALL ".join(
        f"SELECT '{ent}' AS entity, COUNT(*) AS cnt FROM {raw_tbl}"
        for ent, raw_tbl, _, _ in AUDIT_ENTITY_MAP
    ) + ";"
    raw_counts = {
        r[0]: int(r[1])
        for r in parse_tsv_rows(run_beeline_sql(raw_sql, hiveserver2_container), 2, "entity")
    }

    # 2. Curated counts
    cur_sql = " UNION ALL ".join(
        f"SELECT '{ent}' AS entity, COUNT(*) AS cnt FROM {cur_tbl}"
        for ent, _, _, cur_tbl in AUDIT_ENTITY_MAP
    ) + ";"
    curated_counts = {
        r[0]: int(r[1])
        for r in parse_tsv_rows(run_beeline_sql(cur_sql, hiveserver2_container), 2, "entity")
    }

    # 3. Quarantine counts by source_table and rule_code
    quar_sql = (
        "SELECT source_table, dq_rule_code, COUNT(*) AS cnt "
        "FROM univ_quarantine.dq_rejected_records "
        f"WHERE ingestion_date = '{ingestion_date}' "
        "GROUP BY source_table, dq_rule_code "
        "ORDER BY source_table, dq_rule_code;"
    )
    quar_rows = parse_tsv_rows(run_beeline_sql(quar_sql, hiveserver2_container), 3, "source_table")
    quar_by_source: dict[str, int] = {}
    quar_breakdown: list[dict[str, Any]] = []
    for src, rule, cnt_str in quar_rows:
        cnt = int(cnt_str)
        quar_by_source[src] = quar_by_source.get(src, 0) + cnt
        quar_breakdown.append({"source_table": src, "dq_rule_code": rule, "count": cnt})

    # 4. Partition verification on curated fact tables
    part_sql = (
        "SELECT 'fact_academic_performance' AS tbl, academic_year AS part_val, COUNT(*) AS cnt "
        "FROM univ_curated.fact_academic_performance GROUP BY academic_year "
        "UNION ALL "
        "SELECT 'fact_attendance' AS tbl, academic_year AS part_val, COUNT(*) AS cnt "
        "FROM univ_curated.fact_attendance GROUP BY academic_year "
        "UNION ALL "
        "SELECT 'fact_placements' AS tbl, CAST(placement_year AS STRING) AS part_val, COUNT(*) AS cnt "
        "FROM univ_curated.fact_placements GROUP BY placement_year "
        "ORDER BY tbl, part_val;"
    )
    part_rows = [
        {"table": r[0], "partition": r[1], "rows": int(r[2])}
        for r in parse_tsv_rows(run_beeline_sql(part_sql, hiveserver2_container), 3, "tbl")
    ]

    # 5. Derived analytics sanity metrics
    sanity_sql = (
        "SELECT "
        "  ROUND(AVG(attendance_pct), 2) AS avg_att_pct, "
        "  SUM(CASE WHEN below_threshold_flag THEN 1 ELSE 0 END) AS below_75_cnt "
        "FROM univ_curated.fact_attendance;"
    )
    att_sanity = parse_tsv_rows(run_beeline_sql(sanity_sql, hiveserver2_container), 2, "avg_att_pct")

    acad_sanity_sql = (
        "SELECT "
        "  ROUND(AVG(cgpa_snapshot), 2) AS avg_cgpa, "
        "  SUM(CASE WHEN is_backlog THEN 1 ELSE 0 END) AS backlog_rows, "
        "  SUM(CASE WHEN is_backlog_cleared THEN 1 ELSE 0 END) AS cleared_backlogs "
        "FROM univ_curated.fact_academic_performance;"
    )
    acad_sanity = parse_tsv_rows(run_beeline_sql(acad_sanity_sql, hiveserver2_container), 3, "avg_cgpa")

    place_sanity_sql = (
        "SELECT "
        "  COUNT(DISTINCT CASE WHEN placement_status = 'PLACED' THEN student_key END) AS placed_students, "
        "  ROUND(AVG(CASE WHEN is_accepted_offer THEN ctc_lpa END), 2) AS avg_accepted_ctc_lpa "
        "FROM univ_curated.fact_placements;"
    )
    place_sanity = parse_tsv_rows(run_beeline_sql(place_sanity_sql, hiveserver2_container), 2, "placed_students")

    # Build reconciliation table
    reconciliation = []
    all_reconciled = True
    for ent, _, src_tbl, _ in AUDIT_ENTITY_MAP:
        r_cnt = raw_counts.get(ent, 0)
        c_cnt = curated_counts.get(ent, 0)
        q_cnt = quar_by_source.get(src_tbl, 0)
        delta = r_cnt - (c_cnt + q_cnt)
        if delta != 0:
            all_reconciled = False
        reconciliation.append({
            "entity": ent,
            "raw_rows": r_cnt,
            "curated_rows": c_cnt,
            "quarantine_rows": q_cnt,
            "delta": delta,
        })

    # Export summary CSV to HDFS /data/university/quarantine/dq_summary/
    summary_lines = ["source_table,dq_rule_code,rejected_count"] + [
        f"{item['source_table']},{item['dq_rule_code']},{item['count']}" for item in quar_breakdown
    ]
    run_cmd(
        [
            "docker", "exec", "-i", namenode_container, "bash", "-c",
            "/opt/hadoop/bin/hdfs dfs -mkdir -p /data/university/quarantine/dq_summary && "
            f"/opt/hadoop/bin/hdfs dfs -put -f - /data/university/quarantine/dq_summary/dq_summary_{ingestion_date}.csv",
        ],
        stdin_bytes=("\n".join(summary_lines) + "\n").encode("utf-8"),
    )

    return {
        "ingestion_date": ingestion_date,
        "all_reconciled": all_reconciled,
        "reconciliation": reconciliation,
        "quarantine_breakdown": quar_breakdown,
        "fact_partitions": part_rows,
        "derived_metrics_sanity": {
            "attendance": att_sanity[0] if att_sanity else [],
            "academic_performance": acad_sanity[0] if acad_sanity else [],
            "placements": place_sanity[0] if place_sanity else [],
        },
    }


def print_audit_report(audit: dict[str, Any]) -> None:
    print("\n================ PHASE 2 ETL RECONCILIATION SUMMARY ================")
    print(f"Ingestion Date: {audit['ingestion_date']}")
    print(f"{'Entity':<22} {'Raw':>10} {'Curated':>10} {'Quarantine':>12} {'Delta':>8}")
    print("-" * 66)
    tot_r = tot_c = tot_q = 0
    for row in audit["reconciliation"]:
        tot_r += row["raw_rows"]
        tot_c += row["curated_rows"]
        tot_q += row["quarantine_rows"]
        print(
            f"{row['entity']:<22} {row['raw_rows']:>10,} {row['curated_rows']:>10,} "
            f"{row['quarantine_rows']:>12,} {row['delta']:>8,}"
        )
    print("-" * 66)
    print(f"{'TOTAL':<22} {tot_r:>10,} {tot_c:>10,} {tot_q:>12,} {tot_r - (tot_c + tot_q):>8,}")

    print("\n--- Quarantine Breakdown by Source & Rule ---")
    print(f"{'Source Table':<26} {'Rule Code':<22} {'Count':>10}")
    print("-" * 60)
    for q in audit["quarantine_breakdown"]:
        print(f"{q['source_table']:<26} {q['dq_rule_code']:<22} {q['count']:>10,}")

    print("\n--- Curated Fact Partitions ---")
    for p in audit["fact_partitions"]:
        print(f"  {p['table']:<28} partition={p['partition']:<10} rows={p['rows']:,}")

    dm = audit["derived_metrics_sanity"]
    print("\n--- Derived Metrics Sanity ---")
    if dm["attendance"]:
        print(f"  Attendance  -> avg_pct={dm['attendance'][0]}%, below_75%_rows={int(dm['attendance'][1]):,}")
    if dm["academic_performance"]:
        print(
            f"  Academics   -> avg_cgpa={dm['academic_performance'][0]}, "
            f"backlog_rows={int(dm['academic_performance'][1]):,}, "
            f"cleared_backlogs={int(dm['academic_performance'][2]):,}"
        )
    if dm["placements"]:
        print(
            f"  Placements  -> placed_students={int(dm['placements'][0]):,}, "
            f"avg_accepted_ctc={dm['placements'][1]} LPA"
        )


def release_idle_tez_sessions(resourcemanager_container: str = "univ-resourcemanager") -> None:
    """Terminate idle Hive Tez AM sessions so YARN NodeManager has full capacity for MapReduce."""
    proc = run_cmd(
        ["docker", "exec", resourcemanager_container, "/opt/hadoop/bin/yarn", "application", "-list", "-appStates", "RUNNING"],
        check=False,
    )
    if proc.returncode != 0:
        return
    for line in proc.stdout.decode("utf-8", errors="replace").splitlines():
        if line.startswith("application_") and "\tTEZ\t" in line:
            app_id = line.split()[0]
            print(f"  [YARN] Releasing idle Tez session {app_id}...")
            run_cmd(["docker", "exec", resourcemanager_container, "/opt/hadoop/bin/yarn", "application", "-kill", app_id], check=False)


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Run Hadoop Streaming + Hive ORC Phase 2 ETL pipeline.")
    parser.add_argument("--ingestion-date", default=dt.date.today().isoformat(), help="Partition date for quarantine (YYYY-MM-DD)")
    parser.add_argument("--namenode-container", default="univ-nodemanager", help="Container used to launch Hadoop Streaming & HDFS commands")
    parser.add_argument("--hiveserver2-container", default="univ-hiveserver2", help="Docker HiveServer2 container")
    parser.add_argument("--mr-framework", choices=("local", "yarn"), default="yarn", help="MapReduce execution mode (default: yarn)")
    parser.add_argument("--skip-mr", action="store_true", help="Skip MapReduce Streaming stage and run Hive load + audit only")
    parser.add_argument("--audit-only", action="store_true", help="Run reconciliation audit only")
    args = parser.parse_args()

    mr_dir = project_root / "etl" / "mr"
    hql_path = project_root / "sql" / "hive" / "02_load_curated_orc.hql"
    logs_dir = project_root / "etl" / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)

    if not args.audit_only:
        if not args.skip_mr:
            print("=== Stage 2A-1: Staging MapReduce Scripts & Running Dimension Pass ===")
            release_idle_tez_sessions()
            stage_mr_scripts(mr_dir, args.namenode_container)
            for entity, in_dir, out_dir, reducers, lookups in DIM_JOBS:
                run_mr_job(entity, in_dir, out_dir, reducers, lookups, args.namenode_container, args.mr_framework)
                if entity in ("departments", "batches", "courses", "students"):
                    export_dimension_lookup(out_dir, f"valid_{entity}.txt", args.namenode_container)

            print("\n=== Stage 2A-2: Running Fact Pass (with Distributed-Cache FK Validation) ===")
            for entity, in_dir, out_dir, reducers, lookups in FACT_JOBS:
                run_mr_job(entity, in_dir, out_dir, reducers, lookups, args.namenode_container, args.mr_framework)

        print("\n=== Stage 2B: Loading Curated ORC Warehouse & Quarantine via HiveServer2 ===")
        release_idle_tez_sessions()
        hql_sql = hql_path.read_text(encoding="utf-8")
        run_beeline_sql(
            hql_sql,
            args.hiveserver2_container,
            database="univ_curated",
            hivevars={"INGESTION_DATE": args.ingestion_date},
        )
        print("  [OK] Loaded univ_curated.* ORC tables and univ_quarantine.dq_rejected_records")

    print("\n=== Stage 2C: Running Validation & Reconciliation Audit ===")
    audit = collect_audit_summary(args.hiveserver2_container, args.namenode_container, args.ingestion_date)
    print_audit_report(audit)

    audit_path = logs_dir / f"etl_audit_{args.ingestion_date}.json"
    audit_path.write_text(json.dumps(audit, indent=2), encoding="utf-8")
    print(f"\nAudit report written to {audit_path}")

    if not audit["all_reconciled"]:
        print("\n[WARN] Non-zero reconciliation delta detected!", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
