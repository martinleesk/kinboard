#!/usr/bin/env python3
"""Turn the downloaded fal GLBs into skinned Kinboard heroes.

The source files in assets/heroes/fal/ are the approved fal meshes. Hunyuan
files lie along Z and carry a 90° X rotation; a Meshy retexture may already
stand upright and store textures in a different image order. This script
bakes the node rotation, plants the feet on Y=0 facing +Z, keeps the painted
textures from the material slots, and adds an idle clip plus a walk clip so
board tokens can stride.

Outputs:
  assets/heroes/<id>.glb
  assets/heroes/<id>.board.glb
"""
from __future__ import annotations

import json
import struct
from io import BytesIO
from pathlib import Path

import fast_simplification
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "heroes" / "fal"
OUT = ROOT / "assets" / "heroes"
PREVIEW = Path("/tmp/fal-rig")

HEROES = ("heracles", "perseus", "zeus", "hades", "poseidon", "athena")
SOURCE_URL = {
    "heracles": "https://v3b.fal.media/files/b/0ab1c664/PAVr0UT8zQsnHhJhxW473_model.glb",
    "perseus": "https://v3b.fal.media/files/b/0ab1c67f/33ybCmKUYsnQp_HbD4cG4_model.glb",
    "zeus": "https://v3b.fal.media/files/b/0ab1c684/zdCU7EBVdxFeePz_2LBHo_model.glb",
    "hades": "https://v3b.fal.media/files/b/0ab1c681/8ocjKB0o1LFw1iuuTMTe2_model.glb",
    "poseidon": "https://v3b.fal.media/files/b/0ab1f882/k92AQJUFvUOrONLRGafuT_model.glb",
    "athena": "https://v3b.fal.media/files/b/0ab1ffc6/23aQfZ_2MpKXm-G0SBhor_model.glb",
}
JOINTS = (
    "hips", "spine", "chest", "head",
    "armL", "armR", "thighL", "shinL", "thighR", "shinR",
)
HEIGHT = 1.88


def quat_xyz(rx, ry, rz):
    cx, sx = np.cos(rx * 0.5), np.sin(rx * 0.5)
    cy, sy = np.cos(ry * 0.5), np.sin(ry * 0.5)
    cz, sz = np.cos(rz * 0.5), np.sin(rz * 0.5)
    return (
        float(sx * cy * cz + cx * sy * sz),
        float(cx * sy * cz - sx * cy * sz),
        float(cx * cy * sz + sx * sy * cz),
        float(cx * cy * cz - sx * sy * sz),
    )


def qrot(q, v):
    x, y, z, w = q
    qv = np.array([x, y, z], dtype=np.float64)
    uv = np.cross(qv, v)
    uuv = np.cross(qv, uv)
    return v + 2.0 * (w * uv + uuv)


