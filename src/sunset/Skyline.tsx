import React, { useLayoutEffect, useRef } from "react";

// Landscape in whole pixels. Resize the valley to the viewport, keeping
// the sun circular and the scale of details tied to the height of the sky.
function drawSky(canvas: HTMLCanvasElement, width: number, height: number) {
  const h = 120;
  const w = Math.max(1, Math.round((width * h) / height));
  canvas.width = w;
  canvas.height = h;
  const pen = canvas.getContext("2d")!;
  const round = Math.round;
  let seed = 497;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const between = (min: number, max: number) =>
    Math.floor(min + rand() * (max + 1 - min));
  function block(
    x: number,
    y: number,
    dx: number,
    dy: number,
    color: string | CanvasGradient,
  ) {
    pen.fillStyle = color;
    pen.fillRect(round(x), round(y), round(dx), round(dy));
  }
  const sky = pen.createLinearGradient(0, 0, 0, 80);
  for (const [y, color] of [
    [0, "#211e35"],
    [0.22, "#514066"],
    [0.42, "#ac5978"],
    [0.63, "#fd805d"],
    [0.82, "#ffb262"],
    [1, "#ffcf80"],
  ] as const)
    sky.addColorStop(y, color);
  block(0, 0, w, h, sky);
  const sun = round(w * 0.635);
  const halo = pen.createRadialGradient(sun, 55, 12, sun, 55, 94);
  halo.addColorStop(0, "#ffcf66ee");
  halo.addColorStop(0.42, "#ffa13b5c");
  halo.addColorStop(1, "#ff812000");
  block(0, 0, w, h, halo);
  const twilight = pen.createLinearGradient(0, 0, 0, 24);
  twilight.addColorStop(0, "#211e35");
  twilight.addColorStop(1, "#211e3500");
  block(0, 0, w, 24, twilight);
  for (let i = 0; i < w / 12; i++)
    block(
      rand() * w,
      between(3, 28),
      1,
      1,
      rand() > 0.6 ? "#ffe0bc95" : "#efbdc04a",
    );
  for (let y = -16; y <= 16; y++) {
    const r = round(Math.sqrt(16.25 ** 2 - y * y));
    block(sun - r, 54 + y, 2 * r + 1, 1, y < 3 ? "#ffecab" : "#ffdf89");
  }
  // Windswept broken clouds with a narrow edge catching the light.
  function cloud(
    at: number,
    base: number,
    length: number,
    depth: number,
    shade: string,
    rim: string,
  ) {
    const left = at * w - length / 2;
    let rise = 0;
    for (let i = 0; i < length; ) {
      const span = between(2, 10);
      rise = Math.min(depth, Math.max(0, rise + between(-2, 2)));
      const taper = Math.sin((i / length) * Math.PI);
      const size = round((depth * 0.46 + rise) * taper);
      const bottom = base + round(Math.sin((i / length) * 4) * 2);
      if (size > 0) block(left + i, bottom - size, span, size, shade);
      if (size > 0 && rand() > 0.25) block(left + i, bottom, span, 1, rim);
      i += span;
    }
    for (let i = 0; i < length / 20; i++)
      block(
        left + rand() * length,
        base + between(2, 5),
        between(2, 13),
        1,
        rim,
      );
  }
  cloud(0.09, 34, w * 0.43, 16, "#523856", "#cc6574");
  cloud(0.36, 26, w * 0.24, 4, "#71405f", "#ad5770");
  cloud(0.44, 45, w * 0.27, 6, "#bd5470", "#ff9965");
  cloud(0.9, 35, w * 0.36, 11, "#673858", "#e47171");
  cloud(0.75, 50, w * 0.2, 3, "#ec6e5b", "#ffb761");
  cloud(0.23, 55, w * 0.29, 4, "#db635f", "#ffac66");
  block(sun - 34, 57, 28, 1, "#ffba55");
  block(sun + 5, 59, 25, 1, "#ffba55");

  function ridge(heights: number[], color: string, lights = false) {
    let rough = 0;
    for (let x = 0; x < w; x++) {
      const f = (x / w) * (heights.length - 1),
        i = Math.floor(f);
      rough = Math.max(-2, Math.min(2, rough + rand() * 1.5 - 0.75));
      const y = round(
        heights[i] + (heights[i + 1] - heights[i]) * (f - i) + rough,
      );
      block(x, y, 1, h - y, color);
      if (lights && rand() < 0.32)
        block(
          x,
          y + between(3, 12),
          1,
          1,
          rand() > 0.5 ? "#ffb573" : "#ae5e65",
        );
    }
  }
  ridge(
    [44, 49, 43, 52, 57, 53, 62, 57, 61, 67, 62, 65, 61, 53, 56, 49, 41],
    "#c25c65",
  );
  ridge([48, 56, 53, 58, 65, 70, 67, 71, 74, 69, 66, 60, 61, 48], "#8c465f");
  ridge([54, 62, 59, 71, 72, 79, 76, 82, 76, 73, 66, 64, 55], "#573759", true);
  const ink = "#191824";
  function houses(level: number, shade: string, size: number) {
    for (let x = -5; x < w; ) {
      const wide = between(size, size * 2);
      const y = level + between(-5, 4) - round(11 * Math.abs(x / w - 0.5));
      block(x, y, wide, h - y, shade);
      if (rand() > 0.4) block(x + 2, y - 2, wide * 0.44, 3, shade);
      if (rand() > 0.6) block(x + wide - 3, y - 3, 1, 3, shade);
      for (let a = 2; a < wide - 2; a += 4)
        for (let b = 3; b < 13; b += 4) {
          if (rand() > 0.68)
            block(
              x + a,
              y + b,
              between(1, 2),
              size > 10 ? 2 : 1,
              rand() > 0.45 ? "#e68a5a" : "#9e5060",
            );
        }
      x += wide;
    }
  }
  houses(83, "#382942", 7);
  houses(92, "#251f35", 13);
  // Rooftop water tank, stairwell, aerial and parapet.
  const roof = round(w * 0.145);
  block(0, 65, roof, 55, ink);
  block(0, 64, roof + 3, 2, ink);
  block(0, 52, roof * 0.42, 16, ink);
  block(0, 51, roof * 0.42 + 2, 2, ink);
  block(roof, 77, w * 0.105, 43, ink);
  block(roof - 1, 76, w * 0.105 + 3, 2, ink);
  const tank = round(roof * 0.71);
  block(tank - 6, 51, 13, 12, ink);
  block(tank - 5, 50, 11, 1, ink);
  block(tank - 3, 49, 7, 1, ink);
  for (const dx of [-5, 4]) block(tank + dx, 63, 2, 3, ink);
  for (let i = 0; i < 3; i++) block(tank + 3, 53 + i * 3, 4, 1, "#543249");
  const antenna = round(w * 0.184);
  block(antenna, 46, 1, 31, ink);
  block(antenna - 7, 48, 15, 1, ink);
  block(antenna - 5, 52, 10, 1, ink);
  for (let i = -6; i < 7; i += 3) block(antenna + i, 46, 1, 5, ink);
  for (let i = 0; i < 3; i++)
    block(roof - 20 + i * 5, 70, 3, 4, i === 1 ? "#5d3947" : "#ef945e");
  // Lines dip in catenary-like arcs between the two poles.
  const pole = round(w * 0.856);
  const far = round(w * 1.045);
  function wire(a: number, b: number, y: number, end: number, sag: number) {
    // Sample steep cables vertically too so narrow views retain a continuous line.
    const steps = Math.max(Math.abs(b - a), Math.abs(end - y) + 4 * sag);
    for (let step = 0; step <= steps; step++) {
      const u = step / steps;
      block(
        a + (b - a) * u,
        y + (end - y) * u + 4 * sag * u * (1 - u),
        1,
        1,
        ink,
      );
    }
  }
  block(pole, 20, 3, 91, ink);
  for (const y of [26, 35]) {
    block(pole - 10, y, 23, 2, ink);
    for (const x of [-9, -5, 6, 10]) block(pole + x, y - 3, 2, 3, ink);
  }
  block(pole - 4, 40, 5, 9, ink);
  block(pole + 3, 46, 4, 7, ink);
  wire(pole + 10, far, 23, 8, 14);
  wire(pole + 6, far, 23, 12, 15);
  wire(pole + 10, far, 32, 29, 11);
  wire(pole - 5, far, 32, 18, 18);
  wire(round(w * 0.72), pole - 9, 85, 23, 7);
  wire(round(w * 0.73), pole - 5, 86, 32, 9);
  wire(-10, antenna - 1, 34, 65, 9);
  block(w * 0.91, 66, w * 0.1, 54, ink);
  block(w * 0.94, 58, w * 0.06, 10, ink);
  block(w * 0.94 - 2, 57, w * 0.07, 2, ink);
  block(w * 0.8, 80, w * 0.2, 40, ink);
  for (let i = 0; i < 3; i++)
    block(w * 0.92 + i * 5, 70, 3, 4, i === 0 ? "#573143" : "#d77851");
  const foreground = pen.createLinearGradient(0, 77, 0, 109);
  foreground.addColorStop(0, "#19182400");
  foreground.addColorStop(1, ink);
  block(0, 77, w, 44, foreground);
}
export function Skyline() {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const observer = new ResizeObserver(
      ([
        {
          contentRect: { width, height },
        },
      ]) => {
        if (height && width) drawSky(canvas, width, height);
      },
    );
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="skyline" aria-hidden="true">
      <canvas ref={ref} />
      <div className="swifts">
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
