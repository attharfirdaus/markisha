import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../../../lib/admin/auth";
import { listBlocks, listLots } from "../../../../lib/admin/store";
import s from "../../admin.module.css";
import { Forbidden } from "../../ui";

export const metadata: Metadata = { title: "Lot parkir" };

const KIND_LABEL = { faculty_lot: "Lot fakultas", event_pocket: "Kantong acara" } as const;

export default async function LotsPage({ searchParams }: { searchParams: Promise<{ disimpan?: string; dihapus?: string }> }) {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  const { disimpan, dihapus } = await searchParams;
  const lots = await listLots();
  const blockCounts = await Promise.all(lots.map(async (l) => (await listBlocks(l.id)).length));

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1 className={s.h1}>Lot parkir</h1>
          <p className={s.lead}>Kapasitas resmi dari daftar UPT K3L. Lot nonaktif tidak tampil di web publik dan layar kampus.</p>
        </div>
        <Link href="/admin/lot/baru" className={s.btn}>
          Tambah lot
        </Link>
      </div>

      {(disimpan || dihapus) && (
        <p className={s.success} role="status">
          {disimpan ? `Lot “${disimpan}” tersimpan.` : `Lot “${dihapus}” dihapus.`}
        </p>
      )}

      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">Nama</th>
              <th scope="col">Jenis</th>
              <th scope="col" className={s.numCell}>
                Kapasitas resmi
              </th>
              <th scope="col" className={s.numCell}>
                Blok kamera
              </th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lots.map((lot, i) => (
              <tr key={lot.id}>
                <td>
                  <strong>{lot.name}</strong>
                  <br />
                  <span className={s.mono}>{lot.id}</span>
                </td>
                <td>
                  <span className={s.badge} data-tone={lot.kind === "event_pocket" ? "event" : undefined}>
                    {KIND_LABEL[lot.kind]}
                  </span>
                </td>
                <td className={`${s.numCell} num`}>{lot.capacity_official}</td>
                <td className={`${s.numCell} num`}>{blockCounts[i]}</td>
                <td>
                  <span className={s.badge} data-tone={lot.is_active ? "on" : undefined}>
                    {lot.is_active ? "Aktif" : "Nonaktif"}
                  </span>
                </td>
                <td className={s.numCell}>
                  <Link href={`/admin/lot/${lot.id}`} className={`${s.btnGhost} ${s.btnSmall}`} aria-label={`Ubah ${lot.name}`}>
                    Ubah
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
