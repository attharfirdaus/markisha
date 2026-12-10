import Link from "next/link";
import { requireUser } from "../../../lib/admin/auth";
import { getThresholds, listBlocks, listLots, listSlots } from "../../../lib/admin/store";
import { listEvents, phaseOf } from "../../../lib/events";
import s from "../admin.module.css";

export default async function AdminHome() {
  const { user } = await requireUser();
  const configure = user.roles.includes("upt_k3l");
  // Only upt_k3l may read config; other roles get the short note below.
  const lots = configure ? await listLots() : [];
  const blocks = (await Promise.all(lots.map((l) => listBlocks(l.id)))).flat();
  const slotCounts = await Promise.all(blocks.map(async (b) => (await listSlots(b.id)).length));
  const uncalibrated = slotCounts.filter((n) => n === 0).length;
  const t = configure ? await getThresholds() : null;
  const monitor = configure || user.roles.includes("head_security");
  const now = Date.now();
  const events = t ? await listEvents() : [];
  const upcoming = t ? events.filter((e) => phaseOf(e, now, t.event_mode_lead_minutes) !== "past") : [];
  const running = t ? upcoming.filter((e) => phaseOf(e, now, t.event_mode_lead_minutes) === "active") : [];
  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1 className={s.h1}>Halo, {user.username}</h1>
          <p className={s.lead}>{configure ? "Konfigurasi, Mode Acara, dan analitik parkir fakultas." : "Rekap notifikasi dan waktu respons petugas."}</p>
        </div>
      </div>
      {!monitor && <p className={s.lead}>Laporan berkala untuk peran Anda belum tersedia di dashboard ini.</p>}
      <div className={s.tiles}>
        {monitor && (
          <>
            {configure && (
              <Link href="/admin/analitik" className={s.tile}>
                <strong>Analitik okupansi</strong>
                <span>Utilisasi per jam &amp; hari, jam puncak, ketimpangan antarlot</span>
              </Link>
            )}
            <Link href="/admin/pelanggaran" className={s.tile}>
              <strong>Rekap pelanggaran</strong>
              <span>Kejadian di luar marka, lot penuh, dan statusnya</span>
            </Link>
            {!configure && (
              <Link href="/admin/analitik" className={s.tile}>
                <strong>Waktu respons petugas</strong>
                <span>Median diterima dan selesai per lot (K1, K5)</span>
              </Link>
            )}
          </>
        )}
        {configure && t && (
          <>
            <Link href="/admin/prediksi" className={s.tile}>
              <strong>Prediksi ketersediaan</strong>
              <span>Perkiraan slot kosong per jam untuk tiap lot</span>
            </Link>
            <Link href="/admin/demo" className={s.tile}>
              <strong>Demo parkir</strong>
              <span>Putar video kamera dengan kotak slot dan angka langsung</span>
            </Link>
            <Link href="/admin/acara" className={s.tile}>
              <strong>Mode Acara</strong>
              <span className="num">
                {running.length > 0
                  ? `Aktif: ${running.map((e) => e.name).join(", ")}`
                  : upcoming.length > 0
                    ? `${upcoming.length} acara akan datang`
                    : "Belum ada acara terjadwal"}
              </span>
            </Link>
            <Link href="/admin/lot" className={s.tile}>
              <strong>Lot parkir</strong>
              <span className="num">
                {lots.filter((l) => l.is_active).length} aktif dari {lots.length} lot
              </span>
            </Link>
            <Link href="/admin/ambang" className={s.tile}>
              <strong>Ambang &amp; parameter</strong>
              <span className="num">
                Overlap {t.slot_overlap_threshold} · data basi {t.stale_after_seconds} detik
              </span>
            </Link>
            <Link href="/admin/kalibrasi" className={s.tile}>
              <strong>Kalibrasi slot</strong>
              <span className="num">
                {uncalibrated === 0 ? "Semua blok sudah punya poligon" : `${uncalibrated} dari ${blocks.length} blok belum dikalibrasi`}
              </span>
            </Link>
          </>
        )}
      </div>
    </>
  );
}
