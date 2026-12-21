# Capstone Architecture & Evaluation Guide

**Project Title:** University-Wide Academic Performance Analytics with Hadoop ETL  
**Verification Target:** End-to-End 5-Phase Data Engineering, Hive Warehouse, ML & Streamlit BI Platform

---

## 1. End-to-End Data Flow & Architecture

```mermaid
flowchart LR
    GEN["Phase 1: Synthetic Generator<br/>data/generate_university_data.py<br/>1,026,109 raw rows (3.5% dirty rate)"] --> HDFS_RAW["Phase 2a: HDFS Raw Zone<br/>/data/university/raw/<entity>/<br/>+ univ_raw external tables"]
    HDFS_RAW --> MR["Phase 2b: Hadoop Streaming ETL<br/>cleanse_mapper.py + dedupe_reducer.py<br/>String/date normalization, dedupe, FK & range DQ"]
    MR --> QUAR["Quarantine Zone<br/>/data/university/quarantine/<br/>univ_quarantine.dq_rejected_records<br/>46,105 rejected rows"]
    MR --> CUR["Phase 2c: Curated ORC Warehouse<br/>univ_curated (4 dims + 3 facts)<br/>980,004 clean rows (Delta = 0)"]
    CUR --> MART["Phase 3: Hive + Tez Gold Marts<br/>univ_mart (4 ORC tables + 6 views)<br/>mart_student_360, outlier flags, dept KPIs"]
    MART --> EXP["Gold Exports & Audit Logs<br/>data/mart_exports/*.csv + KPI JSON<br/>etl/logs/*.json"]
    EXP --> ML["Phase 4a: Applied ML<br/>ml/train_placement_risk_model.py<br/>LogReg Placement + Ridge CTC"]
    EXP --> UI["Phase 4b: Streamlit + Plotly UI<br/>frontend/app.py (4 themes, 5 tabs)<br/>Outlier Toggle & What-If Simulator"]
    ML --> UI
```

---

## 2. Medallion Warehouse Schema (`01_create_tables.sql` -> `03_create_mart_views.sql`)

| Layer | Hive Database | Key Tables / Views | Purpose & Grain |
| :--- | :--- | :--- | :--- |
| **Bronze (Raw)** | `univ_raw` | `raw_departments`, `raw_batches`, `raw_courses`, `raw_students`, `raw_academic_performance`, `raw_attendance_records`, `raw_placement_records` | External `OpenCSVSerde` tables over immutable CSVs in HDFS `/data/university/raw/*`. |
| **Quarantine** | `univ_quarantine` | `dq_rejected_records` | Records failing DQ rules (`dq_rule_code`, `dq_failure_reason`, lineage) stored in `/data/university/quarantine/`. |
| **Silver (Curated)** | `univ_curated` | **Dims:** `dim_department`, `dim_batch`, `dim_course`, `dim_student`<br/>**Facts:** `fact_academic_performance`, `fact_attendance`, `fact_placements` | Clean typed **ORC + Snappy** star schema enforcing valid FKs, deduped natural keys, normalized dates, and derived metrics (`attendance_pct`, `is_below_75`, `is_backlog`, `ctc_lpa`). |
| **Gold (Mart)** | `univ_mart` | **Tables:** `mart_student_360`, `mart_course_performance`, `mart_semester_trends`, `mart_dept_batch_kpis`<br/>**Views:** `vw_student_performance_summary`, `vw_course_backlog_hotspots`, `vw_attendance_bracket_outcomes`, `vw_placement_outcomes_by_tier`, `vw_at_risk_students`, `vw_outlier_students` | Pre-joined analytical tables and semantic views optimized for BI dashboards, outlier governance, faculty intervention lists, and ML feature extraction. |

---

## 3. Core Engineering Design Trade-Offs

### A. ORC + Snappy Storage in Curated & Mart Layers
- **Choice:** Text `OpenCSVSerde` strictly in `univ_raw`; columnar **ORC + Snappy** in `univ_curated` and `univ_mart`.
- **Why:** Raw ingestion tolerates dirty strings and schema edge cases without failing reads, while downstream ORC provides column pruning, predicate pushdown (min/max stripe statistics), and high compression across the 774K+ row `fact_attendance` table.
- **Trade-off:** Requires an explicit `INSERT OVERWRITE` / staged load step (`sql/hive/02_load_curated_orc.hql`) instead of appending raw CSVs directly.

