#!/usr/bin/env python3
"""Kinboard hero meshes.

Builds a closed glTF statue for each launch hero. Cross-sections are lofted
from the key-art silhouette into a thick volume (real side and back, not a
card). The front half is painted from the approved still. The back half is
the costume color wrapped around that volume. Idle and walk clips ride the
same skeleton.

Outputs:
  assets/heroes/<id>.glb
  assets/heroes/<id>.board.glb

Shipped meshes, including Poseidon and Athena, come from
`python3 tools/import-fal-heroes.py`. This loft is the earlier silhouette
builder and will overwrite a fal GLB if that id is listed below.
"""
from __future__ import annotations

import json
import struct
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "assets" / "heroes" / "ref"
OUT = ROOT / "assets" / "heroes"

HEROES = ("heracles", "perseus", "zeus", "hades")
RIM = {
    "heracles": (0.45, 0.30, 0.16, 1),
    "perseus": (0.10, 0.16, 0.38, 1),
    "zeus": (0.78, 0.70, 0.52, 1),
    "hades": (0.07, 0.06, 0.16, 1),
}
JOINTS = (
    "hips", "spine", "chest", "head",
    "armL", "armR", "thighL", "shinL", "thighR", "shinR",
)


def smoothstep(edge0, edge1, value):
    span = edge1 - edge0
    if abs(span) < 1e-6:
        return 0.0
    t = min(1.0, max(0.0, (value - edge0) / span))
    return t * t * (3 - 2 * t)


def quat_xyz(rx, ry, rz):
    cx, sx = np.cos(rx * 0.5), np.sin(rx * 0.5)
    cy, sy = np.cos(ry * 0.5), np.sin(ry * 0.5)
    cz, sz = np.cos(rz * 0.5), np.sin(rz * 0.5)
    return (
        sx * cy * cz + cx * sy * sz,
        cx * sy * cz - sx * cy * sz,
        cx * cy * sz + sx * sy * cz,
        cx * cy * cz - sx * sy * sz,
    )


def cutout(path: Path):
    image = Image.open(path).convert("RGB")
    rgb = np.asarray(image).astype(np.float32)
    luma = rgb.mean(axis=2)
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    blue = rgb[:, :, 2] - rgb[:, :, 0]
    # Studio backdrops are smooth and nearly gray. Costume, even dark cloth,
    # carries more chroma than that backdrop, so a hard chroma cut keeps the cloak.
    mask = (chroma >= 10) | (luma >= 54)
    # Black boots and dark hems sit against the figure. Pull them back in
    # before the hole fill, limited to the lower body so the backdrop stays out.
    lower = np.zeros_like(mask)
    lower[int(mask.shape[0] * 0.42):] = True
    mask = mask | (binary_dilate(mask, 10) & (luma < 50) & (chroma >= 2.5) & lower)
    mask = binary_close(mask, 4)
    mask = fill_holes(mask)
    mask = binary_erode(mask, 3)
    mask = trim_ground(mask, rgb)
    mask = keep_largest(mask)
    mask = binary_dilate(mask, 1)
    rgba = np.zeros(rgb.shape[:2] + (4,), dtype=np.uint8)
    rgba[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.where(mask, 255, 0)
    bleed(rgba, 12)
    return rgba


def trim_ground(mask: np.ndarray, rgb: np.ndarray) -> np.ndarray:
    """Drop the painted floor under the sandals without eating the boots."""
    luma = rgb.mean(axis=2)
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    gy = np.abs(np.diff(luma, axis=0, prepend=luma[:1]))
    gx = np.abs(np.diff(luma, axis=1, prepend=luma[:, :1]))
    flat = (gx + gy) < 18
    height = mask.shape[0]
    widths = mask.sum(axis=1)
    body_rows = widths[int(height * 0.35):int(height * 0.62)]
    body = float(np.median(body_rows)) if body_rows.size else 80.0
    for y in range(height - 1, int(height * 0.78), -1):
        cols = np.where(mask[y])[0]
        if len(cols) < 10:
            continue
        span = int(cols[-1] - cols[0])
        if span < max(36.0, body * 0.45):
            continue
        dull = flat[y, cols] & (chroma[y, cols] < 22) & (luma[y, cols] < 120)
        mask[y, cols[dull]] = False
    return mask


def binary_dilate(mask: np.ndarray, radius: int) -> np.ndarray:
    out = mask
    for _ in range(radius):
        padded = np.pad(out, 1, constant_values=False)
        out = (
            padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:] | padded[1:-1, 1:-1]
            | padded[:-2, :-2] | padded[:-2, 2:] | padded[2:, :-2] | padded[2:, 2:]
        )
    return out


def binary_erode(mask: np.ndarray, radius: int) -> np.ndarray:
    out = mask
    for _ in range(radius):
        padded = np.pad(out, 1, constant_values=False)
        out = (
            padded[:-2, 1:-1] & padded[2:, 1:-1] & padded[1:-1, :-2] & padded[1:-1, 2:] & padded[1:-1, 1:-1]
            & padded[:-2, :-2] & padded[:-2, 2:] & padded[2:, :-2] & padded[2:, 2:]
        )
    return out


def binary_close(mask: np.ndarray, radius: int) -> np.ndarray:
    return binary_erode(binary_dilate(mask, radius), radius)


