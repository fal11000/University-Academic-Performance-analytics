-- =============================================================================
-- University-Wide Academic Performance Analytics with Hadoop ETL
-- Phase 2: HiveQL Curated ORC Warehouse & Quarantine Loader
-- Reads MapReduce Streaming cleansed/tagged HDFS outputs (/data/university/staging/mr/*)
-- and populates univ_curated (ORC SNAPPY, partitioned & bucketed) + univ_quarantine.
-- Requires hivevar: INGESTION_DATE (e.g. --hivevar INGESTION_DATE=2026-12-16)
-- =============================================================================

SET hive.exec.dynamic.partition=true;
SET hive.exec.dynamic.partition.mode=nonstrict;
SET hive.auto.convert.join=true;
SET hive.exec.reducers.max=2;
SET tez.am.resource.memory.mb=320;
SET tez.am.launch.cmd-opts=-Xmx200m;
SET hive.tez.container.size=384;
SET hive.tez.java.opts=-Xmx256m;
SET tez.session.am.dag.submit.timeout.secs=15;
SET tez.counters.max=1000;
SET tez.counters.max.groups=200;

-- -----------------------------------------------------------------------------
-- 1. EXTERNAL STAGING TABLES OVER MAPREDUCE STREAMING OUTPUTS
-- -----------------------------------------------------------------------------
USE univ_raw;

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.stg_mr_departments (
    rec_flag STRING, c1 STRING, c2 STRING, c3 STRING, c4 STRING, c5 STRING, c6 STRING
)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/university/staging/mr/departments';

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.stg_mr_batches (
    rec_flag STRING, c1 STRING, c2 STRING, c3 STRING, c4 STRING, c5 STRING, c6 STRING, c7 STRING
)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/university/staging/mr/batches';

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.stg_mr_courses (
    rec_flag STRING, c1 STRING, c2 STRING, c3 STRING, c4 STRING, c5 STRING,
    c6 STRING, c7 STRING, c8 STRING, c9 STRING, c10 STRING
)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/university/staging/mr/courses';

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.stg_mr_students (
    rec_flag STRING, c1 STRING, c2 STRING, c3 STRING, c4 STRING, c5 STRING, c6 STRING,
    c7 STRING, c8 STRING, c9 STRING, c10 STRING, c11 STRING, c12 STRING, c13 STRING, c14 STRING
)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/university/staging/mr/students';

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.stg_mr_academic_performance (
    rec_flag STRING, c1 STRING, c2 STRING, c3 STRING, c4 STRING, c5 STRING, c6 STRING,
    c7 STRING, c8 STRING, c9 STRING, c10 STRING, c11 STRING, c12 STRING, c13 STRING,
    c14 STRING, c15 STRING, c16 STRING, c17 STRING, c18 STRING
)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/university/staging/mr/academic_performance';

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.stg_mr_attendance (
    rec_flag STRING, c1 STRING, c2 STRING, c3 STRING, c4 STRING, c5 STRING, c6 STRING,
    c7 STRING, c8 STRING, c9 STRING, c10 STRING, c11 STRING, c12 STRING, c13 STRING,
    c14 STRING, c15 STRING
)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/university/staging/mr/attendance';

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.stg_mr_placements (
    rec_flag STRING, c1 STRING, c2 STRING, c3 STRING, c4 STRING, c5 STRING, c6 STRING,
    c7 STRING, c8 STRING, c9 STRING, c10 STRING, c11 STRING, c12 STRING, c13 STRING,
    c14 STRING, c15 STRING, c16 STRING, c17 STRING, c18 STRING, c19 STRING, c20 STRING
)
ROW FORMAT DELIMITED FIELDS TERMINATED BY '\t'
STORED AS TEXTFILE
LOCATION '/data/university/staging/mr/placements';

-- -----------------------------------------------------------------------------
-- 2. SILVER LAYER: LOAD CURATED DIMENSIONS (IDEMPOTENT INSERT OVERWRITE)
-- -----------------------------------------------------------------------------
USE univ_curated;

INSERT OVERWRITE TABLE univ_curated.dim_department
SELECT
    ROW_NUMBER() OVER (ORDER BY s.c1) AS department_key,
    s.c1 AS department_code,
    s.c2 AS department_name,
    s.c3 AS school_name,
    s.c4 AS hod_name,
    CAST(s.c5 AS SMALLINT) AS established_year,
    s.c6 AS accreditation_status,
    CURRENT_TIMESTAMP() AS etl_loaded_ts
FROM univ_raw.stg_mr_departments s
WHERE s.rec_flag = 'C';

INSERT OVERWRITE TABLE univ_curated.dim_batch
SELECT
    ROW_NUMBER() OVER (ORDER BY s.c1) AS batch_key,
    s.c1 AS batch_id,
    CAST(s.c2 AS INT) AS batch_year,
    s.c3 AS program_code,
    s.c4 AS program_name,
    CAST(s.c5 AS TINYINT) AS duration_years,
    CAST(s.c6 AS INT) AS graduation_year,
    s.c7 AS curriculum_version,
    CURRENT_TIMESTAMP() AS etl_loaded_ts
FROM univ_raw.stg_mr_batches s
WHERE s.rec_flag = 'C';

INSERT OVERWRITE TABLE univ_curated.dim_course
SELECT
    ROW_NUMBER() OVER (ORDER BY s.c1) AS course_key,
    s.c1 AS course_id,
    s.c2 AS course_code,
    s.c3 AS course_name,
    d.department_key,
    CAST(s.c5 AS TINYINT) AS credits,
    CAST(s.c6 AS TINYINT) AS semester_offered,
    s.c7 AS course_type,
    CAST(s.c8 AS SMALLINT) AS max_internal_marks,
    CAST(s.c9 AS SMALLINT) AS max_external_marks,
    CAST(s.c10 AS BOOLEAN) AS is_active,
    CURRENT_TIMESTAMP() AS etl_loaded_ts
FROM univ_raw.stg_mr_courses s
INNER JOIN univ_curated.dim_department d
    ON s.c4 = d.department_code
WHERE s.rec_flag = 'C';

INSERT OVERWRITE TABLE univ_curated.dim_student
SELECT
    ROW_NUMBER() OVER (ORDER BY s.c1) AS student_key,
    s.c1 AS student_id,
    s.c2 AS roll_number,
    s.c3 AS full_name,
    s.c4 AS gender,
    CAST(s.c5 AS DATE) AS date_of_birth,
    s.c6 AS email,
    s.c7 AS phone,
    d.department_key,
    b.batch_key,
    s.c10 AS admission_type,
    CAST(s.c11 AS DECIMAL(5,2)) AS entry_exam_percentile,
    CAST(s.c12 AS BOOLEAN) AS scholarship_flag,
    s.c13 AS academic_status,
    CAST(s.c14 AS TIMESTAMP) AS record_updated_ts,
    CURRENT_TIMESTAMP() AS etl_loaded_ts
FROM univ_raw.stg_mr_students s
INNER JOIN univ_curated.dim_department d
    ON s.c8 = d.department_code
INNER JOIN univ_curated.dim_batch b
    ON s.c9 = b.batch_id
WHERE s.rec_flag = 'C';

-- -----------------------------------------------------------------------------
-- 3. SILVER LAYER: LOAD PARTITIONED & BUCKETED FACT TABLES
-- -----------------------------------------------------------------------------

-- 3.1 Academic Performance (computes backlog clearance + SGPA/CGPA snapshots)
WITH joined_acad AS (
    SELECT
        s.c1 AS perf_id,
        st.student_key,
        cr.course_key,
        d.department_key,
        b.batch_key,
        s.c6 AS academic_year,
        CAST(s.c7 AS TINYINT) AS semester_no,
        CAST(s.c8 AS TINYINT) AS attempt_no,
        CAST(s.c9 AS DECIMAL(5,2)) AS internal_marks,
        CAST(s.c10 AS DECIMAL(5,2)) AS external_marks,
        CAST(s.c11 AS DECIMAL(5,2)) AS total_marks,
        s.c12 AS grade_letter,
        CAST(s.c13 AS DECIMAL(4,2)) AS grade_points,
        CAST(s.c14 AS TINYINT) AS credits_registered,
        CAST(s.c15 AS TINYINT) AS credits_earned,
        CAST(s.c16 AS BOOLEAN) AS is_backlog,
        CAST(s.c17 AS DATE) AS exam_date
    FROM univ_raw.stg_mr_academic_performance s
    INNER JOIN univ_curated.dim_student st ON s.c2 = st.student_id
    INNER JOIN univ_curated.dim_course cr ON s.c3 = cr.course_id
    INNER JOIN univ_curated.dim_department d ON s.c4 = d.department_code
    INNER JOIN univ_curated.dim_batch b ON s.c5 = b.batch_id
    WHERE s.rec_flag = 'C'
),
with_flags AS (
    SELECT
        *,
        CASE
            WHEN is_backlog = true
                 AND MAX(CASE WHEN is_backlog = false THEN 1 ELSE 0 END)
                     OVER (PARTITION BY student_key, course_key) = 1
            THEN true
            ELSE false
        END AS is_backlog_cleared,
        ROW_NUMBER() OVER (PARTITION BY student_key, course_key, semester_no ORDER BY attempt_no DESC) AS rn_latest
    FROM joined_acad
),
sem_gpa AS (
    SELECT
        student_key,
        semester_no,
        SUM(CAST(grade_points AS DOUBLE) * CAST(credits_registered AS DOUBLE)) AS sem_weighted_pts,
        SUM(CAST(credits_registered AS DOUBLE)) AS sem_credits
    FROM with_flags
    WHERE rn_latest = 1
    GROUP BY student_key, semester_no
),
cum_gpa AS (
    SELECT
        student_key,
        semester_no,
        CAST(ROUND(sem_weighted_pts / NULLIF(sem_credits, 0.0), 2) AS DECIMAL(4,2)) AS sgpa_snapshot,
        CAST(ROUND(
            SUM(sem_weighted_pts) OVER (PARTITION BY student_key ORDER BY semester_no ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
            / NULLIF(SUM(sem_credits) OVER (PARTITION BY student_key ORDER BY semester_no ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 0.0),
            2
        ) AS DECIMAL(4,2)) AS cgpa_snapshot
    FROM sem_gpa
)
INSERT OVERWRITE TABLE univ_curated.fact_academic_performance PARTITION (academic_year)
SELECT
    w.perf_id,
    w.student_key,
    w.course_key,
    w.department_key,
    w.batch_key,
    w.semester_no,
    w.attempt_no,
    w.internal_marks,
    w.external_marks,
    w.total_marks,
    w.grade_letter,
    w.grade_points,
    w.credits_registered,
    w.credits_earned,
    w.is_backlog,
    w.is_backlog_cleared,
    g.sgpa_snapshot,
    g.cgpa_snapshot,
    w.exam_date,
    CURRENT_TIMESTAMP() AS etl_loaded_ts,
    w.academic_year
FROM with_flags w
LEFT JOIN cum_gpa g
    ON w.student_key = g.student_key
   AND w.semester_no = g.semester_no;

-- 3.2 Attendance
INSERT OVERWRITE TABLE univ_curated.fact_attendance PARTITION (academic_year)
SELECT
    s.c1 AS attendance_id,
    st.student_key,
    cr.course_key,
    d.department_key,
    b.batch_key,
    CAST(s.c7 AS TINYINT) AS semester_no,
    s.c8 AS attendance_month,
    CAST(s.c9 AS SMALLINT) AS classes_held,
    CAST(s.c10 AS SMALLINT) AS classes_attended,
    CAST(s.c11 AS SMALLINT) AS medical_excused_classes,
    CAST(s.c12 AS DECIMAL(5,2)) AS attendance_pct,
    CAST(s.c13 AS BOOLEAN) AS below_threshold_flag,
    s.c14 AS threshold_band,
    CURRENT_TIMESTAMP() AS etl_loaded_ts,
    s.c6 AS academic_year
FROM univ_raw.stg_mr_attendance s
INNER JOIN univ_curated.dim_student st ON s.c2 = st.student_id
INNER JOIN univ_curated.dim_course cr ON s.c3 = cr.course_id
INNER JOIN univ_curated.dim_department d ON s.c4 = d.department_code
INNER JOIN univ_curated.dim_batch b ON s.c5 = b.batch_id
WHERE s.rec_flag = 'C';

-- 3.3 Placements
INSERT OVERWRITE TABLE univ_curated.fact_placements PARTITION (placement_year)
SELECT
    s.c1 AS placement_key,
    st.student_key,
    d.department_key,
    b.batch_key,
    s.c6 AS drive_id,
    CAST(s.c7 AS TINYINT) AS offer_rank,
    s.c8 AS placement_status,
    s.c9 AS company_name,
    s.c10 AS industry_sector,
    s.c11 AS job_role,
    s.c12 AS offer_type,
    CAST(s.c13 AS DECIMAL(6,2)) AS ctc_lpa,
    CAST(s.c14 AS DECIMAL(6,2)) AS base_salary_lpa,
    s.c15 AS joining_location,
    CAST(s.c16 AS DATE) AS offer_date,
    CAST(s.c17 AS BOOLEAN) AS is_accepted_offer,
    CAST(s.c18 AS DECIMAL(4,2)) AS cgpa_at_placement,
    CAST(s.c19 AS TINYINT) AS active_backlogs_at_placement,
    CAST(s.c20 AS DECIMAL(5,2)) AS avg_attendance_pct_snapshot,
    CURRENT_TIMESTAMP() AS etl_loaded_ts,
    CAST(s.c5 AS INT) AS placement_year
FROM univ_raw.stg_mr_placements s
INNER JOIN univ_curated.dim_student st ON s.c2 = st.student_id
INNER JOIN univ_curated.dim_department d ON s.c3 = d.department_code
INNER JOIN univ_curated.dim_batch b ON s.c4 = b.batch_id
WHERE s.rec_flag = 'C';

-- -----------------------------------------------------------------------------
-- 4. QUARANTINE LAYER: CONSOLIDATED DQ REJECTIONS (IDEMPOTENT OVERWRITE)
-- -----------------------------------------------------------------------------
INSERT OVERWRITE TABLE univ_quarantine.dq_rejected_records PARTITION (ingestion_date = '${hivevar:INGESTION_DATE}')
SELECT c1, c2, c3, c4, c5, CURRENT_TIMESTAMP() FROM univ_raw.stg_mr_departments WHERE rec_flag = 'Q'
UNION ALL
SELECT c1, c2, c3, c4, c5, CURRENT_TIMESTAMP() FROM univ_raw.stg_mr_batches WHERE rec_flag = 'Q'
UNION ALL
SELECT c1, c2, c3, c4, c5, CURRENT_TIMESTAMP() FROM univ_raw.stg_mr_courses WHERE rec_flag = 'Q'
UNION ALL
SELECT c1, c2, c3, c4, c5, CURRENT_TIMESTAMP() FROM univ_raw.stg_mr_students WHERE rec_flag = 'Q'
UNION ALL
SELECT c1, c2, c3, c4, c5, CURRENT_TIMESTAMP() FROM univ_raw.stg_mr_academic_performance WHERE rec_flag = 'Q'
UNION ALL
SELECT c1, c2, c3, c4, c5, CURRENT_TIMESTAMP() FROM univ_raw.stg_mr_attendance WHERE rec_flag = 'Q'
UNION ALL
SELECT c1, c2, c3, c4, c5, CURRENT_TIMESTAMP() FROM univ_raw.stg_mr_placements WHERE rec_flag = 'Q';
