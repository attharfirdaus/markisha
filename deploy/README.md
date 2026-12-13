# Markisha on the home server

This directory deploys the API, web app, detector, and an optional Cloudflare Tunnel with Podman.
It is isolated from the existing Telaah stack. Telaah keeps ports 3000 and 8001. Markisha publishes
only `127.0.0.1:3100` on the host and uses `3000`, `3001`, and `8010` inside its own Podman network.

## Prerequisites

- Podman and podman-compose
- `openssl` for secrets
- The detector model and demo clips. The model is fetched on the server. The clips are not committed
  to the repository because they are large third-party downloads.

## Configure

```bash
./deploy/init-env.sh
```

The script writes `deploy/.env` with generated secrets and a matching local Postgres password and
`DATABASE_URL`. It refuses to overwrite an existing file. To rotate secrets later, edit the file
manually and keep the password inside `DATABASE_URL` equal to `POSTGRES_PASSWORD`.

Keep `MARKISHA_ADMIN_PASSWORD=markisha-demo` unless you also change the demo user seed in
`apps/api/src/store/memory.ts`. The API currently has no user-management endpoint.

## Start the API, web and database

```bash
podman-compose -f deploy/compose.yaml up -d --build db api web
```

Check the web from the server.

```bash
curl -I http://127.0.0.1:3100/
```

The API is not published. The web reaches it as `http://markisha-api:3001/api/v1` inside the
Podman network. For a local browser, use an SSH tunnel from your laptop.

```bash
ssh -L 3100:127.0.0.1:3100 ahmad@webos.tail8ef8ed.ts.net
```

Then open `http://localhost:3100`. Set `MARKISHA_COOKIE_SECURE=0` in `deploy/.env` for this HTTP
test, and set it back to `1` when the site is behind HTTPS. Restart the web after changing it.

## Database

The compose includes `markisha-db` (Postgres 18) and a named volume `markisha-db`. The API applies
`apps/api/db/schema.sql` on first start and seeds the demo lots. Later starts load the data, so lots,
events, incidents, thresholds and reports survive API restarts. Violation photos stay in memory only.

To use Supabase instead, set `DATABASE_URL` to the Session pooler URI with
`sslmode=verify-full&sslrootcert=certs/supabase-ca.crt`, then stop the local database.

```bash
podman-compose -f deploy/compose.yaml stop db
```

The API accepts any Postgres 15+. The web and screens never talk to the database directly.

## Detector model and demo clips

The ONNX model and the five demo clips are committed under
`services/detector/models/yolo26m.onnx` and `services/detector/samples/`. The compose mounts those
directories into the detector container, so a fresh clone can start the detector without an export
step.

Seed the demo slot polygons once with a fresh database, then start the detector.

```bash
podman-compose --profile detector -f deploy/compose.yaml run --rm detector \
  markisha-detector push-slots
podman-compose --profile detector -f deploy/compose.yaml up -d detector
```

`push-slots` replaces the saved polygons, so run it only when seeding. Dashboard edits from
`/admin/kalibrasi` are stored in Postgres and `run` never overwrites them, including after an API or
detector restart. The CCTV overlay is available at `/admin/kamera` and `/admin/demo` after logging in
as `k3l`.

### Regenerate the model

Only needed when the model changes. This downloads PyTorch and Ultralytics in a throwaway uv
environment, so it can take 30 minutes or more.

```bash
podman-compose --profile detector -f deploy/compose.yaml run --rm detector \
  markisha-detector fetch-model --force
```

The export writes `services/detector/models/yolo26m.onnx`. On a rootless Podman host the container
runs as root, which maps to your host user. Do not set `user: 1000:1000`; that maps to a subuid and
cannot write the bind mounts. The compose adds `:Z` to the mounts for SELinux.

### Regenerate the demo clips

Only needed when the source clips change. The detector reads the source files listed in
`demo/cameras.json`.

```text
BLK-HDPTZ12 Security Camera Parkng Lot Surveillance Video.mp4
Security Camera Catches Parking Lot Incident.mp4
videoplayback.mp4
```

Copy them into `deploy/source-clips/`, then cut the sample spans into `services/detector/samples/`.

```bash
podman-compose --profile detector -f deploy/compose.yaml run --rm detector \
  markisha-detector prepare-samples --src-dir /clips
```

