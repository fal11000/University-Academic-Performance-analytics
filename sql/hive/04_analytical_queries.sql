-- =============================================================================
-- University-Wide Academic Performance Analytics with Hadoop ETL
-- Phase 3: Analytical HiveQL Reporting Queries (Verification & Insights Pack)
-- =============================================================================

SET hive.auto.convert.join=true;
SET tez.am.resource.memory.mb=320;
SET tez.am.launch.cmd-opts=-Xmx200m;
SET hive.tez.container.size=384;
SET hive.tez.java.opts=-Xmx256m;
SET tez.session.am.dag.submit.timeout.secs=15;

USE univ_mart;

-- Q1. Executive University Scorecard
SELECT
    COUNT(*) AS total_curated_students,
    CAST(ROUND(AVG(CAST(current_cgpa AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_university_cgpa,
    CAST(ROUND(AVG(CAST(overall_attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_university_attendance_pct,
    SUM(CASE WHEN overall_attendance_pct < 75.00 THEN 1 ELSE 0 END) AS students_below_75_attendance,
    SUM(CASE WHEN active_backlogs > 0 THEN 1 ELSE 0 END) AS students_with_active_backlogs,
    SUM(CASE WHEN at_risk_flag = true THEN 1 ELSE 0 END) AS at_risk_students,
    SUM(CASE WHEN placement_status != 'NOT_IN_PLACEMENT_CYCLE' THEN 1 ELSE 0 END) AS placement_cycle_students,
    SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) AS placed_students,
    CAST(ROUND(
        100.0 * SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END)
        / NULLIF(SUM(CASE WHEN placement_status != 'NOT_IN_PLACEMENT_CYCLE' THEN 1 ELSE 0 END), 0),
        2
    ) AS DECIMAL(5,2)) AS overall_placement_rate_pct,
    CAST(ROUND(AVG(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END), 2) AS DECIMAL(6,2)) AS avg_accepted_ctc_lpa,
    CAST(ROUND(PERCENTILE_APPROX(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END, 0.5), 2) AS DECIMAL(6,2)) AS median_accepted_ctc_lpa,
    CAST(MAX(CASE WHEN placement_status = 'PLACED' THEN highest_ctc_lpa END) AS DECIMAL(6,2)) AS max_ctc_lpa
FROM univ_mart.mart_student_360;

-- Q2. Department & Program Academic Performance Ranking
SELECT
    department_code,
    department_name,
    program_code,
    total_students,
    weighted_avg_cgpa,
    weighted_avg_sgpa,
    weighted_avg_marks,
    active_backlog_student_pct,
    RANK() OVER (ORDER BY weighted_avg_cgpa DESC) AS cgpa_rank
FROM univ_mart.vw_student_performance_summary
ORDER BY cgpa_rank, department_code;

-- Q3. Semester-over-Semester Academic & Attendance Trends (B.Tech Cohorts)
SELECT
    academic_year,
    semester_no,
    SUM(enrolled_students) AS enrolled_students,
    CAST(ROUND(AVG(CAST(avg_sgpa AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_sgpa,
    CAST(ROUND(AVG(CAST(avg_total_marks AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_marks,
    CAST(ROUND(AVG(CAST(pass_rate_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_pass_rate_pct,
    CAST(ROUND(AVG(CAST(avg_attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_attendance_pct,
    CAST(ROUND(AVG(CAST(below_75_att_share_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS below_75_att_share_pct
FROM univ_mart.mart_semester_trends
WHERE program_code = 'BTECH'
GROUP BY academic_year, semester_no
ORDER BY academic_year, semester_no;

-- Q4. Top 15 High-Backlog Courses (Academic Hotspot Detection)
SELECT
    risk_rank,
    course_id,
    course_code,
    course_name,
    department_code,
    course_type,
    semester_offered,
    total_attempts,
    avg_total_marks,
    pass_rate_pct,
    backlog_rate_pct,
    avg_course_attendance_pct
FROM univ_mart.vw_course_backlog_hotspots
ORDER BY risk_rank
LIMIT 15;

-- Q5. Attendance Bracket Outcomes + Statistical Correlation (Attendance vs CGPA & Marks)
SELECT * FROM univ_mart.vw_attendance_bracket_outcomes ORDER BY attendance_bracket;

WITH course_corr AS (
    SELECT CAST(ROUND(CORR(a.avg_crs_att, CAST(p.total_marks AS DOUBLE)), 4) AS DECIMAL(6,4)) AS corr_course_attendance_vs_marks
    FROM univ_curated.fact_academic_performance p
    INNER JOIN (
        SELECT
            student_key,
            course_key,
            academic_year,
            semester_no,
            AVG(CAST(attendance_pct AS DOUBLE)) AS avg_crs_att
        FROM univ_curated.fact_attendance
        GROUP BY student_key, course_key, academic_year, semester_no
    ) a
        ON p.student_key = a.student_key
       AND p.course_key = a.course_key
       AND p.academic_year = a.academic_year
       AND p.semester_no = a.semester_no
    WHERE p.attempt_no = 1
),
student_corr AS (
    SELECT CAST(ROUND(CORR(CAST(overall_attendance_pct AS DOUBLE), CAST(current_cgpa AS DOUBLE)), 4) AS DECIMAL(6,4)) AS corr_student_attendance_vs_cgpa
    FROM univ_mart.mart_student_360
)
SELECT
    c.corr_course_attendance_vs_marks,
    s.corr_student_attendance_vs_cgpa
FROM course_corr c
CROSS JOIN student_corr s;

-- Q6. Placement Outcomes by CGPA Band & Active Backlog Count
SELECT
    CASE
        WHEN current_cgpa < 6.00 THEN '1. <6.00'
        WHEN current_cgpa < 7.00 THEN '2. 6.00-6.99'
        WHEN current_cgpa < 8.00 THEN '3. 7.00-7.99'
        ELSE '4. >=8.00'
    END AS cgpa_band,
    CASE
        WHEN active_backlogs = 0 THEN '0 Backlogs'
        WHEN active_backlogs = 1 THEN '1 Backlog'
        ELSE '2+ Backlogs'
    END AS backlog_bucket,
    COUNT(*) AS total_students,
    SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) AS placed_students,
    CAST(ROUND(100.0 * SUM(CASE WHEN placement_status = 'PLACED' THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2)) AS placement_rate_pct,
    CAST(ROUND(AVG(CAST(overall_attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_attendance_pct,
    CAST(ROUND(AVG(CASE WHEN placement_status = 'PLACED' THEN CAST(accepted_ctc_lpa AS DOUBLE) END), 2) AS DECIMAL(6,2)) AS avg_ctc_lpa,
    CAST(MAX(CASE WHEN placement_status = 'PLACED' THEN highest_ctc_lpa END) AS DECIMAL(6,2)) AS max_ctc_lpa
FROM univ_mart.mart_student_360
WHERE placement_status != 'NOT_IN_PLACEMENT_CYCLE'
GROUP BY
    CASE
        WHEN current_cgpa < 6.00 THEN '1. <6.00'
        WHEN current_cgpa < 7.00 THEN '2. 6.00-6.99'
        WHEN current_cgpa < 8.00 THEN '3. 7.00-7.99'
        ELSE '4. >=8.00'
    END,
    CASE
        WHEN active_backlogs = 0 THEN '0 Backlogs'
        WHEN active_backlogs = 1 THEN '1 Backlog'
        ELSE '2+ Backlogs'
    END
ORDER BY cgpa_band, backlog_bucket;

-- Q7. Industry Sector & CTC Package Tier Distribution (Accepted Offers)
SELECT
    accepted_industry AS industry_sector,
    package_tier,
    COUNT(*) AS placed_students,
    CAST(ROUND(AVG(CAST(accepted_ctc_lpa AS DOUBLE)), 2) AS DECIMAL(6,2)) AS avg_ctc_lpa,
    CAST(ROUND(PERCENTILE_APPROX(CAST(accepted_ctc_lpa AS DOUBLE), 0.5), 2) AS DECIMAL(6,2)) AS median_ctc_lpa,
    CAST(MAX(accepted_ctc_lpa) AS DECIMAL(6,2)) AS max_ctc_lpa
FROM univ_mart.mart_student_360
WHERE placement_status = 'PLACED'
GROUP BY accepted_industry, package_tier
ORDER BY placed_students DESC, avg_ctc_lpa DESC;

-- Q8. At-Risk Student Summary by Department & Risk Tier
SELECT
    department_code,
    risk_tier,
    COUNT(*) AS student_count,
    CAST(ROUND(AVG(CAST(current_cgpa AS DOUBLE)), 2) AS DECIMAL(4,2)) AS avg_cgpa,
    CAST(ROUND(AVG(CAST(overall_attendance_pct AS DOUBLE)), 2) AS DECIMAL(5,2)) AS avg_attendance_pct,
    SUM(active_backlogs) AS total_active_backlogs
FROM univ_mart.vw_at_risk_students
GROUP BY department_code, risk_tier
ORDER BY department_code, risk_tier;
