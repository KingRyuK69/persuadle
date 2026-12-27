import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  ShaderMaterial,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { enchant, GLSL_NOISE, shared } from "../enchant";
import { createFigure, type Outfit } from "../figure";
import { freeze } from "../mergeParts";
import { clamp01, seededRandom } from "../noise";
import { distanceBetween, type Spot } from "../places";
import { createMetal } from "./armor";
import { type FloorPlan, isOnFloor, PILLAR_RADIUS } from "./plan";

const WALL_HEIGHT = 8;
const WALL_BANDS = 5;
const FIRE_REACH = 0.1;

const LOST: readonly Outfit[] = [
  {
    skin: "#b98a68",
    hair: "#4a3324",
    tunic: "#6a5a44",
    trousers: "#3a332c",
    cloak: "#5a4a3a",
    trim: "#8a7448",
    robe: true,
    longHair: true,
    soft: true,
  },
  {
    skin: "#a87a58",
    hair: "#2a201a",
    tunic: "#54606a",
    trousers: "#33302c",
    cloak: "#444a3a",
    trim: "#8a7448",
    beard: true,
    age: 0.8,
  },
  {
    skin: "#c49a78",
    hair: "#6a4a2a",
    tunic: "#6d4a3a",
    trousers: "#3d352c",
    cloak: "#3a4450",
    trim: "#8a7448",
  },
];

/** How strongly the fires reach a spot. Worked out once while building, so fires cost nothing to draw. */
function warmth(braziers: readonly Spot[], x: number, y: number, z: number): number {
  let sum = 0;
  for (const fire of braziers) {
    const away = (fire.x - x) ** 2 + (fire.z - z) ** 2 + (y - 1.3) ** 2;
    sum += 1 / (1 + away * FIRE_REACH);
  }
  return Math.min(0.8, sum);
}

function buildShell(plan: FloorPlan): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const warm: number[] = [];
  const isFloor = (cx: number, cz: number) => isOnFloor(plan, cx + 0.5, cz + 0.5, 0);
  const vertex = (x: number, y: number, z: number, normal: readonly [number, number, number]) => {
    positions.push(x, y, z);
    normals.push(...normal);
    warm.push(warmth(plan.braziers, x, y, z));
  };
  const quad = (
    corners: readonly (readonly [number, number, number])[],
    normal: readonly [number, number, number],
  ) => {
    for (const i of [0, 1, 2, 0, 2, 3]) vertex(...(corners[i] as [number, number, number]), normal);
  };
  const cells = new Set<string>();
  for (const room of plan.rooms)
    for (let cx = room.x - room.width / 2; cx < room.x + room.width / 2; cx++)
      for (let cz = room.z - room.depth / 2; cz < room.z + room.depth / 2; cz++)
        cells.add(`${cx},${cz}`);
  for (const cell of cells) {
    const [x = 0, z = 0] = cell.split(",").map(Number);
    quad(
      [
        [x, 0, z],
        [x, 0, z + 1],
        [x + 1, 0, z + 1],
        [x + 1, 0, z],
      ],
      [0, 1, 0],
    );
    for (let band = 0; band < WALL_BANDS; band++) {
      const low = (band / WALL_BANDS) * WALL_HEIGHT;
      const high = ((band + 1) / WALL_BANDS) * WALL_HEIGHT;
      if (!isFloor(x - 1, z))
        quad(
          [
            [x, low, z + 1],
            [x, low, z],
            [x, high, z],
            [x, high, z + 1],
          ],
          [1, 0, 0],
        );
      if (!isFloor(x + 1, z))
        quad(
          [
            [x + 1, low, z],
            [x + 1, low, z + 1],
            [x + 1, high, z + 1],
            [x + 1, high, z],
          ],
          [-1, 0, 0],
        );
      if (!isFloor(x, z - 1))
        quad(
          [
            [x, low, z],
            [x + 1, low, z],
            [x + 1, high, z],
            [x, high, z],
          ],
          [0, 0, 1],
        );
      if (!isFloor(x, z + 1))
        quad(
          [
            [x + 1, low, z + 1],
            [x, low, z + 1],
            [x, high, z + 1],
            [x + 1, high, z + 1],
          ],
          [0, 0, -1],
        );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute("aWarm", new BufferAttribute(new Float32Array(warm), 1));
  return geometry;
}

function createStone(cold: { value: number }): MeshLambertMaterial {
  return enchant(new MeshLambertMaterial({ color: "#6c6d76" }), {
    uniforms: { uCold: cold, uHero: shared.uFocus },
    vertexHeader: "attribute float aWarm;\nvarying float vWarm;\nvarying vec3 vFace;",
    vertexPosition: "vWarm = aWarm;\nvFace = normal;",
    fragmentHeader:
      "uniform float uCold;\nuniform vec3 uHero;\nvarying float vWarm;\nvarying vec3 vFace;",
    surface: /* glsl */ `
      bool isFlat = vFace.y > 0.7;
      vec2 spot = isFlat ? vWorld.xz : vec2(abs(vFace.x) > 0.5 ? vWorld.z : vWorld.x, vWorld.y);
      vec2 size = isFlat ? vec2(1.9, 1.9) : vec2(1.5, 0.62);
      vec2 tile = spot / size;
      tile.x += 0.5 * mod(floor(tile.y), 2.0);
      vec2 inTile = fract(tile);
      vec2 toEdge = min(inTile, 1.0 - inTile) * size;
      float gap = min(toEdge.x, toEdge.y) + (valueNoise(spot * 5.0) - 0.5) * 0.05;
      float tint = hash21(floor(tile));
      float grain = layeredNoise(spot * 1.9 + tint * 7.0);
      diffuseColor.rgb *= (0.5 + grain * 0.7) * (0.78 + tint * 0.4);
      diffuseColor.rgb *= mix(0.28, 1.0, smoothstep(0.0, 0.05, gap));
      diffuseColor.rgb += smoothstep(0.09, 0.05, gap) * smoothstep(0.03, 0.06, gap) * 0.05;
      float damp = smoothstep(0.52, 0.72, layeredNoise(vWorld.xz * 0.35 + vWorld.y * 0.2));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.62, 0.6), damp * 0.7);
      if (!isFlat) diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.9, vWorld.y)) * smoothstep(${WALL_HEIGHT.toFixed(1)}, 2.6, vWorld.y);
    `,
    light: /* glsl */ `
      float flicker = 0.88 + 0.12 * sin(uTime * 7.0 + vWorld.x * 0.4) * sin(uTime * 4.3 + vWorld.z * 0.3);
      vec3 fire = mix(vec3(1.0, 0.5, 0.19), vec3(0.32, 0.66, 1.0), uCold);
      outgoingLight += diffuseColor.rgb * fire * vWarm * flicker * 3.4;
      float near = 1.0 / (1.0 + pow(distance(vWorld, uHero + vec3(0.0, 1.4, 0.0)), 2.0) * 0.075);
      outgoingLight += diffuseColor.rgb * vec3(1.0, 0.78, 0.55) * near * 0.85;
    `,
    hushShare: 0,
  });
}

function withWarmth(geometry: BufferGeometry, braziers: readonly Spot[]): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.deleteAttribute("uv");
  const position = plain.getAttribute("position");
  const warm = Float32Array.from({ length: position.count }, (_, i) =>
    warmth(braziers, position.getX(i), position.getY(i), position.getZ(i)),
  );
  plain.setAttribute("aWarm", new BufferAttribute(warm, 1));
  return plain;
}

