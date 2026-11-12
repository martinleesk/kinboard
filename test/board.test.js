import assert from "node:assert/strict";
import test from "node:test";
import { resetCamera } from "../js/board-cam.js";
import { axialToPixel, hexDisk, hexDistance } from "../js/hex-layout.js";
import { sceneryPlan } from "../js/scenery.js";
import { dioramaHtml } from "../js/diorama.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENERY_GLB } from "../js/scenery-stage.js";

test("the opening camera is closer than the wide 1.7 shot and still reads 16 degrees of yaw", () => {
  const cam = resetCamera();
  assert.ok(cam.zoom >= 2.2 && cam.zoom <= 2.6);
  assert.equal(Math.round(cam.yaw), 16);
});

test("a wire net is a square grid and north sits above the origin", () => {
  assert.equal(hexDisk(0).length, 1);
  assert.equal(hexDisk(1).length, 9);
  assert.equal(hexDisk(2).length, 25);
  const north = axialToPixel(0, -1);
  const origin = axialToPixel(0, 0);
  assert.ok(north.y < origin.y);
  assert.equal(hexDistance({ x: 0, y: 0 }, { x: 1, y: 0 }), 1);
  assert.equal(hexDistance({ x: 0, y: 0 }, { x: 2, y: 0 }), 2);
  assert.equal(hexDistance({ x: 0, y: 0 }, { x: 1, y: -1 }), 2);
});

test("mini scenery follows the realm and varies by hex", () => {
  const heaven = sceneryPlan({ realm: "heaven", x: 0, y: 0, shape: "fork" });
  const mortal = sceneryPlan({ realm: "mortal", x: 1, y: 0, shape: "fork" });
  const hell = sceneryPlan({ realm: "hell", x: 0, y: 1, shape: "fork" });
  assert.ok(heaven.columns >= 2);
  assert.equal(mortal.water, true);
  assert.equal(hell.portal, true);
  const other = sceneryPlan({ realm: "heaven", x: 3, y: -2, shape: "dead" });
  assert.equal(other.realm, "heaven");
  assert.ok(heaven.clouds !== other.clouds || heaven.columns !== other.columns || heaven.pool !== other.pool);
});

test("diorama markup is a realm miniature with carved roads", () => {
  const heaven = dioramaHtml({ realm: "heaven", x: 0, y: 0, shape: "fork", rotation: 120, seals: [{ dir: "n", kind: "skill", flag: "unseal" }] }, 120);
  const mortal = dioramaHtml({ realm: "mortal", x: 1, y: 0, shape: "fork", rotation: 240, terrain: "land" }, 240);
  const hell = dioramaHtml({ realm: "hell", x: 0, y: 1, shape: "fork", rotation: 0, seals: [{ dir: "n", kind: "wall", flag: "break-wall" }] }, 0);
  assert.match(heaven, /data-diorama="heaven"/);
  assert.match(heaven, /heaven-temple/);
  assert.match(heaven, /pillar/);
  assert.match(mortal, /data-diorama="mortal"/);
  assert.match(mortal, /house/);
  assert.match(mortal, /url\(#sea/);
  assert.match(hell, /data-diorama="hell"/);
  assert.match(hell, /hell-gate/);
  assert.match(hell, /p-void/);
  assert.match(hell, /data-seal="wall"/);
  assert.match(heaven, /marble-cut|gold-curb/);
});

test("realm scenery files are the downloaded glTF props", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  assert.deepEqual(Object.keys(SCENERY_GLB).sort(), ["heaven", "hell", "mortal"]);
  for (const url of Object.values(SCENERY_GLB)) {
    const buf = readFileSync(join(root, url.replace("./", "")));
    assert.equal(buf.subarray(0, 4).toString(), "glTF");
    assert.ok(buf.length > 1_000_000);
  }
});
