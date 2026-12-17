"""
Theme Engine & Custom UI Component Library for University Analytics Dashboard.

Provides 4 cohesive visual templates, dynamic CSS injection for dark/light MacBook
readability, styled hero/KPI HTML components, and unified Plotly chart theming.
"""

from __future__ import annotations

import html
from dataclasses import dataclass
from typing import Any

import plotly.graph_objects as go
import streamlit as st


@dataclass(frozen=True)
class DashboardTheme:
    """Cohesive visual palette and layout tokens for one dashboard template."""

    name: str
    is_dark: bool
    bg_gradient: str
    sidebar_bg: str
    card_bg: str
    card_border: str
    input_bg: str
    hero_gradient: str
    hero_text: str
    hero_subtext: str
    text_primary: str
    text_muted: str
    accent: str
    secondary: str
    positive: str
    warning: str
    danger: str
    info: str
    grid_color: str
    plotly_template: str
    palette: tuple[str, ...]
    heatmap_scale: list[list[Any]]
    shadow: str


THEMES: dict[str, DashboardTheme] = {
    "Executive Obsidian (Dark Glass)": DashboardTheme(
        name="Executive Obsidian (Dark Glass)",
        is_dark=True,
        bg_gradient="radial-gradient(circle at 10% 5%, #162544 0%, #0b1120 48%, #060913 100%)",
        sidebar_bg="linear-gradient(180deg, #0f172a 0%, #080d1a 100%)",
        card_bg="rgba(17, 25, 46, 0.78)",
        card_border="rgba(56, 189, 248, 0.24)",
        input_bg="rgba(30, 41, 59, 0.85)",
        hero_gradient="linear-gradient(135deg, rgba(14, 165, 233, 0.24) 0%, rgba(99, 102, 241, 0.26) 55%, rgba(16, 185, 129, 0.18) 100%)",
        hero_text="#f8fafc",
        hero_subtext="#cbd5e1",
        text_primary="#f1f5f9",
        text_muted="#94a3b8",
        accent="#38bdf8",
        secondary="#818cf8",
        positive="#10b981",
        warning="#f59e0b",
        danger="#f43f5e",
        info="#22d3ee",
        grid_color="rgba(148, 163, 184, 0.14)",
        plotly_template="plotly_dark",
        palette=("#38bdf8", "#818cf8", "#10b981", "#f59e0b", "#f43f5e", "#2dd4bf", "#a78bfa", "#fb923c"),
        heatmap_scale=[[0.0, "#1e293b"], [0.45, "#0284c7"], [1.0, "#10b981"]],
        shadow="0 10px 30px -10px rgba(2, 6, 23, 0.65)",
    ),
    "Academic Royal (Clean Light)": DashboardTheme(
        name="Academic Royal (Clean Light)",
        is_dark=False,
        bg_gradient="linear-gradient(180deg, #f8fafc 0%, #eef2f6 100%)",
        sidebar_bg="linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)",
        card_bg="#ffffff",
        card_border="rgba(30, 58, 138, 0.16)",
        input_bg="#f8fafc",
        hero_gradient="linear-gradient(135deg, #0f172a 0%, #1e3a8a 62%, #1d4ed8 100%)",
        hero_text="#ffffff",
        hero_subtext="#dbeafe",
        text_primary="#0f172a",
        text_muted="#475569",
        accent="#1e3a8a",
        secondary="#b45309",
        positive="#059669",
        warning="#d97706",
        danger="#dc2626",
        info="#0284c7",
        grid_color="rgba(15, 23, 42, 0.08)",
        plotly_template="plotly_white",
        palette=("#1e3a8a", "#d97706", "#0284c7", "#059669", "#dc2626", "#7c3aed", "#0f766e", "#475569"),
        heatmap_scale=[[0.0, "#eff6ff"], [0.5, "#3b82f6"], [1.0, "#1e3a8a"]],
        shadow="0 8px 24px -8px rgba(15, 23, 42, 0.10)",
    ),
    "Emerald Analytics (Modern Mint/Teal)": DashboardTheme(
        name="Emerald Analytics (Modern Mint/Teal)",
        is_dark=False,
        bg_gradient="radial-gradient(circle at 92% 8%, #d1fae5 0%, #f0fdfa 45%, #f8fafc 100%)",
        sidebar_bg="linear-gradient(180deg, #f0fdfa 0%, #e6fffa 100%)",
        card_bg="rgba(255, 255, 255, 0.92)",
        card_border="rgba(13, 148, 136, 0.22)",
        input_bg="#ffffff",
        hero_gradient="linear-gradient(135deg, #064e3b 0%, #0f766e 58%, #0d9488 100%)",
        hero_text="#ffffff",
        hero_subtext="#ccfbf1",
        text_primary="#0f2926",
        text_muted="#475569",
        accent="#0f766e",
        secondary="#f97316",
        positive="#10b981",
        warning="#d97706",
        danger="#e11d48",
        info="#0284c7",
        grid_color="rgba(15, 118, 110, 0.10)",
        plotly_template="plotly_white",
        palette=("#0f766e", "#f97316", "#0ea5e9", "#10b981", "#e11d48", "#8b5cf6", "#14b8a6", "#f59e0b"),
        heatmap_scale=[[0.0, "#ecfdf5"], [0.5, "#14b8a6"], [1.0, "#065f46"]],
        shadow="0 8px 24px -8px rgba(6, 78, 59, 0.12)",
    ),
    "Sunset Coral Studio (Warm Editorial)": DashboardTheme(
        name="Sunset Coral Studio (Warm Editorial)",
        is_dark=False,
        bg_gradient="linear-gradient(155deg, #fffaf5 0%, #fef2e8 52%, #fdf2f8 100%)",
        sidebar_bg="linear-gradient(180deg, #fff7ed 0%, #ffedd5 100%)",
        card_bg="rgba(255, 253, 250, 0.95)",
        card_border="rgba(194, 65, 12, 0.22)",
        input_bg="#ffffff",
        hero_gradient="linear-gradient(135deg, #7c2d12 0%, #c2410c 52%, #9d174d 100%)",
        hero_text="#fffaf5",
        hero_subtext="#fed7aa",
        text_primary="#291815",
        text_muted="#6b4f4b",
        accent="#c2410c",
        secondary="#9d174d",
        positive="#0d9488",
        warning="#d97706",
        danger="#be123c",
        info="#0284c7",
        grid_color="rgba(194, 65, 12, 0.10)",
        plotly_template="plotly_white",
        palette=("#c2410c", "#d97706", "#9d174d", "#0d9488", "#be123c", "#6366f1", "#ea580c", "#7e22ce"),
        heatmap_scale=[[0.0, "#fff7ed"], [0.5, "#f97316"], [1.0, "#9d174d"]],
        shadow="0 8px 24px -8px rgba(124, 45, 18, 0.12)",
    ),
}