def fill_holes(mask: np.ndarray) -> np.ndarray:
    height, width = mask.shape
    outside = np.zeros_like(mask, dtype=bool)
    queue = deque()
    for x in range(width):
        if not mask[0, x]:
            outside[0, x] = True
            queue.append((0, x))
        if not mask[height - 1, x] and not outside[height - 1, x]:
            outside[height - 1, x] = True
            queue.append((height - 1, x))
    for y in range(height):
        if not mask[y, 0] and not outside[y, 0]:
            outside[y, 0] = True
            queue.append((y, 0))
        if not mask[y, width - 1] and not outside[y, width - 1]:
            outside[y, width - 1] = True
            queue.append((y, width - 1))
    while queue:
        y, x = queue.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if ny < 0 or nx < 0 or ny >= height or nx >= width or outside[ny, nx] or mask[ny, nx]:
                continue
            outside[ny, nx] = True
            queue.append((ny, nx))
    return mask | ~outside


def keep_largest(mask: np.ndarray) -> np.ndarray:
    height, width = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    best = []
    best_count = 0
    for y in range(height):
        row = mask[y]
        for x in range(width):
            if not row[x] or seen[y, x]:
                continue
            queue = deque([(y, x)])
            seen[y, x] = True
            cells = [(y, x)]
            while queue:
                cy, cx = queue.popleft()
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if ny < 0 or nx < 0 or ny >= height or nx >= width:
                        continue
                    if seen[ny, nx] or not mask[ny, nx]:
                        continue
                    seen[ny, nx] = True
                    queue.append((ny, nx))
                    cells.append((ny, nx))
            if len(cells) > best_count:
                best = cells
                best_count = len(cells)
    cleaned = np.zeros_like(mask)
    for y, x in best:
        cleaned[y, x] = True
    return cleaned


def bleed(rgba: np.ndarray, radius: int) -> None:
    alpha = rgba[:, :, 3] > 0
    color = rgba[:, :, :3]
    for _ in range(radius):
        padded_color = np.pad(color, ((1, 1), (1, 1), (0, 0)), mode="edge")
        padded_alpha = np.pad(alpha, 1, constant_values=False)
        neighbor = padded_alpha[1:-1, 1:-1]
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sample_alpha = padded_alpha[1 + dy:padded_alpha.shape[0] - 1 + dy, 1 + dx:padded_alpha.shape[1] - 1 + dx]
            sample_color = padded_color[1 + dy:padded_color.shape[0] - 1 + dy, 1 + dx:padded_color.shape[1] - 1 + dx]
            fill = ~neighbor & sample_alpha
            color[fill] = sample_color[fill]
            neighbor = neighbor | sample_alpha
        alpha = neighbor
    rgba[:, :, :3] = color


