import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { HEROES, heroMeshUrl } from "../js/heroes.js";

const root = path.resolve(import.meta.dirname, "..");

function readGlb(relativeUrl) {
  const file = path.join(root, relativeUrl.replace(/^\.\//, ""));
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

test("four heroes ship showcase and board glTF meshes with idle and walk", () => {
  assert.deepEqual(HEROES.map((hero) => hero.id), ["heracles", "perseus", "zeus", "hades"]);
  for (const hero of HEROES) {
    for (const mode of ["showcase", "board"]) {
      const url = heroMeshUrl(hero, mode);
      assert.match(url, mode === "board" ? /\.board\.glb$/ : /\/[a-z]+\.glb$/);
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
