import {
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
} from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { enchant, shared } from "./enchant";
import { groundHeight } from "./ground";
import { lerp, noise, seededRandom, smoothstep } from "./noise";

const INNER_RADIUS = 152;
const OUTER_RADIUS = 640;
const RINGS = 30;
const SECTORS = 220;

function ridge(x: number, z: number): number {
  let sum = 0;
  let strength = 0.55;
  let scale = 0.0085;
  for (let i = 0; i < 5; i++) {
    sum += (1 - Math.abs(noise(x * scale + i * 11, z * scale - i * 7))) ** 2 * strength;
    strength *= 0.48;
    scale *= 2.1;
  }
  return sum;
}

function createMountains(): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring <= RINGS; ring++) {
    const outward = ring / RINGS;
    const radius = lerp(INNER_RADIUS, OUTER_RADIUS, outward ** 1.35);
    for (let sector = 0; sector <= SECTORS; sector++) {
      const angle = (sector / SECTORS) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const rise = smoothstep(0.12, 0.85, outward);
      const near = groundHeight(x * 0.95, z * 0.95) - 3;
      positions.push(x, lerp(near, ridge(x, z) * 150 - 58, rise), z);
      if (ring === RINGS || sector === SECTORS) continue;
      const a = ring * (SECTORS + 1) + sector;
      const b = a + SECTORS + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new Mesh(
    geometry,
    enchant(new MeshLambertMaterial(), {
      vertexHeader: "varying vec3 vSlope;",
      vertexPosition: "vSlope = normal;",
      fragmentHeader: "varying vec3 vSlope;",
      surface: /* glsl */ `
        float broken = layeredNoise(vWorld.xz * 0.05 + vWorld.y * 0.03);
        vec3 forest = mix(vec3(0.045, 0.085, 0.035), vec3(0.15, 0.2, 0.07), layeredNoise(vWorld.xz * 0.22));
        vec3 rock = mix(vec3(0.13, 0.13, 0.14), vec3(0.36, 0.34, 0.33), broken);
        vec3 slope = mix(forest, rock, smoothstep(26.0, 62.0, vWorld.y + broken * 34.0 - vSlope.y * 16.0));
        float snow = smoothstep(68.0, 90.0, vWorld.y + (broken - 0.5) * 46.0) * smoothstep(0.35, 0.65, vSlope.y);
        diffuseColor.rgb = mix(slope, vec3(0.86, 0.9, 0.96), snow);
      `,
    }),
  );
}

function createFloatingIslands(): Group {
  const group = new Group();
  const material = enchant(new MeshLambertMaterial(), {
    vertexHeader: "varying vec3 vSlope;",
    vertexPosition: "vSlope = normal;",
    fragmentHeader: "varying vec3 vSlope;",
    surface: /* glsl */ `
      float broken = layeredNoise(vWorld.xz * 0.24 + vWorld.y * 0.3);
      vec3 rock = mix(vec3(0.14, 0.12, 0.11), vec3(0.42, 0.36, 0.3), broken);
      vec3 meadow = mix(vec3(0.13, 0.21, 0.05), vec3(0.32, 0.42, 0.12), broken);
      diffuseColor.rgb = mix(rock, meadow, smoothstep(0.25, 0.6, vSlope.y));
    `,
  });
  const islands = [
    { x: -88, y: 58, z: -215, size: 19 },
    { x: -34, y: 74, z: -300, size: 15 },
    { x: 46, y: 80, z: -270, size: 20 },
    { x: 185, y: 62, z: -90, size: 21 },
    { x: -165, y: 66, z: 110, size: 24 },
  ];
  for (const [index, { x, y, z, size }] of islands.entries()) {
    const cone = new ConeGeometry(1, 1.5, 40, 16);
    cone.rotateX(Math.PI);
    cone.deleteAttribute("uv");
    cone.deleteAttribute("normal");
    const geometry = mergeVertices(cone, 1e-3);
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i);
      const py = position.getY(i);
      const pz = position.getZ(i);
      const top = py > 0.7;
      const push =
        1 +
        noise(px * 3 + index * 9, pz * 3 + py * 2) * 0.35 +
        noise(px * 8, pz * 8 + py * 5) * 0.12;
      const mound = top
        ? (1 - Math.hypot(px, pz)) * 0.32 + noise(px * 4 + index, pz * 4) * 0.08
        : 0;
      position.setXYZ(i, px * push, py + mound, pz * push);
    }
    geometry.computeVertexNormals();
    const island = new Mesh(geometry, material);
    island.position.set(x, y, z);
    island.scale.set(size, size * 0.8, size);
    group.add(island);
  }
  return group;
}

function createBirds(): InstancedMesh {
  const geometry = new BufferGeometry();
  const wing = [0, 0, 0.16, 0, 0, -0.16, 0.62, 0, -0.06, 0, 0, 0.16, -0.62, 0, -0.06, 0, 0, -0.16];
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(wing), 3));
  geometry.computeVertexNormals();
  const count = 18;
  const material = enchant(new MeshLambertMaterial({ color: "#2b2c33", side: 2 }), {
    vertexPosition: /* glsl */ `
      float id = instanceMatrix[3].x;
      float flock = floor(id / 6.0);
      float turn = uTime * (0.11 + flock * 0.02) + flock * 2.1 + mod(id, 6.0) * 0.07;
      float flap = sin(uTime * 7.0 + id * 2.0) * smoothstep(-0.2, 0.6, sin(uTime * 0.5 + id));
      vec3 bird = position * 1.5;
      bird.y += abs(position.x) * flap * 1.1;
      float c = cos(-turn);
      float s = sin(-turn);
      bird.xz = mat2(c, s, -s, c) * bird.xz;
      float orbit = 34.0 + flock * 13.0 + mod(id, 6.0) * 1.9;
      transformed = bird + vec3(cos(turn) * orbit, 21.0 + flock * 5.0 + sin(id + uTime * 0.6), sin(turn) * orbit - 12.0) - vec3(id, 0.0, 0.0);
    `,
  });
  const mesh = new InstancedMesh(geometry, material, count);
  const helper = new Object3D();
  for (let i = 0; i < count; i++) {
    helper.position.set(i, 0, 0);
    helper.updateMatrix();
    mesh.setMatrixAt(i, helper.matrix);
  }
  mesh.frustumCulled = false;
  return mesh;
}

export function createDistance() {
  const islands = createFloatingIslands();
  const heights = islands.children.map((island) => island.position.y);
  const random = seededRandom(4);
  const phases = heights.map(() => random() * 6);
  return {
    group: new Group().add(createMountains(), islands, createBirds()),
    update() {
      islands.children.forEach((island, i) => {
        island.position.y =
          (heights[i] ?? 0) + Math.sin(shared.uTime.value * 0.16 + (phases[i] ?? 0)) * 1.6;
      });
    },
  };
}
