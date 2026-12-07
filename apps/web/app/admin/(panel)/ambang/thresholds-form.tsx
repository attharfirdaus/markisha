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
      ["slot_overlap_threshold", { label: "Ambang overlap mobil–slot", unit: "rasio", hint: "RB-03. Slot terisi bila overlap kotak mobil dengan poligon ≥ nilai ini (0–1)." }],
      ["slot_debounce_seconds", { label: "Debounce perubahan slot", unit: "detik", hint: "RB-04. Perubahan harus bertahan selama ini sebelum diumumkan." }],
      ["camera_heartbeat_seconds", { label: "Interval heartbeat kamera", unit: "detik", hint: "Harus jauh di bawah batas data basi." }],
      ["stale_after_seconds", { label: "Batas data basi", unit: "detik", hint: "RB-07. Lebih lama dari ini, lot tampil “Data tidak tersedia”." }],
    ],
  },
  {
    title: "Pelanggaran",
    fields: [["violation_minutes", { label: "Parkir di luar slot", unit: "menit", hint: "RB-06. Mobil tanpa slot dianggap pelanggaran setelah selama ini." }]],
  },
  {
    title: "Mode Acara",
    fields: [
      ["event_warning_pct", { label: "Peringatan dini kantong", unit: "%", hint: "RB-14. Okupansi kantong acara yang memicu pesan ke petugas." }],
      ["event_warning_cooldown_minutes", { label: "Jeda antar-peringatan", unit: "menit", hint: "RB-15. Maksimal satu peringatan per kantong per jeda ini." }],
      ["event_announce_days_before", { label: "Umumkan acara", unit: "hari sebelumnya", hint: "RB-12. Acara tampil di web publik sejak H-sekian." }],
      ["event_mode_lead_minutes", { label: "Mode Acara mulai", unit: "menit sebelum acara", hint: "§5.3. Kantong ditandai “Area acara” sejak waktu ini." }],
    ],
  },
  {
    title: "Laporan",
    fields: [["review_period_days", { label: "Periode tinjauan bawaan", unit: "hari", hint: "§5.2 Modul C. Rentang bawaan dashboard laporan." }]],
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
          <div className={s.grid2}>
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
          {pending ? "Menyimpan…" : "Simpan ambang"}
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
