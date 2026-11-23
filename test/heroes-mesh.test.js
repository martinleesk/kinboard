import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { HEROES, fallenCorrection, heroMeshUrl, listedAbilities, showcaseFraming } from "../js/heroes.js";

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

test("matching skill and passive text is listed once, and a side-lying mesh is the one that gets turned", () => {
  for (const hero of HEROES) {
    const lines = listedAbilities(hero);
    assert.equal(lines.length, 1, hero.id);
    assert.equal(lines[0].label, "技能");
    assert.equal(lines[0].name, hero.skillName);
    assert.equal(lines[0].text, hero.skill);
  }
  assert.equal(fallenCorrection({ x: 1.31, y: 1.88, z: 0.76 }), null);
  assert.deepEqual(fallenCorrection({ x: 1.88, y: 0.7, z: 0.6 }), { axis: "z", turns: -1 });
  assert.deepEqual(fallenCorrection({ x: 0.6, y: 0.7, z: 1.88 }), { axis: "x", turns: 1 });
});

test("showcase framing keeps Athena's head inside even when the mesh box is only the legs", () => {
  const cropped = showcaseFraming({ x: 0.7, y: 0.4, centerY: 0.2 }, { headY: 1.85, feetY: 0 });
  assert.ok(cropped.lookY + cropped.visibleHalf > 1.85, "head stays below the top of the frame");
  assert.ok(cropped.lookY - cropped.visibleHalf < 0, "feet stay above the bottom of the frame");
  const stood = showcaseFraming({ x: 1.31, y: 1.88, centerY: 0.94 }, { headY: 1.69, feetY: 0 });
  assert.ok(Math.abs(stood.lookY - 0.94) < 0.05);
  assert.ok(stood.lookY + stood.visibleHalf > stood.top);
  assert.ok(stood.radius > cropped.radius * 0.9);
});

test("fal heroes stand upright with their feet on the ground", () => {
  for (const hero of HEROES.filter((item) => item.mesh)) {
    const json = readGlb(hero.mesh);
    const position = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
    const [minX, minY, minZ] = position.min;
    const [maxX, maxY, maxZ] = position.max;
    const height = maxY - minY;
    assert.ok(minY > -0.05 && minY < 0.08, `${hero.id} feet at ${minY}`);
    assert.ok(height > 1.6, `${hero.id} height ${height}`);
    assert.ok(maxY > minY && height > (maxZ - minZ) * 0.5, `${hero.id} long axis is up`);
    assert.ok(json.materials?.[0]?.pbrMetallicRoughness?.baseColorTexture, `${hero.id} keeps the painted texture`);
    const source = json.asset?.extras?.source || "";
    assert.match(source, /fal\.media/, `${hero.id} source`);
    if (hero.id === "poseidon") assert.match(source, /k92AQJUFvUOrONLRGafuT_model\.glb$/);
    if (hero.id === "athena") assert.match(source, /23aQfZ_2MpKXm-G0SBhor_model\.glb$/);
  }
});

test("six heroes ship showcase and board glTF meshes with idle and walk", () => {
  const illustrated = HEROES.filter((hero) => hero.mesh);
  assert.deepEqual(illustrated.map((hero) => hero.id), ["heracles", "perseus", "zeus", "hades", "poseidon", "athena"]);
  for (const hero of illustrated) {
    for (const mode of ["showcase", "board"]) {
      const url = heroMeshUrl(hero, mode);
      assert.match(url, mode === "board" ? /\.board\.glb(\?.*)?$/ : /\/[a-z]+\.glb(\?.*)?$/);
      const json = readGlb(url);
      assert.equal(json.meshes?.length, 1, `${hero.id} ${mode} one fal mesh`);
      const prim = json.meshes[0].primitives[0];
      assert.ok(prim.attributes.POSITION !== undefined && prim.attributes.JOINTS_0 !== undefined && prim.attributes.WEIGHTS_0 !== undefined, `${hero.id} ${mode} skinned`);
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
