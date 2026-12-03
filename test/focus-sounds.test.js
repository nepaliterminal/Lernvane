import test from "node:test";
import assert from "node:assert/strict";
import { fillNoise, focusSounds } from "../src/focusSounds.ts";

const seeded =
  (seed = 1) =>
  () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

test("every focus sound fills a finite, clip-free loop", () => {
  for (const { id } of focusSounds) {
    const data = fillNoise(id, new Float32Array(44_100), seeded());
    assert.ok(
      data.every((v) => Number.isFinite(v) && Math.abs(v) <= 1),
      id,
    );
    assert.ok(
      data.some((v) => v !== 0),
      id,
    );
  }
});

test("brown noise drifts slowly while rain stays brighter", () => {
  const step = (data) =>
    data.slice(1).reduce((sum, v, i) => sum + Math.abs(v - data[i]), 0) /
    data.length;
  const brown = fillNoise("brown", new Float32Array(44_100), seeded());
  const rain = fillNoise("rain", new Float32Array(44_100), seeded());
  assert.ok(step(rain) > step(brown) * 2);
});
