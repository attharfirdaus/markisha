"use client";

import { useState } from "react";
import { ForecastChart } from "../../../../components/forecast-chart";
import type { Forecast } from "../../../../lib/public-data";
import { useAutoRefresh } from "../../../../lib/use-live";
import s from "../../admin.module.css";

export function DemoPlayer({
  cameraId,
  lotName,
  blockName,
  free,
  forecast,
  live,
}: {
  cameraId: string;
  lotName: string;
  blockName: string;
  free: number | null;
  forecast: Forecast | null;
  live: boolean;
}) {
  const [running, setRunning] = useState(false);
  useAutoRefresh(5_000);

  return (
    <div className={s.demoGrid}>
      <div className={s.demoVideo}>
        {running && live ? (
          <img
            src={`/admin/kamera-stream/${cameraId}`}
            alt={`Demo ${lotName} dengan kotak penanda slot`}
            className={s.cctvImg}
          />
        ) : (
          <div className={s.demoPoster}>
            <p>
              <strong>Demo belum dijalankan.</strong>
            </p>
            <p>Klik “Jalankan demo” untuk memutar video kamera dengan penanda slot.</p>
          </div>
        )}
        <div className={s.demoControls}>
          <button
            type="button"
            className={s.btn}
            onClick={() => setRunning((value) => !value)}
            disabled={!live}
          >
            {running ? "Hentikan demo" : "Jalankan demo"}
          </button>
          <span className={s.hint}>
            {live
              ? "Kotak hijau berarti slot kosong, merah berarti terisi, kuning berarti model belum yakin, oranye berarti mobil di luar marka."
              : "Kamera belum mengirim gambar. Pastikan detector berjalan dan klip demo sudah disiapkan."}
          </span>
        </div>
      </div>

      <aside className={s.demoSide} aria-label="Angka slot dan prediksi">
        <div className={s.card}>
          <p className={s.kpiLabel}>Slot kosong sekarang</p>
          <strong className={`${s.kpiValue} num`}>{free ?? "–"}</strong>
          <p className={s.hint}>
            {lotName} · {blockName}
          </p>
        </div>
        {forecast ? (
          <div className={s.card}>
            <ForecastChart forecast={forecast} currentFree={free} />
          </div>
        ) : (
          <p className={s.card}>Prediksi per jam belum tersedia untuk lot ini.</p>
        )}
      </aside>
    </div>
  );
}
