"use client";

import { DirectionArrow, IconAlert, IconCalendar, StatusMeter } from "../../../components/icons";
import { clock, eventRange, longDate } from "../../../lib/format";
import type { DisplayPayload, EventMode } from "../../../lib/public-data";
import { ConnectionBanner } from "../../../components/connection-banner";
import { STATUS, STATUS_ORDER, connectionState, freshView } from "../../../lib/status";
import { useAutoRefresh, useNow, useOnline } from "../../../lib/use-live";
import s from "./kiosk.module.css";

// ponytail: 15 s polling stands in for SSE; matches camera_heartbeat_seconds so a screen lags one beat at most.
const REFRESH_MS = 15_000;

export function KioskBoard({ payload, eventMode }: { payload: DisplayPayload; eventMode: EventMode }) {
  const now = useNow(1000);
  const online = useOnline();
  useAutoRefresh(REFRESH_MS);
  const connection = connectionState(payload.generated_at, now, online);

  const eventLots = new Set(
    eventMode.events.filter((e) => e.phase === "active").flatMap((e) => e.event.affected_lot_ids),
  );
  const names = new Map(payload.lots.map((l) => [l.snapshot.lot_id, l.snapshot.name]));
  const lotName = (id: string) => names.get(id) ?? id;
  const views = payload.lots.map((l) => ({ direction: l.direction, lot: freshView(l.snapshot, now) }));
  // Alternatives carry server counts; drop them once that lot is stale (RB-07).
  const unavailable = new Set(views.filter((v) => v.lot.status === "unavailable").map((v) => v.lot.lot_id));

  return (
    <div className={s.screen}>
      <header className={s.header}>
        <div>
          <p className={s.brand}>Markisha</p>
          <h1 className={s.title}>Parkir Mobil Fakultas</h1>
        </div>
        <div className={s.clockBox} aria-hidden={now === null}>
          <p className={`${s.clock} num`}>{now === null ? "--.--" : clock(now)}</p>
          <p className={s.date}>{now === null ? " " : longDate(now)}</p>
        </div>
      </header>

      <main className={s.board} data-banner={connection !== "live"}>
        <ConnectionBanner state={connection} generatedAt={payload.generated_at} variant="kiosk" />
        {views.map(({ direction, lot }) => {
          const meta = STATUS[lot.status];
          const unavailable = lot.status === "unavailable";
          return (
            <section key={lot.lot_id} className={s.row} aria-label={lot.name}>
              <div className={s.direction}>
                <DirectionArrow direction={direction} className={s.arrow} />
                <span className={s.directionLabel}>{direction}</span>
              </div>

              <div className={s.lotInfo}>
                <h2 className={s.lotName}>{lot.name}</h2>
                <div className={s.tags}>
                  {eventLots.has(lot.lot_id) && <span className={`${s.tag} ${s.tagEvent}`}>Area acara</span>}
                  {lot.is_partial && !unavailable && (
                    <span className={`${s.tag} ${s.tagWarn}`}>
                      <IconAlert className={s.tagIcon} />
                      Sebagian data tidak tersedia
                    </span>
                  )}
                </div>
              </div>

              <div className={s.statusCell} data-status={lot.status}>
                <StatusMeter status={lot.status} className={s.meter} />
                <span className={s.statusLabel}>{meta.label}</span>
              </div>

              <div className={s.countTile} data-status={lot.status}>
                {unavailable ? (
                  <>
                    <span className={`${s.count} num`} aria-hidden="true">
                      –
                    </span>
                    <span className={s.countUnit}>Tidak tersedia</span>
                  </>
                ) : (
                  <>
                    <span className={`${s.count} num`}>{lot.free}</span>
                    <span className={s.countUnit}>slot kosong</span>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </main>

      <footer className={s.footer}>
        <div className={s.events}>
          {eventMode.events.slice(0, 2).map(({ event, phase, alternatives }) => (
            <div key={event.id} className={s.eventLine} data-phase={phase}>
              <IconCalendar className={s.eventIcon} />
              <p>
                <strong>{phase === "active" ? "Acara hari ini" : "Pengumuman"}:</strong> {event.name},{" "}
                <span className="num">{eventRange(event.starts_at, event.ends_at)}</span>. Area acara:{" "}
                {event.affected_lot_ids.map(lotName).join(" & ")}. Alternatif:{" "}
                {alternatives
                  .map((a) => ("lot_id" in a ? `${a.name}${a.free !== null && !unavailable.has(a.lot_id) ? ` (${a.free})` : ""}` : a.label))
                  .join(", ")}
                .
              </p>
            </div>
          ))}
        </div>

        <ul className={s.legend} aria-label="Arti warna">
          {STATUS_ORDER.map((st) => (
            <li key={st} className={s.legendItem} data-status={st}>
              <StatusMeter status={st} className={s.legendMeter} />
              {STATUS[st].label}
            </li>
          ))}
        </ul>

        <p className={`${s.updated} num`} data-connection={connection}>
          {connection === "live" ? "Diperbarui" : "Terakhir diperbarui"} {clock(payload.generated_at)} WIB
        </p>
      </footer>
    </div>
  );
}
