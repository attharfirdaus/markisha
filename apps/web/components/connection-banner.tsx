import { clock } from "../lib/format";
import type { Connection } from "../lib/status";
import { IconAlert } from "./icons";
import s from "./connection-banner.module.css";

const COPY: Record<Exclude<Connection, "live">, { title: string; body: string }> = {
  offline: {
    title: "Perangkat tidak terhubung ke internet.",
    body: "Angka slot akan disembunyikan jika belum diperbarui lebih dari 2 menit.",
  },
  lost: {
    title: "Data tidak diperbarui",
    body: "Slot ditampilkan sebagai “Data tidak tersedia” sampai koneksi pulih.",
  },
};

/** FE-PUB-03 page-level fallback. Renders nothing while live. */
export function ConnectionBanner({
  state,
  generatedAt,
  variant,
}: {
  state: Connection;
  generatedAt: string;
  variant: "public" | "kiosk";
}) {
  if (state === "live") return null;
  const copy = COPY[state];
  return (
    <div className={s.banner} data-variant={variant} role="status">
      <IconAlert className={s.icon} />
      <p>
        <strong>
          {copy.title}
          {state === "lost" && <span className="num"> sejak pukul {clock(generatedAt)} WIB.</span>}
        </strong>{" "}
        {copy.body}
      </p>
    </div>
  );
}
