"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { wibHour } from "../lib/format";
import type { Forecast } from "../lib/public-data";
import { useNow } from "../lib/use-live";
import c from "./forecast-chart.module.css";

const W = 720;
const H = 240;
const PAD = { l: 38, r: 14, t: 14, b: 30 };
const PW = W - PAD.l - PAD.r;
const PH = H - PAD.t - PAD.b;
const WIB = 7 * 3_600_000;

const hh = (hour: number) => `${String(hour).padStart(2, "0")}.00`;

/**
 * Hourly free-slot forecast. The band is the one-standard-deviation range from the seasonal
 * baseline. The table carries every value so the chart is not the only way to read it.
 */
export function ForecastChart({
  forecast,
  currentFree,
}: {
  forecast: Forecast;
  currentFree?: number | null;
}) {
  const now = useNow(60_000);
  const [hover, setHover] = useState<number | null>(null);
  const points = forecast.points;
  const n = points.length;
  const maxFree = Math.max(1, ...points.map((point) => Math.max(point.predicted_free, point.free_high)));
  const x = (index: number) => PAD.l + (n <= 1 ? PW / 2 : (index / (n - 1)) * PW);
  const y = (value: number) => PAD.t + PH - (Math.min(maxFree, Math.max(0, value)) / maxFree) * PH;

  const line = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point.predicted_free).toFixed(1)}`)
    .join("");
  const band = [
    ...points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point.free_high).toFixed(1)}`),
    ...points
      .slice()
      .reverse()
      .map((point, index) => `L${x(n - 1 - index).toFixed(1)},${y(point.free_low).toFixed(1)}`),
    "Z",
  ].join("");

  const today = now === null ? null : new Date(now + WIB).toISOString().slice(0, 10);
  const isToday = today === forecast.date;
  const currentHour = now === null ? null : wibHour(now);
  const currentIndex = isToday && currentHour !== null ? points.findIndex((point) => wibHour(point.at) === currentHour) : -1;

  const pick = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((px - PAD.l) / PW) * (n - 1)))));
  };
  const key = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") setHover((value) => Math.min(n - 1, (value ?? -1) + 1));
    else if (event.key === "ArrowLeft") setHover((value) => Math.max(0, (value ?? n) - 1));
    else return;
    event.preventDefault();
  };

  const method =
    forecast.method === "seasonal_baseline"
      ? "Rata-rata jam dan hari yang sama selama periode tinjauan"
      : "Angka sekarang, karena riwayat belum cukup";

  return (
    <figure className={c.figure}>
      <div className={c.head}>
        <div>
          <p className={c.title}>Prediksi slot kosong per jam</p>
          <p className={c.sub}>
            {forecast.date} · {method}
          </p>
        </div>
        {isToday && currentFree !== null && currentFree !== undefined && (
          <p className={c.now}>
            Sekarang <strong className="num">{currentFree}</strong> kosong
          </p>
        )}
      </div>

      <ul className={c.legend} aria-label="Keterangan grafik">
        <li>
          <span className={c.lineSwatch} aria-hidden="true" />
          Perkiraan
        </li>
        <li>
          <span className={c.bandSwatch} aria-hidden="true" />
          Rentang wajar
        </li>
        {isToday && (
          <li>
            <span className={c.nowSwatch} aria-hidden="true" />
            Jam sekarang
          </li>
        )}
      </ul>

      <div className={c.plot}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={c.svg}
          role="img"
          aria-label={`Prediksi slot kosong ${forecast.date}. Nilai lengkap ada di tabel di bawah grafik.`}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((part) => {
            const value = Math.round(maxFree * part);
            return (
              <g key={part}>
                <line x1={PAD.l} x2={PAD.l + PW} y1={y(value)} y2={y(value)} className={c.grid} />
                <text x={PAD.l - 8} y={y(value)} className={c.axis} textAnchor="end" dominantBaseline="middle">
                  {value}
                </text>
              </g>
            );
          })}

          {points.map((point, index) =>
            index % 6 === 0 || index === n - 1 ? (
              <text key={point.at} x={x(index)} y={H - 8} className={c.axis} textAnchor="middle">
                {hh(wibHour(point.at))}
              </text>
            ) : null,
          )}

          <path d={band} className={c.band} />
          <path d={line} className={c.line} />

          {currentIndex >= 0 && (
            <g>
              <line
                x1={x(currentIndex)}
                x2={x(currentIndex)}
                y1={PAD.t}
                y2={PAD.t + PH}
                className={c.nowLine}
              />
              <circle cx={x(currentIndex)} cy={y(points[currentIndex]!.predicted_free)} r={4.5} className={c.nowDot} />
            </g>
          )}

          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + PH} className={c.crosshair} />
              <circle cx={x(hover)} cy={y(points[hover]!.predicted_free)} r={4.5} className={c.dot} />
            </g>
          )}

          <rect
            x={PAD.l}
            y={PAD.t}
            width={PW}
            height={PH}
            className={c.hit}
            tabIndex={0}
            aria-label="Geser dengan panah kiri dan kanan untuk membaca nilai"
            onPointerMove={pick}
            onPointerLeave={() => setHover(null)}
            onKeyDown={key}
            onBlur={() => setHover(null)}
          />
        </svg>

        {hover !== null && (
          <div
            className={c.tip}
            style={{ left: `${(x(hover) / W) * 100}%` }}
            data-flip={x(hover) > W * 0.55 || undefined}
            role="status"
          >
            <p className={c.tipHead}>{hh(wibHour(points[hover]!.at))} WIB</p>
            <p className={c.tipRow}>
              <strong className="num">{points[hover]!.predicted_free}</strong> slot kosong
            </p>
            <p className={c.tipRow}>
              Rentang <span className="num">{points[hover]!.free_low}–{points[hover]!.free_high}</span>
            </p>
            <p className={c.tipRow}>
              <span className="num">{Math.round(points[hover]!.predicted_occupancy_pct)}%</span> terisi
            </p>
          </div>
        )}
      </div>

      <details className={c.tableBox}>
        <summary>Lihat tabel prediksi</summary>
        <div className={c.tableScroll}>
          <table className={c.table}>
            <thead>
              <tr>
                <th scope="col">Jam</th>
                <th scope="col">Slot kosong</th>
                <th scope="col">Rentang</th>
                <th scope="col">Terisi</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.at}>
                  <th scope="row">{hh(wibHour(point.at))}</th>
                  <td className="num">{point.predicted_free}</td>
                  <td className="num">
                    {point.free_low}–{point.free_high}
                  </td>
                  <td className="num">{Math.round(point.predicted_occupancy_pct)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
