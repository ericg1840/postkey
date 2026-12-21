import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_HEADSHOT_FRAME, headshotFrameFromKit, headshotCropRect } from "../src/lib/headshot.mjs";

test("the default frame reproduces the crop used before framing was adjustable", () => {
  const img = { width: 400, height: 600 };
  const { sx, sy, size } = headshotCropRect(img);
  assert.equal(size, 400 * 0.85);
  assert.equal(sx, (400 - size) / 2);
  assert.equal(sy, (600 - size) * 0.15);
});

test("zoom shrinks the crop; 0.85 shows the whole short side", () => {
  const img = { width: 500, height: 500 };
  assert.equal(headshotCropRect(img, { x: 0.5, y: 0.5, zoom: 0.85 }).size, 500);
  assert.equal(headshotCropRect(img, { x: 0.5, y: 0.5, zoom: 2 }).size, 500 * 0.85 / 2);
});

test("the crop always stays inside the photo", () => {
  const img = { width: 320, height: 480 };
  for (const x of [0, 0.5, 1]) for (const y of [0, 0.5, 1]) for (const zoom of [0.85, 1, 2.5]) {
    const { sx, sy, size } = headshotCropRect(img, { x, y, zoom });
    assert.ok(sx >= 0 && sy >= 0 && sx + size <= img.width + 1e-9 && sy + size <= img.height + 1e-9);
  }
});

test("a brand kit without framing falls back to the default", () => {
  assert.deepEqual(headshotFrameFromKit(null), DEFAULT_HEADSHOT_FRAME);
  assert.deepEqual(headshotFrameFromKit({ headshotFocusX: null }), DEFAULT_HEADSHOT_FRAME);
  assert.deepEqual(headshotFrameFromKit({ headshotFocusX: 0.2, headshotFocusY: 0.4, headshotZoom: 1.5 }), { x: 0.2, y: 0.4, zoom: 1.5 });
});