def normal_map(rgba: np.ndarray) -> np.ndarray:
    rgb = rgba[:, :, :3].astype(np.float32)
    alpha = rgba[:, :, 3].astype(np.float32) / 255.0
    luma = (0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]) * alpha
    luma = np.pad(luma, 1, mode="edge")
    dx = luma[1:-1, 2:] - luma[1:-1, :-2]
    dy = luma[1:-1, :-2] - luma[1:-1, 2:]
    strength = 1.8
    normal = np.stack((-dx * strength, -dy * strength, np.full(dx.shape, 255.0)), axis=-1)
    length = np.linalg.norm(normal, axis=-1, keepdims=True)
    normal = normal / np.maximum(length, 1e-6)
    return ((normal * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8)


def resize_rgba(rgba: np.ndarray, long_side: int):
    image = Image.fromarray(rgba, mode="RGBA")
    width, height = image.size
    scale = long_side / max(width, height)
    size = (max(1, int(width * scale)), max(1, int(height * scale)))
    return np.asarray(image.resize(size, Image.Resampling.LANCZOS))


def build_surface(rgba: np.ndarray, step: int):
    alpha = rgba[:, :, 3] > 16
    height, width = alpha.shape
    rows = height // step
    cols = width // step
    cropped = alpha[: rows * step, : cols * step]
    solid = cropped.reshape(rows, step, cols, step).any(axis=(1, 3))
    solid = dilate_bool(solid)
    distance = distance_field(solid)
    cap = 11.0
    bulge = np.clip(distance, 0, cap) / cap
    bulge = bulge ** 0.62
    for _ in range(2):
        bulge = blur_masked(bulge, solid)
    ys, xs = np.where(solid)
    if len(ys) == 0:
        raise RuntimeError("empty hero mask")
    top, bottom = int(ys.min()), int(ys.max())
    left, right = int(xs.min()), int(xs.max())
    pixel_height = (bottom - top + 1) * step
    scale = 1.88 / pixel_height
    center = (left + right) * 0.5 * step
    depth = 0.34

    positions = []
    normals = []
    uvs = []
    colors = []
    front_index = {}
    back_index = {}

    def add(i, j, z, color):
        px = (j + 0.5) * step
        py = (i + 0.5) * step
        x = (px - center) * scale
        y = (bottom - i) * step * scale
        u = px / width
        v = py / height
        positions.append((x, y, z))
        normals.append((0.0, 0.0, 0.0))
        uvs.append((u, v))
        colors.append(color)
        return len(positions) - 1

    for i, j in zip(ys.tolist(), xs.tolist()):
        z_front = float(bulge[i, j]) * depth
        front_index[(i, j)] = add(i, j, z_front, (1, 1, 1))
        back_index[(i, j)] = add(i, j, -0.06, (0.55, 0.5, 0.46))

    front_tris = []
    back_tris = []
    for i in range(rows - 1):
        for j in range(cols - 1):
            corners = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            if not all(corner in front_index for corner in corners):
                continue
            a, b, c, d = (front_index[corner] for corner in corners)
            # (i, j) is up-left in mesh space, so a->d->c is counter-clockwise from the front.
            front_tris.extend((a, d, c, a, c, b))
            ba, bb, bc, bd = (back_index[corner] for corner in corners)
            back_tris.extend((ba, bb, bc, ba, bc, bd))

    side_positions = []
    side_normals = []
    side_uvs = []
    side_tris = []

    def push_side(i0, j0, i1, j1, normal):
        ids = []
        for i, j, front in ((i0, j0, True), (i1, j1, True), (i1, j1, False), (i0, j0, False)):
            src = front_index[(i, j)] if front else back_index[(i, j)]
            side_positions.append(positions[src])
            side_normals.append(normal)
            side_uvs.append(uvs[front_index[(i, j)]])
            ids.append(len(side_positions) - 1)
        side_tris.extend((ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]))

    def occupied(i, j):
        return (i, j) in front_index

    for i in range(rows):
        for j in range(cols - 1):
            if not (occupied(i, j) and occupied(i, j + 1)):
                continue
            if not (occupied(i + 1, j) and occupied(i + 1, j + 1)):
                push_side(i, j, i, j + 1, (0.0, -1.0, 0.0))
            if not (occupied(i - 1, j) and occupied(i - 1, j + 1)):
                push_side(i, j + 1, i, j, (0.0, 1.0, 0.0))
    for i in range(rows - 1):
        for j in range(cols):
            if not (occupied(i, j) and occupied(i + 1, j)):
                continue
            if not (occupied(i, j + 1) and occupied(i + 1, j + 1)):
                push_side(i, j, i + 1, j, (1.0, 0.0, 0.0))
            if not (occupied(i, j - 1) and occupied(i + 1, j - 1)):
                push_side(i + 1, j, i, j, (-1.0, 0.0, 0.0))

    accumulate_normals(positions, front_tris + back_tris, normals)
    pack = lambda rows: np.asarray(rows, dtype=np.float32)
    front_pos = pack(positions)
    min_y = float(front_pos[:, 1].min())
    front_pos[:, 1] -= min_y
    side_pos = pack(side_positions)
    if len(side_pos):
        side_pos[:, 1] -= min_y
    height_m = float(front_pos[:, 1].max())
    half_w = max(0.12, float(np.percentile(np.abs(front_pos[:, 0]), 86)))
    weights, joints = skin_weights(front_pos, height_m, half_w)
    side_weights = np.zeros((len(side_pos), 4), dtype=np.float32)
    side_joints = np.zeros((len(side_pos), 4), dtype=np.uint8)
    if len(side_pos):
        side_weights, side_joints = skin_weights(side_pos, height_m, half_w)
    mesh = {
        "position": front_pos,
        "normal": pack(normals),
        "uv": pack(uvs),
        "color": pack(colors),
        "joints": joints,
        "weights": weights,
        "front": np.asarray(front_tris, dtype=np.uint32),
        "back": np.asarray(back_tris, dtype=np.uint32),
        "side_position": side_pos,
        "side_normal": pack(side_normals) if side_normals else np.zeros((0, 3), np.float32),
        "side_uv": pack(side_uvs) if side_uvs else np.zeros((0, 2), np.float32),
        "side_joints": side_joints,
        "side_weights": side_weights,
        "side": np.asarray(side_tris, dtype=np.uint32),
        "height": height_m,
        "half_w": half_w,
    }
    mesh["bones"] = bone_layout(height_m, half_w, float(np.median(front_pos[:, 2])))
    return mesh


def dilate_bool(mask: np.ndarray) -> np.ndarray:
    padded = np.pad(mask, 1, constant_values=False)
    return (
        padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:] | padded[1:-1, 1:-1]
    )


def blur_masked(field: np.ndarray, mask: np.ndarray) -> np.ndarray:
    padded = np.pad(field, 1, mode="edge")
    blurred = (
        padded[:-2, 1:-1] + padded[2:, 1:-1] + padded[1:-1, :-2] + padded[1:-1, 2:] + padded[1:-1, 1:-1] * 2
    ) / 6.0
    out = field.copy()
    out[mask] = blurred[mask]
    return out


def distance_field(solid: np.ndarray) -> np.ndarray:
    height, width = solid.shape
    dist = np.where(solid, 1e4, 0).astype(np.float32)
    for y in range(height):
        for x in range(width):
            value = dist[y, x]
            if y:
                value = min(value, dist[y - 1, x] + 1)
            if x:
                value = min(value, dist[y, x - 1] + 1)
            if y and x:
                value = min(value, dist[y - 1, x - 1] + 1.414)
            dist[y, x] = value
    for y in range(height - 1, -1, -1):
        for x in range(width - 1, -1, -1):
            value = dist[y, x]
            if y + 1 < height:
                value = min(value, dist[y + 1, x] + 1)
            if x + 1 < width:
                value = min(value, dist[y, x + 1] + 1)
            if y + 1 < height and x + 1 < width:
                value = min(value, dist[y + 1, x + 1] + 1.414)
            dist[y, x] = value
    dist[~solid] = 0
    return dist


