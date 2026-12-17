#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
Hadoop Streaming Reducer (Phase 2): Business-Key Deduplication & Quarantine Pass-Through.
Expects Mapper keys sorted by Hadoop Shuffle:
  - 'C\\t<dedupe_key>\\t<sort_ts>\\t<raw_json>\\t<clean_cols...>'
  - 'Q\\t<uid>\\t<source_table>\\t<business_key>\\t<rule_code>\\t<reason>\\t<raw_json>'
Emits final tab-delimited staging lines prefixed by 'C' (clean) or 'Q' (quarantine).
Compatible with Python 2.7.5 (Hadoop cluster) and Python 3.x.
"""

from __future__ import print_function

import os
import sys

ENTITY_SOURCE_TABLE = {
    "departments": "raw_departments",
    "batches": "raw_batches",
    "courses": "raw_courses",
    "students": "raw_students",
    "academic_performance": "raw_academic_performance",
    "attendance": "raw_attendance",
    "placements": "raw_placements",
}


def flush_clean_group(source_table, key, records):
    """Keep latest record for a business key; route redundant duplicates to quarantine."""
    if not records:
        return
    # Sort descending by (sort_ts, clean_payload) for deterministic winner selection
    records.sort(key=lambda item: (item[0], item[2]), reverse=True)
    _, _, winner_payload = records[0]
    print("C\t" + winner_payload)

    for _, raw_json, _ in records[1:]:
        print("\t".join([
            "Q",
            source_table,
            key,
            "DQ_DUPLICATE_KEY",
            "Duplicate business key detected during MapReduce deduplication",
            raw_json,
        ]))


def main():
    entity = os.environ.get("ETL_ENTITY") or (sys.argv[1] if len(sys.argv) > 1 else "")
    source_table = ENTITY_SOURCE_TABLE.get(entity, "raw_" + entity)

    current_key = None
    group_records = []

    for raw_line in sys.stdin:
        line = raw_line.rstrip("\r\n")
        if not line or "\t" not in line:
            continue

        key_field, rest = line.split("\t", 1)

        if key_field.startswith("Q|"):
            if current_key is not None:
                flush_clean_group(source_table, current_key, group_records)
                current_key = None
                group_records = []
            # rest: source_table \t business_key \t rule_code \t reason \t raw_json
            print("Q\t" + rest)
            continue

        if key_field.startswith("C|"):
            dedupe_key = key_field[2:]
            parts = rest.split("\t", 2)
            if len(parts) != 3:
                continue
            sort_ts, raw_json, clean_payload = parts
            if current_key == dedupe_key:
                group_records.append((sort_ts, raw_json, clean_payload))
            else:
                if current_key is not None:
                    flush_clean_group(source_table, current_key, group_records)
                current_key = dedupe_key
                group_records = [(sort_ts, raw_json, clean_payload)]

    if current_key is not None:
        flush_clean_group(source_table, current_key, group_records)


if __name__ == "__main__":
    main()
