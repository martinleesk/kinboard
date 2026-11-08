import assert from "node:assert/strict";
import test from "node:test";
import { centerPan, clampPan } from "../js/map-pan.js";

test("a small map stays centered and a large map cannot be dragged away", () => {
  assert.deepEqual(centerPan(400, 300, 200, 120), { x: 100, y: 90 });

  const fitted = clampPan(400, 300, 200, 120, 999, -999);
  assert.equal(fitted.x, 100);
  assert.equal(fitted.y, 90);

  const wide = clampPan(300, 200, 800, 500, 40, 40);
  assert.equal(wide.x, 28);
  assert.equal(wide.y, 28);
  const far = clampPan(300, 200, 800, 500, -900, -900);
  assert.equal(far.x, 300 - 800 - 28);
  assert.equal(far.y, 200 - 500 - 28);
});
