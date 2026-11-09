import assert from "node:assert/strict";
import test from "node:test";
import { axialToPixel, hexDisk, hexDistance } from "../js/hex-layout.js";
import { dioramaHtml } from "../js/diorama.js";
import { sceneryPlan } from "../js/scenery.js";

test("a glass disk is a hex and north sits above the origin", () => {
  assert.equal(hexDisk(0).length, 1);
  assert.equal(hexDisk(1).length, 7);
  assert.equal(hexDisk(2).length, 19);
  const north = axialToPixel(0, -1);
  const origin = axialToPixel(0, 0);
  assert.ok(north.y < origin.y);
  assert.equal(hexDistance({ x: 0, y: 0 }, { x: 1, y: -1 }), 1);
  assert.equal(hexDistance({ x: 0, y: 0 }, { x: 2, y: 0 }), 2);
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
