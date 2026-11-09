import assert from "node:assert/strict";
import test from "node:test";
import { axialToPixel, hexDisk, hexDistance } from "../js/hex-layout.js";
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
