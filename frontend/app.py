"""
University-Wide Academic Performance Analytics with Hadoop ETL
Phase 4/5: Upgraded Multi-Theme Analytics & ML Simulation Dashboard (Streamlit + Plotly)
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parent))

from data_loader import (
    load_executive_and_audit_logs,
    load_mart_datasets,
    load_ml_bundle,
    run_live_hive_query,
)
from themes import (
    THEMES,
    DashboardTheme,
    hex_to_rgba,
    inject_theme_css,
    render_callout_cards,
    render_hero_banner,
    render_kpi_grid,
    risk_color_map,
    style_plotly_fig,
)

st.set_page_config(
    page_title="University Academic & Placement Analytics",
    page_icon="🎓",
    layout="wide",
    initial_sidebar_state="expanded",
)

FEATURE_LABELS = {
    "current_cgpa": "Current CGPA",
    "overall_attendance_pct": "Overall Attendance %",
    "active_backlogs": "Active Backlogs",
    "cleared_backlogs": "Cleared Backlogs",
    "entry_exam_percentile": "Entry Exam Percentile",
    "scholarship_flag_num": "Merit Scholarship",
    "department_code": "Department",
    "program_code": "Program",
    "admission_type": "Admission Type",
}


def compute_rule_risk(cgpa: float, attendance_pct: float, active_backlogs: int) -> tuple[str, list[str]]:
    """Mirror Phase 3 university policy thresholds for real-time What-If feedback."""
    reasons: list[str] = []
    if attendance_pct < 65.0:
        reasons.append("ATTENDANCE < 65%")
    elif attendance_pct < 75.0:
        reasons.append("ATTENDANCE 65–75%")
    if cgpa < 5.5:
        reasons.append("CGPA < 5.5")
    elif cgpa < 6.5:
        reasons.append("CGPA 5.5–6.5")
    if active_backlogs > 0:
        reasons.append(f"ACTIVE_BACKLOGS = {active_backlogs}")

    if attendance_pct < 65.0 or cgpa < 5.5 or active_backlogs >= 2:
        tier = "HIGH_RISK"
    elif attendance_pct < 75.0 or cgpa < 6.5 or active_backlogs == 1:
        tier = "MEDIUM_RISK"
    elif attendance_pct < 80.0 or cgpa < 7.0:
        tier = "LOW_RISK"
    else:
        tier = "ON_TRACK"
    return tier, reasons or ["NONE"]


def build_student_feature_df(
    department_code: str,
    program_code: str,
    admission_type: str,
    cgpa: float,
    attendance_pct: float,
    active_backlogs: int,
    cleared_backlogs: int,
    entry_pct: float,
    scholarship: bool,
) -> pd.DataFrame:
    """Create a 1-row feature dataframe matching training pipeline columns."""
    return pd.DataFrame([{
        "current_cgpa": cgpa,
        "overall_attendance_pct": attendance_pct,
        "active_backlogs": active_backlogs,
        "cleared_backlogs": cleared_backlogs,
        "entry_exam_percentile": entry_pct,
        "scholarship_flag_num": int(scholarship),
        "department_code": department_code,
        "program_code": program_code,
        "admission_type": admission_type,
    }])


def predict_student_outcome(bundle: dict[str, Any], row_df: pd.DataFrame) -> tuple[float, float]:
    """Return (placement_probability_pct, expected_ctc_lpa)."""
    prob = float(bundle["placement_classifier"].predict_proba(row_df)[0, 1]) * 100.0
    ctc = float(max(3.2, bundle["ctc_regressor"].predict(row_df)[0]))
    return round(prob, 1), round(ctc, 2)


def compute_log_odds_contributions(bundle: dict[str, Any], row_df: pd.DataFrame) -> pd.DataFrame:
    """Compute exact per-feature log-odds contributions from the fitted LogisticRegression."""
    pipeline = bundle["placement_classifier"]
    preprocessor = pipeline.named_steps["preprocessor"]
    model = pipeline.named_steps["model"]

    transformed = preprocessor.transform(row_df)
    vec = transformed.toarray()[0] if hasattr(transformed, "toarray") else np.asarray(transformed)[0]
    names = list(preprocessor.get_feature_names_out())
    coefs = np.ravel(model.coef_)

    grouped: dict[str, float] = {}
    for raw_name, val, coef in zip(names, vec, coefs):
        impact = float(val * coef)
        if abs(impact) < 1e-6:
            continue
        clean = raw_name.replace("num__", "").replace("cat__", "")
        base_key = next((k for k in FEATURE_LABELS if clean == k or clean.startswith(f"{k}_")), clean)
        label = FEATURE_LABELS.get(base_key, clean)
        if base_key in ("department_code", "program_code", "admission_type"):
            suffix = clean.replace(f"{base_key}_", "")
            label = f"{label}: {suffix}"
        grouped[label] = grouped.get(label, 0.0) + impact

    rows = [
        {"feature": feat, "log_odds_impact": round(val, 4), "direction": "Positive Boost" if val >= 0 else "Negative Drag"}
        for feat, val in grouped.items()
    ]
    return pd.DataFrame(rows).sort_values("log_odds_impact", ascending=True) if rows else pd.DataFrame(
        columns=["feature", "log_odds_impact", "direction"]
    )


def _render_sidebar(
    students_all: pd.DataFrame,
    trends_all: pd.DataFrame,
    courses_all: pd.DataFrame,
) -> tuple[DashboardTheme, pd.DataFrame, pd.DataFrame, pd.DataFrame, list[str], list[int]]:
    """Render sidebar theme switcher, cohort filters, live Hive query expander, and return filtered views."""
    st.sidebar.markdown("## 🎨 Visual Studio")
    theme_name = st.sidebar.selectbox(
        "Dashboard Template / Theme",
        list(THEMES.keys()),
        index=0,
        help="Instantly switch UI palette, glassmorphic cards, and Plotly themes.",
    )
    theme = THEMES[theme_name]
    inject_theme_css(theme)

    st.sidebar.divider()
    st.sidebar.markdown("### 🔎 Cohort Filters")

    all_depts = sorted(students_all["department_code"].dropna().unique().tolist())
    all_progs = sorted(students_all["program_code"].dropna().unique().tolist())
    all_batches = sorted(students_all["batch_year"].dropna().astype(int).unique().tolist())
    all_risks = ["HIGH_RISK", "MEDIUM_RISK", "LOW_RISK", "ON_TRACK"]

    sel_depts = st.sidebar.multiselect("Department", all_depts, default=all_depts)
    sel_progs = st.sidebar.multiselect("Program", all_progs, default=all_progs)
    sel_batches = st.sidebar.multiselect("Batch Year", all_batches, default=all_batches)
    sel_risks = st.sidebar.multiselect("Risk Tier", all_risks, default=all_risks)
    exclude_outliers = False
    if "outlier_flag" in students_all.columns:
        exclude_outliers = st.sidebar.checkbox(
            "Exclude Valid Statistical Outliers",
            value=False,
            help="Toggle outlier sensitivity: keeps all 9,911 records by default, or trims valid extreme outliers flagged in mart_student_360.",
        )

    if not (sel_depts and sel_progs and sel_batches and sel_risks):
        st.warning("Select at least one option in each sidebar filter to view analytics.")
        st.stop()

    f_students = students_all[
        students_all["department_code"].isin(sel_depts)
        & students_all["program_code"].isin(sel_progs)
        & students_all["batch_year"].isin(sel_batches)
        & students_all["risk_tier"].isin(sel_risks)
    ].copy()
    if exclude_outliers and "outlier_flag" in f_students.columns:
        f_students = f_students[~f_students["outlier_flag"]].copy()

    f_trends = trends_all[
        trends_all["department_code"].isin(sel_depts)
        & trends_all["program_code"].isin(sel_progs)
        & trends_all["batch_year"].isin(sel_batches)
    ].copy()

    f_courses = courses_all[courses_all["department_code"].isin(sel_depts)].copy()

    st.sidebar.divider()
    st.sidebar.metric("Filtered Students", f"{len(f_students):,}", f"of {len(students_all):,} total")

    with st.sidebar.expander("🔌 Optional Live HiveServer2 Query"):
        st.caption("Queries `univ_mart` directly via `univ-hiveserver2` when Docker is running.")
        live_sql = st.text_area(
            "Read-only HiveQL",
            value=(
                "SELECT department_code, COUNT(*) AS cnt, ROUND(AVG(current_cgpa), 2) AS avg_cgpa "
                "FROM univ_mart.mart_student_360 GROUP BY department_code ORDER BY avg_cgpa DESC"
            ),
            height=90,
        )
        if st.button("Run Live Hive Query"):
            try:
                live_df = run_live_hive_query(live_sql)
                st.dataframe(live_df, width="stretch", hide_index=True)
            except Exception as exc:
                st.error(f"HiveServer2 query failed: {exc}")

    return theme, f_students, f_trends, f_courses, sel_depts, sel_batches


def _render_tab_executive(f_students: pd.DataFrame, students_all: pd.DataFrame, theme: DashboardTheme) -> None:
    """Tab 1: Executive Overview with custom KPI cards, hierarchy sunburst, combo chart, CTC violin, and risk mix."""
    if f_students.empty:
        st.info("No students match the selected filters.")
        return

    place_cycle = f_students[f_students["placement_status"] != "NOT_IN_PLACEMENT_CYCLE"]
    placed = f_students[f_students["placement_status"] == "PLACED"]
    below_75_cnt = int((f_students["overall_attendance_pct"] < 75.0).sum())
    active_bl_cnt = int((f_students["active_backlogs"] > 0).sum())
    place_rate = (100.0 * len(placed) / len(place_cycle)) if len(place_cycle) > 0 else 0.0
    avg_ctc = float(placed["accepted_ctc_lpa"].mean()) if len(placed) > 0 else 0.0
    med_ctc = float(placed["accepted_ctc_lpa"].median()) if len(placed) > 0 else 0.0
    max_ctc = float(placed["highest_ctc_lpa"].max()) if len(placed) > 0 else 0.0

    kpi_cards = [
        {
            "label": "Total Students",
            "value": f"{len(f_students):,}",
            "delta": f"{100.0 * len(f_students) / len(students_all):.1f}% of campus cohort",
            "icon": "👥",
            "tone": "accent",
        },
        {
            "label": "Average CGPA",
            "value": f"{f_students['current_cgpa'].mean():.2f} / 10",
            "delta": f"{active_bl_cnt:,} with active backlogs",
            "icon": "🎓",
            "tone": "secondary",
        },
        {
            "label": "Average Attendance",
            "value": f"{f_students['overall_attendance_pct'].mean():.2f}%",
            "delta": "Policy threshold >= 75.0%",
            "icon": "🕒",
            "tone": "info",
        },
        {
            "label": "Below 75% Attendance",
            "value": f"{below_75_cnt:,}",
            "delta": f"{100.0 * below_75_cnt / len(f_students):.1f}% require monitoring",
            "icon": "⚠️",
            "tone": "warning",
            "delta_tone": "danger",
        },
        {
            "label": "Placement Rate",
            "value": f"{place_rate:.2f}%",
            "delta": f"{len(placed):,} / {len(place_cycle):,} eligible placed",
            "icon": "💼",
            "tone": "positive",
        },
        {
            "label": "Avg Accepted CTC",
            "value": f"{avg_ctc:.2f} LPA",
            "delta": f"Med {med_ctc:.2f} · Max {max_ctc:.2f} LPA",
            "icon": "💰",
            "tone": "accent",
        },
    ]
    render_kpi_grid(kpi_cards, theme)

    col_left, col_right = st.columns(2)
    with col_left:
        hier_mode = st.radio(
            "Campus Hierarchy View",
            ["Sunburst", "Treemap"],
            horizontal=True,
            key="exec_hier_mode",
        )
        hier_df = (
            f_students.groupby(["school_name", "department_code", "program_code"], as_index=False)
            .agg(
                students=("student_key", "count"),
                avg_cgpa=("current_cgpa", "mean"),
                avg_att=("overall_attendance_pct", "mean"),
            )
        )
        hier_df["avg_cgpa"] = hier_df["avg_cgpa"].round(2)
        if hier_mode == "Sunburst":
            fig_hier = px.sunburst(
                hier_df,
                path=["school_name", "department_code", "program_code"],
                values="students",
                color="avg_cgpa",
                color_continuous_scale=theme.heatmap_scale,
                hover_data={"avg_att": ":.1f"},
            )
        else:
            fig_hier = px.treemap(
                hier_df,
                path=["school_name", "department_code", "program_code"],
                values="students",
                color="avg_cgpa",
                color_continuous_scale=theme.heatmap_scale,
                hover_data={"avg_att": ":.1f"},
            )
        fig_hier.update_traces(
            hovertemplate="<b>%{label}</b><br>Students: %{value:,}<br>Avg CGPA: %{color:.2f}<extra></extra>"
        )
        style_plotly_fig(
            fig_hier,
            theme,
            title="University Structure: School → Department → Program (Colored by CGPA)",
            height=410,
            show_legend=False,
        )
        st.plotly_chart(fig_hier, width="stretch")

    with col_right:
        dept_summary = (
            f_students.groupby("department_code", as_index=False)
            .agg(students=("student_key", "count"), avg_cgpa=("current_cgpa", "mean"))
            .sort_values("avg_cgpa", ascending=False)
        )
        dept_place = (
            place_cycle.assign(is_placed=(place_cycle["placement_status"] == "PLACED").astype(int))
            .groupby("department_code", as_index=False)["is_placed"]
            .mean()
            .rename(columns={"is_placed": "placement_rate"})
        )
        dept_place["placement_rate"] = dept_place["placement_rate"] * 100.0
        dept_merged = dept_summary.merge(dept_place, on="department_code", how="left")

        fig_dept = go.Figure()
        fig_dept.add_trace(
            go.Bar(
                x=dept_merged["department_code"],
                y=dept_merged["avg_cgpa"].round(2),
                name="Avg CGPA (0–10)",
                marker_color=theme.accent,
                hovertemplate="<b>%{x}</b><br>Avg CGPA: %{y:.2f}<extra></extra>",
                yaxis="y",
            )
        )
        fig_dept.add_trace(
            go.Scatter(
                x=dept_merged["department_code"],
                y=dept_merged["placement_rate"].round(2),
                name="Placement Rate (%)",
                mode="lines+markers",
                marker=dict(size=10, color=theme.positive, line=dict(width=1.5, color="#ffffff")),
                line=dict(width=3, color=theme.positive),
                hovertemplate="<b>%{x}</b><br>Placement Rate: %{y:.1f}%<extra></extra>",
                yaxis="y2",
            )
        )
        style_plotly_fig(fig_dept, theme, title="Department Comparison: Avg CGPA vs. Placement Rate", height=445)
        fig_dept.update_layout(
            yaxis=dict(title="Avg CGPA", range=[0, 10]),
            yaxis2=dict(title="Placement Rate (%)", overlaying="y", side="right", range=[0, 105], showgrid=False),
            legend=dict(orientation="h", y=1.10, x=0.0),
        )
        st.plotly_chart(fig_dept, width="stretch")

    row2_left, row2_right = st.columns(2)
    with row2_left:
        if placed.empty:
            st.info("No placed students in the current filter selection for CTC distribution.")
        else:
            dist_kind = st.radio(
                "CTC Distribution Plot",
                ["Violin + Box", "Box Plot"],
                horizontal=True,
                key="exec_ctc_dist_kind",
            )
            if dist_kind == "Violin + Box":
                fig_ctc = px.violin(
                    placed,
                    x="department_code",
                    y="accepted_ctc_lpa",
                    color="program_code",
                    box=True,
                    points=False,
                    color_discrete_sequence=list(theme.palette),
                    labels={"accepted_ctc_lpa": "Accepted CTC (LPA)", "department_code": "Department", "program_code": "Program"},
                )
            else:
                fig_ctc = px.box(
                    placed,
                    x="department_code",
                    y="accepted_ctc_lpa",
                    color="program_code",
                    color_discrete_sequence=list(theme.palette),
                    labels={"accepted_ctc_lpa": "Accepted CTC (LPA)", "department_code": "Department", "program_code": "Program"},
                )
            style_plotly_fig(fig_ctc, theme, title="Accepted CTC Distribution (LPA) by Department & Program", height=370)
            fig_ctc.update_layout(legend=dict(orientation="h", y=1.12, x=0.0))
            st.plotly_chart(fig_ctc, width="stretch")

    with row2_right:
        risk_counts = (
            f_students.groupby(["department_code", "risk_tier"], as_index=False)
            .size()
            .rename(columns={"size": "students"})
        )
        fig_risk = px.bar(
            risk_counts,
            x="department_code",
            y="students",
            color="risk_tier",
            color_discrete_map=risk_color_map(theme),
            category_orders={"risk_tier": ["HIGH_RISK", "MEDIUM_RISK", "LOW_RISK", "ON_TRACK"]},
            barmode="stack",
            labels={"department_code": "Department", "students": "Students", "risk_tier": "Risk Tier"},
        )
        fig_risk.update_traces(
            hovertemplate="<b>%{x}</b><br>%{fullData.name}: %{y:,} students<extra></extra>"
        )
        style_plotly_fig(fig_risk, theme, title="Student Risk Tier Composition by Department", height=405)
        fig_risk.update_layout(legend=dict(orientation="h", y=1.10, x=0.0))
        st.plotly_chart(fig_risk, width="stretch")


def _render_tab_academics(
    f_students: pd.DataFrame,
    f_trends: pd.DataFrame,
    f_courses: pd.DataFrame,
    theme: DashboardTheme,
) -> None:
    """Tab 2: Academic progression trajectories, multi-metric department radar/heatmap, and course quadrant."""
    st.subheader("Semester-Over-Semester Academic & Attendance Trends")
    if f_trends.empty:
        st.info("No semester trend rows match current filters.")
    else:
        sem_agg = (
            f_trends.groupby(["academic_year", "semester_no"], as_index=False)
            .agg(
                avg_sgpa=("avg_sgpa", "mean"),
                avg_cgpa=("avg_cgpa", "mean"),
                avg_total_marks=("avg_total_marks", "mean"),
                pass_rate_pct=("pass_rate_pct", "mean"),
                avg_attendance_pct=("avg_attendance_pct", "mean"),
            )
            .sort_values(["academic_year", "semester_no"])
        )
        sem_agg["term"] = sem_agg["academic_year"] + " (S" + sem_agg["semester_no"].astype(str) + ")"

        c_t1, c_t2 = st.columns(2)
        with c_t1:
            fig_gpa = go.Figure()
            fig_gpa.add_trace(
                go.Scatter(
                    x=sem_agg["term"],
                    y=sem_agg["avg_cgpa"].round(2),
                    name="Cumulative CGPA",
                    mode="lines+markers",
                    fill="tozeroy",
                    line=dict(width=3, color=theme.accent),
                    fillcolor=hex_to_rgba(theme.accent, 0.16),
                )
            )
            fig_gpa.add_trace(
                go.Scatter(
                    x=sem_agg["term"],
                    y=sem_agg["avg_sgpa"].round(2),
                    name="Term SGPA",
                    mode="lines+markers",
                    line=dict(width=2.5, dash="dot", color=theme.secondary),
                )
            )
            style_plotly_fig(fig_gpa, theme, title="SGPA & CGPA Progression Across Terms", height=370)
            fig_gpa.update_xaxes(tickangle=35)
            fig_gpa.update_yaxes(title="GPA (0–10)", range=[4.5, 9.6])
            fig_gpa.update_layout(legend=dict(orientation="h", y=1.10, x=0.0))
            st.plotly_chart(fig_gpa, width="stretch")

        with c_t2:
            fig_pass = go.Figure()
            for col_name, label, color in [
                ("pass_rate_pct", "Pass Rate (%)", theme.positive),
                ("avg_attendance_pct", "Avg Attendance (%)", theme.info),
                ("avg_total_marks", "Avg Marks (/100)", theme.warning),
            ]:
                fig_pass.add_trace(
                    go.Scatter(
                        x=sem_agg["term"],
                        y=sem_agg[col_name].round(2),
                        name=label,
                        mode="lines+markers",
                        line=dict(width=2.6, color=color),
                    )
                )
            style_plotly_fig(fig_pass, theme, title="Pass Rate %, Attendance %, & Marks Trajectory", height=370)
            fig_pass.update_xaxes(tickangle=35)
            fig_pass.update_yaxes(title="Score / Percentage")
            fig_pass.update_layout(legend=dict(orientation="h", y=1.10, x=0.0))
            st.plotly_chart(fig_pass, width="stretch")

    st.divider()
    st.subheader("Department Multi-Metric Performance Profile")
    if not f_students.empty:
        dept_perf = (
            f_students.groupby("department_code", as_index=False)
            .agg(
                avg_cgpa=("current_cgpa", "mean"),
                avg_att=("overall_attendance_pct", "mean"),
                pass_proxy=("active_backlogs", lambda s: 100.0 * (s == 0).mean()),
                elig_rate=("placement_status", lambda s: 100.0 * (s == "PLACED").sum() / max((s != "NOT_IN_PLACEMENT_CYCLE").sum(), 1)),
                avg_ctc=("accepted_ctc_lpa", "mean"),
            )
            .fillna(0.0)
        )
        metric_cols = ["avg_cgpa", "avg_att", "pass_proxy", "elig_rate", "avg_ctc"]
        metric_labels = ["Avg CGPA", "Avg Attendance %", "Zero-Backlog %", "Placement Rate %", "Avg CTC (LPA)"]
        norm_df = dept_perf[metric_cols].copy()
        for col in metric_cols:
            c_min, c_max = norm_df[col].min(), norm_df[col].max()
            norm_df[col] = 100.0 if c_max - c_min < 1e-9 else 25.0 + 75.0 * (norm_df[col] - c_min) / (c_max - c_min)

        r_left, r_right = st.columns(2)
        with r_left:
            fig_radar = go.Figure()
            for idx, row in dept_perf.head(6).iterrows():
                vals = norm_df.loc[idx, metric_cols].tolist()
                fig_radar.add_trace(
                    go.Scatterpolar(
                        r=vals + [vals[0]],
                        theta=metric_labels + [metric_labels[0]],
                        fill="toself",
                        opacity=0.65,
                        name=str(row["department_code"]),
                        line=dict(color=theme.palette[idx % len(theme.palette)]),
                    )
                )
            style_plotly_fig(fig_radar, theme, title="Normalized Department Capability Radar (Top 6 Filtered)", height=390)
            fig_radar.update_layout(
                polar=dict(
                    bgcolor="rgba(0,0,0,0)",
                    radialaxis=dict(visible=True, range=[0, 105], gridcolor=theme.grid_color),
                    angularaxis=dict(gridcolor=theme.grid_color),
                ),
                legend=dict(orientation="h", y=-0.12, x=0.0),
            )
            st.plotly_chart(fig_radar, width="stretch")

        with r_right:
            z_vals = norm_df[metric_cols].to_numpy()
            text_vals = [
                [
                    f"{row['avg_cgpa']:.2f}",
                    f"{row['avg_att']:.1f}%",
                    f"{row['pass_proxy']:.1f}%",
                    f"{row['elig_rate']:.1f}%",
                    f"{row['avg_ctc']:.2f}L",
                ]
                for _, row in dept_perf.iterrows()
            ]
            fig_hm = go.Figure(
                go.Heatmap(
                    z=z_vals,
                    x=metric_labels,
                    y=dept_perf["department_code"],
                    text=text_vals,
                    texttemplate="%{text}",
                    colorscale=theme.heatmap_scale,
                    showscale=False,
                    hovertemplate="<b>%{y}</b> · %{x}: %{text}<extra></extra>",
                )
            )
            style_plotly_fig(fig_hm, theme, title="Department Benchmark Heatmap (Actual Values)", height=390, show_legend=False)
            st.plotly_chart(fig_hm, width="stretch")

    st.divider()
    st.subheader("Course Backlog Quadrant & Failure Hotspots")
    col_top_n, col_crs_search = st.columns([1, 2])
    top_n = col_top_n.slider("Top N Highest-Backlog Courses", min_value=5, max_value=30, value=15)
    crs_search = col_crs_search.text_input("Search Course Code / Name", "")

    courses_view = f_courses.copy()
    if crs_search.strip():
        mask = (
            courses_view["course_code"].str.contains(crs_search, case=False, na=False)
            | courses_view["course_name"].str.contains(crs_search, case=False, na=False)
        )
        courses_view = courses_view[mask]

    if not courses_view.empty:
        q_left, q_right = st.columns(2)
        with q_left:
            mean_att = float(courses_view["avg_course_attendance_pct"].mean())
            mean_bl = float(courses_view["backlog_rate_pct"].mean())
            fig_quad = px.scatter(
                courses_view,
                x="avg_course_attendance_pct",
                y="backlog_rate_pct",
                size="total_attempts",
                color="department_code",
                color_discrete_sequence=list(theme.palette),
                hover_name="course_code",
                hover_data=["course_name", "avg_total_marks", "pass_rate_pct"],
                labels={
                    "avg_course_attendance_pct": "Avg Course Attendance (%)",
                    "backlog_rate_pct": "Backlog Rate (%)",
                    "department_code": "Dept",
                },
            )
            fig_quad.add_vline(x=mean_att, line_dash="dash", line_color=theme.warning)
            fig_quad.add_hline(y=mean_bl, line_dash="dash", line_color=theme.danger)
            fig_quad.add_annotation(
                x=courses_view["avg_course_attendance_pct"].min() + 0.5,
                y=courses_view["backlog_rate_pct"].max(),
                text="⚠ Critical Intervention Quadrant",
                showarrow=False,
                font=dict(color=theme.danger, size=11),
                xanchor="left",
                yanchor="top",
            )
            style_plotly_fig(fig_quad, theme, title="Course Hotspot Quadrant (Attendance vs. Backlog Rate)", height=410)
            st.plotly_chart(fig_quad, width="stretch")

        with q_right:
            top_hotspots = courses_view.sort_values(["backlog_rate_pct", "avg_total_marks"], ascending=[False, True]).head(top_n)
            fig_crs = px.bar(
                top_hotspots.sort_values("backlog_rate_pct", ascending=True),
                x="backlog_rate_pct",
                y="course_code",
                color="department_code",
                color_discrete_sequence=list(theme.palette),
                orientation="h",
                hover_data=["course_name", "avg_total_marks", "pass_rate_pct", "avg_course_attendance_pct"],
                labels={"backlog_rate_pct": "Backlog Rate (%)", "course_code": "Course"},
            )
            style_plotly_fig(fig_crs, theme, title=f"Top {len(top_hotspots)} Courses by Backlog Rate (%)", height=410)
            st.plotly_chart(fig_crs, width="stretch")

    st.dataframe(
        courses_view[[
            "course_id", "course_code", "course_name", "department_code", "course_type",
            "semester_offered", "total_attempts", "avg_total_marks",
            "pass_rate_pct", "backlog_rate_pct", "avg_course_attendance_pct",
        ]].sort_values("backlog_rate_pct", ascending=False),
        width="stretch",
        hide_index=True,
    )


def _render_tab_attendance(
    f_students: pd.DataFrame,
    exec_kpis: dict[str, Any],
    theme: DashboardTheme,
) -> None:
    """Tab 3: Attendance brackets, correlation insights, and styled actionable At-Risk Watchlist."""
    st.subheader("Attendance Threshold Impact & Correlations")
    valid_att = f_students[f_students["attendance_bracket"] != "UNKNOWN"].copy()

    if not valid_att.empty:
        corr_val = valid_att["overall_attendance_pct"].corr(valid_att["current_cgpa"])
        corr_str = f"{corr_val:.4f}" if pd.notna(corr_val) else "N/A"
        crit_cnt = int((valid_att["overall_attendance_pct"] < 65.0).sum())

        render_callout_cards(
            [
                {
                    "title": "University Student Att ↔ CGPA",
                    "value": f"r = {exec_kpis.get('corr_student_att_vs_cgpa', 'N/A')}",
                    "desc": "Strong positive correlation across all 9,911 curated students.",
                    "tone": "positive",
                },
                {
                    "title": "Course Attendance ↔ Marks",
                    "value": f"r = {exec_kpis.get('corr_course_att_vs_marks', 'N/A')}",
                    "desc": "Course-level attendance lift directly reduces failure backlogs.",
                    "tone": "accent",
                },
                {
                    "title": "Filtered Cohort Correlation",
                    "value": f"r = {corr_str}",
                    "desc": f"Computed live across {len(valid_att):,} filtered students.",
                    "tone": "info",
                },
                {
                    "title": "Critical Attendance (<65%)",
                    "value": f"{crit_cnt:,} ({100.0 * crit_cnt / len(valid_att):.1f}%)",
                    "desc": "Primary faculty intervention pool below university cut-off.",
                    "tone": "danger",
                },
            ],
            theme,
        )

        bracket_df = (
            valid_att.groupby("attendance_bracket", as_index=False)
            .agg(
                student_count=("student_key", "count"),
                avg_cgpa=("current_cgpa", "mean"),
                avg_marks=("avg_marks", "mean"),
                backlog_student_pct=("active_backlogs", lambda s: 100.0 * (s > 0).mean()),
                eligible_cnt=("placement_status", lambda s: (s != "NOT_IN_PLACEMENT_CYCLE").sum()),
                placed_cnt=("placement_status", lambda s: (s == "PLACED").sum()),
            )
            .sort_values("attendance_bracket")
        )
        bracket_df["placement_rate_pct"] = np.where(
            bracket_df["eligible_cnt"] > 0,
            100.0 * bracket_df["placed_cnt"] / bracket_df["eligible_cnt"],
            0.0,
        )

        c_a1, c_a2 = st.columns(2)
        with c_a1:
            att_chart_mode = st.radio(
                "Bracket Visualization",
                ["Grouped Outcomes", "Placement Conversion Funnel"],
                horizontal=True,
                key="att_chart_mode",
            )
            if att_chart_mode == "Grouped Outcomes":
                fig_br = px.bar(
                    bracket_df,
                    x="attendance_bracket",
                    y=["avg_cgpa", "backlog_student_pct", "placement_rate_pct"],
                    barmode="group",
                    color_discrete_sequence=[theme.accent, theme.danger, theme.positive],
                    labels={"value": "Score / Rate", "attendance_bracket": "Attendance Bracket", "variable": "Metric"},
                )
                style_plotly_fig(fig_br, theme, title="Outcomes by Attendance Band", height=380)
                fig_br.update_layout(legend=dict(orientation="h", y=1.10, x=0.0))
            else:
                funnel_df = bracket_df.sort_values("attendance_bracket", ascending=False)
                fig_br = go.Figure(
                    go.Funnel(
                        y=funnel_df["attendance_bracket"],
                        x=funnel_df["placement_rate_pct"].round(2),
                        textinfo="value+percent initial",
                        marker=dict(color=[theme.positive, theme.info, theme.warning, theme.danger]),
                    )
                )
                style_plotly_fig(fig_br, theme, title="Placement Rate Funnel by Attendance Bracket (%)", height=380, show_legend=False)
            st.plotly_chart(fig_br, width="stretch")

        with c_a2:
            sample_n = min(2500, len(valid_att))
            scatter_df = valid_att.sample(sample_n, random_state=42)
            fig_sc = px.scatter(
                scatter_df,
                x="overall_attendance_pct",
                y="current_cgpa",
                color="risk_tier",
                color_discrete_map=risk_color_map(theme),
                opacity=0.68,
                hover_data=["student_id", "department_code", "active_backlogs"],
                labels={"overall_attendance_pct": "Overall Attendance (%)", "current_cgpa": "Current CGPA", "risk_tier": "Risk Tier"},
            )
            fig_sc.add_vline(x=75.0, line_dash="dash", line_color=theme.warning, annotation_text="75% Policy")
            fig_sc.add_vline(x=65.0, line_dash="dot", line_color=theme.danger, annotation_text="65% Critical")
            style_plotly_fig(fig_sc, theme, title=f"Attendance % vs. CGPA (Filtered r = {corr_str})", height=415)
            fig_sc.update_layout(legend=dict(orientation="h", y=1.10, x=0.0))
            st.plotly_chart(fig_sc, width="stretch")

        st.dataframe(bracket_df.round(2), width="stretch", hide_index=True)

    st.divider()
    st.subheader("🚨 Actionable At-Risk Student Watchlist")
    watchlist = f_students[f_students["at_risk_flag"]].copy()

    w_col1, w_col2, w_col3 = st.columns([1.4, 1.4, 1.0])
    available_tiers = [t for t in ["HIGH_RISK", "MEDIUM_RISK", "LOW_RISK"] if t in watchlist["risk_tier"].unique()]
    if available_tiers:
        sel_watch_tiers = w_col1.pills(
            "Priority Risk Filter",
            available_tiers,
            selection_mode="multi",
            default=available_tiers,
            key="watchlist_tier_pills",
        )
        if sel_watch_tiers:
            watchlist = watchlist[watchlist["risk_tier"].isin(sel_watch_tiers)]

    search_q = w_col2.text_input("Search Student ID, Roll No, Name, or Reason", "")
    sort_choice = w_col3.selectbox("Sort Watchlist By", ["Lowest Attendance %", "Lowest CGPA", "Most Active Backlogs"])

    if search_q.strip():
        q_mask = (
            watchlist["student_id"].str.contains(search_q, case=False, na=False)
            | watchlist["roll_number"].str.contains(search_q, case=False, na=False)
            | watchlist["full_name"].str.contains(search_q, case=False, na=False)
            | watchlist["risk_reasons"].str.contains(search_q, case=False, na=False)
        )
        watchlist = watchlist[q_mask]

    if sort_choice == "Lowest Attendance %":
        watchlist = watchlist.sort_values(["overall_attendance_pct", "current_cgpa"], ascending=[True, True])
    elif sort_choice == "Lowest CGPA":
        watchlist = watchlist.sort_values(["current_cgpa", "overall_attendance_pct"], ascending=[True, True])
    else:
        watchlist = watchlist.sort_values(["active_backlogs", "overall_attendance_pct"], ascending=[False, True])

    display_cols = [
        "student_id", "roll_number", "full_name", "email", "department_code",
        "batch_id", "program_code", "current_cgpa", "overall_attendance_pct",
        "active_backlogs", "placement_status", "risk_tier", "risk_reasons",
    ]
    st.write(f"Showing **{len(watchlist):,}** at-risk students matching filters.")
    st.download_button(
        label="⬇️ Download Filtered Watchlist CSV",
        data=watchlist[display_cols].to_csv(index=False).encode("utf-8"),
        file_name="at_risk_watchlist_filtered.csv",
        mime="text/csv",
    )

    def _style_risk_badge(val: Any) -> str:
        colors = {
            "HIGH_RISK": f"background-color: {hex_to_rgba(theme.danger, 0.15)}; color: {theme.danger}; font-weight: 700;",
            "MEDIUM_RISK": f"background-color: {hex_to_rgba(theme.warning, 0.15)}; color: {theme.warning}; font-weight: 700;",
            "LOW_RISK": f"background-color: {hex_to_rgba(theme.info, 0.15)}; color: {theme.info}; font-weight: 700;",
        }
        return colors.get(str(val), "")

    styled_watchlist = watchlist[display_cols].head(500).style.map(_style_risk_badge, subset=["risk_tier"])
    st.dataframe(styled_watchlist, width="stretch", hide_index=True)


def _render_tab_placements(
    f_students: pd.DataFrame,
    students_all: pd.DataFrame,
    ml_bundle: dict[str, Any] | None,
    ml_metrics: dict[str, Any] | None,
    theme: DashboardTheme,
) -> None:
    """Tab 4: Placement conversion heatmap, sector CTC lollipop, student-lookup What-If gauge & driver chart."""
    st.subheader("Placement Conversion & Package Distributions")
    place_df = f_students[f_students["placement_status"] != "NOT_IN_PLACEMENT_CYCLE"].copy()

    if place_df.empty:
        st.info("No students in placement cycle for current filters (placement cohorts are 2025 & 2026 graduates).")
    else:
        place_df["cgpa_band"] = pd.cut(
            place_df["current_cgpa"],
            bins=[-1, 5.999, 6.999, 7.999, 11.0],
            labels=["<6.00", "6.00–6.99", "7.00–7.99", ">=8.00"],
        ).astype(str)
        place_df["backlog_bucket"] = np.where(
            place_df["active_backlogs"] == 0,
            "0 Backlogs",
            np.where(place_df["active_backlogs"] == 1, "1 Backlog", "2+ Backlogs"),
        )
        band_summary = (
            place_df.groupby(["cgpa_band", "backlog_bucket"], as_index=False)
            .agg(
                total=("student_key", "count"),
                placed=("placement_status", lambda s: (s == "PLACED").sum()),
                avg_ctc=("accepted_ctc_lpa", lambda s: s[place_df.loc[s.index, "placement_status"] == "PLACED"].mean()),
            )
        )
        band_summary["placement_rate_pct"] = (100.0 * band_summary["placed"] / band_summary["total"]).round(1)

        p_col1, p_col2 = st.columns(2)
        with p_col1:
            pivot_rate = band_summary.pivot(index="cgpa_band", columns="backlog_bucket", values="placement_rate_pct").reindex(
                index=["<6.00", "6.00–6.99", "7.00–7.99", ">=8.00"],
                columns=["0 Backlogs", "1 Backlog", "2+ Backlogs"],
            )
            pivot_cnt = band_summary.pivot(index="cgpa_band", columns="backlog_bucket", values="total").reindex(
                index=pivot_rate.index, columns=pivot_rate.columns
            )
            text_grid = [
                [
                    f"{pivot_rate.iloc[r, c]:.1f}%\n(n={int(pivot_cnt.iloc[r, c])})" if pd.notna(pivot_rate.iloc[r, c]) else "N/A"
                    for c in range(len(pivot_rate.columns))
                ]
                for r in range(len(pivot_rate.index))
            ]
            fig_hm = go.Figure(
                go.Heatmap(
                    z=pivot_rate.values,
                    x=list(pivot_rate.columns),
                    y=list(pivot_rate.index),
                    text=text_grid,
                    texttemplate="%{text}",
                    colorscale=theme.heatmap_scale,
                    colorbar=dict(title="Rate %"),
                    hovertemplate="CGPA %{y} · %{x}<br>Placement Rate: %{z:.1f}%<extra></extra>",
                )
            )
            style_plotly_fig(fig_hm, theme, title="CGPA × Backlog Placement Conversion Heatmap (%)", height=390, show_legend=False)
            st.plotly_chart(fig_hm, width="stretch")

        with p_col2:
            placed_only = place_df[place_df["placement_status"] == "PLACED"].copy()
            if placed_only.empty:
                st.info("No placed records in filtered cohort.")
            else:
                ind_clean = placed_only["accepted_industry"].fillna("").astype(str).str.strip()
                missing_ind = ind_clean.eq("") | ind_clean.str.lower().isin(["null", "none", "nan", "n/a"])
                placed_only["accepted_industry"] = ind_clean.where(~missing_ind, "Unmapped / Pending Audit")

                sec_agg = (
                    placed_only.groupby("accepted_industry", as_index=False)
                    .agg(placed_students=("student_key", "count"), avg_ctc=("accepted_ctc_lpa", "mean"))
                    .sort_values("avg_ctc", ascending=True)
                )
                fig_lolli = go.Figure()
                for _, row in sec_agg.iterrows():
                    fig_lolli.add_trace(
                        go.Scatter(
                            x=[0, row["avg_ctc"]],
                            y=[row["accepted_industry"], row["accepted_industry"]],
                            mode="lines",
                            line=dict(color=theme.grid_color, width=4),
                            showlegend=False,
                            hoverinfo="skip",
                        )
                    )
                fig_lolli.add_trace(
                    go.Scatter(
                        x=sec_agg["avg_ctc"].round(2),
                        y=sec_agg["accepted_industry"],
                        mode="markers+text",
                        text=[f"{v:.2f} LPA ({n:,})" for v, n in zip(sec_agg["avg_ctc"], sec_agg["placed_students"])],
                        textposition="middle right",
                        marker=dict(size=14, color=theme.secondary, line=dict(width=2, color="#ffffff")),
                        name="Avg CTC (LPA)",
                        hovertemplate="<b>%{y}</b><br>Avg CTC: %{x:.2f} LPA<extra></extra>",
                    )
                )
                style_plotly_fig(fig_lolli, theme, title="Industry Sector Avg CTC Lollipop (with Placed Count)", height=390, show_legend=False)
                max_sec_ctc = max(float(sec_agg["avg_ctc"].max()) * 1.32, 2.0)
                fig_lolli.update_xaxes(title="Average Accepted CTC (LPA)", range=[0, max_sec_ctc])
                st.plotly_chart(fig_lolli, width="stretch")

    st.divider()
    st.subheader("🤖 Interactive Placement & CTC What-If Simulator")
    if ml_bundle is None:
        st.warning("ML model bundle not found. Run `python3 ml/train_placement_risk_model.py` first.")
        return

    meta = ml_bundle["metadata"]
    sim_mode = st.radio(
        "Simulator Input Mode",
        ["🎛️ Manual Profile", "🔍 Lookup Existing Student"],
        horizontal=True,
        key="sim_input_mode",
    )

    lookup_pool = f_students if not f_students.empty else students_all
    defaults: dict[str, Any] = {
        "department_code": meta["departments"][0],
        "program_code": meta["programs"][0],
        "admission_type": meta["admission_types"][0],
        "current_cgpa": 7.20,
        "overall_attendance_pct": 76.0,
        "active_backlogs": 0,
        "cleared_backlogs": 0,
        "entry_exam_percentile": 82.0,
        "scholarship_flag": False,
        "widget_tag": "manual",
    }

    if sim_mode == "🔍 Lookup Existing Student" and not lookup_pool.empty:
        sample_opts = lookup_pool.sort_values("student_id").head(500)
        labels = [
            f"{r['student_id']} — {r['full_name']} ({r['department_code']} / {r['program_code']})"
            for _, r in sample_opts.iterrows()
        ]
        chosen_label = st.selectbox("Pick a Student Record to Prefill & Simulate", labels, index=0)
        chosen_id = chosen_label.split(" — ", 1)[0]
        rec = sample_opts[sample_opts["student_id"] == chosen_id].iloc[0]

        defaults = {
            "department_code": str(rec["department_code"]) if rec["department_code"] in meta["departments"] else meta["departments"][0],
            "program_code": str(rec["program_code"]) if rec["program_code"] in meta["programs"] else meta["programs"][0],
            "admission_type": str(rec["admission_type"]) if rec["admission_type"] in meta["admission_types"] else meta["admission_types"][0],
            "current_cgpa": float(np.clip(rec["current_cgpa"], 2.0, 10.0)),
            "overall_attendance_pct": float(np.clip(rec["overall_attendance_pct"], 30.0, 100.0)),
            "active_backlogs": int(np.clip(rec["active_backlogs"], 0, 8)),
            "cleared_backlogs": int(np.clip(rec["cleared_backlogs"], 0, 6)),
            "entry_exam_percentile": float(np.clip(rec["entry_exam_percentile"], 45.0, 99.9)),
            "scholarship_flag": bool(rec["scholarship_flag"]),
            "widget_tag": chosen_id,
        }
        actual_ctc_str = f" | Accepted CTC: {rec['accepted_ctc_lpa']:.2f} LPA" if pd.notna(rec.get("accepted_ctc_lpa")) else ""
        st.caption(
            f"Actual Warehouse Record for **{chosen_id}**: Status `{rec['placement_status']}` | "
            f"Risk Tier `{rec['risk_tier']}`{actual_ctc_str}"
        )

    tag = defaults["widget_tag"]
    s1, s2, s3 = st.columns(3)
    sim_dept = s1.selectbox("Department", meta["departments"], index=meta["departments"].index(defaults["department_code"]), key=f"sim_dept_{tag}")
    sim_prog = s2.selectbox("Program", meta["programs"], index=meta["programs"].index(defaults["program_code"]), key=f"sim_prog_{tag}")
    sim_adm = s3.selectbox("Admission Type", meta["admission_types"], index=meta["admission_types"].index(defaults["admission_type"]), key=f"sim_adm_{tag}")

    s4, s5, s6 = st.columns(3)
    sim_cgpa = s4.slider("Current CGPA", 2.0, 10.0, defaults["current_cgpa"], 0.05, key=f"sim_cgpa_{tag}")
    sim_att = s5.slider("Overall Attendance (%)", 30.0, 100.0, defaults["overall_attendance_pct"], 0.5, key=f"sim_att_{tag}")
    sim_bl = s6.slider("Active Backlogs", 0, 8, defaults["active_backlogs"], 1, key=f"sim_bl_{tag}")

    s7, s8, s9 = st.columns(3)
    sim_cleared = s7.slider("Cleared Backlogs", 0, 6, defaults["cleared_backlogs"], 1, key=f"sim_clr_{tag}")
    sim_entry = s8.slider("Entry Exam Percentile", 45.0, 99.9, defaults["entry_exam_percentile"], 0.5, key=f"sim_ent_{tag}")
    sim_schol = s9.checkbox("Merit Scholarship", value=defaults["scholarship_flag"], key=f"sim_sch_{tag}")

    cur_row = build_student_feature_df(
        sim_dept, sim_prog, sim_adm, sim_cgpa, sim_att, sim_bl, sim_cleared, sim_entry, sim_schol
    )
    improved_row = build_student_feature_df(
        sim_dept, sim_prog, sim_adm, sim_cgpa, max(sim_att, 80.0), 0, sim_cleared + sim_bl, sim_entry, sim_schol
    )

    prob_pct, est_ctc = predict_student_outcome(ml_bundle, cur_row)
    improved_prob, improved_ctc = predict_student_outcome(ml_bundle, improved_row)
    risk_tier, risk_reasons = compute_rule_risk(sim_cgpa, sim_att, sim_bl)

    g_col, f_col = st.columns([1.0, 1.3])
    with g_col:
        fig_gauge = go.Figure(
            go.Indicator(
                mode="gauge+number+delta",
                value=prob_pct,
                number={"suffix": "%", "font": {"size": 34}},
                delta={"reference": improved_prob, "suffix": "% vs target", "increasing": {"color": theme.positive}},
                title={"text": "Predicted Placement Probability"},
                gauge={
                    "axis": {"range": [0, 100], "tickwidth": 1},
                    "bar": {"color": theme.accent},
                    "steps": [
                        {"range": [0, 45], "color": hex_to_rgba(theme.danger, 0.22)},
                        {"range": [45, 72], "color": hex_to_rgba(theme.warning, 0.22)},
                        {"range": [72, 100], "color": hex_to_rgba(theme.positive, 0.22)},
                    ],
                    "threshold": {"line": {"color": theme.positive, "width": 3}, "thickness": 0.8, "value": improved_prob},
                },
            )
        )
        style_plotly_fig(fig_gauge, theme, height=290, show_legend=False)
        st.plotly_chart(fig_gauge, width="stretch")

        r1, r2 = st.columns(2)
        r1.metric("Estimated Accepted CTC", f"{est_ctc:.2f} LPA", f"Improved: {improved_ctc:.2f} LPA")
        r2.metric("Policy Risk Tier", risk_tier, ", ".join(risk_reasons))

    with f_col:
        contrib_df = compute_log_odds_contributions(ml_bundle, cur_row)
        if not contrib_df.empty:
            bar_colors = [theme.positive if v >= 0 else theme.danger for v in contrib_df["log_odds_impact"]]
            fig_attr = go.Figure(
                go.Bar(
                    x=contrib_df["log_odds_impact"],
                    y=contrib_df["feature"],
                    orientation="h",
                    marker_color=bar_colors,
                    text=[f"{v:+.3f}" for v in contrib_df["log_odds_impact"]],
                    textposition="outside",
                    hovertemplate="<b>%{y}</b><br>Log-Odds Impact: %{x:+.4f}<extra></extra>",
                )
            )
            fig_attr.add_vline(x=0, line_width=1.5, line_color=theme.text_muted)
            style_plotly_fig(
                fig_attr,
                theme,
                title="Live Model Attribution: Feature Log-Odds Contribution",
                height=390,
                show_legend=False,
            )
            max_abs = max(float(contrib_df["log_odds_impact"].abs().max()), 0.25)
            fig_attr.update_xaxes(title="Log-Odds Contribution (+ boosts placement probability)", range=[-max_abs * 1.28, max_abs * 1.28])
            st.plotly_chart(fig_attr, width="stretch")

    with st.expander("📈 ML Model Performance & Global Coefficients"):
        clf_m = (ml_metrics or {}).get("placement_classifier", {})
        reg_m = (ml_metrics or {}).get("ctc_regressor", {})
        m1, m2, m3, m4 = st.columns(4)
        m1.metric("Classifier ROC-AUC", clf_m.get("roc_auc", "N/A"))
        m2.metric("Classifier Accuracy", clf_m.get("accuracy", "N/A"))
        m3.metric("Classifier F1", clf_m.get("f1_score", "N/A"))
        m4.metric("CTC Regressor MAE", f"{reg_m.get('mae_lpa', 'N/A')} LPA")
        st.dataframe(pd.DataFrame(clf_m.get("top_drivers", [])), width="stretch", hide_index=True)


def _render_tab_audit(etl_audit: dict[str, Any], f_students: pd.DataFrame, theme: DashboardTheme) -> None:
    """Tab 5: Sankey row conservation flow, DQ rule donut/stacked charts, outlier governance, and Hive partitions."""
    st.subheader("Hadoop Streaming ETL & Quarantine Reconciliation Audit")
    if not etl_audit:
        st.warning("No ETL audit JSON found in `etl/logs/`.")
        return

    recon_df = pd.DataFrame(etl_audit.get("reconciliation", []))
    quar_df = pd.DataFrame(etl_audit.get("quarantine_breakdown", []))
    parts_df = pd.DataFrame(etl_audit.get("fact_partitions", []))

    tot_raw = int(recon_df["raw_rows"].sum())
    tot_cur = int(recon_df["curated_rows"].sum())
    tot_quar = int(recon_df["quarantine_rows"].sum())
    tot_delta = int(recon_df["delta"].sum())

    render_kpi_grid(
        [
            {"label": "Raw HDFS Rows", "value": f"{tot_raw:,}", "delta": "7 source CSV entities", "icon": "📥", "tone": "accent"},
            {"label": "Curated ORC Rows", "value": f"{tot_cur:,}", "delta": f"{100.0 * tot_cur / tot_raw:.2f}% clean retention", "icon": "✅", "tone": "positive"},
            {"label": "Quarantined Rows", "value": f"{tot_quar:,}", "delta": f"{100.0 * tot_quar / tot_raw:.2f}% isolated with rule codes", "icon": "🛡️", "tone": "warning"},
            {"label": "Reconciliation Delta", "value": f"{tot_delta}", "delta": "EXACT MATCH (100% conserved)" if etl_audit.get("all_reconciled") else "MISMATCH", "icon": "⚖️", "tone": "positive" if tot_delta == 0 else "danger"},
        ],
        theme,
    )

    # Sankey Row Flow: Raw HDFS -> Entities -> Curated ORC + Quarantine DQ
    entity_rows = recon_df[recon_df["raw_rows"] > 0].copy()
    labels = ["HDFS Raw Zone"] + [str(e) for e in entity_rows["entity"]] + ["Curated ORC (univ_curated)", "Quarantine DQ (univ_quarantine)"]
    cur_idx = len(labels) - 2
    quar_idx = len(labels) - 1

    sources: list[int] = []
    targets: list[int] = []
    values: list[int] = []
    link_colors: list[str] = []

    for idx, row in enumerate(entity_rows.itertuples(), start=1):
        sources.append(0)
        targets.append(idx)
        values.append(int(row.raw_rows))
        link_colors.append(hex_to_rgba(theme.accent, 0.28))

        if int(row.curated_rows) > 0:
            sources.append(idx)
            targets.append(cur_idx)
            values.append(int(row.curated_rows))
            link_colors.append(hex_to_rgba(theme.positive, 0.42))
        if int(row.quarantine_rows) > 0:
            sources.append(idx)
            targets.append(quar_idx)
            values.append(int(row.quarantine_rows))
            link_colors.append(hex_to_rgba(theme.danger, 0.55))

    node_colors = [theme.accent] + [theme.secondary] * len(entity_rows) + [theme.positive, theme.danger]
    fig_sankey = go.Figure(
        go.Sankey(
            node=dict(pad=16, thickness=18, line=dict(color=theme.card_border, width=0.5), label=labels, color=node_colors),
            link=dict(source=sources, target=targets, value=values, color=link_colors),
        )
    )
    style_plotly_fig(
        fig_sankey,
        theme,
        title=f"ETL Row Conservation Flow: {tot_raw:,} Raw → {tot_cur:,} Curated + {tot_quar:,} Quarantined (Delta = {tot_delta})",
        height=370,
        show_legend=False,
    )
    st.plotly_chart(fig_sankey, width="stretch")

    dq_col1, dq_col2 = st.columns([1.0, 1.3])
    with dq_col1:
        rule_totals = quar_df.groupby("dq_rule_code", as_index=False)["count"].sum().sort_values("count", ascending=False)
        fig_donut = px.pie(
            rule_totals,
            names="dq_rule_code",
            values="count",
            hole=0.56,
            color_discrete_sequence=list(theme.palette),
        )
        fig_donut.update_traces(textposition="inside", textinfo="percent+label")
        style_plotly_fig(fig_donut, theme, title="Quarantine Share by DQ Rule Code", height=380, show_legend=False)
        st.plotly_chart(fig_donut, width="stretch")

    with dq_col2:
        fig_dq = px.bar(
            quar_df,
            x="source_table",
            y="count",
            color="dq_rule_code",
            color_discrete_sequence=list(theme.palette),
            barmode="stack",
            labels={"source_table": "Raw Table", "count": "Rejected Rows", "dq_rule_code": "Rule Code"},
        )
        style_plotly_fig(fig_dq, theme, title="Quarantined Records by Source Table & DQ Rule Code", height=380)
        fig_dq.update_layout(legend=dict(orientation="h", y=1.12, x=0.0))
        st.plotly_chart(fig_dq, width="stretch")

    if not parts_df.empty:
        st.markdown("#### Hive Curated Partition Health (`univ_curated`)")
        part_cards = []
        for tbl_name, grp in parts_df.groupby("table"):
            part_list = ", ".join(str(p) for p in grp["partition"].tolist())
            part_cards.append({
                "title": str(tbl_name),
                "value": f"{len(grp)} Partitions · {int(grp['rows'].sum()):,} Rows",
                "desc": f"Active keys: {part_list}",
                "tone": "accent",
            })
        render_callout_cards(part_cards, theme)

    t_col1, t_col2 = st.columns(2)
    with t_col1:
        st.markdown("**Entity Reconciliation Ledger (`Raw == Curated + Quarantine`)**")
        st.dataframe(recon_df, width="stretch", hide_index=True)
    with t_col2:
        st.markdown("**Partition Row Breakdown**")
        st.dataframe(parts_df, width="stretch", hide_index=True)

    if "outlier_tier" in f_students.columns:
        st.divider()
        st.markdown("#### Valid Statistical Outliers (Kept & Flagged) vs. Invalid `DQ_OUT_OF_RANGE` (Quarantined)")
        out_df = f_students[f_students["outlier_flag"]].copy() if "outlier_flag" in f_students.columns else pd.DataFrame()
        dq_oor_cnt = int(quar_df[quar_df["dq_rule_code"] == "DQ_OUT_OF_RANGE"]["count"].sum()) if not quar_df.empty else 0
        render_callout_cards(
            [
                {
                    "title": "Valid Outliers Flagged (Gold Mart)",
                    "value": f"{len(out_df):,} students",
                    "desc": "Legitimate high achievers (>=9.2 CGPA / >=20 LPA) and struggling (<5.3 CGPA / <48% Att) retained transparently.",
                    "tone": "info",
                },
                {
                    "title": "Invalid Out-of-Bounds Quarantined",
                    "value": f"{dq_oor_cnt:,} rows",
                    "desc": "Impossible marks (<0 or >100), CGPA (<0 or >10), attendance (>100%), and negative/INR CTCs blocked by DQ_OUT_OF_RANGE.",
                    "tone": "danger",
                },
            ],
            theme,
        )
        if not out_df.empty:
            tier_counts = (
                out_df.groupby("outlier_tier", as_index=False)
                .agg(
                    students=("student_key", "count"),
                    avg_cgpa=("current_cgpa", "mean"),
                    avg_att=("overall_attendance_pct", "mean"),
                    avg_ctc=("accepted_ctc_lpa", lambda s: s[out_df.loc[s.index, "placement_status"] == "PLACED"].mean()),
                )
                .sort_values("students", ascending=False)
                .round(2)
            )
            st.dataframe(tier_counts, width="stretch", hide_index=True)


def main() -> None:
    """Entrypoint wiring cached data loading, sidebar filters, hero banner, and 5 analytical tabs."""
    data = load_mart_datasets()
    logs = load_executive_and_audit_logs()
    ml_bundle, ml_metrics = load_ml_bundle()

    students_all = data["students"]
    trends_all = data["trends"]
    courses_all = data["courses"]
    exec_kpis = logs["exec_kpis"]
    etl_audit = logs["etl_audit"]

    theme, f_students, f_trends, f_courses, sel_depts, sel_batches = _render_sidebar(
        students_all, trends_all, courses_all
    )

    recon_rows = etl_audit.get("reconciliation", []) if etl_audit else []
    tot_raw_rows = sum(int(r.get("raw_rows", 0)) for r in recon_rows) if recon_rows else len(students_all)
    render_hero_banner(theme, len(f_students), len(students_all), tot_raw_rows, len(sel_depts), len(sel_batches))

    tab1, tab2, tab3, tab4, tab5 = st.tabs([
        "📊 Executive Overview",
        "📚 Academic Performance & Courses",
        "🕒 Attendance & At-Risk Watchlist",
        "💼 Placements & What-If Simulator",
        "🛡️ Data Pipeline & Quality Audit",
    ])

    with tab1:
        _render_tab_executive(f_students, students_all, theme)
    with tab2:
        _render_tab_academics(f_students, f_trends, f_courses, theme)
    with tab3:
        _render_tab_attendance(f_students, exec_kpis, theme)
    with tab4:
        _render_tab_placements(f_students, students_all, ml_bundle, ml_metrics, theme)
    with tab5:
        _render_tab_audit(etl_audit, f_students, theme)


if __name__ == "__main__":
    main()
