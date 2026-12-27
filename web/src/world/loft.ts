import { BufferAttribute, BufferGeometry } from "three";

/** One slice through a body: where its middle is and how wide and tall it is there. */
export interface Slice {
  at: readonly [number, number, number];
  width: number;
  height: number;
  /** Above zero pulls the slice into a wedge that is narrower at the top. */
  wedge?: number;
}

function between(slices: readonly Slice[], position: number): Slice {
  const last = slices.length - 1;
  const index = Math.min(last - 1, Math.floor(position));
  const t = position - index;
  const pick = (offset: number) => slices[Math.min(last, Math.max(0, index + offset))] as Slice;
  const [a, b, c, d] = [pick(-1), pick(0), pick(1), pick(2)];
  const curve = (read: (slice: Slice) => number) => {
    const [p, q, r, s] = [read(a), read(b), read(c), read(d)];
    return (
      0.5 *
      (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3)
    );
  };
  return {
    at: [
      curve((slice) => slice.at[0]),
      curve((slice) => slice.at[1]),
      curve((slice) => slice.at[2]),
    ],
    width: Math.max(
      0.001,
      curve((slice) => slice.width),
    ),
    height: Math.max(
      0.001,
      curve((slice) => slice.height),
    ),
    wedge: curve((slice) => slice.wedge ?? 0),
  };
}

/** Skins a smooth body over slices, the way a boat hull is drawn. Slices stand upright or lie flat. */
export function loft(
  slices: readonly Slice[],
  axis: "z" | "y",
  rings = 22,
  sides = 18,
): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    const { at, width, height, wedge = 0 } = between(slices, (ring / rings) * (slices.length - 1));
    for (let side = 0; side < sides; side++) {
      const angle = (side / sides) * Math.PI * 2;
      const up = Math.sin(angle);
      const across = Math.cos(angle) * width * (1 - wedge * up);
      const lift = up * height;
      positions.push(
        at[0] + across,
        axis === "z" ? at[1] + lift : at[1],
        axis === "z" ? at[2] : at[2] + lift,
      );
      if (ring === rings) continue;
      const a = ring * sides + side;
      const b = ring * sides + ((side + 1) % sides);
      if (axis === "z") indices.push(a, b, a + sides, b, b + sides, a + sides);
      else indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  for (const [ring, isStart] of [
    [0, true],
    [rings, false],
  ] as const) {
    const { at } = between(slices, (ring / rings) * (slices.length - 1));
    const middle = positions.length / 3;
    positions.push(...at);
    for (let side = 0; side < sides; side++) {
      const a = ring * sides + side;
      const b = ring * sides + ((side + 1) % sides);
      if (isStart === (axis === "z")) indices.push(middle, b, a);
      else indices.push(middle, a, b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