def accumulate_normals(positions, tris, normals):
    for index in range(0, len(tris), 3):
        a, b, c = tris[index], tris[index + 1], tris[index + 2]
        pa, pb, pc = (np.array(positions[i]) for i in (a, b, c))
        normal = np.cross(pb - pa, pc - pa)
        for vertex in (a, b, c):
            normals[vertex] = (
                normals[vertex][0] + float(normal[0]),
                normals[vertex][1] + float(normal[1]),
                normals[vertex][2] + float(normal[2]),
            )
    for index, normal in enumerate(normals):
        length = (normal[0] ** 2 + normal[1] ** 2 + normal[2] ** 2) ** 0.5
        if length < 1e-8:
            normals[index] = (0.0, 0.0, 1.0)
        else:
            normals[index] = (normal[0] / length, normal[1] / length, normal[2] / length)


def skin_weights(points: np.ndarray, height: float, half_w: float):
    """Lower body belongs to one leg so a stride reads instead of a wobble."""
    count = len(points)
    weights = np.zeros((count, 4), dtype=np.float32)
    joints = np.zeros((count, 4), dtype=np.uint8)
    index = {name: i for i, name in enumerate(JOINTS)}
    for n, (x, y, _z) in enumerate(points):
        yn = 0.0 if height <= 1e-6 else y / height
        values = {name: 0.0 for name in JOINTS}
        if yn < 0.56:
            side = "L" if x >= 0 else "R"
            knee = smoothstep(0.34, 0.12, yn)
            thigh = 1.0 - knee
            # Keep a little hip weight at the top of the thigh so the mesh doesn't tear.
            hip = smoothstep(0.42, 0.56, yn) * 0.35
            thigh *= 1.0 - hip
            values[f"thigh{side}"] = thigh
            values[f"shin{side}"] = knee
            values["hips"] = hip
        elif yn > 0.84:
            head = smoothstep(0.84, 0.96, yn)
            values["head"] = head
            values["chest"] = 1.0 - head
        else:
            reach = abs(x) / max(half_w, 1e-3)
            arm = 0.0
            if reach > 0.55:
                arm = min(1.0, (reach - 0.55) / 0.4) * 0.85
            if x >= 0:
                values["armL"] = arm
            else:
                values["armR"] = arm
            body = 1.0 - arm
            values["chest"] = body * 0.78
            values["spine"] = body * 0.22
        ranked = sorted(values.items(), key=lambda item: item[1], reverse=True)[:4]
        total = sum(weight for _name, weight in ranked) or 1.0
        for slot, (name, weight) in enumerate(ranked):
            joints[n, slot] = index[name]
            weights[n, slot] = weight / total
    return weights, joints


def bone_layout(height: float, half_w: float, mid_z: float):
    hip_x = half_w * 0.34
    world = {
        "hips": (0.0, height * 0.56, mid_z),
        "spine": (0.0, height * 0.66, mid_z),
        "chest": (0.0, height * 0.76, mid_z),
        "head": (0.0, height * 0.88, mid_z + 0.02),
        "armL": (half_w * 0.72, height * 0.76, mid_z),
        "armR": (-half_w * 0.72, height * 0.76, mid_z),
        "thighL": (hip_x, height * 0.52, mid_z),
        "shinL": (hip_x, height * 0.28, mid_z),
        "thighR": (-hip_x, height * 0.52, mid_z),
        "shinR": (-hip_x, height * 0.28, mid_z),
    }
    parent = {
        "hips": None,
        "spine": "hips",
        "chest": "spine",
        "head": "chest",
        "armL": "chest",
        "armR": "chest",
        "thighL": "hips",
        "shinL": "thighL",
        "thighR": "hips",
        "shinR": "thighR",
    }
    local = {}
    for name, position in world.items():
        owner = parent[name]
        if owner is None:
            local[name] = position
        else:
            ox, oy, oz = world[owner]
            local[name] = (position[0] - ox, position[1] - oy, position[2] - oz)
    return {"world": world, "local": local, "parent": parent}


def sample_clip(name, duration, fps, bones, pose):
    frames = int(round(duration * fps))
    times = []
    packs = {joint: [] for joint in JOINTS}
    for frame in range(frames + 1):
        phase = frame / frames
        times.append(phase * duration)
        rotations = pose(phase)
        for joint in JOINTS:
            packs[joint].extend(rotations[joint])
    return {"name": name, "duration": duration, "times": times, "rotations": packs}


def pose_idle(phase, bones):
    wave = np.sin(phase * np.pi * 2)
    look = np.sin(phase * np.pi * 2 * 0.5)
    rotations = {name: quat_xyz(0, 0, 0) for name in JOINTS}
    rotations["chest"] = quat_xyz(wave * 0.018, 0, 0)
    rotations["spine"] = quat_xyz(-wave * 0.012, 0, wave * 0.01)
    rotations["head"] = quat_xyz(0, look * 0.05, 0)
    rotations["hips"] = quat_xyz(0, 0, wave * 0.012)
    return rotations


