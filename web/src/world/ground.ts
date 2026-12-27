import {
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBAFormat,
} from "three";
import { enchant, shared } from "./enchant";
import { clamp01, layeredNoise, noise, smoothstep } from "./noise";
import {
  DEWFIELD,
  GLOOP_HOLLOW,
  PLAZA_RADIUS,
  type Place,
  QUARRY,
  ROADS,
  SILENT_STAIR,
  type Spot,
  STABLE,
  TOWN,
} from "./places";

export const GROUND_SIZE = 340;
export const WALKABLE_RADIUS = 124;
export const POND = { x: -17, z: -3, radius: 8.5, waterLevel: -0.5 };
const GROUND_SEGMENTS = 230;
const TEXTURE_SIZE = 640;

interface FlatArea extends Place {
  height: number;
}

const FLAT_AREAS: readonly FlatArea[] = [
  { ...TOWN, height: 1.2 },
  { ...DEWFIELD, height: 0.5 },
  { ...QUARRY, height: -1.4 },
  { ...GLOOP_HOLLOW, height: -1.8 },
  { ...SILENT_STAIR, height: 1.6 },
];

function distanceToPond(x: number, z: number): number {
  const wobble = noise(x * 0.22 + 4, z * 0.22) * 1.6;
  return Math.hypot((x - POND.x) * 0.85, z - POND.z) + wobble;
}

function distanceToSegment(x: number, z: number, from: Spot, to: Spot): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const along = clamp01(((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - from.x - dx * along, z - from.z - dz * along);
}

function distanceToRoad(x: number, z: number): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (const road of ROADS) {
    for (let i = 1; i < road.length; i++) {
      nearest = Math.min(nearest, distanceToSegment(x, z, road[i - 1] as Spot, road[i] as Spot));
    }
  }
  return nearest;
}

export function pathAmount(x: number, z: number): number {
  const ragged = noise(x * 0.6, z * 0.6) * 0.45 + noise(x * 0.17, z * 0.17) * 0.7;
  const road = 1 - smoothstep(0.95, 2.3, distanceToRoad(x, z) + ragged);
  const camp = 1 - smoothstep(2.6, 4.6, Math.hypot(x, z + 7) + ragged);
  const plaza =
    1 - smoothstep(PLAZA_RADIUS, PLAZA_RADIUS + 2.4, Math.hypot(x - TOWN.x, z - TOWN.z) + ragged);
  const yard = 1 - smoothstep(4, 6, Math.hypot(x - STABLE.x, z - STABLE.z) + ragged);
  const quarry =
    1 -
    smoothstep(
      QUARRY.radius * 0.6,
      QUARRY.radius * 0.95,
      Math.hypot(x - QUARRY.x, z - QUARRY.z) + ragged * 3,
    );
  return Math.max(road, camp, plaza, yard, quarry);
}

/** Beyond this line lie the dungeon floors, which are flat. */
const UNDERGROUND = 500;

export function groundHeight(x: number, z: number): number {
  if (x > UNDERGROUND) return 0;
  const fromCenter = Math.hypot(x, z);
  const pond = distanceToPond(x, z);
  const dryLand = smoothstep(POND.radius * 0.95, POND.radius * 1.9, pond);
  const rolling = layeredNoise(x * 0.028, z * 0.028) * 5.2 * smoothstep(5, 34, fromCenter);
  const rim =
    smoothstep(108, 168, fromCenter) * (7 + 14 * (layeredNoise(x * 0.016 + 7, z * 0.016) + 0.35));
  let height = rolling * dryLand + rim;
  for (const area of FLAT_AREAS) {
    const inside =
      1 - smoothstep(area.radius * 0.8, area.radius * 1.5, Math.hypot(x - area.x, z - area.z));
    height += (area.height - height) * inside;
  }
  const basin = -2.3 * (1 - smoothstep(POND.radius * 0.45, POND.radius * 1.25, pond));
  return height + basin + noise(x * 0.4, z * 0.4) * 0.07 - pathAmount(x, z) * 0.08;
}

export function grassAmount(x: number, z: number): number {
  const shore = smoothstep(POND.radius * 1.0, POND.radius * 1.22, distanceToPond(x, z));
  const patches = 0.92 + layeredNoise(x * 0.12, z * 0.12) * 0.6;
  return clamp01(patches) * shore * (1 - pathAmount(x, z));
}

