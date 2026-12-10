"""YOLO26m (COCO, AGPL-3.0) exported to ONNX with its NMS-free head, run on onnxruntime.

Only vehicle classes are kept; nothing reads plates (N-04). Export: `markisha-detector fetch-model`.
"""

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

from markisha_detector.geometry import Box

# COCO class ids: 2 car, 5 bus, 7 truck. Pickups and vans come out as car or truck.
VEHICLE_CLASSES = {2: "car", 5: "bus", 7: "truck"}
INPUT_SIZE = 640


@dataclass(frozen=True)
class Detection:
    box: Box
    score: float
    label: str


class Yolo26Detector:
    # 0.15, not the usual 0.25-0.3: the NMS-free head scores medium and far cars at 0.15-0.3, and on the demo
    # clips every box in that band was a real car (0.3 dropped 13 of 35 cars in the Labtek 8 frame).
    def __init__(self, model_path: Path, score_threshold: float = 0.15, dedupe_iou: float = 0.7):
        if not model_path.exists():
            raise FileNotFoundError(f"{model_path} not found; run `markisha-detector fetch-model` first.")
        opts = ort.SessionOptions()
        # Measured on a 16-core laptop: 2 threads 620 ms/frame, 8 threads 306 ms, more threads no faster.
        opts.intra_op_num_threads = 8
        # Idle threads would busy-wait between the 2 s detections and hold most of the CPU.
        opts.add_session_config_entry("session.intra_op.allow_spinning", "0")
        self.session = ort.InferenceSession(str(model_path), opts, providers=["CPUExecutionProvider"])
        self.input_name = self.session.get_inputs()[0].name
        self.score_threshold = score_threshold
        self.dedupe_iou = dedupe_iou

    def detect(self, frame: np.ndarray, tiles: int = 1) -> list[Detection]:
        """Detect vehicles. `tiles > 1` runs the model on overlapping crops and merges the boxes,
        which helps small far cars in wide camera views."""
        if tiles <= 1:
            return self._detect(frame)

        height, width = frame.shape[:2]
        overlap = 0.1
        detections: list[Detection] = []
        for row in range(tiles):
            for col in range(tiles):
                x1 = max(0, int(col * width / tiles - (overlap * width / tiles if col else 0)))
                y1 = max(0, int(row * height / tiles - (overlap * height / tiles if row else 0)))
                x2 = min(width, int((col + 1) * width / tiles + (overlap * width / tiles if col < tiles - 1 else 0)))
                y2 = min(height, int((row + 1) * height / tiles + (overlap * height / tiles if row < tiles - 1 else 0)))
                crop = frame[y1:y2, x1:x2]
                if crop.size == 0:
                    continue
                for det in self._detect(crop):
                    detections.append(
                        Detection(
                            (det.box[0] + x1, det.box[1] + y1, det.box[2] + x1, det.box[3] + y1),
                            det.score,
                            det.label,
                        )
                    )
        return self._nms(detections)

    def _detect(self, frame: np.ndarray) -> list[Detection]:
        img, ratio, pad = letterbox(frame, INPUT_SIZE)
        rows = self.session.run(None, {self.input_name: img[None]})[0][0]
        return decode(rows, ratio, pad, self.score_threshold, self.dedupe_iou)

    def _nms(self, detections: list[Detection]) -> list[Detection]:
        if not detections:
            return []
        boxes = [[d.box[0], d.box[1], d.box[2] - d.box[0], d.box[3] - d.box[1]] for d in detections]
        scores = [d.score for d in detections]
        indices = cv2.dnn.NMSBoxes(boxes, scores, self.score_threshold, self.dedupe_iou)
        return [detections[int(i)] for i in np.array(indices).flatten()]


def letterbox(frame: np.ndarray, size: int) -> tuple[np.ndarray, float, tuple[float, float]]:
    """Ultralytics preprocessing: keep aspect, centre on 114 grey, RGB, CHW float32 scaled to 0-1."""
    h, w = frame.shape[:2]
    ratio = min(size / h, size / w)
    nw, nh = round(w * ratio), round(h * ratio)
    dx, dy = (size - nw) / 2, (size - nh) / 2
    top, left = round(dy - 0.1), round(dx - 0.1)
    padded = np.full((size, size, 3), 114, dtype=np.uint8)
    padded[top : top + nh, left : left + nw] = cv2.resize(frame, (nw, nh), interpolation=cv2.INTER_LINEAR)
    rgb = padded[:, :, ::-1].transpose(2, 0, 1)
    return np.ascontiguousarray(rgb, dtype=np.float32) / 255.0, ratio, (left, top)


def decode(
    rows: np.ndarray, ratio: float, pad: tuple[float, float], score_threshold: float, dedupe_iou: float
) -> list[Detection]:
    """NMS-free rows (N, 6) of x1, y1, x2, y2, score, class in input pixels -> vehicles in frame pixels."""
    keep = (rows[:, 4] >= score_threshold) & np.isin(rows[:, 5].astype(int), list(VEHICLE_CLASSES))
    rows = rows[keep]
    if not len(rows):
        return []
    boxes = (rows[:, :4] - np.array([pad[0], pad[1], pad[0], pad[1]])) / ratio
    # The head already gives one box per object per class; a pickup scored as both car and truck is
    # still one vehicle, so drop near-identical boxes across classes.
    idx = cv2.dnn.NMSBoxes(
        [[float(b[0]), float(b[1]), float(b[2] - b[0]), float(b[3] - b[1])] for b in boxes],
        rows[:, 4].astype(float).tolist(),
        score_threshold,
        dedupe_iou,
    )
    return [
        Detection(box=tuple(float(v) for v in boxes[i]), score=float(rows[i, 4]), label=VEHICLE_CLASSES[int(rows[i, 5])])
        for i in np.array(idx).flatten()
    ]
