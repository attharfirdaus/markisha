import type { Metadata } from "next";
import { requireUser } from "../../../../lib/admin/auth";
import { DETECTOR_STREAM_BASE } from "../../../../lib/api";
import s from "../../admin.module.css";
import { Forbidden } from "../../ui";

export const metadata: Metadata = { title: "Kamera" };
export const dynamic = "force-dynamic";

async function liveCameras(): Promise<string[] | null> {
  try {
    const res = await fetch(`${DETECTOR_STREAM_BASE}/cameras`, { cache: "no-store", signal: AbortSignal.timeout(2000) });
    return res.ok ? ((await res.json()) as { cameras: string[] }).cameras : null;
  } catch {
    return null;
  }
}

export default async function CameraPage() {
  const { user } = await requireUser();
  if (!user.roles.some((r) => r === "upt_k3l" || r === "system_admin")) return <Forbidden roles={user.roles} />;
  const cameras = await liveCameras();
  return (
    <>
      <div>
        <h1 className={s.h1}>Kamera</h1>
        <p className={s.lead}>
          Tayangan detector: kotak hijau slot kosong, merah slot terisi, kuning slot yang modelnya belum yakin, oranye mobil di zona larangan parkir beserta lama berhentinya.
          Gambar kamera hanya tampil di sini, tidak di web publik maupun layar.
        </p>
      </div>
      {cameras === null ? (
        <p className={s.card}>Detector belum berjalan. Jalankan <code>uv run markisha-detector run</code> di <code>services/detector</code>.</p>
      ) : cameras.length === 0 ? (
        <p className={s.card}>Detector berjalan, tetapi belum ada kamera yang mengirim gambar.</p>
      ) : (
        <div className={s.cctv}>
          {cameras.map((id) => (
            <figure key={id} className={s.card}>
              {/* Plain <img>: an MJPEG stream, which next/image cannot optimise. */}
              <img src={`/admin/kamera-stream/${id}`} alt={`Tayangan langsung ${id} dengan penanda slot`} className={s.cctvImg} />
              <figcaption className={s.mono}>{id}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </>
  );
}
