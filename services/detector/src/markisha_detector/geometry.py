"""Plain-Python geometry for slot matching. Boxes are (x1, y1, x2, y2) in frame pixels."""

from collections.abc import Sequence

Point = tuple[float, float]
Box = tuple[float, float, float, float]


def polygon_area(poly: Sequence[Sequence[float]]) -> float:
    """Shoelace area; orientation does not matter."""
    n = len(poly)
    if n < 3:
        return 0.0
    s = 0.0
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2


def clip_polygon_to_box(poly: Sequence[Sequence[float]], box: Box) -> list[Point]:
    """Sutherland-Hodgman clip of any simple polygon against an axis-aligned box."""
    x1, y1, x2, y2 = box
    out: list[Point] = [(float(p[0]), float(p[1])) for p in poly]
    edges = (
        (lambda p: p[0] >= x1, lambda a, b: _cross_x(a, b, x1)),
        (lambda p: p[0] <= x2, lambda a, b: _cross_x(a, b, x2)),
        (lambda p: p[1] >= y1, lambda a, b: _cross_y(a, b, y1)),
        (lambda p: p[1] <= y2, lambda a, b: _cross_y(a, b, y2)),
    )
    for inside, cross in edges:
        if not out:
            break
        src, out = out, []
        prev = src[-1]
        for cur in src:
            if inside(cur):
                if not inside(prev):
                    out.append(cross(prev, cur))
                out.append(cur)
            elif inside(prev):
                out.append(cross(prev, cur))
            prev = cur
    return out


def _cross_x(a: Point, b: Point, x: float) -> Point:
    t = (x - a[0]) / (b[0] - a[0])
    return (x, a[1] + t * (b[1] - a[1]))


def _cross_y(a: Point, b: Point, y: float) -> Point:
    t = (y - a[1]) / (b[1] - a[1])
    return (a[0] + t * (b[0] - a[0]), y)


def overlap_ratio(box: Box, poly: Sequence[Sequence[float]]) -> float:
    """RB-03: share of the slot polygon covered by the car box (0..1)."""
    area = polygon_area(poly)
    if area <= 0:
        return 0.0
    return polygon_area(clip_polygon_to_box(poly, box)) / area


def box_cover(box: Box, poly: Sequence[Sequence[float]]) -> float:
    """Share of the car box that lies inside the polygon (0..1); used for zones."""
    bw, bh = box[2] - box[0], box[3] - box[1]
    if bw <= 0 or bh <= 0:
        return 0.0
    return polygon_area(clip_polygon_to_box(poly, box)) / (bw * bh)


def iou(a: Box, b: Box) -> float:
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def box_polygon(box: Box) -> list[list[int]]:
    x1, y1, x2, y2 = (round(v) for v in box)
    return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]
