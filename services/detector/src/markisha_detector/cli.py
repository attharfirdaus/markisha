"""markisha-detector CLI: fetch-model, prepare-samples, calibrate, push-slots, run, validate-sample."""

import argparse
import json
import logging
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from pydantic import ValidationError

from markisha_detector import demo
from markisha_detector.contracts_generated.models import SlotObservationBatch

INPUT_SIZE = 640  # keep in step with yolo26.INPUT_SIZE; not imported so the CLI starts without onnxruntime

# services/detector/src/markisha_detector/cli.py -> repo root is parents[4]
SAMPLE = (
    Path(__file__).resolve().parents[4]
    / "packages/contracts/examples/ingest/slot-observation-batch.json"
)
MAX_SAMPLE_WIDTH = 1280

log = logging.getLogger("markisha_detector")


def validate_sample(path: Path) -> SlotObservationBatch:
    return SlotObservationBatch.model_validate_json(path.read_bytes())


def cmd_validate_sample(args: argparse.Namespace) -> int:
    try:
        batch = validate_sample(args.path)
    except (OSError, ValidationError) as exc:
        print(f"invalid: {args.path}\n{exc}", file=sys.stderr)
        return 1
    print(f"ok: observation {batch.observation_id} from {batch.camera_id}, {len(batch.slots)} slots")
    return 0


def cmd_fetch_model(args: argparse.Namespace) -> int:
    """Export YOLO26m with its NMS-free head. Torch and ultralytics run in a throwaway `uv tool` env, so the
    detector venv stays onnxruntime-only (ultralytics would also pull opencv-python over the headless build)."""
    if demo.MODEL_PATH.exists() and not args.force:
        print(f"ok: {demo.MODEL_PATH} already present")
        return 0
    uv = shutil.which("uv")
    if not uv:
        print("uv not found on PATH", file=sys.stderr)
        return 1
    demo.MODELS_DIR.mkdir(parents=True, exist_ok=True)
    weights = demo.MODEL_PATH.with_suffix(".pt")  # downloaded by ultralytics from its release assets
    cmd = [uv, "tool", "run", "--from", "ultralytics", "--with", "onnx", "--with", "onnxslim", "--with", "onnxruntime",
           "yolo", "export", f"model={weights.name}", "format=onnx", "nms=False", f"imgsz={INPUT_SIZE}"]
    print("exporting:", " ".join(cmd[1:]))
    if subprocess.run(cmd, cwd=demo.MODELS_DIR).returncode != 0 or not demo.MODEL_PATH.exists():
        print("export failed", file=sys.stderr)
        return 1
    weights.unlink(missing_ok=True)
    print(f"ok: {demo.MODEL_PATH} ({demo.MODEL_PATH.stat().st_size // 1_000_000} MB)")
    return 0


def cmd_prepare_samples(args: argparse.Namespace) -> int:
    """Cut each source clip to its static span (PTZ cameras pan) and cap the width."""
    import cv2

    demo.SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
    failed = 0
    for cam in demo.load().cameras:
        if args.camera and cam.camera_id not in args.camera:
            continue
        src = args.src_dir / cam.source.file
        cap = cv2.VideoCapture(str(src))
        if not cap.isOpened():
            print(f"missing: {src}", file=sys.stderr)
            failed += 1
            continue
        fps = cap.get(cv2.CAP_PROP_FPS) or 25
        w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        scale = min(1.0, MAX_SAMPLE_WIDTH / w)
        size = (round(w * scale), round(h * scale))
        out = cv2.VideoWriter(str(cam.sample_path), cv2.VideoWriter_fourcc(*"mp4v"), fps, size)
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(cam.source.start * fps))
        frames = 0
        for _ in range(int((cam.source.end - cam.source.start) * fps)):
            ok, frame = cap.read()
            if not ok:
                break
            out.write(frame if scale == 1 else cv2.resize(frame, size))
            frames += 1
        out.release()
        cap.release()
        print(f"ok: {cam.sample_path.name} {size[0]}x{size[1]} {frames / fps:.0f}s")
    return 1 if failed else 0


def cmd_calibrate(args: argparse.Namespace) -> int:
    from markisha_detector.calibrate import calibrate
    from markisha_detector.yolo26 import Yolo26Detector

    detector = Yolo26Detector(demo.MODEL_PATH)
    for cam in demo.load().cameras:
        if args.camera and cam.camera_id not in args.camera:
            continue
        slots = calibrate(cam, detector)
        print(f"ok: {cam.camera_id} {len(slots)} slots -> {cam.slots_path.relative_to(demo.DETECTOR_DIR)}")
    return 0


