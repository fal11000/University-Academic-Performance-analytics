import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, ChevronDown, Layers, Terminal, Workflow, X } from "lucide-react";
import { prefersReducedMotion, runFlapTransition, type FlapDirection, type TopDestination } from "../utils/motion";
import type { AppTheme, ThemeId } from "../utils/themes";
import { ThemeSwitcher } from "./ThemeSwitcher";

const BIG_DATA_TAGLINES = [
  "Big Data that turns 1M+ campus rows into clear answers",
  "Hadoop + Hive ETL built so no student record gets lost",
  "Spotting attendance drops and backlogs before final exams",
  "Showing how daily attendance and grades shape placements",
];

const PIPELINE_POPOVER_STEPS = [
  {
    name: "HDFS",
    detail: "Holds all raw campus CSV files safely in distributed storage.",
  },
  {
    name: "MapReduce",
    detail: "Cleans messy text, fixes broken dates, and removes duplicates.",
  },
  {
    name: "Hive ORC",
    detail: "Organizes valid records and separates bad rows cleanly with zero data loss.",
  },
  {
    name: "Gold Marts",
    detail: "Pre-built summary tables that keep charts and predictions instant.",
  },
];

interface HeroCoverGateProps {
  theme: AppTheme;
  onChangeTheme: (id: ThemeId) => void;
  enterMode?: "initial" | "reverse";
  error: string | null;
  onEnterSection: (section?: TopDestination) => void;
  onOpenAbout: () => void;
}

