import { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Database,
  FileSearch,
  GitBranch,
  Lightbulb,
  Palette,
  ShieldCheck,
  Sliders,
  TrendingUp,
  UserCheck,
} from "lucide-react";
import { runFlapTransition, type FlapDirection, type TopDestination } from "../utils/motion";
import type { AppTheme, ThemeId } from "../utils/themes";
import { ThemeSwitcher } from "./ThemeSwitcher";

export type { TopDestination };

interface AboutProjectViewProps {
  theme: AppTheme;
  enterDirection?: FlapDirection;
  onChangeTheme: (id: ThemeId) => void;
  onBackToCover: () => void;
  onOpenSection: (section: TopDestination) => void;
}

const PROBLEM_POINTS = [
  {
    title: "Late warnings:",
    detail:
      "Students and teachers often notice low attendance or falling marks only after exams, when fixing backlogs or CGPA is much harder.",
  },
  {
    title: "Unclear career expectations:",
    detail:
      "Students do not always know how their branch, CGPA, attendance, and backlogs realistically affect job offers.",
  },
  {
    title: "Blind spots across departments:",
    detail:
      "Placement teams and leaders struggle to see which courses or student groups need extra coaching before hiring season starts.",
  },
  {
    title: "Disconnected guidance:",
    detail: "Academic support and career planning rarely work together in one place.",
  },
];

const PIPELINE_STEPS = [
  {
    step: "1. Load Files",
    desc: "Bring messy student, attendance, marks, and placement files into Hadoop storage.",
  },
  {
    step: "2. Clean Safely",
    desc: "Fix typos, standardize formatting, and move broken rows into a separate quarantine list.",
  },
  {
    step: "3. Check Totals",
    desc: "Match every single input row so clean rows + bad rows equal the exact start count.",
  },
  {
    step: "4. Show Insights",
    desc: "Build fast summaries and power the interactive charts, student watchlist, and simulator.",
  },
];