def smoothstep(edge0, edge1, value):
    span = edge1 - edge0
    t = np.clip((value - edge0) / (span if abs(span) > 1e-8 else 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def read_glb(path: Path):
    buf = path.read_bytes()
    if buf[:4] != b"glTF":
        raise RuntimeError(f"{path} is not a glb")
    json_length = struct.unpack_from("<I", buf, 12)[0]
    gltf = json.loads(buf[20:20 + json_length])
    binary = buf[20 + json_length + 8:]

    def accessor(index):
        acc = gltf["accessors"][index]
        view = gltf["bufferViews"][acc["bufferView"]]
        start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        components = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
        dtype = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[acc["componentType"]]
        width = np.dtype(dtype).itemsize
        stride = view.get("byteStride", components * width)
        raw = binary[start:start + stride * acc["count"]]
        if stride == components * width:
            array = np.frombuffer(raw, dtype=dtype).reshape(acc["count"], components).copy()
        else:
            array = np.ndarray(
                (acc["count"], components),
                dtype=dtype,
                buffer=raw,
                strides=(stride, width),
            ).copy()
        return array

    prim = gltf["meshes"][0]["primitives"][0]
    attrs = prim["attributes"]
    images = []
    for image in gltf["images"]:
        view = gltf["bufferViews"][image["bufferView"]]
        start = view.get("byteOffset", 0)
        images.append(binary[start:start + view["byteLength"]])
    # The mesh node is the scene root. Hunyuan roots carry a 90° X rotation;
    # a retexture that is already upright omits it.
    node = gltf["nodes"][gltf["scenes"][gltf.get("scene", 0)]["nodes"][0]]
    material = gltf["materials"][prim["material"]]
    pbr = material["pbrMetallicRoughness"]

    def texture_source(info):
        return gltf["textures"][info["index"]]["source"]

    return {
        "position": accessor(attrs["POSITION"]).astype(np.float64),
        "normal": accessor(attrs["NORMAL"]).astype(np.float64),
        "uv": accessor(attrs["TEXCOORD_0"]).astype(np.float32),
        "indices": accessor(prim["indices"]).reshape(-1).astype(np.int64),
        "images": images,
        "roles": {
            "base": texture_source(pbr["baseColorTexture"]),
            "mr": texture_source(pbr["metallicRoughnessTexture"]),
            "normal": texture_source(material["normalTexture"]),
        },
        "rotation": node.get("rotation", [0, 0, 0, 1]),
    }


def orient(mesh):
    position = qrot(mesh["rotation"], mesh["position"])
    normal = qrot(mesh["rotation"], mesh["normal"])
    height = float(position[:, 1].max() - position[:, 1].min())
    scale = HEIGHT / max(height, 1e-6)
    position *= scale
    position[:, 1] -= position[:, 1].min()
    feet = position[:, 1] < 0.06 * HEIGHT
    if feet.sum() < 30:
        feet = position[:, 1] < np.percentile(position[:, 1], 8)
    position[:, 0] -= float(np.median(position[feet, 0]))
    position[:, 2] -= float(np.median(position[feet, 2]))
    head = position[:, 1] > 0.82 * HEIGHT
    head &= np.hypot(position[:, 0], position[:, 2]) < 0.22 * HEIGHT
    if head.sum() > 40 and float(normal[head, 2].mean()) < 0:
        position[:, 0] *= -1
        position[:, 2] *= -1
        normal[:, 0] *= -1
        normal[:, 2] *= -1
    length = np.linalg.norm(normal, axis=1, keepdims=True)
    length[length < 1e-8] = 1
    mesh["position"] = position.astype(np.float32)
    mesh["normal"] = (normal / length).astype(np.float32)
    return mesh


def simplify(position, uv, indices, target):
    faces = indices.reshape(-1, 3).astype(np.int32)
    if len(faces) <= target:
        return position, uv, faces.astype(np.int64)
    reduced, reduced_faces = fast_simplification.simplify(
        np.ascontiguousarray(position, dtype=np.float64),
        faces,
        target_count=int(target),
        agg=4.0,
    )
    reduced = np.asarray(reduced, dtype=np.float32)
    reduced_faces = np.asarray(reduced_faces, dtype=np.int64)
    _, nearest = cKDTree(position).query(reduced, k=1)
    return reduced, uv[nearest], reduced_faces


def recompute_normals(position, faces):
    normals = np.zeros_like(position, dtype=np.float64)
    corners = position[faces].astype(np.float64)
    face_n = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    for slot in range(3):
        np.add.at(normals, faces[:, slot], face_n)
    length = np.linalg.norm(normals, axis=1, keepdims=True)
    length[length < 1e-8] = 1
    return (normals / length).astype(np.float32)


def segment_distance(points, start, end):
    delta = end - start
    denom = float(np.dot(delta, delta)) + 1e-8
    t = np.clip((points - start) @ delta / denom, 0.0, 1.0)
    closest = start + t[:, None] * delta
    return np.linalg.norm(points - closest, axis=1)


def build_rig(position):
    x, y, z = position[:, 0], position[:, 1], position[:, 2]
    torso = (y > 0.55 * HEIGHT) & (y < 0.78 * HEIGHT)
    cx = float(np.median(x[torso])) if torso.any() else 0.0
    cz = float(np.median(z[torso])) if torso.any() else 0.0
    low = (y < 0.07 * HEIGHT) & (np.abs(x - cx) < 0.18) & (np.abs(z - cz) < 0.1)
    if low.sum() < 20:
        low = y < np.percentile(y, 10)
    split = float(np.median(x[low])) if low.any() else cx
    left = low & (x >= split)
    right = low & (x < split)
    foot_l = np.median(position[left], axis=0) if left.any() else np.array([cx + 0.08, 0.02, cz])
    foot_r = np.median(position[right], axis=0) if right.any() else np.array([cx - 0.08, 0.02, cz])
    hip_l = np.array([cx + 0.07, 0.52 * HEIGHT, cz], dtype=np.float64)
    hip_r = np.array([cx - 0.07, 0.52 * HEIGHT, cz], dtype=np.float64)
    knee_l = hip_l + 0.46 * (foot_l - hip_l)
    knee_r = hip_r + 0.46 * (foot_r - hip_r)
    dist_l = segment_distance(position.astype(np.float64), hip_l, foot_l)
    dist_r = segment_distance(position.astype(np.float64), hip_r, foot_r)
    # Keep the cloak on the hips. Only the narrow columns under the body are legs.
    leg = (y < 0.54 * HEIGHT) & (np.minimum(dist_l, dist_r) < 0.072) & (np.abs(z - cz) < 0.16)
    arm_reach = (y > 0.46 * HEIGHT) & (np.abs(x - cx) > 0.18)
    head = (y > 0.78 * HEIGHT) & (np.abs(x - cx) < 0.16) & (np.abs(z - cz) < 0.18)
    arm = arm_reach & ~head & ~leg
    yn = y / HEIGHT
    weights = np.zeros((len(position), len(JOINTS)), dtype=np.float32)
    index = {name: i for i, name in enumerate(JOINTS)}

    def add(mask, name, amount):
        if not np.any(mask):
            return
        weights[mask, index[name]] += amount[mask] if isinstance(amount, np.ndarray) else amount

    shin = smoothstep(0.36, 0.12, yn)
    hip_blend = smoothstep(0.40, 0.56, yn)
    on_l = leg & (dist_l <= dist_r)
    on_r = leg & ~on_l
    add(on_l, "thighL", (1 - shin) * (1 - hip_blend))
    add(on_l, "shinL", shin * (1 - hip_blend))
    add(on_l, "hips", hip_blend)
    add(on_r, "thighR", (1 - shin) * (1 - hip_blend))
    add(on_r, "shinR", shin * (1 - hip_blend))
    add(on_r, "hips", hip_blend)
    # Robes hide the legs on Zeus and Hades. The hem still has to stride.
    hem = (
        (y < 0.36 * HEIGHT) & (y > 0.03 * HEIGHT)
        & (np.abs(x - cx) < 0.34) & (np.abs(z - cz) < 0.18)
        & ~leg
    )
    hem_l = hem & (dist_l <= dist_r)
    hem_r = hem & ~hem_l
    hem_shin = smoothstep(0.28, 0.08, yn)
    add(hem_l, "thighL", 0.62 * (1 - hem_shin))
    add(hem_l, "shinL", 0.62 * hem_shin)
    add(hem_l, "hips", 0.38)
    add(hem_r, "thighR", 0.62 * (1 - hem_shin))
    add(hem_r, "shinR", 0.62 * hem_shin)
    add(hem_r, "hips", 0.38)
    add(arm & (x >= cx), "armL", 0.92)
    add(arm & (x >= cx), "chest", 0.08)
    add(arm & (x < cx), "armR", 0.92)
    add(arm & (x < cx), "chest", 0.08)
    head_w = smoothstep(0.78, 0.94, yn)
    add(head, "head", head_w)
    add(head, "chest", 1 - head_w)
    body = ~(leg | arm | head | hem)
    add(body, "hips", smoothstep(0.62, 0.42, yn))
    add(body, "chest", smoothstep(0.52, 0.80, yn))
    add(body, "spine", np.clip(1 - smoothstep(0.62, 0.42, yn) - smoothstep(0.52, 0.80, yn), 0, 1))
    totals = weights.sum(axis=1, keepdims=True)
    totals[totals < 1e-6] = 1
    weights /= totals
    order = np.argsort(-weights, axis=1)[:, :4]
    packed_w = np.take_along_axis(weights, order, axis=1).astype(np.float32)
    packed_w /= packed_w.sum(axis=1, keepdims=True)
    packed_j = order.astype(np.uint8)

    world = {
        "hips": (cx, 0.52 * HEIGHT, cz),
        "spine": (cx, 0.64 * HEIGHT, cz),
        "chest": (cx, 0.76 * HEIGHT, cz),
        "head": (cx, 0.90 * HEIGHT, cz + 0.02),
        "armL": (cx + 0.22, 0.76 * HEIGHT, cz),
        "armR": (cx - 0.22, 0.76 * HEIGHT, cz),
        "thighL": tuple(hip_l.tolist()),
        "shinL": tuple(knee_l.tolist()),
        "thighR": tuple(hip_r.tolist()),
        "shinR": tuple(knee_r.tolist()),
    }
    parent = {
        "hips": None, "spine": "hips", "chest": "spine", "head": "chest",
        "armL": "chest", "armR": "chest",
        "thighL": "hips", "shinL": "thighL", "thighR": "hips", "shinR": "thighR",
    }
    local = {}
    for name, point in world.items():
        owner = parent[name]
        if owner is None:
            local[name] = point
        else:
            ox, oy, oz = world[owner]
            local[name] = (point[0] - ox, point[1] - oy, point[2] - oz)
    return packed_j, packed_w, {"world": world, "local": local, "parent": parent}


def pose_idle(phase):
    wave = np.sin(phase * np.pi * 2)
    look = np.sin(phase * np.pi)
    rotations = {name: quat_xyz(0, 0, 0) for name in JOINTS}
    rotations["chest"] = quat_xyz(wave * 0.02, 0, 0)
    rotations["spine"] = quat_xyz(-wave * 0.012, 0, 0)
    rotations["head"] = quat_xyz(0, look * 0.04, 0)
    return rotations


def pose_walk(phase):
    stride = np.sin(phase * np.pi * 2)
    sway = np.cos(phase * np.pi * 2)
    rotations = {name: quat_xyz(0, 0, 0) for name in JOINTS}
    # -X swings a leg forward. The trailing leg bends at the knee so the foot stays low.
    rotations["thighL"] = quat_xyz(-stride * 0.5, 0, 0)
    rotations["thighR"] = quat_xyz(stride * 0.5, 0, 0)
    rotations["shinL"] = quat_xyz(max(0.0, -stride) * 0.85, 0, 0)
    rotations["shinR"] = quat_xyz(max(0.0, stride) * 0.85, 0, 0)
    rotations["armL"] = quat_xyz(stride * 0.35, 0, 0)
    rotations["armR"] = quat_xyz(-stride * 0.35, 0, 0)
    rotations["hips"] = quat_xyz(0.04, stride * 0.06, sway * 0.05)
    rotations["spine"] = quat_xyz(-sway * 0.04, 0, 0)
    rotations["chest"] = quat_xyz(sway * 0.03, 0, -stride * 0.03)
    rotations["head"] = quat_xyz(0, -stride * 0.05, 0)
    return rotations


def sample_clip(name, duration, fps, pose):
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


def resize_image(raw, size, kind):
    image = Image.open(BytesIO(raw)).convert("RGB")
    image = image.resize((size, size), Image.Resampling.LANCZOS)
    out = BytesIO()
    if kind == "jpeg":
        image.save(out, format="JPEG", quality=86, optimize=True)
        return out.getvalue(), "image/jpeg"
    image.save(out, format="PNG", optimize=True)
    return out.getvalue(), "image/png"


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


def pack(hero, level, position, normal, uv, faces, joints, weights, bones, images):
    blob = Blob()
    indices = faces.reshape(-1).astype(np.uint32)
    arrays = {
        "POSITION": position.astype(np.float32),
        "NORMAL": normal.astype(np.float32),
        "TEXCOORD_0": uv.astype(np.float32),
        "JOINTS_0": joints.astype(np.uint8),
        "WEIGHTS_0": weights.astype(np.float32),
    }
    attributes = {}
    for semantic, array in arrays.items():
        raw = array.tobytes()
        view = blob.view(raw, 34962)
        extras = None
        if semantic == "POSITION":
            extras = {"min": array.min(0).tolist(), "max": array.max(0).tolist()}
        type_ = {3: "VEC3", 2: "VEC2", 4: "VEC4"}[array.shape[1]]
        component = 5121 if semantic == "JOINTS_0" else 5126
        attributes[semantic] = blob.accessor(view, len(array), type_, component, extras)
    index_view = blob.view(indices.tobytes(), 34963)
    index_acc = blob.accessor(index_view, len(indices), "SCALAR", 5125)
    inverse = []
    for name in JOINTS:
        tx, ty, tz = bones["world"][name]
        inverse.extend([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -tx, -ty, -tz, 1])
    inverse_view = blob.view(np.asarray(inverse, dtype=np.float32).tobytes())
    inverse_acc = blob.accessor(inverse_view, len(JOINTS), "MAT4", 5126)
    image_views = [blob.view(raw) for raw, _mime in images]

    nodes = []
    node_index = {}
    for name in JOINTS:
        tx, ty, tz = bones["local"][name]
        nodes.append({"name": name, "translation": [tx, ty, tz], "children": []})
        node_index[name] = len(nodes) - 1
    for name in JOINTS:
        parent = bones["parent"][name]
        if parent:
            nodes[node_index[parent]]["children"].append(node_index[name])
    for node in nodes:
        if not node["children"]:
            del node["children"]
    nodes.append({"name": hero, "mesh": 0, "skin": 0})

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

    animations = [
        clip_json(sample_clip("idle", 2.8, 8, pose_idle)),
        clip_json(sample_clip("walk", 0.64, 20, pose_walk)),
    ]
    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "kinboard-fal-import",
            "extras": {"source": SOURCE_URL[hero], "level": level},
        },
        "scene": 0,
        "scenes": [{"nodes": [node_index["hips"], len(nodes) - 1]}],
        "nodes": nodes,
        "skins": [{
            "joints": [node_index[name] for name in JOINTS],
            "inverseBindMatrices": inverse_acc,
            "skeleton": node_index["hips"],
        }],
        "meshes": [{
            "name": f"{hero}-{level}",
            "primitives": [{
                "attributes": attributes,
                "indices": index_acc,
                "material": 0,
            }],
        }],
        "materials": [{
            "name": f"{hero}-pbr",
            "doubleSided": True,
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": 0},
                "metallicRoughnessTexture": {"index": 1},
                "metallicFactor": 1,
                "roughnessFactor": 1,
            },
            "normalTexture": {"index": 2},
        }],
        "textures": [
            {"source": 0, "sampler": 0},
            {"source": 1, "sampler": 0},
            {"source": 2, "sampler": 0},
        ],
        "images": [
            {"mimeType": images[0][1], "bufferView": image_views[0], "name": "baseColor"},
            {"mimeType": images[1][1], "bufferView": image_views[1], "name": "metallicRoughness"},
            {"mimeType": images[2][1], "bufferView": image_views[2], "name": "normal"},
        ],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "animations": animations,
        "buffers": [{"byteLength": 0}],
        "bufferViews": blob.views,
        "accessors": blob.accessors,
    }
    blob.pad(4)
    gltf["buffers"][0]["byteLength"] = len(blob.data)
    raw = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    raw += b" " * ((4 - len(raw) % 4) % 4)
    binary = bytes(blob.data)
    binary += b"\x00" * ((4 - len(binary) % 4) % 4)
    length = 12 + 8 + len(raw) + 8 + len(binary)
    return b"".join([
        struct.pack("<III", 0x46546C67, 2, length),
        struct.pack("<II", len(raw), 0x4E4F534A),
        raw,
        struct.pack("<II", len(binary), 0x004E4942),
        binary,
    ])


