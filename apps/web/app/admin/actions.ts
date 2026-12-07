"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canConfigure, endSession, startSession, verify, DUMMY_AUTH } from "../../lib/admin/auth";
import { check, type FieldErrors } from "../../lib/admin/contract";
import * as store from "../../lib/admin/store";

export type FormState = {
  /** Bumped per submit so the form remounts with the submitted values as defaults. */
  n: number;
  error?: string;
  fields?: FieldErrors;
  values?: Record<string, string>;
  ok?: string;
};

const DENIED = "Akun ini tidak punya akses konfigurasi (khusus UPT K3L).";
const values = (fd: FormData) => Object.fromEntries([...fd].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
// Empty → missing (so "required" fires); non-numeric text stays a string (so "type" fires).
const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? undefined : Number.isFinite(Number(v)) ? Number(v) : v);

// ---------------------------------------------------------------- auth

export async function login(prev: FormState, fd: FormData): Promise<FormState> {
  const n = prev.n + 1;
  const body = { username: String(fd.get("username") ?? "").trim(), password: String(fd.get("password") ?? "") };
  const fields = check("loginRequest", body);
  if (fields) return { n, fields, values: { username: body.username } };
  if (!DUMMY_AUTH) return { n, error: "Login sementara dinonaktifkan di produksi. Sambungkan ke API autentikasi.", values: { username: body.username } };
  const user = verify(body.username, body.password);
  if (!user) return { n, error: "Nama pengguna atau kata sandi salah.", values: { username: body.username } };
  await startSession(user);
  redirect("/admin");
}

export async function logout() {
  await endSession();
  redirect("/admin/login");
}

// ---------------------------------------------------------------- lots

export async function saveLot(prev: FormState, fd: FormData): Promise<FormState> {
  const n = prev.n + 1;
  const v = values(fd);
  if (!(await canConfigure())) return { n, error: DENIED, values: v };
  const editing = fd.get("$mode") === "edit";
  const fieldsOf = {
    name: v.name?.trim(),
    kind: v.kind,
    location: { lat: num(fd.get("lat")), lng: num(fd.get("lng")) },
    capacity_official: num(fd.get("capacity_official")),
    is_active: fd.get("is_active") === "on",
  };
  const id = v.id?.trim() ?? "";
  const errors = editing ? check("lotPatch", fieldsOf) : check("lot", { id, ...fieldsOf });
  if (!editing && !errors && store.getLot(id)) return { n, fields: { id: "ID sudah dipakai lot lain." }, values: v };
  if (errors) {
    // Form fields are flat; map location.lat → lat.
    const fields = Object.fromEntries(Object.entries(errors).map(([k, m]) => [k.replace(/^location\./, ""), m]));
    return { n, fields, values: v, error: "Periksa kembali isian yang ditandai." };
  }
  const lot = fieldsOf as Omit<store.Lot, "id">;
  if (editing) store.patchLot(id, lot);
  else store.createLot({ id, ...lot });
  redirect(`/admin/lot?disimpan=${encodeURIComponent(id)}`);
}

export async function removeLot(prev: FormState, fd: FormData): Promise<FormState> {
  const n = prev.n + 1;
  if (!(await canConfigure())) return { n, error: DENIED };
  const id = String(fd.get("id"));
  if (store.deleteLot(id) === "conflict")
    return { n, error: "Lot masih punya blok kamera, jadi tidak bisa dihapus. Nonaktifkan lot ini sebagai gantinya." };
  redirect(`/admin/lot?dihapus=${encodeURIComponent(id)}`);
}

// ---------------------------------------------------------------- thresholds

export async function saveThresholds(prev: FormState, fd: FormData): Promise<FormState> {
  const n = prev.n + 1;
  const v = values(fd);
  if (!(await canConfigure())) return { n, error: DENIED, values: v };
  const at = new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
  if (fd.get("$intent") === "reset") {
    store.putThresholds({ ...store.DEFAULT_THRESHOLDS });
    revalidatePath("/admin/ambang");
    return { n, ok: `Nilai bawaan dipulihkan pukul ${at} WIB.` };
  }
  const t = Object.fromEntries(Object.keys(store.DEFAULT_THRESHOLDS).map((k) => [k, num(fd.get(k))]));
  const fields = check("thresholds", t) ?? {};
  // Schema note: heartbeat must stay well below the stale window, or live lots flicker to "unavailable".
  if (!fields.camera_heartbeat_seconds && !fields.stale_after_seconds && Number(t.camera_heartbeat_seconds) * 2 > Number(t.stale_after_seconds))
    fields.camera_heartbeat_seconds = "Maksimal setengah dari batas data basi, agar lot aktif tidak berkedip jadi “Data tidak tersedia”.";
  if (Object.keys(fields).length) return { n, fields, values: v, error: "Periksa kembali isian yang ditandai." };
  store.putThresholds(t as store.Thresholds);
  revalidatePath("/admin/ambang");
  return { n, ok: `Tersimpan pukul ${at} WIB. Detector memakai nilai baru pada sinkronisasi berikutnya.` };
}

// ---------------------------------------------------------------- slots (calibration)

export type SlotSaveResult = { ok: true; slots: store.Slot[] } | { ok: false; error: string; fields?: FieldErrors };

export async function saveSlots(blockId: string, slots: store.SlotInput[]): Promise<SlotSaveResult> {
  if (!(await canConfigure())) return { ok: false, error: DENIED };
  if (!store.getBlock(blockId)) return { ok: false, error: "Blok tidak ditemukan." };
  const body = { slots: slots.map((s) => ({ ...s, reserved_label: s.is_reserved ? s.reserved_label || null : null })) };
  const fields = check("slotReplace", body) ?? {};
  // Uniqueness is a server rule the schema cannot express.
  const seen = { id: new Map<string, number>(), code: new Map<string, number>() };
  body.slots.forEach((s, i) => {
    for (const k of ["id", "code"] as const) {
      if (seen[k].has(s[k])) fields[`slots.${i}.${k}`] ??= `${k === "id" ? "ID" : "Kode"} sama dengan slot lain.`;
      seen[k].set(s[k], i);
    }
  });
  if (Object.keys(fields).length) return { ok: false, error: "Beberapa slot belum valid.", fields };
  return { ok: true, slots: store.replaceSlots(blockId, body.slots) };
}
