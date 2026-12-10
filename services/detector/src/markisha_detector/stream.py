"""Overlay frames for the dashboard CCTV view, served on 127.0.0.1 only.

The web proxies these under /admin/kamera-stream/{camera_id} after checking the dashboard role, so camera
images never reach public pages (N-04). Binding to loopback keeps the port itself off the network.
"""

import json
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import cv2
import numpy as np

BOUNDARY = "markishaframe"


class FrameHub:
    def __init__(self) -> None:
        self._frames: dict[str, bytes] = {}
        self._raw: dict[str, np.ndarray] = {}
        self._cond = threading.Condition()

    def publish(self, camera_id: str, jpeg: bytes, raw: np.ndarray | None = None) -> None:
        with self._cond:
            self._frames[camera_id] = jpeg
            if raw is not None:
                self._raw[camera_id] = raw
            self._cond.notify_all()

    def latest(self, camera_id: str) -> bytes | None:
        with self._cond:
            return self._frames.get(camera_id)

    def raw_jpeg(self, camera_id: str) -> bytes | None:
        """Full-resolution frame without overlay, for drawing slot polygons in pixel coordinates."""
        with self._cond:
            raw = self._raw.get(camera_id)
        return None if raw is None else cv2.imencode(".jpg", raw, [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tobytes()

    def wait_next(self, camera_id: str, previous: bytes | None, timeout: float = 5.0) -> bytes | None:
        with self._cond:
            self._cond.wait_for(lambda: self._frames.get(camera_id) is not previous, timeout)
            return self._frames.get(camera_id)

    def cameras(self) -> list[str]:
        with self._cond:
            return sorted(self._frames)


PATH = re.compile(r"^/cameras/([a-z0-9-]+)\.(raw\.jpg|jpg|mjpg)$")


def make_handler(hub: FrameHub) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args) -> None:  # quiet; the worker logs what matters
            pass

        def do_GET(self) -> None:
            if self.path == "/cameras":
                return self._send(200, "application/json", json.dumps({"cameras": hub.cameras()}).encode())
            m = PATH.match(self.path)
            kind = m.group(2) if m else None
            frame = (hub.raw_jpeg if kind == "raw.jpg" else hub.latest)(m.group(1)) if m else None
            if frame is None:
                return self._send(404, "text/plain", b"no frame")
            if kind != "mjpg":
                return self._send(200, "image/jpeg", frame)
            self.send_response(200)
            self.send_header("Content-Type", f"multipart/x-mixed-replace; boundary={BOUNDARY}")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            try:
                while frame is not None:
                    self.wfile.write(f"--{BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: {len(frame)}\r\n\r\n".encode())
                    self.wfile.write(frame + b"\r\n")
                    frame = hub.wait_next(m.group(1), frame)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

        def _send(self, status: int, content_type: str, body: bytes) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

    return Handler


def serve(hub: FrameHub, host: str = "127.0.0.1", port: int = 8010) -> ThreadingHTTPServer:
    server = ThreadingHTTPServer((host, port), make_handler(hub))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, name="stream", daemon=True).start()
    return server
