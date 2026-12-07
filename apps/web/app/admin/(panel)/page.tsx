import Link from "next/link";
import { requireUser } from "../../../lib/admin/auth";
import { getThresholds, listBlocks, listLots, listSlots } from "../../../lib/admin/store";
import s from "../admin.module.css";

export default async function AdminHome() {
  const { user } = await requireUser();
  const lots = listLots();
  const blocks = listBlocks();
  const uncalibrated = blocks.filter((b) => listSlots(b.id).length === 0).length;
  const t = getThresholds();
  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1 className={s.h1}>Halo, {user.name}</h1>
          <p className={s.lead}>Konfigurasi yang dipakai detector dan halaman publik.</p>
        </div>
      </div>
      {!user.roles.includes("upt_k3l") ? (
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
