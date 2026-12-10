# ADR 0003 — YOLO26m on onnxruntime for the detector

- Status: Accepted (DET-01, DET-02)
- Date: 2026-12-10
- Context source: PRD §5 (F-01, F-02), §8.1, §12; CLAUDE.md design discussion

## Context

The PRD asks for a pretrained YOLO-family car detector, polygon matching with a 0.5 overlap
threshold, a 10 s debounce, and a 3-minute rule for cars outside the markings. The detector must run
on a laptop CPU for the pilot, and its output must match the contract (`SlotObservationBatch`,
`ViolationReport`). There are no ITB recordings yet, so the demo plays public parking-lot clips as
block cameras. The main accuracy problem in those clips is medium and distant cars.

## Decision

1. **Model: Ultralytics YOLO26m (COCO, 53.1 mAP), exported to ONNX with its NMS-free head
   (`nms=False`, output `(1, 1000, 6)`), run with onnxruntime.**
   - The first build used YOLOX-s (40.5 mAP, Apache-2.0). YOLO26m finds noticeably more of the cars in
     the back rows of the demo clips.
   - YOLO26s (48.6 mAP) is the fallback if a machine cannot keep up.
   - Torch and ultralytics are needed only to export. `fetch-model` runs them in a throwaway
     `uv tool run` environment, so the detector venv stays onnxruntime-only and does not get
     `opencv-python` installed over `opencv-python-headless`.
   - Only COCO classes car, bus and truck are kept. Nothing reads plates (N-04).
2. **Score threshold 0.15.** The NMS-free head scores medium and far cars at 0.15–0.3; in a Labtek 8
   frame a 0.3 threshold dropped 13 of 35 cars, and every box between 0.15 and 0.3 was a real car.
3. **Speed:** about 306 ms per frame with 8 onnxruntime threads on a 16-core laptop CPU, about
   3.9 detections per second in total. With 4 cameras the demo detects every 2 s per camera, which
   the 10 s debounce and 3-minute violation rule tolerate.
4. **Matching stays in plain Python** (`geometry.py`): slot occupied when a car box covers at least
   `slot_overlap_threshold` of the slot polygon. Every threshold comes from
   `GET /ingest/cameras/{id}/config`, never a constant.
5. **Violations:** cars that fill no slot and sit inside a configured `violation_zones` polygon are
   tracked by IoU; the timer restarts when the car moves. After `violation_minutes` the detector posts
   one `ViolationReport` with a JPEG of the block.
6. **Demo calibration:** slot polygons come from cars present in at least 20 % of sampled frames, with
   overlapping weaker boxes dropped. They are committed in `demo/slots/` and pushed on every `run`,
   because the API keeps data in memory.
7. **CCTV view:** the detector serves overlay frames on 127.0.0.1:8010 only. The web proxies them
   under `/admin/kamera-stream/{camera_id}` after verifying the dashboard JWT itself, for `upt_k3l` and
   `system_admin`. Public pages never receive camera images.

## Consequences

- **Licence:** YOLO26 code and weights are AGPL-3.0. The Markisha repository is public and this is
  coursework, which meets the AGPL terms. Closed-source or commercial use needs an Ultralytics
  Enterprise Licence, or a switch to an Apache-2.0 model (RF-DETR N–L, D-FINE, YOLOX).
- Small cars are still missed at 640 input; tiling or a larger input is the next step if F1 per slot
  falls below 0.80 (K3).
- Slots that stay empty for the whole clip never appear in demo calibration; real bays should be drawn
  on the Kalibrasi page.
- The web must share `MARKISHA_AUTH_SECRET` with the API for the stream proxy.
- The exported model (78 MB) and the cut demo clips (126 MB, open data) are committed so a fresh clone
  can run the demo; `fetch-model` and `prepare-samples` rebuild them. Real ITB recordings must never
  be committed: they show people and plates (N-04).
