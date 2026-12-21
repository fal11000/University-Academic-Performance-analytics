import { Palette } from "lucide-react";
import { THEME_LIST, type AppTheme, type ThemeId } from "../utils/themes";

interface ThemeSwitcherProps {
  theme: AppTheme;
  onChange: (id: ThemeId) => void;
}

export function ThemeSwitcher({ theme, onChange }: ThemeSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Choose page theme"
      className={`inline-flex items-center gap-1 rounded-xl p-1 ${theme.subCard}`}
    >
      <span
        aria-hidden="true"
        className={`hidden items-center pl-1.5 pr-0.5 sm:inline-flex ${theme.textMuted}`}
      >
        <Palette className="h-3.5 w-3.5" />
      </span>
      {THEME_LIST.map((item) => {
        const active = item.id === theme.id;
        return (
          <button
            key={item.id}
            type="button"
            title={item.label}
            onClick={() => onChange(item.id)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
              active ? theme.tabActive : theme.navLink
            }`}
          >
            <span
              className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
              style={{ backgroundColor: item.swatchColor }}
            />
            <span>{item.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
