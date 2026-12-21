import type { RefObject } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import type { ExecutiveBundle, SectorSummaryRow } from "../types";
import type { AppTheme } from "../utils/themes";

interface OutlierTriageSectionProps {
  theme: AppTheme;
  bundle: ExecutiveBundle;
  auditRef?: RefObject<HTMLDivElement>;
  highlightAudit?: boolean;
  onOpenDataTab: (tierFilter?: string) => void;
}

const RULE_LABELS: Record<string, string> = {
  DQ_ORPHAN_FK: "Unknown Student / Course ID",
  DQ_DUPLICATE_KEY: "Duplicate Record",
  DQ_MISSING_REQUIRED: "Missing Required Info",
  DQ_OUT_OF_RANGE: "Impossible Number (e.g. >100% or <0)",
  DQ_INVALID_DATE: "Broken Date Format",
};

export function OutlierTriageSection({
  theme,
  bundle,
  auditRef,
  highlightAudit = false,
  onOpenDataTab,
}: OutlierTriageSectionProps) {
  const { audit, sectors, unmapped_sector_count, triage_students } = bundle;

  return (
    <div className="space-y-5">
      {/* Data Cleaning Check + Missing Sector Cleanup Cards */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div
          ref={auditRef}
          className={`scroll-mt-24 p-5 lg:col-span-7 ${theme.auditBanner} ${
            highlightAudit ? "target-spotlight" : ""
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              <div>
                <h3 className={`text-sm font-bold ${theme.textPrimary}`}>
                  Data Cleaning Check (Last Run: {audit.ingestion_date})
                </h3>
                <p className={`text-xs ${theme.textSecondary}`}>
                  Every raw row is counted—nothing gets silently dropped or lost
                </p>
              </div>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-bold ${theme.positivePill}`}>
              {audit.all_reconciled ? "100% Rows Accounted For" : "Audit Check Needed"}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 font-mono">
            <div className={`p-3 ${theme.subCard}`}>
              <div className={`text-[11px] font-sans font-semibold ${theme.textMuted}`}>Raw Campus Files</div>
              <div className={`mt-1 text-lg font-bold tabular-nums ${theme.textPrimary}`}>
                {audit.tot_raw.toLocaleString()}
              </div>
            </div>
            <div className={`p-3 ${theme.subCard}`}>
              <div className={`text-[11px] font-sans font-semibold ${theme.textMuted}`}>Clean &amp; Ready</div>
              <div className={`mt-1 text-lg font-bold tabular-nums ${theme.accentText}`}>
                {audit.tot_curated.toLocaleString()}
              </div>
            </div>
            <div className={`p-3 ${theme.subCard}`}>
              <div className={`text-[11px] font-sans font-semibold ${theme.textMuted}`}>Bad Data Set Aside</div>
              <div className="mt-1 text-lg font-bold text-rose-500 tabular-nums">
                {audit.tot_quarantined.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {audit.quarantine_by_rule.map((rule) => (
                <span
                  key={rule.rule_code}
                  className={`rounded-lg px-2.5 py-1 text-[11px] ${theme.subCard}`}
                >
                  <span className={`font-semibold ${theme.textSecondary}`}>
                    {RULE_LABELS[rule.rule_code] ?? rule.rule_code}:
                  </span>{" "}
                  <span className={`font-mono font-bold ${theme.textPrimary}`}>{rule.count.toLocaleString()}</span>
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onOpenDataTab("ALL")}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${theme.infoPill} hover:opacity-90`}
            >
              <span>Browse {triage_students.length.toLocaleString()} Student Records</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className={`p-5 lg:col-span-5 ${theme.sectorBanner}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              <h3 className={`text-sm font-bold ${theme.textPrimary}`}>Missing Job Sector Cleanup</h3>
            </div>
            <button
              type="button"
              onClick={() => onOpenDataTab("UNMAPPED_SECTOR")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${theme.warningPill} hover:opacity-90`}
            >
              <span>Show {unmapped_sector_count} Students</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <p className={`mt-2 text-xs leading-relaxed ${theme.textSecondary}`}>
            <strong className={theme.textPrimary}>{unmapped_sector_count}</strong> placed students had no company sector
            in the original file. Instead of showing broken blanks or errors, we label them{" "}
            <strong className={theme.textPrimary}>&quot;Unmapped / Pending Audit&quot;</strong> so placement teams can fix them.
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {sectors.map((sec: SectorSummaryRow) => (
              <button
                key={sec.industry_sector}
                type="button"
                onClick={() => {
                  if (sec.industry_sector === "Unmapped / Pending Audit") {
                    onOpenDataTab("UNMAPPED_SECTOR");
                  }
                }}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  sec.industry_sector === "Unmapped / Pending Audit"
                    ? `${theme.warningPill} cursor-pointer`
                    : theme.neutralPill
                }`}
              >
                {sec.industry_sector}: <b>{sec.placed_students.toLocaleString()}</b> ({sec.avg_ctc_lpa.toFixed(1)} LPA)
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
