import numpy as np
import pytest

from markisha_detector.calibrate import cluster_parked, slots_from_boxes
from markisha_detector.contracts_generated.models import SlotInput, SlotObservationBatch, ViolationReport
from markisha_detector.demo import DemoCamera, SourceClip
from markisha_detector.geometry import box_cover, clip_polygon_to_box, iou, overlap_ratio, polygon_area
from markisha_detector.worker import CameraWorker, SlotDebouncer, ViolationTracker, match_slots, outside_marking
from markisha_detector.yolo26 import Detection, decode, letterbox

SQUARE = [[0, 0], [10, 0], [10, 10], [0, 10]]


def det(box, score=0.9):
    return Detection(box=tuple(float(v) for v in box), score=score, label="car")


# ---------------------------------------------------------------- geometry
def test_polygon_area_and_clip():
    assert polygon_area(SQUARE) == 100
    assert polygon_area(clip_polygon_to_box(SQUARE, (5, 5, 20, 20))) == 25
    assert clip_polygon_to_box(SQUARE, (20, 20, 30, 30)) == []


def test_overlap_ratio_is_share_of_slot_covered():
    assert overlap_ratio((0, 0, 10, 5), SQUARE) == pytest.approx(0.5)
    assert overlap_ratio((-5, -5, 50, 50), SQUARE) == pytest.approx(1.0)
    triangle = [[0, 0], [10, 0], [0, 10]]
    assert overlap_ratio((0, 0, 5, 5), triangle) == pytest.approx(25 / 50)


def test_box_cover_and_iou():
    assert box_cover((5, 0, 15, 10), SQUARE) == pytest.approx(0.5)
    assert iou((0, 0, 10, 10), (5, 0, 15, 10)) == pytest.approx(50 / 150)


# ---------------------------------------------------------------- slot debounce (RB-04)
def test_debounce_needs_consistent_reading():
    d = SlotDebouncer()
    assert d.update("s", False, 0.9, now=0, debounce_s=10)  # first reading sets the state
    assert not d.update("s", True, 0.8, now=1, debounce_s=10)
    assert not d.update("s", False, 0.9, now=5, debounce_s=10)  # flicker resets the candidate
    assert not d.update("s", True, 0.8, now=6, debounce_s=10)
    assert not d.update("s", True, 0.8, now=15, debounce_s=10)
    assert d.update("s", True, 0.8, now=16, debounce_s=10)
    assert d.states["s"].stable is True


# ---------------------------------------------------------------- matching
SLOTS = [{"slot_id": "b-d01", "polygon": SQUARE}, {"slot_id": "b-d02", "polygon": [[20, 0], [30, 0], [30, 10], [20, 10]]}]


def test_match_slots_uses_threshold():
    out = match_slots([det((0, 0, 10, 6), 0.8)], SLOTS, threshold=0.5)
    assert out["b-d01"] == (True, 0.8)
    assert out["b-d02"] == (False, 1.0)
    assert match_slots([det((0, 0, 10, 4))], SLOTS, threshold=0.5)["b-d01"][0] is False


def test_outside_marking_needs_zone_and_no_slot():
    zone = [[0, 20], [40, 20], [40, 40], [0, 40]]
    in_zone = det((5, 22, 15, 32))
    in_slot = det((0, 0, 10, 10))
    nowhere = det((50, 50, 60, 60))
    assert outside_marking([in_zone, in_slot, nowhere], SLOTS, 0.5, [zone]) == [in_zone]


# ---------------------------------------------------------------- violation tracker (RB-06)
def test_tracker_times_stationary_car_and_restarts_when_it_moves():
    t = ViolationTracker(prefix="blk")
    t.update([det((0, 0, 10, 10))], now=0)
    t.update([det((1, 0, 11, 10))], now=100)  # still parked
    assert t.due(now=100, violation_s=180) == []
    assert [x.track_id for x in t.due(now=180, violation_s=180)] == ["blk-00001"]
    t.update([det((8, 0, 18, 10))], now=181)  # moved: timer restarts
    assert t.tracks[0].first_seen == 181
    assert t.due(now=200, violation_s=180) == []


def test_tracker_drops_tracks_after_grace():
    t = ViolationTracker(prefix="blk")
    t.update([det((0, 0, 10, 10))], now=0)
    t.update([], now=3)
    assert len(t.tracks) == 1
    t.update([], now=10)
    assert t.tracks == []


