import Link from "next/link";
import { requireUser } from "../../../lib/admin/auth";
import { getThresholds, listBlocks, listLots, listSlots } from "../../../lib/admin/store";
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
  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1 className={s.h1}>Halo, {user.username}</h1>
          <p className={s.lead}>Konfigurasi yang dipakai detector dan halaman publik.</p>
        </div>
      </div>
      {!configure || !t ? (
        <p className={s.lead}>Menu untuk peran Anda (rekap notifikasi, laporan) menyusul di tiket dashboard berikutnya.</p>
      ) : (
      <div className={s.tiles}>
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
      </div>
      )}
    </>
  );
}
