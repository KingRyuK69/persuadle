import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PointLight,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Daylight } from "./daylight";
import { enchant } from "./enchant";
import { groundHeight } from "./ground";
import { seededRandom } from "./noise";
import { GUILD_HALL, type Spot, STABLE, TOWN } from "./places";
import type { Obstacle } from "./trees";

const STONE = "#8d8a82";
const PLASTER = ["#efe3c8", "#e8d3ae", "#f1e8d8", "#dcc7a4"] as const;
const TIMBER = "#5a3a25";
const ROOFS = ["#a8482f", "#c0633a", "#3f6c82", "#7b3d4f", "#5e7a4a"] as const;
const GOLD = "#e0a83c";
const BANNER = "#23576b";

type Point = readonly [number, number, number];

/** Collects coloured shapes so a whole town can be drawn in two calls. */
class Builder {
  private readonly solid: BufferGeometry[] = [];
  private readonly glass: BufferGeometry[] = [];
  private frame = new Matrix4();

  at(spot: Spot, turn: number): void {
    const position = new Vector3(spot.x, groundHeight(spot.x, spot.z) - 0.05, spot.z);
    const rotation = new Quaternion().setFromEuler(new Euler(0, turn, 0));
    this.frame = new Matrix4().compose(position, rotation, new Vector3(1, 1, 1));
  }

  add(
    geometry: BufferGeometry,
    color: string,
    [x, y, z]: Point,
    rotation: Point = [0, 0, 0],
  ): void {
    this.solid.push(this.place(geometry, color, [x, y, z], rotation));
  }

  box(size: Point, color: string, position: Point, rotation?: Point): void {
    this.add(new BoxGeometry(...size), color, position, rotation);
  }

  window(size: Point, position: Point, rotation?: Point): void {
    this.glass.push(this.place(new BoxGeometry(...size), "#ffd98a", position, rotation));
  }

  roof(
    width: number,
    depth: number,
    height: number,
    color: string,
    position: Point,
    rotation?: Point,
  ): void {
    const w = width / 2;
    const d = depth / 2;
    const corners = {
      a: [-w, 0, -d],
      b: [w, 0, -d],
      c: [w, 0, d],
      e: [-w, 0, d],
      front: [0, height, d],
      back: [0, height, -d],
    } as const;
    const { a, b, c, e, front, back } = corners;
    const faces = [
      e,
      c,
      front,
      b,
      a,
      back,
      c,
      b,
      back,
      c,
      back,
      front,
      a,
      e,
      front,
      a,
      front,
      back,
      a,
      b,
      c,
      a,
      c,
      e,
    ];
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(faces.flat()), 3));
    geometry.computeVertexNormals();
    this.add(geometry, color, position, rotation);
  }

  meshes(): { solid: Mesh; windows: Mesh; glow: { value: number } } {
    const glow = { value: 0 };
    const paint = enchant(new MeshLambertMaterial({ vertexColors: true }), {
      surface: /* glsl */ `
        float worn = layeredNoise(vWorld.xz * 1.7 + vWorld.y * 2.3);
        float grit = valueNoise(vWorld.xy * 13.0 + vWorld.z * 9.0);
        diffuseColor.rgb *= 0.74 + worn * 0.42 + grit * 0.1;
        diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 0.9, vWorld.y * 0.35));
      `,
    });
    const light = enchant(new MeshLambertMaterial({ vertexColors: true }), {
      uniforms: { uGlow: glow },
      fragmentHeader: "uniform float uGlow;",
      surface: "diffuseColor.rgb *= mix(0.42, 1.0, uGlow);",
      glow: "outgoingLight += vec3(1.0, 0.62, 0.24) * uGlow * (1.5 + 0.12 * sin(uTime * 5.0 + vWorld.x * 3.0));",
    });
    const solid = new Mesh(mergeGeometries(this.solid), paint);
    solid.castShadow = true;
    solid.receiveShadow = true;
    return { solid, windows: new Mesh(mergeGeometries(this.glass), light), glow };
  }

  private place(
    source: BufferGeometry,
    color: string,
    position: Point,
    rotation: Point = [0, 0, 0],
  ): BufferGeometry {
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.deleteAttribute("uv");
    const local = new Matrix4().compose(
      new Vector3(...position),
      new Quaternion().setFromEuler(new Euler(...rotation)),
      new Vector3(1, 1, 1),
    );
    geometry.applyMatrix4(this.frame.clone().multiply(local));
    const tint = new Color(color);
    const count = geometry.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([tint.r, tint.g, tint.b], i * 3);
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    return geometry;
  }
}

