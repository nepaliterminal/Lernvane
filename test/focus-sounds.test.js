import test from "node:test";
import assert from "node:assert/strict";
import { fillNoise, focusSounds, spotifyEmbedUrl } from "../src/focusSounds.ts";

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

test("each loop wraps around without a jump at the seam", () => {
  for (const { id } of focusSounds) {
    const data = fillNoise(id, new Float32Array(44_100), seeded(7));
    const steps = data.slice(1).map((v, i) => Math.abs(v - data[i]));
    const seam = Math.abs(data[0] - data[data.length - 1]);
    assert.ok(seam <= Math.max(...steps), id);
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

test("Spotify links become embed URLs; anything else is refused", () => {
  const id = "37i9dQZF1DX8Uebhn9wzrS";
  const embed = `https://open.spotify.com/embed/playlist/${id}`;
  for (const link of [
    `https://open.spotify.com/playlist/${id}`,
    `https://open.spotify.com/playlist/${id}?si=abc123`,
    `https://open.spotify.com/intl-de/playlist/${id}`,
    ` spotify:playlist:${id} `,
    embed,
  ])
    assert.equal(spotifyEmbedUrl(link), embed, link);
  assert.equal(
    spotifyEmbedUrl(`https://open.spotify.com/album/${id}`),
    `https://open.spotify.com/embed/album/${id}`,
  );
  for (const link of [
    "",
    "lofi beats",
    `http://open.spotify.com/playlist/${id}`,
    `https://open.spotify.com.evil.test/playlist/${id}`,
    `https://evil.test/open.spotify.com/playlist/${id}`,
    `https://open.spotify.com/user/${id}`,
    `https://open.spotify.com/playlist/short`,
    `javascript:alert(1)`,
  ])
    assert.equal(spotifyEmbedUrl(link), null, link);
});
