import type { Metadata } from "next";
import { requireUser } from "../../../../lib/admin/auth";
import { getThresholds } from "../../../../lib/admin/store";
import s from "../../admin.module.css";
import { Forbidden } from "../../ui";
import { ThresholdsForm } from "./thresholds-form";

export const metadata: Metadata = { title: "Ambang & parameter" };

export default async function ThresholdsPage() {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  return (
    <>
      <div>
        <h1 className={s.h1}>Ambang &amp; parameter</h1>
        <p className={s.lead}>Aturan bisnis yang dipakai detector, web publik, dan Mode Acara. Batas nilai mengikuti kontrak API.</p>
      </div>
      <ThresholdsForm current={await getThresholds()} />
    </>
  );
}
