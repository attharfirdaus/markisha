import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../../../../lib/admin/auth";
import s from "../../../admin.module.css";
import { Forbidden } from "../../../ui";
import { LotForm } from "../lot-form";

export const metadata: Metadata = { title: "Tambah lot" };

export default async function NewLotPage() {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  return (
    <>
      <div>
        <p className={s.crumb}>
          <Link href="/admin/lot">Lot &amp; blok</Link> / Baru
        </p>
        <h1 className={s.h1}>Tambah lot</h1>
        <p className={s.lead}>Isi kapasitas sesuai daftar resmi UPT K3L. Blok kamera ditambahkan setelah lot tersimpan.</p>
      </div>
      <LotForm />
    </>
  );
}
