// Sunset Circuit: a closed Catmull-Rom spline through the control points,
// sampled densely so cars can ask where they are on the loop at any time.
// Also owns the decoration: trees, tyre stacks and grass patches, all
// placed once from fixed seeds so every run paints the same field.
import {
  CONTROL_POINTS,
  SAMPLES_PER_SEGMENT,
  SECTORS,
  TRACK_HALF_WIDTH,
  GRASS_LIMIT,
} from './config.js';
import { mulberry32, range } from './random.js';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildCentreline() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      const t = j / SAMPLES_PER_SEGMENT;
      raw.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        y: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
        dist: 0,
        heading: 0,
        curv: 0,
      });
    }
  }
  // Cumulative distance along the loop.
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const next = raw[(i + 1) % raw.length];
    const dx = next.x - raw[i].x;
    const dy = next.y - raw[i].y;
    raw[i].dist = total;
    total += Math.hypot(dx, dy);
  }
  // Heading from neighbours, curvature as heading change per unit length.
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const next = raw[(i + 1) % raw.length];
    raw[i].heading = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const next = raw[(i + 1) % raw.length];
    const step = next.dist - prev.dist;
    const span = step > 0 ? step : total + step;
    const dh = wrapAngle(next.heading - prev.heading);
    raw[i].curv = span > 0 ? dh / span : 0;
  }
  return { samples: raw, length: total };
}

export function buildTrack() {
  const { samples, length } = buildCentreline();
  const count = samples.length;
  const sectorSize = count / SECTORS;

  // Full scan, used at startup and as a fallback when a hint goes stale.
  function scanNearest(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < count; i++) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Cars move continuously, so a small window around the last known sample
  // is almost always enough; fall back to a full scan when it is not.
  function nearest(x, y, hint) {
    if (hint === undefined || hint === null || hint < 0 || hint >= count) {
      return scanNearest(x, y);
    }
    const window = 64;
    let best = hint;
    let bestD = Infinity;
    for (let k = -window; k <= window; k++) {
      const i = (hint + k + count) % count;
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD > 250 * 250) return scanNearest(x, y);
    return { index: best, dist: Math.sqrt(bestD) };
  }

  function lateralAt(x, y, index) {
    const s = samples[index];
    const dx = x - s.x;
    const dy = y - s.y;
    // Right-hand normal of the heading (screen space, y down).
    const nx = -Math.sin(s.heading);
    const ny = Math.cos(s.heading);
    return dx * nx + dy * ny;
  }

  function pointAt(progress) {
    let p = progress % 1;
    if (p < 0) p += 1;
    const target = p * length;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].dist <= target) lo = mid;
      else hi = mid - 1;
    }
    const a = samples[lo];
    const b = samples[(lo + 1) % count];
    const span = b.dist > a.dist ? b.dist - a.dist : length - a.dist + b.dist;
    const f = span > 0 ? (target - a.dist) / span : 0;
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      heading: a.heading + wrapAngle(b.heading - a.heading) * f,
    };
  }

  function sectorOf(index) {
    return Math.floor(index / sectorSize) % SECTORS;
  }

  function progressOf(index) {
    return samples[index].dist / length;
  }

  // ---- decoration, fixed seeds so the field never changes ----
  function placeDecorations() {
    const trees = [];
    const stacks = [];
    const patches = [];
    const treeRng = mulberry32(20261202);
    let placed = 0;
    let guard = 0;
    while (placed < 46 && guard < 4000) {
      guard++;
      const x = range(treeRng, 60, 4140);
      const y = range(treeRng, 60, 2540);
      const near = scanNearest(x, y);
      const d = near.dist;
      if (d < 90 || d > 700) continue;
      trees.push({ x, y, r: range(treeRng, 16, 30) });
      placed++;
    }
    placed = 0;
    guard = 0;
    while (placed < 26 && guard < 4000) {
      guard++;
      const p = treeRng();
      const pt = pointAt(p);
      const side = treeRng() < 0.5 ? -1 : 1;
      const off = side * (TRACK_HALF_WIDTH + range(treeRng, 26, 60));
      const nx = -Math.sin(pt.heading);
      const ny = Math.cos(pt.heading);
      stacks.push({
        x: pt.x + nx * off,
        y: pt.y + ny * off,
        r: range(treeRng, 12, 17),
      });
      placed++;
    }
    const patchRng = mulberry32(77031);
    for (let i = 0; i < 90; i++) {
      patches.push({
        x: range(patchRng, 0, 4200),
        y: range(patchRng, 0, 2600),
        rx: range(patchRng, 70, 190),
        ry: range(patchRng, 40, 110),
        light: i % 2 === 0,
      });
    }
    return { trees, stacks, patches };
  }

  const decor = placeDecorations();

  return {
    samples,
    length,
    count,
    halfWidth: TRACK_HALF_WIDTH,
    grassLimit: GRASS_LIMIT,
    sectors: SECTORS,
    trees: decor.trees,
    stacks: decor.stacks,
    patches: decor.patches,
    nearest,
    lateralAt,
    pointAt,
    sectorOf,
    progressOf,
    scanNearest,
  };
}
