import assert from "node:assert/strict";
import test from "node:test";
import { photoError, fitPage } from "../src/photo.ts";

test("scan accepts bounded JPEG, PNG and WebP photos only", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"])
    assert.equal(photoError({ type, size: 10 * 1024 * 1024 }), "");
  for (const type of ["image/heic", "image/svg+xml", "application/pdf", ""])
    assert.ok(photoError({ type, size: 1 }));
  for (const size of [0, 10 * 1024 * 1024 + 1])
    assert.ok(photoError({ type: "image/png", size }));
});

test("photo resizing preserves proportions and does not upscale", () => {
  assert.deepEqual(fitPage(4032, 3024), [2400, 1800]);
  assert.deepEqual(fitPage(3024, 4032), [1800, 2400]);
  assert.deepEqual(fitPage(250, 310), [250, 310]);
});
