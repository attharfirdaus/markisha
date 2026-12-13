// Demo-only camera allowlist. These are the four lots with a committed clip, not production cameras.
export const DEMO_CAMERAS: Record<string, string> = {
  "aula-barat": "cam-aula-barat-b1",
  "aula-timur": "cam-aula-timur-b1",
  "labtek-5": "cam-labtek-5-b1",
  "labtek-8": "cam-labtek-8-b1",
};

export const DEMO_CAMERA_IDS = new Set(Object.values(DEMO_CAMERAS));

// Only Aula Barat has been calibrated from the painted parking lines. The other demo cards show
// the raw camera without a slot overlay until their bays are drawn.
export const CALIBRATED_DEMO_LOTS = new Set(["aula-barat"]);
