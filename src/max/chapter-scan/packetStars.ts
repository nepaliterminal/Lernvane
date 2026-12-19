// Compare the silhouette of isolated ink marks with a five-point star. This
// runs locally on the same bounded page raster used for OCR, including marks
// drawn on top of a PDF's selectable text layer.
export type PacketLine = {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
};

function fiveTips(
  points: number[],
  width: number,
  cx: number,
  cy: number,
  w: number,
  h: number,
) {
  // Sample the outer radius in 50 sectors. A pentagram and a filled star
  // both have five tips with deep valleys between them, at any rotation.
  const radii = new Float32Array(50);
  for (const i of points) {
    const dx = ((i % width) - cx) / w;
    const dy = (Math.floor(i / width) - cy) / h;
    const angle =
      Math.floor((Math.atan2(dy, dx) / (2 * Math.PI) + 1) * 50) % 50;
    radii[angle] = Math.max(radii[angle], Math.hypot(dx, dy));
  }
  if (radii.filter((r) => r > 0).length < 40) return false;
  const peak = (i: number) =>
    Math.max(radii[(i + 49) % 50], radii[i % 50], radii[(i + 1) % 50]);
  for (let phase = 0; phase < 10; phase++) {
    let tips = 0;
    for (let i = phase; i < 50; i += 10) {
      const tip = Math.max(peak(i - 1 + 50), peak(i + 1));
      const valley = Math.min(peak(i + 4), peak(i + 5), peak(i + 6));
      if (tip > 0.37 && valley > 0 && valley < tip * 0.74) tips++;
    }
    if (tips === 5) return true;
  }
  return false;
}

export function markPacketLines(
  lines: PacketLine[],
  image: Pick<ImageData, "width" | "height" | "data">,
) {
  const { width, height, data } = image;
  const ink = new Uint8Array(width * height);
  for (let i = 0; i < ink.length; i++) {
    const j = 4 * i;
    ink[i] = +(data[j + 3] > 128 && data[j] + data[j + 1] + data[j + 2] < 540);
  }
  const marked = new Set<PacketLine>();
  const max = Math.max(width, height) * 0.095;
  const stack: number[] = [],
    points: number[] = [];
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    stack.push(i);
    ink[i] = 0;
    points.length = 0;
    let left = width,
      right = 0,
      top = height,
      bottom = 0;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % width,
        y = Math.floor(p / width);
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
      if (right - left <= max && bottom - top <= max) points.push(p);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const next = p + dy * width + dx;
          if (x + dx >= 0 && x + dx < width && ink[next]) {
            ink[next] = 0;
            stack.push(next);
          }
        }
    }
    const w = right - left + 1,
      h = bottom - top + 1;
    if (
      Math.min(w, h) < 14 ||
      Math.max(w, h) > max ||
      w / h < 0.65 ||
      w / h > 1.55 ||
      points.length > 0.65 * w * h
    )
      continue;
    const cx = (left + right) / 2,
      cy = (top + bottom) / 2;
    if (!fiveTips(points, width, cx, cy, w, h)) continue;
    let best: PacketLine | undefined,
      bestDistance = Infinity;
    for (const line of lines) {
      const { x0, x1, y0, y1 } = line.bbox;
      const size = Math.max(h, y1 - y0);
      const dy = Math.abs(cy - (y0 + y1) / 2);
      const dx = Math.min(Math.abs(cx - x0), Math.abs(cx - x1));
      if (
        !/[\p{L}\p{N}]{2}/u.test(line.text) ||
        dy > size * 0.82 ||
        dx > size * 5
      )
        continue;
      const distance = dy + dx * 0.15;
      if (distance < bestDistance) {
        best = line;
        bestDistance = distance;
      }
    }
    if (best) marked.add(best);
  }
  return lines
    .map(
      (line) =>
        (marked.has(line) && !/[★☆⭐]/.test(line.text) ? "★ " : "") +
        line.text.trim(),
    )
    .join("\n");
}