function buildRoof(
  builder: Builder,
  width: number,
  depth: number,
  height: number,
  color: string,
  y: number,
): void {
  builder.roof(width, depth, height, color, [0, y, 0]);
  const slope = Math.atan2(height, width / 2);
  const length = Math.hypot(height, width / 2);
  const rows = 6;
  const shade = new Color(color).multiplyScalar(0.8).getStyle();
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const along = (row + 0.5) / rows;
      const x = side * (width / 2) * (1 - along);
      builder.box(
        [length / rows + 0.07, 0.07, depth + 0.1],
        row % 2 ? color : shade,
        [x, y + height * along + 0.03, 0],
        [0, 0, -side * slope],
      );
    }
  }
  builder.box([0.22, 0.2, depth + 0.24], TIMBER, [0, y + height + 0.04, 0]);
}

function buildWindow(builder: Builder, x: number, y: number, z: number, flowers: boolean): void {
  builder.box([0.98, 1.16, 0.1], TIMBER, [x, y, z]);
  builder.window([0.8, 0.98, 0.12], [x, y, z + 0.015]);
  builder.box([0.06, 0.98, 0.16], TIMBER, [x, y, z + 0.01]);
  builder.box([0.8, 0.06, 0.16], TIMBER, [x, y, z + 0.01]);
  if (!flowers) return;
  builder.box([1.0, 0.2, 0.3], TIMBER, [x, y - 0.68, z + 0.16]);
  for (let i = 0; i < 5; i++) {
    const bloom = new SphereGeometry(0.11, 6, 5);
    builder.add(bloom, ["#e8607a", "#ffd34d", "#f3f0ff"][i % 3] ?? GOLD, [
      x - 0.4 + i * 0.2,
      y - 0.53,
      z + 0.18,
    ]);
  }
}

function buildHouse(builder: Builder, random: () => number): number {
  const width = 4.6 + random() * 1.8;
  const depth = 4.4 + random() * 1.4;
  const plaster = PLASTER[Math.floor(random() * PLASTER.length)] ?? PLASTER[0];
  const roof = ROOFS[Math.floor(random() * ROOFS.length)] ?? ROOFS[0];
  const wide = width + 0.55;
  const deep = depth + 0.55;
  const front = depth / 2;
  builder.box([width + 0.2, 0.7, depth + 0.2], STONE, [0, 0.3, 0]);
  builder.box([width, 2.4, depth], plaster, [0, 1.75, 0]);
  builder.box([wide, 2.2, deep], plaster, [0, 4.0, 0]);
  for (const y of [2.92, 5.05]) builder.box([wide + 0.1, 0.2, deep + 0.1], TIMBER, [0, y, 0]);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      builder.box([0.22, 2.4, 0.22], TIMBER, [(x * width) / 2, 1.75, (z * depth) / 2]);
      builder.box([0.22, 2.2, 0.22], TIMBER, [(x * wide) / 2, 4.0, (z * deep) / 2]);
    }
    builder.box([0.15, 2.5, 0.1], TIMBER, [x * wide * 0.36, 4.0, deep / 2 + 0.02], [0, 0, x * 0.5]);
  }
  buildRoof(builder, wide + 1.1, deep + 0.9, 2.5 + random() * 0.8, roof, 5.12);
  builder.box([1.25, 2.05, 0.14], TIMBER, [-width * 0.18, 1.5, front + 0.02]);
  builder.box([1.0, 1.9, 0.2], "#7a4a2a", [-width * 0.18, 1.45, front + 0.03]);
  builder.add(new SphereGeometry(0.06, 8, 6), GOLD, [-width * 0.18 + 0.36, 1.4, front + 0.16]);
  builder.box([1.5, 0.22, 0.6], STONE, [-width * 0.18, 0.25, front + 0.4]);
  buildWindow(builder, width * 0.27, 1.85, front, true);
  buildWindow(builder, -wide * 0.17, 4.05, deep / 2, false);
  buildWindow(builder, wide * 0.17, 4.05, deep / 2, true);
  for (const side of [-1, 1]) {
    builder.box([0.1, 1.1, 0.95], TIMBER, [(side * wide) / 2, 4.05, 0]);
    builder.window([0.13, 0.94, 0.78], [(side * wide) / 2, 4.05, 0]);
  }
  builder.box([0.7, 2.4, 0.7], STONE, [wide * 0.28, 7.0, -deep * 0.2]);
  builder.box([0.86, 0.2, 0.86], "#6d6a64", [wide * 0.28, 8.2, -deep * 0.2]);
  return Math.max(width, depth) * 0.62;
}

