import { getEventMode, getLotSnapshots, getPredictions, getPublicEvents, toScenario } from "../lib/public-data";
import { PublicHome } from "./public-home";

// Rendered per request: availability is live data.
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ skenario?: string }> }) {
  const scenario = toScenario((await searchParams).skenario);
  const [lots, eventMode, events, predictions] = await Promise.all([
    getLotSnapshots(scenario),
    getEventMode(scenario),
    getPublicEvents(scenario),
    getPredictions(scenario),
  ]);
  return (
    <PublicHome
      lots={lots}
      eventMode={eventMode}
      events={events}
      predictions={predictions}
      generatedAt={eventMode.generated_at}
    />
  );
}
