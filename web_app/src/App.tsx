import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  GraduationCap,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AboutProjectView } from "./components/AboutProjectView";
import { CohortComparisonChart, type CohortMetricKey } from "./components/CohortComparisonChart";
import { DashboardNavbar } from "./components/DashboardNavbar";
import { DataTabView } from "./components/DataTabView";
import { DegreeSalarySection } from "./components/DegreeSalarySection";
import { HeroCoverGate } from "./components/HeroCoverGate";
import { OutlierTriageSection } from "./components/OutlierTriageSection";
import { SummarizeVisualsView } from "./components/SummarizeVisualsView";
import { WhatIfSimulatorSection } from "./components/WhatIfSimulatorSection";
import type { ExecutiveBundle, SimulatorPreset, TriageStudentRow } from "./types";
import type { SimulatorInput } from "./utils/mlSimulator";
import {
  prefersReducedMotion,
  runFlapTransition,
  type DashboardSectionId,
  type FlapDirection,
  type TopDestination,
} from "./utils/motion";
import { THEMES, type ThemeId } from "./utils/themes";

type ViewMode = "cover" | "about" | "dashboard" | "visuals" | "data";

const DEFAULT_SIM_INPUT: SimulatorInput = {
  department_code: "CSE",
  program_code: "BTECH",
  admission_type: "MERIT",
  current_cgpa: 7.45,
  overall_attendance_pct: 77.5,
  active_backlogs: 0,
  cleared_backlogs: 0,
  entry_exam_percentile: 82.0,
  scholarship_flag: false,
};