function buildGuildHall(builder: Builder): void {
  const front = 5.2;
  builder.box([18, 1.1, 11.4], STONE, [0, 0.5, 0]);
  for (let step = 0; step < 4; step++)
    builder.box([6.4, 0.27, 0.62], STONE, [0, 0.95 - step * 0.26, front + 0.85 + step * 0.55]);
  builder.box([16.4, 4.4, 10], "#e9dcc0", [0, 3.2, 0]);
  builder.box([17, 3.6, 10.6], "#f0e4ca", [0, 7.1, 0]);
  for (const y of [5.4, 8.9]) builder.box([17.3, 0.36, 10.9], TIMBER, [0, y, 0]);
  for (let i = 0; i <= 6; i++) {
    const x = -8.1 + i * 2.7;
    builder.box([0.32, 4.3, 0.3], TIMBER, [x, 3.2, 5.02]);
    builder.box([0.32, 3.5, 0.3], TIMBER, [x * 1.04, 7.1, 5.33]);
  }
  buildRoof(builder, 19.2, 12, 4.6, "#2f6274", 9.0);
  builder.box([7.2, 8.4, 2], "#f0e4ca", [0, 5.2, 5.4]);
  builder.roof(8.8, 3.4, 3.8, "#2f6274", [0, 9.4, 5.6]);
  for (const x of [-1, 1]) {
    builder.box([0.4, 8.4, 0.3], TIMBER, [x * 3.45, 5.2, 6.42]);
    builder.box([0.3, 4.4, 0.22], TIMBER, [x * 1.85, 11.1, 7.28], [0, 0, x * 0.72]);
  }
  builder.box([3.5, 4.1, 0.3], TIMBER, [0, 3.0, 6.35]);
  for (const x of [-0.75, 0.75]) {
    builder.box([1.4, 3.6, 0.3], "#7a4526", [x, 2.9, 6.46]);
    builder.box([1.2, 0.14, 0.36], GOLD, [x, 2.0, 6.48]);
    builder.box([1.2, 0.14, 0.36], GOLD, [x, 3.8, 6.48]);
  }
  builder.add(new CylinderGeometry(1.15, 1.15, 0.24, 28), GOLD, [0, 7.7, 6.5], [Math.PI / 2, 0, 0]);
  builder.add(
    new CylinderGeometry(0.94, 0.94, 0.3, 28),
    BANNER,
    [0, 7.7, 6.5],
    [Math.PI / 2, 0, 0],
  );
  builder.box([0.16, 1.3, 0.12], "#f5f2e8", [0, 7.72, 6.68], [0, 0, Math.PI / 4]);
  builder.box([0.16, 1.3, 0.12], "#f5f2e8", [0, 7.72, 6.7], [0, 0, -Math.PI / 4]);
  for (const x of [-5.5, 5.5]) {
    builder.box([1.5, 4.0, 0.08], BANNER, [x, 6.3, 5.55]);
    builder.box([1.7, 0.14, 0.2], GOLD, [x, 8.35, 5.6]);
    builder.box([0.5, 0.5, 0.12], GOLD, [x, 6.8, 5.58], [0, 0, Math.PI / 4]);
    buildWindow(builder, x - 1.5, 3.4, 5.02, true);
    buildWindow(builder, x + 1.5, 3.4, 5.02, true);
  }
  for (const x of [-9, 9]) {
    builder.add(new CylinderGeometry(1.75, 1.95, 11.4, 18), "#a39f95", [x, 5.6, 2.6]);
    builder.add(new CylinderGeometry(2.05, 2.05, 0.5, 18), STONE, [x, 11.3, 2.6]);
    builder.add(new ConeGeometry(2.4, 4.4, 18), "#2f6274", [x, 13.7, 2.6]);
    builder.add(new SphereGeometry(0.24, 10, 8), GOLD, [x, 16, 2.6]);
    for (const y of [4.6, 8.4]) builder.window([0.6, 1.3, 0.2], [x, y, 4.45]);
  }
}