def quat_matrix(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ], dtype=np.float64)


def bone_worlds(bones, pose):
    local_r = {name: quat_matrix(pose[name]) for name in JOINTS}
    worlds = {}

    def visit(name, parent):
        tx, ty, tz = bones["local"][name]
        local = np.eye(4)
        local[:3, :3] = local_r[name]
        local[:3, 3] = (tx, ty, tz)
        worlds[name] = local if parent is None else parent @ local
        for child, owner in bones["parent"].items():
            if owner == name:
                visit(child, worlds[name])

    visit("hips", None)
    return worlds


def apply_skin(position, joints, weights, bones, pose):
    worlds = bone_worlds(bones, pose)
    out = np.zeros_like(position, dtype=np.float64)
    pos = position.astype(np.float64)
    for slot in range(4):
        which = joints[:, slot]
        scale = weights[:, slot].astype(np.float64)
        for index, name in enumerate(JOINTS):
            mask = which == index
            if not np.any(mask):
                continue
            world = worlds[name]
            bind = np.array(bones["world"][name], dtype=np.float64)
            rotated = (pos[mask] - bind) @ world[:3, :3].T + world[:3, 3]
            out[mask] += scale[mask, None] * rotated
    return out.astype(np.float32)


def save_preview(hero, position, uv, image_bytes, label):
    PREVIEW.mkdir(parents=True, exist_ok=True)
    image = Image.open(BytesIO(image_bytes)).convert("RGB")
    tex = np.asarray(image.resize((512, 512), Image.Resampling.BOX))
    rng = np.random.default_rng(2)
    count = min(60000, len(position))
    pick = rng.choice(len(position), size=count, replace=False)
    pts = position[pick]
    uvs = uv[pick]
    px = np.clip((uvs[:, 0] * 511).astype(np.int32), 0, 511)
    py = np.clip((uvs[:, 1] * 511).astype(np.int32), 0, 511)
    cols = tex[py, px]
    size = 420
    canvas = Image.new("RGB", (size * 2, size), (10, 10, 14))

    def paint(xs, ys, ox):
        img = np.zeros((size, size, 3), np.uint8) + 10
        sx = (xs - xs.min()) / (xs.max() - xs.min() + 1e-8)
        sy = (ys - ys.min()) / (ys.max() - ys.min() + 1e-8)
        ix = np.clip((sx * (size - 12) + 6).astype(int), 0, size - 1)
        iy = np.clip(((1 - sy) * (size - 12) + 6).astype(int), 0, size - 1)
        img[iy, ix] = cols
        canvas.paste(Image.fromarray(img), (ox, 0))

    paint(pts[:, 0], pts[:, 1], 0)
    paint(pts[:, 2], pts[:, 1], size)
    canvas.save(PREVIEW / f"{hero}-{label}.png")