# ---------------------------------------------------------------- calibration
def test_cluster_parked_keeps_cars_present_often():
    parked = det((100, 100, 140, 130))
    passing = [det((x, 300, x + 40, 330)) for x in range(0, 400, 80)]
    frames = [[parked, passing[i]] if i < len(passing) else [parked] for i in range(10)]
    boxes = cluster_parked(frames, min_presence=0.2)
    assert boxes == [(100, 100, 140, 130)]


def test_cluster_parked_drops_ghost_box_overlapping_a_stronger_one():
    car = det((100, 100, 140, 130))
    merged = det((95, 95, 190, 135))  # two neighbours detected as one box now and then
    frames = [[car, merged] if i % 3 == 0 else [car] for i in range(9)]
    assert cluster_parked(frames, min_presence=0.2) == [(100, 100, 140, 130)]


def test_slots_from_boxes_are_valid_slot_inputs():
    slots = slots_from_boxes("labtek-5-b1", [(300, 50, 340, 80), (10, 200, 60, 240), (10, 55, 50, 85)])
    assert [s["code"] for s in slots] == ["D01", "D02", "D03"]
    assert slots[0]["polygon"][0][0] == 14  # top row, leftmost first; shrunk by 10 %
    for s in slots:
        SlotInput.model_validate(s)


# ---------------------------------------------------------------- yolo26 pre/post-processing
def test_letterbox_centres_frame_and_scales_to_unit_rgb():
    frame = np.zeros((720, 1280, 3), dtype=np.uint8)
    frame[:, :, 2] = 255  # pure red in BGR
    img, ratio, pad = letterbox(frame, 640)
    assert img.shape == (3, 640, 640) and img.dtype == np.float32
    assert ratio == 0.5 and pad == (0, 140)  # 1280x720 -> 640x360, 140 px grey above and below
    assert img[0, 320, 320] == 1.0 and img[2, 320, 320] == 0.0  # channel 0 is red after BGR->RGB
    assert img[0, 10, 320] == pytest.approx(114 / 255)


def test_decode_maps_rows_back_to_frame_and_keeps_vehicles():
    rows = np.zeros((1000, 6), dtype=np.float32)
    rows[0] = [100, 200, 164, 232, 0.9, 2]  # car
    rows[1] = [101, 201, 165, 233, 0.6, 7]  # same pickup also scored as truck: deduped
    rows[2] = [300, 300, 340, 400, 0.95, 0]  # person: dropped
    rows[3] = [400, 300, 460, 330, 0.2, 2]  # below threshold
    dets = decode(rows, ratio=0.5, pad=(0, 140), score_threshold=0.3, dedupe_iou=0.7)
    assert len(dets) == 1
    assert dets[0].label == "car"
    assert dets[0].box == pytest.approx((200, 120, 328, 184))  # (x - 0, y - 140) / 0.5


# ---------------------------------------------------------------- payloads match the contract
def make_worker() -> CameraWorker:
    cam = DemoCamera("cam-labtek-5-b1", "labtek-5-b1", "x.mp4", SourceClip("x.mp4", 0, 1))
    w = CameraWorker(cam, detector=None, api=None, hub=None, detect_interval=1)
    w.debouncer.update("labtek-5-b1-d01", True, 0.93, now=0, debounce_s=10)
    w.tracker.update([det((-3, 5, 40, 30), 0.814)], now=1_765_000_000)
    return w


def test_observation_batch_matches_contract():
    w = make_worker()
    batch = w.batch([{"slot_id": "labtek-5-b1-d01"}], now=1_765_000_015.7, w=1280, h=720)
    model = SlotObservationBatch.model_validate(batch)
    assert batch["observed_at"].endswith("Z")
    assert model.unmatched_tracks[0].bbox.x == 0  # clamped to the frame


def test_violation_metadata_matches_contract():
    w = make_worker()
    report = w.violation_metadata(w.tracker.tracks[0], now=1_765_000_200, w=1280, h=720)
    ViolationReport.model_validate(report)


# ---------------------------------------------------------------- demo slot seeding
def test_push_demo_slots_seeds_every_camera_once():
    import json

    from markisha_detector import cli, demo

    replaced = []

    class FakeApi:
        def login(self, username, password):
            return "token"

        def replace_slots(self, token, block_id, slots):
            replaced.append((block_id, len(slots)))

    cameras = demo.load().cameras
    cli.push_demo_slots(FakeApi(), cameras)

    expected = []
    for cam in cameras:
        slots = json.loads(cam.slots_path.read_text(encoding="utf-8"))["slots"]
        expected.append((cam.block_id, len(slots)))
    assert replaced == expected