def hex_to_rgba(hex_color: str, alpha: float) -> str:
    """Convert '#rrggbb' color strings into Plotly-compatible 'rgba(r, g, b, alpha)'."""
    clean = hex_color.strip().lstrip("#")
    if len(clean) != 6:
        return hex_color
    r, g, b = int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16)
    return f"rgba({r}, {g}, {b}, {alpha:.3f})"


def risk_color_map(theme: DashboardTheme) -> dict[str, str]:
    """Return risk tier -> hex color mapping harmonious with active theme."""
    return {
        "HIGH_RISK": theme.danger,
        "MEDIUM_RISK": theme.warning,
        "LOW_RISK": theme.info,
        "ON_TRACK": theme.positive,
    }


def inject_theme_css(theme: DashboardTheme) -> None:
    """Inject global CSS rules tailoring Streamlit containers, tabs, inputs, and custom cards."""
    pill_bg = "rgba(255, 255, 255, 0.14)" if theme.is_dark else "rgba(255, 255, 255, 0.16)"
    pill_border = "rgba(255, 255, 255, 0.24)"
    tab_bg = "rgba(255, 255, 255, 0.05)" if theme.is_dark else "rgba(15, 23, 42, 0.04)"
    tag_bg = "rgba(56, 189, 248, 0.18)" if theme.is_dark else theme.accent
    tag_text = "#e0f2fe" if theme.is_dark else "#ffffff"

    css = f"""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

[data-testid="stAppViewContainer"] {{
    background: {theme.bg_gradient};
    color: {theme.text_primary};
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}}

[data-testid="stHeader"] {{
    background: transparent !important;
}}

[data-testid="stMainBlockContainer"] {{
    padding-top: 1.5rem;
    padding-bottom: 2.5rem;
    max-width: 1480px;
}}

[data-testid="stSidebar"] {{
    background: {theme.sidebar_bg};
    border-right: 1px solid {theme.card_border};
}}

[data-testid="stSidebar"] h1,
[data-testid="stSidebar"] h2,
[data-testid="stSidebar"] h3,
[data-testid="stSidebar"] label,
[data-testid="stSidebar"] p,
[data-testid="stSidebar"] [data-testid="stMarkdownContainer"] {{
    color: {theme.text_primary};
}}

[data-testid="stSidebar"] [data-baseweb="tag"] span {{
    color: {tag_text} !important;
}}

[data-testid="stAppViewContainer"] h1,
[data-testid="stAppViewContainer"] h2,
[data-testid="stAppViewContainer"] h3,
[data-testid="stAppViewContainer"] h4,
[data-testid="stAppViewContainer"] [data-testid="stMarkdownContainer"] p,
[data-testid="stAppViewContainer"] label {{
    color: {theme.text_primary};
}}

[data-testid="stCaptionContainer"] p {{
    color: {theme.text_muted} !important;
}}

/* Sidebar inputs & multiselect tags */
[data-baseweb="select"] > div,
[data-baseweb="input"] > div,
[data-baseweb="textarea"] > div {{
    background-color: {theme.input_bg} !important;
    border-color: {theme.card_border} !important;
    color: {theme.text_primary} !important;
}}

[data-baseweb="tag"] {{
    background-color: {tag_bg} !important;
    color: {tag_text} !important;
    border-radius: 6px !important;
}}

[data-baseweb="tag"] span {{
    color: {tag_text} !important;
}}

/* Navigation tabs styled as elevated pills */
[data-testid="stTabs"] [role="tablist"] {{
    gap: 8px;
    background: {tab_bg};
    padding: 6px;
    border-radius: 14px;
    border: 1px solid {theme.card_border};
    margin-bottom: 1rem;
    flex-wrap: wrap;
}}

[data-testid="stTabs"] button[role="tab"] {{
    border-radius: 10px !important;
    padding: 8px 14px !important;
    font-weight: 600 !important;
    font-size: 0.90rem !important;
    color: {theme.text_muted} !important;
    border: none !important;
    background: transparent !important;
    transition: all 0.18s ease;
}}

[data-testid="stTabs"] button[role="tab"][aria-selected="true"] {{
    background: {theme.accent} !important;
    color: #ffffff !important;
    box-shadow: 0 4px 12px -2px rgba(0, 0, 0, 0.22);
}}

/* Expanders & native metrics */
[data-testid="stExpander"] {{
    background: {theme.card_bg};
    border: 1px solid {theme.card_border};
    border-radius: 12px;
    box-shadow: {theme.shadow};
}}

[data-testid="stMetric"] {{
    background: {theme.card_bg};
    border: 1px solid {theme.card_border};
    border-radius: 12px;
    padding: 0.75rem 0.9rem;
    box-shadow: {theme.shadow};
}}

[data-testid="stMetricLabel"] p {{
    color: {theme.text_muted} !important;
    font-size: 0.80rem !important;
    font-weight: 600 !important;
}}

[data-testid="stMetricValue"] {{
    color: {theme.text_primary} !important;
    font-size: clamp(1.15rem, 1.6vw, 1.55rem) !important;
}}

/* Hero Banner */
.ua-hero {{
    background: {theme.hero_gradient};
    border: 1px solid {theme.card_border};
    border-radius: 18px;
    padding: 1.35rem 1.6rem;
    margin-bottom: 1.15rem;
    box-shadow: {theme.shadow};
    backdrop-filter: blur(14px);
}}

.ua-hero-top {{
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 1rem;
}}

.ua-hero-title {{
    margin: 0;
    font-size: clamp(1.35rem, 2.1vw, 1.85rem);
    font-weight: 800;
    letter-spacing: -0.02em;
    color: {theme.hero_text};
    line-height: 1.2;
}}

.ua-hero-sub {{
    margin: 0.35rem 0 0 0;
    font-size: 0.92rem;
    color: {theme.hero_subtext};
    font-weight: 500;
}}

.ua-cohort-badge {{
    background: {pill_bg};
    border: 1px solid {pill_border};
    border-radius: 12px;
    padding: 0.55rem 0.9rem;
    color: {theme.hero_text};
    font-size: 0.84rem;
    font-weight: 600;
    white-space: nowrap;
}}

.ua-pill-row {{
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    margin-top: 0.95rem;
}}

.ua-pill {{
    background: {pill_bg};
    border: 1px solid {pill_border};
    color: {theme.hero_text};
    padding: 0.28rem 0.72rem;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 600;
}}

.ua-arrow {{
    color: {theme.hero_subtext};
    font-weight: 700;
    font-size: 0.85rem;
}}

/* Responsive Custom KPI Cards */
.ua-kpi-grid {{
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
    gap: 0.85rem;
    margin: 0.5rem 0 1.25rem 0;
}}

.ua-kpi-card {{
    background: {theme.card_bg};
    border: 1px solid {theme.card_border};
    border-top: 3px solid {theme.accent};
    border-radius: 14px;
    padding: 0.95rem 1.05rem;
    box-shadow: {theme.shadow};
    backdrop-filter: blur(12px);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-width: 0;
}}

.ua-kpi-head {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
    margin-bottom: 0.45rem;
}}

.ua-kpi-label {{
    font-size: 0.78rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: {theme.text_muted};
}}

.ua-kpi-icon {{
    font-size: 1.05rem;
    line-height: 1;
}}

.ua-kpi-value {{
    font-size: clamp(1.30rem, 1.8vw, 1.65rem);
    font-weight: 800;
    color: {theme.text_primary};
    line-height: 1.18;
    margin-bottom: 0.45rem;
    word-break: keep-all;
}}

.ua-kpi-delta {{
    display: inline-block;
    font-size: 0.76rem;
    font-weight: 600;
    padding: 0.20rem 0.55rem;
    border-radius: 999px;
    width: fit-content;
    max-width: 100%;
    white-space: normal;
}}

/* Section Callouts & Partition Cards */
.ua-callout-grid {{
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.85rem;
    margin: 0.4rem 0 1rem 0;
}}

.ua-callout {{
    background: {theme.card_bg};
    border: 1px solid {theme.card_border};
    border-left: 4px solid {theme.accent};
    border-radius: 12px;
    padding: 0.85rem 1rem;
    box-shadow: {theme.shadow};
}}

.ua-callout-title {{
    font-size: 0.78rem;
    font-weight: 700;
    color: {theme.text_muted};
    text-transform: uppercase;
    letter-spacing: 0.03em;
}}

.ua-callout-val {{
    font-size: 1.35rem;
    font-weight: 800;
    color: {theme.text_primary};
    margin: 0.22rem 0;
}}

.ua-callout-desc {{
    font-size: 0.80rem;
    color: {theme.text_muted};
    line-height: 1.35;
}}

/* Download button styling */
[data-testid="stDownloadButton"] button,
.stButton button {{
    background: {theme.accent};
    color: #ffffff !important;
    border: none;
    border-radius: 10px;
    font-weight: 600;
}}
</style>
"""
    st.markdown(css.strip(), unsafe_allow_html=True)


