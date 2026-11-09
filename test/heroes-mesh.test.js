import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { HEROES, heroMeshUrl } from "../js/heroes.js";

const root = path.resolve(import.meta.dirname, "..");

function readGlb(relativeUrl) {
  const file = path.join(root, relativeUrl.replace(/^\.\//, "").split("?")[0]);
  const buf = fs.readFileSync(file);
  assert.equal(buf.toString("utf8", 0, 4), "glTF");
  const jsonLength = buf.readUInt32LE(12);
  assert.equal(buf.readUInt32LE(16), 0x4e4f534a);
  return JSON.parse(buf.subarray(20, 20 + jsonLength).toString("utf8"));
}

function triangles(json) {
  let count = 0;
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives) {
      if (prim.indices == null) continue;
      count += json.accessors[prim.indices].count / 3;
    }
  }
  return count;
}

function accessorFloats(file, json, accessorIndex) {
  const buf = fs.readFileSync(file);
  const jsonLength = buf.readUInt32LE(12);
  const accessor = json.accessors[accessorIndex];
  const view = json.bufferViews[accessor.bufferView];
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const stride = view.byteStride || { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type] * 4;
  const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type];
  const out = [];
  for (let i = 0; i < accessor.count; i += 1) {
    const row = [];
    for (let c = 0; c < width; c += 1) row.push(buf.readFloatLE(20 + jsonLength + 8 + start + i * stride + c * 4));
    out.push(row);
  }
  return out;
}

test("showcase texture is upright: the head samples the top of the key art", () => {
  for (const hero of HEROES) {
    const file = path.join(root, hero.mesh.replace(/^\.\//, "").split("?")[0]);
    const json = readGlb(hero.mesh);
    const prim = json.meshes[0].primitives[0];
    const position = accessorFloats(file, json, prim.attributes.POSITION);
    const uv = accessorFloats(file, json, prim.attributes.TEXCOORD_0);
    const ys = position.map((row) => row[1]).sort((a, b) => a - b);
    const low = ys[Math.floor(ys.length * 0.08)];
    const high = ys[Math.floor(ys.length * 0.92)];
    const mean = (pick) => {
      let total = 0;
      let count = 0;
      for (let i = 0; i < position.length; i += 1) {
        if (!pick(position[i][1])) continue;
        total += uv[i][1];
        count += 1;
      }
      return total / count;
    };
    const headV = mean((y) => y >= high);
    const footV = mean((y) => y <= low);
    // glTF v = 0 is the top of the image, where the head is painted.
    // Hades' cloak does not reach the last row of the plate, so the feet sit
    // nearer 0.76 than 1. A flipped plate would put the head near 1.
    assert.ok(headV < 0.2, `${hero.id} head v ${headV} should sit on the top of the texture`);
    assert.ok(footV > 0.65, `${hero.id} feet v ${footV} should sit on the lower texture`);
    assert.ok(footV - headV > 0.55, `${hero.id} texture runs head-to-feet, not inverted`);
  }
});

test("four heroes ship showcase and board glTF meshes with idle and walk", () => {
  assert.deepEqual(HEROES.map((hero) => hero.id), ["heracles", "perseus", "zeus", "hades"]);
  for (const hero of HEROES) {
    for (const mode of ["showcase", "board"]) {
      const url = heroMeshUrl(hero, mode);
      assert.match(url, mode === "board" ? /\.board\.glb(\?.*)?$/ : /\/[a-z]+\.glb(\?.*)?$/);
      const json = readGlb(url);
      assert.equal(json.meshes?.length, 1, `${hero.id} ${mode} one enclosed mesh`);
      assert.ok(json.meshes[0].primitives.length >= 2, `${hero.id} ${mode} front and back`);
      assert.ok(json.skins?.length === 1, `${hero.id} ${mode} skin`);
      const position = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
      const depth = position.max[2] - position.min[2];
      assert.ok(depth > 0.3, `${hero.id} ${mode} depth ${depth}`);
      assert.deepEqual(json.animations.map((clip) => clip.name).sort(), ["idle", "walk"]);
      const names = new Set((json.nodes || []).map((node) => node.name));
      for (const bone of ["hips", "head", "armR", "thighL"]) assert.equal(names.has(bone), true, bone);
      const tris = triangles(json);
      assert.ok(tris > (mode === "board" ? 2000 : 6000), `${hero.id} ${mode} ${tris} tris`);
    }
    const showcase = triangles(readGlb(hero.mesh));
    const board = triangles(readGlb(hero.meshBoard));
    assert.ok(board < showcase, `${hero.id} board LOD should be lighter`);
    assert.equal(Number.isFinite(hero.boardYaw), true);
  }
});
