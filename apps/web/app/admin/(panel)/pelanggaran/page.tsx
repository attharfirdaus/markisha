import type { Metadata } from "next";
import Link from "next/link";
import { listIncidents, parseRange, type Incident } from "../../../../lib/admin/analytics";
import { requireUser } from "../../../../lib/admin/auth";
import { DEFAULT_THRESHOLDS, getThresholds } from "../../../../lib/admin/store";
import { clock, dayMonth, duration } from "../../../../lib/format";
import { getLotSnapshots } from "../../../../lib/public-data";
import s from "../../admin.module.css";
import { Forbidden } from "../../ui";

export const metadata: Metadata = { title: "Rekap pelanggaran" };
export const dynamic = "force-dynamic";

const TYPE: Record<Incident["type"], string> = {
  outside_marking: "Di luar marka",
  lot_full: "Lot penuh",
  event_early_warning: "Peringatan dini acara",
};
const STATUS: Record<Incident["status"], { label: string; tone?: string }> = {
  open: { label: "Terbuka", tone: "active" },
  acknowledged: { label: "Diterima", tone: "event" },
  resolved: { label: "Selesai", tone: "on" },
  expired: { label: "Kedaluwarsa", tone: "past" },
};
const LIMIT = 50;

type Q = { dari?: string; sampai?: string; lot?: string; jenis?: string; status?: string; cursor?: string };

export default async function IncidentsPage({ searchParams }: { searchParams: Promise<Q> }) {
  const { user } = await requireUser();
  const full = user.roles.includes("upt_k3l");
  if (!full && !user.roles.includes("head_security")) return <Forbidden roles={user.roles} only={["upt_k3l", "head_security"]} />;

  const q = await searchParams;
  const t = full ? await getThresholds() : DEFAULT_THRESHOLDS;
  const { dari, sampai, range, error } = parseRange(q.dari, q.sampai, t.review_period_days);
  const lots = await getLotSnapshots();
  const name = (id: string) => lots.find((l) => l.lot_id === id)?.name ?? id;
  const type = q.jenis && q.jenis in TYPE ? (q.jenis as Incident["type"]) : undefined;
  const status = q.status && q.status in STATUS ? (q.status as Incident["status"]) : undefined;
  const lot_id = lots.some((l) => l.lot_id === q.lot) ? q.lot : undefined;

  const res = listIncidents(
    lots.map((l) => ({ id: l.lot_id, kind: l.kind })),
    range,
    { type, status, lot_id },
    { cursor: q.cursor, limit: LIMIT },
    { violationMinutes: t.violation_minutes },
  );
  const base = { dari, sampai, ...(lot_id ? { lot: lot_id } : {}), ...(type ? { jenis: type } : {}), ...(status ? { status } : {}) };
  const shown = (Number(q.cursor) || 0) + res.data.length;

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1 className={s.h1}>Rekap pelanggaran &amp; notifikasi</h1>
          <p className={s.lead}>
            Kejadian yang dikirim ke petugas, terbaru di atas. Mobil di luar marka baru dihitung setelah {t.violation_minutes} menit. Foto tidak
            ditampilkan di dashboard dan dihapus saat kejadian ditutup.
          </p>
        </div>
      </div>

      <form className={`${s.card} ${s.filters}`} method="get">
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
          <select id="lot" name="lot" className={s.input} defaultValue={lot_id ?? ""}>
            <option value="">Semua lot</option>
            {lots.map((l) => (
              <option key={l.lot_id} value={l.lot_id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className={s.field}>
          <label htmlFor="jenis" className={s.label}>
            Jenis
          </label>
          <select id="jenis" name="jenis" className={s.input} defaultValue={type ?? ""}>
            <option value="">Semua jenis</option>
            {Object.entries(TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className={s.field}>
          <label htmlFor="status" className={s.label}>
            Status
          </label>
          <select id="status" name="status" className={s.input} defaultValue={status ?? ""}>
            <option value="">Semua status</option>
            {Object.entries(STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={s.btn}>
          Terapkan
        </button>
      </form>

      {error && (
        <p className={s.alert} role="alert">
          {error} Menampilkan periode bawaan.
        </p>
      )}

      <p className={`${s.hint} num`} role="status">
        {res.total === 0 ? "Tidak ada kejadian pada filter ini." : `Menampilkan ${shown} dari ${res.total} kejadian.`}
      </p>

      {res.data.length > 0 && (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Mulai</th>
                <th scope="col">Lot · blok</th>
                <th scope="col">Jenis</th>
                <th scope="col">Dikonfirmasi</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {res.data.map((i) => (
                <tr key={i.id}>
                  <td className="num">
                    {dayMonth(i.started_at)} · {clock(i.started_at)}
                  </td>
                  <td>
                    {name(i.lot_id)}
                    {i.block_id && <span className={`${s.cellSub} ${s.mono}`}>{i.block_id}</span>}
                  </td>
                  <td>{TYPE[i.type]}</td>
                  <td className="num">
                    {clock(i.confirmed_at)}
                    {i.confirmed_at !== i.started_at && (
                      <span className={s.cellSub}>+{duration((Date.parse(i.confirmed_at) - Date.parse(i.started_at)) / 1000)}</span>
                    )}
                  </td>
                  <td>
                    <span className={s.badge} data-tone={STATUS[i.status].tone}>
                      {STATUS[i.status].label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className={s.actions}>
        {q.cursor && (
          <Link href={`/admin/pelanggaran?${new URLSearchParams(base)}`} className={s.btnGhost}>
            Ke awal
          </Link>
        )}
        {res.page.next_cursor && (
          <Link href={`/admin/pelanggaran?${new URLSearchParams({ ...base, cursor: res.page.next_cursor })}`} className={s.btnGhost}>
            {LIMIT} berikutnya
          </Link>
        )}
      </div>
    </>
  );
}
