# Delivery Log

This log is the durable record of completed and in-review work. Jira boards are work-in-progress
views and hide `Done` items by default, so the board alone is not an archive. Every task with a
reviewed pull request gets a row here, and every such ticket gets the `artifact` label in Jira.

## Delivered work

| Ticket | Scope | Pull request | Commit | State | Evidence |
|---|---|---|---|---|---|
| SCRUM-20 | BE-04 event mode, event CRUD, 90 percent early warning and cooldown | [#4](https://github.com/attharfirdaus/markisha/pull/4) | `65191ca` | Merged | 36 API tests, contract lint/validate/check, detector tests |
| SCRUM-21 | BE-05 occupancy history, baseline prediction, analytics and reports | [#4](https://github.com/attharfirdaus/markisha/pull/4) | `65191ca` | Merged | Same suite as SCRUM-20 |
| SCRUM-22 | FE-PUB-04 public event calendar and alternative ordering | [#5](https://github.com/attharfirdaus/markisha/pull/5) | `87fa93a` | Merged | Web tests and production build, manual public event flow |
| SCRUM-23 | FE-PUB-02b public prediction integration | [#5](https://github.com/attharfirdaus/markisha/pull/5) | `87fa93a` | Merged | Web tests and production build, manual prediction flow |
| SCRUM-24 | FE-ADM-03 analytics dashboard and violation recap | [#5](https://github.com/attharfirdaus/markisha/pull/5) | `87fa93a` | Merged | Web build, API incident and analytics endpoints, manual incidents page |
| SCRUM-25 | FE-ADM-04 event management and event report | [#5](https://github.com/attharfirdaus/markisha/pull/5) | `87fa93a` | Merged | Web build, event rename through the dashboard saved to the API, public page reflected it |
| SCRUM-6 | CV-01 YOLO26m ONNX vehicle detection pipeline | [#7](https://github.com/attharfirdaus/markisha/pull/7) | `d8c40e0` | Merged | 17 detector tests, web build, ADR 0003 |
| SCRUM-7 | CV-02 slot polygon matching and 10 second debounce | [#7](https://github.com/attharfirdaus/markisha/pull/7) | `d8c40e0` | Merged | Same detector suite |
| SCRUM-8 | CV-03 outside-marking tracking and violation reports | [#7](https://github.com/attharfirdaus/markisha/pull/7) | `d8c40e0` | Merged | Same detector suite |
| SCRUM-21 | Hourly seasonal forecast, 28-day synthetic history and forecast chart | [#11](https://github.com/attharfirdaus/markisha/pull/11) | `ef2ac24` | Merged | 42 API tests, contracts validate/check, public and admin forecast pages verified |
| SCRUM-18 | Demo page with the annotated detector stream, live count and forecast side panel | [#11](https://github.com/attharfirdaus/markisha/pull/11) | `ef2ac24` | Merged | 17 detector tests, demo stream loaded at 640x480, live counts on the public page |
| — | Self-hosted Postgres deployment, Cloudflare Tunnel and rootless Podman detector fix | [#11](https://github.com/attharfirdaus/markisha/pull/11) | `ef2ac24` | Merged | HTTPS 200, tunnel connected, detector running from the committed model and clips |
| — | Mount the committed detector model and samples in the compose | [#13](https://github.com/attharfirdaus/markisha/pull/13) | `bcca764` | Merged | Detector runs from the committed model and clips |
| SCRUM-18 | Public demo page with the ONNX-annotated recording | [#14](https://github.com/attharfirdaus/markisha/pull/14) | `98b6657` | Merged | H.264 Labtek VIII clip, 33 slots, public demo page |
| SCRUM-18 | Telegram group routing, photo proxy and action pages for outside-marking reports | [#14](https://github.com/attharfirdaus/markisha/pull/14) | `98b6657` | Merged | Test photo and action buttons delivered to UPT K3L PARKIR ITB |
| — | Grouped admin sidebar and simpler overview | [#14](https://github.com/attharfirdaus/markisha/pull/14) | `98b6657` | Merged | Sidebar groups and simplified overview verified |
| SCRUM-21 | Forecast timezone lookup optimization for the 28-day history | [#14](https://github.com/attharfirdaus/markisha/pull/14) | `98b6657` | Merged | Forecast 43 ms, public page 200 |
| SCRUM-18 | Honest per-area calibration status and one calibrated live camera | [#18](https://github.com/attharfirdaus/markisha/pull/18) | `f93f5d6` | Merged | Public page shows one live button and three calibration notes |
| — | Team UI revamp: public chrome, theme toggle, admin shell and design notes | [#19](https://github.com/attharfirdaus/markisha/pull/19) | `2c981aa` | Merged | Production build, public and admin pages verified on the deployment |
| SCRUM-18 | Top-view live camera for Labtek VIII block 2 with a draft slot file | [#20](https://github.com/attharfirdaus/markisha/pull/20) | `a3b5fab` | Merged | 17 detector tests, contracts CI, five cameras on the dashboard, 26 draft slots |
| SCRUM-18 | Persist calibrated slot polygons across API and detector restarts | [#22](https://github.com/attharfirdaus/markisha/pull/22) | `a331e39` | Merged | A slot edit survived an API and detector restart; detector startup no longer writes slots |
| SCRUM-18 | Open a live camera on all four public lot cards | [#24](https://github.com/attharfirdaus/markisha/pull/24) | `d942ceb` | Merged | Web tests, production build, four public streams returned 200 |

PR #5 merged to `main` as `d2868d5` on 2026-12-09. The feature commit is `87fa93a`, which includes
the merge of `atthar-branch` and the API wiring. The documentation commit is `de07e1c`.

PR #7 merged to `main` as `fb069cb` on 2026-12-10. The feature commit is `d8c40e0`. It adds the
YOLO26m ONNX detector, demo calibration, the CCTV stream and the detector tests.

PR #11 merged to `main` as `ef2ac24` on 2026-12-10. It adds the local Postgres deployment, the
Cloudflare Tunnel, the hourly seasonal forecast and the demo page. The detector now runs from the
committed ONNX model and demo clips, so a fresh clone can start it without an export step.

PR #19 merged to `main` as `2c981aa` on 2026-12-13 with the team UI revamp. PR #20 merged as
`a3b5fab` and adds the top-view camera `cam-labtek-8-b2` for Labtek VIII block 2. Its slot file is a
draft from parked cars until the painted bays are redrawn on the Kalibrasi page.

PR #22 merged as `a331e39` and stops `run` from pushing the committed slot files on every start, so
dashboard calibration survives API and detector restarts. `push-slots` is now the one-time seed
command and replaces saved polygons, so it is only for a fresh database.

PR #24 merged as `d942ceb` and enables the live camera on all four public lot cards. Each stream is
captioned with its own lot name, and the previous single-lot allowlist is gone.

## In progress and remaining

| Ticket | Scope | Pull request | State | Remaining |
|---|---|---|---|---|
| SCRUM-18 | Telegram delivery retry, outside-marking filter and demo live per-area mode | [#15](https://github.com/attharfirdaus/markisha/pull/15) | Merged | `7bf2399` |
| SCRUM-18 | Painted-bay calibration, tiled detection and uncertain-slot overlay | [#16](https://github.com/attharfirdaus/markisha/pull/16) | Merged | `80a00d2` |
| SCRUM-18 | Per-card live camera open/close control | [#17](https://github.com/attharfirdaus/markisha/pull/17) | Merged | `6ff9eb2` |
| SCRUM-18 | CV-04 dashboard CCTV, MJPEG stream and demo camera playback landed | [#7](https://github.com/attharfirdaus/markisha/pull/7) | In progress | Explicit G1/G2 simulation and the low-confidence block marker for G2 |
| SCRUM-19 | CV-TEST has 17 detector unit tests | [#7](https://github.com/attharfirdaus/markisha/pull/7) | To Do | U1/U2/G4 accuracy and occlusion evaluation, F1 per slot against the 0.80 target |

## Earlier deliveries

| Pull request | Scope | State |
|---|---|---|
| [#10](https://github.com/attharfirdaus/markisha/pull/10) | Podman deployment on `webos` with API, web and Postgres | Merged |
| [#9](https://github.com/attharfirdaus/markisha/pull/9) | Supabase persistence integration from `atthar-branch` | Merged |
| [#1](https://github.com/attharfirdaus/markisha/pull/1) | Core parking API, status rules, Telegram notifications | Merged |
| [#2](https://github.com/attharfirdaus/markisha/pull/2) | Public web, kiosk display, admin lot and calibration baseline | Merged |
| [#3](https://github.com/attharfirdaus/markisha/pull/3) | Admin auth, config and threshold endpoints | Merged |

## Jira archive view

Jira boards show the current sprint, not the full history. Use these JQL queries and save one as a
filter so the completed work stays visible.

```text
project = SCRUM AND statusCategory = Done ORDER BY resolved DESC
project = SCRUM AND labels = artifact ORDER BY key ASC
```

Label convention:

- `artifact` marks a ticket whose PR and verification are recorded here.
- `pr-4`, `pr-5` and `pr-7` link a ticket to its pull request.

## When to add a row

1. Open the pull request.
2. Add the ticket, scope, PR, commit and the checks that passed.
3. Add the `artifact` label to the Jira ticket.
4. Update the row when the PR merges, and add any review commit to the evidence column.
