import { getEventMode, getForecasts, getLotSnapshots, getPredictions, getPublicEvents, toScenario } from "../lib/public-data";
import { PublicHome } from "./public-home";

// Rendered per request: availability is live data.
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ skenario?: string; demo?: string }> }) {
  const q = await searchParams;
  const scenario = toScenario(q.skenario);
  const demoLive = q.demo === "live";
  const [lots, eventMode, events, predictions, forecasts] = await Promise.all([
    getLotSnapshots(scenario),
    getEventMode(scenario),
    getPublicEvents(scenario),
    getPredictions(scenario),
    getForecasts(scenario),
  ]);
  return (
    <PublicHome
      lots={lots}
      eventMode={eventMode}
      events={events}
      predictions={predictions}
      forecasts={forecasts}
      demoLive={demoLive}
      generatedAt={eventMode.generated_at}
    />
  );
}