export function HeroCoverGate({
  theme,
  onChangeTheme,
  enterMode = "initial",
  error,
  onEnterSection,
  onOpenAbout,
}: HeroCoverGateProps) {
  const [exitDir, setExitDir] = useState<FlapDirection | null>(null);
  const [flowOpen, setFlowOpen] = useState(false);
  const [taglineIdx, setTaglineIdx] = useState(0);
  const [charCount, setCharCount] = useState(() => (prefersReducedMotion() ? BIG_DATA_TAGLINES[0].length : 0));
  const [isErasing, setIsErasing] = useState(false);
  const flowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const currentPhrase = BIG_DATA_TAGLINES[taglineIdx];
    let delayMs = isErasing ? 24 : 46;

    if (!isErasing && charCount === currentPhrase.length) {
      delayMs = 1750;
    } else if (isErasing && charCount === 0) {
      delayMs = 260;
    }

    const timer = window.setTimeout(() => {
      if (!isErasing) {
        if (charCount < currentPhrase.length) {
          setCharCount((n) => n + 1);
        } else {
          setIsErasing(true);
        }
      } else if (charCount > 0) {
        setCharCount((n) => n - 1);
      } else {
        setIsErasing(false);
        setTaglineIdx((idx) => (idx + 1) % BIG_DATA_TAGLINES.length);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [charCount, isErasing, taglineIdx]);

  const activeTaglineText = BIG_DATA_TAGLINES[taglineIdx].slice(0, charCount);

  useEffect(() => {
    if (!flowOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (flowRef.current && !flowRef.current.contains(e.target as Node)) {
        setFlowOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFlowOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [flowOpen]);

  const flapOutForward = (callback: () => void) => {
    setFlowOpen(false);
    runFlapTransition(exitDir, "forward", setExitDir, callback);
  };

  const surfaceAnimClass = exitDir
    ? exitDir === "forward"
      ? "flap-exit-forward"
      : "flap-exit-reverse"
    : enterMode === "reverse"
      ? "flap-enter-reverse"
      : "";

  return (
    <div className={`flap-stage fixed inset-0 z-50 h-screen w-screen overflow-hidden ${theme.pageBg}`}>
      <div
        className={`flap-surface relative flex h-full w-full flex-col justify-between px-6 py-7 sm:px-12 sm:py-10 ${surfaceAnimClass}`}
      >
        {/* Ambient Theme Overlay & Subtle Grid */}
        <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${theme.coverOverlay}`} />
        <div
          aria-hidden="true"
          className={`${theme.gridClass} pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_82%)]`}
        />

        {/* Balanced Top Bar: Compact Pipeline Flow (left) + Theme Switcher (right) */}
        <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
          <div ref={flowRef} className="relative">
            <button
              type="button"
              onClick={() => setFlowOpen((prev) => !prev)}
              aria-expanded={flowOpen}
              aria-controls="pipeline-flow-popover"
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[11px] font-semibold transition ${theme.subCard} ${theme.textMuted} hover:opacity-90`}
            >
              <Workflow className={`h-3.5 w-3.5 ${theme.accentText}`} />
              <span className={theme.textSecondary}>Pipeline Flow</span>
              <ChevronDown
                className={`h-3 w-3 transition-transform duration-200 ${flowOpen ? "rotate-180" : ""}`}
              />
            </button>

            {flowOpen && (
              <div
                id="pipeline-flow-popover"
                role="dialog"
                aria-label="Pipeline Flow details"
                className={`popover-pop-in absolute left-0 top-10 z-30 w-80 p-4 sm:w-96 ${theme.surfaceCard}`}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5">
                  <div className={`font-mono text-[11px] font-bold tracking-tight ${theme.accentText}`}>
                    HDFS → MapReduce → Hive ORC → Gold Marts
                  </div>
                  <button
                    type="button"
                    onClick={() => setFlowOpen(false)}
                    aria-label="Close Pipeline Flow popover"
                    className={`rounded-md p-1 transition ${theme.navLink}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <ol className="space-y-2">
                  {PIPELINE_POPOVER_STEPS.map((step, idx) => (
                    <li key={step.name} className={`flex items-start gap-2.5 p-2.5 ${theme.subCard}`}>
                      <span className={`mt-0.5 font-mono text-[11px] font-bold ${theme.accentText}`}>
                        0{idx + 1}
                      </span>
                      <div className="text-xs leading-snug">
                        <div className={`font-bold ${theme.textPrimary}`}>{step.name}</div>
                        <div className={`mt-0.5 ${theme.textSecondary}`}>{step.detail}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          <ThemeSwitcher theme={theme} onChange={onChangeTheme} />
        </header>

        {/* Main Centered Hero Title & Buttons */}
        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col items-start justify-center py-6">
          <div className="flex min-h-[60px] items-center sm:min-h-[48px]">
            <div
              className={`inline-flex items-center gap-2.5 rounded-full px-5 py-2 font-mono text-sm font-bold tracking-tight sm:text-base ${theme.pillBadge}`}
            >
              <Terminal aria-hidden="true" className="h-4 w-4 shrink-0 sm:h-[18px] sm:w-[18px]" />
              <span className="sr-only">{BIG_DATA_TAGLINES[taglineIdx]}</span>
              <span aria-hidden="true">
                {activeTaglineText}
                <span className="typewriter-caret ml-1 inline-block h-[1.1em] w-[3px] -translate-y-[1px] align-middle bg-current" />
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => flapOutForward(onOpenAbout)}
            aria-label="University-Wide Academic Performance Analytics — Open About the Project"
            className="group mt-5 max-w-5xl text-left focus:outline-none"
          >
            <h1
              className={`text-4xl font-black leading-[1.04] tracking-[-0.035em] transition-opacity duration-200 group-hover:opacity-85 sm:text-6xl lg:text-[4.4rem] xl:text-[5.15rem] ${theme.textPrimary}`}
            >
              University-Wide Academic{" "}
              <span className={theme.heroAccentSpan}>Performance Analytics</span>
            </h1>
          </button>

          <p className={`mt-5 max-w-2xl text-base leading-relaxed sm:text-lg ${theme.textSecondary}`}>
            This project cleans and analyzes university student data using Hadoop and Hive to show how attendance,
            marks, and backlogs affect placements.
          </p>

          {error && (
            <div className={`mt-4 rounded-xl px-4 py-2.5 text-xs font-medium ${theme.dangerPill}`}>
              Note: Could not preload data ({error})
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <button
              type="button"
              onClick={() => flapOutForward(() => onEnterSection("brief"))}
              className={`group inline-flex h-12 items-center gap-2.5 rounded-2xl px-6 text-sm font-extrabold tracking-tight transition-all duration-200 hover:scale-[1.02] focus:outline-none active:scale-[0.99] sm:text-base ${theme.primaryButton}`}
            >
              <span>Enter Dashboard</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1 sm:h-5 sm:w-5" />
            </button>

            <button
              type="button"
              onClick={() => flapOutForward(onOpenAbout)}
              className={`inline-flex h-12 items-center gap-2 rounded-2xl px-6 text-sm font-bold transition hover:scale-[1.01] focus:outline-none sm:text-base ${theme.secondaryButton}`}
            >
              <BookOpen className="h-4 w-4" />
              <span>About the Project</span>
            </button>
          </div>
        </div>

        {/* Clickable Bottom Bar Quick-Jump Links */}
        <footer
          className={`relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-t pt-5 text-xs ${
            theme.isDark ? "border-slate-800/80" : "border-black/10"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className={`mr-1.5 inline-flex items-center gap-1.5 font-semibold ${theme.textMuted}`}>
              <Layers className={`h-3.5 w-3.5 ${theme.accentText}`} />
              <span>Jump straight inside:</span>
            </span>

            <button
              type="button"
              onClick={() => flapOutForward(() => onEnterSection("brief"))}
              className={`h-8 rounded-lg px-3 font-semibold transition ${theme.tabInactive}`}
            >
              Executive Summary
            </button>
            <button
              type="button"
              onClick={() => flapOutForward(() => onEnterSection("triage"))}
              className={`h-8 rounded-lg px-3 font-semibold transition ${theme.tabInactive}`}
            >
              Outliers &amp; Bad Data
            </button>
            <button
              type="button"
              onClick={() => flapOutForward(() => onEnterSection("data"))}
              className={`h-8 rounded-lg px-3 font-semibold transition ${theme.tabInactive}`}
            >
              Data
            </button>
            <button
              type="button"
              onClick={() => flapOutForward(() => onEnterSection("simulator"))}
              className={`h-8 rounded-lg px-3 font-semibold transition ${theme.tabInactive}`}
            >
              What-If Simulator
            </button>
            <button
              type="button"
              onClick={() => flapOutForward(() => onEnterSection("visuals"))}
              className={`h-8 rounded-lg px-3 font-semibold transition ${theme.tabInactive}`}
            >
              Summarize by Visuals
            </button>
          </div>

          <span className={`font-mono text-[11px] ${theme.textMuted}`}>
            Hadoop · Apache Hive · Placement Insights
          </span>
        </footer>
      </div>
    </div>
  );
}
