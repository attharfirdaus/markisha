// CCTV proxy to the detector's loopback stream server. Camera images stay inside the dashboard:
// only upt_k3l and system_admin may watch, and public pages never link here (N-04).
import { verifiedRoles } from "../../../../lib/admin/auth";
import { DETECTOR_STREAM_BASE } from "../../../../lib/api";

export const dynamic = "force-dynamic";

const CCTV_ROLES = ["upt_k3l", "system_admin"];

export async function GET(request: Request, { params }: { params: Promise<{ cameraId: string }> }) {
  const roles = await verifiedRoles();
  if (!roles) return new Response("Sesi tidak valid", { status: 401 });
  if (!roles.some((r) => CCTV_ROLES.includes(r))) return new Response("Tidak berwenang", { status: 403 });

  const { cameraId } = await params;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(cameraId)) return new Response("Kamera tidak dikenal", { status: 404 });
  const kind = new URL(request.url).searchParams.get("frame"); // "raw" (calibration), "overlay", or stream
  const suffix = kind === "raw" ? "raw.jpg" : kind === "overlay" ? "jpg" : "mjpg";

  let upstream: Response;
  try {
    upstream = await fetch(`${DETECTOR_STREAM_BASE}/cameras/${cameraId}.${suffix}`, { cache: "no-store", signal: request.signal });
  } catch {
    return new Response("Detector tidak berjalan", { status: 503 });
  }
  if (!upstream.ok || !upstream.body) return new Response("Belum ada gambar dari kamera ini", { status: 404 });
  return new Response(upstream.body, {
    headers: { "content-type": upstream.headers.get("content-type") ?? "image/jpeg", "cache-control": "no-store" },
  });
}
