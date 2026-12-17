-- =============================================================================
-- University-Wide Academic Performance Analytics with Hadoop ETL
-- Phase 3: Gold Layer Data Marts (ORC Tables) & Reporting Views in univ_mart
-- Compatible with Apache Hive 4.x (Tez + ORC) — Safe & Idempotent to Re-run
-- =============================================================================

SET hive.auto.convert.join=true;
SET hive.exec.reducers.max=2;
SET tez.am.resource.memory.mb=320;
SET tez.am.launch.cmd-opts=-Xmx200m;
SET hive.tez.container.size=384;
SET hive.tez.java.opts=-Xmx256m;
SET tez.session.am.dag.submit.timeout.secs=15;
SET tez.counters.max=1000;
SET tez.counters.max.groups=200;

USE univ_mart;

-- =============================================================================
-- 1. GOLD MATERIALIZED ORC TABLES
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1.1 mart_student_360 (Canonical 1-row-per-student analytics & ML feature table)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS univ_mart.mart_student_360;
CREATE TABLE univ_mart.mart_student_360 (
    student_key               BIGINT,
    student_id                STRING,
    roll_number               STRING,
    full_name                 STRING,
    gender                    STRING,
    email                     STRING,
    department_key            INT,
    department_code           STRING,
    department_name           STRING,
    school_name               STRING,
    batch_key                 INT,
    batch_id                  STRING,
    batch_year                INT,
    program_code              STRING,
    graduation_year           INT,
    admission_type            STRING,
    entry_exam_percentile     DECIMAL(5,2),
    scholarship_flag          BOOLEAN,
    academic_status           STRING,
    semesters_completed       INT,
    courses_attempted         BIGINT,
    latest_sgpa               DECIMAL(4,2),
    current_cgpa              DECIMAL(4,2),
    avg_marks                 DECIMAL(5,2),
    total_backlog_events      BIGINT,
    cleared_backlogs          BIGINT,
    active_backlogs           BIGINT,
    total_classes_held        BIGINT,
    total_classes_attended    BIGINT,
    overall_attendance_pct    DECIMAL(5,2),
    attendance_bracket        STRING,
    months_below_75_count     BIGINT,
    placement_year            INT,
    placement_status          STRING,
    total_offers              BIGINT,
    accepted_company          STRING,
    accepted_industry         STRING,
    accepted_role             STRING,
    accepted_ctc_lpa          DECIMAL(6,2),
    highest_ctc_lpa           DECIMAL(6,2),
    package_tier              STRING,
    at_risk_flag              BOOLEAN,
    risk_tier                 STRING,
    risk_reasons              STRING,
    outlier_flag              BOOLEAN,
    outlier_tier              STRING,
    mart_refreshed_ts         TIMESTAMP
)
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

