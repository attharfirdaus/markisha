"use client";

import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import type { Block, Slot, SlotInput } from "../../../../../lib/admin/store";
import { saveSlots, type SlotSaveResult } from "../../../actions";
import a from "../../../admin.module.css";
import s from "./editor.module.css";

type Pt = [number, number];
type Drag = { slot: number; vertex: number; start: Pt; orig: Pt[]; moved: boolean };

// The frame is the detector's live full-resolution snapshot when it runs, else a placeholder or a local upload.
const DEFAULT_FRAME = { url: null as string | null, w: 1280, h: 720 };

const toInput = ({ block_id: _, ...rest }: Slot): SlotInput => rest;
const centroid = (p: Pt[]): Pt => [p.reduce((t, q) => t + q[0], 0) / p.length, p.reduce((t, q) => t + q[1], 0) / p.length];
const isTyping = (el: EventTarget) => el instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(el.tagName);

export function PolygonEditor({ block, initial }: { block: Block; initial: Slot[] }) {
  const [slots, setSlots] = useState<SlotInput[]>(() => initial.map(toInput));
  const [sel, setSel] = useState<number | null>(initial.length ? 0 : null);
  const [draft, setDraft] = useState<Pt[] | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [frame, setFrame] = useState(DEFAULT_FRAME);
  const [dirty, setDirty] = useState(false);
  const [result, setResult] = useState<SlotSaveResult | null>(null);
  const [announce, setAnnounce] = useState("");
  const [pending, startTransition] = useTransition();
  const history = useRef<SlotInput[][]>([]);
  const drag = useRef<Drag | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const W = frame.w;
  const H = frame.h;
  const clamp = ([x, y]: Pt): Pt => [Math.min(W, Math.max(0, Math.round(x))), Math.min(H, Math.max(0, Math.round(y)))];
  const handleR = W / 110;

  // Leaving with unsaved polygons loses calibration work.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => () => void (frame.url && URL.revokeObjectURL(frame.url)), [frame.url]);
  useEffect(() => {
    if (!block.camera_id) return;
    let live = true;
    fetch(`/admin/kamera-stream/${block.camera_id}?frame=raw`, { cache: "no-store" })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => live && blob && loadFrame(blob, "dari detector"))
      .catch(() => {}); // detector not running: keep the placeholder
    return () => void (live = false);
  }, [block.camera_id]);

  function commit(next: SlotInput[], note?: string) {
    history.current.push(slots);
    setSlots(next);
    setDirty(true);
    setResult(null);
    if (note) setAnnounce(note);
  }
  const update = (i: number, patch: Partial<SlotInput>) => commit(slots.map((sl, j) => (j === i ? { ...sl, ...patch } : sl)));
  const setPoly = (i: number, polygon: Pt[]) => setSlots((cur) => cur.map((sl, j) => (j === i ? { ...sl, polygon } : sl)));

  function undo() {
    if (draft) return setDraft(draft.length > 1 ? draft.slice(0, -1) : null);
    const prev = history.current.pop();
    if (!prev) return;
    setSlots(prev);
    setSel((i) => (i !== null && i < prev.length ? i : prev.length ? 0 : null));
    setDirty(true);
    setAnnounce("Perubahan terakhir dibatalkan.");
  }

  function nextCode() {
    const nums = slots.map((sl) => Number(sl.code.match(/(\d+)$/)?.[1] ?? 0));
    const prefix = slots.at(-1)?.code.match(/^\D*/)?.[0] || "A";
    return `${prefix}${String(Math.max(0, ...nums) + 1).padStart(2, "0")}`;
  }
  const autoId = (code: string) => `${block.id}-${code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

  function finishDraft(points = draft) {
    if (!points || points.length < 3) return;
    const code = nextCode();
    commit([...slots, { id: autoId(code), code, polygon: points, is_reserved: false, reserved_label: null }], `Slot ${code} ditambahkan.`);
    setSel(slots.length);
    setDraft(null);
    setCursor(null);
  }

  function removeSlot(i: number) {
    const code = slots[i].code;
    commit(
      slots.filter((_, j) => j !== i),
      `Slot ${code} dihapus. Tekan Ctrl+Z untuk membatalkan.`,
    );
    setSel(slots.length > 1 ? Math.max(0, i - 1) : null);
  }

  const toFrame = (e: { clientX: number; clientY: number }): Pt => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return clamp([p.x, p.y]);
  };

  function startDrag(e: PointerEvent, slot: number, vertex: number, insertAt?: number) {
    if (draft) return;
    e.stopPropagation();
    svg.current!.focus({ preventScroll: true }); // keep Ctrl+Z / arrows working after a mouse edit
    let orig = slots[slot].polygon as Pt[];
    history.current.push(slots);
    if (insertAt !== undefined) {
      orig = [...orig.slice(0, insertAt), toFrame(e), ...orig.slice(insertAt)];
      setPoly(slot, orig);
      setDirty(true);
    }
    setSel(slot);
    drag.current = { slot, vertex: insertAt ?? vertex, start: toFrame(e), orig, moved: insertAt !== undefined };
    svg.current!.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent) {
    const pt = toFrame(e);
    if (draft) return setCursor(pt);
    const d = drag.current;
    if (!d) return;
    d.moved = true;
    if (d.vertex >= 0) setPoly(d.slot, d.orig.map((q, j) => (j === d.vertex ? pt : q)));
    else {
      // Move the whole slot, but never push any corner off the frame.
      const xs = d.orig.map((q) => q[0]);
      const ys = d.orig.map((q) => q[1]);
      const dx = Math.min(W - Math.max(...xs), Math.max(-Math.min(...xs), pt[0] - d.start[0]));
      const dy = Math.min(H - Math.max(...ys), Math.max(-Math.min(...ys), pt[1] - d.start[1]));
      setPoly(d.slot, d.orig.map(([x, y]) => [x + dx, y + dy]));
    }
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) history.current.pop(); // a click, not an edit
    else {
      setDirty(true);
      setResult(null);
    }
  }

  function onCanvasPointerDown(e: PointerEvent) {
    svg.current!.focus({ preventScroll: true });
    if (!draft) return setSel(null);
    const pt = toFrame(e);
    const first = draft[0];
    if (draft.length >= 3 && Math.hypot(pt[0] - first[0], pt[1] - first[1]) <= handleR * 1.6) return finishDraft();
    setDraft([...draft, pt]);
  }

  const nudge = (e: KeyboardEvent): Pt | null => {
    const step = e.shiftKey ? 10 : 1;
    const d: Record<string, Pt> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    return d[e.key] ?? null;
  };

  function onKeyDown(e: KeyboardEvent) {
    if (isTyping(e.target)) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      return undo();
    }
    if (e.key === "Escape") return draft ? (setDraft(null), setCursor(null), setAnnounce("Menggambar dibatalkan.")) : setSel(null);
    if (e.key === "Enter" && draft) return finishDraft();
    if (e.key.toLowerCase() === "n" && !draft) return startDraw();
    if (draft || sel === null) return;
    if (e.key === "Delete" || e.key === "Backspace") return removeSlot(sel);
    const d = nudge(e);
    if (d) {
      e.preventDefault();
      const poly = slots[sel].polygon as Pt[];
      const xs = poly.map((q) => q[0]);
      const ys = poly.map((q) => q[1]);
      const dx = Math.min(W - Math.max(...xs), Math.max(-Math.min(...xs), d[0]));
      const dy = Math.min(H - Math.max(...ys), Math.max(-Math.min(...ys), d[1]));
      update(sel, { polygon: poly.map(([x, y]) => [x + dx, y + dy]) });
    }
  }

  function onVertexKey(e: KeyboardEvent, i: number, v: number) {
    const poly = slots[i].polygon as Pt[];
    if (e.key === "Delete" || e.key === "Backspace") {
      e.stopPropagation();
      if (poly.length > 3) update(i, { polygon: poly.filter((_, j) => j !== v) });
      else setAnnounce("Poligon minimal 3 titik.");
      return;
    }
    const d = nudge(e);
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    update(i, { polygon: poly.map((q, j) => (j === v ? clamp([q[0] + d[0], q[1] + d[1]]) : q)) });
  }

  function startDraw() {
    setSel(null);
    setDraft([]);
    setAnnounce("Mode gambar: klik sudut-sudut slot di gambar, lalu tekan Enter atau klik titik pertama.");
    svg.current?.focus();
  }

  function loadFrame(file: Blob, source = "") {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setFrame({ url, w: img.naturalWidth, h: img.naturalHeight });
      setAnnounce(`Gambar kamera ${img.naturalWidth}×${img.naturalHeight} dimuat${source && ` ${source}`}.`);
    };
    img.src = url;
  }

  function onUpload(file: File | undefined) {
    if (file) loadFrame(file);
  }

  function save() {
    startTransition(async () => {
      const r = await saveSlots(block.id, slots);
      setResult(r);
      if (r.ok) {
        setDirty(false);
        setAnnounce(`${r.slots.length} slot tersimpan.`);
      }
    });
  }

  const errors = result && !result.ok ? (result.fields ?? {}) : {};
  const slotErrors = (i: number) =>
    Object.entries(errors)
      .filter(([k]) => k === `slots.${i}` || k.startsWith(`slots.${i}.`))
      .map(([k, m]) => [k.split(".")[2] ?? "", m] as const);
  const fieldError = (i: number, f: string) => slotErrors(i).find(([k]) => k === f)?.[1];
  const current = sel !== null ? slots[sel] : null;

  return (
    <div className={s.editor} onKeyDown={onKeyDown}>
      <div className={s.toolbar} role="toolbar" aria-label="Alat kalibrasi">
        {draft ? (
          <>
            <button type="button" className={a.btn} onClick={() => finishDraft()} disabled={draft.length < 3}>
              Selesai <kbd>Enter</kbd>
            </button>
            <button type="button" className={a.btnGhost} onClick={() => (setDraft(null), setCursor(null))}>
              Batal <kbd>Esc</kbd>
            </button>
            <span className={s.status} aria-live="polite">
              {draft.length < 3 ? `Klik sudut slot di gambar (${draft.length}/3 titik minimal)` : `${draft.length} titik · klik titik pertama untuk menutup`}
            </span>
          </>
        ) : (
          <button type="button" className={a.btn} onClick={startDraw}>
            Gambar slot baru <kbd>N</kbd>
          </button>
        )}
        <button type="button" className={a.btnGhost} onClick={undo} disabled={!draft && history.current.length === 0}>
          Urungkan <kbd>Ctrl Z</kbd>
        </button>
        <label className={`${a.btnGhost} ${s.upload}`}>
          Ganti gambar kamera
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => onUpload(e.target.files?.[0])} />
        </label>
      </div>

      <div className={s.workspace}>
        <div className={s.canvasCol}>
          <svg
            ref={svg}
            className={s.canvas}
            data-drawing={!!draft}
            viewBox={`0 0 ${W} ${H}`}
            style={{ aspectRatio: `${W} / ${H}` }}
            tabIndex={0}
            role="group"
            aria-label={`Gambar kamera ${block.camera_id ?? "(belum ada kamera)"}, ${W}×${H} piksel. ${slots.length} slot. Tab untuk memilih slot, panah untuk menggeser (Shift = 10 piksel), N untuk slot baru.`}
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => setCursor(null)}
          >
            {frame.url ? <image href={frame.url} width={W} height={H} /> : <PlaceholderFrame w={W} h={H} />}

            {slots.map((sl, i) => {
              const poly = sl.polygon as Pt[];
              const [cx, cy] = centroid(poly);
              const invalid = slotErrors(i).length > 0;
              return (
                <g key={i} className={s.slot} data-selected={sel === i} data-reserved={sl.is_reserved} data-invalid={invalid}>
                  <polygon
                    points={poly.map((q) => q.join(",")).join(" ")}
                    tabIndex={draft ? -1 : 0}
                    role="button"
                    aria-label={`Slot ${sl.code}${sl.is_reserved ? `, reserved ${sl.reserved_label ?? ""}` : ""}${invalid ? ", belum valid" : ""}`}
                    aria-pressed={sel === i}
                    onFocus={() => !draft && setSel(i)}
                    onPointerDown={(e) => startDrag(e, i, -1)}
                  />
                  <text x={cx} y={cy} fontSize={W / 42} className={s.code}>
                    {sl.code}
                  </text>
                </g>
              );
            })}

            {current && sel !== null && !draft && (
              <g>
                {(current.polygon as Pt[]).map((q, v, poly) => {
                  const nxt = poly[(v + 1) % poly.length];
                  return (
                    <circle
                      key={`m${v}`}
                      className={s.mid}
                      cx={(q[0] + nxt[0]) / 2}
                      cy={(q[1] + nxt[1]) / 2}
                      r={handleR * 0.6}
                      onPointerDown={(e) => startDrag(e, sel, -1, v + 1)}
                    >
                      <title>Seret untuk menambah titik</title>
                    </circle>
                  );
                })}
                {(current.polygon as Pt[]).map((q, v) => (
                  <circle
                    key={`v${v}`}
                    className={s.handle}
                    cx={q[0]}
                    cy={q[1]}
                    r={handleR}
                    tabIndex={0}
                    role="button"
                    aria-label={`Titik ${v + 1} slot ${current.code}: x ${q[0]}, y ${q[1]}. Panah untuk menggeser, Delete untuk menghapus.`}
                    onPointerDown={(e) => startDrag(e, sel, v)}
                    onKeyDown={(e) => onVertexKey(e, sel, v)}
                  />
                ))}
              </g>
            )}

            {draft && (
              <g className={s.draft}>
                <polyline points={[...draft, ...(cursor ? [cursor] : [])].map((q) => q.join(",")).join(" ")} />
                {draft.map((q, v) => (
                  <circle key={v} cx={q[0]} cy={q[1]} r={v === 0 && draft.length >= 3 ? handleR * 1.4 : handleR * 0.7} data-first={v === 0} />
                ))}
              </g>
            )}
          </svg>
          <p className={a.hint}>
            {frame.url
              ? `Gambar lokal ${W}×${H} piksel; hanya ditampilkan di browser ini, tidak diunggah.`
              : "Bingkai contoh 1280×720. Unggah tangkapan layar kamera blok ini untuk kalibrasi sebenarnya (tidak dikirim ke server)."}{" "}
            Seret sudut untuk mengubah bentuk, seret titik tengah sisi untuk menambah sudut, seret slot untuk memindahkan.
          </p>
        </div>

        <aside className={s.side} aria-label="Daftar & properti slot">
          <section>
            <h2 className={a.legend}>
              Slot <span className="num">({slots.length})</span>
            </h2>
            {slots.length === 0 ? (
              <p className={a.hint}>Belum ada slot. Tekan “Gambar slot baru”.</p>
            ) : (
              <ul className={s.list}>
                {slots.map((sl, i) => (
                  <li key={i}>
                    <button type="button" className={s.item} aria-pressed={sel === i} data-invalid={slotErrors(i).length > 0} onClick={() => setSel(i)}>
                      <span className={s.itemCode}>{sl.code}</span>
                      {sl.is_reserved && <span className={a.badge} data-tone="event">Reserved</span>}
                      <span className={`${s.itemMeta} num`}>{sl.polygon.length} titik</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {current && sel !== null && (
            <section className={s.props} key={sel}>
              <h2 className={a.legend}>Properti slot {current.code}</h2>
              <SlotField
                label="Kode"
                hint="Ditampilkan di dashboard, contoh A01."
                value={current.code}
                maxLength={16}
                error={fieldError(sel, "code")}
                onCommit={(code) => update(sel, { code, ...(current.id === autoId(current.code) ? { id: autoId(code) } : {}) })}
              />
              <SlotField label="ID" hint="Huruf kecil, angka, tanda hubung." value={current.id} maxLength={64} mono error={fieldError(sel, "id")} onCommit={(id) => update(sel, { id })} />
              <label className={a.check}>
                <input
                  type="checkbox"
                  checked={current.is_reserved}
                  onChange={(e) => update(sel, { is_reserved: e.target.checked, reserved_label: e.target.checked ? current.reserved_label : null })}
                />
                Slot reserved (tidak dihitung di kapasitas publik)
              </label>
              {current.is_reserved && (
                <SlotField
                  label="Reserved untuk"
                  hint="Contoh: Dekan, Wakil Dekan."
                  value={current.reserved_label ?? ""}
                  maxLength={120}
                  error={fieldError(sel, "reserved_label")}
                  onCommit={(label) => update(sel, { reserved_label: label || null })}
                />
              )}

              <fieldset className={a.fieldset}>
                <legend className={a.label}>Titik sudut (piksel)</legend>
                {fieldError(sel, "polygon") && <p className={a.error}>{fieldError(sel, "polygon")}</p>}
                <ol className={s.vertices}>
                  {(current.polygon as Pt[]).map((q, v, poly) => (
                    <li key={`${sel}-${v}-${q[0]}-${q[1]}`} className={s.vertex}>
                      <span className={`${s.vIndex} num`}>{v + 1}</span>
                      {(["x", "y"] as const).map((axis, k) => (
                        <label key={axis} className={s.coord}>
                          <span>{axis}</span>
                          <input
                            className={`${a.input} num`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={k ? H : W}
                            defaultValue={q[k]}
                            onBlur={(e) => {
                              const n = Number(e.target.value);
                              if (!Number.isFinite(n) || n === q[k]) return;
                              const p: Pt = k ? [q[0], n] : [n, q[1]];
                              update(sel, { polygon: poly.map((o, j) => (j === v ? clamp(p) : o)) });
                            }}
                          />
                        </label>
                      ))}
                      <button
                        type="button"
                        className={`${a.btnGhost} ${a.btnSmall}`}
                        disabled={poly.length <= 3}
                        aria-label={`Hapus titik ${v + 1}`}
                        title={poly.length <= 3 ? "Poligon minimal 3 titik" : undefined}
                        onClick={() => update(sel, { polygon: poly.filter((_, j) => j !== v) })}
                      >
                        Hapus
                      </button>
                    </li>
                  ))}
                </ol>
              </fieldset>

              <button type="button" className={a.btnDanger} onClick={() => removeSlot(sel)}>
                Hapus slot {current.code}
              </button>
            </section>
          )}
        </aside>
      </div>

      <div className={s.savebar}>
        {result && !result.ok && (
          <div className={a.alert} role="alert">
            <strong>{result.error}</strong>
            {Object.keys(errors).length > 0 && (
              <ul className={s.errList}>
                {Object.entries(errors).map(([k, m]) => {
                  const i = Number(k.split(".")[1]);
                  return (
                    <li key={k}>
                      <button type="button" className={s.errLink} onClick={() => setSel(i)}>
                        Slot {slots[i]?.code ?? i + 1}
                      </button>
                      : {m}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
        {result?.ok && (
          <p className={a.success} role="status">
            {result.slots.length} slot tersimpan. Detector memakai poligon baru pada sinkronisasi konfigurasi berikutnya.
          </p>
        )}
        <div className={a.actions}>
          <button type="button" className={a.btn} onClick={save} disabled={pending || !!draft || !dirty}>
            {pending ? "Menyimpan…" : "Simpan semua slot"}
          </button>
          <span className={s.status}>{dirty ? "Ada perubahan yang belum disimpan." : "Semua perubahan tersimpan."}</span>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

/** Text input that commits on blur/Enter so each edit is one undo step. */
function SlotField({
  label,
  hint,
  value,
  error,
  mono,
  maxLength,
  onCommit,
}: {
  label: string;
  hint: string;
  value: string;
  error?: string;
  mono?: boolean;
  maxLength: number;
  onCommit: (v: string) => void;
}) {
  const id = `slot-${label.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <div className={a.field}>
      <label htmlFor={id} className={a.label}>
        {label}
      </label>
      <input
        id={id}
        key={value}
        className={`${a.input} ${mono ? s.monoInput : ""}`}
        defaultValue={value}
        maxLength={maxLength}
        spellCheck={false}
        autoCapitalize="none"
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        onBlur={(e) => e.target.value.trim() !== value && onCommit(e.target.value.trim())}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <p id={`${id}-hint`} className={a.hint}>
        {hint}
      </p>
      {error && (
        <p id={`${id}-error`} className={a.error}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Stand-in camera frame: asphalt with painted bay lines, so seeded polygons have context. */
function PlaceholderFrame({ w, h }: { w: number; h: number }) {
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id="asphalt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e293b" />
          <stop offset="1" stopColor="#334155" />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill="url(#asphalt)" />
      <rect width={w} height={h * 0.38} fill="#0f172a" />
      <path d={`M0 ${h * 0.44} H${w}`} stroke="#94a3b8" strokeWidth={6} />
      {Array.from({ length: 8 }, (_, i) => {
        const x = 140 + i * 170;
        return <path key={i} d={`M${x} ${h * 0.45} L${x - 15} ${h * 0.84}`} stroke="#e2e8f0" strokeOpacity={0.55} strokeWidth={6} />;
      })}
      <text x={24} y={44} fill="#cbd5e1" fontSize={22} fontFamily="ui-monospace, monospace">
        CONTOH BINGKAI KAMERA · {w}×{h}
      </text>
    </g>
  );
}
