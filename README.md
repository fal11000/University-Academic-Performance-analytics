<div align="center">

<!-- HERO BANNER -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f172a,50:1e3a8a,100:0ea5e9&height=210&section=header&text=University%20Academic%20Analytics&fontSize=38&fontColor=ffffff&fontAlignY=38&desc=End-to-End%20Big%20Data%20Capstone%20%7C%20Hadoop%20HDFS%20%E2%80%A2%20MapReduce%20%E2%80%A2%20Apache%20Hive%204%20%E2%80%A2%20ML%20%E2%80%A2%20Streamlit&descAlignY=60&descSize=15" width="100%" alt="Banner"/>

<!-- BADGES -->
<p>
  <img src="https://img.shields.io/badge/Hadoop-3.3.6-FFCC00?style=for-the-badge&logo=apachehadoop&logoColor=000000" alt="Hadoop"/>
  <img src="https://img.shields.io/badge/Apache%20Hive-4.x%20(Tez%20%2B%20ORC)-FDEE21?style=for-the-badge&logo=apachehive&logoColor=000000" alt="Hive"/>
  <img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python"/>
  <img src="https://img.shields.io/badge/Streamlit-Multi--Theme%20UI-FF4B4B?style=for-the-badge&logo=streamlit&logoColor=white" alt="Streamlit"/>
  <img src="https://img.shields.io/badge/Plotly-Interactive%20Viz-3F4F75?style=for-the-badge&logo=plotly&logoColor=white" alt="Plotly"/>
  <img src="https://img.shields.io/badge/Docker-Containerized-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker"/>
</p>

<p>
  <img src="https://img.shields.io/badge/Raw%20Volume-1.03M+%20Rows-0ea5e9?style=flat-square" alt="Rows"/>
  <img src="https://img.shields.io/badge/Reconciliation-Delta%20%3D%200%20(100%25)-10b981?style=flat-square" alt="Delta 0"/>
  <img src="https://img.shields.io/badge/Storage-ORC%20%2B%20Snappy-8b5cf6?style=flat-square" alt="ORC"/>
  <img src="https://img.shields.io/badge/Themes-4%20UI%20Templates-f97316?style=flat-square" alt="UI Themes"/>
</p>

**A production-style, end-to-end Big Data & Applied ML capstone platform analyzing 1.03M+ multi-entity university records across academics, attendance, and placements.**

</div>

---

## 📌 Project Overview

This capstone project (**University-Wide Academic Performance Analytics with Hadoop ETL**) implements a complete **Medallion Data Warehouse** (`Raw` → `Quarantine` / `Curated` → `Gold Mart`) on top of **Dockerized Hadoop (HDFS + YARN)** and **Apache Hive 4.x (Tez + ORC/Snappy)**, paired with an interpretable **Machine Learning Risk & Placement Predictor** and a **Multi-Template Streamlit + Plotly Dashboard**.

### ✨ Key Highlights
* **1.03M+ Raw Rows Across 7 Relational Entities:** Covers `departments`, `batches`, `courses`, `students`, `academic_performance`, `attendance`, and `placements`.
* **100% Audit Reconciliation (`delta = 0`):** Every single raw record is mathematically accounted for as either **Curated** or **Quarantined** (`raw_rows = curated_rows + quarantine_rows`).
* **Realistic, Non-Uniform Cohort Data:** Cohort-aware distributions across departments (`CSE`, `AI_DS`, `IT`, `ECE`, `EEE`, `MECH`, `CIVIL`, `MBA`), programs (`BTECH`, `MTECH`, `MBA`), batches, and semesters—including legitimate high/low outliers and invalid out-of-range records routed to quarantine.
* **Hive 4.x Gold Layer (`univ_mart`):** Pre-aggregated ORC tables (`mart_student_360`, `mart_course_performance`, `mart_semester_trends`, `mart_dept_batch_kpis`) and semantic reporting views (`vw_*`).
* **Interactive Multi-Theme Analytics Studio:** 4 switchable UI templates (*Executive Obsidian*, *Academic Royal*, *Emerald Analytics*, *Sunset Coral Studio*) with zero-truncation KPI cards, Sankey pipeline audits, and a live **"What-If" Placement Simulator**.

---

## 🏗️ Medallion Architecture

```mermaid
flowchart LR
    subgraph S1["1️⃣ Source Layer"]
        CSV["7 Raw CSV Entities\n~1.03M Rows\n(data/raw/)"]
    end

    subgraph S2["2️⃣ HDFS Raw Layer"]
        RAW["/data/university/raw/*\nHive External Tables\n(univ_raw.*)"]
    end

    subgraph S3["3️⃣ Hadoop Streaming ETL (YARN)"]
        MR["MapReduce Python Jobs\n• Cleansing & Normalization\n• Deduplication\n• Distributed-Cache FK Checks\n• DQ & Outlier Rules"]
    end

    subgraph S4["4️⃣ Warehouse & Quarantine"]
        CUR["univ_curated.*\nORC + Snappy\nPartitioned Fact Tables"]
        QUAR["univ_quarantine\ndq_rejected_records\n(Rule-Tagged Audit)"]
    end

    subgraph S5["5️⃣ Gold Analytics Mart"]
        MART["univ_mart.*\n4 ORC Tables + 5 Views\n(mart_student_360, etc.)"]
    end

    subgraph S6["6️⃣ ML & BI Presentation"]
        ML["ML Predictor\n(ml/train_placement_risk_model.py)"]
        UI["Streamlit + Plotly\n4 Themes • 5 Tabs\nLive HiveServer2 Option"]
    end

    CSV -->|"01_ingest_to_hdfs.py"| RAW
    RAW -->|"02_run_hadoop_etl.py"| MR
    MR --> CUR
    MR --> QUAR
    CUR -->|"03_run_hive_analytics.py"| MART
    MART -->|"data/mart_exports/"| ML
    MART -->|"data/mart_exports/"| UI
    ML --> UI
```

