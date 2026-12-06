from pathlib import Path

from markisha_detector.cli import SAMPLE, main

INVALID = SAMPLE.parents[1] / "invalid/ingest/slot-observation-batch--confidence-above-1.json"


def test_validate_sample_accepts_contract_example():
    assert main(["validate-sample"]) == 0


def test_validate_sample_rejects_invalid_example():
    assert Path(INVALID).exists()
    assert main(["validate-sample", str(INVALID)]) == 1
