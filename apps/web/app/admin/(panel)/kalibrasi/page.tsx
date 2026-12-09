import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../../../lib/admin/auth";
import { listBlocks, listLots, listSlots } from "../../../../lib/admin/store";
import s from "../../admin.module.css";
import { Forbidden } from "../../ui";

export const metadata: Metadata = { title: "Kalibrasi slot" };

export default async function CalibrationIndex() {
  const { user, allowed } = await requireUser("upt_k3l");
  if (!allowed) return <Forbidden roles={user.roles} />;
  const lots = await listLots();
  const rows = (
    await Promise.all(
      lots.map(async (lot) =>
        Promise.all((await listBlocks(lot.id)).map(async (b) => ({ lot, b, n: (await listSlots(b.id)).length }))),
      ),
    )
  ).flat();
  return (
    <>
      <div>
        <h1 className={s.h1}>Kalibrasi slot</h1>
        <p className={s.lead}>Gambar poligon tiap slot di atas tangkapan kamera blok. Poligon dipakai detector untuk mencocokkan mobil dengan slot (RB-03).</p>
      </div>
      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">Lot</th>
              <th scope="col">Blok</th>
              <th scope="col">Kamera</th>
              <th scope="col" className={s.numCell}>
                Slot
              </th>
              <th scope="col">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ lot, b, n }) => {
                return (
                  <tr key={b.id}>
                    <td>{lot.name}</td>
                    <td>
                      <strong>{b.name}</strong>
                      <br />
                      <span className={s.mono}>{b.id}</span>
                    </td>
                    <td>{b.camera_id ? <span className={s.mono}>{b.camera_id}</span> : <span className={s.badge}>Belum ada kamera</span>}</td>
                    <td className={`${s.numCell} num`}>{n === 0 ? <span className={s.badge}>Belum</span> : n}</td>
                    <td className={s.numCell}>
                      <Link href={`/admin/kalibrasi/${b.id}`} className={`${s.btnGhost} ${s.btnSmall}`} aria-label={`Kalibrasi ${lot.name} ${b.name}`}>
                        {n === 0 ? "Mulai kalibrasi" : "Ubah poligon"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </>
  );
}
