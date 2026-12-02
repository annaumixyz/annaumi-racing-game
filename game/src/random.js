// Seeded randomness for Ember Apex GP. A mulberry32 generator keeps every
// decorative placement identical on every run, so the track never changes
// shape between loads and staged screenshots stay reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A number in [min, max).
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// An integer in [min, max] inclusive.
export function intIn(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// One element of a list, chosen uniformly.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
