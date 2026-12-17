-- =============================================================================
-- University-Wide Academic Performance Analytics with Hadoop ETL
-- Phase 1: HiveQL DDL - Raw Staging, Curated Warehouse & Quarantine Schemas
-- Compatible with Apache Hive 4.x (Tez + ORC)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. DATABASES (Medallion Lakehouse Layers)
-- -----------------------------------------------------------------------------
CREATE DATABASE IF NOT EXISTS univ_raw
    COMMENT 'Bronze Layer: External staging tables mapped to raw HDFS CSV landing zones'
    LOCATION '/data/university/raw';

CREATE DATABASE IF NOT EXISTS univ_curated
    COMMENT 'Silver Layer: Cleansed, conformed Star-Snowflake warehouse in ORC format'
    LOCATION '/data/university/curated';

CREATE DATABASE IF NOT EXISTS univ_quarantine
    COMMENT 'Audit Layer: Records rejected by Phase 2 ETL data quality & integrity rules'
    LOCATION '/data/university/quarantine';

CREATE DATABASE IF NOT EXISTS univ_mart
    COMMENT 'Gold Layer: Frontend-ready reporting views and KPI aggregations (populated in Phase 3)'
    LOCATION '/data/university/mart';

-- =============================================================================
-- 2. BRONZE LAYER: RAW EXTERNAL STAGING TABLES (univ_raw)
-- =============================================================================
USE univ_raw;

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.raw_departments (
    department_code       STRING,
    department_name       STRING,
    school_name           STRING,
    hod_name              STRING,
    established_year      STRING,
    accreditation_status  STRING
)
ROW FORMAT SERDE 'org.apache.hadoop.hive.serde2.OpenCSVSerde'
WITH SERDEPROPERTIES (
    'separatorChar' = ',',
    'quoteChar'     = '"',
    'escapeChar'    = '\\'
)
STORED AS TEXTFILE
LOCATION '/data/university/raw/departments'
TBLPROPERTIES ('skip.header.line.count' = '1');

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.raw_batches (
    batch_id              STRING,
    batch_year            STRING,
    program_code          STRING,
    program_name          STRING,
    duration_years        STRING,
    graduation_year       STRING,
    curriculum_version    STRING
)
ROW FORMAT SERDE 'org.apache.hadoop.hive.serde2.OpenCSVSerde'
WITH SERDEPROPERTIES (
    'separatorChar' = ',',
    'quoteChar'     = '"',
    'escapeChar'    = '\\'
)
STORED AS TEXTFILE
LOCATION '/data/university/raw/batches'
TBLPROPERTIES ('skip.header.line.count' = '1');

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.raw_courses (
    course_id             STRING,
    course_code           STRING,
    course_name           STRING,
    department_code       STRING,
    credits               STRING,
    semester_offered      STRING,
    course_type           STRING,
    max_internal_marks    STRING,
    max_external_marks    STRING,
    is_active             STRING
)
ROW FORMAT SERDE 'org.apache.hadoop.hive.serde2.OpenCSVSerde'
WITH SERDEPROPERTIES (
    'separatorChar' = ',',
    'quoteChar'     = '"',
    'escapeChar'    = '\\'
)
STORED AS TEXTFILE
LOCATION '/data/university/raw/courses'
TBLPROPERTIES ('skip.header.line.count' = '1');

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.raw_students (
    student_id            STRING,
    roll_number           STRING,
    full_name             STRING,
    gender                STRING,
    date_of_birth         STRING,
    email                 STRING,
    phone                 STRING,
    department_code       STRING,
    batch_id              STRING,
    admission_type        STRING,
    entry_exam_percentile STRING,
    scholarship_flag      STRING,
    academic_status       STRING,
    created_at            STRING
)
ROW FORMAT SERDE 'org.apache.hadoop.hive.serde2.OpenCSVSerde'
WITH SERDEPROPERTIES (
    'separatorChar' = ',',
    'quoteChar'     = '"',
    'escapeChar'    = '\\'
)
STORED AS TEXTFILE
LOCATION '/data/university/raw/students'
TBLPROPERTIES ('skip.header.line.count' = '1');

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.raw_academic_performance (
    record_id             STRING,
    student_id            STRING,
    course_id             STRING,
    department_code       STRING,
    batch_id              STRING,
    academic_year         STRING,
    semester_no           STRING,
    attempt_no            STRING,
    internal_marks        STRING,
    external_marks        STRING,
    total_marks           STRING,
    grade_letter          STRING,
    grade_points          STRING,
    credits_registered    STRING,
    credits_earned        STRING,
    is_backlog            STRING,
    exam_date             STRING,
    updated_at            STRING
)
ROW FORMAT SERDE 'org.apache.hadoop.hive.serde2.OpenCSVSerde'
WITH SERDEPROPERTIES (
    'separatorChar' = ',',
    'quoteChar'     = '"',
    'escapeChar'    = '\\'
)
STORED AS TEXTFILE
LOCATION '/data/university/raw/academic_performance'
TBLPROPERTIES ('skip.header.line.count' = '1');

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.raw_attendance (
    attendance_id           STRING,
    student_id              STRING,
    course_id               STRING,
    department_code         STRING,
    batch_id                STRING,
    academic_year           STRING,
    semester_no             STRING,
    attendance_month        STRING,
    classes_held            STRING,
    classes_attended        STRING,
    medical_excused_classes STRING,
    attendance_pct          STRING,
    recorded_at             STRING
)
ROW FORMAT SERDE 'org.apache.hadoop.hive.serde2.OpenCSVSerde'
WITH SERDEPROPERTIES (
    'separatorChar' = ',',
    'quoteChar'     = '"',
    'escapeChar'    = '\\'
)
STORED AS TEXTFILE
LOCATION '/data/university/raw/attendance'
TBLPROPERTIES ('skip.header.line.count' = '1');

