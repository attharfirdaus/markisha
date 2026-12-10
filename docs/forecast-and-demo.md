# Forecast and demo

This note explains the two prediction surfaces and the demo video flow. It is written for the team
presentation and for anyone who picks up the deployment later.

## Two prediction surfaces

The public page still has the short arrival prediction. Pick 5, 10 or 15 minutes and each lot card
shows the expected free slots when you arrive.

The hourly forecast is new. Each lot card has a **Lihat prediksi per jam** button. It opens a chart
for the current Jakarta day with 24 hourly points, a shaded range, the current hour, and a table with
every value. The dashboard has the same chart at `/admin/prediksi`, with a lot selector, a date
selector for today through seven days ahead, and a busy-hour table for every lot.

The model is a seasonal baseline, not a trained neural network. For each target hour it averages the
occupancy of the same Jakarta hour and weekday over `review_period_days`. When a weekday has fewer
than two samples, it falls back to the same hour across all weekdays. The shaded range is one
standard deviation around the average. When there is no history at all, the endpoint returns the
current free count and marks the method as `current`.

The API shape is `GET /api/v1/public/lots/{lot_id}/forecast?date=YYYY-MM-DD`. The date defaults to
today and is limited to today through seven days ahead. The response carries the method, the
generated time, and one point per hour with `predicted_free`, `predicted_occupied`,
`predicted_occupancy_pct`, `free_low`, `free_high` and `sample_count`.

## Synthetic history

The demo seed writes `review_period_days` of hourly synthetic occupancy per lot. The curve is
deterministic and follows Jakarta weekday, weekend and event-pocket patterns. The server database was
backfilled with 2,688 samples, 28 days for each of the four lots, so the forecast has four samples per
hour and weekday.

The synthetic rows are ordinary `occupancy_history` rows. When the detector starts sending real
observations, the forecast uses them through the same query. The synthetic rows stay until the
database is reset. This is why the chart is useful for the presentation now, and why it will become
less synthetic as real camera data accumulates.

## Demo video

The detector plays a video as a camera, detects cars, matches them to slot polygons, and publishes an
annotated MJPEG stream. The web proxies that stream only to `upt_k3l` and `system_admin`. Public pages
and screens never receive camera images.

To add a video:

1. Put the file in `deploy/source-clips/`.
2. Add a camera entry to `services/detector/src/markisha_detector/demo/cameras.json`. Use an existing
   block id such as `labtek-5-b1`, a `camera_id` such as `cam-labtek-5-b1`, the file name, and the
   start and end seconds of the stable span.
3. Cut the sample with
   `podman-compose --profile detector -f deploy/compose.yaml run --rm detector markisha-detector prepare-samples --src-dir /clips --camera cam-labtek-5-b1`.
4. Derive slot polygons from parked cars with
   `podman-compose --profile detector -f deploy/compose.yaml run --rm detector markisha-detector calibrate --camera cam-labtek-5-b1`.
5. Start the detector profile and open `/admin/demo`. Choose the camera and click **Jalankan demo**.

The demo page shows the annotated video, the live free count for the lot, and the hourly forecast side
by side. The detector draws green boxes for empty slots, red boxes for occupied slots, and orange
boxes for cars parked outside the markings.

## Public demo page

`/demo` is a public page that plays a 16-second recording annotated by the same ONNX model. It is a
fixed H.264 asset, not a live camera feed. The page says clearly that it is a simulation. The
recording uses the Labtek VIII clip, which has 33 calibrated slots, so the free-slot count reflects
the calibrated area instead of the four-slot Aula Barat clip.

The recording is generated with
`markisha-detector render-demo --camera cam-labtek-8-b1 --start 10 --end 26`, then transcoded to
H.264 with ffmpeg. The source clip and model are committed under `services/detector/`.

### Live demo per area

`/?demo=live` adds the detector stream to each public lot card. It is a presentation mode, not the
default public page. The route only accepts the four committed demo cameras through a hard-coded
allowlist in `apps/web/lib/demo-cameras.ts`. Every card is labelled as a demo clip. The default
public page and the campus screens remain camera-free. Remove the demo route or the allowlist before
connecting production cameras.

## Limits

The seasonal baseline assumes the same hour and weekday behave similarly. Events, holidays, rain and
camera outages are not modeled. The range is a one-standard-deviation band, not a guarantee.

The demo videos are third-party clips. Detection quality depends on the camera angle, lighting and
how much of the lot is visible. The model file is exported once with `fetch-model` and is not
committed because it is large and separately licensed.
