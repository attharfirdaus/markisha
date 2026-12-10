import { API_BASE } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

const LABELS = { acknowledge: "diterima", resolve: "selesai" } as const;

function page(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Markisha</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: #f6f8fb; color: #0f172a; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { width: min(420px, 100%); padding: 24px; border: 1px solid #e2e8f0; border-radius: 14px; background: #fff; box-shadow: 0 1px 2px rgb(15 23 42 / 0.06); }
  .logo { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 10px; background: #0f172a; color: #fff; font-weight: 800; margin-bottom: 16px; }
  h1 { margin: 0 0 8px; font-size: 22px; }
  p { margin: 0 0 18px; color: #475569; line-height: 1.5; }
  a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border-radius: 8px; background: #1d4ed8; color: #fff; font-weight: 600; text-decoration: none; }
  @media (prefers-color-scheme: dark) { body { background: #0b1120; color: #f1f5f9; } main { background: #111827; border-color: #1f2a3d; } p { color: #94a3b8; } a { background: #93c5fd; color: #0b1120; } .logo { background: #f1f5f9; color: #0b1120; } }
</style>
</head>
<body>
<main>
<div class="logo">M</div>
<h1>${title}</h1>
<p>${body}</p>
<a href="/">Kembali ke Markisha</a>
</main>
</body>
</html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ notificationId: string; action: string }> },
) {
  const { notificationId, action } = await params;
  if (action !== "acknowledge" && action !== "resolve") {
    return page("Aksi tidak dikenal", "Tautan ini tidak valid.", 404);
  }
  const token = new URL(request.url).searchParams.get("token");
  if (!token) return page("Token tidak ada", "Tautan ini tidak lengkap.", 401);

  const upstream = await fetch(
    `${API_BASE}/officer/notifications/${encodeURIComponent(notificationId)}/${action}?token=${encodeURIComponent(token)}`,
    { method: "POST", cache: "no-store", signal: AbortSignal.timeout(5_000) },
  ).catch(() => null);

  if (!upstream) return page("API tidak tersedia", "Coba lagi beberapa saat.", 503);
  if (!upstream.ok) {
    const detail =
      upstream.status === 409
        ? "Tautan ini sudah dipakai atau laporan sudah ditutup."
        : "Tautan mungkin sudah kedaluwarsa.";
    return page("Tidak bisa memperbarui laporan", detail, upstream.status === 409 ? 409 : 401);
  }
  return page("Laporan diperbarui", `Laporan sudah ${LABELS[action]}.`, 200);
}