CREATE EXTERNAL TABLE IF NOT EXISTS univ_raw.raw_placements (
    placement_id                 STRING,
    student_id                   STRING,
    department_code              STRING,
    batch_id                     STRING,
    placement_year               STRING,
    drive_id                     STRING,
    offer_rank                   STRING,
    placement_status             STRING,
    company_name                 STRING,
    industry_sector              STRING,
    job_role                     STRING,
    offer_type                   STRING,
    ctc_lpa                      STRING,
    base_salary_lpa              STRING,
    joining_location             STRING,
    offer_date                   STRING,
    is_accepted_offer            STRING,
    cgpa_at_placement            STRING,
    active_backlogs_at_placement STRING,
    avg_attendance_pct_snapshot  STRING
)
ROW FORMAT SERDE 'org.apache.hadoop.hive.serde2.OpenCSVSerde'
WITH SERDEPROPERTIES (
    'separatorChar' = ',',
    'quoteChar'     = '"',
    'escapeChar'    = '\\'
)
STORED AS TEXTFILE
LOCATION '/data/university/raw/placements'
TBLPROPERTIES ('skip.header.line.count' = '1');

-- =============================================================================
-- 3. SILVER LAYER: CURATED STAR-SNOWFLAKE WAREHOUSE (univ_curated)
-- =============================================================================
USE univ_curated;

-- 3.1 Dimensions
CREATE TABLE IF NOT EXISTS univ_curated.dim_department (
    department_key        INT,
    department_code       STRING,
    department_name       STRING,
    school_name           STRING,
    hod_name              STRING,
    established_year      SMALLINT,
    accreditation_status  STRING,
    etl_loaded_ts         TIMESTAMP,
    CONSTRAINT pk_dim_department PRIMARY KEY (department_key) DISABLE NOVALIDATE RELY
)
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

CREATE TABLE IF NOT EXISTS univ_curated.dim_batch (
    batch_key             INT,
    batch_id              STRING,
    batch_year            INT,
    program_code          STRING,
    program_name          STRING,
    duration_years        TINYINT,
    graduation_year       INT,
    curriculum_version    STRING,
    etl_loaded_ts         TIMESTAMP,
    CONSTRAINT pk_dim_batch PRIMARY KEY (batch_key) DISABLE NOVALIDATE RELY
)
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