def render_hero_banner(
    theme: DashboardTheme,
    filtered_students: int,
    total_students: int,
    raw_rows: int,
    depts_selected: int,
    batches_selected: int,
) -> None:
    """Render styled HTML hero header with architecture pills and cohort summary."""
    raw_millions = f"{raw_rows / 1_000_000:.2f}M+" if raw_rows >= 1_000_000 else f"{raw_rows:,}"
    html_block = f"""
<div class="ua-hero">
<div class="ua-hero-top">
<div>
<h1 class="ua-hero-title">🎓 University-Wide Academic Performance Analytics</h1>
<p class="ua-hero-sub">End-to-End Big Data Lakehouse, Student Risk Intelligence &amp; Placement Decision Studio</p>
</div>
<div class="ua-cohort-badge">
Active Cohort: <strong>{filtered_students:,}</strong> / {total_students:,} Students &nbsp;|&nbsp; {depts_selected} Depts &middot; {batches_selected} Batches
</div>
</div>
<div class="ua-pill-row">
<span class="ua-pill">📦 HDFS {html.escape(raw_millions)} Rows</span>
<span class="ua-arrow">&rarr;</span>
<span class="ua-pill">⚙️ MapReduce Streaming ETL</span>
<span class="ua-arrow">&rarr;</span>
<span class="ua-pill">🗄️ Hive 4 ORC Warehouse</span>
<span class="ua-arrow">&rarr;</span>
<span class="ua-pill">🤖 ML Placement &amp; CTC Predictor</span>
<span class="ua-pill" style="margin-left:auto;">🎨 {html.escape(theme.name)}</span>
</div>
</div>
"""
    st.markdown(html_block.strip(), unsafe_allow_html=True)


