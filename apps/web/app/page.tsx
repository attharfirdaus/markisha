import { apiGet } from "../lib/api";

// Placeholder for the public page (WEB-01). Rendered per request so the build never needs the API.
export const dynamic = "force-dynamic";

export default async function PublicHome() {
  let status: string;
  try {
    const health = await apiGet("/health");
    status = `API ${health.status} (kontrak ${health.api_version})`;
  } catch {
    status = "API tidak tersedia";
  }
  return (
    <main>
      <h1>Markisha</h1>
      <p>Ketersediaan parkir fakultas — segera hadir.</p>
      <p>{status}</p>
    </main>
  );
}
