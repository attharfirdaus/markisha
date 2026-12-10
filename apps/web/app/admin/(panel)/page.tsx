import Link from "next/link";
import { requireUser } from "../../../lib/admin/auth";
import { getThresholds, listBlocks, listLots, listSlots } from "../../../lib/admin/store";
import { listEvents, phaseOf } from "../../../lib/events";
import s from "../admin.module.css";

export default async function AdminHome() {
  const { user } = await requireUser();
  const configure = user.roles.includes("upt_k3l");
  const monitor = configure || user.roles.includes("head_security");
  // Only upt_k3l may read config; other roles get the short note below.
  const lots = configure ? await listLots() : [];
  const blocks = (await Promise.all(lots.map((lot) => listBlocks(lot.id)))).flat();
  const slotCounts = await Promise.all(blocks.map(async (block) => (await listSlots(block.id)).length));
  const uncalibrated = slotCounts.filter((count) => count === 0).length;
  const calibrated = blocks.length - uncalibrated;
  const t = configure ? await getThresholds() : null;
  const now = Date.now();
  const events = t ? await listEvents() : [];
  const upcoming = t ? events.filter((event) => phaseOf(event, now, t.event_mode_lead_minutes) !== "past") : [];
  const running = t ? upcoming.filter((event) => phaseOf(event, now, t.event_mode_lead_minutes) === "active") : [];
  const activeLots = lots.filter((lot) => lot.is_active).length;

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1 className={s.h1}>Halo, {user.username}</h1>
          <p className={s.lead}>
            {configure ? "Ringkasan parkir, acara, dan demo deteksi." : "Rekap notifikasi dan waktu respons petugas."}
          </p>
        </div>
      </div>

      {!monitor && <p className={s.lead}>Laporan berkala untuk peran Anda belum tersedia di dashboard ini.</p>}

      <div className={s.tiles}>
        {monitor && (
          <>
            {configure && (
              <Link href="/admin/prediksi" className={s.tile}>
                <strong>Prediksi ketersediaan</strong>
                <span>Perkiraan slot kosong per jam untuk tiap lot</span>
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
            <Link href="/admin/acara" className={s.tile}>
              <strong>Mode Acara</strong>
              <span className="num">
                {running.length > 0
                  ? `Aktif: ${running.map((event) => event.name).join(", ")}`
                  : upcoming.length > 0
                    ? `${upcoming.length} acara akan datang`
                    : "Belum ada acara terjadwal"}
              </span>
            </Link>
            <Link href="/admin/lot" className={s.tile}>
              <strong>Lot parkir</strong>
              <span className="num">
                {activeLots} aktif dari {lots.length} lot
              </span>
            </Link>
            <Link href="/admin/demo" className={s.tile}>
              <strong>Demo parkir</strong>
              <span>Putar video kamera dengan kotak slot dan angka langsung</span>
            </Link>
          </>
        )}
      </div>

      {configure && t && (
        <section className={s.card} aria-labelledby="status-title">
          <h2 id="status-title" className={s.h2}>
            Status sistem
          </h2>
          <div className={s.statusGrid}>
            <div className={s.statusItem}>
              <span className={s.kpiLabel}>Kalibrasi slot</span>
              <strong className={s.statusValue}>
                {uncalibrated === 0 ? "Semua blok siap" : `${uncalibrated} blok belum`}
              </strong>
            </div>
            <div className={s.statusItem}>
              <span className={s.kpiLabel}>Blok terpantau</span>
              <strong className={`${s.statusValue} num`}>
                {calibrated} dari {blocks.length}
              </strong>
            </div>
            <div className={s.statusItem}>
              <span className={s.kpiLabel}>Ambang overlap</span>
              <strong className={`${s.statusValue} num`}>{t.slot_overlap_threshold}</strong>
            </div>
            <div className={s.statusItem}>
              <span className={s.kpiLabel}>Data basi</span>
              <strong className={`${s.statusValue} num`}>{t.stale_after_seconds} detik</strong>
            </div>
          </div>
          <p className={s.hint}>
            <Link href="/admin/ambang">Ubah ambang</Link> · <Link href="/admin/kalibrasi">Kalibrasi slot</Link>
          </p>
        </section>
      )}
    </>
  );
}
