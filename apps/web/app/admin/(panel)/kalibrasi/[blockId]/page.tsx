import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "../../../../../lib/admin/auth";
import { getBlock, getLot, listSlots } from "../../../../../lib/admin/store";
import s from "../../../admin.module.css";
import { Forbidden } from "../../../ui";
import { PolygonEditor } from "./polygon-editor";

export const metadata: Metadata = { title: "Kalibrasi poligon" };

export default async function CalibrationPage({ params }: { params: Promise<{ blockId: string }> }) {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  const block = await getBlock((await params).blockId);
  if (!block) notFound();
  const [lot, slots] = await Promise.all([getLot(block.lot_id), listSlots(block.id)]);
  return (
    <>
      <div>
        <p className={s.crumb}>
          <Link href="/admin/kalibrasi">Kalibrasi slot</Link> / {lot?.name ?? block.lot_id}
        </p>
        <h1 className={s.h1}>
          {lot?.name} · {block.name}
        </h1>
      </div>
      <PolygonEditor block={block} initial={slots} />
    </>
  );
}
