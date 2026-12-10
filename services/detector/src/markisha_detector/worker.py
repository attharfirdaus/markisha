"""One thread per camera: play the clip in real time, detect, debounce slots, track cars parked outside
the markings, send observations and violations to the API, and publish an overlay frame for the stream."""

import itertools
import logging
import threading
import time
import uuid
from collections import deque
from dataclasses import dataclass, field
from datetime import UTC, datetime

import cv2
import numpy as np

from markisha_detector.api import ApiClient, ApiError
from markisha_detector.demo import DemoCamera
from markisha_detector.geometry import Box, box_cover, iou, overlap_ratio
from markisha_detector.stream import FrameHub
from markisha_detector.yolo26 import Detection, Yolo26Detector

log = logging.getLogger(__name__)

CONFIG_REFRESH_SECONDS = 60
TRACK_GRACE_SECONDS = 5  # a parked car missed for a few detections keeps its track
TRACK_MATCH_IOU = 0.3
STATIONARY_IOU = 0.5  # below this vs. where it stopped, the car moved and its timer restarts
STREAM_FPS = 10
OUTBOX_LIMIT = 200


def wire(ts: float) -> str:
    return datetime.fromtimestamp(ts, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ---------------------------------------------------------------- slot debounce (RB-04)
@dataclass
class SlotState:
    stable: bool | None = None  # None until the first reading
    candidate: bool | None = None
    since: float = 0.0
    confidence: float = 0.0


class SlotDebouncer:
    def __init__(self) -> None:
        self.states: dict[str, SlotState] = {}

    def update(self, slot_id: str, occupied: bool, confidence: float, now: float, debounce_s: float) -> bool:
        """Feed one raw reading; returns True when the stable state changed."""
        s = self.states.setdefault(slot_id, SlotState())
        if s.stable is None:
            s.stable, s.candidate, s.since, s.confidence = occupied, occupied, now, confidence
            return True
        if occupied == s.stable:
            s.candidate, s.confidence = occupied, confidence
            return False
        if s.candidate != occupied:
            s.candidate, s.since = occupied, now
        if now - s.since >= debounce_s:
            s.stable, s.confidence = occupied, confidence
            return True
        return False

    def keep_only(self, slot_ids: set[str]) -> None:
        for sid in set(self.states) - slot_ids:
            del self.states[sid]


# ---------------------------------------------------------------- outside-marking tracker (RB-06)
@dataclass
class Track:
    track_id: str
    box: Box
    anchor: Box  # where the car stopped
    first_seen: float  # start of the current stationary period (`started_at`)
    last_seen: float
    score: float
    reported: bool = False


@dataclass
class ViolationTracker:
    prefix: str
    tracks: list[Track] = field(default_factory=list)
    _ids: itertools.count = field(default_factory=lambda: itertools.count(1))

    def update(self, dets: list[Detection], now: float) -> None:
        free = list(dets)
        for t in sorted(self.tracks, key=lambda t: -t.score):
            best = max(free, key=lambda d: iou(d.box, t.box), default=None)
            if best is None or iou(best.box, t.box) < TRACK_MATCH_IOU:
                continue
            free.remove(best)
            t.box, t.score, t.last_seen = best.box, best.score, now
            if iou(best.box, t.anchor) < STATIONARY_IOU:
                t.anchor, t.first_seen, t.reported = best.box, now, False
        for d in free:
            self.tracks.append(Track(f"{self.prefix}-{next(self._ids):05d}", d.box, d.box, now, now, d.score))
        self.tracks = [t for t in self.tracks if now - t.last_seen <= TRACK_GRACE_SECONDS]

    def due(self, now: float, violation_s: float) -> list[Track]:
        return [t for t in self.tracks if not t.reported and now - t.first_seen >= violation_s]


def bbox(box: Box, width: int, height: int) -> dict:
    x1, y1 = max(0, round(box[0])), max(0, round(box[1]))
    x2, y2 = min(width, round(box[2])), min(height, round(box[3]))
    return {"x": x1, "y": y1, "width": max(1, x2 - x1), "height": max(1, y2 - y1)}


# ---------------------------------------------------------------- per-frame matching
def match_slots(dets: list[Detection], slots: list[dict], threshold: float) -> dict[str, tuple[bool, float]]:
    """RB-03: a slot is occupied when some car box covers >= threshold of its polygon."""
    out = {}
    for slot in slots:
        best_ratio, best_score = 0.0, 0.0
        for d in dets:
            r = overlap_ratio(d.box, slot["polygon"])
            if r > best_ratio:
                best_ratio, best_score = r, d.score
        occupied = best_ratio >= threshold
        out[slot["slot_id"]] = (occupied, round(best_score if occupied else 1 - best_ratio, 2))
    return out


def outside_marking(dets: list[Detection], slots: list[dict], threshold: float, zones: list) -> list[Detection]:
    """Cars that fill no slot and sit mostly inside a no-parking zone."""
    return [
        d
        for d in dets
        if all(overlap_ratio(d.box, s["polygon"]) < threshold for s in slots)
        and any(box_cover(d.box, z) > 0.5 for z in zones)
    ]


# ---------------------------------------------------------------- worker
class CameraWorker(threading.Thread):
    def __init__(self, camera: DemoCamera, detector: Yolo26Detector, api: ApiClient, hub: FrameHub, detect_interval: float):
        super().__init__(name=camera.camera_id, daemon=True)
        self.camera = camera
        self.detector = detector
        self.api = api
        self.hub = hub
        self.detect_interval = detect_interval
        self.stop_event = threading.Event()
        self.config: dict | None = None
        self.config_at = 0.0
        self.debouncer = SlotDebouncer()
        self.tracker = ViolationTracker(prefix=camera.camera_id.removeprefix("cam-"))
        self.outbox: deque[dict] = deque(maxlen=OUTBOX_LIMIT)  # unsent batches, resent with the same id (N-09)
        self.violations: deque[tuple[dict, bytes]] = deque(maxlen=OUTBOX_LIMIT)
        self.last_sent = 0.0
        self.dets: list[Detection] = []

    # -- config from the API: polygons and thresholds are never constants here
    def refresh_config(self, now: float) -> None:
        try:
            self.config = self.api.camera_config(self.camera.camera_id)
            self.config_at = now
            self.debouncer.keep_only({s["slot_id"] for s in self.config["slots"]})
        except ApiError as exc:
            log.warning("%s: config unavailable (%s)", self.camera.camera_id, exc)
            self.config_at = now - CONFIG_REFRESH_SECONDS + 5  # retry soon

    def run(self) -> None:
        cap = cv2.VideoCapture(str(self.camera.sample_path))
        if not cap.isOpened():
            log.error("%s: cannot open %s", self.camera.camera_id, self.camera.sample_path)
            return
        fps = cap.get(cv2.CAP_PROP_FPS) or 25
        started, frame_no, last_detect, last_render = time.monotonic(), 0, 0.0, 0.0
        while not self.stop_event.is_set():
            ok, frame = cap.read()
            if not ok:  # loop the clip
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                started, frame_no = time.monotonic(), 0
                continue
            frame_no += 1
            lag = started + frame_no / fps - time.monotonic()
            if lag > 0:
                time.sleep(lag)
            elif lag < -1 and frame_no % 2:  # behind real time: skip decoding work, not wall time
                continue

            mono, now = time.monotonic(), time.time()
            if now - self.config_at >= CONFIG_REFRESH_SECONDS:
                self.refresh_config(now)
            if self.config and mono - last_detect >= self.detect_interval:
                last_detect = mono
                self.step(frame, now)
            if mono - last_render >= 1 / STREAM_FPS:
                last_render = mono
                self.hub.publish(self.camera.camera_id, self.render(frame, now), frame)
        cap.release()

    def step(self, frame: np.ndarray, now: float) -> None:
        cfg, th = self.config, self.config["thresholds"]
        slots = cfg["slots"]
        excluded = self.camera.exclude
        self.dets = [d for d in self.detector.detect(frame, self.camera.tiles) if not any(box_cover(d.box, z) > 0.5 for z in excluded)]

        changed = False
        for slot_id, (occupied, conf) in match_slots(self.dets, slots, th["slot_overlap_threshold"]).items():
            changed |= self.debouncer.update(slot_id, occupied, conf, now, th["slot_debounce_seconds"])

        outside = outside_marking(self.dets, slots, th["slot_overlap_threshold"], self.camera.violation_zones)
        self.tracker.update(outside, now)
        h, w = frame.shape[:2]
        for track in self.tracker.due(now, th["violation_minutes"] * 60):
            track.reported = True
            self.violations.append((self.violation_metadata(track, now, w, h), self.photo(frame, track)))

        if changed or now - self.last_sent >= th["camera_heartbeat_seconds"]:
            self.outbox.append(self.batch(slots, now, w, h))
            self.last_sent = now
        self.flush()

    def batch(self, slots: list[dict], now: float, w: int, h: int) -> dict:
        states = self.debouncer.states
        return {
            "observation_id": str(uuid.uuid4()),
            "camera_id": self.camera.camera_id,
            "observed_at": wire(now),
            "slots": [
                {"slot_id": s["slot_id"], "occupied": states[s["slot_id"]].stable, "confidence": states[s["slot_id"]].confidence}
                for s in slots
                if s["slot_id"] in states
            ],
            "unmatched_tracks": [
                {"track_id": t.track_id, "first_seen_at": wire(t.first_seen), "bbox": bbox(t.box, w, h), "confidence": round(t.score, 2)}
                for t in self.tracker.tracks
            ],
        }

    def violation_metadata(self, track: Track, now: float, w: int, h: int) -> dict:
        return {
            "track_id": track.track_id,
            "block_id": self.camera.block_id,
            "started_at": wire(track.first_seen),
            "confirmed_at": wire(now),
            "bbox": bbox(track.box, w, h),
            "confidence": round(track.score, 2),
        }

    def photo(self, frame: np.ndarray, track: Track) -> bytes:
        img = frame.copy()
        x1, y1, x2, y2 = (round(v) for v in track.box)
        cv2.rectangle(img, (x1, y1), (x2, y2), (0, 0, 255), 3)
        return cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes()

    def flush(self) -> None:
        """Send in order; stop at the first network failure and keep the rest for the next tick (G3)."""
        while self.outbox:
            try:
                self.api.post_observations(self.camera.camera_id, self.outbox[0])
            except ApiError as exc:
                if exc.status == 0 or exc.status >= 500:
                    return
                log.warning("%s: observation rejected (%s); refreshing config", self.camera.camera_id, exc)
                self.config_at = 0.0  # e.g. slots replaced on the dashboard
            self.outbox.popleft()
        while self.violations:
            metadata, jpeg = self.violations[0]
            try:
                res = self.api.post_violation(self.camera.camera_id, metadata, jpeg)
                log.info("%s: violation %s -> incident %s", self.camera.camera_id, metadata["track_id"], res["incident_id"])
            except ApiError as exc:
                if exc.status == 0 or exc.status >= 500:
                    return
                log.warning("%s: violation rejected (%s)", self.camera.camera_id, exc)
            self.violations.popleft()

    # -- overlay for the dashboard CCTV view and the explicit demo-only public page
    def render(self, frame: np.ndarray, now: float) -> bytes:
        img = frame.copy()
        if self.config:
            states = self.debouncer.states
            uncertain_below = 1 - self.config["thresholds"]["slot_overlap_threshold"] * 0.6
            for s in self.config["slots"]:
                st = states.get(s["slot_id"])
                if not st:
                    colour = (128, 128, 128)  # no reading yet
                elif st.stable:
                    colour = (60, 60, 230)  # occupied: red
                elif st.confidence < uncertain_below:
                    colour = (0, 255, 255)  # uncertain empty: yellow, a car box may be partially over it
                else:
                    colour = (80, 200, 80)  # confidently empty: green
                pts = np.array(s["polygon"], dtype=np.int32)
                cv2.polylines(img, [pts], True, colour, 2)
                cv2.putText(img, s["code"], tuple(pts[0] + (3, 14)), cv2.FONT_HERSHEY_SIMPLEX, 0.4, colour, 1)
            for z in self.camera.violation_zones:
                cv2.polylines(img, [np.array(z, dtype=np.int32)], True, (0, 165, 255), 1)
            limit = self.config["thresholds"]["violation_minutes"] * 60
            for t in self.tracker.tracks:
                x1, y1, x2, y2 = (round(v) for v in t.box)
                waited = int(now - t.first_seen)
                colour = (0, 0, 255) if t.reported else (0, 165, 255)
                label = "PELANGGARAN" if t.reported else f"{waited // 60}:{waited % 60:02d} / {int(limit) // 60}:{int(limit) % 60:02d}"
                cv2.rectangle(img, (x1, y1), (x2, y2), colour, 2)
                cv2.putText(img, label, (x1, max(12, y1 - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, colour, 2)
        stamp = datetime.fromtimestamp(now).strftime("%H:%M:%S")
        h, w = img.shape[:2]
        cv2.rectangle(img, (0, h - 34), (w, h), (0, 0, 0), -1)  # own strip so clip OSD text stays readable
        cv2.putText(img, f"{self.camera.camera_id}  {stamp}", (10, h - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        if w > 960:
            img = cv2.resize(img, (960, round(h * 960 / w)))
        return cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 70])[1].tobytes()
