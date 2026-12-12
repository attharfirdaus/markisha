import type { Metadata } from "next";
import { requireUser } from "../../../../lib/admin/auth";
import { getThresholds } from "../../../../lib/admin/store";
import s from "../../admin.module.css";
import { PageHead, Forbidden } from "../../ui";
import { ThresholdsForm } from "./thresholds-form";

export const metadata: Metadata = { title: "Ambang" };

export default async function ThresholdsPage() {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  return (
    <>
      <PageHead
        eyebrow="Parkir"
        title="Ambang"
        lead="Angka yang menentukan kapan slot dianggap terisi, kapan data dianggap basi, dan kapan petugas diberi tahu. Perubahan langsung dipakai detector dan web publik."
      />
      <ThresholdsForm current={await getThresholds()} />
    </>
  );
}