function createGroundTexture(): DataTexture {
  const data = new Uint16Array(TEXTURE_SIZE * TEXTURE_SIZE * 4);
  for (let row = 0; row < TEXTURE_SIZE; row++) {
    for (let column = 0; column < TEXTURE_SIZE; column++) {
      const x = ((column + 0.5) / TEXTURE_SIZE - 0.5) * GROUND_SIZE;
      const z = ((row + 0.5) / TEXTURE_SIZE - 0.5) * GROUND_SIZE;
      const i = (row * TEXTURE_SIZE + column) * 4;
      data[i] = DataUtils.toHalfFloat(groundHeight(x, z));
      data[i + 1] = DataUtils.toHalfFloat(grassAmount(x, z));
      data[i + 2] = DataUtils.toHalfFloat(pathAmount(x, z));
      data[i + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const texture = new DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE, RGBAFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

export const GLSL_GROUND = /* glsl */ `
uniform sampler2D uGround;
const float GROUND_SIZE = ${GROUND_SIZE.toFixed(1)};
vec4 groundAt(vec2 xz) { return texture2D(uGround, xz / GROUND_SIZE + 0.5); }
`;

export const GRASS_COLORS = {
  root: new Color("#35601f"),
  tip: new Color("#93bf3f"),
  dry: new Color("#d3bb55"),
};

export function createGround(): Mesh {
  const geometry = new PlaneGeometry(GROUND_SIZE, GROUND_SIZE, GROUND_SEGMENTS, GROUND_SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    position.setY(i, groundHeight(position.getX(i), position.getZ(i)));
  }
  geometry.computeVertexNormals();
  shared.uGround.value = createGroundTexture();

  const material = enchant(new MeshStandardMaterial({ roughness: 0.96 }), {
    uniforms: {
      uGrassRoot: { value: GRASS_COLORS.root },
      uGrassTip: { value: GRASS_COLORS.tip },
      uGrassDry: { value: GRASS_COLORS.dry },
    },
    vertexHeader: "varying vec3 vGroundNormal;",
    vertexPosition: "vGroundNormal = normal;",
    fragmentHeader: /* glsl */ `
      varying vec3 vGroundNormal;
      uniform vec3 uGrassRoot;
      uniform vec3 uGrassTip;
      uniform vec3 uGrassDry;
      ${GLSL_GROUND}
    `,
    surface: /* glsl */ `
      vec4 ground = groundAt(vWorld.xz);
      float broad = layeredNoise(vWorld.xz * 0.16);
      float fine = layeredNoise(vWorld.xz * 2.6);
      vec2 cobble = vWorld.xz * 2.3 + layeredNoise(vWorld.xz * 1.2);
      float pebbles = smoothstep(0.66, 0.78, valueNoise(cobble)) * smoothstep(0.35, 0.6, valueNoise(vWorld.xz * 0.7));
      vec3 grass = mix(uGrassRoot, uGrassTip, 0.22 + fine * 0.5);
      grass = mix(grass, uGrassDry, smoothstep(0.5, 0.85, broad) * 0.45);
      vec3 soil = mix(vec3(0.2, 0.125, 0.066), vec3(0.42, 0.3, 0.175), fine);
      soil = mix(soil, vec3(0.46, 0.42, 0.35) * (0.6 + fine * 0.7), pebbles * 0.45);
      vec3 rock = mix(vec3(0.13, 0.135, 0.13), vec3(0.33, 0.32, 0.29), layeredNoise(vWorld.xz * 0.9 + vWorld.y * 0.7));
      float bare = smoothstep(0.25, 0.7, ground.b + (fine - 0.5) * 0.35);
      float shore = 1.0 - smoothstep(-0.55, 0.12, vWorld.y);
      vec3 surface = mix(grass, soil, max(bare, shore));
      surface *= mix(1.0, 0.5, shore);
      surface = mix(surface, rock, smoothstep(0.24, 0.42, 1.0 - vGroundNormal.y + (fine - 0.5) * 0.12));
      diffuseColor.rgb = surface;
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
