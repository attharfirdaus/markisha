"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { Lot } from "../../../../lib/admin/store";
import { removeLot, saveLot, type FormState } from "../../actions";
import s from "../../admin.module.css";
import { Field } from "../../ui";

const INIT: FormState = { n: 0 };

export function LotForm({ lot }: { lot?: Lot }) {
  const [state, action, pending] = useActionState(saveLot, INIT);
  const v = state.values;
  const f = state.fields ?? {};
  // After a failed submit show exactly what was typed; otherwise the stored lot.
  const val = (k: string, stored: unknown) => (v ? v[k] ?? "" : stored === undefined ? "" : String(stored));

  return (
    <form key={state.n} action={action} className={`${s.card} ${s.form}`} noValidate>
      <input type="hidden" name="$mode" value={lot ? "edit" : "create"} />
      {state.error && (
        <p className={s.alert} role="alert">
          {state.error}
        </p>
      )}

      <fieldset className={s.fieldset}>
        <legend className={s.legend}>Identitas</legend>
        <div className={s.grid2}>
          <Field name="name" label="Nama lot" required maxLength={120} defaultValue={val("name", lot?.name)} error={f.name} />
          <Field
            name="id"
            label="ID lot"
            required
            readOnly={!!lot}
            spellCheck={false}
            autoCapitalize="none"
            maxLength={64}
            defaultValue={lot ? lot.id : val("id", "")}
            hint={lot ? "ID tidak bisa diubah: dipakai blok, acara, dan layar." : "Huruf kecil, angka, tanda hubung. Contoh: labtek-5."}
            error={f.id}
          />
        </div>
        <div className={s.field}>
          <label htmlFor="kind" className={s.label}>
            Jenis
          </label>
          <select id="kind" name="kind" className={s.input} defaultValue={val("kind", lot?.kind ?? "faculty_lot")} aria-invalid={f.kind ? true : undefined}>
            <option value="faculty_lot">Lot fakultas</option>
            <option value="event_pocket">Kantong acara (Mode Acara)</option>
          </select>
          {f.kind && <p className={s.error}>{f.kind}</p>}
        </div>
      </fieldset>

      <fieldset className={s.fieldset}>
        <legend className={s.legend}>Kapasitas &amp; lokasi</legend>
        <div className={s.grid2}>
          <Field
            name="capacity_official"
            label="Kapasitas resmi"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            unit="slot"
            required
            defaultValue={val("capacity_official", lot?.capacity_official)}
            error={f.capacity_official}
          />
          <Field name="lat" label="Lintang" type="number" step="any" min={-90} max={90} required defaultValue={val("lat", lot?.location.lat)} error={f.lat} hint="Contoh: -6.8907" />
          <Field name="lng" label="Bujur" type="number" step="any" min={-180} max={180} required defaultValue={val("lng", lot?.location.lng)} error={f.lng} hint="Contoh: 107.6101" />
        </div>
        <label className={s.check}>
          <input type="checkbox" name="is_active" defaultChecked={v ? v.is_active === "on" : (lot?.is_active ?? true)} />
          Aktif (tampil di web publik dan layar kampus)
        </label>
      </fieldset>

      <div className={s.actions}>
        <button type="submit" className={s.btn} disabled={pending}>
          {pending ? "Menyimpan…" : lot ? "Simpan perubahan" : "Tambah lot"}
        </button>
        <Link href="/admin/lot" className={s.btnGhost}>
          Batal
        </Link>
      </div>
    </form>
  );
}

export function DeleteLot({ lot }: { lot: Lot }) {
  const [state, action, pending] = useActionState(removeLot, INIT);
  return (
    <form
      action={action}
      className={`${s.card} ${s.form}`}
      onSubmit={(e) => {
        if (!confirm(`Hapus lot “${lot.name}”? Tindakan ini tidak bisa dibatalkan.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={lot.id} />
      <div>
        <h2 className={s.legend}>Hapus lot</h2>
        <p className={s.hint}>Hanya bisa jika tidak ada blok kamera, acara, atau layar yang memakai lot ini. Jika masih dipakai, nonaktifkan saja.</p>
      </div>
      {state.error && (
        <p className={s.alert} role="alert">
          {state.error}
        </p>
      )}
      <div className={s.actions}>
        <button type="submit" className={s.btnDanger} disabled={pending}>
          {pending ? "Menghapus…" : "Hapus lot"}
        </button>
      </div>
    </form>
  );
}
