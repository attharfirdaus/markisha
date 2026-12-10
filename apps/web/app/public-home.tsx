"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConnectionBanner } from "../components/connection-banner";
import { ForecastChart } from "../components/forecast-chart";
import {
  IconAlert,
  IconCalendar,
  IconChevron,
  IconClock,
  IconPin,
  IconShield,
  IconTrend,
  StatusMeter,
} from "../components/icons";
import { clock, daysUntil, eventRange, relativeAgo } from "../lib/format";
import {
  ETA_OPTIONS,
  type EventMode,
  type Forecast,
  type LotSnapshot,
  type Prediction,
  type PublicEvent,
} from "../lib/public-data";
import { CALIBRATED_DEMO_LOTS, DEMO_CAMERAS } from "../lib/demo-cameras";
import { STATUS, STATUS_ORDER, STATUS_RANGE, connectionState, freshView, type LotStatus } from "../lib/status";
import { useAutoRefresh, useNow, useOnline } from "../lib/use-live";
import s from "./public.module.css";

const REFRESH_MS = 30_000;

type Props = {
  lots: LotSnapshot[];
  eventMode: EventMode;
  events: PublicEvent[];
  predictions: Record<string, Prediction[]>;
  forecasts: Record<string, Forecast>;
  generatedAt: string;
};

