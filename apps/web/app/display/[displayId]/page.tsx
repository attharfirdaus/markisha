// Placeholder for the screen view (WEB-01). Will render GET /public/displays/{display_id}.
export default async function DisplayPage({ params }: { params: Promise<{ displayId: string }> }) {
  const { displayId } = await params;
  return (
    <main>
      <h1>Layar {displayId}</h1>
      <p>Segera hadir.</p>
    </main>
  );
}
