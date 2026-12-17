#!/usr/bin/env python3
"""
Synthetic University Dataset Generator (Phase 1)
Generates realistic multi-department, multi-batch CSV datasets with controlled
data-quality anomalies (missing values, duplicates, casing/date drift,
out-of-range values, and orphan IDs) to validate Phase 2 ETL cleansing & quarantine.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import random
from collections import defaultdict
from pathlib import Path
from typing import Any

DEPARTMENTS = [
    ("CSE", "Computer Science and Engineering", "School of Computing", "Dr. A. Kulkarni", 2001, "NBA Tier-1"),
    ("IT", "Information Technology", "School of Computing", "Dr. R. Menon", 2004, "NBA Tier-1"),
    ("AI_DS", "Artificial Intelligence and Data Science", "School of Computing", "Dr. S. Iyer", 2019, "NAAC A+"),
    ("ECE", "Electronics and Communication Engineering", "School of Engineering", "Dr. V. Sharma", 1998, "NBA Tier-1"),
    ("EEE", "Electrical and Electronics Engineering", "School of Engineering", "Dr. K. Nair", 1998, "NAAC A+"),
    ("MECH", "Mechanical Engineering", "School of Engineering", "Dr. P. Deshmukh", 1995, "NBA Tier-1"),
    ("CIVIL", "Civil Engineering", "School of Engineering", "Dr. M. Rao", 1995, "NAAC A+"),
    ("MBA", "Master of Business Administration", "School of Management", "Dr. N. Chatterjee", 2006, "AACSB"),
]

# Department profiles: (placement probability boost, base median CTC in LPA, academic shift, attendance shift)
DEPT_PROFILE = {
    "MBA": (0.12, 12.4, 0.090, 0.045),
    "AI_DS": (0.15, 13.2, 0.075, 0.035),
    "CSE": (0.14, 12.2, 0.055, 0.025),
    "IT": (0.09, 10.2, 0.015, 0.005),
    "ECE": (0.03, 8.6, -0.025, -0.015),
    "EEE": (-0.02, 7.8, -0.055, -0.030),
    "MECH": (-0.06, 6.9, -0.085, -0.045),
    "CIVIL": (-0.09, 6.3, -0.105, -0.060),
}

PROG_ACAD_SHIFT = {
    "BTECH": 0.000,
    "MTECH": 0.085,
    "MBA": 0.035,
}

BATCH_ACAD_SHIFT = {
    2021: -0.060,
    2022: -0.025,
    2023: 0.010,
    2024: 0.035,
    2025: 0.055,
}

BATCH_SPECS = [
    ("B2021_BTECH", 2021, "BTECH", "Bachelor of Technology", 4, 2025, "R20"),
    ("B2022_BTECH", 2022, "BTECH", "Bachelor of Technology", 4, 2026, "R20"),
    ("B2023_BTECH", 2023, "BTECH", "Bachelor of Technology", 4, 2027, "R23"),
    ("B2024_BTECH", 2024, "BTECH", "Bachelor of Technology", 4, 2028, "R23"),
    ("B2025_BTECH", 2025, "BTECH", "Bachelor of Technology", 4, 2029, "R23"),
    ("B2023_MTECH", 2023, "MTECH", "Master of Technology", 2, 2025, "PG22"),
    ("B2024_MTECH", 2024, "MTECH", "Master of Technology", 2, 2026, "PG22"),
    ("B2024_MBA", 2024, "MBA", "Master of Business Administration", 2, 2026, "MBA23"),
    ("B2025_MBA", 2025, "MBA", "Master of Business Administration", 2, 2027, "MBA23"),
]

FIRST_NAMES = [
    "Aarav", "Aditi", "Akash", "Ananya", "Arjun", "Bhavya", "Chirag", "Deepika",
    "Dev", "Divya", "Esha", "Gaurav", "Harsh", "Ishita", "Karan", "Kavya",
    "Lakshmi", "Manav", "Meera", "Nikhil", "Nisha", "Pranav", "Priya", "Rahul",
    "Riya", "Rohan", "Sanya", "Siddharth", "Sneha", "Tanvi", "Varun", "Yash",
]
LAST_NAMES = [
    "Sharma", "Verma", "Patel", "Reddy", "Nair", "Iyer", "Kulkarni", "Gupta",
    "Singh", "Mehta", "Joshi", "Rao", "Das", "Chatterjee", "Bansal", "Kapoor",
]

COURSE_TOPICS = {
    "CSE": ["Data Structures", "Algorithms", "Operating Systems", "DBMS", "Computer Networks", "Compiler Design", "Distributed Systems", "Cloud Computing"],
    "IT": ["Web Engineering", "Information Security", "Software Architecture", "Database Systems", "Enterprise Java", "DevOps", "Data Mining", "Network Security"],
    "AI_DS": ["Linear Algebra", "Statistical Learning", "Deep Learning", "NLP", "Big Data Analytics", "Computer Vision", "MLOps", "Reinforcement Learning"],
    "ECE": ["Digital Logic", "Signals and Systems", "VLSI Design", "Microprocessors", "Embedded Systems", "Analog Circuits", "RF Engineering", "Wireless Comm"],
    "EEE": ["Circuit Theory", "Power Systems", "Control Systems", "Electrical Machines", "Power Electronics", "Smart Grids", "High Voltage Engg", "Instrumentation"],
    "MECH": ["Thermodynamics", "Fluid Mechanics", "Strength of Materials", "Machine Design", "CAD/CAM", "Manufacturing Tech", "Heat Transfer", "Robotics"],
    "CIVIL": ["Structural Analysis", "Geotechnical Engg", "Surveying", "Concrete Tech", "Hydrology", "Transportation Engg", "Environmental Engg", "Construction Mgmt"],
    "MBA": ["Financial Accounting", "Marketing Mgmt", "Organizational Behavior", "Operations Strategy", "Corporate Finance", "Business Analytics", "Supply Chain", "Strategic Mgmt"],
}

COMPANIES = [
    ("Apex Cloud Systems", "IT / Software", "Software Engineer"),
    ("QuantEdge FinTech", "FinTech", "Data Analyst"),
    ("Nova Semiconductors", "Core Engineering", "Embedded Engineer"),
    ("Vertex Consulting Group", "Consulting", "Business Analyst"),
    ("Helios AI Labs", "Analytics & AI", "ML Engineer"),
    ("Bharat InfraCorp", "Core Engineering", "Graduate Engineer Trainee"),
    ("Stratos Digital", "IT / Software", "Full Stack Developer"),
    ("Meridian Capital", "FinTech", "Risk Associate"),
]
LOCATIONS = ["Bengaluru", "Hyderabad", "Pune", "Gurugram", "Chennai", "Mumbai", "Noida"]


def marks_to_grade(total_marks: float, absent: bool = False) -> tuple[str, float, bool]:
    """Convert numeric total marks (0-100) into university letter grade, points, and backlog flag."""
    if absent:
        return "AB", 0.0, True
    if total_marks >= 90:
        return "O", 10.0, False
    if total_marks >= 80:
        return "A+", 9.0, False
    if total_marks >= 70:
        return "A", 8.0, False
    if total_marks >= 60:
        return "B+", 7.0, False
    if total_marks >= 50:
        return "B", 6.0, False
    if total_marks >= 45:
        return "C", 5.0, False
    if total_marks >= 40:
        return "P", 4.0, False
    return "F", 0.0, True


class DirtyDataInjector:
    """Deterministic anomaly injector tracking ground-truth counts for Phase 2 validation."""

    NULL_TOKENS = ["", "NULL", "N/A", "nan", "?"]
    ALT_DATE_FORMATS = ["%d/%m/%Y", "%m-%d-%Y", "%d-%b-%Y"]

    def __init__(self, rng: random.Random, dirty_rate: float) -> None:
        self.rng = rng
        self.dirty_rate = dirty_rate
        self.stats: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))

    def record(self, table: str, category: str) -> None:
        self.stats[table][category] += 1

    def corrupt_casing(self, value: str) -> str:
        choice = self.rng.randint(0, 3)
        if choice == 0:
            return value.lower()
        if choice == 1:
            return f" {value.capitalize()} "
        if choice == 2:
            return f"{value}  "
        return value.swapcase()

    def corrupt_date(self, iso_date: str) -> str:
        if self.rng.random() < 0.15:
            return self.rng.choice(["2024-02-30", "2023-13-45", "invalid-date"])
        d = dt.date.fromisoformat(iso_date)
        return d.strftime(self.rng.choice(self.ALT_DATE_FORMATS))

    def should_inject(self, multiplier: float = 1.0) -> bool:
        return self.rng.random() < (self.dirty_rate * multiplier)


def generate_dataset(output_dir: Path, num_students: int, seed: int, dirty_rate: float) -> None:
    """Generate correlated university raw CSV files with controlled dirty-data anomalies."""
    rng = random.Random(seed)
    injector = DirtyDataInjector(rng, dirty_rate)
    output_dir.mkdir(parents=True, exist_ok=True)
    row_counts: dict[str, int] = defaultdict(int)

    # 1. Departments
    dept_path = output_dir / "departments.csv"
    with dept_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["department_code", "department_name", "school_name", "hod_name", "established_year", "accreditation_status"])
        for row in DEPARTMENTS:
            w.writerow(row)
            row_counts["departments"] += 1

    # 2. Batches
    batch_path = output_dir / "batches.csv"
    with batch_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["batch_id", "batch_year", "program_code", "program_name", "duration_years", "graduation_year", "curriculum_version"])
        for row in BATCH_SPECS:
            w.writerow(row)
            row_counts["batches"] += 1

    # 3. Courses (4 courses per semester per department)
    courses_path = output_dir / "courses.csv"
    courses_by_dept_sem: dict[tuple[str, int], list[dict[str, Any]]] = defaultdict(list)

    with courses_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow([
            "course_id", "course_code", "course_name", "department_code", "credits",
            "semester_offered", "course_type", "max_internal_marks", "max_external_marks", "is_active"
        ])
        crs_seq = 1
        for dept_code, *_ in DEPARTMENTS:
            max_sem = 4 if dept_code == "MBA" else 8
            topics = COURSE_TOPICS[dept_code]
            for sem in range(1, max_sem + 1):
                for idx in range(4):
                    course_id = f"CRS{crs_seq:04d}"
                    crs_seq += 1
                    topic = topics[(sem + idx) % len(topics)]
                    course_code = f"{dept_code[:3]}{sem}0{idx + 1}"
                    course_name = f"{topic} {'Lab' if idx == 3 else f'Part {((sem - 1) // 4) + 1}'}"
                    credits = 2 if idx == 3 else rng.choice([3, 4])
                    course_type = "LAB" if idx == 3 else ("ELECTIVE" if sem >= max_sem - 1 and idx == 2 else "CORE")
                    rec = {
                        "course_id": course_id,
                        "course_code": course_code,
                        "course_name": course_name,
                        "department_code": dept_code,
                        "credits": credits,
                        "semester_offered": sem,
                        "course_type": course_type,
                        "max_internal_marks": 40,
                        "max_external_marks": 60,
                        "is_active": "true",
                        "difficulty_offset": -5.5 if idx == 1 else (2.5 if idx == 3 else 0.0),
                    }
                    courses_by_dept_sem[(dept_code, sem)].append(rec)

                    row_out = [
                        rec["course_id"], rec["course_code"], rec["course_name"],
                        injector.corrupt_casing(rec["department_code"]) if injector.should_inject(0.4) else rec["department_code"],
                        rec["credits"], rec["semester_offered"], rec["course_type"],
                        rec["max_internal_marks"], rec["max_external_marks"], rec["is_active"],
                    ]
                    if row_out[3] != rec["department_code"]:
                        injector.record("courses", "inconsistent_casing_and_dates")
                    w.writerow(row_out)
                    row_counts["courses"] += 1

    # 4. Students
    students_path = output_dir / "students.csv"
    students_meta: list[dict[str, Any]] = []
    dept_codes = [d[0] for d in DEPARTMENTS]
    dept_weights = [0.22, 0.14, 0.14, 0.14, 0.10, 0.10, 0.08, 0.08]
    eng_batches = [b for b in BATCH_SPECS if b[2] in ("BTECH", "MTECH")]
    mba_batches = [b for b in BATCH_SPECS if b[2] == "MBA"]

    with students_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow([
            "student_id", "roll_number", "full_name", "gender", "date_of_birth",
            "email", "phone", "department_code", "batch_id", "admission_type",
            "entry_exam_percentile", "scholarship_flag", "academic_status", "created_at"
        ])

        for i in range(1, num_students + 1):
            dept_code = rng.choices(dept_codes, weights=dept_weights, k=1)[0]
            batch = rng.choice(mba_batches if dept_code == "MBA" else eng_batches)
            batch_id, batch_year, prog_code, _, duration_yrs, grad_year, _ = batch

            student_id = f"STU{i:06d}"
            roll_number = f"{str(batch_year)[2:]}{dept_code[:3]}{i:05d}"
            full_name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
            gender = rng.choices(["M", "F", "OTHER"], weights=[0.54, 0.44, 0.02], k=1)[0]
            dob_year = batch_year - (22 if prog_code in ("MTECH", "MBA") else 18)
            dob = dt.date(dob_year, rng.randint(1, 12), rng.randint(1, 28)).isoformat()
            email = f"{full_name.lower().replace(' ', '.')}.{i}@univ.edu"
            phone = f"+91{rng.randint(7000000000, 9999999999)}"
            adm_type = rng.choices(["MERIT", "COUNSELING", "LATERAL", "MANAGEMENT"], weights=[0.45, 0.35, 0.08, 0.12], k=1)[0]
            entry_pct = round(min(99.9, max(45.0, rng.gauss(82.0, 9.5))), 2)
            scholarship = "true" if entry_pct >= 92.0 else "false"
            completed_sems = min(duration_yrs * 2, max(1, (2026 - batch_year) * 2))
            acad_status = "GRADUATED" if grad_year <= 2026 else "ACTIVE"
            created_at = f"{batch_year}-08-01 10:00:00"

            # Latent profile with clear department/program/batch separation + genuine extreme outliers
            _, _, dept_shift, dept_att_shift = DEPT_PROFILE[dept_code]
            prog_shift = PROG_ACAD_SHIFT.get(prog_code, 0.0)
            batch_shift = BATCH_ACAD_SHIFT.get(batch_year, 0.0)

            roll_archetype = rng.random()
            if roll_archetype < 0.025:
                archetype = "STAR_TALENT"
                aptitude = rng.uniform(0.92, 0.99)
                engagement = rng.uniform(0.955, 0.995)
            elif roll_archetype < 0.055:
                archetype = "CHRONIC_STRUGGLER"
                aptitude = rng.uniform(0.22, 0.40)
                engagement = rng.uniform(0.30, 0.48)
            else:
                archetype = "NORMAL"
                aptitude = min(
                    0.96,
                    max(0.30, 0.50 + (entry_pct - 60.0) / 80.0 + dept_shift + prog_shift + batch_shift + rng.gauss(0.0, 0.115)),
                )
                engagement = min(
                    0.98,
                    max(0.45, 0.77 + (aptitude - 0.74) * 0.46 + dept_att_shift + rng.gauss(0.0, 0.095)),
                )

            students_meta.append({
                "student_id": student_id,
                "department_code": dept_code,
                "batch_id": batch_id,
                "batch_year": batch_year,
                "grad_year": grad_year,
                "prog_code": prog_code,
                "completed_sems": completed_sems,
                "aptitude": aptitude,
                "engagement": engagement,
                "archetype": archetype,
            })

            row = [
                student_id, roll_number, full_name, gender, dob, email, phone,
                dept_code, batch_id, adm_type, entry_pct, scholarship, acad_status, created_at
            ]

            if injector.should_inject(0.8):
                anomaly = rng.choice(["missing", "casing_date", "unmapped_id", "out_of_range"])
                if anomaly == "missing":
                    row[rng.choice([3, 5, 10])] = rng.choice(injector.NULL_TOKENS)
                    injector.record("students", "missing_values")
                elif anomaly == "casing_date":
                    row[3] = injector.corrupt_casing(gender)
                    row[4] = injector.corrupt_date(dob)
                    row[7] = injector.corrupt_casing(dept_code)
                    injector.record("students", "inconsistent_casing_and_dates")
                elif anomaly == "out_of_range":
                    row[10] = rng.choice([-12.5, 118.4])
                    injector.record("students", "out_of_range_values")
                elif anomaly == "unmapped_id":
                    if rng.random() < 0.65:
                        row[7] = rng.choice(["AERO", "BIOTECH", "UNKNOWN_DEPT"])
                    else:
                        row[8] = "BATCH_2017_OLD"
                    injector.record("students", "invalid_unmapped_ids")

            w.writerow(row)
            row_counts["students"] += 1

            if injector.should_inject(0.3):
                w.writerow(row)
                row_counts["students"] += 1
                injector.record("students", "duplicate_rows")

    # 5 & 6. Academic Performance + Attendance Records (streamed together)
    acad_path = output_dir / "academic_performance.csv"
    att_path = output_dir / "attendance_records.csv"

    student_cgpa_history: dict[str, list[tuple[float, int]]] = defaultdict(list)
    student_backlogs: dict[str, int] = defaultdict(int)
    student_att_sum: dict[str, list[float]] = defaultdict(list)

    with (
        acad_path.open("w", newline="", encoding="utf-8") as fa,
        att_path.open("w", newline="", encoding="utf-8") as ft,
    ):
        wa = csv.writer(fa, lineterminator="\n")
        wt = csv.writer(ft, lineterminator="\n")

        wa.writerow([
            "record_id", "student_id", "course_id", "department_code", "batch_id",
            "academic_year", "semester_no", "attempt_no", "internal_marks", "external_marks",
            "total_marks", "grade_letter", "grade_points", "credits_registered",
            "credits_earned", "is_backlog", "exam_date", "updated_at"
        ])
        wt.writerow([
            "attendance_id", "student_id", "course_id", "department_code", "batch_id",
            "academic_year", "semester_no", "attendance_month", "classes_held",
            "classes_attended", "medical_excused_classes", "attendance_pct", "recorded_at"
        ])

        acad_seq = 1
        att_seq = 1

        for st in students_meta:
            sid = st["student_id"]
            dcode = st["department_code"]
            bid = st["batch_id"]
            byear = st["batch_year"]
            max_sems = st["completed_sems"]

            for sem in range(1, max_sems + 1):
                yr_offset = (sem - 1) // 2
                acad_yr_start = byear + yr_offset
                academic_year = f"{acad_yr_start}-{str(acad_yr_start + 1)[2:]}"
                is_odd_sem = (sem % 2 == 1)
                sem_months = (
                    [f"{acad_yr_start}-08", f"{acad_yr_start}-09", f"{acad_yr_start}-10", f"{acad_yr_start}-11"]
                    if is_odd_sem
                    else [f"{acad_yr_start + 1}-01", f"{acad_yr_start + 1}-02", f"{acad_yr_start + 1}-03", f"{acad_yr_start + 1}-04"]
                )
                exam_date = f"{acad_yr_start}-12-15" if is_odd_sem else f"{acad_yr_start + 1}-05-20"

                sem_courses = courses_by_dept_sem[(dcode, sem)]
                for crs in sem_courses:
                    cid = crs["course_id"]
                    credits = crs["credits"]

                    course_att_rates: list[float] = []
                    for m_idx, month_str in enumerate(sem_months):
                        classes_held = rng.randint(16, 24)
                        seasonal_shift = -0.04 if m_idx == 2 else 0.0
                        prob = min(0.99, max(0.25, st["engagement"] + seasonal_shift + rng.gauss(0.0, 0.07)))
                        classes_att = min(classes_held, max(0, round(classes_held * prob)))
                        med_excused = 1 if (classes_att < classes_held and rng.random() < 0.08) else 0
                        att_pct = round(100.0 * min(classes_held, classes_att + med_excused) / classes_held, 2)
                        course_att_rates.append(att_pct)
                        student_att_sum[sid].append(att_pct)

                        att_id = f"ATT{att_seq:08d}"
                        att_seq += 1
                        att_row = [
                            att_id, sid, cid, dcode, bid, academic_year, sem, month_str,
                            classes_held, classes_att, med_excused, att_pct, f"{month_str}-28 18:00:00"
                        ]

                        if injector.should_inject(0.85):
                            fault = rng.choice(["missing", "out_of_range", "casing", "orphan"])
                            if fault == "missing":
                                att_row[rng.choice([9, 11])] = rng.choice(injector.NULL_TOKENS)
                                injector.record("attendance", "missing_values")
                            elif fault == "out_of_range":
                                if rng.random() < 0.8:
                                    bad_att = classes_held + rng.randint(2, 8)
                                    att_row[9] = bad_att
                                    att_row[11] = round(100.0 * bad_att / classes_held, 2)
                                else:
                                    att_row[8] = -2
                                    att_row[11] = -15.0
                                injector.record("attendance", "out_of_range_values")
                            elif fault == "casing":
                                att_row[3] = injector.corrupt_casing(dcode)
                                injector.record("attendance", "inconsistent_casing_and_dates")
                            elif fault == "orphan":
                                att_row[1] = f"STU99{rng.randint(1000, 9999)}"
                                injector.record("attendance", "invalid_unmapped_ids")

                        wt.writerow(att_row)
                        row_counts["attendance"] += 1

                        if injector.should_inject(0.25):
                            wt.writerow(att_row)
                            row_counts["attendance"] += 1
                            injector.record("attendance", "duplicate_rows")

                    avg_crs_att = sum(course_att_rates) / len(course_att_rates)
                    att_boost = (avg_crs_att - 77.0) * 0.28
                    crs_diff = crs.get("difficulty_offset", 0.0)
                    archetype = st["archetype"]

                    if archetype == "STAR_TALENT":
                        absent = False
                        internal = round(min(40.0, max(33.0, 36.5 + rng.gauss(0.0, 1.8))), 2)
                        external = round(min(60.0, max(48.0, 54.0 + rng.gauss(0.0, 3.0))), 2)
                    elif archetype == "CHRONIC_STRUGGLER":
                        absent = avg_crs_att < 46.0 and rng.random() < 0.35
                        internal = round(min(30.0, max(6.0, 16.5 + rng.gauss(0.0, 4.2))), 2)
                        external = 0.0 if absent else round(min(46.0, max(4.0, 23.5 + rng.gauss(0.0, 7.5))), 2)
                    else:
                        absent = (avg_crs_att < 56.0 and rng.random() < 0.38) or (avg_crs_att < 64.0 and rng.random() < 0.08)
                        internal = round(min(40.0, max(6.0, 29.5 + 17.5 * (st["aptitude"] - 0.74) + 0.14 * att_boost + 0.30 * crs_diff + rng.gauss(0.0, 4.0))), 2)
                        external = 0.0 if absent else round(min(60.0, max(4.0, 42.8 + 26.5 * (st["aptitude"] - 0.74) + 0.36 * att_boost + 0.70 * crs_diff + rng.gauss(0.0, 8.2))), 2)
                    total = round(internal + external, 2)
                    grade, gp, is_bl = marks_to_grade(total, absent=absent)
                    credits_earned = 0 if is_bl else credits

                    student_cgpa_history[sid].append((gp, credits))
                    if is_bl:
                        student_backlogs[sid] += 1

                    rec_id = f"ACD{acad_seq:08d}"
                    acad_seq += 1
                    acad_row = [
                        rec_id, sid, cid, dcode, bid, academic_year, sem, 1,
                        internal, external, total, grade, gp, credits, credits_earned,
                        str(is_bl).lower(), exam_date, f"{exam_date} 16:30:00"
                    ]

                    if injector.should_inject(0.9):
                        fault = rng.choice(["missing", "out_of_range", "casing_date", "orphan"])
                        if fault == "missing":
                            acad_row[rng.choice([8, 9, 11])] = rng.choice(injector.NULL_TOKENS)
                            injector.record("academic_performance", "missing_values")
                        elif fault == "out_of_range":
                            if rng.random() < 0.25:
                                # Impossible CGPA/grade points > 10 or negative
                                acad_row[12] = rng.choice([-1.5, 11.8])
                            else:
                                bad_int = rng.choice([-6.5, 48.0, 55.0])
                                bad_ext = rng.choice([-10.0, 78.0])
                                acad_row[8] = bad_int
                                acad_row[9] = bad_ext
                                acad_row[10] = round(bad_int + bad_ext, 2)
                            injector.record("academic_performance", "out_of_range_values")
                        elif fault == "casing_date":
                            acad_row[3] = injector.corrupt_casing(dcode)
                            acad_row[11] = grade.lower()
                            acad_row[16] = injector.corrupt_date(exam_date)
                            injector.record("academic_performance", "inconsistent_casing_and_dates")
                        elif fault == "orphan":
                            if rng.random() < 0.5:
                                acad_row[1] = "STU_ORPHAN_999"
                            else:
                                acad_row[2] = "CRS_LEGACY_999"
                            injector.record("academic_performance", "invalid_unmapped_ids")

                    wa.writerow(acad_row)
                    row_counts["academic_performance"] += 1

                    if injector.should_inject(0.3):
                        wa.writerow(acad_row)
                        row_counts["academic_performance"] += 1
                        injector.record("academic_performance", "duplicate_rows")

                    if is_bl and sem < max_sems and rng.random() < 0.70:
                        retake_internal = internal
                        retake_external = round(min(60.0, max(24.0, 34.0 + rng.gauss(4.0, 6.0))), 2)
                        retake_total = round(retake_internal + retake_external, 2)
                        r_grade, _, r_bl = marks_to_grade(retake_total)
                        if not r_bl:
                            student_backlogs[sid] = max(0, student_backlogs[sid] - 1)
                        rec_id_2 = f"ACD{acad_seq:08d}"
                        acad_seq += 1
                        wa.writerow([
                            rec_id_2, sid, cid, dcode, bid, academic_year, sem, 2,
                            retake_internal, retake_external, retake_total, r_grade,
                            marks_to_grade(retake_total)[1], credits, 0 if r_bl else credits,
                            str(r_bl).lower(), exam_date, f"{exam_date} 17:00:00"
                        ])
                        row_counts["academic_performance"] += 1

    # 7. Placement Records (for batches graduating <= 2026)
    place_path = output_dir / "placement_records.csv"
    with place_path.open("w", newline="", encoding="utf-8") as fp:
        wp = csv.writer(fp, lineterminator="\n")
        wp.writerow([
            "placement_id", "student_id", "department_code", "batch_id", "placement_year",
            "drive_id", "offer_rank", "placement_status", "company_name", "industry_sector",
            "job_role", "offer_type", "ctc_lpa", "base_salary_lpa", "joining_location",
            "offer_date", "is_accepted_offer", "cgpa_at_placement",
            "active_backlogs_at_placement", "avg_attendance_pct_snapshot"
        ])

        place_seq = 1
        for st in students_meta:
            if st["grad_year"] > 2026:
                continue

            sid = st["student_id"]
            dcode = st["department_code"]
            bid = st["batch_id"]
            pyear = st["grad_year"]

            hist = student_cgpa_history[sid]
            total_pts = sum(gp * cr for gp, cr in hist)
            total_cr = sum(cr for _, cr in hist) or 1
            cgpa = round(total_pts / total_cr, 2)
            active_bl = student_backlogs[sid]
            att_list = student_att_sum[sid]
            avg_att = round(sum(att_list) / len(att_list), 2) if att_list else 75.0

            dept_boost, base_ctc, _, _ = DEPT_PROFILE[dcode]
            placement_prob = 0.68 + dept_boost + (cgpa - 7.7) * 0.11 + (avg_att - 77.0) * 0.005 - active_bl * 0.24
            if st["archetype"] == "STAR_TALENT":
                placement_prob = 0.97
            placement_prob = min(0.97, max(0.06, placement_prob))

            if active_bl > 3:
                status = "NOT_ELIGIBLE"
                num_offers = 0
            elif rng.random() < 0.07:
                status = rng.choice(["HIGHER_STUDIES", "OPTED_OUT"])
                num_offers = 0
            elif rng.random() < placement_prob:
                status = "PLACED"
                num_offers = 2 if (cgpa >= 8.4 and rng.random() < 0.22) else 1
            else:
                status = "UNPLACED"
                num_offers = 0

            if num_offers == 0:
                pid = f"PLC{place_seq:07d}"
                place_seq += 1
                row = [
                    pid, sid, dcode, bid, pyear, "", 0, status,
                    "", "", "", "", 0.0, 0.0, "", "", "false", cgpa, active_bl, avg_att
                ]
                if injector.should_inject(0.8):
                    row[7] = injector.corrupt_casing(status)
                    injector.record("placements", "inconsistent_casing_and_dates")
                wp.writerow(row)
                row_counts["placements"] += 1
            else:
                offers = []
                for rank in range(1, num_offers + 1):
                    comp, sector, role = rng.choice(COMPANIES)
                    if st["archetype"] == "STAR_TALENT" and (rank == 2 or rng.random() < 0.65):
                        # Valid elite Dream/Super-Dream CTC outliers (21.5 - 28.0 LPA)
                        ctc = round(rng.uniform(21.5, 28.0), 2)
                    elif cgpa < 7.0 and rng.random() < 0.18:
                        # Valid entry-level / mass-hiring offer tail (3.4 - 4.4 LPA)
                        ctc = round(rng.uniform(3.4, 4.4), 2)
                    else:
                        ctc = round(
                            min(18.5, max(4.5, base_ctc + (cgpa - 7.7) * 1.25 + (2.2 if rank == 2 else 0.0) + rng.gauss(0.0, 1.45))),
                            2,
                        )
                    base_sal = round(ctc * rng.uniform(0.76, 0.88), 2)
                    offer_date = dt.date(pyear - 1 if rng.random() < 0.5 else pyear, rng.randint(1, 11), rng.randint(1, 28)).isoformat()
                    offers.append((rank, comp, sector, role, ctc, base_sal, offer_date))

                accepted_rank = max(offers, key=lambda x: x[4])[0]
                for rank, comp, sector, role, ctc, base_sal, offer_date in offers:
                    pid = f"PLC{place_seq:07d}"
                    place_seq += 1
                    row = [
                        pid, sid, dcode, bid, pyear, f"DRV_{pyear}_{rng.randint(10, 99)}",
                        rank, "PLACED", comp, sector, role,
                        "DREAM_OFFER" if rank == 2 else rng.choice(["FULL_TIME", "INTERNSHIP_PPO"]),
                        ctc, base_sal, rng.choice(LOCATIONS), offer_date,
                        str(rank == accepted_rank).lower(), cgpa, active_bl, avg_att
                    ]

                    if injector.should_inject(0.9):
                        fault = rng.choice(["missing", "out_of_range", "casing_date", "orphan"])
                        if fault == "missing":
                            row[rng.choice([8, 12, 13])] = rng.choice(injector.NULL_TOKENS)
                            injector.record("placements", "missing_values")
                        elif fault == "out_of_range":
                            # Unit bug (INR instead of LPA), negative CTC, or impossible CGPA snapshot
                            bad_choice = rng.choice(["neg_ctc", "inr_ctc", "bad_cgpa"])
                            if bad_choice == "bad_cgpa":
                                row[17] = rng.choice([-1.2, 11.6])
                            else:
                                row[12] = -4.5 if bad_choice == "neg_ctc" else round(ctc * 100000, 0)
                            injector.record("placements", "out_of_range_values")
                        elif fault == "casing_date":
                            row[7] = injector.corrupt_casing("PLACED")
                            row[15] = injector.corrupt_date(offer_date)
                            injector.record("placements", "inconsistent_casing_and_dates")
                        elif fault == "orphan":
                            row[1] = "STU_UNMAPPED_404"
                            injector.record("placements", "invalid_unmapped_ids")

                    wp.writerow(row)
                    row_counts["placements"] += 1

                    if injector.should_inject(0.3):
                        wp.writerow(row)
                        row_counts["placements"] += 1
                        injector.record("placements", "duplicate_rows")

    manifest = {
        "seed": seed,
        "num_students_requested": num_students,
        "dirty_rate": dirty_rate,
        "row_counts": dict(row_counts),
        "total_rows": sum(row_counts.values()),
        "injected_anomalies": {k: dict(v) for k, v in injector.stats.items()},
    }
    manifest_path = output_dir / "_generation_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Generated {manifest['total_rows']:,} rows across 7 CSV files in {output_dir}")
    print(f"Manifest written to {manifest_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate synthetic university Big Data CSV datasets.")
    parser.add_argument("--num-students", type=int, default=10000, help="Base number of students (default: 10000)")
    parser.add_argument("--output-dir", type=Path, default=Path(__file__).resolve().parent / "raw", help="Output directory for CSVs")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for reproducibility")
    parser.add_argument("--dirty-rate", type=float, default=0.035, help="Approximate anomaly injection rate")
    args = parser.parse_args()
    generate_dataset(args.output_dir, args.num_students, args.seed, args.dirty_rate)


if __name__ == "__main__":
    main()
