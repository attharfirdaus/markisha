import type { Thresholds } from "./types.ts";

/** PRD §6 defaults. Configuration, not constants: the dashboard may change them later. */
export const DEFAULT_THRESHOLDS: Thresholds = {
  slot_overlap_threshold: 0.5,
  slot_debounce_seconds: 10,
  violation_minutes: 3,
  stale_after_seconds: 120,
  event_warning_pct: 90,
  event_warning_cooldown_minutes: 15,
  event_announce_days_before: 3,
  event_mode_lead_minutes: 120,
  review_period_days: 28,
  camera_heartbeat_seconds: 15,
};
