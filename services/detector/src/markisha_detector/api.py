"""Stdlib HTTP client for the Markisha API: ingest (service token) and admin login (demo calibration push)."""

import json
import os
import uuid
from dataclasses import dataclass, field
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


class ApiError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(f"HTTP {status}: {detail}")
        self.status = status


@dataclass
class ApiClient:
    # 127.0.0.1, not localhost: the API listens on IPv4 and Windows spends ~2 s per request trying ::1 first.
    base_url: str = field(default_factory=lambda: os.environ.get("MARKISHA_API_BASE_URL", "http://127.0.0.1:3001/api/v1"))
    ingest_token: str = field(default_factory=lambda: os.environ.get("MARKISHA_INGEST_TOKEN", "dev-ingest-token"))
    timeout: float = 10.0

    def _request(self, method: str, path: str, token: str, body: bytes | None = None, content_type: str | None = None) -> Any:
        headers = {"accept": "application/json"}
        if token:
            headers["authorization"] = f"Bearer {token}"
        if content_type:
            headers["content-type"] = content_type
        req = Request(self.base_url + path, data=body, method=method, headers=headers)
        try:
            with urlopen(req, timeout=self.timeout) as res:
                raw = res.read()
        except HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")
            try:
                detail = json.loads(detail).get("detail", detail)
            except ValueError:
                pass
            raise ApiError(exc.code, str(detail)) from None
        except (URLError, TimeoutError, ConnectionError) as exc:
            raise ApiError(0, f"API unreachable: {exc}") from None
        return json.loads(raw) if raw else None

    def _json(self, method: str, path: str, token: str, payload: Any = None) -> Any:
        body = None if payload is None else json.dumps(payload).encode()
        return self._request(method, path, token, body, "application/json" if body else None)

    # ---- ingest (serviceAuth)
    def camera_config(self, camera_id: str) -> dict:
        return self._json("GET", f"/ingest/cameras/{camera_id}/config", self.ingest_token)

    def post_observations(self, camera_id: str, batch: dict) -> dict:
        return self._json("POST", f"/ingest/cameras/{camera_id}/observations", self.ingest_token, batch)

    def post_violation(self, camera_id: str, metadata: dict, jpeg: bytes) -> dict:
        boundary = uuid.uuid4().hex
        body = b"".join(
            (
                f"--{boundary}\r\n".encode(),
                b'Content-Disposition: form-data; name="metadata"\r\nContent-Type: application/json\r\n\r\n',
                json.dumps(metadata).encode(),
                f"\r\n--{boundary}\r\n".encode(),
                b'Content-Disposition: form-data; name="photo"; filename="violation.jpg"\r\nContent-Type: image/jpeg\r\n\r\n',
                jpeg,
                f"\r\n--{boundary}--\r\n".encode(),
            )
        )
        return self._request(
            "POST", f"/ingest/cameras/{camera_id}/violations", self.ingest_token, body, f"multipart/form-data; boundary={boundary}"
        )

    # ---- admin (bearerAuth), used only to push demo slot polygons
    def login(self, username: str, password: str) -> str:
        res = self._request(
            "POST", "/auth/login", "", json.dumps({"username": username, "password": password}).encode(), "application/json"
        )
        return res["access_token"]

    def replace_slots(self, admin_token: str, block_id: str, slots: list[dict]) -> list[dict]:
        return self._json("PUT", f"/admin/blocks/{block_id}/slots", admin_token, {"slots": slots})["data"]