export function App() {
  const [viewMode, setViewMode] = useState<ViewMode>("cover");
  const [coverEnterMode, setCoverEnterMode] = useState<"initial" | "reverse">("initial");
  const [aboutEnterDir, setAboutEnterDir] = useState<FlapDirection>("forward");
  const [dashEnterDir, setDashEnterDir] = useState<FlapDirection>("forward");
  const [dashExitDir, setDashExitDir] = useState<FlapDirection | null>(null);
  const [visualsEnterDir, setVisualsEnterDir] = useState<FlapDirection>("forward");
  const [visualsExitDir, setVisualsExitDir] = useState<FlapDirection | null>(null);
  const [dataEnterDir, setDataEnterDir] = useState<FlapDirection>("forward");
  const [dataExitDir, setDataExitDir] = useState<FlapDirection | null>(null);
  const [dataTierFilter, setDataTierFilter] = useState<string>("ALL");
  const [dataFilterNonce, setDataFilterNonce] = useState<number>(0);
  const [themeId, setThemeId] = useState<ThemeId>("warm-editorial");
  const [activeChartMetric, setActiveChartMetric] = useState<CohortMetricKey>("avg_cgpa");
  const [bundle, setBundle] = useState<ExecutiveBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [simInput, setSimInput] = useState<SimulatorInput>(DEFAULT_SIM_INPUT);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [spotlight, setSpotlight] = useState<TopDestination | null>(null);

  const briefRef = useRef<HTMLElement | null>(null);
  const chartRef = useRef<HTMLDivElement | null>(null);
  const triageRef = useRef<HTMLElement | null>(null);
  const auditRef = useRef<HTMLDivElement | null>(null);
  const simulatorRef = useRef<HTMLElement | null>(null);
  const simulatorCardRef = useRef<HTMLDivElement | null>(null);

  const spotDelayRef = useRef<number | null>(null);
  const spotClearRef = useRef<number | null>(null);

  const theme = THEMES[themeId];

  useEffect(() => {
    document.documentElement.dataset.theme = theme.isDark ? "dark" : "light";
  }, [theme.isDark]);

  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.BASE_URL}api/executive-bundle.json`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
        return (await res.json()) as ExecutiveBundle;
      })
      .then((data) => {
        if (active) setBundle(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (spotDelayRef.current !== null) window.clearTimeout(spotDelayRef.current);
      if (spotClearRef.current !== null) window.clearTimeout(spotClearRef.current);
    };
  }, []);

  const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? "auto" : "smooth");

  const triggerSpotlight = (target: TopDestination, delayMs = 0) => {
    if (spotDelayRef.current !== null) window.clearTimeout(spotDelayRef.current);
    if (spotClearRef.current !== null) window.clearTimeout(spotClearRef.current);
    setSpotlight(null);

    const activate = () => {
      setSpotlight(target);
      const duration = prefersReducedMotion() ? 1200 : 1750;
      spotClearRef.current = window.setTimeout(() => {
        setSpotlight(null);
      }, duration);
    };

    if (delayMs > 0) {
      spotDelayRef.current = window.setTimeout(activate, delayMs);
    } else {
      window.requestAnimationFrame(activate);
    }
  };

  const getTargetEl = (target: DashboardSectionId): HTMLElement | null => {
    const map: Record<DashboardSectionId, HTMLElement | null> = {
      brief: briefRef.current,
      chart: chartRef.current,
      triage: triageRef.current,
      audit: auditRef.current,
      simulator: simulatorCardRef.current ?? simulatorRef.current,
    };
    return map[target];
  };

  const scrollToTarget = (target: DashboardSectionId, highlightDelay = 0, instant = false) => {
    if (target === "brief") {
      window.scrollTo({
        top: 0,
        behavior: instant ? ("instant" as ScrollBehavior) : scrollBehavior(),
      });
    } else {
      const el = getTargetEl(target);
      if (el) {
        el.scrollIntoView({
          behavior: instant ? ("instant" as ScrollBehavior) : scrollBehavior(),
          block: "start",
        });
      }
    }
    triggerSpotlight(target, highlightDelay);
  };

  const openDataTab = (tierFilter = "ALL") => {
    setDataTierFilter(tierFilter);
    setDataFilterNonce((n) => n + 1);
    if (viewMode === "data") {
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
      triggerSpotlight("data", prefersReducedMotion() ? 0 : 140);
      return;
    }
    if (viewMode === "dashboard") {
      setSpotlight(null);
      runFlapTransition(dashExitDir, "forward", setDashExitDir, () => {
        setDashExitDir(null);
        setDataEnterDir("forward");
        setDataExitDir(null);
        window.scrollTo({ top: 0, behavior: "auto" });
        setViewMode("data");
        triggerSpotlight("data", prefersReducedMotion() ? 0 : 280);
      });
      return;
    }
    if (viewMode === "visuals") {
      setSpotlight(null);
      runFlapTransition(visualsExitDir, "forward", setVisualsExitDir, () => {
        setVisualsExitDir(null);
        setDataEnterDir("forward");
        setDataExitDir(null);
        window.scrollTo({ top: 0, behavior: "auto" });
        setViewMode("data");
        triggerSpotlight("data", prefersReducedMotion() ? 0 : 280);
      });
      return;
    }
    setDataEnterDir("forward");
    setDataExitDir(null);
    window.scrollTo({ top: 0, behavior: "auto" });
    setViewMode("data");
    triggerSpotlight("data", prefersReducedMotion() ? 0 : 280);
  };

  const openDestination = (dest: TopDestination = "brief") => {
    if (dest === "data" || dest === "watchlist") {
      openDataTab(dest === "watchlist" ? "CRITICAL_STRUGGLE_OUTLIER" : "ALL");
      return;
    }

    if (dest === "visuals") {
      if (viewMode === "visuals") {
        window.scrollTo({ top: 0, behavior: scrollBehavior() });
        return;
      }
      if (viewMode === "dashboard") {
        setSpotlight(null);
        runFlapTransition(dashExitDir, "forward", setDashExitDir, () => {
          setDashExitDir(null);
          setVisualsEnterDir("forward");
          setVisualsExitDir(null);
          window.scrollTo({ top: 0, behavior: "auto" });
          setViewMode("visuals");
        });
        return;
      }
      if (viewMode === "data") {
        setSpotlight(null);
        runFlapTransition(dataExitDir, "forward", setDataExitDir, () => {
          setDataExitDir(null);
          setVisualsEnterDir("forward");
          setVisualsExitDir(null);
          window.scrollTo({ top: 0, behavior: "auto" });
          setViewMode("visuals");
        });
        return;
      }
      setVisualsEnterDir("forward");
      setVisualsExitDir(null);
      window.scrollTo({ top: 0, behavior: "auto" });
      setViewMode("visuals");
      return;
    }

    if (viewMode === "visuals") {
      runFlapTransition(visualsExitDir, "reverse", setVisualsExitDir, () => {
        setVisualsExitDir(null);
        setDashEnterDir("reverse");
        setDashExitDir(null);
        setViewMode("dashboard");
        window.setTimeout(() => {
          scrollToTarget(dest, prefersReducedMotion() ? 0 : 280, true);
        }, 30);
      });
      return;
    }

    if (viewMode === "data") {
      runFlapTransition(dataExitDir, "reverse", setDataExitDir, () => {
        setDataExitDir(null);
        setDashEnterDir("reverse");
        setDashExitDir(null);
        setViewMode("dashboard");
        window.setTimeout(() => {
          scrollToTarget(dest, prefersReducedMotion() ? 0 : 280, true);
        }, 30);
      });
      return;
    }

    if (viewMode === "dashboard") {
      scrollToTarget(dest);
      return;
    }

    setDashEnterDir("forward");
    setDashExitDir(null);
    setViewMode("dashboard");
    window.setTimeout(() => {
      scrollToTarget(dest, prefersReducedMotion() ? 0 : 280, true);
    }, 30);
  };

  const openCover = () => {
    setSpotlight(null);
    if (viewMode === "dashboard") {
      runFlapTransition(dashExitDir, "reverse", setDashExitDir, () => {
        setDashExitDir(null);
        setCoverEnterMode("reverse");
        window.scrollTo({ top: 0, behavior: "auto" });
        setViewMode("cover");
      });
      return;
    }
    if (viewMode === "visuals") {
      runFlapTransition(visualsExitDir, "reverse", setVisualsExitDir, () => {
        setVisualsExitDir(null);
        setCoverEnterMode("reverse");
        window.scrollTo({ top: 0, behavior: "auto" });
        setViewMode("cover");
      });
      return;
    }
    if (viewMode === "data") {
      runFlapTransition(dataExitDir, "reverse", setDataExitDir, () => {
        setDataExitDir(null);
        setCoverEnterMode("reverse");
        window.scrollTo({ top: 0, behavior: "auto" });
        setViewMode("cover");
      });
      return;
    }
    setCoverEnterMode("reverse");
    window.scrollTo({ top: 0, behavior: "auto" });
    setViewMode("cover");
  };

  const openAbout = () => {
    setSpotlight(null);
    if (viewMode === "dashboard") {
      runFlapTransition(dashExitDir, "reverse", setDashExitDir, () => {
        setDashExitDir(null);
        setAboutEnterDir("reverse");
        window.scrollTo({ top: 0, behavior: "auto" });
        setViewMode("about");
      });
      return;
    }
    if (viewMode === "visuals") {
      runFlapTransition(visualsExitDir, "reverse", setVisualsExitDir, () => {
        setVisualsExitDir(null);
        setAboutEnterDir("reverse");
        window.scrollTo({ top: 0, behavior: "auto" });
        setViewMode("about");
      });
      return;
    }
    if (viewMode === "data") {
      runFlapTransition(dataExitDir, "reverse", setDataExitDir, () => {
        setDataExitDir(null);
        setAboutEnterDir("reverse");
        window.scrollTo({ top: 0, behavior: "auto" });
        setViewMode("about");
      });
      return;
    }
    setAboutEnterDir("forward");
    window.scrollTo({ top: 0, behavior: "auto" });
    setViewMode("about");
  };

  const focusChartWithMetric = (metric: CohortMetricKey) => {
    setActiveChartMetric(metric);
    scrollToTarget("chart");
  };

  const loadStudentIntoSimulator = (st: TriageStudentRow, customLabel?: string) => {
    setSimInput({
      department_code: st.department_code,
      program_code: st.program_code,
      admission_type: st.admission_type || "MERIT",
      current_cgpa: Math.min(10, Math.max(2, st.current_cgpa)),
      overall_attendance_pct: Math.min(100, Math.max(30, st.overall_attendance_pct)),
      active_backlogs: Math.min(8, Math.max(0, st.active_backlogs)),
      cleared_backlogs: Math.min(6, Math.max(0, st.cleared_backlogs)),
      entry_exam_percentile: Math.min(99.9, Math.max(45, st.entry_exam_percentile || 80)),
      scholarship_flag: st.scholarship_flag,
    });
    setActiveLabel(customLabel ?? `${st.student_id} — ${st.full_name} (${st.department_code})`);
    openDestination("simulator");
  };

  if (viewMode === "cover") {
    return (
      <HeroCoverGate
        theme={theme}
        onChangeTheme={setThemeId}
        enterMode={coverEnterMode}
        error={error}
        onEnterSection={(section) => openDestination(section ?? "brief")}
        onOpenAbout={openAbout}
      />
    );
  }

  if (viewMode === "about") {
    return (
      <AboutProjectView
        theme={theme}
        enterDirection={aboutEnterDir}
        onChangeTheme={setThemeId}
        onBackToCover={openCover}
        onOpenSection={(section) => openDestination(section)}
      />
    );
  }

  if (error) {
    return (
      <div className={`flex min-h-screen items-center justify-center p-6 ${theme.pageBg}`}>
        <div className={`max-w-lg p-6 text-center ${theme.surfaceCard}`}>
          <h1 className="text-lg font-bold text-rose-500">Could not load clean university files</h1>
          <p className={`mt-2 text-sm ${theme.textSecondary}`}>{error}</p>
          <button
            type="button"
            onClick={openCover}
            className={`mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${theme.primaryButton}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Cover</span>
          </button>
        </div>
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className={`flex min-h-screen items-center justify-center ${theme.pageBg}`}>
        <div className={`flex items-center gap-3 text-sm font-medium ${theme.accentText}`}>
          <span className="h-3 w-3 animate-ping rounded-full bg-current" />
          Loading student numbers and charts...
        </div>
      </div>
    );
  }

  const { kpis, audit } = bundle;
  const spotlightStyle = {
    "--spot-ring": theme.spotlightRing,
    "--spot-glow": theme.spotlightGlow,
  } as CSSProperties;

  if (viewMode === "visuals") {
    const visualsAnimClass = visualsExitDir
      ? visualsExitDir === "reverse"
        ? "flap-exit-reverse"
        : "flap-exit-forward"
      : visualsEnterDir === "reverse"
        ? "flap-enter-reverse"
        : "flap-enter-forward";
    return (
      <div style={spotlightStyle} className={`flap-stage min-h-screen ${theme.pageBg}`}>
        <div className={`flap-surface min-h-screen ${visualsAnimClass}`}>
          <DashboardNavbar
            theme={theme}
            activeView="visuals"
            delta={audit.tot_delta}
            onChangeTheme={setThemeId}
            onBackToCover={openCover}
            onOpenAbout={openAbout}
            onNavigate={(dest) => openDestination(dest)}
            onInspectAudit={() => openDestination("audit")}
          />
          <SummarizeVisualsView theme={theme} bundle={bundle} />
        </div>
      </div>
    );
  }

  if (viewMode === "data") {
    const dataAnimClass = dataExitDir
      ? dataExitDir === "reverse"
        ? "flap-exit-reverse"
        : "flap-exit-forward"
      : dataEnterDir === "reverse"
        ? "flap-enter-reverse"
        : "flap-enter-forward";
    return (
      <div style={spotlightStyle} className={`flap-stage min-h-screen ${theme.pageBg}`}>
        <div className={`flap-surface min-h-screen ${dataAnimClass}`}>
          <DashboardNavbar
            theme={theme}
            activeView="data"
            delta={audit.tot_delta}
            onChangeTheme={setThemeId}
            onBackToCover={openCover}
            onOpenAbout={openAbout}
            onNavigate={(dest) => openDestination(dest)}
            onInspectAudit={() => openDestination("audit")}
          />
          <DataTabView
            theme={theme}
            bundle={bundle}
            initialTierFilter={dataTierFilter}
            filterRequestKey={dataFilterNonce}
            highlightTable={spotlight === "data"}
            onSelectForSimulator={(st) => loadStudentIntoSimulator(st)}
            onBackToTriage={() => openDestination("triage")}
          />
        </div>
      </div>
    );
  }

  const dashAnimClass = dashExitDir
    ? dashExitDir === "reverse"
      ? "flap-exit-reverse"
      : "flap-exit-forward"
    : dashEnterDir === "reverse"
      ? "flap-enter-reverse"
      : "flap-enter-forward";

  return (
    <div style={spotlightStyle} className={`flap-stage min-h-screen ${theme.pageBg}`}>
      <div className={`flap-surface min-h-screen ${dashAnimClass}`}>
      <DashboardNavbar
        theme={theme}
        activeView="dashboard"
        delta={audit.tot_delta}
        onChangeTheme={setThemeId}
        onBackToCover={openCover}
        onOpenAbout={openAbout}
        onNavigate={(dest) => openDestination(dest)}
        onInspectAudit={() => scrollToTarget("audit")}
      />

      <main className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6">
        {/* ACT 1: EXECUTIVE SUMMARY */}
        <section
          ref={briefRef}
          id="brief"
          className={`space-y-6 scroll-mt-24 rounded-2xl p-2 -m-2 ${
            spotlight === "brief" ? "target-spotlight" : ""
          }`}
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${theme.pillBadge}`}>
                Step 1 · Executive Summary
              </div>
              <h1 className={`mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl ${theme.textPrimary}`}>
                How Attendance, Grades &amp; Job Placements Line Up
              </h1>
              <p className={`mt-1.5 max-w-3xl text-sm leading-relaxed ${theme.textSecondary}`}>
                We cleaned <strong className={theme.textPrimary}>{audit.tot_raw.toLocaleString()}</strong> messy raw rows
                into <strong className={theme.textPrimary}>{kpis.total_students.toLocaleString()}</strong> complete student
                profiles. Higher attendance strongly matches higher CGPA (
                <code className={`font-mono font-bold ${theme.accentText}`}>r = {kpis.corr_student_att_vs_cgpa}</code>).
                Click any card below to jump straight to its numbers.
              </p>
            </div>
            <div className={`flex items-center gap-2 px-3.5 py-2 text-xs ${theme.subCard}`}>
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span className={theme.textSecondary}>
                Class Attendance ↔ Marks: <b className={`font-mono ${theme.textPrimary}`}>r = {kpis.corr_course_att_vs_marks}</b>
              </span>
            </div>
          </div>

          {/* 4 Interactive Clickable KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => openDataTab("ALL")}
              className={`group border-t-2 p-5 text-left ${theme.kpiTopBorders[0]} ${theme.surfaceCardInteractive}`}
            >
              <div className={`flex items-center justify-between text-xs font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span>Total Students Analyzed</span>
                <Users className={`h-4 w-4 ${theme.accentText}`} />
              </div>
              <div className={`mt-2 font-mono text-3xl font-extrabold tabular-nums ${theme.textPrimary}`}>
                {kpis.total_students.toLocaleString()}
              </div>
              <div className={`mt-2 flex items-center justify-between text-xs ${theme.textMuted}`}>
                <span>
                  <strong className={theme.accentText}>{kpis.valid_outlier_students.toLocaleString()}</strong> flagged to check
                </span>
                <span className={`inline-flex items-center gap-1 font-semibold ${theme.accentText}`}>
                  View <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => focusChartWithMetric("avg_cgpa")}
              className={`group border-t-2 p-5 text-left ${theme.kpiTopBorders[1]} ${theme.surfaceCardInteractive}`}
            >
              <div className={`flex items-center justify-between text-xs font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span>CGPA Range by Branch</span>
                <GraduationCap className="h-4 w-4 text-indigo-500" />
              </div>
              <div className={`mt-2 font-mono text-3xl font-extrabold tabular-nums ${theme.textPrimary}`}>
                {kpis.cgpa_spread_min.toFixed(2)}–{kpis.cgpa_spread_max.toFixed(2)}
              </div>
              <div className={`mt-2 flex items-center justify-between text-xs ${theme.textMuted}`}>
                <span>
                  Campus Avg <b className={theme.textPrimary}>{kpis.avg_cgpa.toFixed(2)}</b> · Att{" "}
                  <b className={theme.textPrimary}>{kpis.avg_attendance_pct.toFixed(1)}%</b>
                </span>
                <span className={`inline-flex items-center gap-1 font-semibold ${theme.accentText}`}>
                  Chart <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => focusChartWithMetric("placement_rate_pct")}
              className={`group border-t-2 p-5 text-left ${theme.kpiTopBorders[2]} ${theme.surfaceCardInteractive}`}
            >
              <div className={`flex items-center justify-between text-xs font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span>Students Placed</span>
                <Briefcase className="h-4 w-4 text-emerald-500" />
              </div>
              <div className={`mt-2 font-mono text-3xl font-extrabold tabular-nums ${theme.textPrimary}`}>
                {kpis.overall_placement_rate_pct.toFixed(2)}%
              </div>
              <div className={`mt-2 flex items-center justify-between text-xs ${theme.textMuted}`}>
                <span>
                  <b className="text-emerald-500">{kpis.placed_students.toLocaleString()}</b> of{" "}
                  {kpis.placement_cycle_students.toLocaleString()} final-year
                </span>
                <span className={`inline-flex items-center gap-1 font-semibold ${theme.accentText}`}>
                  Chart <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => focusChartWithMetric("avg_accepted_ctc_lpa")}
              className={`group border-t-2 p-5 text-left ${theme.kpiTopBorders[3]} ${theme.surfaceCardInteractive}`}
            >
              <div className={`flex items-center justify-between text-xs font-bold uppercase tracking-wider ${theme.textMuted}`}>
                <span>Average Salary Package</span>
                <Award className="h-4 w-4 text-amber-500" />
              </div>
              <div className={`mt-2 font-mono text-3xl font-extrabold tabular-nums ${theme.textPrimary}`}>
                {kpis.avg_accepted_ctc_lpa.toFixed(2)} LPA
              </div>
              <div className={`mt-2 flex items-center justify-between text-xs ${theme.textMuted}`}>
                <span>
                  Top <b className="text-amber-500">{kpis.max_ctc_lpa.toFixed(2)}</b> · Mid{" "}
                  <b className={theme.textPrimary}>{kpis.median_accepted_ctc_lpa.toFixed(2)} LPA</b>
                </span>
                <span className={`inline-flex items-center gap-1 font-semibold ${theme.accentText}`}>
                  Chart <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>
          </div>

          <div
            ref={chartRef}
            className={`scroll-mt-24 rounded-2xl ${spotlight === "chart" ? "target-spotlight" : ""}`}
          >
            <CohortComparisonChart
              theme={theme}
              cohorts={bundle.cohorts}
              metric={activeChartMetric}
              onMetricChange={setActiveChartMetric}
              univAvgCgpa={kpis.avg_cgpa}
              univPlacementRate={kpis.overall_placement_rate_pct}
              univAvgCtc={kpis.avg_accepted_ctc_lpa}
            />
          </div>

          <DegreeSalarySection theme={theme} students={bundle.visual_students} />
        </section>

        {/* ACT 2: OUTLIERS & BAD DATA */}
        <section
          ref={triageRef}
          id="triage"
          className={`space-y-5 scroll-mt-24 rounded-2xl p-2 -m-2 ${
            spotlight === "triage" ? "target-spotlight" : ""
          }`}
        >
          <div>
            <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${theme.warningPill}`}>
              Step 2 · Outliers &amp; Bad Data
            </div>
            <h2 className={`mt-2 text-2xl font-extrabold tracking-tight ${theme.textPrimary}`}>
              How Bad Data Was Separated &amp; Standout Students Tracked
            </h2>
            <p className={`mt-1 max-w-3xl text-sm ${theme.textSecondary}`}>
              Broken entries (like impossible marks or missing IDs) are moved safely to a bad-data list so nothing is lost,
              while high achievers and students needing extra support stay easy to find.
            </p>
          </div>

          <OutlierTriageSection
            theme={theme}
            bundle={bundle}
            auditRef={auditRef}
            highlightAudit={spotlight === "audit"}
            onOpenDataTab={(tierFilter) => openDataTab(tierFilter ?? "ALL")}
          />
        </section>

        {/* ACT 3: WHAT-IF SIMULATOR */}
        <section ref={simulatorRef} id="simulator" className="space-y-5 scroll-mt-24 pb-10">
          <div>
            <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${theme.positivePill}`}>
              Step 3 · What-If Simulator
            </div>
            <h2 className={`mt-2 text-2xl font-extrabold tracking-tight ${theme.textPrimary}`}>
              Test How Attendance &amp; Backlogs Change Placement Odds
            </h2>
            <p className={`mt-1 max-w-3xl text-sm ${theme.textSecondary}`}>
              Try clearing backlogs, boosting attendance past 75–80%, or shifting CGPA to see how student placement chances
              and expected starting pay improve.
            </p>
          </div>

          <div
            ref={simulatorCardRef}
            className={`scroll-mt-24 rounded-2xl ${spotlight === "simulator" ? "target-spotlight" : ""}`}
          >
            <WhatIfSimulatorSection
              theme={theme}
              input={simInput}
              onChange={(next) => {
                setSimInput(next);
                setActiveLabel(null);
              }}
              mlSpec={bundle.ml_spec}
              presets={bundle.presets}
              activeLabel={activeLabel}
              onSelectPreset={(preset: SimulatorPreset) =>
                loadStudentIntoSimulator(preset.student, `${preset.student.student_id} · ${preset.student.department_code}`)
              }
            />
          </div>
        </section>
      </main>
      </div>
    </div>
  );
}

export default App;
