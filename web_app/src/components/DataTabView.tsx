import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Database, Filter, Play, Search, ShieldAlert } from "lucide-react";
import type { ExecutiveBundle, TriageStudentRow } from "../types";
import type { AppTheme } from "../utils/themes";

interface DataTabViewProps {
  theme: AppTheme;
  bundle: ExecutiveBundle;
  initialTierFilter?: string;
  filterRequestKey?: number;
  highlightTable?: boolean;
  onSelectForSimulator: (student: TriageStudentRow) => void;
  onBackToTriage?: () => void;
}

const TIER_LABELS: Record<string, string> = {
  CRITICAL_STRUGGLE_OUTLIER: "Needs Urgent Help",
  ELITE_STAR_AND_CTC: "Top Grades & Top Salary",
  ACADEMIC_STAR_OUTLIER: "Top Grades (9.2+ CGPA)",
  EXEMPLARY_ATTENDANCE_OUTLIER: "Great Attendance (96%+)",
  LOW_CTC_ENTRY_OUTLIER: "Starter Salary / Low Package",
  NORMAL: "Standard Profile",
};

const TIER_OPTIONS = [
  { id: "ALL", label: "All Highlighted Students" },
  { id: "UNMAPPED_SECTOR", label: "Missing Job Sector" },
  { id: "CRITICAL_STRUGGLE_OUTLIER", label: "Needs Urgent Help" },
  { id: "ELITE_STAR_AND_CTC", label: "Top Grades & 20+ LPA" },
  { id: "ACADEMIC_STAR_OUTLIER", label: "Top Grades (9.2+ CGPA)" },
  { id: "EXEMPLARY_ATTENDANCE_OUTLIER", label: "Great Attendance (96%+)" },
  { id: "LOW_CTC_ENTRY_OUTLIER", label: "Starter Salary (<= 4.4 LPA)" },
];

