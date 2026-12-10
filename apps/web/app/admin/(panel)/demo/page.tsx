import type { Metadata } from "next";
import { requireUser } from "../../../../lib/admin/auth";
import { listBlocks, listLots } from "../../../../lib/admin/store";
import { apiGet, DETECTOR_STREAM_BASE } from "../../../../lib/api";
import s from "../../admin.module.css";
import { Forbidden } from "../../ui";
import { DemoPlayer } from "./demo-player";

export const metadata: Metadata = { title: "Demo" };
export const dynamic = "force-dynamic";

const WIB = 7 * 3_600_000;
const dayKey = (ms: number) => new Date(ms + WIB).toISOString().slice(0, 10);

async function liveCameras(): Promise<string[] | null> {
  try {
    const res = await fetch(`${DETECTOR_STREAM_BASE}/cameras`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    return res.ok ? ((await res.json()) as { cameras: string[] }).cameras : null;
  } catch {
    return null;
  }
}

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ kamera?: string }>;
}) {
  const { user } = await requireUser();
  if (!user.roles.includes("upt_k3l")) return <Forbidden roles={user.roles} only={["upt_k3l"]} />;

  const q = await searchParams;
  const lots = await listLots();
  const blocks = (
    await Promise.all(
      lots.map(async (lot) => (await listBlocks(lot.id)).map((block) => ({ block, lot }))),
    )
  ).flat();
  const cameras = await liveCameras();
  const live = new Set(cameras ?? []);
  const date = dayKey(Date.now());

  const entries = await Promise.all(
    blocks
      .filter(({ block }) => block.camera_id)
      .map(async ({ block, lot }) => {
        const [snapshot, forecast] = await Promise.all([
          apiGet("/public/lots/{lot_id}", { path: { lot_id: lot.id } }).catch(() => null),
          apiGet("/public/lots/{lot_id}/forecast", {
            path: { lot_id: lot.id },
            query: { date },
          }).catch(() => null),
        ]);
        return { block, lot, snapshot, forecast, live: live.has(block.camera_id!) };
      }),
  );
  const selected =
    entries.find((entry) => entry.block.camera_id === q.kamera) ??
    entries.find((entry) => entry.live) ??
    entries[0];

  if (!selected) {
    return (
      <>
        <div className={s.pageHead}>
          <div>
            <h1 className={s.h1}>Demo parkir</h1>
            <p className={s.lead}>Belum ada kamera yang terhubung ke blok parkir.</p>
          </div>
        </div>
        <p className={s.card}>
          Tambahkan kamera ke blok di halaman Lot, lalu jalankan detector dengan klip demo.
        </p>
      </>
    );
  }

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1 className={s.h1}>Demo parkir</h1>
          <p className={s.lead}>
            Pilih kamera, lalu jalankan demo. Video menampilkan kotak hijau untuk slot kosong, merah untuk slot
            terisi, dan oranye untuk mobil di luar marka. Angka slot dan prediksi per jam ada di sampingnya.
          </p>
        </div>
      </div>

      <form className={`${s.card} ${s.filters} ${s.noPrint}`} method="get">
        <div className={s.field}>
          <label htmlFor="kamera" className={s.label}>
            Kamera
          </label>
          <select id="kamera" name="kamera" className={s.input} defaultValue={selected.block.camera_id ?? ""}>
            {entries.map((entry) => (
              <option key={entry.block.camera_id} value={entry.block.camera_id ?? ""}>
                {entry.lot.name} · {entry.block.name}
                {entry.live ? "" : " (belum ada gambar)"}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={s.btn}>
          Tampilkan
        </button>
      </form>

      {cameras === null && (
        <p className={s.card}>
          Detector belum berjalan. Jalankan profile detector di server, lalu muat ulang halaman ini.
        </p>
      )}

      <DemoPlayer
        cameraId={selected.block.camera_id!}
        lotName={selected.lot.name}
        blockName={selected.block.name}
        free={selected.snapshot?.free ?? null}
        forecast={selected.forecast}
        live={selected.live}
      />
    </>
  );
}
