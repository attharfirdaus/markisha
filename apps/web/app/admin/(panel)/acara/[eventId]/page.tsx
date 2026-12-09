import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "../../../../../lib/admin/auth";
import { getThresholds, listLots } from "../../../../../lib/admin/store";
import { getEvent } from "../../../../../lib/events";
import s from "../../../admin.module.css";
import { Forbidden } from "../../../ui";
import { DeleteEvent, EventForm } from "../event-form";

export const metadata: Metadata = { title: "Ubah acara" };

export default async function EditEventPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  const { eventId } = await params;
  const event = await getEvent(eventId);
  if (!event) notFound();
  const [lots, t] = await Promise.all([listLots(), getThresholds()]);
  return (
    <>
      <div>
        <p className={s.crumb}>
          <Link href="/admin/acara">Mode Acara</Link> / {event.name}
        </p>
        <h1 className={s.h1}>{event.name}</h1>
      </div>
      <EventForm event={event} lots={lots} announceDays={t.event_announce_days_before} leadMinutes={t.event_mode_lead_minutes} />
      <DeleteEvent event={event} />
    </>
  );
}
