import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from "three";
import { lerp, smoothstep } from "./noise";

/** How many noise cells the picture holds before it repeats. */
export const NOISE_CELLS = 32;
const SIZE = 512;
const LAYERS = 4;

function cell(x: number, y: number, seed: number, cells: number): number {
  const wrap = (value: number) => ((value % cells) + cells) % cells;
  let h = Math.imul(wrap(x) + seed * 57, 374761393) + Math.imul(wrap(y) + seed * 131, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tiledNoise(x: number, y: number, seed: number, cells: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smoothstep(0, 1, x - xi);
  const v = smoothstep(0, 1, y - yi);
  const top = lerp(cell(xi, yi, seed, cells), cell(xi + 1, yi, seed, cells), u);
  const bottom = lerp(cell(xi, yi + 1, seed, cells), cell(xi + 1, yi + 1, seed, cells), u);
  return lerp(top, bottom, v);
}

/** Bakes the noise every surface uses, so phones look it up instead of computing it per pixel. */
export function createNoiseTexture(): DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let row = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++) {
      const x = (column / SIZE) * NOISE_CELLS;
      const y = (row / SIZE) * NOISE_CELLS;
      let layered = 0;
      let strength = 0.5;
      for (let layer = 0; layer < LAYERS; layer++) {
        const scale = 2 ** layer;
        layered += tiledNoise(x * scale, y * scale, layer, NOISE_CELLS * scale) * strength;
        strength *= 0.5;
      }
      const i = (row * SIZE + column) * 4;
      data[i] = tiledNoise(x, y, 9, NOISE_CELLS) * 255;
      data[i + 1] = layered * 255;
      data[i + 3] = 255;
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
