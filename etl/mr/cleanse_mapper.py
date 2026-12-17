#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
Hadoop Streaming Mapper (Phase 2): Normalization, Schema/Type Validation,
Range Checks, and Distributed-Cache Referential Integrity Checks.
Compatible with Python 2.7.5 (Hadoop cluster) and Python 3.x.
"""

from __future__ import print_function

import csv
import os
import re
import sys

# Ensure sibling module import works in Hadoop Distributed Cache working directory
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.getcwd())

import dq_utils as dq

EXPECTED_HEADERS = {
    "departments": [
        "department_code", "department_name", "school_name",
        "hod_name", "established_year", "accreditation_status",
    ],
    "batches": [
        "batch_id", "batch_year", "program_code", "program_name",
        "duration_years", "graduation_year", "curriculum_version",
    ],
    "courses": [
        "course_id", "course_code", "course_name", "department_code", "credits",
        "semester_offered", "course_type", "max_internal_marks", "max_external_marks", "is_active",
    ],
    "students": [
        "student_id", "roll_number", "full_name", "gender", "date_of_birth",
        "email", "phone", "department_code", "batch_id", "admission_type",
        "entry_exam_percentile", "scholarship_flag", "academic_status", "created_at",
    ],
    "academic_performance": [
        "record_id", "student_id", "course_id", "department_code", "batch_id",
        "academic_year", "semester_no", "attempt_no", "internal_marks", "external_marks",
        "total_marks", "grade_letter", "grade_points", "credits_registered",
        "credits_earned", "is_backlog", "exam_date", "updated_at",
    ],
    "attendance": [
        "attendance_id", "student_id", "course_id", "department_code", "batch_id",
        "academic_year", "semester_no", "attendance_month", "classes_held",
        "classes_attended", "medical_excused_classes", "attendance_pct", "recorded_at",
    ],
    "placements": [
        "placement_id", "student_id", "department_code", "batch_id", "placement_year",
        "drive_id", "offer_rank", "placement_status", "company_name", "industry_sector",
        "job_role", "offer_type", "ctc_lpa", "base_salary_lpa", "joining_location",
        "offer_date", "is_accepted_offer", "cgpa_at_placement",
        "active_backlogs_at_placement", "avg_attendance_pct_snapshot",
    ],
}

ACAD_YEAR_RE = re.compile(r"^\d{4}-\d{2}$")
ATT_MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def process_departments(row, raw_json, uid, lookups):
    dept_code = dq.norm_upper(row[0])
    dept_name = dq.clean_str(row[1])
    school_name = dq.clean_str(row[2])
    hod_name = dq.clean_str(row[3])
    est_year = dq.parse_int_strict(row[4])
    accred = dq.clean_str(row[5])

    if not dept_code or not dept_name or not school_name:
        dq.emit_quarantine("raw_departments", dept_code, "DQ_MISSING_REQUIRED", "Missing department code/name/school", raw_json, uid)
        return
    if est_year is None or est_year < 1900 or est_year > 2030:
        dq.emit_quarantine("raw_departments", dept_code, "DQ_OUT_OF_RANGE", "Invalid established_year: " + str(row[4]), raw_json, uid)
        return

    dq.emit_clean(dept_code, "0", raw_json, [
        dept_code, dept_name, school_name,
        hod_name if hod_name else dq.HIVE_NULL, str(est_year),
        accred if accred else dq.HIVE_NULL,
    ])


def process_batches(row, raw_json, uid, lookups):
    batch_id = dq.norm_upper(row[0])
    batch_year = dq.parse_int_strict(row[1])
    prog_code = dq.norm_upper(row[2])
    prog_name = dq.clean_str(row[3])
    dur_years = dq.parse_int_strict(row[4])
    grad_year = dq.parse_int_strict(row[5])
    curr_ver = dq.norm_upper(row[6])

    if not batch_id or not prog_code or not prog_name:
        dq.emit_quarantine("raw_batches", batch_id, "DQ_MISSING_REQUIRED", "Missing batch_id/program metadata", raw_json, uid)
        return
    if batch_year is None or grad_year is None or dur_years is None or dur_years < 1 or dur_years > 6:
        dq.emit_quarantine("raw_batches", batch_id, "DQ_OUT_OF_RANGE", "Invalid batch/graduation/duration years", raw_json, uid)
        return

    dq.emit_clean(batch_id, "0", raw_json, [
        batch_id, str(batch_year), prog_code, prog_name,
        str(dur_years), str(grad_year), curr_ver if curr_ver else dq.HIVE_NULL,
    ])


def process_courses(row, raw_json, uid, lookups):
    course_id = dq.norm_upper(row[0])
    course_code = dq.norm_upper(row[1])
    course_name = dq.clean_str(row[2])
    dept_code = dq.norm_upper(row[3])
    credits = dq.parse_int_strict(row[4])
    sem_offered = dq.parse_int_strict(row[5])
    course_type = dq.norm_upper(row[6])
    max_int = dq.parse_int_strict(row[7])
    max_ext = dq.parse_int_strict(row[8])
    is_active = dq.norm_bool(row[9])

    if not course_id or not course_code or not course_name or not dept_code:
        dq.emit_quarantine("raw_courses", course_id, "DQ_MISSING_REQUIRED", "Missing required course identifier or department", raw_json, uid)
        return
    if lookups["departments"] and dept_code not in lookups["departments"]:
        dq.emit_quarantine("raw_courses", course_id, "DQ_ORPHAN_FK", "Unmapped department_code: " + dept_code, raw_json, uid)
        return
    if credits is None or credits < 1 or credits > 10 or sem_offered is None or sem_offered < 1 or sem_offered > 8:
        dq.emit_quarantine("raw_courses", course_id, "DQ_OUT_OF_RANGE", "Invalid course credits or semester_offered", raw_json, uid)
        return
    if max_int is None or max_ext is None or max_int < 0 or max_ext < 0 or is_active is None:
        dq.emit_quarantine("raw_courses", course_id, "DQ_INVALID_TYPE", "Invalid marks cap or is_active flag", raw_json, uid)
        return

    dq.emit_clean(course_id, "0", raw_json, [
        course_id, course_code, course_name, dept_code, str(credits),
        str(sem_offered), course_type if course_type else "CORE",
        str(max_int), str(max_ext), is_active,
    ])


def process_students(row, raw_json, uid, lookups):
    student_id = dq.norm_upper(row[0])
    roll_no = dq.norm_upper(row[1])
    full_name = dq.clean_str(row[2])
    gender = dq.norm_gender(row[3])
    dob = dq.parse_date_strict(row[4])
    email = dq.clean_str(row[5]).lower()
    phone = dq.clean_str(row[6])
    dept_code = dq.norm_upper(row[7])
    batch_id = dq.norm_upper(row[8])
    adm_type = dq.norm_upper(row[9])
    entry_pct_raw = dq.clean_str(row[10])
    scholarship = dq.norm_bool(row[11])
    acad_status = dq.norm_upper(row[12])
    created_at = dq.parse_timestamp_str(row[13])

    if not student_id or not roll_no or not full_name or not dept_code or not batch_id:
        dq.emit_quarantine("raw_students", student_id, "DQ_MISSING_REQUIRED", "Missing required student/department/batch ID", raw_json, uid)
        return
    if dob is None:
        dq.emit_quarantine("raw_students", student_id, "DQ_INVALID_DATE", "Unparseable/invalid date_of_birth: " + str(row[4]), raw_json, uid)
        return
    if gender is None:
        dq.emit_quarantine("raw_students", student_id, "DQ_INVALID_TYPE", "Unrecognized gender value: " + str(row[3]), raw_json, uid)
        return
    if lookups["departments"] and dept_code not in lookups["departments"]:
        dq.emit_quarantine("raw_students", student_id, "DQ_ORPHAN_FK", "Unmapped department_code: " + dept_code, raw_json, uid)
        return
    if lookups["batches"] and batch_id not in lookups["batches"]:
        dq.emit_quarantine("raw_students", student_id, "DQ_ORPHAN_FK", "Unmapped batch_id: " + batch_id, raw_json, uid)
        return

    entry_pct_out = dq.HIVE_NULL
    if entry_pct_raw:
        pct_val = dq.parse_float_strict(entry_pct_raw)
        if pct_val is None or pct_val < 0.0 or pct_val > 100.0:
            dq.emit_quarantine("raw_students", student_id, "DQ_OUT_OF_RANGE", "Invalid entry_exam_percentile: " + entry_pct_raw, raw_json, uid)
            return
        entry_pct_out = "{:.2f}".format(pct_val)

    if scholarship is None:
        scholarship = "false"

    dq.emit_clean(student_id, created_at, raw_json, [
        student_id, roll_no, full_name, gender, dob,
        email if email else dq.HIVE_NULL, phone if phone else dq.HIVE_NULL,
        dept_code, batch_id, adm_type if adm_type else "MERIT",
        entry_pct_out, scholarship, acad_status if acad_status else "ACTIVE", created_at,
    ])


def process_academic_performance(row, raw_json, uid, lookups):
    record_id = dq.norm_upper(row[0])
    student_id = dq.norm_upper(row[1])
    course_id = dq.norm_upper(row[2])
    dept_code = dq.norm_upper(row[3])
    batch_id = dq.norm_upper(row[4])
    acad_year = dq.clean_str(row[5])
    sem_no = dq.parse_int_strict(row[6])
    attempt_no = dq.parse_int_strict(row[7])
    internal_m = dq.parse_float_strict(row[8])
    external_m = dq.parse_float_strict(row[9])
    total_m = dq.parse_float_strict(row[10])
    grade = dq.norm_upper(row[11])
    grade_pts = dq.parse_float_strict(row[12])
    cr_reg = dq.parse_int_strict(row[13])
    cr_earned = dq.parse_int_strict(row[14])
    is_bl = dq.norm_bool(row[15])
    exam_date = dq.parse_date_strict(row[16])
    updated_at = dq.parse_timestamp_str(row[17], fallback_date=exam_date)

    if not record_id or not student_id or not course_id or not dept_code or not batch_id or not grade:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_MISSING_REQUIRED", "Missing key identifiers or grade_letter", raw_json, uid)
        return
    if internal_m is None or external_m is None or total_m is None or grade_pts is None or cr_reg is None or cr_earned is None or is_bl is None:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_MISSING_REQUIRED", "Missing/non-numeric marks, credits, or backlog flag", raw_json, uid)
        return
    if exam_date is None:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_INVALID_DATE", "Invalid exam_date: " + str(row[16]), raw_json, uid)
        return
    if not ACAD_YEAR_RE.match(acad_year) or sem_no is None or sem_no < 1 or sem_no > 8 or attempt_no is None or attempt_no < 1:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_OUT_OF_RANGE", "Invalid academic_year/semester_no/attempt_no", raw_json, uid)
        return
    if internal_m < 0.0 or internal_m > 40.0 or external_m < 0.0 or external_m > 60.0 or total_m < 0.0 or total_m > 100.0:
        dq.emit_quarantine(
            "raw_academic_performance", record_id, "DQ_OUT_OF_RANGE",
            "Marks out of bounds: internal={0}, external={1}, total={2}".format(internal_m, external_m, total_m),
            raw_json, uid,
        )
        return
    if grade not in dq.VALID_GRADES or grade_pts < 0.0 or grade_pts > 10.0:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_OUT_OF_RANGE", "Invalid grade_letter or grade_points", raw_json, uid)
        return

    # Referential integrity checks via Distributed Cache
    if lookups["students"] and student_id not in lookups["students"]:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_ORPHAN_FK", "Unmapped student_id: " + student_id, raw_json, uid)
        return
    if lookups["courses"] and course_id not in lookups["courses"]:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_ORPHAN_FK", "Unmapped course_id: " + course_id, raw_json, uid)
        return
    if lookups["departments"] and dept_code not in lookups["departments"]:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_ORPHAN_FK", "Unmapped department_code: " + dept_code, raw_json, uid)
        return
    if lookups["batches"] and batch_id not in lookups["batches"]:
        dq.emit_quarantine("raw_academic_performance", record_id, "DQ_ORPHAN_FK", "Unmapped batch_id: " + batch_id, raw_json, uid)
        return

    dedupe_key = "{0}|{1}|{2}|{3}|{4}".format(student_id, course_id, acad_year, sem_no, attempt_no)
    dq.emit_clean(dedupe_key, updated_at, raw_json, [
        record_id, student_id, course_id, dept_code, batch_id, acad_year,
        str(sem_no), str(attempt_no),
        "{:.2f}".format(internal_m), "{:.2f}".format(external_m), "{:.2f}".format(total_m),
        grade, "{:.2f}".format(grade_pts), str(cr_reg), str(cr_earned),
        is_bl, exam_date, updated_at,
    ])


def process_attendance(row, raw_json, uid, lookups):
    att_id = dq.norm_upper(row[0])
    student_id = dq.norm_upper(row[1])
    course_id = dq.norm_upper(row[2])
    dept_code = dq.norm_upper(row[3])
    batch_id = dq.norm_upper(row[4])
    acad_year = dq.clean_str(row[5])
    sem_no = dq.parse_int_strict(row[6])
    att_month = dq.clean_str(row[7])
    held = dq.parse_int_strict(row[8])
    attended = dq.parse_int_strict(row[9])
    med_excused = dq.parse_int_strict(row[10])
    raw_pct = dq.parse_float_strict(row[11])
    recorded_at = dq.parse_timestamp_str(row[12])

    if not att_id or not student_id or not course_id or not dept_code or not batch_id:
        dq.emit_quarantine("raw_attendance", att_id, "DQ_MISSING_REQUIRED", "Missing required attendance identifiers", raw_json, uid)
        return
    if held is None or attended is None or med_excused is None or raw_pct is None:
        dq.emit_quarantine("raw_attendance", att_id, "DQ_MISSING_REQUIRED", "Missing or non-numeric attendance counts/percentage", raw_json, uid)
        return
    if not ACAD_YEAR_RE.match(acad_year) or not ATT_MONTH_RE.match(att_month) or sem_no is None or sem_no < 1 or sem_no > 8:
        dq.emit_quarantine("raw_attendance", att_id, "DQ_INVALID_DATE", "Invalid academic_year/semester_no/attendance_month", raw_json, uid)
        return
    if held <= 0 or attended < 0 or med_excused < 0 or attended > held or raw_pct < 0.0 or raw_pct > 100.0:
        dq.emit_quarantine(
            "raw_attendance", att_id, "DQ_OUT_OF_RANGE",
            "Attendance out of range: held={0}, attended={1}, raw_pct={2}".format(held, attended, raw_pct),
            raw_json, uid,
        )
        return

    if lookups["students"] and student_id not in lookups["students"]:
        dq.emit_quarantine("raw_attendance", att_id, "DQ_ORPHAN_FK", "Unmapped student_id: " + student_id, raw_json, uid)
        return
    if lookups["courses"] and course_id not in lookups["courses"]:
        dq.emit_quarantine("raw_attendance", att_id, "DQ_ORPHAN_FK", "Unmapped course_id: " + course_id, raw_json, uid)
        return
    if lookups["departments"] and dept_code not in lookups["departments"]:
        dq.emit_quarantine("raw_attendance", att_id, "DQ_ORPHAN_FK", "Unmapped department_code: " + dept_code, raw_json, uid)
        return
    if lookups["batches"] and batch_id not in lookups["batches"]:
        dq.emit_quarantine("raw_attendance", att_id, "DQ_ORPHAN_FK", "Unmapped batch_id: " + batch_id, raw_json, uid)
        return

    # Recompute canonical attendance_pct & threshold band
    effective_att = min(held, attended + med_excused)
    calc_pct = round(100.0 * float(effective_att) / float(held), 2)
    below_flag, band = dq.attendance_threshold_metrics(calc_pct)

    dedupe_key = "{0}|{1}|{2}|{3}|{4}".format(student_id, course_id, acad_year, sem_no, att_month)
    dq.emit_clean(dedupe_key, recorded_at, raw_json, [
        att_id, student_id, course_id, dept_code, batch_id, acad_year,
        str(sem_no), att_month, str(held), str(attended), str(med_excused),
        "{:.2f}".format(calc_pct), below_flag, band, recorded_at,
    ])


def process_placements(row, raw_json, uid, lookups):
    place_id = dq.norm_upper(row[0])
    student_id = dq.norm_upper(row[1])
    dept_code = dq.norm_upper(row[2])
    batch_id = dq.norm_upper(row[3])
    place_year = dq.parse_int_strict(row[4])
    drive_id = dq.norm_upper(row[5])
    offer_rank = dq.parse_int_strict(row[6])
    status = dq.norm_upper(row[7])
    company = dq.clean_str(row[8])
    sector = dq.clean_str(row[9])
    role = dq.clean_str(row[10])
    offer_type = dq.norm_upper(row[11])
    ctc_raw = dq.clean_str(row[12])
    base_raw = dq.clean_str(row[13])
    location = dq.clean_str(row[14])
    offer_date_raw = dq.clean_str(row[15])
    is_accepted = dq.norm_bool(row[16])
    cgpa_snap = dq.parse_float_strict(row[17])
    backlogs_snap = dq.parse_int_strict(row[18])
    att_snap = dq.parse_float_strict(row[19])

    if not place_id or not student_id or not dept_code or not batch_id or place_year is None or not status:
        dq.emit_quarantine("raw_placements", place_id, "DQ_MISSING_REQUIRED", "Missing placement key/student/year/status", raw_json, uid)
        return
    if status not in dq.VALID_PLACEMENT_STATUSES:
        dq.emit_quarantine("raw_placements", place_id, "DQ_INVALID_TYPE", "Invalid placement_status: " + status, raw_json, uid)
        return
    if offer_rank is None or offer_rank < 0 or is_accepted is None:
        dq.emit_quarantine("raw_placements", place_id, "DQ_INVALID_TYPE", "Invalid offer_rank or is_accepted_offer", raw_json, uid)
        return
    if cgpa_snap is None or cgpa_snap < 0.0 or cgpa_snap > 10.0 or backlogs_snap is None or backlogs_snap < 0 or att_snap is None or att_snap < 0.0 or att_snap > 100.0:
        dq.emit_quarantine("raw_placements", place_id, "DQ_OUT_OF_RANGE", "Invalid snapshot CGPA/backlogs/attendance", raw_json, uid)
        return

    if status == "PLACED":
        ctc_val = dq.parse_float_strict(ctc_raw)
        base_val = dq.parse_float_strict(base_raw)
        offer_date = dq.parse_date_strict(offer_date_raw)
        if not company or ctc_val is None or base_val is None:
            dq.emit_quarantine("raw_placements", place_id, "DQ_MISSING_REQUIRED", "Placed record missing company_name/ctc_lpa/base_salary_lpa", raw_json, uid)
            return
        if offer_date is None:
            dq.emit_quarantine("raw_placements", place_id, "DQ_INVALID_DATE", "Invalid offer_date: " + offer_date_raw, raw_json, uid)
            return
        if ctc_val <= 0.0 or ctc_val > 150.0 or base_val < 0.0 or base_val > ctc_val:
            dq.emit_quarantine(
                "raw_placements", place_id, "DQ_OUT_OF_RANGE",
                "CTC/base out of LPA range (0, 150]: ctc={0}, base={1}".format(ctc_val, base_val),
                raw_json, uid,
            )
            return
        ctc_out = "{:.2f}".format(ctc_val)
        base_out = "{:.2f}".format(base_val)
        offer_date_out = offer_date
        drive_out = drive_id if drive_id else dq.HIVE_NULL
        company_out = company
        sector_out = sector if sector else dq.HIVE_NULL
        role_out = role if role else dq.HIVE_NULL
        offer_type_out = offer_type if offer_type else "FULL_TIME"
        loc_out = location if location else dq.HIVE_NULL
    else:
        ctc_out = "0.00"
        base_out = "0.00"
        offer_date_out = dq.HIVE_NULL
        drive_out = dq.HIVE_NULL
        company_out = dq.HIVE_NULL
        sector_out = dq.HIVE_NULL
        role_out = dq.HIVE_NULL
        offer_type_out = dq.HIVE_NULL
        loc_out = dq.HIVE_NULL

    if lookups["students"] and student_id not in lookups["students"]:
        dq.emit_quarantine("raw_placements", place_id, "DQ_ORPHAN_FK", "Unmapped student_id: " + student_id, raw_json, uid)
        return
    if lookups["departments"] and dept_code not in lookups["departments"]:
        dq.emit_quarantine("raw_placements", place_id, "DQ_ORPHAN_FK", "Unmapped department_code: " + dept_code, raw_json, uid)
        return
    if lookups["batches"] and batch_id not in lookups["batches"]:
        dq.emit_quarantine("raw_placements", place_id, "DQ_ORPHAN_FK", "Unmapped batch_id: " + batch_id, raw_json, uid)
        return

    dedupe_key = "{0}|{1}|{2}".format(student_id, place_year, offer_rank)
    sort_ts = offer_date_out if offer_date_out != dq.HIVE_NULL else "{0}-01-01".format(place_year)
    dq.emit_clean(dedupe_key, sort_ts, raw_json, [
        place_id, student_id, dept_code, batch_id, str(place_year),
        drive_out, str(offer_rank), status, company_out, sector_out,
        role_out, offer_type_out, ctc_out, base_out, loc_out,
        offer_date_out, is_accepted, "{:.2f}".format(cgpa_snap),
        str(backlogs_snap), "{:.2f}".format(att_snap),
    ])


HANDLERS = {
    "departments": process_departments,
    "batches": process_batches,
    "courses": process_courses,
    "students": process_students,
    "academic_performance": process_academic_performance,
    "attendance": process_attendance,
    "placements": process_placements,
}


def main():
    entity = os.environ.get("ETL_ENTITY") or (sys.argv[1] if len(sys.argv) > 1 else "")
    if entity not in HANDLERS:
        sys.stderr.write("Unsupported or missing ETL_ENTITY: {0}\n".format(entity))
        sys.exit(2)

    expected_header = EXPECTED_HEADERS[entity]
    handler = HANDLERS[entity]
    lookups = {
        "departments": dq.load_lookup_set("valid_departments.txt"),
        "batches": dq.load_lookup_set("valid_batches.txt"),
        "courses": dq.load_lookup_set("valid_courses.txt"),
        "students": dq.load_lookup_set("valid_students.txt"),
    }

    pid = os.getpid()
    reader = csv.reader(sys.stdin)
    for line_no, row in enumerate(reader, 1):
        if not row:
            continue
        if row == expected_header:
            continue

        uid = "{0}_{1}".format(pid, line_no)
        raw_json = dq.build_raw_json(expected_header, row)
        if len(row) != len(expected_header):
            dq.emit_quarantine(
                "raw_" + entity, row[0] if row else "", "DQ_SCHEMA_MISMATCH",
                "Expected {0} columns, got {1}".format(len(expected_header), len(row)),
                raw_json, uid,
            )
            continue

        handler(row, raw_json, uid, lookups)


if __name__ == "__main__":
    main()