function buildPillars(plan: FloorPlan): BufferGeometry[] {
  const random = seededRandom(plan.pillars.length + 3);
  const profile = [
    [PILLAR_RADIUS * 1.02, 0],
    [PILLAR_RADIUS * 1.02, 0.32],
    [PILLAR_RADIUS * 0.8, 0.5],
    [PILLAR_RADIUS * 0.72, 0.62],
    [PILLAR_RADIUS * 0.68, 4],
    [PILLAR_RADIUS * 0.72, 7.3],
    [PILLAR_RADIUS * 1.05, WALL_HEIGHT],
  ] as const;
  return plan.pillars.map(({ x, z }) =>
    new LatheGeometry(
      profile.map(([r, y]) => new Vector2(r, y)),
      10,
    )
      .rotateY(random() * 3)
      .translate(x, 0, z),
  );
}

function buildRubble(plan: FloorPlan): BufferGeometry[] {
  const random = seededRandom(77);
  const rubble: BufferGeometry[] = [];
  for (let i = 0; i < 260 && rubble.length < 70; i++) {
    const room = plan.rooms[Math.floor(random() * plan.rooms.length)];
    if (!room) continue;
    const x = room.x + (random() - 0.5) * room.width;
    const z = room.z + (random() - 0.5) * room.depth;
    const isByWall = isOnFloor(plan, x, z, 0.3) && !isOnFloor(plan, x, z, 1.5);
    if (!isByWall) continue;
    const size = 0.1 + random() * 0.26;
    rubble.push(
      new CylinderGeometry(size * 0.6, size, size * 1.1, 5)
        .rotateX(random() * 3)
        .rotateY(random() * 3)
        .translate(x, size * 0.3, z),
    );
  }
  return rubble;
}

