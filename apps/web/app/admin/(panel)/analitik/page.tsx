import type { Metadata } from "next";
import Link from "next/link";
import { imbalance, occupancySeries, parseRange, responseTimes } from "../../../../lib/admin/analytics";
import { requireUser } from "../../../../lib/admin/auth";
import { DEFAULT_THRESHOLDS, getThresholds, listLots } from "../../../../lib/admin/store";
import { dayMonth, duration, wibHour } from "../../../../lib/format";
import s from "../../admin.module.css";
import { Forbidden, PageHead } from "../../ui";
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
  const all = (await listLots()).map((l, i) => ({ id: l.id, kind: l.kind, name: l.name, slot: i + 1 }));
  const lots = q.lot ? all.filter((l) => l.id === q.lot) : all;
  const name = (id: string) => all.find((l) => l.id === id)?.name ?? id;

  const rt = await responseTimes(lots, range);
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
                Median sampai diterima
              </th>
              <th scope="col" className={s.numCell}>
                Median sampai selesai
              </th>
              <th scope="col" className={s.numCell}>
                Median gerbang saat acara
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
        Diterima: sejak kejadian sampai petugas menekan “Diterima” (K1). Selesai: dari diterima sampai “Selesai” (K5). Gerbang: K10. “–” berarti belum ada data.{" "}
        <Link href={`/admin/pelanggaran?${query}`}>Lihat rekap pelanggaran</Link>
      </p>
    </section>
  );

  const head = (
    <PageHead
      eyebrow="Analitik"
      title={full ? "Analitik" : "Waktu respons"}
      lead={`Tanpa filter tanggal, data ${t.review_period_days} hari terakhir. Jam dalam WIB.`}
    />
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

  const [daily, hourly, k2Report] = await Promise.all([
    occupancySeries(lots, range, "day"),
    occupancySeries(lots, range, "hour"),
    q.lot ? Promise.resolve(null) : imbalance(range),
  ]);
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
  const k2 = k2Report?.mean_stddev_occupancy_pct ?? null;
  const avgWork = mean(workHours);

  return (
    <>
      {head}
      {filters}
      {error && <p className={s.alert} role="alert">{error} Menampilkan periode bawaan.</p>}

      <div className={s.kpis}>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Rata-rata terisi, 07.00–17.00</span>
          <strong className={`${s.kpiValue} num`}>{avgWork === null ? "–" : `${Math.round(avgWork)}%`}</strong>
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Jam puncak</span>
          <strong className={`${s.kpiValue} num`}>{peak === null ? "–" : `${hh(peak)}–${hh((peak + 1) % 24)}`}</strong>
          {peak !== null && <span className={`${s.kpiSub} num`}>rata-rata {Math.round(hourMeans[peak]!)}% terisi</span>}
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Mobil di luar marka</span>
          <strong className={`${s.kpiValue} num`}>{totalViolations}</strong>
          <span className={`${s.kpiSub} num`}>{(totalViolations / Math.max(1, days.length)).toFixed(1)} per hari</span>
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Median sampai diterima</span>
          <strong className={`${s.kpiValue} num`}>{duration(rt.overall.k1_median_ack_seconds)}</strong>
        </div>
        {k2 !== null && (
          <div className={s.kpi}>
            <span className={s.kpiLabel}>Ketimpangan antarlot</span>
            <strong className={`${s.kpiValue} num`}>{k2.toFixed(1)} poin</strong>
            <span className={s.kpiSub}>simpangan baku % terisi</span>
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
        <p className={s.hint}>Rata-rata 24 jam, termasuk malam. Jam sibuk ada di pola per jam.</p>
      </section>

      <section className={`${s.card} ${s.section}`} aria-labelledby="heat-title">
        <h2 id="heat-title" className={s.h2}>
          Pola per jam
        </h2>
        <HourHeatmap rows={heat} peakHour={peak} />
        <p className={s.hint}>Angka = rata-rata % terisi. Makin pekat makin penuh. Kolom bertepi = jam puncak.</p>
      </section>

      <section className={`${s.card} ${s.section}`} aria-labelledby="viol-title">
        <h2 id="viol-title" className={s.h2}>
          Pelanggaran per lot
        </h2>
        <CountBars items={violations} unit="kejadian" />
      </section>

      {responseTable}
    </>
  );
}
