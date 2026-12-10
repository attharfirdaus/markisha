"""Demo slot polygons from cars that stay put: a box seen in >= `min_presence` of sampled frames is a slot.

shortcut: slots that stay empty for the whole clip never appear, and a polygon is the car's box, not the
painted bay; draw real bays on the dashboard Kalibrasi page once a real camera is installed.
"""

import json
import statistics
from dataclasses import dataclass, field

import cv2

from markisha_detector.demo import DemoCamera
from markisha_detector.geometry import Box, box_cover, box_polygon, iou
from markisha_detector.yolo26 import Detection, Yolo26Detector


@dataclass
class _Cluster:
    boxes: list[Box] = field(default_factory=list)

    def median(self) -> Box:
        return tuple(statistics.median(b[i] for b in self.boxes) for i in range(4))


def ignored(box: Box, camera: DemoCamera) -> bool:
    """Excluded areas and driveways never hold slots."""
    return any(box_cover(box, zone) > 0.5 for zone in (*camera.exclude, *camera.violation_zones))


def cluster_parked(frames_dets: list[list[Detection]], min_presence: float = 0.2, match_iou: float = 0.5) -> list[Box]:
    """Group detections across frames by IoU; keep groups present in enough frames."""
    clusters: list[_Cluster] = []
    for dets in frames_dets:
        for det in dets:
            best = max(clusters, key=lambda c: iou(c.median(), det.box), default=None)
            if best is not None and iou(best.median(), det.box) >= match_iou:
                best.boxes.append(det.box)
            else:
                clusters.append(_Cluster([det.box]))
    need = max(1, round(min_presence * len(frames_dets)))
    # Drop ghost slots: a weaker cluster that overlaps a kept one is the same car seen as a merged or
    # partial box; left in, it flickers between free and taken and the lot flaps around `red`.
    kept: list[Box] = []
    for c in sorted((c for c in clusters if len(c.boxes) >= need), key=lambda c: -len(c.boxes)):
        box = c.median()
        if all(iou(box, k) < 0.3 and box_cover(box, box_polygon(k)) < 0.6 and box_cover(k, box_polygon(box)) < 0.6 for k in kept):
            kept.append(box)
    return kept


def shrink(box: Box, factor: float = 0.1) -> Box:
    """Pull each side in so a neighbour's box does not cover half of this slot."""
    dx, dy = (box[2] - box[0]) * factor, (box[3] - box[1]) * factor
    return (box[0] + dx, box[1] + dy, box[2] - dx, box[3] - dy)


def slots_from_boxes(block_id: str, boxes: list[Box]) -> list[dict]:
    """SlotInput list, numbered in reading order (rows top to bottom, then left to right)."""
    rows = sorted(boxes, key=lambda b: (round((b[1] + b[3]) / 2 / 40), (b[0] + b[2]) / 2))
    return [
        {"id": f"{block_id}-d{i:02d}", "code": f"D{i:02d}", "polygon": box_polygon(shrink(b)), "is_reserved": False}
        for i, b in enumerate(rows, 1)
    ]


def calibrate(camera: DemoCamera, detector: Yolo26Detector, samples: int = 40) -> list[dict]:
    cap = cv2.VideoCapture(str(camera.sample_path))
    if not cap.isOpened():
        raise FileNotFoundError(f"{camera.sample_path} not found; run `markisha-detector prepare-samples` first.")
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    frames_dets: list[list[Detection]] = []
    preview = None
    for k in range(samples):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(k * total / samples))
        ok, frame = cap.read()
        if not ok:
            continue
        preview = frame if preview is None else preview
        frames_dets.append([d for d in detector.detect(frame, camera.tiles) if not ignored(d.box, camera)])
    cap.release()

    slots = slots_from_boxes(camera.block_id, cluster_parked(frames_dets))
    camera.slots_path.parent.mkdir(parents=True, exist_ok=True)
    camera.slots_path.write_text(json.dumps({"block_id": camera.block_id, "slots": slots}, indent=2) + "\n", encoding="utf-8")
    if preview is not None:
        for s in slots:
            (x1, y1), (x2, y2) = s["polygon"][0], s["polygon"][2]
            cv2.rectangle(preview, (x1, y1), (x2, y2), (0, 200, 0), 2)
            cv2.putText(preview, s["code"], (x1 + 3, y1 + 16), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 255), 1)
        cv2.imwrite(str(camera.sample_path.with_name(f"{camera.camera_id}-calibration.jpg")), preview)
    return slots