### B. Partitioning + Bucketing Strategy
- **Choice:** Low-cardinality partition columns (`batch_year`, `academic_year`, `placement_year`) paired with high-cardinality hash bucketing (`CLUSTERED BY (student_id)` / `course_id` into 8–16 buckets).
- **Why:** Partitioning by `student_id` or `course_id` would create tens of thousands of tiny HDFS directories (NameNode memory pressure). Coarse time/batch partitioning enables Tez partition pruning while bucketing collocates join keys.

### C. Explicit Quarantine Table (`Delta = 0` Conservation Law)
- **Choice:** Every incoming row is deterministically routed either to `univ_curated` or to `univ_quarantine.dq_rejected_records` with machine-readable rule codes (duplicates, missing required fields, orphan foreign keys, date parse errors, out-of-range marks/attendance/CTC).
- **Verified Phase 2 Audit (`etl/logs/etl_audit_2026-12-17.json`):**
  - **Raw Input:** `1,026,109` rows
  - **Curated Output:** `980,004` rows (`dim_student: 9,857`, `fact_academic_performance: 197,141`, `fact_attendance: 766,930`, `fact_placements: 5,819`, plus dims `8 + 9 + 240`)
  - **Quarantined Output:** `46,105` rows (`raw_students: 239`, `raw_academic_performance: 9,877`, `raw_attendance: 35,777`, `raw_placements: 212`; includes `7,630` `DQ_OUT_OF_RANGE` rejects across all 4 entities)
  - **Valid Statistical Outliers Flagged in Gold:** `1,242` students tagged with `outlier_flag` & `outlier_tier` (`mart_student_360` / `vw_outlier_students`) rather than silently dropped
  - **Reconciliation Delta:** `0` (`all_reconciled: true`)

### D. Hybrid Dual-Architecture Docker Stack on Apple Silicon
- **Choice:** `namenode` and `datanode` (`apache/hadoop:3.3.6`) run on `linux/amd64`; `resourcemanager`, `nodemanager`, `hive-metastore`, and `hiveserver2` (`univ-hive:4.0.1`) run on native `arm64`, alongside `postgres-metastore`.
- **Why:** Avoids Rosetta 2 multi-threaded `fork()` deadlocks in Tez/HiveServer2 execution paths while constraining JVMs (`-Xmx256m` Tez containers, `320 MB` AM, `tez.counters.max=1000`, `HADOOP_CLIENT_OPTS=-Xmx256m` for Beeline) to run reliably inside a ~3.8 GiB Docker Desktop VM.

### E. Pre-Computed Gold Exports + Streamlit Caching
- **Choice:** `etl/03_run_hive_analytics.py` exports 9 aggregated CSVs and `university_executive_kpis.json` to `data/mart_exports/`; `frontend/data_loader.py` loads those artifacts with `@st.cache_data` (while preserving optional live Hive/Beeline status checks).
- **Why:** Filtering across 5 tabs (`Executive Overview`, `Academic Performance & Courses`, `Attendance vs. Performance`, `Placements & What-If Simulator`, `Data Pipeline & Quality Audit`) responds instantaneously instead of stalling UI clicks on 10–30 second Hive/Tez queries.
- **Trade-off:** Dashboard reflects the latest batch ETL/Phase 3 run rather than sub-second streaming writes—ideal for academic term/semester analytics.

---

## 4. Verified Analytical & ML Benchmarks

### Executive KPIs (`data/mart_exports/university_executive_kpis.json`)
- **Curated Active Students:** `9,857` | **Average CGPA:** `7.68` | **Average Attendance:** `77.52%`
- **Below 75% Attendance:** `3,816` students | **Active Backlogs:** `1,441` students | **At-Risk Watchlist:** `3,851` (`1,653` High Risk) | **Flagged Valid Outliers:** `1,242`
- **Placement Outcomes (Final-Year Cycle):** `5,499` eligible/tracked -> `3,517` placed (`63.96%` rate)
- **CTC Distribution:** Mean `11.64 LPA`, Median `11.81 LPA`, Max `27.91 LPA`
- **Observed Correlations:** Student Attendance vs. CGPA `r = 0.8363`; Course Attendance vs. Total Marks `r = 0.6519`

