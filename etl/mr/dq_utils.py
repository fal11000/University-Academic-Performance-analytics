# -*- coding: utf-8 -*-
"""
Shared Data Quality & Normalization Utilities for Hadoop Streaming (Phase 2).
Written to be 100% compatible with both Python 2.7.5 (Hadoop NodeManager)
and Python 3.x (host verification & unit tests).
"""

from __future__ import print_function

import datetime
import json
import math
import os
import re

NULL_TOKENS = set(["", "null", "n/a", "na", "nan", "none", "?"])
DATE_FORMATS = ("%Y-%m-%d", "%d/%m/%Y", "%m-%d-%Y", "%d-%b-%Y")
VALID_GRADES = set(["O", "A+", "A", "B+", "B", "C", "P", "F", "AB"])
VALID_PLACEMENT_STATUSES = set(["PLACED", "UNPLACED", "HIGHER_STUDIES", "NOT_ELIGIBLE", "OPTED_OUT"])
HIVE_NULL = "\\N"


def is_null_token(val):
    if val is None:
        return True
    return val.strip().lower() in NULL_TOKENS


def clean_str(val):
    """Trim whitespace, collapse internal spaces, strip tabs/newlines, or return '' for null tokens."""
    if is_null_token(val):
        return ""
    cleaned = re.sub(r"[\t\r\n]+", " ", val.strip())
    cleaned = re.sub(r"\s{2,}", " ", cleaned)
    return cleaned


def norm_upper(val):
    return clean_str(val).upper()


def hive_nullable(val):
    s = clean_str(val)
    return s if s else HIVE_NULL


def norm_bool(val):
    s = clean_str(val).lower()
    if s in ("true", "1", "yes", "y"):
        return "true"
    if s in ("false", "0", "no", "n"):
        return "false"
    return None


def norm_gender(val):
    s = clean_str(val).upper()
    if not s:
        return "UNKNOWN"
    if s in ("M", "MALE"):
        return "M"
    if s in ("F", "FEMALE"):
        return "F"
    if s in ("OTHER", "O", "NON-BINARY", "NB"):
        return "OTHER"
    return None


def parse_date_strict(val):
    """Strictly parse multi-format dates; rejects invalid calendar dates like 2024-02-30."""
    s = clean_str(val)
    if not s:
        return None
    for fmt in DATE_FORMATS:
        try:
            parsed = datetime.datetime.strptime(s, fmt).date()
            if 1940 <= parsed.year <= 2035:
                return parsed.strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def parse_timestamp_str(val, fallback_date=None):
    """Normalize timestamp strings (returns 'YYYY-MM-DD HH:MM:SS' or fallback)."""
    s = clean_str(val)
    if s:
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
            try:
                parsed = datetime.datetime.strptime(s, fmt)
                return parsed.strftime("%Y-%m-%d %H:%M:%S")
            except ValueError:
                continue
        # Handle date part in alt formats followed by time
        date_part = parse_date_strict(s.split(" ")[0])
        if date_part:
            return date_part + " 00:00:00"
    if fallback_date:
        return fallback_date + " 00:00:00"
    return "1970-01-01 00:00:00"


def parse_int_strict(val):
    s = clean_str(val)
    if not s:
        return None
    try:
        return int(s)
    except ValueError:
        return None


def parse_float_strict(val):
    s = clean_str(val)
    if not s:
        return None
    try:
        num = float(s)
        if math.isnan(num) or math.isinf(num):
            return None
        return num
    except ValueError:
        return None


def attendance_threshold_metrics(att_pct):
    """Return (below_threshold_flag, threshold_band) per 75% university policy."""
    if att_pct < 65.0:
        return "true", "CRITICAL (<65%)"
    if att_pct < 75.0:
        return "true", "WARNING (65-74.9%)"
    return "false", "SAFE (>=75%)"


def load_lookup_set(filename):
    """Load valid keys from Distributed Cache file if present in working directory."""
    keys = set()
    if not filename or not os.path.exists(filename):
        return keys
    with open(filename, "r") as fh:
        for line in fh:
            item = line.strip().upper()
            if item:
                keys.add(item)
    return keys


def safe_tab_field(val):
    if val is None:
        return ""
    return re.sub(r"[\t\r\n]+", " ", str(val))


def build_raw_json(headers, row):
    payload = {}
    for idx, col_name in enumerate(headers):
        payload[col_name] = row[idx] if idx < len(row) else ""
    return json.dumps(payload, sort_keys=True, ensure_ascii=True)


def emit_quarantine(source_table, business_key, rule_code, reason, raw_json, uid):
    """Emit a quarantine record keyed uniquely so reducer never drops rejected rows."""
    key = "Q|" + safe_tab_field(uid)
    out = [
        key,
        safe_tab_field(source_table),
        safe_tab_field(business_key if business_key else "UNKNOWN"),
        safe_tab_field(rule_code),
        safe_tab_field(reason),
        raw_json,
    ]
    print("\t".join(out))


def emit_clean(dedupe_key, sort_ts, raw_json, clean_cols):
    """Emit a candidate clean record keyed by business key for reducer deduplication."""
    key = "C|" + safe_tab_field(dedupe_key)
    out = [key, safe_tab_field(sort_ts), raw_json] + [
        safe_tab_field(c) for c in clean_cols
    ]
    print("\t".join(out))