WITH acad_ranked AS (
    SELECT
        student_key,
        course_key,
        semester_no,
        attempt_no,
        total_marks,
        is_backlog,
        is_backlog_cleared,
        sgpa_snapshot,
        cgpa_snapshot,
        ROW_NUMBER() OVER (
            PARTITION BY student_key
            ORDER BY semester_no DESC, attempt_no DESC
        ) AS rn_student_latest,
        ROW_NUMBER() OVER (
            PARTITION BY student_key, course_key, semester_no
            ORDER BY attempt_no DESC
        ) AS rn_course_latest
    FROM univ_curated.fact_academic_performance
),
acad_agg AS (
    SELECT
        student_key,
        CAST(MAX(semester_no) AS INT) AS semesters_completed,
        COUNT(DISTINCT course_key) AS courses_attempted,
        CAST(MAX(CASE WHEN rn_student_latest = 1 THEN sgpa_snapshot END) AS DECIMAL(4,2)) AS latest_sgpa,
        CAST(MAX(CASE WHEN rn_student_latest = 1 THEN cgpa_snapshot END) AS DECIMAL(4,2)) AS current_cgpa,
        CAST(ROUND(AVG(CASE WHEN rn_course_latest = 1 THEN CAST(total_marks AS DOUBLE) END), 2) AS DECIMAL(5,2)) AS avg_marks,
        SUM(CASE WHEN is_backlog = true THEN 1 ELSE 0 END) AS total_backlog_events,
        COUNT(DISTINCT CASE WHEN is_backlog = true AND is_backlog_cleared = true THEN course_key END) AS cleared_backlogs,
        COUNT(DISTINCT CASE WHEN is_backlog = true AND is_backlog_cleared = false THEN course_key END) AS active_backlogs
    FROM acad_ranked
    GROUP BY student_key
),
att_agg AS (
    SELECT
        student_key,
        SUM(CAST(classes_held AS BIGINT)) AS total_classes_held,
        SUM(CAST(classes_attended + medical_excused_classes AS BIGINT)) AS total_classes_attended,
        CAST(ROUND(AVG(CAST(attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS overall_attendance_pct,
        SUM(CASE WHEN below_threshold_flag = true THEN 1 ELSE 0 END) AS months_below_75_count
    FROM univ_curated.fact_attendance
    GROUP BY student_key
),
place_agg AS (
    SELECT
        student_key,
        MAX(placement_year) AS placement_year,
        MAX(placement_status) AS placement_status,
        SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) AS total_offers,
        MAX(CASE WHEN is_accepted_offer = true THEN company_name END) AS accepted_company,
        MAX(CASE WHEN is_accepted_offer = true THEN industry_sector END) AS accepted_industry,
        MAX(CASE WHEN is_accepted_offer = true THEN job_role END) AS accepted_role,
        CAST(MAX(CASE WHEN is_accepted_offer = true THEN ctc_lpa ELSE 0.00 END) AS DECIMAL(6,2)) AS accepted_ctc_lpa,
        CAST(MAX(ctc_lpa) AS DECIMAL(6,2)) AS highest_ctc_lpa
    FROM univ_curated.fact_placements
    GROUP BY student_key
),
student_enriched AS (
    SELECT
        st.student_key,
        st.student_id,
        st.roll_number,
        st.full_name,
        st.gender,
        st.email,
        d.department_key,
        d.department_code,
        d.department_name,
        d.school_name,
        b.batch_key,
        b.batch_id,
        b.batch_year,
        b.program_code,
        b.graduation_year,
        st.admission_type,
        st.entry_exam_percentile,
        st.scholarship_flag,
        st.academic_status,
        COALESCE(ac.semesters_completed, 0) AS semesters_completed,
        COALESCE(ac.courses_attempted, 0) AS courses_attempted,
        ac.latest_sgpa,
        ac.current_cgpa,
        ac.avg_marks,
        COALESCE(ac.total_backlog_events, 0) AS total_backlog_events,
        COALESCE(ac.cleared_backlogs, 0) AS cleared_backlogs,
        COALESCE(ac.active_backlogs, 0) AS active_backlogs,
        COALESCE(at.total_classes_held, 0) AS total_classes_held,
        COALESCE(at.total_classes_attended, 0) AS total_classes_attended,
        at.overall_attendance_pct,
        CASE
            WHEN at.overall_attendance_pct IS NULL THEN 'UNKNOWN'
            WHEN at.overall_attendance_pct < 65.00 THEN '1. <65% (Critical)'
            WHEN at.overall_attendance_pct < 75.00 THEN '2. 65-75% (Warning)'
            WHEN at.overall_attendance_pct <= 85.00 THEN '3. 75-85% (Satisfactory)'
            ELSE '4. >85% (Exemplary)'
        END AS attendance_bracket,
        COALESCE(at.months_below_75_count, 0) AS months_below_75_count,
        pl.placement_year,
        COALESCE(pl.placement_status, 'NOT_IN_PLACEMENT_CYCLE') AS placement_status,
        COALESCE(pl.total_offers, 0) AS total_offers,
        pl.accepted_company,
        pl.accepted_industry,
        pl.accepted_role,
        COALESCE(pl.accepted_ctc_lpa, CAST(0.00 AS DECIMAL(6,2))) AS accepted_ctc_lpa,
        COALESCE(pl.highest_ctc_lpa, CAST(0.00 AS DECIMAL(6,2))) AS highest_ctc_lpa,
        CASE
            WHEN pl.placement_status = 'PLACED' AND pl.accepted_ctc_lpa >= 15.00 THEN 'TIER_1 (>=15 LPA)'
            WHEN pl.placement_status = 'PLACED' AND pl.accepted_ctc_lpa >= 10.00 THEN 'TIER_2 (10-14.99 LPA)'
            WHEN pl.placement_status = 'PLACED' AND pl.accepted_ctc_lpa >= 6.00  THEN 'TIER_3 (6-9.99 LPA)'
            WHEN pl.placement_status = 'PLACED' THEN 'STANDARD (<6 LPA)'
            WHEN pl.placement_status IS NOT NULL THEN pl.placement_status
            ELSE 'NOT_IN_PLACEMENT_CYCLE'
        END AS package_tier,
        CASE
            WHEN COALESCE(at.overall_attendance_pct, 100.00) < 65.00
              OR COALESCE(ac.current_cgpa, 10.00) < 5.50
              OR COALESCE(ac.active_backlogs, 0) >= 2
            THEN 'HIGH_RISK'
            WHEN COALESCE(at.overall_attendance_pct, 100.00) < 75.00
              OR COALESCE(ac.current_cgpa, 10.00) < 6.50
              OR COALESCE(ac.active_backlogs, 0) = 1
            THEN 'MEDIUM_RISK'
            WHEN COALESCE(at.overall_attendance_pct, 100.00) < 80.00
              OR COALESCE(ac.current_cgpa, 10.00) < 7.00
            THEN 'LOW_RISK'
            ELSE 'ON_TRACK'
        END AS risk_tier,
        COALESCE(
            NULLIF(
                CONCAT_WS('; ',
                    CASE WHEN at.overall_attendance_pct < 65.00 THEN 'ATTENDANCE<65%' END,
                    CASE WHEN at.overall_attendance_pct >= 65.00 AND at.overall_attendance_pct < 75.00 THEN 'ATTENDANCE_65_75%' END,
                    CASE WHEN ac.current_cgpa < 5.50 THEN 'CGPA<5.5' END,
                    CASE WHEN ac.current_cgpa >= 5.50 AND ac.current_cgpa < 6.50 THEN 'CGPA_5.5_6.5' END,
                    CASE WHEN COALESCE(ac.active_backlogs, 0) > 0 THEN CONCAT('ACTIVE_BACKLOGS=', CAST(ac.active_backlogs AS STRING)) END
                ),
                ''
            ),
            'NONE'
        ) AS risk_reasons
    FROM univ_curated.dim_student st
    INNER JOIN univ_curated.dim_department d ON st.department_key = d.department_key
    INNER JOIN univ_curated.dim_batch b ON st.batch_key = b.batch_key
    LEFT JOIN acad_agg ac ON st.student_key = ac.student_key
    LEFT JOIN att_agg at ON st.student_key = at.student_key
    LEFT JOIN place_agg pl ON st.student_key = pl.student_key
)
INSERT OVERWRITE TABLE univ_mart.mart_student_360
SELECT
    student_key, student_id, roll_number, full_name, gender, email,
    department_key, department_code, department_name, school_name,
    batch_key, batch_id, batch_year, program_code, graduation_year,
    admission_type, entry_exam_percentile, scholarship_flag, academic_status,
    semesters_completed, courses_attempted, latest_sgpa, current_cgpa, avg_marks,
    total_backlog_events, cleared_backlogs, active_backlogs,
    total_classes_held, total_classes_attended, overall_attendance_pct,
    attendance_bracket, months_below_75_count,
    placement_year, placement_status, total_offers,
    accepted_company, accepted_industry, accepted_role,
    accepted_ctc_lpa, highest_ctc_lpa, package_tier,
    CASE WHEN risk_tier IN ('HIGH_RISK', 'MEDIUM_RISK') THEN true ELSE false END AS at_risk_flag,
    risk_tier, risk_reasons,
    CASE
        WHEN COALESCE(current_cgpa, 7.00) >= 9.20
          OR COALESCE(current_cgpa, 7.00) < 5.30
          OR active_backlogs >= 4
          OR COALESCE(overall_attendance_pct, 75.00) < 48.00
          OR COALESCE(overall_attendance_pct, 75.00) >= 96.00
          OR (placement_status = 'PLACED' AND (accepted_ctc_lpa >= 20.00 OR accepted_ctc_lpa <= 4.40))
        THEN true
        ELSE false
    END AS outlier_flag,
    CASE
        WHEN COALESCE(current_cgpa, 7.00) >= 9.20 AND placement_status = 'PLACED' AND accepted_ctc_lpa >= 20.00 THEN 'ELITE_STAR_AND_CTC'
        WHEN placement_status = 'PLACED' AND accepted_ctc_lpa >= 20.00 THEN 'HIGH_CTC_OUTLIER'
        WHEN COALESCE(current_cgpa, 7.00) >= 9.20 THEN 'ACADEMIC_STAR_OUTLIER'
        WHEN COALESCE(current_cgpa, 7.00) < 5.30 OR active_backlogs >= 4 OR COALESCE(overall_attendance_pct, 75.00) < 48.00 THEN 'CRITICAL_STRUGGLE_OUTLIER'
        WHEN placement_status = 'PLACED' AND accepted_ctc_lpa <= 4.40 THEN 'LOW_CTC_ENTRY_OUTLIER'
        WHEN COALESCE(overall_attendance_pct, 75.00) >= 96.00 THEN 'EXEMPLARY_ATTENDANCE_OUTLIER'
        ELSE 'NORMAL'
    END AS outlier_tier,
    CURRENT_TIMESTAMP() AS mart_refreshed_ts
FROM student_enriched;

-- -----------------------------------------------------------------------------
-- 1.2 mart_course_performance (Course pass/backlog rates & attendance averages)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS univ_mart.mart_course_performance (
    course_key                 BIGINT,
    course_id                  STRING,
    course_code                STRING,
    course_name                STRING,
    department_code            STRING,
    department_name            STRING,
    credits                    TINYINT,
    semester_offered           TINYINT,
    course_type                STRING,
    total_attempts             BIGINT,
    unique_students            BIGINT,
    avg_internal_marks         DECIMAL(5,2),
    avg_external_marks         DECIMAL(5,2),
    avg_total_marks            DECIMAL(5,2),
    pass_count                 BIGINT,
    backlog_count              BIGINT,
    pass_rate_pct              DECIMAL(5,2),
    backlog_rate_pct           DECIMAL(5,2),
    avg_course_attendance_pct  DECIMAL(5,2),
    below_75_att_share_pct     DECIMAL(5,2),
    mart_refreshed_ts          TIMESTAMP
)
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

WITH crs_acad AS (
    SELECT
        course_key,
        COUNT(*) AS total_attempts,
        COUNT(DISTINCT student_key) AS unique_students,
        CAST(ROUND(AVG(CAST(internal_marks AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_internal_marks,
        CAST(ROUND(AVG(CAST(external_marks AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_external_marks,
        CAST(ROUND(AVG(CAST(total_marks AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_total_marks,
        SUM(CASE WHEN is_backlog = false THEN 1 ELSE 0 END) AS pass_count,
        SUM(CASE WHEN is_backlog = true THEN 1 ELSE 0 END) AS backlog_count
    FROM univ_curated.fact_academic_performance
    GROUP BY course_key
),
crs_att AS (
    SELECT
        course_key,
        CAST(ROUND(AVG(CAST(attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_course_attendance_pct,
        CAST(ROUND(100.0 * AVG(CASE WHEN below_threshold_flag = true THEN 1.0 ELSE 0.0 END), 2) AS DECIMAL(5,2)) AS below_75_att_share_pct
    FROM univ_curated.fact_attendance
    GROUP BY course_key
)
INSERT OVERWRITE TABLE univ_mart.mart_course_performance
SELECT
    c.course_key,
    c.course_id,
    c.course_code,
    c.course_name,
    d.department_code,
    d.department_name,
    c.credits,
    c.semester_offered,
    c.course_type,
    COALESCE(a.total_attempts, 0) AS total_attempts,
    COALESCE(a.unique_students, 0) AS unique_students,
    a.avg_internal_marks,
    a.avg_external_marks,
    a.avg_total_marks,
    COALESCE(a.pass_count, 0) AS pass_count,
    COALESCE(a.backlog_count, 0) AS backlog_count,
    CAST(ROUND(100.0 * COALESCE(a.pass_count, 0) / NULLIF(a.total_attempts, 0), 2) AS DECIMAL(5,2)) AS pass_rate_pct,
    CAST(ROUND(100.0 * COALESCE(a.backlog_count, 0) / NULLIF(a.total_attempts, 0), 2) AS DECIMAL(5,2)) AS backlog_rate_pct,
    att.avg_course_attendance_pct,
    att.below_75_att_share_pct,
    CURRENT_TIMESTAMP() AS mart_refreshed_ts
FROM univ_curated.dim_course c
INNER JOIN univ_curated.dim_department d ON c.department_key = d.department_key
LEFT JOIN crs_acad a ON c.course_key = a.course_key
LEFT JOIN crs_att att ON c.course_key = att.course_key;

-- -----------------------------------------------------------------------------
-- 1.3 mart_semester_trends (Department x Program x Academic Year x Semester KPIs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS univ_mart.mart_semester_trends (
    department_code         STRING,
    program_code            STRING,
    batch_year              INT,
    academic_year           STRING,
    semester_no             TINYINT,
    enrolled_students       BIGINT,
    course_records          BIGINT,
    avg_sgpa                DECIMAL(4,2),
    avg_cgpa                DECIMAL(4,2),
    avg_total_marks         DECIMAL(5,2),
    pass_rate_pct           DECIMAL(5,2),
    backlog_rate_pct        DECIMAL(5,2),
    avg_attendance_pct      DECIMAL(5,2),
    below_75_att_share_pct  DECIMAL(5,2),
    mart_refreshed_ts       TIMESTAMP
)
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

WITH acad_sem AS (
    SELECT
        department_key,
        batch_key,
        academic_year,
        semester_no,
        COUNT(DISTINCT student_key) AS enrolled_students,
        COUNT(*) AS course_records,
        CAST(ROUND(AVG(CAST(sgpa_snapshot AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_sgpa,
        CAST(ROUND(AVG(CAST(cgpa_snapshot AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_cgpa,
        CAST(ROUND(AVG(CAST(total_marks AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_total_marks,
        CAST(ROUND(100.0 * AVG(CASE WHEN is_backlog = false THEN 1.0 ELSE 0.0 END), 2) AS DECIMAL(5,2)) AS pass_rate_pct,
        CAST(ROUND(100.0 * AVG(CASE WHEN is_backlog = true THEN 1.0 ELSE 0.0 END), 2) AS DECIMAL(5,2)) AS backlog_rate_pct
    FROM univ_curated.fact_academic_performance
    GROUP BY department_key, batch_key, academic_year, semester_no
),
att_sem AS (
    SELECT
        department_key,
        batch_key,
        academic_year,
        semester_no,
        CAST(ROUND(AVG(CAST(attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_attendance_pct,
        CAST(ROUND(100.0 * AVG(CASE WHEN below_threshold_flag = true THEN 1.0 ELSE 0.0 END), 2) AS DECIMAL(5,2)) AS below_75_att_share_pct
    FROM univ_curated.fact_attendance
    GROUP BY department_key, batch_key, academic_year, semester_no
)
INSERT OVERWRITE TABLE univ_mart.mart_semester_trends
SELECT
    d.department_code,
    b.program_code,
    b.batch_year,
    a.academic_year,
    a.semester_no,
    a.enrolled_students,
    a.course_records,
    a.avg_sgpa,
    a.avg_cgpa,
    a.avg_total_marks,
    a.pass_rate_pct,
    a.backlog_rate_pct,
    att.avg_attendance_pct,
    att.below_75_att_share_pct,
    CURRENT_TIMESTAMP() AS mart_refreshed_ts
FROM acad_sem a
INNER JOIN univ_curated.dim_department d ON a.department_key = d.department_key
INNER JOIN univ_curated.dim_batch b ON a.batch_key = b.batch_key
LEFT JOIN att_sem att
    ON a.department_key = att.department_key
   AND a.batch_key = att.batch_key
   AND a.academic_year = att.academic_year
   AND a.semester_no = att.semester_no;

-- -----------------------------------------------------------------------------
-- 1.4 mart_dept_batch_kpis (Executive Department x Batch Scorecard)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS univ_mart.mart_dept_batch_kpis;
CREATE TABLE univ_mart.mart_dept_batch_kpis (
    department_code              STRING,
    department_name              STRING,
    school_name                  STRING,
    batch_id                     STRING,
    batch_year                   INT,
    program_code                 STRING,
    graduation_year              INT,
    total_students               BIGINT,
    avg_cgpa                     DECIMAL(4,2),
    median_cgpa                  DECIMAL(4,2),
    avg_latest_sgpa              DECIMAL(4,2),
    avg_marks                    DECIMAL(5,2),
    students_with_active_backlog BIGINT,
    avg_attendance_pct           DECIMAL(5,2),
    students_below_75_att        BIGINT,
    at_risk_students             BIGINT,
    outlier_students             BIGINT,
    placement_cycle_students     BIGINT,
    placed_students              BIGINT,
    overall_placement_rate_pct   DECIMAL(5,2),
    eligible_placement_rate_pct  DECIMAL(5,2),
    avg_accepted_ctc_lpa         DECIMAL(6,2),
    median_accepted_ctc_lpa      DECIMAL(6,2),
    max_ctc_lpa                  DECIMAL(6,2),
    total_offers_made            BIGINT,
    mart_refreshed_ts            TIMESTAMP
)
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

INSERT OVERWRITE TABLE univ_mart.mart_dept_batch_kpis
SELECT
    department_code,
    department_name,
    school_name,
    batch_id,
    batch_year,
    program_code,
    graduation_year,
    COUNT(*) AS total_students,
    CAST(ROUND(AVG(CAST(current_cgpa AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_cgpa,
    CAST(ROUND(PERCENTILE_APPROX(CAST(current_cgpa AS DOUBLE), 0.5), 2) AS DECIMAL(4,2)) AS median_cgpa,
    CAST(ROUND(AVG(CAST(latest_sgpa AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_latest_sgpa,
    CAST(ROUND(AVG(CAST(avg_marks AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_marks,
    SUM(CASE WHEN active_backlogs > 0 THEN 1 ELSE 0 END) AS students_with_active_backlog,
    CAST(ROUND(AVG(CAST(overall_attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_attendance_pct,
    SUM(CASE WHEN overall_attendance_pct < 75.00 THEN 1 ELSE 0 END) AS students_below_75_att,
    SUM(CASE WHEN at_risk_flag = true THEN 1 ELSE 0 END) AS at_risk_students,
    SUM(CASE WHEN outlier_flag = true THEN 1 ELSE 0 END) AS outlier_students,
    SUM(CASE WHEN placement_status != 'NOT_IN_PLACEMENT_CYCLE' THEN 1 ELSE 0 END) AS placement_cycle_students,
    SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) AS placed_students,
    CAST(ROUND(
        100.0 * SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END)
        / NULLIF(SUM(CASE WHEN placement_status != 'NOT_IN_PLACEMENT_CYCLE' THEN 1 ELSE 0 END), 0),
        2
    ) AS DECIMAL(5,2)) AS overall_placement_rate_pct,
    CAST(ROUND(
        100.0 * SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END)
        / NULLIF(SUM(CASE WHEN placement_status IN ('PLACED', 'UNPLACED') THEN 1 ELSE 0 END), 0),
        2
    ) AS DECIMAL(5,2)) AS eligible_placement_rate_pct,
    CAST(ROUND(AVG(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END), 2) AS DECIMAL(6,2)) AS avg_accepted_ctc_lpa,
    CAST(ROUND(PERCENTILE_APPROX(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END, 0.5), 2) AS DECIMAL(6,2)) AS median_accepted_ctc_lpa,
    CAST(MAX(CASE WHEN placement_status = 'PLACED' THEN highest_ctc_lpa END) AS DECIMAL(6,2)) AS max_ctc_lpa,
    SUM(total_offers) AS total_offers_made,
    CURRENT_TIMESTAMP() AS mart_refreshed_ts
FROM univ_mart.mart_student_360
GROUP BY
    department_code, department_name, school_name,
    batch_id, batch_year, program_code, graduation_year;

-- =============================================================================
-- 2. SEMANTIC GOLD REPORTING VIEWS (univ_mart.vw_*)
-- =============================================================================

-- 2.1 Student Performance Summary by Department & Program
CREATE OR REPLACE VIEW univ_mart.vw_student_performance_summary AS
SELECT
    department_code,
    department_name,
    school_name,
    program_code,
    SUM(total_students) AS total_students,
    CAST(ROUND(SUM(CAST(avg_cgpa AS DOUBLE) * total_students) / NULLIF(SUM(total_students), 0), 2) AS DECIMAL(4,2)) AS weighted_avg_cgpa,
    CAST(ROUND(SUM(CAST(avg_latest_sgpa AS DOUBLE) * total_students) / NULLIF(SUM(total_students), 0), 2) AS DECIMAL(4,2)) AS weighted_avg_sgpa,
    CAST(ROUND(SUM(CAST(avg_marks AS DOUBLE) * total_students) / NULLIF(SUM(total_students), 0), 2) AS DECIMAL(5,2)) AS weighted_avg_marks,
    SUM(students_with_active_backlog) AS students_with_active_backlog,
    CAST(ROUND(100.0 * SUM(students_with_active_backlog) / NULLIF(SUM(total_students), 0), 2) AS DECIMAL(5,2)) AS active_backlog_student_pct
FROM univ_mart.mart_dept_batch_kpis
GROUP BY department_code, department_name, school_name, program_code;

-- 2.2 Course Backlog & Failure Hotspots
CREATE OR REPLACE VIEW univ_mart.vw_course_backlog_hotspots AS
SELECT
    course_id,
    course_code,
    course_name,
    department_code,
    course_type,
    semester_offered,
    credits,
    total_attempts,
    unique_students,
    avg_total_marks,
    pass_rate_pct,
    backlog_rate_pct,
    avg_course_attendance_pct,
    RANK() OVER (ORDER BY backlog_rate_pct DESC, avg_total_marks ASC) AS risk_rank
FROM univ_mart.mart_course_performance;

-- 2.3 Attendance Bracket Outcomes (<65%, 65-75%, 75-85%, >85%)
CREATE OR REPLACE VIEW univ_mart.vw_attendance_bracket_outcomes AS
SELECT
    attendance_bracket,
    COUNT(*) AS student_count,
    CAST(ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 2) AS DECIMAL(5,2)) AS student_share_pct,
    CAST(ROUND(AVG(CAST(current_cgpa AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_cgpa,
    CAST(ROUND(AVG(CAST(avg_marks AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_marks,
    CAST(ROUND(AVG(CAST(active_backlogs AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_active_backlogs,
    CAST(ROUND(100.0 * AVG(CASE WHEN active_backlogs > 0 THEN 1.0 ELSE 0.0 END), 2) AS DECIMAL(5,2)) AS pct_students_with_backlogs,
    SUM(CASE WHEN placement_status != 'NOT_IN_PLACEMENT_CYCLE' THEN 1 ELSE 0 END) AS placement_eligible_count,
    SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) AS placed_count,
    CAST(ROUND(
        100.0 * SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END)
        / NULLIF(SUM(CASE WHEN placement_status != 'NOT_IN_PLACEMENT_CYCLE' THEN 1 ELSE 0 END), 0),
        2
    ) AS DECIMAL(5,2)) AS placement_rate_pct,
    CAST(ROUND(AVG(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END), 2) AS DECIMAL(6,2)) AS avg_placed_ctc_lpa
FROM univ_mart.mart_student_360
WHERE attendance_bracket != 'UNKNOWN'
GROUP BY attendance_bracket;

-- 2.4 Placement Outcomes by Department, Status & CTC Package Tier
CREATE OR REPLACE VIEW univ_mart.vw_placement_outcomes_by_tier AS
SELECT
    department_code,
    program_code,
    placement_year,
    placement_status,
    package_tier,
    COUNT(*) AS student_count,
    CAST(ROUND(AVG(CAST(current_cgpa AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_cgpa,
    CAST(ROUND(AVG(CAST(overall_attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_attendance_pct,
    CAST(ROUND(AVG(CAST(active_backlogs AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_active_backlogs,
    CAST(ROUND(AVG(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END), 2) AS DECIMAL(6,2)) AS avg_ctc_lpa,
    CAST(MAX(CASE WHEN placement_status = 'PLACED' THEN highest_ctc_lpa END) AS DECIMAL(6,2)) AS max_ctc_lpa
FROM univ_mart.mart_student_360
WHERE placement_status != 'NOT_IN_PLACEMENT_CYCLE'
GROUP BY department_code, program_code, placement_year, placement_status, package_tier;

-- 2.5 Actionable At-Risk Student Cohort for Faculty & Placement Intervention
CREATE OR REPLACE VIEW univ_mart.vw_at_risk_students AS
SELECT
    student_id,
    roll_number,
    full_name,
    email,
    department_code,
    batch_id,
    program_code,
    graduation_year,
    semesters_completed,
    current_cgpa,
    avg_marks,
    active_backlogs,
    overall_attendance_pct,
    attendance_bracket,
    months_below_75_count,
    placement_status,
    risk_tier,
    risk_reasons
FROM univ_mart.mart_student_360
WHERE at_risk_flag = true;

-- 2.6 Valid Statistical Outlier Cohort (Kept in Curated/Mart & Flagged for Robust BI/ML)
CREATE OR REPLACE VIEW univ_mart.vw_outlier_students AS
SELECT
    student_id,
    roll_number,
    full_name,
    department_code,
    batch_id,
    program_code,
    current_cgpa,
    overall_attendance_pct,
    active_backlogs,
    placement_status,
    accepted_ctc_lpa,
    package_tier,
    outlier_tier,
    risk_tier
FROM univ_mart.mart_student_360
WHERE outlier_flag = true;