### Cohort CGPA Spread (`6.90–8.30`, Department × Program Weighted Means)
| Rank | Department | Program | Students | Weighted Avg CGPA | Avg Marks | Active Backlog % |
| ---: | :--- | :--- | ---: | ---: | ---: | ---: |
| 1 | `AI_DS` | `MTECH` | 381 | **8.30** | 78.73 | 4.20% |
| 2 | `CSE` | `MTECH` | 605 | **8.23** | 77.99 | 4.46% |
| 3 | `MBA` | `MBA` | 827 | **8.23** | 78.01 | 4.47% |
| 5 | `AI_DS` | `BTECH` | 971 | **7.91** | 74.97 | 7.93% |
| 7 | `CSE` | `BTECH` | 1,565 | **7.81** | 74.19 | 9.90% |
| 12 | `ECE` | `BTECH` | 1,022 | **7.37** | 70.18 | 20.94% |
| 14 | `MECH` | `BTECH` | 740 | **7.04** | 67.39 | 30.00% |
| 15 | `CIVIL` | `BTECH` | 530 | **6.90** | 66.40 | 37.92% |

### Attendance Bracket Outcomes (`data/mart_exports/attendance_bracket_outcomes.csv`)
| Attendance Band | Students | Share (%) | Avg CGPA | Students w/ Backlogs (%) | Placement Rate (%) | Avg CTC (LPA) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `<65%` | 1,622 | 16.46% | 5.75 | 75.52% | 16.60% | 7.41 |
| `65-75%` | 2,194 | 22.26% | 7.45 | 9.07% | 54.81% | 9.36 |
| `75-85%` | 2,734 | 27.74% | 7.98 | 0.44% | 74.12% | 11.16 |
| `>85%` | 3,307 | 33.55% | 8.53 | 0.15% | 86.68% | 13.40 |

### Lightweight ML Models (`ml/artifacts/model_metrics.json`)
- **Placement Classifier (`LogisticRegression` Pipeline, `4,127` train / `1,032` test):**
  - `ROC-AUC = 0.8822`, `Accuracy = 82.46%`, `Precision = 82.48%`, `Recall = 94.32%`, `F1 = 88.01%`
  - Top drivers: `active_backlogs` (`-1.5172`), `current_cgpa` (`+0.7871`), `overall_attendance_pct` (`+0.6261`).
- **Expected CTC Regressor (`Ridge`, `2,813` placed train / `704` test):**
  - `MAE = 1.733 LPA`, `R² = 0.5996`.

---

## 5. Cold-Start & Final Verification Commands

```bash
# 1. Start Hadoop, YARN, Postgres Metastore, and Hive 4 stack
docker compose up -d --build
docker compose ps

# 2. (Optional full re-run from scratch) Phases 1 -> 4
# Note: On iCloud-synced macOS Desktop folders, `.venv` is symlinked to `.venv.nosync`
# so iCloud Drive cannot evict Python site-packages into dataless stubs.
source .venv/bin/activate
python3 data/generate_university_data.py --num-students 10000
python3 etl/01_ingest_to_hdfs.py
python3 etl/02_run_hadoop_etl.py
python3 etl/03_run_hive_analytics.py
python3 ml/train_placement_risk_model.py

# 3. Phase 5: End-to-End Automated Verification (cluster + HDFS + Hive + exports + ML + AppTest)
python3 scripts/verify_e2e_pipeline.py

# 4. Launch Streamlit Dashboard (http://localhost:8501)
streamlit run frontend/app.py

# 5. Teardown (keep volumes for quick restart, or add `-v` for clean wipe)
docker compose down
# docker compose down -v
```

---

## 6. Live Demo Script (5 Minutes) & Viva Checklist

