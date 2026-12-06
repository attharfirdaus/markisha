"""markisha-detector CLI. CORE-01 only proves the contract models load real payloads."""

import argparse
import sys
from pathlib import Path

from pydantic import ValidationError

from markisha_detector.contracts_generated.models import SlotObservationBatch

# services/detector/src/markisha_detector/cli.py -> repo root is parents[4]
SAMPLE = (
    Path(__file__).resolve().parents[4]
    / "packages/contracts/examples/ingest/slot-observation-batch.json"
)


def validate_sample(path: Path) -> SlotObservationBatch:
    return SlotObservationBatch.model_validate_json(path.read_bytes())


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="markisha-detector")
    sub = parser.add_subparsers(dest="command", required=True)
    cmd = sub.add_parser("validate-sample", help="Load a SlotObservationBatch JSON through the generated model.")
    cmd.add_argument("path", nargs="?", type=Path, default=SAMPLE)
    args = parser.parse_args(argv)

    try:
        batch = validate_sample(args.path)
    except (OSError, ValidationError) as exc:
        print(f"invalid: {args.path}\n{exc}", file=sys.stderr)
        return 1
    print(f"ok: observation {batch.observation_id} from {batch.camera_id}, {len(batch.slots)} slots")
    return 0


if __name__ == "__main__":
    sys.exit(main())