def main():
    import sys
    OUT.mkdir(parents=True, exist_ok=True)
    chosen = [name for name in sys.argv[1:] if name in HEROES] or list(HEROES)
    report = []
    for hero in chosen:
        source = SRC / f"{hero}.glb"
        print(f"loading {hero} from {source.name}", flush=True)
        mesh = orient(read_glb(source))
        # Read the painted maps from the material, not from file order.
        # Hunyuan stores normal, base, metallic. Meshy retexture stores base, metallic, normal.
        base_raw = mesh["images"][mesh["roles"]["base"]]
        mr_raw = mesh["images"][mesh["roles"]["mr"]]
        normal_raw = mesh["images"][mesh["roles"]["normal"]]
        levels = (("showcase", 90000, 2048), ("board", 20000, 1024))
        # Simplify the dense mesh once, then the board LOD from that.
        print(f"  simplifying showcase", flush=True)
        show_pos, show_uv, show_faces = simplify(mesh["position"], mesh["uv"], mesh["indices"], 90000)
        show_nrm = recompute_normals(show_pos, show_faces)
        print(f"  {len(show_faces)} tris, rigging", flush=True)
        joints, weights, bones = build_rig(show_pos)
        posed = apply_skin(show_pos, joints, weights, bones, pose_walk(0.25))
        save_preview(hero, show_pos, show_uv, base_raw, "idle")
        save_preview(hero, posed, show_uv, base_raw, "walk")
        for level, _target, tex_size in levels:
            if level == "showcase":
                position, normal, uv, faces = show_pos, show_nrm, show_uv, show_faces
                level_joints, level_weights, level_bones = joints, weights, bones
            else:
                print(f"  simplifying board", flush=True)
                position, uv, faces = simplify(show_pos, show_uv, show_faces.reshape(-1), 20000)
                normal = recompute_normals(position, faces)
                level_joints, level_weights, level_bones = build_rig(position)
            images = [
                resize_image(base_raw, tex_size, "jpeg"),
                resize_image(mr_raw, max(512, tex_size // 2), "png"),
                resize_image(normal_raw, max(512, tex_size // 2), "png"),
            ]
            payload = pack(hero, level, position, normal, uv, faces, level_joints, level_weights, level_bones, images)
            filename = f"{hero}.glb" if level == "showcase" else f"{hero}.board.glb"
            (OUT / filename).write_bytes(payload)
            report.append({
                "id": hero,
                "level": level,
                "bytes": len(payload),
                "triangles": int(len(faces)),
                "source": SOURCE_URL[hero],
            })
            print(f"  {filename}: {len(faces)} tris, {len(payload)/1024/1024:.1f} MB", flush=True)
    manifest_path = OUT / "manifest.json"
    previous = []
    if manifest_path.exists():
        previous = json.loads(manifest_path.read_text()).get("heroes", [])
    replaced = {(item["id"], item["level"]) for item in report}
    heroes = [item for item in previous if (item["id"], item["level"]) not in replaced]
    heroes.extend(report)
    (OUT / "manifest.json").write_text(json.dumps({
        "format": "glb",
        "generator": "kinboard-fal-import",
        "clips": ["idle", "walk"],
        "heroes": heroes,
    }, indent=2) + "\n")


if __name__ == "__main__":
    main()