### 5-Minute Live Demo Flow
1. **Cluster & Warehouse Proof (60s):** Run `docker compose ps` and `python3 scripts/verify_e2e_pipeline.py` in terminal to show healthy HDFS/YARN/Hive containers, live `univ_curated` + `univ_mart` counts, and `Delta = 0`.
2. **Executive & Department Drilldown (60s):** Open `http://localhost:8501` -> Tab 1 (*Executive Overview*). Switch between UI templates (`Executive Obsidian`, `Academic Royal`, `Emerald Analytics`, `Sunset Coral Studio`) and filter cohorts to show clear CGPA/CTC differentiation across `MBA`, `AI_DS`, `CSE`, `MECH`, and `CIVIL`.
3. **Academic & Attendance Evidence (60s):** Switch to Tab 2 (*Academic Performance & Courses*) and Tab 3 (*Attendance & At-Risk Watchlist*). Highlight the `<65%` vs `>85%` backlog cliff (`75.52%` vs `0.15%`) and placement jump (`16.60%` to `86.68%`), plus CSV download on the At-Risk Watchlist.
4. **Placements & ML "What-If" Simulator (60s):** Open Tab 4 (*Placements & What-If Simulator*). Pick an existing student or adjust `CGPA`, `Attendance %`, and `Active Backlogs` sliders to show real-time placement probability gauge, log-odds attribution, and expected CTC shifts.
5. **Data Quality & Outlier Governance (60s):** Open Tab 5 (*Data Pipeline & Quality Audit*) to show exact `1,026,109` raw -> `980,004` curated + `46,105` quarantined Sankey reconciliation (`Delta = 0`), plus `1,242` legitimate flagged outliers vs. `7,630` `DQ_OUT_OF_RANGE` invalid rejects.

### Likely Viva Questions & Crisp Answers
- **Q1: Why use Hadoop Streaming Python MR instead of doing all cleansing inside Hive SQL?**  
  Hadoop Streaming scales horizontally across HDFS blocks using arbitrary deterministic Python rules (`dq_utils.py`) — handling multi-format date parsing, regex phone/email checks, and structured reason-code emission cleanly in one pass before ORC load.
- **Q2: Why keep 46,105 invalid rows instead of deleting them?**  
  In governed university reporting, silent drops destroy trust. Routing rejects to `univ_quarantine.dq_rejected_records` preserves 100% row accountability (`Delta = 0`) and lets source teams fix bad ERP/SIS records, while separating impossible values (`DQ_OUT_OF_RANGE`) from legitimate extreme outliers (`outlier_flag` in Gold).
- **Q3: How did you prevent small-file explosion in Hive?**  
  By partitioning only on low-cardinality academic/batch/placement years (`2020`–`2025`) rather than student IDs, while bucketing `student_id` and `course_id` into fixed hash buckets.
- **Q4: How can you show the ML model isn't overfit or slow?**  
  We use stratified/held-out train-test splits (`model_metrics.json`), interpretable regularized linear models (`LogisticRegression` + `Ridge`), and serialize a single `.joblib` bundle (`placement_risk_bundle.joblib`) cached in Streamlit so inference runs in milliseconds.
- **Q5: What happens if a judge asks to verify data directly inside HDFS or Hive during the viva?**  
  Run `python3 scripts/verify_e2e_pipeline.py` (queries live HiveServer2 via Beeline, checks HDFS `/data/university/*` and YARN NodeManager, and validates every export CSV and Streamlit tab).

---

## 7. Alternative Executive Intelligence Web App (`web_app/`)

In addition to the 5-view Streamlit dashboard (`frontend/app.py`), the repository includes a standalone **React 18 + TypeScript + Vite 5 + Tailwind CSS + Apache ECharts** executive app under `web_app/`:

1. **Act 1 — Executive Brief:** 4 top-level KPI cards (Curated Students, Cohort CGPA Spread, Placement Conversion, Accepted CTC Profile) + an interactive Apache ECharts Cohort Comparison (`Department × Program`).
2. **Act 2 — Outlier & Quarantine Triage:** Live `Delta = 0` audit reconciliation bar (`univ_raw` vs. `univ_curated` + `univ_quarantine`), filterable statistical outlier watchlist, and explicit highlighting of `PLACED` rows with unmapped/blank industry sector cleanly labeled **`Unmapped / Pending Audit`**.
3. **Act 3 — What-If Simulator:** Interactive sliders (Attendance %, Active Backlogs, Cleared Backlogs, CGPA, Department, Program) backed by the exact fitted scikit-learn `LogisticRegression` & `Ridge` weights from `ml/artifacts/placement_risk_bundle.joblib`, rendered with an Apache ECharts probability gauge and log-odds feature attribution chart.

### Launch Commands
```bash
cd web_app
npm install          # First time only (excluded via .gitignore)
npm run dev          # Serves UI on http://localhost:5175 + live /api/executive-bundle.json from ../data/mart_exports/
npm run build        # Verifies TypeScript types & production bundle (excluded via .gitignore)
```