function createFires(braziers: readonly Spot[], cold: { value: number }): Group {
  const bowl = [
    [0.001, 0],
    [0.34, 0],
    [0.3, 0.1],
    [0.09, 0.22],
    [0.07, 0.8],
    [0.16, 0.95],
    [0.46, 1.14],
    [0.5, 1.28],
    [0.42, 1.26],
    [0.001, 1.16],
  ] as const;
  const stands = braziers.map(({ x, z }) =>
    new LatheGeometry(
      bowl.map(([r, y]) => new Vector2(r, y)),
      14,
    ).translate(x, 0, z),
  );
  const stand = new Mesh(mergeGeometries(stands), createMetal("#3b352f"));
  stand.castShadow = true;
  const flames = new InstancedMesh(
    new ConeGeometry(0.4, 1.5, 12, 8, true).translate(0, 0.75, 0),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, uCold: cold },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying float vSeed;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vSeed = instanceMatrix[3].x + instanceMatrix[3].z;
          float high = position.y / 1.5;
          world.x += sin(uTime * 6.0 + high * 5.0 + vSeed) * 0.12 * high;
          world.z += cos(uTime * 5.0 + high * 4.0 + vSeed) * 0.12 * high;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uCold;
        varying vec2 vUv;
        varying float vSeed;
        ${GLSL_NOISE}
        void main() {
          float lick = layeredNoise(vec2(vUv.x * 7.0 + vSeed, vUv.y * 3.0 - uTime * 2.2));
          float body = smoothstep(vUv.y * 0.85, vUv.y * 0.85 + 0.35, lick + 0.22);
          vec3 hot = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.62, 0.2), 1.0 - vUv.y);
          vec3 ice = mix(vec3(0.1, 0.4, 1.0), vec3(0.75, 0.95, 1.0), 1.0 - vUv.y);
          gl_FragColor = vec4(mix(hot, ice, uCold) * body * 1.1, body);
          #include <colorspace_fragment>
        }
      `,
    }),
    braziers.length,
  );
  braziers.forEach(({ x, z }, i) => {
    flames.setMatrixAt(i, new Matrix4().makeTranslation(x, 1.16, z));
  });
  flames.frustumCulled = false;
  const group = new Group();
  group.add(stand, flames);
  return group;
}

function createBell(plan: FloorPlan): Group {
  const group = new Group();
  if (!plan.arena) return group;
  const profile = [
    [0.05, 4.1],
    [0.9, 4],
    [1.5, 3.4],
    [1.7, 2.2],
    [2.05, 0.9],
    [2.7, 0.15],
    [2.75, 0],
    [2.5, 0.05],
    [1.8, 1],
  ] as const;
  const bronze = createMetal("#6a5230");
  const bell = new Mesh(
    new LatheGeometry(
      profile.map(([r, y]) => new Vector2(r, y)),
      28,
    ),
    bronze,
  );
  const chain = new Mesh(new CylinderGeometry(0.09, 0.09, 14, 6).translate(0, 11, 0), bronze);
  group.add(bell, chain);
  group.position.set(plan.arena.x, 8.4, plan.arena.z);
  return group;
}

export interface Masonry {
  group: Group;
  /** 0 for warm fires, 1 for cold ones. */
  cold: { value: number };
  swingBell(angle: number): void;
}

export function buildMasonry(plan: FloorPlan): Masonry {
  const cold = { value: 0 };
  const group = new Group();
  const solid = [...buildPillars(plan), ...buildRubble(plan)].map((part) =>
    withWarmth(part, plan.braziers),
  );
  const stone = new Mesh(mergeGeometries([buildShell(plan), ...solid]), createStone(cold));
  stone.receiveShadow = true;
  const bell = createBell(plan);
  group.add(stone, createFires(plan.braziers, cold), bell);
  plan.statues.forEach((spot, i) => {
    const figure = createFigure(LOST[i % LOST.length] as Outfit);
    figure.stone.value = 1;
    figure.root.position.set(spot.x, 0, spot.z);
    const middle = plan.rooms.reduce((a, b) =>
      distanceBetween(a, spot) <= distanceBetween(b, spot) ? a : b,
    );
    figure.root.rotation.y = Math.atan2(spot.x - middle.x, spot.z - middle.z) + 2.4 + i;
    figure.animate(
      {
        time: i * 1.3,
        speed: 0,
        airborne: false,
        lean: 0,
        speaking: false,
        swing: i === 1 ? -0.3 : undefined,
        combo: 2,
      },
      1,
    );
    const [first] = figure.mounts.legs;
    const cloth = first?.knee.children[0] as Mesh<BufferGeometry, MeshLambertMaterial>;
    group.add(freeze(figure.root, cloth.material));
  });
  return {
    group,
    cold,
    swingBell(angle) {
      bell.rotation.z = Math.max(-0.35, Math.min(0.35, angle)) * clamp01(1);
    },
  };
}