---

## 🛠️ Tech Stack

| Layer | Technology | Role in Project |
| :--- | :--- | :--- |
| **Containerization** | Docker & Docker Compose | Orchestrates NameNode, DataNode, ResourceManager, NodeManager, HiveServer2 & Metastore |
| **Storage** | Hadoop HDFS 3.3.6 | Stores raw CSVs, MapReduce staging outputs, ORC warehouse & quarantine summaries |
| **Batch ETL** | Hadoop Streaming (Python on YARN) | Distributed cleansing, normalization, deduplication, and Distributed-Cache FK validation |
| **Data Warehouse** | Apache Hive 4.x (Tez + ORC/Snappy) | Schema-on-read `univ_raw`, partitioned `univ_curated`, `univ_quarantine`, and `univ_mart` |
| **Analytics & ML** | Python, Pandas, Scikit-learn | Statistical correlations, baseline placement & risk prediction (`ml/`) |
| **Frontend UI** | Streamlit & Plotly | Multi-template interactive dashboard with cohort filters & What-If Simulator |

---

## 📊 Verified Pipeline & Reconciliation Snapshot

> Every single entity passes strict ETL reconciliation (`delta = 0`) with automated audit logging saved to `etl/logs/etl_audit_<date>.json` and HDFS `/data/university/quarantine/dq_summary/`.

| Entity | Raw Table | Curated Table | Quarantine Check | Reconciliation |
| :--- | :--- | :--- | :--- | :---: |
| `departments` | `univ_raw.raw_departments` | `univ_curated.dim_department` | Schema & Key | ✅ `Delta = 0` |
| `batches` | `univ_raw.raw_batches` | `univ_curated.dim_batch` | Schema & Key | ✅ `Delta = 0` |
| `courses` | `univ_raw.raw_courses` | `univ_curated.dim_course` | FK (`dept`) | ✅ `Delta = 0` |
| `students` | `univ_raw.raw_students` | `univ_curated.dim_student` | FK, Date, Dupes | ✅ `Delta = 0` |
| `academic_performance` | `univ_raw.raw_academic_performance` | `univ_curated.fact_academic_performance` | FK, Range, Date, Dupes | ✅ `Delta = 0` |
| `attendance` | `univ_raw.raw_attendance` | `univ_curated.fact_attendance` | FK, Range, Dupes | ✅ `Delta = 0` |
| `placements` | `univ_raw.raw_placements` | `univ_curated.fact_placements` | FK, Range, Date, Dupes | ✅ `Delta = 0` |

### 🛡️ Data Quality (DQ) Rules Enforced
* `DQ_DUPLICATE_KEY` — Removes duplicate primary/business keys during MapReduce reduce phase.
* `DQ_MISSING_REQUIRED` — Flags records missing mandatory identifiers or core numeric fields.
* `DQ_ORPHAN_FK` — Detects broken foreign keys using **Distributed Cache** lookup files (`valid_departments.txt`, `valid_batches.txt`, `valid_courses.txt`, `valid_students.txt`).
* `DQ_OUT_OF_RANGE` — Isolates impossible values (e.g., CGPA `< 0` or `> 10`, marks `> 100`, attendance `> 100%`, negative CTC).
* `DQ_INVALID_DATE` — Catches malformed or logically invalid timestamps/dates.

---

## 🗄️ Hive Gold Layer (`univ_mart`)

### Materialized ORC Tables
1. `univ_mart.mart_student_360` — Canonical 1-row-per-student analytics & ML feature table (academics, attendance brackets, placement outcomes, CTC tiers, risk flags).
2. `univ_mart.mart_course_performance` — Course-level pass/backlog rates, mark averages, and attendance shares.
3. `univ_mart.mart_semester_trends` — Department × Program × Academic Year × Semester time-series KPIs.
4. `univ_mart.mart_dept_batch_kpis` — Executive scorecard per department and batch (CGPA, attendance, eligible/overall placement rates, avg/median/max CTC).

### Semantic Reporting Views
* `vw_student_performance_summary` — Department & program weighted CGPA/SGPA rankings.
* `vw_course_backlog_hotspots` — Ranked difficulty hotspots by backlog rate.
* `vw_attendance_bracket_outcomes` — Outcomes across `<65%`, `65-75%`, `75-85%`, and `>85%` brackets.
* `vw_placement_outcomes_by_tier` — Placement conversion across CTC tiers (`TIER_1` to `STANDARD`).
* `vw_at_risk_students` — Actionable intervention watchlist (`HIGH_RISK`, `MEDIUM_RISK`) with explicit `risk_reasons`.

