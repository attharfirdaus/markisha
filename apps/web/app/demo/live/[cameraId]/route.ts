import { DETECTOR_STREAM_BASE } from "../../../../lib/api";
import { DEMO_CAMERA_IDS } from "../../../../lib/demo-cameras";

export const dynamic = "force-dynamic";

/**
 * Demo-only MJPEG proxy. It only accepts the four committed demo cameras. The default public
 * page does not load this route; each card's "Lihat kamera live" button opens only its own stream.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cameraId: string }> },
) {
  const { cameraId } = await params;
  if (!DEMO_CAMERA_IDS.has(cameraId)) {
    return new Response("Kamera demo tidak dikenal", { status: 404 });
  }

  const upstream = await fetch(`${DETECTOR_STREAM_BASE}/cameras/${cameraId}.mjpg`, {
    cache: "no-store",
  }).catch(() => null);
  if (!upstream?.ok || !upstream.body) {
    return new Response("Detector tidak berjalan", { status: 503 });
  }

  return new Response(upstream.body, {
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "image/jpeg",
      "cache-control": "no-store",
    },
  });
}