def cmd_render_demo(args: argparse.Namespace) -> int:
    """Render one annotated clip for the public demo page. No API and no live camera."""
    import cv2
    import numpy as np

    from markisha_detector.geometry import overlap_ratio
    from markisha_detector.yolo26 import Yolo26Detector

    cameras = [c for c in demo.load().cameras if c.camera_id == args.camera]
    if not cameras:
        print(f"unknown camera: {args.camera}", file=sys.stderr)
        return 1
    cam = cameras[0]
    if not cam.slots_path.exists():
        print(f"missing calibration: {cam.slots_path}", file=sys.stderr)
        return 1
    slots = json.loads(cam.slots_path.read_text(encoding="utf-8"))["slots"]
    detector = Yolo26Detector(demo.MODEL_PATH)
    cap = cv2.VideoCapture(str(cam.sample_path))
    if not cap.isOpened():
        print(f"cannot open {cam.sample_path}", file=sys.stderr)
        return 1

    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    width, height = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    scale = min(1.0, 960 / width)
    size = (round(width * scale), round(height * scale))
    output = args.output or demo.SAMPLES_DIR / f"{cam.camera_id}-demo.mp4"
    writer = cv2.VideoWriter(str(output), cv2.VideoWriter_fourcc(*"mp4v"), fps, size)
    if not writer.isOpened():
        print(f"cannot write {output}", file=sys.stderr)
        return 1

    start_frame = max(0, int(args.start * fps))
    end_frame = int(args.end * fps) if args.end > 0 else None
    if start_frame:
        cap.set(cv2.CAP_PROP_POS_FRAMES, start_frame)

    occupied = {slot["id"]: False for slot in slots}
    ratios = {slot["id"]: 0.0 for slot in slots}
    frames = 0
    while True:
        if end_frame is not None and frames >= end_frame - start_frame:
            break
        ok, frame = cap.read()
        if not ok:
            break
        if frames % max(1, args.stride) == 0:
            detections = detector.detect(frame, cam.tiles)
            for slot in slots:
                best = max((overlap_ratio(d.box, slot["polygon"]) for d in detections), default=0.0)
                ratios[slot["id"]] = best
                occupied[slot["id"]] = best >= args.threshold

        image = frame.copy()
        for slot in slots:
            if occupied[slot["id"]]:
                colour = (60, 60, 230)  # occupied: red
            elif ratios[slot["id"]] >= args.threshold * 0.6:
                colour = (0, 255, 255)  # a car box partially covers it: yellow
            else:
                colour = (80, 200, 80)  # confidently empty: green
            points = np.array(slot["polygon"], dtype=np.int32)
            cv2.polylines(image, [points], True, colour, 2)
            cv2.putText(image, slot["code"], tuple(points[0] + (3, 14)), cv2.FONT_HERSHEY_SIMPLEX, 0.4, colour, 1)

        uncertain = sum(
            1
            for slot in slots
            if not occupied[slot["id"]] and ratios[slot["id"]] >= args.threshold * 0.6
        )
        free = sum(1 for value in occupied.values() if not value) - uncertain
        cv2.rectangle(image, (0, 0), (width, 34), (0, 0, 0), -1)
        cv2.putText(image, "DEMO SIMULASI - BUKAN KAMERA LOKASI NYATA", (10, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        cv2.rectangle(image, (0, height - 34), (width, height), (0, 0, 0), -1)
        cv2.putText(
            image,
            f"{free} slot kosong  |  {uncertain} belum yakin  |  YOLO26m ONNX",
            (10, height - 10),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (255, 255, 255),
            2,
        )
        writer.write(image if scale == 1 else cv2.resize(image, size))
        frames += 1

    cap.release()
    writer.release()
    print(f"ok: {output} ({output.stat().st_size // 1_000_000} MB, {frames / fps:.0f}s)")
    return 0


def push_demo_slots(api, cameras: list[demo.DemoCamera]) -> None:
    """Seed demo polygons once. Slot edits made on the dashboard live in the database and win."""
    token = api.login(os.environ.get("MARKISHA_ADMIN_USER", "k3l"), os.environ.get("MARKISHA_ADMIN_PASSWORD", "markisha-demo"))
    for cam in cameras:
        if not cam.slots_path.exists():
            log.warning("%s: no calibration file; keeping the slots the API has", cam.camera_id)
            continue
        slots = json.loads(cam.slots_path.read_text(encoding="utf-8"))["slots"]
        api.replace_slots(token, cam.block_id, slots)
        log.info("%s: pushed %d demo slots", cam.camera_id, len(slots))


def cmd_push_slots(args: argparse.Namespace) -> int:
    from markisha_detector.api import ApiClient, ApiError

    cameras = [c for c in demo.load().cameras if not args.camera or c.camera_id in args.camera]
    try:
        push_demo_slots(ApiClient(), cameras)
    except ApiError as exc:
        print(f"cannot push slots: {exc}", file=sys.stderr)
        return 1
    return 0


def cmd_run(args: argparse.Namespace) -> int:
    from markisha_detector.api import ApiClient
    from markisha_detector.stream import FrameHub, serve
    from markisha_detector.worker import CameraWorker
    from markisha_detector.yolo26 import Yolo26Detector

    config = demo.load()
    cameras = [c for c in config.cameras if not args.camera or c.camera_id in args.camera]
    api = ApiClient()
    detector = Yolo26Detector(demo.MODEL_PATH)

    hub = FrameHub()
    host = os.environ.get("MARKISHA_STREAM_HOST", "127.0.0.1")
    server = serve(hub, host=host, port=args.stream_port)
    log.info("stream on http://%s:%d/cameras", host, args.stream_port)
    workers = [CameraWorker(c, detector, api, hub, config.detect_interval_seconds) for c in cameras]
    for w in workers:
        w.start()
    try:
        while any(w.is_alive() for w in workers):
            time.sleep(1)
    except KeyboardInterrupt:
        pass
    for w in workers:
        w.stop_event.set()
    server.shutdown()
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="markisha-detector")
    sub = parser.add_subparsers(dest="command", required=True)

    cmd = sub.add_parser("validate-sample", help="Load a SlotObservationBatch JSON through the generated model.")
    cmd.add_argument("path", nargs="?", type=Path, default=SAMPLE)
    cmd.set_defaults(func=cmd_validate_sample)

    cmd = sub.add_parser("fetch-model", help="Export YOLO26m (NMS-free) to ONNX in models/.")
    cmd.add_argument("--force", action="store_true")
    cmd.set_defaults(func=cmd_fetch_model)

    cmd = sub.add_parser("prepare-samples", help="Cut the demo clips listed in demo/cameras.json into samples/.")
    cmd.add_argument("--src-dir", type=Path, required=True, help="Folder holding the original downloads.")
    cmd.add_argument("--camera", action="append", help="Only this camera id (repeatable).")
    cmd.set_defaults(func=cmd_prepare_samples)

    cmd = sub.add_parser("calibrate", help="Derive demo slot polygons from parked cars into demo/slots/.")
    cmd.add_argument("--camera", action="append", help="Only this camera id (repeatable).")
    cmd.set_defaults(func=cmd_calibrate)

    cmd = sub.add_parser("render-demo", help="Render an annotated demo clip for the public page.")
    cmd.add_argument("--camera", default="cam-aula-barat-b1", help="Camera id to render.")
    cmd.add_argument("--output", type=Path, help="Output MP4 path.")
    cmd.add_argument("--start", type=float, default=0, help="Start second in the sample.")
    cmd.add_argument("--end", type=float, default=0, help="End second in the sample; 0 means the end.")
    cmd.add_argument("--stride", type=int, default=5, help="Run detection every N frames.")
    cmd.add_argument("--threshold", type=float, default=0.5, help="Slot overlap threshold.")
    cmd.set_defaults(func=cmd_render_demo)

    cmd = sub.add_parser("push-slots", help="Seed demo slot polygons once; dashboard edits are not overwritten.")
    cmd.add_argument("--camera", action="append", help="Only this camera id (repeatable).")
    cmd.set_defaults(func=cmd_push_slots)

    cmd = sub.add_parser("run", help="Detect and send observations/violations without touching saved slots.")
    cmd.add_argument("--camera", action="append", help="Only this camera id (repeatable).")
    cmd.add_argument("--stream-port", type=int, default=8010)
    cmd.set_defaults(func=cmd_run)

    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(threadName)s %(message)s", datefmt="%H:%M:%S")
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
