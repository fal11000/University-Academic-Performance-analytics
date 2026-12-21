<div align="center">

<!-- HERO BANNER -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f172a,50:1e3a8a,100:0ea5e9&height=210&section=header&text=University%20Academic%20Analytics&fontSize=38&fontColor=ffffff&fontAlignY=38&desc=End-to-End%20Big%20Data%20Capstone%20%7C%20Hadoop%20HDFS%20%E2%80%A2%20Apache%20Hive%204%20%E2%80%A2%20ML%20%E2%80%A2%20React%20%2B%20ECharts%20%26%20Streamlit&descAlignY=60&descSize=15" width="100%" alt="Banner"/>

<!-- BADGES -->
<p>
  <img src="https://img.shields.io/badge/Hadoop-3.3.6-FFCC00?style=for-the-badge&logo=apachehadoop&logoColor=000000" alt="Hadoop"/>
  <img src="https://img.shields.io/badge/Apache%20Hive-4.x%20(Tez%20%2B%20ORC)-FDEE21?style=for-the-badge&logo=apachehive&logoColor=000000" alt="Hive"/>
  <img src="https://img.shields.io/badge/React%2018-Vite%20%2B%20ECharts-0ea5e9?style=for-the-badge&logo=react&logoColor=white" alt="React + Vite"/>
  <img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python"/>
  <img src="https://img.shields.io/badge/Streamlit-Plotly%20UI-FF4B4B?style=for-the-badge&logo=streamlit&logoColor=white" alt="Streamlit"/>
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

This capstone project (**University-Wide Academic Performance Analytics with Hadoop ETL**) implements a complete **Medallion Data Warehouse** (`Raw` → `Quarantine` / `Curated` → `Gold Mart`) on top of **Dockerized Hadoop (HDFS + YARN)** and **Apache Hive 4.x (Tez + ORC/Snappy)**, paired with an interpretable **Machine Learning Risk & Placement Predictor**, a **React + Vite + Apache ECharts Executive Web Studio (`web_app/`)**, and a **Streamlit + Plotly Dashboard (`frontend/`)**.

### ✨ Key Highlights
* **1.02M+ Raw Rows Across 7 Relational Entities:** Covers `departments`, `batches`, `courses`, `students`, `academic_performance`, `attendance`, and `placements` (`1,026,109` raw rows -> `980,004` curated + `46,105` quarantined).
* **100% Audit Reconciliation (`delta = 0`):** Every single raw record is mathematically accounted for as either **Curated** or **Quarantined** (`raw_rows = curated_rows + quarantine_rows`).
* **Realistic Cohort Spread & Outlier Triage:** Cohort-aware distributions across departments (`CSE`, `AI_DS`, `IT`, `ECE`, `EEE`, `MECH`, `CIVIL`, plus `MBA` in ETL), valid extreme outliers flagged cleanly, and invalid out-of-bounds values isolated in quarantine.
* **Hive 4.x Gold Layer (`univ_mart`):** Pre-aggregated ORC tables (`mart_student_360`, `mart_course_performance`, `mart_semester_trends`, `mart_dept_batch_kpis`) and semantic reporting views (`vw_*`).
* **Executive React + ECharts Web Studio (`web_app/`):** Full-screen welcome cover with typewriter tagline, plain-English *About the Project* story, 3D flap page transitions, 4 UI themes (*Warm Editorial*, *Dark Glass*, *Clean Academic Light*, *Mint / Teal*), B.Tech & M.Tech KPIs (`9,030` students, `11.40 LPA` avg / `27.91 LPA` top salary), a template-driven **Summarize by Visuals** studio (8 chart types), a dedicated **Data** tab, and a live **What-If Simulator**.
* **Multi-Template Streamlit UI (`frontend/`):** Alternative Python BI dashboard with Plotly charts and optional live HiveServer2 queries.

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
        WEB["React + Vite + ECharts\n(web_app/ — Primary Web Studio)"]
        UI["Streamlit + Plotly\n(frontend/ — 4 Themes • 5 Tabs)"]
    end

    CSV -->|"01_ingest_to_hdfs.py"| RAW
    RAW -->|"02_run_hadoop_etl.py"| MR
    MR --> CUR
    MR --> QUAR
    CUR -->|"03_run_hive_analytics.py"| MART
    MART -->|"data/mart_exports/"| ML
    MART -->|"data/mart_exports/"| WEB
    MART -->|"data/mart_exports/"| UI
    ML --> WEB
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
| **Primary Web Studio** | React 18, TypeScript, Vite, Tailwind CSS, Apache ECharts | Full-screen cover, 3D page flaps, 4 themes, visual templates, Data tab & What-If Simulator (`web_app/`) |
| **Alternative BI UI** | Streamlit & Plotly | Multi-template Python dashboard with cohort filters & live HiveServer2 option (`frontend/`) |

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