function buildFountain(builder: Builder): void {
  builder.add(new CylinderGeometry(3.1, 3.3, 0.75, 32, 1, true), STONE, [0, 0.36, 0]);
  builder.add(new CylinderGeometry(2.75, 2.75, 0.6, 32), "#4fa9c4", [0, 0.32, 0]);
  builder.add(new CylinderGeometry(3.25, 3.25, 0.14, 32), "#a9a59a", [0, 0.1, 0]);
  builder.add(new CylinderGeometry(0.34, 0.5, 2.3, 16), STONE, [0, 1.2, 0]);
  builder.add(new CylinderGeometry(1.25, 0.4, 0.46, 24), STONE, [0, 2.4, 0]);
  builder.add(new CylinderGeometry(1.12, 1.12, 0.1, 24), "#7cc9dd", [0, 2.62, 0]);
  builder.add(new CylinderGeometry(0.14, 0.2, 1.1, 12), STONE, [0, 3.1, 0]);
  builder.add(new SphereGeometry(0.3, 14, 12), GOLD, [0, 3.8, 0]);
}

function buildStall(builder: Builder, cloth: string): void {
  builder.box([3, 0.95, 1.3], "#8a5b36", [0, 0.48, 0]);
  for (const x of [-1.4, 1.4])
    for (const z of [-0.6, 0.6]) builder.box([0.12, 2.5, 0.12], TIMBER, [x, 1.25, z]);
  for (let i = 0; i < 6; i++)
    builder.box(
      [0.54, 0.07, 1.95],
      i % 2 ? "#f4ecdb" : cloth,
      [-1.35 + i * 0.54, 2.52, 0.1],
      [0.2, 0, 0],
    );
  for (let i = 0; i < 9; i++) {
    const color = ["#d6453d", "#f0a63a", "#7fae3c"][i % 3] ?? GOLD;
    builder.add(new SphereGeometry(0.14, 8, 6), color, [
      -1.15 + (i % 5) * 0.55,
      1.05,
      i < 5 ? -0.25 : 0.25,
    ]);
  }
}

function buildStable(builder: Builder): void {
  for (const x of [-4, 0, 4])
    for (const z of [-2, 2]) builder.box([0.3, 3, 0.3], TIMBER, [x, 1.5, z]);
  builder.box([8.4, 2.9, 0.18], "#94623a", [0, 1.45, -2.05]);
  for (const x of [-4.05, 4.05]) builder.box([0.18, 2.9, 4.1], "#94623a", [x, 1.45, 0]);
  buildRoof(builder, 9.8, 5.6, 2, "#a8482f", 3);
  for (const [x, z] of [
    [-2.6, -1],
    [-1.5, -1.2],
    [2.6, -0.9],
  ] as const) {
    builder.add(
      new CylinderGeometry(0.6, 0.6, 1.1, 14),
      "#d9b75a",
      [x, 0.6, z],
      [0, 0, Math.PI / 2],
    );
  }
  for (let i = 0; i < 7; i++) {
    builder.box([0.18, 1.25, 0.18], TIMBER, [-6 + i * 2, 0.6, 6.5]);
    if (i < 6 && i !== 3)
      for (const y of [0.55, 1.0]) builder.box([2, 0.12, 0.1], "#94623a", [-5 + i * 2, y, 6.5]);
  }
}

function buildLampPost(builder: Builder): void {
  builder.add(new CylinderGeometry(0.07, 0.11, 3, 8), "#3b332b", [0, 1.5, 0]);
  builder.add(new CylinderGeometry(0.24, 0.17, 0.12, 6), "#3b332b", [0, 3.0, 0]);
  builder.window([0.3, 0.46, 0.3], [0, 3.28, 0]);
  builder.add(new ConeGeometry(0.32, 0.3, 6), "#3b332b", [0, 3.65, 0]);
}

function buildBoard(builder: Builder): void {
  for (const x of [-1.3, 1.3]) builder.box([0.2, 2.7, 0.2], TIMBER, [x, 1.35, 0]);
  builder.box([2.9, 1.6, 0.14], "#8a5b36", [0, 1.7, 0]);
  builder.roof(3.4, 0.9, 0.5, "#a8482f", [0, 2.65, 0]);
  for (let i = 0; i < 6; i++) {
    builder.box(
      [0.55, 0.62, 0.04],
      i % 2 ? "#f4e8cb" : "#fff7e2",
      [-0.95 + (i % 3) * 0.95, 2.05 - Math.floor(i / 3) * 0.72, 0.09],
      [0, 0, Math.sin(i * 7) * 0.08],
    );
  }
}