CREATE TABLE IF NOT EXISTS univ_curated.dim_course (
    course_key            BIGINT,
    course_id             STRING,
    course_code           STRING,
    course_name           STRING,
    department_key        INT,
    credits               TINYINT,
    semester_offered      TINYINT,
    course_type           STRING,
    max_internal_marks    SMALLINT,
    max_external_marks    SMALLINT,
    is_active             BOOLEAN,
    etl_loaded_ts         TIMESTAMP,
    CONSTRAINT pk_dim_course PRIMARY KEY (course_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_course_dept FOREIGN KEY (department_key)
        REFERENCES univ_curated.dim_department(department_key) DISABLE NOVALIDATE RELY
)
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

CREATE TABLE IF NOT EXISTS univ_curated.dim_student (
    student_key           BIGINT,
    student_id            STRING,
    roll_number           STRING,
    full_name             STRING,
    gender                STRING,
    date_of_birth         DATE,
    email                 STRING,
    phone                 STRING,
    department_key        INT,
    batch_key             INT,
    admission_type        STRING,
    entry_exam_percentile DECIMAL(5,2),
    scholarship_flag      BOOLEAN,
    academic_status       STRING,
    record_updated_ts     TIMESTAMP,
    etl_loaded_ts         TIMESTAMP,
    CONSTRAINT pk_dim_student PRIMARY KEY (student_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_student_dept FOREIGN KEY (department_key)
        REFERENCES univ_curated.dim_department(department_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_student_batch FOREIGN KEY (batch_key)
        REFERENCES univ_curated.dim_batch(batch_key) DISABLE NOVALIDATE RELY
)
CLUSTERED BY (student_key) INTO 16 BUCKETS
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

-- 3.2 Facts (Partitioned & Bucketed ORC)
CREATE TABLE IF NOT EXISTS univ_curated.fact_academic_performance (
    perf_id               STRING,
    student_key           BIGINT,
    course_key            BIGINT,
    department_key        INT,
    batch_key             INT,
    semester_no           TINYINT,
    attempt_no            TINYINT,
    internal_marks        DECIMAL(5,2),
    external_marks        DECIMAL(5,2),
    total_marks           DECIMAL(5,2),
    grade_letter          STRING,
    grade_points          DECIMAL(4,2),
    credits_registered    TINYINT,
    credits_earned        TINYINT,
    is_backlog            BOOLEAN,
    is_backlog_cleared    BOOLEAN,
    sgpa_snapshot         DECIMAL(4,2),
    cgpa_snapshot         DECIMAL(4,2),
    exam_date             DATE,
    etl_loaded_ts         TIMESTAMP,
    CONSTRAINT pk_fact_acad_perf PRIMARY KEY (perf_id) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_acad_student FOREIGN KEY (student_key)
        REFERENCES univ_curated.dim_student(student_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_acad_course FOREIGN KEY (course_key)
        REFERENCES univ_curated.dim_course(course_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_acad_dept FOREIGN KEY (department_key)
        REFERENCES univ_curated.dim_department(department_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_acad_batch FOREIGN KEY (batch_key)
        REFERENCES univ_curated.dim_batch(batch_key) DISABLE NOVALIDATE RELY
)
PARTITIONED BY (academic_year STRING)
CLUSTERED BY (student_key) INTO 16 BUCKETS
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

CREATE TABLE IF NOT EXISTS univ_curated.fact_attendance (
    attendance_id           STRING,
    student_key             BIGINT,
    course_key              BIGINT,
    department_key          INT,
    batch_key               INT,
    semester_no             TINYINT,
    attendance_month        STRING,
    classes_held            SMALLINT,
    classes_attended        SMALLINT,
    medical_excused_classes SMALLINT,
    attendance_pct          DECIMAL(5,2),
    below_threshold_flag    BOOLEAN,
    threshold_band          STRING,
    etl_loaded_ts           TIMESTAMP,
    CONSTRAINT pk_fact_attendance PRIMARY KEY (attendance_id) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_att_student FOREIGN KEY (student_key)
        REFERENCES univ_curated.dim_student(student_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_att_course FOREIGN KEY (course_key)
        REFERENCES univ_curated.dim_course(course_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_att_dept FOREIGN KEY (department_key)
        REFERENCES univ_curated.dim_department(department_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_att_batch FOREIGN KEY (batch_key)
        REFERENCES univ_curated.dim_batch(batch_key) DISABLE NOVALIDATE RELY
)
PARTITIONED BY (academic_year STRING)
CLUSTERED BY (student_key) INTO 16 BUCKETS
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

CREATE TABLE IF NOT EXISTS univ_curated.fact_placements (
    placement_key                STRING,
    student_key                  BIGINT,
    department_key               INT,
    batch_key                    INT,
    drive_id                     STRING,
    offer_rank                   TINYINT,
    placement_status             STRING,
    company_name                 STRING,
    industry_sector              STRING,
    job_role                     STRING,
    offer_type                   STRING,
    ctc_lpa                      DECIMAL(6,2),
    base_salary_lpa              DECIMAL(6,2),
    joining_location             STRING,
    offer_date                   DATE,
    is_accepted_offer            BOOLEAN,
    cgpa_at_placement            DECIMAL(4,2),
    active_backlogs_at_placement TINYINT,
    avg_attendance_pct_snapshot  DECIMAL(5,2),
    etl_loaded_ts                TIMESTAMP,
    CONSTRAINT pk_fact_placements PRIMARY KEY (placement_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_place_student FOREIGN KEY (student_key)
        REFERENCES univ_curated.dim_student(student_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_place_dept FOREIGN KEY (department_key)
        REFERENCES univ_curated.dim_department(department_key) DISABLE NOVALIDATE RELY,
    CONSTRAINT fk_place_batch FOREIGN KEY (batch_key)
        REFERENCES univ_curated.dim_batch(batch_key) DISABLE NOVALIDATE RELY
)
PARTITIONED BY (placement_year INT)
CLUSTERED BY (student_key) INTO 8 BUCKETS
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');

-- =============================================================================
-- 4. QUARANTINE LAYER: DATA QUALITY AUDIT TABLES (univ_quarantine)
-- =============================================================================
USE univ_quarantine;

CREATE TABLE IF NOT EXISTS univ_quarantine.dq_rejected_records (
    source_table      STRING,
    business_key      STRING,
    dq_rule_code      STRING,
    dq_failure_reason STRING,
    raw_record_json   STRING,
    quarantined_ts    TIMESTAMP
)
PARTITIONED BY (ingestion_date STRING)
STORED AS ORC
TBLPROPERTIES ('orc.compress' = 'SNAPPY');
