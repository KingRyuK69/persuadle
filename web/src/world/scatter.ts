import {
  type BufferGeometry,
  type CanvasTexture,
  Color,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { enchant } from "./enchant";
import { grassAmount, groundHeight, POND, pathAmount } from "./ground";
import { layeredNoise, seededRandom } from "./noise";
import { paintBells, paintDaisies, paintFern, paintReeds, paintRunes } from "./paint";
import { placeAt } from "./places";
import type { Obstacle } from "./trees";

const STONE_SURFACE = /* glsl */ `
  float grain = layeredNoise(vWorld.xz * 2.2 + vWorld.y * 1.9);
  float speck = valueNoise(vWorld.xy * 21.0 + vWorld.z * 13.0);
  vec3 stone = mix(vec3(0.2, 0.2, 0.195), vec3(0.55, 0.53, 0.48), grain) * (0.82 + speck * 0.3);
  float moss = smoothstep(0.25, 0.75, vStoneNormal.y + (layeredNoise(vWorld.xz * 1.4) - 0.5) * 1.1);
  diffuseColor.rgb = mix(stone, mix(vec3(0.1, 0.16, 0.035), vec3(0.24, 0.31, 0.08), speck), moss * 0.85);
`;

const STONE_VERTEX = {
  vertexHeader: "varying vec3 vStoneNormal;",
  vertexPosition: /* glsl */ `
    #ifdef USE_INSTANCING
      vStoneNormal = normalize(mat3(instanceMatrix) * normal);
    #else
      vStoneNormal = normalize(mat3(modelMatrix) * normal);
    #endif
  `,
};

function roughen(
  geometry: BufferGeometry,
  amount: number,
  scale: number,
  seed: number,
): BufferGeometry {
  geometry.deleteAttribute("uv");
  geometry.deleteAttribute("normal");
  const solid = mergeVertices(geometry, 1e-3);
  const position = solid.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const push = 1 + layeredNoise(x * scale + seed + z * 0.7, y * scale - z * scale) * amount;
    position.setXYZ(i, x * push, y * push, z * push);
  }
  solid.computeVertexNormals();
  return solid;
}

