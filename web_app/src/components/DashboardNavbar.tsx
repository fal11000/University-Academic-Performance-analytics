import { ArrowLeft, BarChart2, BookOpen, CheckCircle2, Database, GraduationCap, Table2 } from "lucide-react";
import type { DashboardSectionId, TopDestination } from "../utils/motion";
import type { AppTheme, ThemeId } from "../utils/themes";
import { ThemeSwitcher } from "./ThemeSwitcher";

interface DashboardNavbarProps {
  theme: AppTheme;
  activeView: "dashboard" | "visuals" | "data";
  delta: number;
  onChangeTheme: (id: ThemeId) => void;
  onBackToCover: () => void;
  onOpenAbout: () => void;
  onNavigate: (dest: TopDestination) => void;
  onInspectAudit: () => void;
}

export function DashboardNavbar({
  theme,
  activeView,
  delta,
  onChangeTheme,
  onBackToCover,
  onOpenAbout,
  onNavigate,
  onInspectAudit,
}: DashboardNavbarProps) {
  const navBtn = (dest: DashboardSectionId, label: string) => (
    <button
      type="button"
      onClick={() => onNavigate(dest)}
      className={`rounded-lg px-2.5 py-1.5 transition ${theme.navLink}`}
    >
      {label}
    </button>
  );

  return (
    <header className={`sticky top-0 z-30 ${theme.headerBar}`}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenAbout}
            title="Click to read About the Project"
            className="flex items-center gap-2.5 text-left transition hover:opacity-85"
          >
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${theme.primaryButton}`}>
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className={`text-sm font-extrabold tracking-tight ${theme.textPrimary}`}>
                Academic Performance Analytics
              </div>
              <div className={`flex items-center gap-1 text-[11px] ${theme.textMuted}`}>
                <Database className={`h-3 w-3 ${theme.accentText}`} />
                <span>Hadoop + Hive Cleaned Student Data</span>
              </div>
            </div>
          </button>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          <button
            type="button"
            onClick={onBackToCover}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition ${theme.secondaryButton}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Cover</span>
          </button>

          <button
            type="button"
            onClick={onOpenAbout}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition ${theme.navLink}`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>About Project</span>
          </button>

          {navBtn("brief", "Executive Summary")}
          {navBtn("triage", "Outliers & Bad Data")}
          {navBtn("simulator", "What-If Simulator")}

          <button
            type="button"
            onClick={() => onNavigate("visuals")}
            aria-current={activeView === "visuals" ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition ${
              activeView === "visuals" ? theme.navLinkActive : theme.navLink
            }`}
          >
            <BarChart2 className="h-3.5 w-3.5" />
            <span>Summarize by Visuals</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("data")}
            aria-current={activeView === "data" ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition ${
              activeView === "data" ? theme.navLinkActive : theme.navLink
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>Data</span>
          </button>

          <button
            type="button"
            onClick={onInspectAudit}
            title="Click to check raw vs. cleaned row counts"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition hover:opacity-90 ${theme.positivePill}`}
          >
            <CheckCircle2 className="h-3 w-3" />
            {delta === 0 ? "100% Verified" : "Check Rows"}
          </button>

          <ThemeSwitcher theme={theme} onChange={onChangeTheme} />
        </nav>
      </div>
    </header>
  );
}
