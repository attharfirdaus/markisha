import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "../../../../../lib/admin/auth";
import { getLot } from "../../../../../lib/admin/store";
import s from "../../../admin.module.css";
import { Forbidden } from "../../../ui";
import { DeleteLot, LotForm } from "../lot-form";

export const metadata: Metadata = { title: "Ubah lot" };

export default async function EditLotPage({ params }: { params: Promise<{ lotId: string }> }) {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  const lot = await getLot((await params).lotId);
  if (!lot) notFound();
  return (
    <>
      <div>
        <p className={s.crumb}>
          <Link href="/admin/lot">Lot parkir</Link> / {lot.name}
        </p>
        <h1 className={s.h1}>Ubah {lot.name}</h1>
      </div>
      <LotForm lot={lot} />
      <DeleteLot lot={lot} />
    </>
  );
}