def render_kpi_grid(cards: list[dict[str, str]], theme: DashboardTheme) -> None:
    """Render responsive HTML/CSS KPI cards with tone-aware accent and delta pills."""
    tone_colors = {
        "accent": theme.accent,
        "secondary": theme.secondary,
        "positive": theme.positive,
        "warning": theme.warning,
        "danger": theme.danger,
        "info": theme.info,
    }
    card_fragments: list[str] = []
    for card in cards:
        tone = tone_colors.get(card.get("tone", "accent"), theme.accent)
        delta_tone = tone_colors.get(card.get("delta_tone", card.get("tone", "accent")), tone)
        pill_bg = f"{delta_tone}22"
        label = html.escape(card["label"])
        value = html.escape(card["value"])
        icon = html.escape(card.get("icon", "📊"))
        delta = html.escape(card.get("delta", ""))
        delta_html = (
            f'<span class="ua-kpi-delta" style="background:{pill_bg};color:{delta_tone};border:1px solid {delta_tone}44;">{delta}</span>'
            if delta
            else ""
        )
        card_fragments.append(
            f'<div class="ua-kpi-card" style="border-top-color:{tone};">'
            f'<div class="ua-kpi-head"><span class="ua-kpi-label">{label}</span><span class="ua-kpi-icon">{icon}</span></div>'
            f'<div class="ua-kpi-value">{value}</div>'
            f"{delta_html}"
            f"</div>"
        )
    grid_html = f'<div class="ua-kpi-grid">{"".join(card_fragments)}</div>'
    st.markdown(grid_html, unsafe_allow_html=True)