export function PublicHome({ lots, eventMode, events, predictions, forecasts, generatedAt }: Props) {
  const now = useNow(5000);
  const online = useOnline();
  const router = useRouter();
  useAutoRefresh(REFRESH_MS);
  const [eta, setEta] = useState<number>(10);
  const connection = connectionState(generatedAt, now, online);
  const views = lots.map((raw) => freshView(raw, now));
  // Event alternatives carry server counts; hide them once the lot itself goes stale (RB-07).
  const unavailable = new Set(views.filter((l) => l.status === "unavailable").map((l) => l.lot_id));
  const allUnavailable = unavailable.size === views.length;

  const names = new Map(lots.map((l) => [l.lot_id, l.name]));
  const lotName = (id: string) => names.get(id) ?? id;
  // Active events go above the lots (they change where to park today); announcements follow the lots.
  const active = eventMode.events.filter((e) => e.phase === "active");
  const announced = eventMode.events.filter((e) => e.phase === "announced");
  const eventLots = new Set(active.flatMap((e) => e.event.affected_lot_ids));
  const upcoming = events
    .filter((e) => now === null || Date.parse(e.ends_at) > now)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

  return (
    <div className={s.page}>
      <header className={s.header}>
        <div className={s.brandRow}>
          <span className={s.logo} aria-hidden="true">
            M
          </span>
          <div>
            <p className={s.brand}>Markisha</p>
            <p className={s.tagline}>Parkir mobil fakultas · ITB Ganesha</p>
          </div>
        </div>
        <p className={s.live} aria-live="polite" data-connection={connection}>
          <span className={s.liveDot} aria-hidden="true" />
          {connection === "live" ? "Diperbarui" : "Terakhir diperbarui"} {now === null ? `pukul ${clock(generatedAt)}` : relativeAgo(generatedAt, now)}
        </p>
      </header>

      <main className={s.main}>
        <ConnectionBanner state={connection} generatedAt={generatedAt} variant="public" />
        {active.length > 0 && (
          <section aria-labelledby="event-active-title" className={s.section}>
            <h2 id="event-active-title" className="sr-only">
              Acara hari ini
            </h2>
            <div className={s.eventStack}>
              {active.map((entry) => (
                <EventBanner key={entry.event.id} entry={entry} lotName={lotName} now={now} unavailable={unavailable} />
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="lots-title" className={s.section}>
          <div className={s.sectionHead}>
            <h1 id="lots-title" className={s.h1}>
              Slot kosong sekarang
            </h1>
          </div>

          <fieldset className={s.eta}>
            <legend className={s.etaLegend}>
              <IconTrend className={s.inlineIcon} />
              Perkiraan saat saya tiba dalam
            </legend>
            <div className={s.segmented}>
              {ETA_OPTIONS.map((m) => (
                <label key={m} className={s.segment}>
                  <input type="radio" name="eta" value={m} checked={eta === m} onChange={() => setEta(m)} />
                  <span className="num">{m} menit</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className={s.demoPromo}>
            <div>
              <strong>Cara kerja deteksinya?</strong>
              <p>Buka kamera demo di kartu lot, atau lihat rekamannya.</p>
            </div>
            <Link href="/demo" className={s.demoPromoLink}>
              Lihat rekaman
            </Link>
          </div>

          {allUnavailable && (
            <div className={s.emptyState} role="status">
              <p>
                <strong>Semua lokasi sedang tanpa data terbaru.</strong> Halaman memuat ulang otomatis tiap 30 detik, atau
                muat ulang sekarang.
              </p>
              <button type="button" className={s.reload} onClick={() => router.refresh()}>
                Muat ulang
              </button>
            </div>
          )}

          <ul className={s.lotList}>
            {views.map((lot) => (
              <li key={lot.lot_id}>
                <LotCard
                  lot={lot}
                  now={now}
                  isEventArea={eventLots.has(lot.lot_id)}
                  prediction={predictions[lot.lot_id]?.find((p) => p.eta_minutes === eta)}
                  forecast={forecasts[lot.lot_id]}
                  cameraId={
                    CALIBRATED_DEMO_LOTS.has(lot.lot_id) ? DEMO_CAMERAS[lot.lot_id] : undefined
                  }
                />
              </li>
            ))}
          </ul>

          <details className={s.legendBox}>
            <summary className={s.summary}>
              Arti warna status
              <IconChevron className={s.chevron} />
            </summary>
            <ul className={s.legendList}>
              {STATUS_ORDER.map((st) => (
                <li key={st} className={s.legendRow}>
                  <StatusPill status={st} />
                  <span className={`${s.muted} num`}>{STATUS_RANGE[st]}</span>
                </li>
              ))}
            </ul>
            <p className={s.legendNote}>
              Persentase dihitung dari slot umum yang datanya segar. Slot khusus pimpinan tidak dihitung.
            </p>
          </details>
        </section>

        {announced.length > 0 && (
          <section aria-labelledby="event-announced-title" className={s.section}>
            <h2 id="event-announced-title" className={s.h2}>
              Pengumuman acara
            </h2>
            <div className={s.eventStack}>
              {announced.map((entry) => (
                <EventBanner key={entry.event.id} entry={entry} lotName={lotName} now={now} unavailable={unavailable} />
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="calendar-title" className={s.section}>
          <h2 id="calendar-title" className={s.h2}>
            <IconCalendar className={s.inlineIcon} />
            Kalender acara
          </h2>
          {upcoming.length === 0 ? (
            <p className={s.muted}>Belum ada acara terjadwal.</p>
          ) : (
            <ol className={s.calendar}>
              {upcoming.map((e) => (
                <li key={e.id} className={s.calendarItem}>
                  <p className={s.calendarName}>{e.name}</p>
                  <p className={`${s.muted} num`}>{eventRange(e.starts_at, e.ends_at)}</p>
                  <p className={s.calendarLots}>
                    <IconPin className={s.inlineIcon} />
                    Area acara: {e.affected_lot_ids.map(lotName).join(", ")}
                  </p>
                  {e.alternatives.length > 0 && (
                    <p className={s.muted}>
                      Alternatif: {e.alternatives.map((a) => ("lot_id" in a ? lotName(a.lot_id) : a.label)).join(", ")}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>

      <footer className={s.footer}>
        <IconShield className={s.inlineIcon} />
        <p>Halaman ini tidak menampilkan gambar kamera, dan sistem tidak membaca pelat nomor.</p>
      </footer>
    </div>
  );
}

function StatusPill({ status }: { status: LotStatus }) {
  return (
    <span className={s.pill} data-status={status}>
      <StatusMeter status={status} className={s.pillIcon} />
      {STATUS[status].label}
    </span>
  );
}

function LotCard({
  lot,
  now,
  isEventArea,
  prediction,
  forecast,
  cameraId,
}: {
  lot: LotSnapshot;
  now: number | null;
  isEventArea: boolean;
  prediction: Prediction | undefined;
  forecast: Forecast | undefined;
  cameraId: string | undefined;
}) {
  const [showForecast, setShowForecast] = useState(false);
  const [showLive, setShowLive] = useState(false);
  const unavailable = lot.status === "unavailable";
  const updated = now === null ? (lot.updated_at ? `pukul ${clock(lot.updated_at)}` : "belum ada data") : relativeAgo(lot.updated_at, now);
  const titleId = `lot-${lot.lot_id}`;

  return (
    <article className={s.card} data-status={lot.status} aria-labelledby={titleId}>
      <div className={s.cardHead}>
        <div className={s.cardTitleBox}>
          <h3 id={titleId} className={s.cardTitle}>
            {lot.name}
          </h3>
          <p className={s.cardMeta}>
            {lot.kind === "faculty_lot" ? "Lot fakultas" : "Kantong acara"}
            {isEventArea && <span className={s.eventTag}>Area acara</span>}
          </p>
        </div>
        <StatusPill status={lot.status} />
      </div>

      {unavailable ? (
        <div className={s.unavailable}>
          <IconAlert className={s.unavailableIcon} />
          <p>
            <strong>Data tidak tersedia.</strong> Kamera atau jaringan sedang terganggu, jadi angka tidak ditampilkan
            agar tidak menyesatkan.
          </p>
        </div>
      ) : (
        <>
          <div className={s.countRow}>
            <p className={s.countBlock}>
              <span className={`${s.count} num`}>{lot.free}</span>
              <span className={s.countUnit}>slot kosong</span>
            </p>
            <p className={`${s.countDetail} num`}>
              dari {lot.total_slots} slot
              <br />
              {Math.round(lot.occupancy_pct ?? 0)}% terisi
            </p>
          </div>
          <div className={s.bar} aria-hidden="true">
            <span className={s.barFill} style={{ width: `${Math.min(100, lot.occupancy_pct ?? 0)}%` }} />
          </div>
          {lot.is_partial && (
            <p className={s.partial}>
              <IconAlert className={s.inlineIcon} />
              Sebagian data tidak tersedia. Angka hanya dari blok yang kameranya aktif.
            </p>
          )}
          {!lot.is_partial && prediction && <PredictionLine prediction={prediction} free={lot.free ?? 0} />}
        </>
      )}

      {cameraId ? (
        <div className={s.liveBox}>
          <button
            type="button"
            className={s.forecastToggle}
            aria-expanded={showLive}
            onClick={() => setShowLive((value) => !value)}
          >
            {showLive ? "Tutup kamera live" : "Lihat kamera live"}
            <IconChevron className={s.forecastChevron} data-open={showLive || undefined} />
          </button>
          {showLive && (
            <figure className={s.liveDemo}>
              <img src={`/demo/live/${cameraId}`} alt={`Demo live ${lot.name}`} />
              <figcaption>Demo live · kalibrasi bay Aula Barat</figcaption>
            </figure>
          )}
        </div>
      ) : (
        <p className={s.calibrationNote}>
          Kamera live hanya untuk area yang sudah terkalibrasi. Bay area ini belum siap.
        </p>
      )}

      {forecast && (
        <div className={s.forecast}>
          <button
            type="button"
            className={s.forecastToggle}
            aria-expanded={showForecast}
            onClick={() => setShowForecast((value) => !value)}
          >
            <IconTrend className={s.inlineIcon} />
            {showForecast ? "Tutup prediksi per jam" : "Lihat prediksi per jam"}
            <IconChevron className={s.forecastChevron} data-open={showForecast || undefined} />
          </button>
          {showForecast && <ForecastChart forecast={forecast} currentFree={lot.free} />}
        </div>
      )}

      <div className={s.cardFoot}>
        <p className={s.updated}>
          <IconClock className={s.inlineIcon} />
          {unavailable ? "Data terakhir" : "Diperbarui"} {updated}
        </p>
        {lot.blocks.length > 1 && (
          <details className={s.blocks}>
            <summary className={s.summary}>
              Per blok ({lot.blocks.length})
              <IconChevron className={s.chevron} />
            </summary>
            <ul className={s.blockList}>
              {lot.blocks.map((b) => (
                <li key={b.block_id} className={s.blockRow}>
                  <span>{b.name}</span>
                  <span className={s.blockRight}>
                    <span className="num">{b.free === null ? "–" : `${b.free} kosong`}</span>
                    <StatusPill status={b.status} />
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </article>
  );
}

// F-12: tell drivers where the count is heading so they do not all chase the lot that looks emptiest
// right now (herding risk, PRD §17.1).
function PredictionLine({ prediction, free }: { prediction: Prediction; free: number }) {
  const { eta_minutes: eta, predicted_free: p } = prediction;
  const trend = p < free ? "berkurang" : p > free ? "bertambah" : "tetap";
  return (
    <p className={s.prediction} data-full={p === 0 || undefined}>
      {p === 0 ? <IconAlert className={s.inlineIcon} /> : <IconTrend className={s.inlineIcon} />}
      <span>
        {p === 0 ? (
          <>
            <strong>Kemungkinan penuh</strong> jika Anda tiba {eta} menit lagi.
          </>
        ) : (
          <>
            Tiba {eta} menit lagi: sekitar <strong className="num">{p} slot kosong</strong> ({trend})
          </>
        )}
        <span className={s.method}>
          {prediction.method === "baseline" ? "Perkiraan dari rata-rata historis jam & hari yang sama" : "Perkiraan model"}, bukan jaminan.
        </span>
      </span>
    </p>
  );
}

function EventBanner({
  entry,
  lotName,
  now,
  unavailable,
}: {
  entry: EventMode["events"][number];
  lotName: (id: string) => string;
  now: number | null;
  unavailable: Set<string>;
}) {
  const { event, phase, alternatives } = entry;
  const days = now === null ? null : daysUntil(event.starts_at, now);
  const when =
    phase === "active" ? "Berlangsung hari ini" : days === null ? "Akan datang" : days <= 0 ? "Hari ini" : days === 1 ? "Besok" : `${days} hari lagi`;

  return (
    <article className={s.event} data-phase={phase}>
      <p className={s.eventWhen}>
        <IconCalendar className={s.inlineIcon} />
        {when}
      </p>
      <h3 className={s.eventName}>{event.name}</h3>
      <p className={`${s.eventTime} num`}>{eventRange(event.starts_at, event.ends_at)}</p>
      <p className={s.eventAffected}>
        {event.affected_lot_ids.map(lotName).join(" & ")} menjadi <strong>Area acara</strong>. Gunakan parkir alternatif:
      </p>
      <ol className={s.altList}>
        {alternatives.map((a, i) => {
          if (!("lot_id" in a))
            return (
              <li key={a.label} className={s.altItem}>
                <span className={`${s.altRank} num`}>{i + 1}</span>
                <span className={s.altName}>
                  {a.label}
                  {a.note && <span className={s.altNote}>{a.note}</span>}
                </span>
              </li>
            );
          const gone = unavailable.has(a.lot_id);
          const status = gone ? "unavailable" : a.status;
          const free = gone ? null : a.free;
          return (
            <li key={a.lot_id} className={s.altItem}>
              <span className={`${s.altRank} num`}>{i + 1}</span>
              <span className={s.altName}>{a.name}</span>
              <span className={s.altRight}>
                <span className="num">{free === null ? "data tidak tersedia" : `${free} kosong`}</span>
                <StatusMeter status={status} className={s.altMeter} data-status={status} />
              </span>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
