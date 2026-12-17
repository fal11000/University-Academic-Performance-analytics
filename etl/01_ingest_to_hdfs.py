#!/usr/bin/env python3
"""
Phase 2 - Step 1: Idempotent HDFS Raw Ingestion & Hive Raw Verification
Streams local CSVs from data/raw/ directly into /data/university/raw/<entity>/
on HDFS, verifies byte sizes and line counts against _generation_manifest.json,
applies sql/hive/01_create_tables.sql, and verifies univ_raw external tables.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

# Mapping: entity_name -> (local_csv_filename, hdfs_dir, hive_raw_table)
RAW_ENTITIES: dict[str, tuple[str, str, str]] = {
    "departments": ("departments.csv", "/data/university/raw/departments", "univ_raw.raw_departments"),
    "batches": ("batches.csv", "/data/university/raw/batches", "univ_raw.raw_batches"),
    "courses": ("courses.csv", "/data/university/raw/courses", "univ_raw.raw_courses"),
    "students": ("students.csv", "/data/university/raw/students", "univ_raw.raw_students"),
    "academic_performance": (
        "academic_performance.csv",
        "/data/university/raw/academic_performance",
        "univ_raw.raw_academic_performance",
    ),
    "attendance": ("attendance_records.csv", "/data/university/raw/attendance", "univ_raw.raw_attendance"),
    "placements": ("placement_records.csv", "/data/university/raw/placements", "univ_raw.raw_placements"),
}

CHUNK_SIZE = 4 * 1024 * 1024  # 4 MiB streaming chunks


def run_cmd(cmd: list[str], stdin_bytes: bytes | None = None, check: bool = True) -> subprocess.CompletedProcess[bytes]:
    """Execute a subprocess command returning captured stdout/stderr."""
    proc = subprocess.run(cmd, input=stdin_bytes, capture_output=True, check=False)
    if check and proc.returncode != 0:
        stderr = proc.stderr.decode("utf-8", errors="replace")
        raise RuntimeError(f"Command failed ({proc.returncode}): {' '.join(cmd)}\n{stderr}")
    return proc


def stream_file_to_hdfs(local_path: Path, hdfs_dir: str, hdfs_filename: str, namenode_container: str) -> tuple[int, int]:
    """
    Idempotently upload a local file to HDFS via stdin streaming.
    Streaming from host avoids macOS VirtioFS 'dataless' I/O errors inside containers.
    Returns (local_bytes, local_data_rows).
    """
    hdfs_target = f"{hdfs_dir}/{hdfs_filename}"
    # Ensure directory exists and remove any stale CSV files for exact idempotency
    prep_cmd = [
        "docker", "exec", namenode_container, "bash", "-c",
        f"hdfs dfs -mkdir -p '{hdfs_dir}' && hdfs dfs -rm -f '{hdfs_dir}'/*.csv >/dev/null 2>&1 || true",
    ]
    run_cmd(prep_cmd)

    put_cmd = [
        "docker", "exec", "-i", namenode_container,
        "hdfs", "dfs", "-put", "-f", "-", hdfs_target,
    ]
    proc = subprocess.Popen(put_cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    assert proc.stdin is not None

    local_bytes = 0
    newline_count = 0
    with local_path.open("rb") as f:
        while True:
            chunk = f.read(CHUNK_SIZE)
            if not chunk:
                break
            local_bytes += len(chunk)
            newline_count += chunk.count(b"\n")
            proc.stdin.write(chunk)

    proc.stdin.close()
    stderr_bytes = proc.stderr.read() if proc.stderr else b""
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(
            f"HDFS upload failed for {local_path} -> {hdfs_target} (rc={rc}): "
            f"{stderr_bytes.decode('utf-8', errors='replace')}"
        )

    # Subtract 1 for CSV header row
    local_data_rows = max(0, newline_count - 1)
    return local_bytes, local_data_rows


def get_hdfs_file_stats(hdfs_target: str, namenode_container: str) -> tuple[int, int]:
    """Return (hdfs_bytes, hdfs_data_rows) for an ingested CSV on HDFS."""
    stat_proc = run_cmd([
        "docker", "exec", namenode_container,
        "hdfs", "dfs", "-stat", "%b", hdfs_target,
    ])
    hdfs_bytes = int(stat_proc.stdout.decode("utf-8").strip())

    wc_proc = run_cmd([
        "docker", "exec", namenode_container,
        "bash", "-c", f"hdfs dfs -cat '{hdfs_target}' | wc -l",
    ])
    total_lines = int(wc_proc.stdout.decode("utf-8").strip())
    return hdfs_bytes, max(0, total_lines - 1)


def run_beeline_sql(sql_text: str, hiveserver2_container: str, database: str = "default") -> str:
    """Execute HiveQL via temp script inside container using Beeline (avoids VirtioFS & stdin EOF bugs)."""
    if not sql_text.endswith("\n"):
        sql_text += "\n"
    run_cmd(
        ["docker", "exec", "-i", hiveserver2_container, "bash", "-c", "cat > /tmp/_ingest_exec.hql"],
        stdin_bytes=sql_text.encode("utf-8"),
    )
    cmd = [
        "docker", "exec", "-e", "HADOOP_CLIENT_OPTS=-Xmx256m", hiveserver2_container,
        "beeline", "-u", f"jdbc:hive2://localhost:10000/{database}", "-n", "hive",
        "--silent=true", "--outputformat=tsv2", "-f", "/tmp/_ingest_exec.hql",
    ]
    proc = run_cmd(cmd)
    return proc.stdout.decode("utf-8", errors="replace")


def parse_tsv_single_value(output: str) -> int:
    """Extract the integer count from Beeline tsv2 output."""
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    if not lines:
        raise RuntimeError(f"Empty Beeline output: {output!r}")
    return int(lines[-1].split("\t")[0])


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Ingest raw CSV datasets to HDFS and verify univ_raw tables.")
    parser.add_argument("--raw-dir", type=Path, default=project_root / "data" / "raw", help="Local raw CSV directory")
    parser.add_argument("--ddl-path", type=Path, default=project_root / "sql" / "hive" / "01_create_tables.sql", help="Hive DDL script")
    parser.add_argument("--namenode-container", default="univ-namenode", help="Docker container name for NameNode")
    parser.add_argument("--hiveserver2-container", default="univ-hiveserver2", help="Docker container name for HiveServer2")
    parser.add_argument("--skip-ddl", action="store_true", help="Skip re-running 01_create_tables.sql")
    args = parser.parse_args()

    manifest_path = args.raw_dir / "_generation_manifest.json"
    manifest: dict[str, Any] = {}
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest_counts: dict[str, int] = manifest.get("row_counts", {})

    print("=== Step 1: Streaming Local CSVs to HDFS ===")
    summary_rows: list[dict[str, Any]] = []

    for entity, (filename, hdfs_dir, hive_table) in RAW_ENTITIES.items():
        local_file = args.raw_dir / filename
        if not local_file.exists():
            raise FileNotFoundError(f"Missing local raw dataset: {local_file}")

        local_bytes, local_rows = stream_file_to_hdfs(local_file, hdfs_dir, filename, args.namenode_container)
        hdfs_target = f"{hdfs_dir}/{filename}"
        hdfs_bytes, hdfs_rows = get_hdfs_file_stats(hdfs_target, args.namenode_container)

        if local_bytes != hdfs_bytes or local_rows != hdfs_rows:
            raise RuntimeError(
                f"HDFS verification mismatch for {entity}: "
                f"local=({local_bytes}B, {local_rows} rows) vs hdfs=({hdfs_bytes}B, {hdfs_rows} rows)"
            )
        if entity in manifest_counts and manifest_counts[entity] != hdfs_rows:
            raise RuntimeError(
                f"Manifest mismatch for {entity}: manifest={manifest_counts[entity]} vs hdfs={hdfs_rows}"
            )

        summary_rows.append({
            "entity": entity,
            "hdfs_path": hdfs_target,
            "bytes": hdfs_bytes,
            "hdfs_rows": hdfs_rows,
            "hive_table": hive_table,
        })
        print(f"  [OK] {entity:<21} -> {hdfs_target} ({hdfs_bytes:,} bytes, {hdfs_rows:,} data rows)")

    if not args.skip_ddl:
        print("\n=== Step 2: Executing HiveQL DDL (01_create_tables.sql) ===")
        ddl_sql = args.ddl_path.read_text(encoding="utf-8")
        run_beeline_sql(ddl_sql, args.hiveserver2_container, database="default")
        print(f"  [OK] Applied {args.ddl_path.name}")

    print("\n=== Step 3: Verifying univ_raw External Tables via HiveServer2 ===")
    union_parts = [
        f"SELECT '{row['entity']}' AS entity_name, COUNT(*) AS hive_rows FROM {row['hive_table']}"
        for row in summary_rows
    ]
    count_sql = " UNION ALL ".join(union_parts) + ";"
    out = run_beeline_sql(count_sql, args.hiveserver2_container, database="univ_raw")

    hive_counts: dict[str, int] = {}
    for line in out.splitlines():
        parts = line.strip().split("\t")
        if len(parts) == 2 and parts[0] != "entity_name":
            hive_counts[parts[0]] = int(parts[1])

    print(f"\n{'Entity':<22} {'HDFS Rows':>12} {'Hive Raw Rows':>14} {'Size (Bytes)':>15} {'Status':>8}")
    print("-" * 76)
    all_match = True
    for row in summary_rows:
        ent = row["entity"]
        h_rows = hive_counts.get(ent, -1)
        ok = h_rows == row["hdfs_rows"]
        all_match = all_match and ok
        status = "PASS" if ok else "FAIL"
        print(f"{ent:<22} {row['hdfs_rows']:>12,} {h_rows:>14,} {row['bytes']:>15,} {status:>8}")

    if not all_match:
        sys.exit(1)

    print("\nHDFS ingestion and univ_raw verification completed with 100% row-count match.")


if __name__ == "__main__":
    main()