def pose_walk(phase, bones):
    stride = np.sin(phase * np.pi * 2)
    sway = np.cos(phase * np.pi * 2)
    rotations = {name: quat_xyz(0, 0, 0) for name in JOINTS}
    rotations["thighL"] = quat_xyz(-stride * 0.72, 0, 0)
    rotations["thighR"] = quat_xyz(stride * 0.72, 0, 0)
    rotations["shinL"] = quat_xyz(max(0.0, stride) * 0.9, 0, 0)
    rotations["shinR"] = quat_xyz(max(0.0, -stride) * 0.9, 0, 0)
    rotations["armL"] = quat_xyz(stride * 0.7, 0, 0)
    rotations["armR"] = quat_xyz(-stride * 0.7, 0, 0)
    rotations["hips"] = quat_xyz(0, stride * 0.08, sway * 0.06)
    rotations["spine"] = quat_xyz(-sway * 0.05, 0, 0)
    rotations["chest"] = quat_xyz(sway * 0.04, 0, -stride * 0.04)
    rotations["head"] = quat_xyz(0, -stride * 0.06, 0)
    return rotations


class Blob:
    def __init__(self):
        self.data = bytearray()
        self.views = []
        self.accessors = []

    def pad(self, alignment=4):
        while len(self.data) % alignment:
            self.data.append(0)

    def view(self, raw: bytes, target=None):
        self.pad(4)
        offset = len(self.data)
        self.data.extend(raw)
        entry = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw)}
        if target:
            entry["target"] = target
        self.views.append(entry)
        return len(self.views) - 1

    def accessor(self, view, count, type_, component, extras=None):
        entry = {
            "bufferView": view,
            "byteOffset": 0,
            "componentType": component,
            "count": count,
            "type": type_,
        }
        if extras:
            entry.update(extras)
        self.accessors.append(entry)
        return len(self.accessors) - 1


def f32(array):
    return np.asarray(array, dtype=np.float32).tobytes()


