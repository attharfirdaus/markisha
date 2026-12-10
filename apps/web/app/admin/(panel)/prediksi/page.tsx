import type { Metadata } from "next";
import { ForecastChart } from "../../../../components/forecast-chart";
import { requireUser } from "../../../../lib/admin/auth";
import { listLots } from "../../../../lib/admin/store";
import { apiGet } from "../../../../lib/api";
import { longDate, wibHour } from "../../../../lib/format";
import s from "../../admin.module.css";
import { Forbidden } from "../../ui";

export const metadata: Metadata = { title: "Prediksi" };
export const dynamic = "force-dynamic";

const WIB = 7 * 3_600_000;
const DAY = 86_400_000;
const dayKey = (ms: number) => new Date(ms + WIB).toISOString().slice(0, 10);
const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const hh = (hour: number) => `${String(hour).padStart(2, "0")}.00`;
const COLUMNS = [9, 12, 15, 18, 21];

export default async function ForecastPage({
  searchParams,
}: {
  searchParams: Promise<{ lot?: string; tanggal?: string }>;
}) {
  const { user } = await requireUser();
  if (!user.roles.includes("upt_k3l")) return <Forbidden roles={user.roles} only={["upt_k3l"]} />;

  const q = await searchParams;
  const lots = await listLots();
  const active = lots.filter((lot) => lot.is_active);
  const today = dayKey(Date.now());
  const last = addDays(today, 7);
  const date = q.tanggal && q.tanggal >= today && q.tanggal <= last ? q.tanggal : today;
  const selected = active.find((lot) => lot.id === q.lot) ?? active[0];
  if (!selected) return <p className={s.card}>Belum ada lot aktif.</p>;

  const [forecastEntries, snapshot] = await Promise.all([
    Promise.all(
      active.map(async (lot) => {
        try {
          const forecast = await apiGet("/public/lots/{lot_id}/forecast", {
            path: { lot_id: lot.id },
            query: { date },
          });
          return [lot.id, forecast] as const;
        } catch {
          return [lot.id, null] as const;
        }
      }),
    ),
    apiGet("/public/lots/{lot_id}", { path: { lot_id: selected.id } }).catch(() => null),
  ]);
  const byLot = new Map(forecastEntries);
  const forecast = byLot.get(selected.id) ?? null;

  const peak = forecast?.points.reduce((best, point) =>
    point.predicted_occupancy_pct > best.predicted_occupancy_pct ? point : best,
  );
  const empty = forecast?.points.reduce((best, point) =>
    point.predicted_free > best.predicted_free ? point : best,
  );

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1 className={s.h1}>Prediksi ketersediaan</h1>
          <p className={s.lead}>
            Model musiman memakai rata-rata jam dan hari yang sama selama periode tinjauan. Angka adalah perkiraan,
            bukan jaminan. Jam dalam WIB.
          </p>
        </div>
      </div>

      <form className={`${s.card} ${s.filters} ${s.noPrint}`} method="get">
        <div className={s.field}>
          <label htmlFor="lot" className={s.label}>
            Lot
          </label>
          <select id="lot" name="lot" className={s.input} defaultValue={selected.id}>
            {active.map((lot) => (
              <option key={lot.id} value={lot.id}>
                {lot.name}
              </option>
            ))}
          </select>
        </div>
        <div className={s.field}>
          <label htmlFor="tanggal" className={s.label}>
            Tanggal
          </label>
          <input
            id="tanggal"
            name="tanggal"
            type="date"
            className={s.input}
            min={today}
            max={last}
            defaultValue={date}
          />
        </div>
        <button type="submit" className={s.btn}>
          Tampilkan
        </button>
      </form>

      <div className={s.kpis}>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Slot kosong sekarang</span>
          <strong className={`${s.kpiValue} num`}>{snapshot?.free ?? "–"}</strong>
          <span className={`${s.kpiSub} num`}>{selected.name}</span>
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Perkiraan paling ramai</span>
          <strong className={`${s.kpiValue} num`}>{peak ? hh(wibHour(peak.at)) : "–"}</strong>
          {peak && <span className={`${s.kpiSub} num`}>{Math.round(peak.predicted_occupancy_pct)}% terisi</span>}
        </div>
        <div className={s.kpi}>
          <span className={s.kpiLabel}>Perkiraan paling lega</span>
          <strong className={`${s.kpiValue} num`}>{empty ? hh(wibHour(empty.at)) : "–"}</strong>
          {empty && <span className={`${s.kpiSub} num`}>{empty.predicted_free} slot kosong</span>}
        </div>
      </div>

      <section className={`${s.card} ${s.section}`} aria-labelledby="chart-title">
        <h2 id="chart-title" className={s.h2}>
          {selected.name} · {longDate(`${date}T00:00:00+07:00`)}
        </h2>
        {forecast ? (
          <ForecastChart forecast={forecast} currentFree={snapshot?.free ?? null} />
        ) : (
          <p className={s.hint}>Prediksi untuk lot ini belum tersedia.</p>
        )}
      </section>

      <section className={`${s.card} ${s.section}`} aria-labelledby="table-title">
        <h2 id="table-title" className={s.h2}>
          Slot kosong pada jam sibuk
        </h2>
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Lot</th>
                {COLUMNS.map((hour) => (
                  <th key={hour} scope="col" className={s.numCell}>
                    {hh(hour)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {active.map((lot) => {
                const row = byLot.get(lot.id);
                return (
                  <tr key={lot.id}>
                    <th scope="row">{lot.name}</th>
                    {COLUMNS.map((hour) => {
                      const point = row?.points.find((entry) => wibHour(entry.at) === hour);
                      return (
                        <td key={hour} className={`${s.numCell} num`}>
                          {point ? point.predicted_free : "–"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={s.hint}>
          Angka adalah perkiraan jumlah slot kosong. Rentang dan rincian tiap jam ada di grafik di atas.
        </p>
      </section>
    </>
  );
}