## 🌐 Interactive React + ECharts Web Studio (`web_app/`)

Focused cleanly on **`B.Tech` and `M.Tech`** across **14 cohorts** (`9,030` students in `web_app/` views), served live over Vite middleware from `data/mart_exports/`, `etl/logs/`, and serialized `ml/artifacts/`.

| View / Feature | What It Includes |
| :--- | :--- |
| **Welcome Cover & About Project** | Full-screen entry gate with animated Big Data tagline, compact *Pipeline Flow* popover (`HDFS -> MapReduce -> Hive ORC -> Gold Marts`), simple-English Problem & Solution walkthrough, and **3D page-flip transitions** |
| **Executive Summary & Charts** | KPI cards (`9,030` students, `6.91–8.30` CGPA spread, `62.26%` placed, `11.40 LPA` avg / `27.91 LPA` top package), 4 tailored **Branch & Degree Comparison** charts (Horizontal Bar, Area Line, Column with `27.91 LPA` Top Offer markers, Backlog Pie), and 4 **Degree & Salary Deep Dive** charts |
| **Outliers & Data Audit Cards** | `Data Cleaning Check` (`1,026,109` raw -> `980,004` clean + `46,105` quarantine) & `Missing Job Sector Cleanup` (`Unmapped / Pending Audit`) with one-click jumps to the **Data** tab |
| **Summarize by Visuals** | **4 layout templates** (*Editorial Bento*, *Slide Deck 2×4*, *Widescreen Story*, *Chapter Studio*), quick presets, 4 cohort filters, and **8 chart types** (Heatmap, Line, Scatter, Donut, Histogram, Smooth KDE Density, Area, Stacked/Grouped Bar) |
| **`Data` Tab** | Dedicated searchable, sortable, paginated table of highlighted/at-risk/top-performer student records with instant **`What-If`** handoff back to the simulator |
| **What-If Simulator** | Interactive sliders for Branch, Degree, Entry Type, Current CGPA, Class Attendance %, Pending Backlogs & Backlogs Cleared powered by scikit-learn weights |

---

## 🖥️ Multi-Template Streamlit Dashboard (`frontend/`)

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
├── web_app/
│   ├── src/
│   │   ├── App.tsx                  # 3D-flap router: Cover, About, Dashboard, Visuals & Data
│   │   ├── components/              # Charts, DataTabView, SummarizeVisualsView, Simulator, Cover
│   │   └── utils/                   # Theme tokens, 3D motion, ML inference & visual analytics
│   ├── package.json                 # React 18 + Vite + Tailwind + Apache ECharts 5
│   └── vite.config.ts               # Serves /api/executive-bundle.json from mart exports & ML
├── frontend/
│   └── app.py                       # Alternative multi-template Streamlit + Plotly dashboard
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

### 3. Train ML Predictor & Launch a Frontend Dashboard
```bash
# Phase 4A: Train baseline placement/risk model
python3 ml/train_placement_risk_model.py

# Option A (Recommended): Launch the React + Vite + ECharts Web Studio (http://localhost:5175/)
cd web_app
npm install
npm run dev

# Option B: Launch the alternative Streamlit Multi-Template Dashboard (http://localhost:8501/)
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
