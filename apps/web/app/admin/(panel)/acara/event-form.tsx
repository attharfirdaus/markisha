"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { wibInput } from "../../../../lib/format";
import type { Event } from "../../../../lib/events";
import { removeEvent, saveEvent, type FormState } from "../../actions";
import s from "../../admin.module.css";
import { Field } from "../../ui";

const INIT: FormState = { n: 0 };

export type LotOption = { id: string; name: string; kind: "faculty_lot" | "event_pocket"; is_active: boolean };

export function EventForm({ event, lots, announceDays, leadMinutes }: { event?: Event; lots: LotOption[]; announceDays: number; leadMinutes: number }) {
  const [state, action, pending] = useActionState(saveEvent, INIT);
  const v = state.values;
  const f = state.fields ?? {};
  const val = (k: string, stored: string | undefined) => (v ? (v[k] ?? "") : (stored ?? ""));
  const checked = (k: string, stored: boolean) => (v ? v[k] === "on" : stored);

  const externals = event?.alternatives.filter((a) => "label" in a) ?? [];
  // Rows the user has open; after a failed submit, keep as many as were sent.
  const sentRows = v ? Object.keys(v).filter((k) => k.startsWith("ext_label_")).length : 0;
  const [rows, setRows] = useState(Math.max(1, externals.length, sentRows));

  // Event pockets first: they are what Mode Acara is for.
  const sorted = [...lots].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "event_pocket" ? -1 : 1));
  const internal = new Set(event?.alternatives.flatMap((a) => ("lot_id" in a ? [a.lot_id] : [])) ?? []);
  const affected = new Set(event?.affected_lot_ids ?? []);
  const minStart = wibInput(new Date(Date.now() + announceDays * 86_400_000).toISOString());

  return (
    <form key={state.n} action={action} className={`${s.card} ${s.form}`} noValidate>
      <input type="hidden" name="$id" value={event?.id ?? ""} />
      {state.error && (
        <p className={s.alert} role="alert">
          {state.error}
        </p>
      )}

      <fieldset className={s.fieldset}>
        <legend className={s.legend}>Acara</legend>
        <Field name="name" label="Nama acara" required maxLength={200} defaultValue={val("name", event?.name)} error={f.name} hint="Tampil di web publik dan layar kampus. Contoh: Wisuda Desember." />
        <div className={s.grid2}>
          <Field
            name="starts_at"
            label="Mulai (WIB)"
            type="datetime-local"
            required
            min={event ? undefined : minStart}
            defaultValue={val("starts_at", event && wibInput(event.starts_at))}
            error={f.starts_at}
            hint={`Paling lambat H-${announceDays}. Mode Acara aktif ${leadMinutes / 60} jam sebelum mulai.`}
          />
          <Field name="ends_at" label="Selesai (WIB)" type="datetime-local" required defaultValue={val("ends_at", event && wibInput(event.ends_at))} error={f.ends_at} />
        </div>
        <Field
          name="announce_from"
          label="Pengumuman tayang sejak (WIB)"
          type="datetime-local"
          defaultValue={val("announce_from", event && wibInput(event.announce_from))}
          error={f.announce_from}
          hint={`Kosongkan untuk otomatis ${announceDays} hari sebelum acara.`}
        />
      </fieldset>

      <fieldset className={s.fieldset} aria-describedby="affected-hint" aria-invalid={f.affected_lot_ids ? true : undefined}>
        <legend className={s.legend}>Kantong terdampak</legend>
        <p id="affected-hint" className={s.hint}>
          Berlabel “Area acara” di web dan layar selama Mode Acara.
        </p>
        <div className={s.checkGrid}>
          {sorted.map((l) => (
            <label key={l.id} className={s.check}>
              <input type="checkbox" name={`affected:${l.id}`} defaultChecked={checked(`affected:${l.id}`, affected.has(l.id))} />
              <span>
                {l.name}
                <span className={s.checkMeta}>{l.kind === "event_pocket" ? "Kantong acara" : "Lot fakultas"}{l.is_active ? "" : " · nonaktif"}</span>
              </span>
            </label>
          ))}
        </div>
        {f.affected_lot_ids && <p className={s.error}>{f.affected_lot_ids}</p>}
      </fieldset>

      <fieldset className={s.fieldset} aria-describedby="alt-hint">
        <legend className={s.legend}>Lokasi parkir alternatif</legend>
        <p id="alt-hint" className={s.hint}>
          Ditetapkan UPT K3L (RB-13). Lot di area kajian tampil dengan slot kosong dan diurutkan otomatis dari yang paling lega. Lokasi di luar area kajian tampil sebagai teks.
        </p>
        <div className={s.checkGrid}>
          {sorted.map((l) => (
            <label key={l.id} className={s.check}>
              <input type="checkbox" name={`alt:${l.id}`} defaultChecked={checked(`alt:${l.id}`, internal.has(l.id))} />
              {l.name}
            </label>
          ))}
        </div>
        {Array.from({ length: rows }, (_, i) => {
          const stored = externals[i] as { label: string; note?: string | null } | undefined;
          return (
            <div key={i} className={s.grid2}>
              <Field name={`ext_label_${i}`} label={rows > 1 ? `Lokasi di luar area kajian ${i + 1}` : "Lokasi di luar area kajian"} maxLength={120} defaultValue={val(`ext_label_${i}`, stored?.label)} hint="Contoh: Sabuga. Kosongkan jika tidak ada." />
              <Field name={`ext_note_${i}`} label="Catatan" maxLength={500} defaultValue={val(`ext_note_${i}`, stored?.note ?? undefined)} hint="Contoh: jalan kaki ±10 menit ke Aula." />
            </div>
          );
        })}
        <div>
          <button type="button" className={`${s.btnGhost} ${s.btnSmall}`} onClick={() => setRows((r) => r + 1)}>
            Tambah lokasi luar
          </button>
        </div>
        {f.alternatives && <p className={s.error}>{f.alternatives}</p>}
      </fieldset>

      <div className={s.actions}>
        <button type="submit" className={s.btn} disabled={pending}>
          {pending ? "Menyimpan…" : event ? "Simpan perubahan" : "Daftarkan acara"}
        </button>
        <Link href="/admin/acara" className={s.btnGhost}>
          Batal
        </Link>
      </div>
    </form>
  );
}

export function DeleteEvent({ event }: { event: Event }) {
  const [state, action, pending] = useActionState(removeEvent, INIT);
  return (
    <form
      action={action}
      className={`${s.card} ${s.form}`}
      onSubmit={(e) => {
        if (!confirm(`Hapus acara “${event.name}”? Pengumuman di web dan layar ikut hilang.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={event.id} />
      <div>
        <h2 className={s.legend}>Hapus acara</h2>
        <p className={s.hint}>Pengumuman, kalender, dan Mode Acara untuk acara ini berhenti tampil.</p>
      </div>
      {state.error && (
        <p className={s.alert} role="alert">
          {state.error}
        </p>
      )}
      <div className={s.actions}>
        <button type="submit" className={s.btnDanger} disabled={pending}>
          {pending ? "Menghapus…" : "Hapus acara"}
        </button>
      </div>
    </form>
  );
}
