import type { Metadata } from "next";
import { requireUser } from "../../../../lib/admin/auth";
import { DETECTOR_STREAM_BASE } from "../../../../lib/api";
import s from "../../admin.module.css";
import { PageHead, Forbidden } from "../../ui";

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
      <PageHead
        eyebrow="Parkir"
        title="Kamera"
        lead="Tayangan langsung dari detector. Gambar kamera hanya tampil di sini, tidak di web publik atau layar."
        facts={cameras ? [{ label: "Kamera mengirim gambar", value: cameras.length }] : undefined}
      />
      <ul className={s.legendInline} aria-label="Arti warna kotak">
        <li data-tone="free">Hijau: slot kosong</li>
        <li data-tone="occupied">Merah: slot terisi</li>
        <li data-tone="uncertain">Kuning: model belum yakin</li>
        <li data-tone="violation">Oranye: mobil di zona larangan, dengan lama berhenti</li>
      </ul>
      {cameras === null ? (
        <p className={s.card}>
          <strong>Detector tidak terhubung.</strong> Jalankan <code>uv run markisha-detector run</code> di <code>services/detector</code>, lalu muat ulang halaman ini.
        </p>
      ) : cameras.length === 0 ? (
        <p className={s.card}>
          <strong>Belum ada gambar.</strong> Detector berjalan, tetapi belum ada kamera yang mengirim frame. Periksa daftar kamera di <code>demo/cameras.json</code>.
        </p>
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
