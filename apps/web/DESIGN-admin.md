---
version: alpha
name: Sentry-design-analysis
source: https://getdesign.md/sentry/design-md
scope: dashboard (/admin, /admin/login), marked with data-design="sentry"

colors:
  primary: "#150f23"
  ink-deep: "#1f1633"
  on-primary: "#ffffff"
  accent-lime: "#c2ef4e"
  accent-violet: "#6a5fc1"
  accent-violet-deep: "#422082"
  accent-violet-mid: "#79628c"
  surface-canvas-light: "#ffffff"
  surface-night: "#150f23"
  surface-press-light: "#f0f0f0"
  hairline-violet: "#362d59"
  hairline-cool: "#cfcfdb"
  hairline-cloud: "#e5e7eb"
  on-dark-muted: "#bdb8c0"
  ring-focus: "#9dc1f5"

typography:
  display: "Sentry Display (proprietary), substituted by Archivo at 87.5% width, 700"
  ui: "Rubik, 16px/1.5 body, 30px/500 page title, 24px/500 section, 20px/600 card title"
  button-cap: "Rubik 14px/700, uppercase, 0.2px tracking"
  micro-cap: "Rubik 11px/600, uppercase, 0.25px tracking (table headers, nav groups, KPI labels)"
  code: "Monaco, Menlo, Ubuntu Mono"

rounded:
  xs: 4px    # badges, logo, lime keyword chip
  sm: 6px    # inputs
  md: 8px    # buttons, nav items
  xl: 12px   # cards, tables, KPI tiles
---

## Rules used here

- Ink-violet sidebar holds navigation only. Current page is the violet token chip (`#79628c`, white text).
- A top bar carries the breadcrumb (Markisha / group / page), the theme switch, the account and "Keluar".
- Light content canvas; cards, tables and KPI tiles are white with a 1px `hairline-cloud` border, flat.
- One filled primary button per action group: `primary` on light, white on dark. Button labels are uppercase.
- Lime appears once per view: the sidebar logo, or the keyword chip in the login headline.

## Project deviations

- Light muted text `#5f5873` (the kit only defines a muted colour for dark surfaces): 5.9:1 on `#f0f0f0`.
- Focus ring on light is solid `#3b82f6` (3.7:1) instead of the kit's 50% translucent blue, which fails 3:1.
- RB-05 status colours, notice, danger and success colours are unchanged; the kit has no semantic set.
- No mascots, starfield or squiggle divider: decoration for marketing pages, not an operations dashboard.
- Dark theme uses the kit's own dark polarity (night floor, ink-violet cards, violet hairlines).