def pack_glb(hero, level, rgba, normal, mesh):
    enclosed = bool(mesh.get("enclosed"))
    color = resize_rgba(rgba, 768 if level == "showcase" else 512)
    color_png = png_bytes(Image.fromarray(color, mode="RGBA"))
    normal_png = b""
    if not enclosed and normal is not None:
        normal_image = Image.fromarray(normal, mode="RGB").resize((color.shape[1], color.shape[0]), Image.Resampling.LANCZOS)
        normal_png = png_bytes(normal_image)

    blob = Blob()
    front = mesh["front"]
    back = mesh["back"]
    body_index = front.astype(np.uint32) if enclosed else np.concatenate([front, back]).astype(np.uint32)
    attributes = {}
    for key, type_, component in (
        ("position", "VEC3", 5126),
        ("normal", "VEC3", 5126),
        ("uv", "VEC2", 5126),
        ("color", "VEC3", 5126),
        ("joints", "VEC4", 5121),
        ("weights", "VEC4", 5126),
    ):
        array = mesh[key if key != "uv" else "uv"]
        if key == "joints":
            raw = mesh["joints"].tobytes()
            count = len(mesh["joints"])
        elif key == "weights":
            raw = f32(mesh["weights"])
            count = len(mesh["weights"])
        elif key == "uv":
            raw = f32(mesh["uv"])
            count = len(mesh["uv"])
        else:
            raw = f32(mesh[{"position": "position", "normal": "normal", "color": "color"}[key]])
            count = len(mesh[key if key != "color" else "color"])
        view = blob.view(raw, 34962)
        extras = None
        if key == "position":
            mins = mesh["position"].min(axis=0)
            maxs = mesh["position"].max(axis=0)
            extras = {"min": mins.tolist(), "max": maxs.tolist()}
        attributes[{"uv": "TEXCOORD_0", "color": "COLOR_0", "joints": "JOINTS_0", "weights": "WEIGHTS_0"}.get(key, key.upper())] = blob.accessor(view, count, type_, component, extras)
    index_view = blob.view(body_index.tobytes(), 34963)
    body_accessor = blob.accessor(index_view, len(body_index), "SCALAR", 5125)
    back_accessor = None
    if enclosed and len(back):
        back_index = back.astype(np.uint32)
        back_view = blob.view(back_index.tobytes(), 34963)
        back_accessor = blob.accessor(back_view, len(back_index), "SCALAR", 5125)

    side_attributes = None
    side_accessor = None
    if len(mesh["side"]):
        side_attributes = {}
        for key, type_, component, semantic in (
            ("side_position", "VEC3", 5126, "POSITION"),
            ("side_normal", "VEC3", 5126, "NORMAL"),
            ("side_uv", "VEC2", 5126, "TEXCOORD_0"),
            ("side_joints", "VEC4", 5121, "JOINTS_0"),
            ("side_weights", "VEC4", 5126, "WEIGHTS_0"),
        ):
            array = mesh[key]
            raw = array.tobytes() if component == 5121 else f32(array)
            view = blob.view(raw, 34962)
            extras = None
            if semantic == "POSITION" and len(array):
                extras = {"min": array.min(axis=0).tolist(), "max": array.max(axis=0).tolist()}
            side_attributes[semantic] = blob.accessor(view, len(array), type_, component, extras)
        side_view = blob.view(mesh["side"].tobytes(), 34963)
        side_accessor = blob.accessor(side_view, len(mesh["side"]), "SCALAR", 5125)

    inverse = []
    for name in JOINTS:
        tx, ty, tz = mesh["bones"]["world"][name]
        inverse.extend([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -tx, -ty, -tz, 1])
    inverse_view = blob.view(np.asarray(inverse, dtype=np.float32).tobytes())
    inverse_accessor = blob.accessor(inverse_view, len(JOINTS), "MAT4", 5126)

    color_view = blob.view(color_png)
    normal_view = blob.view(normal_png) if normal_png else None

    nodes = []
    node_index = {}
    for name in JOINTS:
        tx, ty, tz = mesh["bones"]["local"][name]
        nodes.append({"name": name, "translation": [tx, ty, tz], "children": []})
        node_index[name] = len(nodes) - 1
    for name in JOINTS:
        parent = mesh["bones"]["parent"][name]
        if parent:
            nodes[node_index[parent]]["children"].append(node_index[name])
    for node in nodes:
        if not node["children"]:
            del node["children"]

    primitives = [{
        "attributes": attributes,
        "indices": body_accessor,
        "material": 0,
    }]
    if enclosed and back_accessor is not None:
        primitives.append({
            "attributes": attributes,
            "indices": back_accessor,
            "material": 1,
        })
    elif side_accessor is not None:
        primitives.append({
            "attributes": side_attributes,
            "indices": side_accessor,
            "material": 1,
        })
    mesh_node = {
        "name": hero,
        "mesh": 0,
        "skin": 0,
    }
    nodes.append(mesh_node)

    def clip_json(clip):
        times = np.asarray(clip["times"], dtype=np.float32)
        time_view = blob.view(times.tobytes())
        time_acc = blob.accessor(time_view, len(times), "SCALAR", 5126, {"min": [float(times[0])], "max": [float(times[-1])]})
        channels = []
        samplers = []
        for joint in JOINTS:
            values = np.asarray(clip["rotations"][joint], dtype=np.float32)
            view = blob.view(values.tobytes())
            output = blob.accessor(view, len(times), "VEC4", 5126)
            sampler = len(samplers)
            samplers.append({"input": time_acc, "output": output, "interpolation": "LINEAR"})
            channels.append({"sampler": sampler, "target": {"node": node_index[joint], "path": "rotation"}})
        return {"name": clip["name"], "channels": channels, "samplers": samplers}

    idle = sample_clip("idle", 2.8, 8, mesh["bones"], lambda phase: pose_idle(phase, mesh["bones"]))
    walk = sample_clip("walk", 0.64, 20, mesh["bones"], lambda phase: pose_walk(phase, mesh["bones"]))
    # Clips were sampled before their buffer views; accessors created above are valid
    # because blob.view appends. Build the animation JSON now.
    animations = [clip_json(idle), clip_json(walk)]

    gltf = {
        "asset": {"version": "2.0", "generator": "kinboard-hero-statue"},
        "extensionsUsed": ["KHR_materials_unlit"] if enclosed else [],
        "scene": 0,
        "scenes": [{"nodes": [node_index["hips"], len(nodes) - 1]}],
        "nodes": nodes,
        "skins": [{
            "joints": [node_index[name] for name in JOINTS],
            "inverseBindMatrices": inverse_accessor,
            "skeleton": node_index["hips"],
        }],
        "meshes": [{"name": f"{hero}-{level}", "primitives": primitives}],
        "materials": [
            {
                "name": f"{hero}-paint",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [1, 1, 1, 1],
                    "baseColorTexture": {"index": 0},
                    "metallicFactor": 0.04,
                    "roughnessFactor": 0.62,
                },
                "extensions": {"KHR_materials_unlit": {}},
                "doubleSided": True,
            },
            {
                "name": f"{hero}-statue",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [1, 1, 1, 1],
                    "metallicFactor": 0.14,
                    "roughnessFactor": 0.48,
                },
                "emissiveFactor": [0.18, 0.16, 0.13],
                "doubleSided": True,
            },
        ] if enclosed else [
            {
                "name": f"{hero}-paint",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [1, 1, 1, 1],
                    "baseColorTexture": {"index": 0},
                    "metallicFactor": 0.02,
                    "roughnessFactor": 0.78,
                },
                "doubleSided": True,
            },
            {
                "name": f"{hero}-rim",
                "pbrMetallicRoughness": {"baseColorFactor": list(RIM[hero]), "metallicFactor": 0.12, "roughnessFactor": 0.58},
                "doubleSided": True,
            },
        ],
        "textures": [{"source": 0, "sampler": 0}],
        "images": [{"mimeType": "image/png", "bufferView": color_view}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "animations": animations,
        "buffers": [{"byteLength": len(blob.data)}],
        "bufferViews": blob.views,
        "accessors": blob.accessors,
    }
    return encode_glb(gltf, bytes(blob.data))


def png_bytes(image: Image.Image) -> bytes:
    from io import BytesIO
    buffer = BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    return buffer.getvalue()


def encode_glb(gltf, binary: bytes) -> bytes:
    raw = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    raw += b" " * ((4 - len(raw) % 4) % 4)
    binary += b"\x00" * ((4 - len(binary) % 4) % 4)
    length = 12 + 8 + len(raw) + 8 + len(binary)
    return b"".join([
        struct.pack("<III", 0x46546C67, 2, length),
        struct.pack("<II", len(raw), 0x4E4F534A),
        raw,
        struct.pack("<II", len(binary), 0x004E4942),
        binary,
    ])


def row_runs(mask_row):
    padded = np.pad(mask_row.astype(np.uint8), (1, 1))
    diff = np.diff(padded.astype(np.int8))
    starts = np.where(diff == 1)[0]
    ends = np.where(diff == -1)[0] - 1
    return [(int(start), int(end)) for start, end in zip(starts, ends) if end - start >= 1]


