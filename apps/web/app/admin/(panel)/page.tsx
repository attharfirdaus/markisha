import Link from "next/link";
import { requireUser } from "../../../lib/admin/auth";
import { getThresholds, listBlocks, listLots, listSlots } from "../../../lib/admin/store";
import { listEvents, phaseOf } from "../../../lib/events";
import s from "../admin.module.css";
import { PageHead } from "../ui";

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
  const noCamera = blocks.filter((block) => !block.camera_id).length;

  // What K3L should act on today, most urgent first. Empty list = nothing to do.
  const todo: { text: string; href: string; action: string }[] = [];
  if (configure && t) {
    for (const event of running)
      todo.push({ text: `${event.name} sedang berlangsung. Kantong terdampak tampil sebagai Area acara.`, href: `/admin/acara/${event.id}`, action: "Buka acara" });
    if (uncalibrated > 0)
      todo.push({ text: `${uncalibrated} blok belum punya poligon slot, jadi belum dihitung.`, href: "/admin/kalibrasi", action: "Kalibrasi" });
    if (noCamera > 0)
      todo.push({ text: `${noCamera} blok belum terhubung ke kamera.`, href: "/admin/lot", action: "Atur lot" });
  }

  return (
    <>
      <PageHead
        title="Ringkasan"
        lead={configure ? "Yang perlu ditangani hari ini, lalu kondisi sistem." : "Rekap kejadian dan seberapa cepat petugas merespons."}
        facts={
          configure && t
            ? [
                { label: "Lot aktif", value: `${activeLots} / ${lots.length}` },
                { label: "Blok terpantau", value: `${calibrated} / ${blocks.length}` },
                { label: "Acara mendatang", value: upcoming.length },
                { label: "Data basi setelah", value: `${t.stale_after_seconds} dtk` },
              ]
            : undefined
        }
      />

      {configure && t && (
        <section className={s.section} aria-labelledby="todo-title">
          <h2 id="todo-title" className={s.h2}>
            Perlu tindakan
          </h2>
          {todo.length === 0 ? (
            <p className={`${s.card} ${s.hint}`}>Tidak ada yang perlu ditangani. Semua blok terkalibrasi dan terhubung ke kamera.</p>
          ) : (
            <ul className={s.todo}>
              {todo.map((item) => (
                <li key={item.text} className={s.todoItem}>
                  <span>{item.text}</span>
                  <Link href={item.href} className={`${s.btnGhost} ${s.btnSmall}`}>
                    {item.action}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!monitor && <p className={s.card}>Belum ada laporan untuk peran Anda di dashboard ini.</p>}

      {monitor && (
        <section className={s.section} aria-labelledby="go-title">
          <h2 id="go-title" className={s.h2}>
            Buka
          </h2>
          <div className={s.tiles}>
            {configure && (
              <Link href="/admin/prediksi" className={s.tile}>
                <strong>Prediksi</strong>
                <span>Slot kosong per jam untuk tiap lot.</span>
              </Link>
            )}
            <Link href="/admin/pelanggaran" className={s.tile}>
              <strong>Pelanggaran</strong>
              <span>Mobil di luar marka dan lot penuh, beserta statusnya.</span>
            </Link>
            <Link href="/admin/analitik" className={s.tile}>
              <strong>{configure ? "Analitik" : "Waktu respons"}</strong>
              <span>{configure ? "Okupansi, jam puncak, dan waktu respons petugas." : "Median sampai diterima dan sampai selesai per lot."}</span>
            </Link>
            {configure && t && (
              <>
                <Link href="/admin/acara" className={s.tile}>
                  <strong>Acara</strong>
                  <span className="num">
                    {running.length > 0
                      ? `Berlangsung: ${running.map((event) => event.name).join(", ")}`
                      : upcoming.length > 0
                        ? `${upcoming.length} acara terjadwal`
                        : "Belum ada acara terjadwal."}
                  </span>
                </Link>
                <Link href="/admin/demo" className={s.tile}>
                  <strong>Demo</strong>
                  <span>Video kamera dengan kotak slot dan hitungan langsung.</span>
                </Link>
              </>
            )}
          </div>
        </section>
      )}
    </>
  );
}
