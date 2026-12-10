"""Demo wiring: which clip plays as which block camera (demo/cameras.json), and where files live."""

import json
from dataclasses import dataclass, field
from pathlib import Path

PACKAGE_DIR = Path(__file__).resolve().parent
DETECTOR_DIR = PACKAGE_DIR.parents[1]  # services/detector
MODELS_DIR = DETECTOR_DIR / "models"
SAMPLES_DIR = DETECTOR_DIR / "samples"
CAMERAS_FILE = PACKAGE_DIR / "demo" / "cameras.json"
SLOTS_DIR = PACKAGE_DIR / "demo" / "slots"
MODEL_PATH = MODELS_DIR / "yolo26m.onnx"

Polygon = list[list[float]]


@dataclass(frozen=True)
class SourceClip:
    file: str  # file name of the original download, looked up in --src-dir
    start: float  # seconds; the clip is cut to a span where the camera does not pan
    end: float


@dataclass(frozen=True)
class DemoCamera:
    camera_id: str
    block_id: str
    sample: str  # file name in samples/
    source: SourceClip
    violation_zones: list[Polygon] = field(default_factory=list)  # driveways where parking is not allowed
    exclude: list[Polygon] = field(default_factory=list)  # ignored entirely: far lots, overlays, other blocks
    tiles: int = 1  # split the frame into N x N crops before detection; helps small far cars

    @property
    def sample_path(self) -> Path:
        return SAMPLES_DIR / self.sample

    @property
    def slots_path(self) -> Path:
        return SLOTS_DIR / f"{self.camera_id}.json"


@dataclass(frozen=True)
class DemoConfig:
    detect_interval_seconds: float
    cameras: list[DemoCamera]


def load(path: Path = CAMERAS_FILE) -> DemoConfig:
    raw = json.loads(path.read_text(encoding="utf-8"))
    cameras = [
        DemoCamera(
            camera_id=c["camera_id"],
            block_id=c["block_id"],
            sample=c["sample"],
            source=SourceClip(**c["source"]),
            violation_zones=c.get("violation_zones", []),
            exclude=c.get("exclude", []),
            tiles=int(c.get("tiles", 1)),
        )
        for c in raw["cameras"]
    ]
    return DemoConfig(detect_interval_seconds=float(raw.get("detect_interval_seconds", 1.0)), cameras=cameras)