def depth_radius(rx, yn):
    """Cross-section depth. Narrow parts stay round; capes stay thick, not flat."""
    if rx < 0.05:
        return max(rx * 1.05, 0.024)
    if yn > 0.8:
        return max(rx * 0.88, 0.06)
    if rx > 0.18:
        return float(min(0.2, max(0.11, rx * 0.46)))
    return rx * 0.68


def build_volume(rgba, voxel, hero="heracles"):
    """Fully enclosed statue: every cross-section is an ellipse, fused by marching cubes."""
    from scipy.ndimage import gaussian_filter
    from skimage.measure import marching_cubes

    painted = rgba[:, :, 3] > 16
    from scipy.ndimage import gaussian_filter as smooth_mask
    soft = smooth_mask(painted.astype(np.float32), sigma=(5.5, 2.2))
    solid = binary_dilate(soft > 0.42, 1)
    height_px, width_px = solid.shape
    ys, xs = np.where(solid)
    if len(ys) == 0:
        raise RuntimeError("empty hero mask")
    top, bottom = int(ys.min()), int(ys.max())
    left, right = int(xs.min()), int(xs.max())
    pixel_height = max(1, bottom - top + 1)
    scale = 1.88 / pixel_height
    center = (left + right) * 0.5
    def ellipse_for(start, end, py):
        half = (end - start) * 0.5
        rx = max(half * scale, voxel * 0.85)
        yn = (bottom - py) / pixel_height
        return (((start + end) * 0.5 - center) * scale, rx, depth_radius(rx, yn))

    raw_body = [None] * height_px
    raw_left = [None] * height_px
    raw_right = [None] * height_px
    for py in range(top, bottom + 1):
        runs = [run for run in row_runs(solid[py]) if run[1] - run[0] >= 4]
        if not runs:
            continue
        main = max(runs, key=lambda run: run[1] - run[0])
        raw_body[py] = ellipse_for(*main, py)
        main_cx = (main[0] + main[1]) * 0.5
        for start, end in runs:
            if end - start < 8 or (start, end) == main:
                continue
            run_cx = (start + end) * 0.5
            if abs(run_cx - main_cx) < 14:
                continue
            target = raw_left if run_cx < main_cx else raw_right
            current = target[py]
            width = end - start
            if current is None or width > current[3]:
                cx, rx, rz = ellipse_for(start, end, py)
                target[py] = (cx, rx, rz, width)

    def smooth_channel(series, radius=32):
        smoothed = [None] * len(series)
        for index in range(len(series)):
            total = 0.0
            acc = np.zeros(3, np.float64)
            for offset in range(-radius, radius + 1):
                sample = index + offset
                if sample < 0 or sample >= len(series) or series[sample] is None:
                    continue
                weight = radius + 1 - abs(offset)
                acc += weight * np.array(series[sample][:3], dtype=np.float64)
                total += weight
            if total:
                smoothed[index] = tuple(float(value) for value in (acc / total))
        return smoothed

    body = smooth_channel(raw_body, 36)
    limb_left = smooth_channel(raw_left, 18)
    limb_right = smooth_channel(raw_right, 18)
    ellipses = [[] for _ in range(height_px)]
    max_rx = 0.02
    max_rz = 0.02
    for py in range(height_px):
        yn = (bottom - py) / max(pixel_height, 1)
        for item in (body[py], limb_left[py], limb_right[py]):
            if item is None:
                continue
            # Below the hip the silhouette becomes two legs with a gap,
            # so the walk cycle can swing them instead of wobbling one mass.
            parts = [item]
            if item is body[py] and yn < 0.42:
                cx, rx, rz = item
                leg_rx = max(0.055, min(rx * 0.55, 0.12))
                leg_rz = max(rz * 0.75, leg_rx)
                spread = leg_rx * 0.72
                parts = [(cx + spread, leg_rx, leg_rz), (cx - spread, leg_rx, leg_rz)]
            for part in parts:
                ellipses[py].append(part)
                max_rx = max(max_rx, abs(part[0]) + part[1])
                max_rz = max(max_rz, part[2])
    pad = voxel * 3
    x0, x1 = -max_rx - pad, max_rx + pad
    y0, y1 = -pad, 1.88 + pad
    z0, z1 = -max_rz - pad, max_rz + pad
    nx = int(np.ceil((x1 - x0) / voxel)) + 1
    ny = int(np.ceil((y1 - y0) / voxel)) + 1
    nz = int(np.ceil((z1 - z0) / voxel)) + 1
    xs = x0 + np.arange(nx) * voxel
    ys_w = y0 + np.arange(ny) * voxel
    zs = z0 + np.arange(nz) * voxel
    field = np.zeros((nx, ny, nz), np.float32)
    for iy, y in enumerate(ys_w):
        py = int(round(bottom - y / scale))
        if py < 0 or py >= height_px or not ellipses[py]:
            continue
        slab = np.zeros((nx, nz), np.float32)
        for cx, rx, rz in ellipses[py]:
            dx = (xs - cx) / max(rx, 1e-4)
            dz = zs / max(rz, 1e-4)
            inside = (dx[:, None] ** 2 + dz[None, :] ** 2) <= 1.0
            slab = np.maximum(slab, inside.astype(np.float32))
        field[:, iy, :] = slab
    field = gaussian_filter(field, 0.9)
    verts, faces, normals, _values = marching_cubes(field, level=0.35, spacing=(voxel, voxel, voxel))
    verts = verts.astype(np.float32)
    verts[:, 0] += np.float32(x0)
    verts[:, 1] += np.float32(y0)
    verts[:, 2] += np.float32(z0)
    normals = normals.astype(np.float32)
    crown = (verts[:, 1] > np.percentile(verts[:, 1], 80)) & (verts[:, 2] > 0)
    if crown.any() and float(normals[crown, 2].mean()) < 0:
        normals *= -1
        faces = faces[:, ::-1]
    verts[:, 1] -= verts[:, 1].min()
    mesh_height = float(verts[:, 1].max())
    count = len(verts)
    uvs = np.zeros((count, 2), np.float32)
    colors = np.ones((count, 3), np.float32)
    rgb = rgba[:, :, :3].astype(np.float32) / 255.0
    edge_l = np.zeros((height_px, 3), np.float32)
    edge_r = np.zeros((height_px, 3), np.float32)
    last_l = np.array([0.42, 0.3, 0.2], np.float32)
    last_r = last_l.copy()
    for py in range(height_px):
        cols = np.where(painted[py])[0]
        if len(cols) == 0:
            edge_l[py] = last_l
            edge_r[py] = last_r
            continue
        inset = min(10, max(1, len(cols) // 6))
        last_l = rgb[py, cols[min(inset, len(cols) - 1)]]
        last_r = rgb[py, cols[max(0, len(cols) - 1 - inset)]]
        edge_l[py] = last_l
        edge_r[py] = last_r
    angles = np.arctan2(verts[:, 0], np.maximum(verts[:, 2], -1))
    for index in range(count):
        x, y, _z = (float(verts[index, 0]), float(verts[index, 1]), float(verts[index, 2]))
        py = int(np.clip(round(bottom - y / scale), top, bottom))
        px = int(np.clip(round(x / scale + center), left, right))
        uvs[index, 0] = (px + 0.5) / width_px
        # glTF samples v = 0 at the top of the image. py = 0 is the head.
        uvs[index, 1] = (py + 0.5) / height_px
        if verts[index, 2] > -0.02:
            colors[index] = (1.0, 1.0, 1.0)
        else:
            edge = edge_l[py] if x < 0 else edge_r[py]
            back = min(1.0, max(0.0, (abs(float(angles[index])) - 0.8) / 2.1))
            dye = np.array(RIM[hero][:3], dtype=np.float32)
            colors[index] = np.clip(edge * 0.62 + dye * 0.38, 0.0, 1.0) * (1.0 - 0.22 * back)
    face_z = verts[faces].mean(axis=1)[:, 2]
    front_faces = faces[face_z > -0.015]
    back_faces = faces[face_z <= -0.015]
    half_w = float(np.percentile(np.abs(verts[:, 0]), 90))
    half_w = max(half_w, 0.12)
    weights, joints = skin_weights(verts, mesh_height, half_w)
    empty3 = np.zeros((0, 3), np.float32)
    depth = float(verts[:, 2].max() - verts[:, 2].min())
    return {
        "position": np.ascontiguousarray(verts),
        "normal": np.ascontiguousarray(normals),
        "uv": uvs,
        "color": colors.astype(np.float32),
        "joints": joints,
        "weights": weights,
        "front": np.ascontiguousarray(front_faces.reshape(-1).astype(np.uint32)),
        "back": np.ascontiguousarray(back_faces.reshape(-1).astype(np.uint32)),
        "side": np.zeros((0,), np.uint32),
        "side_position": empty3,
        "side_normal": empty3,
        "side_uv": np.zeros((0, 2), np.float32),
        "side_joints": np.zeros((0, 4), np.uint8),
        "side_weights": np.zeros((0, 4), np.float32),
        "height": mesh_height,
        "half_w": half_w,
        "bones": bone_layout(mesh_height, half_w, 0.0),
        "enclosed": True,
        "depth": depth,
    }


def triangle_count(mesh) -> int:
    return (len(mesh["front"]) + len(mesh["back"]) + len(mesh.get("side", ()))) // 3


def main():
    import sys
    print("Procedural hero meshes are retired. Runtime meshes come from tools/import-fal-heroes.py.", file=sys.stderr)
    sys.exit(0)
    OUT.mkdir(parents=True, exist_ok=True)
    debug = Path("/tmp/hero-debug")
    debug.mkdir(parents=True, exist_ok=True)
    chosen = [name for name in sys.argv[1:] if name in HEROES] or list(HEROES)
    report = []
    for hero in chosen:
        source = REF / f"{hero}.jpg"
        rgba = cutout(source)
        Image.fromarray(rgba, mode="RGBA").save(debug / f"{hero}-cutout.png")
        normal = normal_map(rgba)
        for level, voxel in (("showcase", 0.013), ("board", 0.026)):
            mesh = build_volume(rgba, voxel, hero)
            payload = pack_glb(hero, level, rgba, normal, mesh)
            filename = f"{hero}.glb" if level == "showcase" else f"{hero}.board.glb"
            (OUT / filename).write_bytes(payload)
            report.append({
                "id": hero,
                "level": level,
                "bytes": len(payload),
                "triangles": triangle_count(mesh),
                "height": round(mesh["height"], 3),
            })
            print(f"{hero} {level}: {triangle_count(mesh)} tris, {mesh['height']:.2f}m tall, {mesh.get('depth', 0):.2f}m deep, {len(payload)/1024:.0f} KB")
    (OUT / "manifest.json").write_text(json.dumps({"format": "glb", "clips": ["idle", "walk"], "heroes": report}, indent=2) + "\n")


if __name__ == "__main__":
    main()