To prepare one new video without touching the committed clips, add a camera entry to
`services/detector/src/markisha_detector/demo/cameras.json`, put the file in
`deploy/source-clips/`, and pass `--camera <camera-id>` to `prepare-samples` and `calibrate`.
The demo page lists the camera by the block it is attached to. A camera entry can also set `tiles` to
split the frame into N x N crops before detection; the Aula Barat demo uses `tiles: 2` for small far
cars.

## Telegram alerts

The API records every alert even without a bot. To deliver them to the UPT K3L group:

1. Create a bot with `@BotFather` and keep its token private.
2. Create a Telegram group for UPT K3L and add the bot.
3. Send a message in the group, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy the negative `chat.id`.
4. Put the token and chat id in `deploy/.env`.

   ```text
   TELEGRAM_BOT_TOKEN=...
   TELEGRAM_CHAT_ID=-100...
   ```

5. Recreate the API container so it reads the new environment.

   ```bash
   podman-compose --env-file deploy/.env -f deploy/compose.yaml up -d --no-build --force-recreate api
   ```

6. Send a test message.

   ```bash
   podman exec markisha-api node scripts/telegram-test.ts
   ```

`TELEGRAM_CHAT_ID` is optional. When set, outside-marking violations go to that group. Lot-full and
event warnings stay in the dashboard so the group is not flooded during the demo. Leave it empty to
send every alert to each officer's own `telegram_chat_id`.

The detector sends an outside-marking violation after `violation_minutes` (default 3). Lower it in
`/admin/ambang` for a faster demo; the detector refreshes its config every 60 seconds. The violation
zone is configured per camera in `demo/cameras.json`.

## Cloudflare Tunnel

The tunnel is created once with `cloudflared tunnel login`, which prints a one-time URL. Open it in
the browser where the zone owner is signed in, choose `hiiamanop.my.id`, and authorize. The origin
certificate and tunnel credentials stay in `deploy/cloudflared/`, which is gitignored.

```bash
podman run --rm --user 0 -e HOME=/config \
  -v "$PWD/deploy/cloudflared:/config:Z" docker.io/cloudflare/cloudflared:latest tunnel login
podman run --rm --user 0 -e HOME=/config \
  -v "$PWD/deploy/cloudflared:/config:Z" docker.io/cloudflare/cloudflared:latest \
  tunnel create markisha
podman run --rm --user 0 -e HOME=/config \
  -v "$PWD/deploy/cloudflared:/config:Z" docker.io/cloudflare/cloudflared:latest \
  tunnel route dns markisha markisha.hiiamanop.my.id
```

Write `deploy/cloudflared/config.yml` with the tunnel UUID from the create output.

```yaml
tunnel: <uuid>
credentials-file: /etc/cloudflared/.cloudflared/<uuid>.json
ingress:
  - hostname: markisha.hiiamanop.my.id
    service: http://markisha-web:3000
  - service: http_status:404
```

Then start the tunnel profile.

```bash
podman-compose --profile tunnel -f deploy/compose.yaml up -d tunnel
curl -I https://markisha.hiiamanop.my.id
```

The tunnel container runs as root because the image's default user is 65532 and the credentials are
mode 600. The mount is read-only and relabelled with `:Z`.

If you create the tunnel from the Cloudflare dashboard instead, put its token in `deploy/.env` as
`CLOUDFLARE_TUNNEL_TOKEN`. The token is a secret. Keep `deploy/.env` at mode `600` and do not commit
it.

## Notes

- The API uses the Postgres service in this compose. Restarting `markisha-api` keeps the data.
  Violation photos are the exception because they stay in memory.
- `DATABASE_URL` is required when `NODE_ENV=production`; the compose provides it. An empty
  `DATABASE_URL` would fall back to the in-memory demo store only outside production.
- The demo dashboard password is `markisha-demo`. This is acceptable for a coursework demo on a
  private hostname, not for a production deployment.
- The web verifies the dashboard JWT for the camera proxy, so the API and web must share
  `MARKISHA_AUTH_SECRET`.
- YOLO26 weights are AGPL-3.0. This repository is public coursework. Commercial use needs an
  Ultralytics Enterprise Licence or a switch to an Apache-2.0 model.
- The public web and campus screens never receive camera images. CCTV is only available to
  `upt_k3l` and `system_admin`.
