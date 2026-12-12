import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../../../lib/admin/auth";
import { getThresholds, listLots } from "../../../../lib/admin/store";
import { listEvents, phaseOf, type Phase } from "../../../../lib/events";
import { eventRange } from "../../../../lib/format";
import s from "../../admin.module.css";
import { Forbidden, PageHead } from "../../ui";

export const metadata: Metadata = { title: "Acara" };

const PHASE: Record<Phase, { label: string; tone?: string }> = {
  active: { label: "Berlangsung", tone: "active" },
  announced: { label: "Diumumkan", tone: "event" },
  scheduled: { label: "Terjadwal" },
  past: { label: "Selesai", tone: "past" },
};

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ disimpan?: string; dihapus?: string }> }) {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  const { disimpan, dihapus } = await searchParams;
  const [lots, t] = await Promise.all([listLots(), getThresholds()]);
  const name = new Map(lots.map((l) => [l.id, l.name]));
  const lotName = (id: string) => name.get(id) ?? id;
  const now = Date.now();
  const rows = (await listEvents()).map((e) => ({ e, phase: phaseOf(e, now, t.event_mode_lead_minutes) }));
  // Running and upcoming first (soonest on top), finished after (latest on top).
  const live = rows.filter((r) => r.phase !== "past");
  const past = rows.filter((r) => r.phase === "past").reverse();

  return (
    <>
      <PageHead
        eyebrow="Operasional"
        title="Acara"
        lead={`Pengumuman tayang H-${t.event_announce_days_before}. Pada hari H, kantong terdampak menjadi “Area acara” ${t.event_mode_lead_minutes / 60} jam sebelum mulai.`}
        actions={
          <Link href="/admin/acara/baru" className={s.btn}>
            Daftarkan acara
          </Link>
        }
        facts={[
          { label: "Berlangsung", value: rows.filter((r) => r.phase === "active").length },
          { label: "Diumumkan", value: rows.filter((r) => r.phase === "announced").length },
          { label: "Terjadwal", value: rows.filter((r) => r.phase === "scheduled").length },
          { label: "Selesai", value: past.length },
        ]}
      />

      {(disimpan || dihapus) && (
        <p className={s.success} role="status">
          {disimpan ? `Acara “${disimpan}” tersimpan. Web publik sudah memakainya.` : `Acara “${dihapus}” dihapus.`}
        </p>
      )}

      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">Acara</th>
              <th scope="col">Area acara</th>
              <th scope="col">Alternatif</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...live, ...past].map(({ e, phase }) => (
              <tr key={e.id}>
                <td>
                  <strong>{e.name}</strong>
                  <span className={`${s.cellSub} num`}>{eventRange(e.starts_at, e.ends_at)}</span>
                </td>
                <td>{e.affected_lot_ids.map(lotName).join(", ")}</td>
                <td>{e.alternatives.map((a) => ("lot_id" in a ? lotName(a.lot_id) : a.label)).join(", ") || "–"}</td>
                <td>
                  <span className={s.badge} data-tone={PHASE[phase].tone}>
                    {PHASE[phase].label}
                  </span>
                </td>
                <td>
                  <div className={s.rowActions}>
                    {phase === "past" && (
                      <Link href={`/admin/acara/${e.id}/laporan`} className={`${s.btn} ${s.btnSmall}`} aria-label={`Laporan ${e.name}`}>
                        Laporan
                      </Link>
                    )}
                    <Link href={`/admin/acara/${e.id}`} className={`${s.btnGhost} ${s.btnSmall}`} aria-label={`Ubah ${e.name}`}>
                      Ubah
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5}>Belum ada acara. Daftarkan acara kampus yang memakai lot parkir, misalnya wisuda.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
