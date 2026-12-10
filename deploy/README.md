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
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
```

Fill the three secrets.

```bash
openssl rand -hex 32
```

Keep `MARKISHA_ADMIN_PASSWORD=markisha-demo` unless you also change the demo user seed in
`apps/api/src/store/memory.ts`. The API currently has no user-management endpoint.

## Start the API and web

```bash
podman-compose -f deploy/compose.yaml up -d --build api web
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

## Fetch the detector model

```bash
podman-compose --profile detector -f deploy/compose.yaml run --rm detector \
  markisha-detector fetch-model
```

This exports YOLO26m to `deploy/models/yolo26m.onnx`. It downloads PyTorch and Ultralytics in a
throwaway uv environment, so the first run can take several minutes and a few gigabytes. The ONNX
file is what the detector uses at runtime.

## Prepare the demo clips

The detector reads these source files from `demo/cameras.json`.

```text
BLK-HDPTZ12 Security Camera Parkng Lot Surveillance Video.mp4
Security Camera Catches Parking Lot Incident.mp4
videoplayback.mp4
```

Copy them into `deploy/source-clips/`, then cut the sample spans.

```bash
podman-compose --profile detector -f deploy/compose.yaml run --rm detector \
  markisha-detector prepare-samples --src-dir /clips
```

The samples land in `deploy/samples/`. Start the detector only after the model and samples exist.

```bash
podman-compose --profile detector -f deploy/compose.yaml up -d detector
```

The detector pushes the committed demo slot polygons to the API on every start, then posts
observations and violations. The CCTV overlay is available at `/admin/kamera` after logging in as
`k3l` or `admin`.

## Cloudflare Tunnel

Create a tunnel named `markisha` in Cloudflare Zero Trust, add the public hostname
`markisha.hiiamanop.my.id` with the service `http://markisha-web:3000`, and copy the tunnel token into
`deploy/.env` as `CLOUDFLARE_TUNNEL_TOKEN`. Then start the tunnel profile.

```bash
podman-compose --profile tunnel -f deploy/compose.yaml up -d tunnel
curl -I https://markisha.hiiamanop.my.id
```

The token is a secret. Keep `deploy/.env` at mode `600` and do not commit it.

## Notes

- The API uses the in-memory repository. Restarting `markisha-api` resets lots, events, incidents,
  and reports. The detector re-pushes demo slots on start.
- The demo dashboard password is `markisha-demo`. This is acceptable for a coursework demo on a
  private hostname, not for a production deployment.
- The web verifies the dashboard JWT for the camera proxy, so the API and web must share
  `MARKISHA_AUTH_SECRET`.
- YOLO26 weights are AGPL-3.0. This repository is public coursework. Commercial use needs an
  Ultralytics Enterprise Licence or a switch to an Apache-2.0 model.
- The public web and campus screens never receive camera images. CCTV is only available to
  `upt_k3l` and `system_admin`.
