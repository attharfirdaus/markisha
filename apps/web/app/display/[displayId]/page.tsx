import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDisplayPayload, getEventMode, toScenario } from "../../../lib/public-data";
import { KioskBoard } from "./kiosk-board";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ displayId: string }> }): Promise<Metadata> {
  const { displayId } = await params;
  return { title: `Layar ${displayId}` };
}

export default async function DisplayPage({
  params,
  searchParams,
}: {
  params: Promise<{ displayId: string }>;
  searchParams: Promise<{ skenario?: string }>;
}) {
  const { displayId } = await params;
  const scenario = toScenario((await searchParams).skenario);
  const [payload, eventMode] = await Promise.all([getDisplayPayload(displayId, scenario), getEventMode(scenario)]);
  if (!payload) notFound();
  return <KioskBoard payload={payload} eventMode={eventMode} />;
}
