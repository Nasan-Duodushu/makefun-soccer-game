// Monsoon Derby — seeded randomness. One job: a small deterministic RNG
// (mulberry32) plus the helpers the game needs, so a `?seed=N` match plays
// the same way every time and the staged screenshots are reproducible.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A tiny RNG object so callers never juggle the raw function.
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    // Uniform float in [min, max).
    range(min, max) { return min + next() * (max - min); },
    // Uniform int in [min, max] inclusive.
    int(min, max) { return min + Math.floor(next() * (max - min + 1)); },
    // One element of an array.
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    // True with probability p.
    chance(p) { return next() < p; },
    // Fisher–Yates shuffle, in place, returning the array.
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
  };
}