---

## 🖥️ Multi-Template Streamlit Dashboard

| Tab | What You Can Explore |
| :--- | :--- |
| **📊 Executive Overview** | Filtered KPI cards, Sunburst/Treemap, Dual-axis CGPA vs. Placement chart, CTC distribution box/violin plot & stacked Risk Tier composition |
| **📚 Academic Performance & Courses** | Semester progression curves, department comparisons & Course Backlog Hotspot quadrant scatter plot |
| **⏱️ Attendance & At-Risk Watchlist** | Attendance bracket impact funnel, statistical correlations (`CORR`), searchable At-Risk Student table & one-click CSV export |
| **💼 Placements & What-If Simulator** | CGPA × Backlog placement conversion heatmap, sector-wise CTC distribution & live ML **What-If Predictor** with probability gauge |
| **🛡️ Data Pipeline & Quality Audit** | Raw → Curated + Quarantine Sankey/funnel diagram, DQ rule failure breakdown, Hive partition health & optional **Live HiveServer2 Query** expander |

### 🎨 Switchable UI Templates (Sidebar)
* 🌑 **Executive Obsidian** — Dark slate glassmorphic theme with cyan/indigo/emerald accents
* 👑 **Academic Royal** — Clean university light theme with deep navy & gold accents
* 🌿 **Emerald Analytics** — Modern mint/teal studio theme with coral highlights
* 🌅 **Sunset Coral Studio** — Warm editorial ivory theme with terracotta, amber & plum palettes

---

## 📂 Project Structure

```text
Big Data/
├── data/
│   ├── raw/                         # 7 raw CSV entities + _generation_manifest.json
│   └── mart_exports/                # Fast cached CSV & JSON exports for Streamlit/ML
├── etl/
│   ├── 01_ingest_to_hdfs.py         # Idempotent HDFS streaming upload + univ_raw verification
│   ├── 02_run_hadoop_etl.py         # Hadoop Streaming (YARN) ETL + Hive ORC load + Audit JSON
│   ├── 03_run_hive_analytics.py     # Builds univ_mart tables/views & exports Phase 4 artifacts
│   ├── mr/                          # dq_utils.py, cleanse_mapper.py, dedupe_reducer.py
│   └── logs/                        # Audit JSONs & analytical TSV logs
├── sql/
│   └── hive/
│       ├── 01_create_tables.sql     # univ_raw, univ_curated, univ_quarantine DDLs
│       ├── 02_load_curated_orc.hql  # Loads ORC warehouse & quarantine table
│       ├── 03_create_mart_views.sql # Gold ORC tables & semantic views
│       └── 04_analytical_queries.sql# Executive, trend, correlation & hotspot queries
├── ml/
│   └── train_placement_risk_model.py# Baseline ML training & evaluation artifact generator
├── frontend/
│   └── app.py                       # Multi-template Streamlit + Plotly dashboard
├── scripts/
│   └── verify_e2e_pipeline.py       # End-to-end health & smoke verification
├── docs/
│   └── CAPSTONE_GUIDE.md            # Architecture, trade-offs & viva Q&A guide
└── README.md
```

---

## 🚀 Quick Start

### 1. Start the Docker Hadoop & Hive Stack
```bash
docker compose up -d
```

### 2. Run the End-to-End Data Pipeline
```bash
# Phase 2A: Ingest local CSVs to HDFS & verify univ_raw tables
python3 etl/01_ingest_to_hdfs.py

# Phase 2B: Run Hadoop Streaming ETL on YARN, load ORC warehouse & generate audit JSON
python3 etl/02_run_hadoop_etl.py

# Phase 3: Build univ_mart Gold ORC tables/views & export Phase 4 CSV/JSON artifacts
python3 etl/03_run_hive_analytics.py
```

### 3. Train ML Predictor & Launch the Dashboard
```bash
# Phase 4A: Train baseline placement/risk model
python3 ml/train_placement_risk_model.py

# Phase 4B: Launch Streamlit Multi-Template Dashboard
streamlit run frontend/app.py
```

### 4. Run End-to-End Verification
```bash
python3 scripts/verify_e2e_pipeline.py
```

---

## 📈 Quick Utility Flags

| Command | Purpose |
| :--- | :--- |
| `python3 etl/01_ingest_to_hdfs.py --skip-ddl` | Re-upload raw CSVs without re-running table DDLs |
| `python3 etl/02_run_hadoop_etl.py --audit-only` | Re-run only the Raw vs. Curated vs. Quarantine reconciliation audit |
| `python3 etl/03_run_hive_analytics.py --skip-build` | Refresh CSV/JSON exports without rebuilding `univ_mart` |

---

<div align="center">

**Built for University-Wide Academic Performance Analytics with Hadoop ETL**  
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0ea5e9,50:1e3a8a,100:0f172a&height=100&section=footer" width="100%" alt="Footer"/>

</div>