def render_callout_cards(items: list[dict[str, str]], theme: DashboardTheme) -> None:
    """Render horizontal insight/partition health callout cards."""
    tone_colors = {
        "accent": theme.accent,
        "secondary": theme.secondary,
        "positive": theme.positive,
        "warning": theme.warning,
        "danger": theme.danger,
        "info": theme.info,
    }
    fragments: list[str] = []
    for item in items:
        border_col = tone_colors.get(item.get("tone", "accent"), theme.accent)
        title = html.escape(item["title"])
        val = html.escape(item["value"])
        desc = html.escape(item["desc"])
        fragments.append(
            f'<div class="ua-callout" style="border-left-color:{border_col};">'
            f'<div class="ua-callout-title">{title}</div>'
            f'<div class="ua-callout-val">{val}</div>'
            f'<div class="ua-callout-desc">{desc}</div>'
            f"</div>"
        )
    st.markdown(f'<div class="ua-callout-grid">{"".join(fragments)}</div>', unsafe_allow_html=True)


def style_plotly_fig(
    fig: go.Figure,
    theme: DashboardTheme,
    *,
    title: str | None = None,
    height: int = 400,
    show_legend: bool = True,
) -> go.Figure:
    """Apply active theme surface colors, grids, typography, and hover styling to Plotly figure."""
    layout_kwargs: dict[str, Any] = {
        "template": theme.plotly_template,
        "paper_bgcolor": "rgba(0,0,0,0)",
        "plot_bgcolor": "rgba(0,0,0,0)",
        "colorway": list(theme.palette),
        "font": {
            "family": "Inter, -apple-system, BlinkMacSystemFont, sans-serif",
            "color": theme.text_primary,
            "size": 12,
        },
        "height": height,
        "margin": dict(l=36, r=24, t=58, b=38),
        "showlegend": show_legend,
        "legend": dict(
            bgcolor="rgba(0,0,0,0)",
            font=dict(color=theme.text_primary, size=11),
        ),
        "hoverlabel": dict(
            bgcolor=theme.input_bg if theme.is_dark else "#0f172a",
            font_color="#f8fafc",
            bordercolor=theme.accent,
        ),
    }
    if title is not None:
        layout_kwargs["title"] = {
            "text": title,
            "font": dict(size=15, color=theme.text_primary),
            "x": 0.01,
        }
    fig.update_layout(**layout_kwargs)
    fig.update_xaxes(gridcolor=theme.grid_color, zerolinecolor=theme.grid_color, tickfont=dict(color=theme.text_muted))
    fig.update_yaxes(gridcolor=theme.grid_color, zerolinecolor=theme.grid_color, tickfont=dict(color=theme.text_muted))
    return fig
