import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../../../../lib/admin/auth";
import { getThresholds, listLots } from "../../../../../lib/admin/store";
import s from "../../../admin.module.css";
import { Forbidden } from "../../../ui";
import { EventForm } from "../event-form";

export const metadata: Metadata = { title: "Daftarkan acara" };

export default async function NewEventPage() {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  const [lots, t] = await Promise.all([listLots(), getThresholds()]);
  return (
    <>
      <div>
        <p className={s.crumb}>
          <Link href="/admin/acara">Acara</Link> / Baru
        </p>
        <h1 className={s.h1}>Daftarkan acara</h1>
        <p className={s.lead}>Daftarkan paling lambat H-{t.event_announce_days_before} agar pengumuman sempat tayang di web publik dan layar kampus.</p>
      </div>
      <EventForm lots={lots} announceDays={t.event_announce_days_before} leadMinutes={t.event_mode_lead_minutes} />
    </>
  );
}