export function DataTabView({
  theme,
  bundle,
  initialTierFilter = "ALL",
  filterRequestKey = 0,
  highlightTable = false,
  onSelectForSimulator,
  onBackToTriage,
}: DataTabViewProps) {
  const [tierFilter, setTierFilter] = useState<string>(initialTierFilter);
  const [deptFilter, setDeptFilter] = useState<string>("ALL");
  const [progFilter, setProgFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [sortBy, setSortBy] = useState<"cgpa_asc" | "cgpa_desc" | "ctc_desc" | "att_asc">("cgpa_asc");
  const [limit, setLimit] = useState<number>(30);
  const tableCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTierFilter(initialTierFilter);
    setLimit(30);
  }, [initialTierFilter, filterRequestKey]);

  const departments = useMemo(
    () => ["ALL", ...Array.from(new Set(bundle.triage_students.map((s) => s.department_code))).sort()],
    [bundle.triage_students]
  );
  const programs = useMemo(
    () => ["ALL", ...Array.from(new Set(bundle.triage_students.map((s) => s.program_code))).sort()],
    [bundle.triage_students]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = bundle.triage_students.filter((st) => {
      if (tierFilter === "UNMAPPED_SECTOR") {
        if (st.accepted_industry !== "Unmapped / Pending Audit") return false;
      } else if (tierFilter !== "ALL" && st.outlier_tier !== tierFilter) {
        return false;
      }
      if (deptFilter !== "ALL" && st.department_code !== deptFilter) return false;
      if (progFilter !== "ALL" && st.program_code !== progFilter) return false;
      if (q) {
        const hay = `${st.student_id} ${st.full_name} ${st.department_code} ${st.risk_reasons} ${st.accepted_industry}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "cgpa_asc") return a.current_cgpa - b.current_cgpa;
      if (sortBy === "cgpa_desc") return b.current_cgpa - a.current_cgpa;
      if (sortBy === "ctc_desc") return b.accepted_ctc_lpa - a.accepted_ctc_lpa;
      return a.overall_attendance_pct - b.overall_attendance_pct;
    });
  }, [bundle.triage_students, tierFilter, deptFilter, progFilter, search, sortBy]);

  const { unmapped_sector_count } = bundle;

  const getTierStyle = (tier: string) => {
    if (tier === "CRITICAL_STRUGGLE_OUTLIER") return theme.dangerPill;
    if (tier === "ELITE_STAR_AND_CTC") return theme.positivePill;
    if (tier === "ACADEMIC_STAR_OUTLIER" || tier === "EXEMPLARY_ATTENDANCE_OUTLIER") return theme.infoPill;
    if (tier === "LOW_CTC_ENTRY_OUTLIER") return theme.warningPill;
    return theme.neutralPill;
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header Banner */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${theme.pillBadge}`}>
            <Database className="h-3.5 w-3.5" />
            <span>Student Records Explorer</span>
          </div>
          <h1 className={`mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl ${theme.textPrimary}`}>
            Top Performers, Struggling Students &amp; Sector Data
          </h1>
          <p className={`mt-1 max-w-3xl text-sm ${theme.textSecondary}`}>
            Inspect all{" "}
            <strong className={theme.textPrimary}>{bundle.triage_students.length.toLocaleString()}</strong>{" "}
            flagged, standout, and unmapped-sector student profiles cleanly, or click <strong>What-If</strong> on any row to test improvements in the simulator.
          </p>
        </div>

        {onBackToTriage && (
          <button
            type="button"
            onClick={onBackToTriage}
            className={`inline-flex h-9 items-center gap-1.5 self-start rounded-xl px-3.5 text-xs font-semibold transition sm:self-auto ${theme.secondaryButton}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Outliers &amp; Audit Summary</span>
          </button>
        )}
      </section>

      {/* Filterable Outlier & Student Data Table */}
      <div
        ref={tableCardRef}
        className={`scroll-mt-24 p-5 ${theme.surfaceCard} ${
          highlightTable ? "target-spotlight" : ""
        }`}
      >
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className={`h-5 w-5 ${theme.accentText}`} />
            <div>
              <h3 className={`text-base font-bold ${theme.textPrimary}`}>
                Top Performers, Struggling Students &amp; Sector Check
              </h3>
              <p className={`text-xs ${theme.textMuted}`}>
                Showing {Math.min(limit, filtered.length)} of {filtered.length.toLocaleString()} matching students
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className={`pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 ${theme.textMuted}`} />
              <input
                id="outlier-search"
                aria-label="Search student ID, name, or job sector"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, name, sector..."
                className={`w-52 py-1.5 pl-8 pr-3 text-xs ${theme.inputClass}`}
              />
            </div>

            <select
              id="outlier-dept"
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className={`px-2.5 py-1.5 text-xs ${theme.inputClass}`}
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d === "ALL" ? "All Branches" : d}
                </option>
              ))}
            </select>

            <select
              id="outlier-prog"
              aria-label="Filter by degree program"
              value={progFilter}
              onChange={(e) => setProgFilter(e.target.value)}
              className={`px-2.5 py-1.5 text-xs ${theme.inputClass}`}
            >
              {programs.map((p) => (
                <option key={p} value={p}>
                  {p === "ALL" ? "All Degrees" : p}
                </option>
              ))}
            </select>

            <select
              id="outlier-sort"
              aria-label="Sort student list"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className={`px-2.5 py-1.5 text-xs ${theme.inputClass}`}
            >
              <option value="cgpa_asc">Sort: Lowest CGPA</option>
              <option value="cgpa_desc">Sort: Highest CGPA</option>
              <option value="ctc_desc">Sort: Highest Salary</option>
              <option value="att_asc">Sort: Lowest Attendance</option>
            </select>
          </div>
        </div>

        {/* Tier Filter Pills */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <Filter className={`mr-1 h-3.5 w-3.5 ${theme.textMuted}`} />
          {TIER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTierFilter(opt.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                tierFilter === opt.id ? theme.tabActive : theme.tabInactive
              }`}
            >
              {opt.id === "UNMAPPED_SECTOR"
                ? `Missing Job Sector (${unmapped_sector_count})`
                : opt.label}
            </button>
          ))}
        </div>

        <div className={`overflow-x-auto rounded-xl border ${theme.isDark ? "border-slate-800" : "border-black/10"}`}>
          <table className="w-full text-left text-xs">
            <thead className={`text-[11px] uppercase tracking-wider ${theme.tableHead}`}>
              <tr>
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5">Branch</th>
                <th className="px-3 py-2.5 text-right">CGPA</th>
                <th className="px-3 py-2.5 text-right">Attendance</th>
                <th className="px-3 py-2.5 text-right">Backlogs</th>
                <th className="px-3 py-2.5">Job Sector / Status</th>
                <th className="px-3 py-2.5 text-right">Salary (LPA)</th>
                <th className="px-3 py-2.5">Group</th>
                <th className="px-3 py-2.5 text-right">Try What-If</th>
              </tr>
            </thead>
            <tbody className={theme.tableBody}>
              {filtered.slice(0, limit).map((st) => (
                <tr key={st.student_id} className={theme.tableRowHover}>
                  <td className="px-3 py-2.5">
                    <div className={`font-mono font-semibold ${theme.accentText}`}>{st.student_id}</div>
                    <div className={`text-[11px] ${theme.textMuted}`}>{st.full_name}</div>
                  </td>
                  <td className={`px-3 py-2.5 font-medium ${theme.textSecondary}`}>
                    {st.department_code} · <span className={theme.textMuted}>{st.program_code}</span>
                  </td>
                  <td className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${theme.textPrimary}`}>
                    {st.current_cgpa.toFixed(2)}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${theme.textSecondary}`}>
                    {st.overall_attendance_pct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    <span className={st.active_backlogs > 0 ? "font-bold text-rose-500" : theme.textMuted}>
                      {st.active_backlogs}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={
                        st.accepted_industry === "Unmapped / Pending Audit"
                          ? `rounded px-1.5 py-0.5 font-semibold ${theme.warningPill}`
                          : theme.textSecondary
                      }
                    >
                      {st.accepted_industry}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-500">
                    {st.placement_status === "PLACED" ? `${st.accepted_ctc_lpa.toFixed(2)}` : "—"}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${getTierStyle(st.outlier_tier)}`}>
                      {TIER_LABELS[st.outlier_tier] ?? st.outlier_tier}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectForSimulator(st)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${theme.infoPill} hover:opacity-90`}
                    >
                      <Play className="h-3 w-3" /> What-If
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtered.length > limit && (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setLimit((prev) => prev + 40)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${theme.secondaryButton}`}
            >
              Show 40 More ({filtered.length - limit} left)
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
