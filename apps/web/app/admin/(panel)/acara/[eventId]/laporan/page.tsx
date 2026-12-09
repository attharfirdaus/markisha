import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventReport } from "../../../../../../lib/admin/analytics";
import { requireUser } from "../../../../../../lib/admin/auth";
import { getThresholds, listLots } from "../../../../../../lib/admin/store";
import { getEvent } from "../../../../../../lib/events";
import { clock, duration, eventRange, longDate } from "../../../../../../lib/format";
import s from "../../../../admin.module.css";
import { Forbidden } from "../../../../ui";
import { PrintButton } from "../../print-button";

export const metadata: Metadata = { title: "Laporan acara" };

const minutes = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 60_000);
const beforeStart = (at: string, start: string) => {
  const m = minutes(at, start);
  return m > 0 ? `${m} menit sebelum mulai` : m < 0 ? `${-m} menit setelah mulai` : "saat mulai";
};

export default async function EventReportPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  const { eventId } = await params;
  const event = await getEvent(eventId);
  if (!event) notFound();
  const [lots, t] = await Promise.all([listLots(), getThresholds()]);
  const name = new Map(lots.map((l) => [l.id, l.name]));
  const lotName = (id: string) => name.get(id) ?? id;
  const r = await eventReport(event);

  const head = (
    <div className={s.pageHead}>
      <div>
        <p className={s.crumb}>
          <Link href="/admin/acara">Mode Acara</Link> / {event.name}
        </p>
        <h1 className={s.h1}>Laporan acara: {event.name}</h1>
        <p className={`${s.lead} num`}>{eventRange(event.starts_at, event.ends_at)}</p>
      </div>
      {r.ok && <PrintButton />}
    </div>
  );

  // Contract: 409 until the event has ended.
  if (!r.ok)
    return (
      <>
        {head}
        <p className={s.alert} role="status">
          Laporan tersedia setelah acara selesai, yaitu {longDate(event.ends_at)} pukul {clock(event.ends_at)} WIB.
        </p>
      </>
    );

  const report = r.data;
  const full = report.pockets.filter((p) => p.full_at !== null).length;
  const altAvg = report.alternatives.length
    ? Math.round(report.alternatives.reduce((n, a) => n + (a.avg_occupancy_pct ?? 0), 0) / report.alternatives.length)
    : null;

  return (
    <>
      {head}
      <p className={s.hint}>
        Dibuat {longDate(report.generated_at)} pukul {clock(report.generated_at)} WIB · ambang peringatan dini {t.event_warning_pct}% · oleh{" "}
        {user.username}
      </p>

      <div className={s.kpis}>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Kantong penuh</span>
          <strong className={`${s.kpiValue} num`}>
            {full} / {report.pockets.length}
          </strong>
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Peringatan dini terkirim</span>
          <strong className={`${s.kpiValue} num`}>{report.early_warnings.count}</strong>
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Median diterima petugas gerbang (K10)</span>
          <strong className={`${s.kpiValue} num`}>{duration(report.early_warnings.median_ack_seconds)}</strong>
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Rata-rata okupansi lot alternatif</span>
          <strong className={`${s.kpiValue} num`}>{altAvg === null ? "–" : `${altAvg}%`}</strong>
        </div>
      </div>

      <section className={s.section} aria-labelledby="pockets-title">
        <h2 id="pockets-title" className={s.h2}>
          Kantong acara
        </h2>
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Kantong</th>
                <th scope="col">Mencapai {t.event_warning_pct}%</th>
                <th scope="col">Penuh</th>
              </tr>
            </thead>
            <tbody>
              {report.pockets.map((p) => (
                <tr key={p.lot_id}>
                  <td>{lotName(p.lot_id)}</td>
                  <td className="num">
                    {p.threshold_reached_at ? (
                      <>
                        {clock(p.threshold_reached_at)} WIB<span className={s.cellSub}>{beforeStart(p.threshold_reached_at, event.starts_at)}</span>
                      </>
                    ) : (
                      "Tidak tercapai"
                    )}
                  </td>
                  <td className="num">
                    {p.full_at ? (
                      <>
                        {clock(p.full_at)} WIB<span className={s.cellSub}>{beforeStart(p.full_at, event.starts_at)}</span>
                      </>
                    ) : (
                      "Tidak penuh"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={s.section} aria-labelledby="alt-title">
        <h2 id="alt-title" className={s.h2}>
          Lot alternatif selama acara
        </h2>
        {report.alternatives.length === 0 ? (
          <p className={s.hint}>Acara ini hanya memakai lokasi di luar area kajian, jadi tidak ada data okupansi.</p>
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">Lot</th>
                  <th scope="col" className={s.numCell}>
                    Rata-rata
                  </th>
                  <th scope="col" className={s.numCell}>
                    Maksimum
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.alternatives.map((a) => (
                  <tr key={a.lot_id}>
                    <td>{lotName(a.lot_id)}</td>
                    <td className={`${s.numCell} num`}>{a.avg_occupancy_pct === null ? "–" : `${a.avg_occupancy_pct}%`}</td>
                    <td className={`${s.numCell} num`}>{a.max_occupancy_pct === null ? "–" : `${a.max_occupancy_pct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {event.alternatives.some((a) => "label" in a) && (
          <p className={s.hint}>
            Lokasi di luar area kajian ({event.alternatives.flatMap((a) => ("label" in a ? [a.label] : [])).join(", ")}) tidak dipantau kamera.
          </p>
        )}
      </section>

      <section className={s.section} aria-labelledby="limit-title">
        <h2 id="limit-title" className={s.h2}>
          Keterbatasan data
        </h2>
        <p className={s.hint}>
          Kendaraan yang masuk kantong setelah penuh (K11): {report.vehicles_entered_after_full ?? "belum ada sumber data"}. Kamera per blok tidak
          menghitung kendaraan masuk; butuh observasi di pintu kantong atau log portal (OQ-7).
        </p>
      </section>
    </>
  );
}