function buildArch(builder: Builder): void {
  for (const x of [-4, 4]) {
    builder.box([1.5, 5.6, 1.5], "#a39f95", [x, 2.8, 0]);
    builder.box([1.8, 0.4, 1.8], STONE, [x, 5.7, 0]);
    builder.window([0.3, 0.5, 0.3], [x, 6.2, 0]);
    builder.add(new ConeGeometry(0.5, 0.6, 6), "#3b332b", [x, 6.75, 0]);
  }
  builder.box([8, 0.8, 0.9], TIMBER, [0, 5.1, 0]);
  builder.box([4.6, 1.15, 0.24], "#8a5b36", [0, 4.2, 0]);
  builder.box([4.2, 0.12, 0.3], GOLD, [0, 4.66, 0]);
  builder.box([4.2, 0.12, 0.3], GOLD, [0, 3.76, 0]);
}

export const NOTICE_BOARD: Spot = { x: 8.6, z: 89 };
const FOUNTAIN: Spot = { x: 0, z: TOWN.z };

export interface Town {
  group: Group;
  obstacles: Obstacle[];
  update(daylight: Daylight): void;
}

export function createTown(): Town {
  const builder = new Builder();
  const random = seededRandom(90);
  const obstacles: Obstacle[] = [];
  const block = (spot: Spot, radius: number) => obstacles.push({ ...spot, radius });

  builder.at(GUILD_HALL, Math.PI);
  buildGuildHall(builder);
  for (let i = -3; i <= 3; i++) block({ x: GUILD_HALL.x + i * 2.7, z: GUILD_HALL.z + 0.6 }, 5);
  for (const x of [-9, 9]) block({ x, z: GUILD_HALL.z - 2.6 }, 2.2);

  const homes: Spot[] = [
    { x: -21, z: 92 },
    { x: 21, z: 92 },
    { x: -24.5, z: 82.5 },
    { x: 24.5, z: 82.5 },
    { x: 24, z: 72.5 },
    { x: -13.5, z: 60.5 },
    { x: 14, z: 60 },
    { x: 22, z: 62.5 },
  ];
  for (const home of homes) {
    builder.at(home, Math.atan2(TOWN.x - home.x, TOWN.z - home.z));
    block(home, buildHouse(builder, random) + 0.5);
  }

  builder.at(FOUNTAIN, 0);
  buildFountain(builder);
  block(FOUNTAIN, 3.6);
  for (const [spot, cloth] of [
    [{ x: -11.5, z: 82 }, "#c4463a"],
    [{ x: 11.6, z: 80 }, "#2f7d86"],
    [{ x: -11, z: 74 }, "#d99a2b"],
  ] as const) {
    builder.at(spot, Math.atan2(-spot.x, TOWN.z - spot.z));
    buildStall(builder, cloth);
    block(spot, 1.8);
  }
  builder.at(STABLE, Math.PI / 2);
  buildStable(builder);
  for (const z of [-3, 0, 3]) block({ x: STABLE.x - 0.6, z: STABLE.z + z }, 2.2);
  builder.at(NOTICE_BOARD, Math.atan2(-NOTICE_BOARD.x, TOWN.z - NOTICE_BOARD.z));
  buildBoard(builder);
  block(NOTICE_BOARD, 1.2);
  builder.at({ x: 0.6, z: 56.5 }, 0);
  buildArch(builder);
  for (const x of [-3.4, 4.6]) block({ x, z: 56.5 }, 1.2);

  const lamps: Spot[] = [
    { x: -6, z: 70 },
    { x: 6, z: 70 },
    { x: -9, z: 88 },
    { x: 5.2, z: 90.5 },
    { x: -5.2, z: 90.5 },
    { x: -15, z: 78 },
    { x: 15, z: 78 },
  ];
  for (const lamp of lamps) {
    builder.at(lamp, 0);
    buildLampPost(builder);
    block(lamp, 0.4);
  }

  const { solid, windows, glow } = builder.meshes();
  const lights = [
    { x: 0, z: 89.5 },
    { x: 0, z: 70 },
  ].map((spot) => {
    const light = new PointLight("#ffb45a", 0, 26, 1.5);
    light.position.set(spot.x, groundHeight(spot.x, spot.z) + 4, spot.z);
    return light;
  });
  return {
    group: new Group().add(solid, windows, ...lights),
    obstacles,
    update(daylight) {
      glow.value = 0.12 + daylight.night * 0.88;
      for (const light of lights) light.intensity = daylight.night * 60;
    },
  };
}
