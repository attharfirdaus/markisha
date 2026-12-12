"use client";

import { useActionState } from "react";
import thresholdsSchema from "@markisha/contracts/schemas/domain/thresholds.schema.json";
import type { Thresholds } from "../../../../lib/admin/store";
import { saveThresholds, type FormState } from "../../actions";
import s from "../../admin.module.css";
import { Field } from "../../ui";

type Key = keyof Thresholds;
type Meta = { label: string; unit: string; hint: string };

// Labels are UI copy; bounds and defaults come from the contract schema.
const GROUPS: { title: string; fields: [Key, Meta][] }[] = [
  {
    title: "Deteksi slot",
    fields: [
      ["slot_overlap_threshold", { label: "Slot terisi jika tumpang tindih minimal", unit: "rasio 0–1", hint: "Bagian slot yang harus tertutup kotak mobil." }],
      ["slot_debounce_seconds", { label: "Tunggu sebelum status slot berubah", unit: "detik", hint: "Mencegah status berkedip saat mobil lewat." }],
      ["camera_heartbeat_seconds", { label: "Kamera melapor tiap", unit: "detik", hint: "Harus jauh lebih pendek dari batas data basi." }],
      ["stale_after_seconds", { label: "Data dianggap basi setelah", unit: "detik", hint: "Setelah itu lot tampil “Data tidak tersedia” di web publik." }],
    ],
  },
  {
    title: "Pelanggaran",
    fields: [["violation_minutes", { label: "Mobil di luar marka dilaporkan setelah", unit: "menit", hint: "Mobil yang berhenti lebih singkat tidak dihitung." }]],
  },
  {
    title: "Mode Acara",
    fields: [
      ["event_warning_pct", { label: "Beri tahu petugas saat kantong terisi", unit: "%", hint: "Berlaku untuk kantong acara selama Mode Acara." }],
      ["event_warning_cooldown_minutes", { label: "Jeda antarperingatan", unit: "menit", hint: "Paling banyak satu peringatan per kantong dalam jeda ini." }],
      ["event_announce_days_before", { label: "Umumkan acara", unit: "hari sebelumnya", hint: "Acara mulai tampil di web publik dan layar kampus." }],
      ["event_mode_lead_minutes", { label: "Mode Acara mulai", unit: "menit sebelum acara", hint: "Sejak saat itu kantong terdampak tampil sebagai “Area acara”." }],
    ],
  },
  {
    title: "Laporan",
    fields: [["review_period_days", { label: "Rentang laporan bawaan", unit: "hari", hint: "Dipakai Analitik dan Pelanggaran saat filter tanggal kosong." }]],
  },
];

type Prop = { type: string; minimum?: number; maximum?: number; exclusiveMinimum?: number; default: number };
const PROPS = thresholdsSchema.properties as Record<Key, Prop>;

export function ThresholdsForm({ current }: { current: Thresholds }) {
  const [state, action, pending] = useActionState(saveThresholds, { n: 0 } as FormState);
  const f = state.fields ?? {};

  return (
    <form key={state.n} action={action} className={`${s.card} ${s.form}`} noValidate>
      {state.error && (
        <p className={s.alert} role="alert">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className={s.success} role="status">
          {state.ok}
        </p>
      )}

      {GROUPS.map((g) => (
        <fieldset key={g.title} className={s.fieldset}>
          <legend className={s.legend}>{g.title}</legend>
          <div className={s.settings}>
            {g.fields.map(([key, meta]) => {
              const p = PROPS[key];
              const int = p.type === "integer";
              return (
                <Field
                  key={key}
                  name={key}
                  label={meta.label}
                  unit={meta.unit}
                  type="number"
                  inputMode={int ? "numeric" : "decimal"}
                  step={int ? 1 : 0.05}
                  min={p.minimum ?? p.exclusiveMinimum}
                  max={p.maximum}
                  required
                  defaultValue={state.values?.[key] ?? current[key]}
                  hint={
                    <>
                      {meta.hint} Bawaan: <span className="num">{p.default}</span>.
                    </>
                  }
                  error={f[key]}
                />
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className={s.actions}>
        <button type="submit" className={s.btn} disabled={pending}>
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
        <button
          type="submit"
          name="$intent"
          value="reset"
          className={s.btnGhost}
          disabled={pending}
          onClick={(e) => {
            if (!confirm("Kembalikan semua ambang ke nilai bawaan?")) e.preventDefault();
          }}
        >
          Pulihkan nilai bawaan
        </button>
      </div>
    </form>
  );
}
