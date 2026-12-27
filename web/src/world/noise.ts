export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function smoothstep(low: number, high: number, value: number): number {
  const t = clamp01((value - low) / (high - low));
  return t * t * (3 - 2 * t);
}

export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cornerValue(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}

export function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smoothstep(0, 1, x - xi);
  const v = smoothstep(0, 1, y - yi);
  const top = lerp(cornerValue(xi, yi), cornerValue(xi + 1, yi), u);
  const bottom = lerp(cornerValue(xi, yi + 1), cornerValue(xi + 1, yi + 1), u);
  return lerp(top, bottom, v);
}

export function layeredNoise(x: number, y: number, layers = 4): number {
  let sum = 0;
  let strength = 0.5;
  let scale = 1;
  for (let i = 0; i < layers; i++) {
    sum += noise(x * scale + i * 17.3, y * scale - i * 9.1) * strength;
    strength *= 0.5;
    scale *= 2.03;
  }
  return sum;
}
