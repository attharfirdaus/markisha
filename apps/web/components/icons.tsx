import type { SVGProps } from "react";
import { STATUS, type LotStatus } from "../lib/status";

type IconProps = SVGProps<SVGSVGElement> & { size?: number | string };

const base = (size: number | string = 20): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
});

export const IconClock = ({ size, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const IconAlert = ({ size, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
);

export const IconCalendar = ({ size, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4M8 3v4M3 10h18" />
  </svg>
);

export const IconPin = ({ size, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);

export const IconTrend = ({ size, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M3 17l6-6 4 4 8-8" />
    <path d="M15 7h6v6" />
  </svg>
);

export const IconShield = ({ size, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const IconChevron = ({ size, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const ARROW_ROTATION: Record<string, number> = { lurus: 0, kanan: 90, balik: 180, kiri: 270 };

/** Arrow for a display direction; null when the free-text direction has no arrow mapping. */
export function DirectionArrow({ direction, size, ...p }: IconProps & { direction: string }) {
  const deg = ARROW_ROTATION[direction.trim().toLowerCase()];
  if (deg === undefined) return null;
  return (
    <svg {...base(size)} strokeWidth={2.5} style={{ transform: `rotate(${deg}deg)` }} {...p}>
      <path d="M12 20V4M5 11l7-7 7 7" />
    </svg>
  );
}

/**
 * Second, colour-independent cue for status (N-05, a11y "color not only"): five bars filled
 * up to the status level; a slashed circle when data is unavailable.
 */
export function StatusMeter({ status, size = 20, ...p }: IconProps & { status: LotStatus }) {
  const level = STATUS[status].level;
  if (level === 0) {
    return (
      <svg {...base(size)} {...p}>
        <circle cx="12" cy="12" r="9" />
        <path d="m5.6 5.6 12.8 12.8" />
      </svg>
    );
  }
  return (
    <svg {...base(size)} stroke="none" {...p}>
      {[0, 1, 2, 3, 4].map((i) => (
        <rect
          key={i}
          x={2 + i * 4.2}
          y={16 - i * 3}
          width="3"
          height={5 + i * 3}
          rx="1"
          fill="currentColor"
          opacity={i < level ? 1 : 0.28}
        />
      ))}
    </svg>
  );
}
