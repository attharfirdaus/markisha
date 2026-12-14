// Demo-only camera allowlist. These are the four lots with a committed clip, not production cameras.
export const DEMO_CAMERAS: Record<string, string> = {
  "aula-barat": "cam-aula-barat-b1",
  "aula-timur": "cam-aula-timur-b1",
  "labtek-5": "cam-labtek-5-b1",
  "labtek-8": "cam-labtek-8-b1",
};

export const DEMO_CAMERA_IDS = new Set(Object.values(DEMO_CAMERAS));

// All four demo lots have slot polygons drawn in the dashboard, so each card can open its camera.
// Aula Barat is the painted-bay reference; the other blocks are hand-drawn approximations.
export const CALIBRATED_DEMO_LOTS = new Set(["aula-barat", "aula-timur", "labtek-5", "labtek-8"]);