function createRocks(): { group: Group; obstacles: Obstacle[] } {
  const group = new Group();
  const obstacles: Obstacle[] = [];
  const material = enchant(new MeshStandardMaterial({ roughness: 0.92 }), {
    ...STONE_VERTEX,
    fragmentHeader: "varying vec3 vStoneNormal;",
    surface: STONE_SURFACE,
  });
  const random = seededRandom(77);
  const helper = new Object3D();
  for (let shape = 0; shape < 3; shape++) {
    const count = 110;
    const mesh = new InstancedMesh(
      roughen(new IcosahedronGeometry(1, 3), 0.85, 0.95, shape * 5 + 2),
      material,
      count,
    );
    for (let i = 0; i < count; i++) {
      const nearPond = i < 14;
      const angle = random() * Math.PI * 2;
      const distance = nearPond
        ? POND.radius * (1.0 + random() * 0.35)
        : 9 + Math.sqrt(random()) * 130;
      const x = Math.cos(angle) * distance + (nearPond ? POND.x : 0);
      const z = Math.sin(angle) * distance + (nearPond ? POND.z : 0);
      const inPlace = placeAt({ x, z }) !== undefined;
      const isBoulder = !nearPond && !inPlace && distance > 24 && random() < 0.3;
      const onPath = pathAmount(x, z) > 0.1;
      const size = onPath
        ? 0.09 + random() * 0.07
        : isBoulder
          ? 1.2 + random() * 1.6
          : 0.2 + random() ** 2 * 0.75;
      helper.position.set(x, groundHeight(x, z) + size * 0.12, z);
      helper.rotation.set(random() * 0.5, random() * 6.28, random() * 0.5);
      helper.scale.set(size * (0.9 + random() * 0.5), size * (0.55 + random() * 0.35), size);
      helper.updateMatrix();
      mesh.setMatrixAt(i, helper.matrix);
      if (size > 0.45) obstacles.push({ x, z, radius: size * 1.05 + 0.2 });
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, obstacles };
}

export interface StoneCircle {
  group: Group;
  obstacles: Obstacle[];
  runeGlow: { value: number };
}

export function createStoneCircle(): StoneCircle {
  const group = new Group();
  const obstacles: Obstacle[] = [];
  const runeGlow = { value: 0 };
  const material = enchant(new MeshStandardMaterial({ roughness: 0.9 }), {
    vertexHeader: `${STONE_VERTEX.vertexHeader}\nvarying vec3 vStonePosition;`,
    vertexPosition: `${STONE_VERTEX.vertexPosition}\nvStonePosition = position;`,
    uniforms: { uRunes: { value: paintRunes() }, uRuneGlow: runeGlow },
    fragmentHeader: /* glsl */ `
      varying vec3 vStoneNormal;
      varying vec3 vStonePosition;
      uniform sampler2D uRunes;
      uniform float uRuneGlow;
    `,
    surface: STONE_SURFACE,
    light: /* glsl */ `
      vec2 runeUv = vec2(vStonePosition.x / 0.9 + 0.5, vStonePosition.y / 2.7 + 0.5);
      float carved = texture2D(uRunes, runeUv).r * step(0.12, vStonePosition.z);
      carved *= step(0.0, runeUv.x) * step(runeUv.x, 1.0) * step(0.0, runeUv.y) * step(runeUv.y, 1.0);
      outgoingLight *= 1.0 - carved * 0.55;
    `,
    glow: /* glsl */ `
      float pulse = 0.8 + 0.2 * sin(uTime * 1.6 + vStonePosition.y * 3.0);
      outgoingLight += vec3(1.0, 0.62, 0.22) * carved * uRuneGlow * pulse * 3.2;
    `,
  });
  const center = { x: 0, z: -9.5 };
  const stones = 7;
  for (let i = 0; i < stones; i++) {
    const angle = Math.PI * (0.98 + (i / (stones - 1)) * 1.04);
    const fallen = i === 5;
    const x = center.x + Math.cos(angle) * 6.1;
    const z = center.z + Math.sin(angle) * 5.2;
    const height = 1 + Math.sin(i * 2.4) * 0.16;
    const stone = new Mesh(
      roughen(new RoundedBoxGeometry(1.15, 3, 0.55, 5, 0.16), 0.2, 1.3, i * 3),
      material,
    );
    stone.scale.setScalar(height);
    stone.position.set(x, groundHeight(x, z) + (fallen ? 0.2 : 1.25 * height), z);
    stone.rotation.set(
      fallen ? -1.42 : Math.sin(i * 5) * 0.07,
      Math.atan2(center.x - x, center.z + 3 - z),
      Math.sin(i * 3) * 0.08,
    );
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
    obstacles.push({ x, z, radius: 0.85 });
  }
  return { group, obstacles, runeGlow };
}

interface PlantKind {
  texture: CanvasTexture;
  count: number;
  width: number;
  height: number;
  colors: readonly string[];
  grows(x: number, z: number): number;
}

function createPlants(): { group: Group; setDensity(share: number): void } {
  const group = new Group();
  const random = seededRandom(123);
  const helper = new Object3D();
  const meadow = (x: number, z: number) => grassAmount(x, z);
  const kinds: PlantKind[] = [
    {
      texture: paintDaisies(),
      count: 2600,
      width: 0.3,
      height: 0.58,
      colors: ["#ffffff", "#ffe9b0", "#f7c5d8"],
      grows: (x, z) => meadow(x, z) * (layeredNoise(x * 0.17 + 9, z * 0.17) > 0.02 ? 1 : 0),
    },
    {
      texture: paintBells(),
      count: 2200,
      width: 0.34,
      height: 0.82,
      colors: ["#a58cf0", "#7fa4f5", "#e59ad0"],
      grows: (x, z) => meadow(x, z) * (layeredNoise(x * 0.13 - 5, z * 0.13) > 0.09 ? 1 : 0),
    },
    {
      texture: paintFern(),
      count: 1500,
      width: 1.35,
      height: 0.9,
      colors: ["#ffffff", "#e3f0c2"],
      grows: (x, z) => meadow(x, z) * (Math.hypot(x, z) > 13 ? 1 : 0.06),
    },
    {
      texture: paintReeds(),
      count: 110,
      width: 0.85,
      height: 1.3,
      colors: ["#ffffff", "#f2e8b8"],
      grows: (x, z) => {
        const h = groundHeight(x, z);
        return h < -0.18 && h > -0.95 ? 1 : 0;
      },
    },
  ];
  const meshes = kinds.map((kind) => {
    const card = new PlaneGeometry(kind.width, kind.height).translate(0, kind.height / 2 - 0.03, 0);
    const cross = mergeGeometries([
      card,
      card.clone().rotateY(Math.PI / 2.6),
      card.clone().rotateY(-Math.PI / 2.6),
    ]);
    const normals = cross.getAttribute("normal");
    for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
    const material = enchant(
      new MeshLambertMaterial({ map: kind.texture, alphaTest: 0.4, side: DoubleSide }),
      {
        softNormals: true,
        vertexPosition: /* glsl */ `
        vec3 planted = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float gust = layeredNoise(planted.xz * 0.11 - uTime * vec2(0.42, 0.26)) - 0.4;
        transformed.x += (gust * 0.6 + sin(uTime * 2.2 + planted.x * 5.0) * 0.045) * position.y * uWind;
      `,
        light: /* glsl */ `
        float through = pow(max(dot(normalize(vWorld - cameraPosition), uSunDirection), 0.0), 3.0);
        outgoingLight += diffuseColor.rgb * uSunColor * through * 0.6;
      `,
      },
    );
    const mesh = new InstancedMesh(cross, material, kind.count);
    let placed = 0;
    for (let attempts = 0; placed < kind.count && attempts < 40000; attempts++) {
      const nearPond = kind.height > 1.2;
      const spread = nearPond ? POND.radius * 1.6 : 126;
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * spread;
      const x = Math.cos(angle) * distance + (nearPond ? POND.x : 0);
      const z = Math.sin(angle) * distance + (nearPond ? POND.z : 0);
      if (kind.grows(x, z) < 0.25 + random() * 0.5) continue;
      helper.position.set(x, groundHeight(x, z), z);
      helper.rotation.set(0, random() * Math.PI, 0);
      helper.scale.setScalar(0.7 + random() * 0.65);
      helper.updateMatrix();
      mesh.setMatrixAt(placed, helper.matrix);
      mesh.setColorAt(placed, new Color(kind.colors[Math.floor(random() * kind.colors.length)]));
      placed++;
    }
    mesh.count = placed;
    mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, placed };
  });
  return {
    group,
    setDensity(share) {
      for (const { mesh, placed } of meshes) mesh.count = Math.round(placed * share);
    },
  };
}

export function createScatter() {
  const rocks = createRocks();
  const plants = createPlants();
  return {
    group: new Group().add(rocks.group, plants.group),
    obstacles: rocks.obstacles,
    setPlantDensity: plants.setDensity,
  };
}