export function AboutProjectView({
  theme,
  enterDirection = "forward",
  onChangeTheme,
  onBackToCover,
  onOpenSection,
}: AboutProjectViewProps) {
  const [exitDir, setExitDir] = useState<FlapDirection | null>(null);

  const goCover = () => runFlapTransition(exitDir, "reverse", setExitDir, onBackToCover);
  const goSection = (sec: TopDestination) =>
    runFlapTransition(exitDir, "forward", setExitDir, () => onOpenSection(sec));

  const features = [
    {
      title: "Full-Screen Entry & Themes",
      desc: "Opens with a big title screen, theme switcher (4 visual styles), and clickable navigation so anyone can explore easily.",
      icon: Palette,
      pill: theme.infoPill,
      actionLabel: "Back to Cover",
      onClick: goCover,
    },
    {
      title: "Executive Summary",
      desc: "Shows the big picture at a glance—total students (9,030), CGPA spread (6.91–8.30), placement rate (62.26%), and salary range (11.40 LPA average, up to 27.91 LPA).",
      icon: BarChart3,
      pill: theme.infoPill,
      actionLabel: "Open Executive Summary",
      onClick: () => goSection("brief"),
    },
    {
      title: "Branch & Program Comparison",
      desc: "Lets you compare B.Tech and M.Tech departments side by side on CGPA, backlogs, attendance, and placements.",
      icon: GitBranch,
      pill: theme.positivePill,
      actionLabel: "Compare Branches",
      onClick: () => goSection("chart"),
    },
    {
      title: "Attendance & Marks Insights",
      desc: "Shows how regular class attendance connects with higher marks, CGPA, and better placement chances.",
      icon: TrendingUp,
      pill: theme.positivePill,
      actionLabel: "View Insights",
      onClick: () => goSection("chart"),
    },
    {
      title: "At-Risk Student Watchlist",
      desc: "Highlights students with low attendance or active backlogs early so teachers can step in before final exams.",
      icon: UserCheck,
      pill: theme.dangerPill,
      actionLabel: "Check Watchlist",
      onClick: () => goSection("watchlist"),
    },
    {
      title: "Course Difficulty Check",
      desc: "Points out tough subjects and labs with higher backlog rates so departments can improve support.",
      icon: BookOpen,
      pill: theme.warningPill,
      actionLabel: "See Department Spread",
      onClick: () => goSection("chart"),
    },
    {
      title: "Outlier & Data Safety Audit",
      desc: "Separates unusual or incomplete entries (and clearly labels unmapped sectors) while keeping row counts completely balanced so trust stays high.",
      icon: FileSearch,
      pill: theme.warningPill,
      actionLabel: "Open Audit & Outliers",
      onClick: () => goSection("audit"),
    },
    {
      title: "What-If Simulator",
      desc: "Lets you move sliders for attendance, CGPA, and backlogs to see how those changes can shift risk and placement chances.",
      icon: Sliders,
      pill: theme.infoPill,
      actionLabel: "Try Simulator",
      onClick: () => goSection("simulator"),
    },
  ];

  const surfaceAnimClass = exitDir
    ? exitDir === "forward"
      ? "flap-exit-forward"
      : "flap-exit-reverse"
    : enterDirection === "reverse"
      ? "flap-enter-reverse"
      : "flap-enter-forward";

  return (
    <div className={`flap-stage min-h-screen ${theme.pageBg}`}>
      <div className={`flap-surface min-h-screen ${surfaceAnimClass}`}>
      {/* Sticky Top Bar */}
      <header className={`sticky top-0 z-30 ${theme.headerBar}`}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={goCover}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${theme.secondaryButton}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Cover</span>
            </button>
            <span className={`hidden text-sm font-bold sm:inline ${theme.textPrimary}`}>
              About the Project
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeSwitcher theme={theme} onChange={onChangeTheme} />
            <button
              type="button"
              onClick={() => goSection("brief")}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition ${theme.primaryButton}`}
            >
              <span>Enter Dashboard</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        {/* Page Heading */}
        <section className="space-y-3">
          <div className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-bold ${theme.pillBadge}`}>
            <Lightbulb className="h-3.5 w-3.5" />
            <span>About the Project — Plain &amp; Simple</span>
          </div>
          <h1 className={`text-3xl font-extrabold tracking-tight sm:text-4xl ${theme.textPrimary}`}>
            University-Wide Academic Performance Analytics
          </h1>
          <p className={`max-w-3xl text-base leading-relaxed ${theme.textSecondary}`}>
            A straightforward guide to why this project exists, what every screen helps you do, and how messy campus
            records become trustworthy insights.
          </p>
        </section>

        {/* Section 1: The Problem (From Scratch — Real Campus Life) */}
        <section className={`p-6 sm:p-7 ${theme.surfaceCard}`}>
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${theme.dangerPill}`}>
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className={`text-xl font-extrabold ${theme.textPrimary}`}>The Problem</h2>
              <p className={`text-xs font-medium ${theme.textMuted}`}>What happens on real campuses today</p>
            </div>
          </div>

          <p className={`mt-4 text-sm leading-relaxed sm:text-base ${theme.textSecondary}`}>
            In most universities, important decisions about students and placements happen too late because everyone
            only sees small pieces of the picture.
          </p>

          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {PROBLEM_POINTS.map((item) => (
              <li key={item.title} className={`flex items-start gap-2.5 p-4 ${theme.subCard}`}>
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                <div className={`text-sm leading-relaxed ${theme.textSecondary}`}>
                  <strong className={theme.textPrimary}>{item.title}</strong> {item.detail}
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Section 2: Our Solution & Every Feature Included */}
        <section className="space-y-5">
          <div className={`p-6 sm:p-7 ${theme.surfaceCard}`}>
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${theme.positivePill}`}>
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className={`text-xl font-extrabold ${theme.textPrimary}`}>
                  Our Solution &amp; What This Website Does
                </h2>
                <p className={`text-xs font-medium ${theme.textMuted}`}>
                  Click any feature card below to try it inside the app
                </p>
              </div>
            </div>

            <p className={`mt-4 text-sm leading-relaxed sm:text-base ${theme.textSecondary}`}>
              This website brings student attendance, marks, backlogs, and placement outcomes together into one simple,
              interactive place—backed by a reliable Hadoop and Hive pipeline so no student record is lost.
            </p>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {features.map((feat) => {
                const Icon = feat.icon;
                return (
                  <button
                    key={feat.title}
                    type="button"
                    onClick={feat.onClick}
                    className={`group flex flex-col justify-between p-5 text-left ${theme.surfaceCardInteractive}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${feat.pill}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className={`inline-flex items-center gap-1 text-xs font-bold ${theme.accentText}`}>
                          <span>{feat.actionLabel}</span>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                        </span>
                      </div>
                      <h3 className={`mt-3 text-base font-bold ${theme.textPrimary}`}>{feat.title}</h3>
                      <p className={`mt-1.5 text-sm leading-relaxed ${theme.textSecondary}`}>{feat.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 3: Simple 4-Step Pipeline Strip at the Bottom */}
        <section className={`p-6 ${theme.surfaceCard}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className={`h-4 w-4 ${theme.accentText}`} />
              <h2 className={`text-base font-bold ${theme.textPrimary}`}>
                How the Data Pipeline Works (4 Simple Steps)
              </h2>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${theme.positivePill}`}>
              <ShieldCheck className="h-3.5 w-3.5" />
              Zero Lost Rows
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map((item, idx) => (
              <div key={item.step} className={`relative p-4 ${theme.subCard}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-extrabold ${theme.accentText}`}>{item.step}</span>
                  {idx < PIPELINE_STEPS.length - 1 && (
                    <ArrowRight className={`hidden h-3.5 w-3.5 lg:block ${theme.textMuted}`} />
                  )}
                </div>
                <p className={`mt-1.5 text-xs leading-relaxed ${theme.textSecondary}`}>{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={goCover}
            className={`inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold transition ${theme.secondaryButton}`}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Cover</span>
          </button>

          <button
            type="button"
            onClick={() => goSection("brief")}
            className={`inline-flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-extrabold transition ${theme.primaryButton}`}
          >
            <Award className="h-4 w-4" />
            <span>Enter Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </main>
      </div>
    </div>
  );
}
