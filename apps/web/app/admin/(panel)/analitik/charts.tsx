"use client";

import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import c from "./charts.module.css";

export type Series = { key: string; name: string; slot: number; values: (number | null)[] };

const W = 760;
const H = 260;
const PAD = { l: 40, r: 130, t: 12, b: 28 };
const PW = W - PAD.l - PAD.r;
const PH = H - PAD.t - PAD.b;
const fmt = (v: number | null) => (v === null ? "tidak ada data" : `${Math.round(v)}%`);

/** Lines of 0–100 % over time. Legend + end labels carry identity; crosshair tooltip and table carry values. */
export function LineChart({ series, labels, title }: { series: Series[]; labels: string[]; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;
  const x = (i: number) => PAD.l + (n <= 1 ? PW / 2 : (i / (n - 1)) * PW);
  const y = (v: number) => PAD.t + PH - (v / 100) * PH;
  const step = Math.max(1, Math.ceil(n / 7));

  const path = (vals: (number | null)[]) =>
    vals.map((v, i) => (v === null ? "" : `${i === 0 || vals[i - 1] === null ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join("");

  // End labels: last value per series, nudged apart so they never overlap.
  const ends = series
    .map((s) => {
      const i = s.values.findLastIndex((v) => v !== null);
      return i < 0 ? null : { s, y: y(s.values[i]!) };
    })
    .filter((e) => e !== null)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 15);

  const pick = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((px - PAD.l) / PW) * (n - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? n) - 1));
    else return;
    e.preventDefault();
  };

  return (
    <figure className={c.figure}>
      {series.length > 1 && (
        <ul className={c.legend} aria-label="Keterangan">
          {series.map((s) => (
            <li key={s.key}>
              <span className={c.swatch} data-slot={s.slot} aria-hidden="true" />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div className={c.plot}>
        <svg viewBox={`0 0 ${W} ${H}`} className={c.svg} role="img" aria-label={`${title}. Nilai lengkap ada di tabel di bawah grafik.`}>
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={PAD.l + PW} y1={y(v)} y2={y(v)} className={c.grid} />
              <text x={PAD.l - 8} y={y(v)} className={c.axis} textAnchor="end" dominantBaseline="middle">
                {v}%
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            i % step === 0 || i === n - 1 ? (
              <text key={i} x={x(i)} y={H - 8} className={c.axis} textAnchor="middle">
                {l}
              </text>
            ) : null,
          )}
          {series.map((s) => (
            <path key={s.key} d={path(s.values)} className={c.line} data-slot={s.slot} />
          ))}
          {ends.map(({ s, y: ly }) => (
            <text key={s.key} x={PAD.l + PW + 8} y={ly} className={c.endLabel} dominantBaseline="middle">
              {s.name}
            </text>
          ))}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + PH} className={c.crosshair} />
              {series.map((s) =>
                s.values[hover] === null ? null : <circle key={s.key} cx={x(hover)} cy={y(s.values[hover]!)} r={4.5} className={c.dot} data-slot={s.slot} />,
              )}
            </g>
          )}
          <rect
            x={PAD.l}
            y={PAD.t}
            width={PW}
            height={PH}
            className={c.hit}
            tabIndex={0}
            aria-label="Geser dengan panah kiri/kanan untuk membaca nilai"
            onPointerMove={pick}
            onPointerLeave={() => setHover(null)}
            onKeyDown={key}
            onBlur={() => setHover(null)}
          />
        </svg>
        {hover !== null && (
          <div className={c.tip} style={{ left: `${(x(hover) / W) * 100}%` }} data-flip={x(hover) > W * 0.55 || undefined} role="status">
            <p className={c.tipHead}>{labels[hover]}</p>
            {series.map((s) => (
              <p key={s.key} className={c.tipRow}>
                <span className={c.swatch} data-slot={s.slot} aria-hidden="true" />
                <strong className="num">{fmt(s.values[hover])}</strong> {s.name}
              </p>
            ))}
          </div>
        )}
      </div>
      <details className={c.tableBox}>
        <summary>Lihat tabel</summary>
        <div className={c.tableScroll}>
          <table className={c.table}>
            <thead>
              <tr>
                <th scope="col">Tanggal</th>
                {series.map((s) => (
                  <th key={s.key} scope="col">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((l, i) => (
                <tr key={i}>
                  <th scope="row">{l}</th>
                  {series.map((s) => (
                    <td key={s.key} className="num">
                      {s.values[i] === null ? "–" : `${s.values[i]!.toFixed(1)}%`}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Lot × hour-of-day average occupancy. A real table: every value is printed in its cell. */
export function HourHeatmap({ rows, peakHour }: { rows: { key: string; name: string; values: (number | null)[] }[]; peakHour: number | null }) {
  const hours = Array.from({ length: 24 }, (_, h) => h);
  return (
    <div className={c.tableScroll}>
      <table className={c.heat}>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Lot</span>
            </th>
            {hours.map((h) => (
              <th key={h} scope="col" className="num" data-peak={h === peakHour || undefined}>
                {String(h).padStart(2, "0")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{r.name}</th>
              {r.values.map((v, h) => (
                <td
                  key={h}
                  className="num"
                  title={`${r.name}, ${String(h).padStart(2, "0")}.00–${String((h + 1) % 24).padStart(2, "0")}.00 WIB: ${fmt(v)}`}
                  style={v === null ? undefined : { "--p": `${Math.round(v)}%` } as CSSProperties}
                  data-high={v !== null && v >= 55 ? "" : undefined}
                  data-empty={v === null || undefined}
                  data-peak={h === peakHour || undefined}
                >
                  {v === null ? "–" : Math.round(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One series of counts per lot; value printed at the bar end. */
export function CountBars({ items, unit }: { items: { key: string; name: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className={c.bars}>
      {items.map((i) => (
        <li key={i.key} className={c.barRow}>
          <span className={c.barName}>{i.name}</span>
          <span className={c.barTrack}>
            <span className={c.barFill} style={{ width: `${(i.value / max) * 100}%` }} />
          </span>
          <span className={`${c.barValue} num`}>
            {i.value} {unit}
          </span>
        </li>
      ))}
    </ul>
  );
}
