import type { Metadata } from "next";
import Link from "next/link";
import { imbalance, occupancySeries, parseRange, responseTimes } from "../../../../lib/admin/analytics";
import { requireUser } from "../../../../lib/admin/auth";
import { DEFAULT_THRESHOLDS, getThresholds } from "../../../../lib/admin/store";
import { listEvents } from "../../../../lib/events";
import { dayMonth, duration, wibHour } from "../../../../lib/format";
import { getLotSnapshots } from "../../../../lib/public-data";
import s from "../../admin.module.css";
import { Forbidden } from "../../ui";
import { CountBars, HourHeatmap, LineChart } from "./charts";

export const metadata: Metadata = { title: "Analitik" };
export const dynamic = "force-dynamic";

// Categorical slots available in charts.module.css; more lots than this → pick one lot (no generated hues).
const SLOTS = 4;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const hh = (h: number) => `${String(h).padStart(2, "0")}.00`;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ dari?: string; sampai?: string; lot?: string }> }) {
  const { user } = await requireUser();
  // x-roles: occupancy & imbalance are upt_k3l; response times also head_security.
  const full = user.roles.includes("upt_k3l");
  if (!full && !user.roles.includes("head_security")) return <Forbidden roles={user.roles} only={["upt_k3l", "head_security"]} />;

  const q = await searchParams;
  const t = full ? await getThresholds() : DEFAULT_THRESHOLDS;
  const { dari, sampai, range, error } = parseRange(q.dari, q.sampai, t.review_period_days);
  const all = (await getLotSnapshots()).map((l, i) => ({ id: l.lot_id, kind: l.kind, name: l.name, slot: i + 1 }));
  const lots = q.lot ? all.filter((l) => l.id === q.lot) : all;
  const name = (id: string) => all.find((l) => l.id === id)?.name ?? id;

  const rt = responseTimes(lots, range, { events: listEvents(), violationMinutes: t.violation_minutes });
  const query = new URLSearchParams({ dari, sampai, ...(q.lot ? { lot: q.lot } : {}) }).toString();

  const filters = (
    <form className={`${s.card} ${s.filters} ${s.noPrint}`} method="get">
      <div className={s.field}>
        <label htmlFor="dari" className={s.label}>
          Dari
        </label>
        <input id="dari" name="dari" type="date" className={s.input} defaultValue={dari} />
      </div>
      <div className={s.field}>
        <label htmlFor="sampai" className={s.label}>
          Sampai
        </label>
        <input id="sampai" name="sampai" type="date" className={s.input} defaultValue={sampai} />
      </div>
      <div className={s.field}>
        <label htmlFor="lot" className={s.label}>
          Lot
        </label>
        <select id="lot" name="lot" className={s.input} defaultValue={q.lot ?? ""}>
          <option value="">Semua lot</option>
          {all.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className={s.btn}>
        Terapkan
      </button>
    </form>
  );

  const responseTable = (
    <section className={s.section} aria-labelledby="rt-title">
      <h2 id="rt-title" className={s.h2}>
        Waktu respons petugas
      </h2>
      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">Lot</th>
              <th scope="col" className={s.numCell}>
                Notifikasi
              </th>
              <th scope="col" className={s.numCell}>
                Median diterima (K1)
              </th>
              <th scope="col" className={s.numCell}>
                Median selesai (K5)
              </th>
              <th scope="col" className={s.numCell}>
                Median gerbang, acara (K10)
              </th>
            </tr>
          </thead>
          <tbody>
            {[...rt.by_lot.map((b) => ({ key: b.lot_id, label: name(b.lot_id), st: b.stats })), { key: "_", label: "Semua", st: rt.overall }].map(({ key, label, st }) => (
              <tr key={key}>
                <td>{key === "_" ? <strong>{label}</strong> : label}</td>
                <td className={`${s.numCell} num`}>{st.incident_count}</td>
                <td className={`${s.numCell} num`}>{duration(st.k1_median_ack_seconds)}</td>
                <td className={`${s.numCell} num`}>{duration(st.k5_median_resolve_seconds)}</td>
                <td className={`${s.numCell} num`}>{duration(st.k10_median_gate_ack_seconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.hint}>
        K1: sejak kejadian sampai petugas menekan “diterima”. K5: dari diterima sampai “selesai”. “–” berarti belum ada data.{" "}
        <Link href={`/admin/pelanggaran?${query}`}>Lihat rekap pelanggaran</Link>
      </p>
    </section>
  );

  const head = (
    <div className={s.pageHead}>
      <div>
        <h1 className={s.h1}>{full ? "Analitik okupansi" : "Waktu respons petugas"}</h1>
        <p className={s.lead}>
          Periode bawaan {t.review_period_days} hari terakhir (dapat diubah di Ambang). Jam dalam WIB.
        </p>
      </div>
    </div>
  );

  if (!full)
    return (
      <>
        {head}
        {filters}
        {error && <p className={s.alert} role="alert">{error} Menampilkan periode bawaan.</p>}
        {responseTable}
      </>
    );

  const daily = occupancySeries(lots, range, "day");
  const hourly = occupancySeries(lots, range, "hour");
  const days = daily.series[0]?.points.map((p) => p.bucket_start) ?? [];

  // Average by WIB hour of day, per lot: the "jam puncak" view of F-07.
  const heat = hourly.series.map((sr) => {
    const byHour = Array.from({ length: 24 }, () => [] as number[]);
    for (const p of sr.points) if (p.avg_occupancy_pct !== null) byHour[wibHour(p.bucket_start)].push(p.avg_occupancy_pct);
    return { key: sr.lot_id, name: name(sr.lot_id), values: byHour.map(mean) };
  });
  const hourMeans = Array.from({ length: 24 }, (_, h) => mean(heat.flatMap((r) => (r.values[h] === null ? [] : [r.values[h]!]))));
  const peak = hourMeans.reduce<number | null>((best, v, h) => (v !== null && (best === null || v > hourMeans[best]!) ? h : best), null);
  const workHours = hourly.series.flatMap((sr) =>
    sr.points.filter((p) => p.avg_occupancy_pct !== null && wibHour(p.bucket_start) >= 7 && wibHour(p.bucket_start) < 17).map((p) => p.avg_occupancy_pct!),
  );
  const violations = hourly.series.map((sr) => ({ key: sr.lot_id, name: name(sr.lot_id), value: sr.points.reduce((n, p) => n + p.violation_count, 0) }));
  const totalViolations = violations.reduce((n, v) => n + v.value, 0);
  const k2 = q.lot ? null : imbalance(lots, range).mean_stddev_occupancy_pct;
  const avgWork = mean(workHours);

  return (
    <>
      {head}
      {filters}
      {error && <p className={s.alert} role="alert">{error} Menampilkan periode bawaan.</p>}

      <div className={s.kpis}>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Rata-rata okupansi jam kerja (07.00–17.00)</span>
          <strong className={`${s.kpiValue} num`}>{avgWork === null ? "–" : `${Math.round(avgWork)}%`}</strong>
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Jam puncak</span>
          <strong className={`${s.kpiValue} num`}>{peak === null ? "–" : `${hh(peak)}–${hh((peak + 1) % 24)}`}</strong>
          {peak !== null && <span className={`${s.kpiSub} num`}>rata-rata {Math.round(hourMeans[peak]!)}% terisi</span>}
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Pelanggaran di luar marka (K8)</span>
          <strong className={`${s.kpiValue} num`}>{totalViolations}</strong>
          <span className={`${s.kpiSub} num`}>{(totalViolations / Math.max(1, days.length)).toFixed(1)} per hari</span>
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Median diterima petugas (K1)</span>
          <strong className={`${s.kpiValue} num`}>{duration(rt.overall.k1_median_ack_seconds)}</strong>
        </div>
        {k2 !== null && (
          <div className={s.kpi}>
            <span className={s.kpiLabel}>Ketimpangan antarlot fakultas (K2, simpangan baku)</span>
            <strong className={`${s.kpiValue} num`}>{k2.toFixed(1)} poin</strong>
          </div>
        )}
      </div>

      <section className={`${s.card} ${s.section}`} aria-labelledby="daily-title">
        <h2 id="daily-title" className={s.h2}>
          Okupansi rata-rata per hari
        </h2>
        {lots.length > SLOTS ? (
          <p className={s.hint}>Terlalu banyak lot untuk satu grafik. Pilih satu lot di filter.</p>
        ) : (
          <LineChart
            title="Okupansi rata-rata per hari"
            labels={days.map((d) => dayMonth(d))}
            series={daily.series.map((sr) => {
              const l = all.find((x) => x.id === sr.lot_id)!;
              return { key: l.id, name: l.name, slot: l.slot, values: sr.points.map((p) => p.avg_occupancy_pct) };
            })}
          />
        )}
        <p className={s.hint}>Rata-rata 24 jam, termasuk malam. Lihat pola per jam untuk jam sibuk.</p>
      </section>

      <section className={`${s.card} ${s.section}`} aria-labelledby="heat-title">
        <h2 id="heat-title" className={s.h2}>
          Pola per jam (rata-rata % terisi)
        </h2>
        <HourHeatmap rows={heat} peakHour={peak} />
        <p className={s.hint}>Angka di sel = rata-rata % terisi; warna makin pekat makin penuh. Kolom bergaris tepi adalah jam puncak.</p>
      </section>

      <section className={`${s.card} ${s.section}`} aria-labelledby="viol-title">
        <h2 id="viol-title" className={s.h2}>
          Frekuensi pelanggaran per lot
        </h2>
        <CountBars items={violations} unit="kejadian" />
      </section>

      {responseTable}
    </>
  );
}
