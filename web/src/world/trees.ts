import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { enchant } from "./enchant";
import { grassAmount, groundHeight, pathAmount, WALKABLE_RADIUS } from "./ground";
import { layeredNoise, noise, seededRandom } from "./noise";
import { paintLeaves } from "./paint";
import { distanceBetween, PLACES, RACE_GATES, type Spot } from "./places";

export interface Obstacle {
  x: number;
  z: number;
  radius: number;
}

interface TreeShape {
  wood: BufferGeometry;
  leaves: BufferGeometry;
  farLeaves: BufferGeometry;
}

interface Placement {
  x: number;
  z: number;
  scale: number;
  turn: number;
  color: Color;
}

const TREE_COUNT = 430;
const GROVE_SIZE = 44;
const DETAILED_DISTANCE = 62;
const FARTHEST_DISTANCE = 190;
const FAR_CARD_SHARE = 4;
const SHAPES = 3;
const LEAF_COLORS = ["#6ba53a", "#82b83f", "#a3c645", "#559042", "#e0b843"] as const;
const BLOSSOM_COLORS = ["#ffa3c0", "#e0a3ee"] as const;
export const ELDER_TREE = { x: 8.5, z: -13, scale: 1.75 };

function limb(
  from: Vector3,
  to: Vector3,
  startRadius: number,
  endRadius: number,
  bend: number,
): BufferGeometry {
  const direction = to.clone().sub(from);
  const length = direction.length();
  const geometry = new CylinderGeometry(
    endRadius,
    startRadius,
    length,
    startRadius > 0.2 ? 9 : 5,
    startRadius > 0.2 ? 7 : 3,
  );
  geometry.translate(0, length / 2, 0);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const along = position.getY(i) / length;
    const flare = 1 + Math.max(0, 0.16 - along) * bend * 4;
    const gnarl = 1 + noise(position.getX(i) * 9, position.getY(i) * 1.7) * 0.2;
    position.setXYZ(
      i,
      position.getX(i) * flare * gnarl + Math.sin(along * Math.PI) * bend * 0.32,
      position.getY(i),
      position.getZ(i) * flare * gnarl + Math.sin(along * Math.PI * 1.6) * bend * 0.18,
    );
  }
  geometry.applyQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()),
  );
  geometry.translate(from.x, from.y, from.z);
  return geometry;
}

function createShape(seed: number): TreeShape {
  const random = seededRandom(seed);
  const between = (low: number, high: number) => low + random() * (high - low);
  const fork = new Vector3(between(-0.3, 0.3), between(2.6, 3.4), between(-0.3, 0.3));
  const wood = [limb(new Vector3(0, -0.4, 0), fork, 0.34, 0.2, 1)];
  const clumps = [{ center: fork.clone().add(new Vector3(0, 2.5, 0)), radius: 1.75 }];

  const branches = 6;
  for (let i = 0; i < branches; i++) {
    const angle = (i / branches) * Math.PI * 2 + between(-0.35, 0.35);
    const reach = between(1.5, 2.3);
    const end = new Vector3(
      Math.cos(angle) * reach,
      fork.y + between(0.7, 2.1),
      Math.sin(angle) * reach,
    );
    const start = fork.clone().multiplyScalar(between(0.78, 1));
    wood.push(limb(start, end, 0.13, 0.04, 0.35));
    clumps.push({ center: end, radius: between(1.05, 1.45) });
  }

  const cards: BufferGeometry[] = [];
  const middle = new Vector3(0, fork.y + 1.3, 0);
  const helper = new Object3D();
  for (const { center, radius } of clumps) {
    const count = Math.round(radius * 34);
    for (let i = 0; i < count; i++) {
      const y = 1 - ((i + 0.5) / count) * 2;
      const angle = i * 2.39996 + seed;
      const ring = Math.sqrt(1 - y * y);
      const outward = new Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring);
      const card = new PlaneGeometry(1.15, 1.15);
      helper.position.set(0, 0, 0);
      helper.lookAt(outward);
      helper.rotateZ(random() * Math.PI * 2);
      helper.rotateX(between(-0.7, 0.7));
      helper.position.copy(center).addScaledVector(outward, radius * between(0.62, 1));
      helper.position.y -= Math.max(0, -y) * radius * 0.3;
      helper.scale.setScalar(between(0.75, 1.2));
      helper.updateMatrix();
      card.applyMatrix4(helper.matrix);

      const fromMiddle = helper.position.clone().sub(middle);
      const normal = outward
        .clone()
        .multiplyScalar(0.7)
        .add(fromMiddle.clone().normalize())
        .normalize();
      const depth = Math.min(1, fromMiddle.length() / 3);
      const shade = 0.5 + depth * 0.3 + (normal.y * 0.5 + 0.5) * 0.42;
      const normals = card.getAttribute("normal");
      for (let corner = 0; corner < 4; corner++)
        normals.setXYZ(corner, normal.x, normal.y, normal.z);
      card.setAttribute("color", new BufferAttribute(new Float32Array(12).fill(shade), 3));
      cards.push(card);
    }
  }
  const farCards = cards
    .filter((_, i) => i % FAR_CARD_SHARE === 0)
    .map((card) => {
      const far = card.clone();
      far.computeBoundingBox();
      const center = far.boundingBox?.getCenter(new Vector3()) ?? new Vector3();
      return far
        .translate(-center.x, -center.y, -center.z)
        .scale(1.9, 1.9, 1.9)
        .translate(center.x, center.y, center.z);
    });
  return {
    wood: mergeGeometries(wood),
    leaves: mergeGeometries(cards),
    farLeaves: mergeGeometries(farCards),
  };
}

function isOpenLand(x: number, z: number): boolean {
  const nearPlace = PLACES.some((place) => distanceBetween(place, { x, z }) < place.radius * 0.92);
  return nearPlace || pathAmount(x, z) > 0.01 || grassAmount(x, z) < 0.15 || isOnRaceLine(x, z);
}

function isOnRaceLine(x: number, z: number): boolean {
  return RACE_GATES.some((gate) => distanceBetween(gate, { x, z }) < 7);
}

function placeTrees(): Placement[] {
  const random = seededRandom(42);
  const placed: Placement[] = [
    { ...ELDER_TREE, turn: 0.6, color: new Color(BLOSSOM_COLORS[0]) },
    { x: -7.5, z: -17, scale: 1.25, turn: 2, color: new Color(LEAF_COLORS[1]) },
    { x: -14, z: 9, scale: 1.3, turn: 1, color: new Color(LEAF_COLORS[4]) },
    { x: 13, z: 6, scale: 1.1, turn: 4, color: new Color(LEAF_COLORS[2]) },
    { x: -13.5, z: 91, scale: 1.05, turn: 3, color: new Color(BLOSSOM_COLORS[0]) },
    { x: 13.5, z: 91, scale: 1.05, turn: 5, color: new Color(BLOSSOM_COLORS[0]) },
  ];
  for (let attempts = 0; placed.length < TREE_COUNT && attempts < 9000; attempts++) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * 158;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const dense = layeredNoise(x * 0.04 + 3, z * 0.04) + 0.5 > random() * 0.95;
    if (!dense || isOpenLand(x, z)) continue;
    const gap = distance < WALKABLE_RADIUS ? 5.6 : 4.6;
    if (placed.some((tree) => Math.hypot(tree.x - x, tree.z - z) < gap * tree.scale)) continue;
    const palette = random() < 0.1 ? BLOSSOM_COLORS : LEAF_COLORS;
    const color = new Color(palette[Math.floor(random() * palette.length)]);
    color.offsetHSL((random() - 0.5) * 0.03, 0, (random() - 0.5) * 0.05);
    placed.push({ x, z, scale: 0.85 + random() * 0.8, turn: random() * Math.PI * 2, color });
  }
  return placed;
}

const SWAY = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 planted = (instanceMatrix * vec4(position, 1.0)).xyz;
#else
  vec3 planted = position;
#endif
  float gust = valueNoise(planted.xz * 0.12 - uTime * vec2(0.42, 0.26)) - 0.4;
  transformed.xz += gust * position.y * 0.035 * uWind;
`;

export function createTrees() {
  const group = new Group();
  const placements = placeTrees();
  const bark = enchant(new MeshLambertMaterial(), {
    vertexPosition: SWAY,
    surface: /* glsl */ `
      float grain = layeredNoise(vec2((vWorld.x + vWorld.z) * 7.0, vWorld.y * 1.4));
      vec3 wood = mix(vec3(0.13, 0.085, 0.055), vec3(0.42, 0.3, 0.2), grain);
      float moss = smoothstep(0.48, 0.7, layeredNoise(vWorld.xz * 2.0 + vWorld.y * 0.8)) * (1.0 - smoothstep(0.6, 3.4, vWorld.y));
      diffuseColor.rgb = mix(wood, vec3(0.15, 0.23, 0.06), moss * 0.8);
    `,
  });
  const foliage = enchant(
    new MeshLambertMaterial({
      map: paintLeaves(),
      alphaTest: 0.42,
      side: DoubleSide,
      vertexColors: true,
    }),
    {
      softNormals: true,
      // Leaves right in front of the camera thin out, so riding past a tree never hides the road.
      surface: /* glsl */ `
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (smoothstep(2.0, 7.0, distance(vWorld, cameraPosition)) < grain) discard;
      `,
      vertexPosition: `${SWAY}
        transformed += normal * sin(uTime * 2.1 + dot(planted, vec3(1.7, 2.3, 1.1))) * 0.022 * uWind;`,
      light: /* glsl */ `
        float through = pow(max(dot(normalize(vWorld - cameraPosition), uSunDirection), 0.0), 3.0);
        outgoingLight += diffuseColor.rgb * uSunColor * through * 0.85;
      `,
    },
  );

  const shapes = Array.from({ length: SHAPES }, (_, i) => createShape(i * 7 + 3));
  const helper = new Object3D();
  const plant = (geometry: BufferGeometry, material: MeshLambertMaterial, trees: Placement[]) => {
    const mesh = new InstancedMesh(geometry, material, trees.length);
    trees.forEach((tree, i) => {
      helper.position.set(tree.x, groundHeight(tree.x, tree.z), tree.z);
      helper.rotation.set(0, tree.turn, 0);
      helper.scale.setScalar(tree.scale);
      helper.updateMatrix();
      mesh.setMatrixAt(i, helper.matrix);
      if (material === foliage) mesh.setColorAt(i, tree.color);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };

  const groves = [...groupByGrove(placements).values()].map((trees, i) => {
    const shape = shapes[i % SHAPES] as TreeShape;
    return {
      x: trees.reduce((sum, tree) => sum + tree.x, 0) / trees.length,
      z: trees.reduce((sum, tree) => sum + tree.z, 0) / trees.length,
      wood: plant(shape.wood, bark, trees),
      leaves: plant(shape.leaves, foliage, trees),
      farLeaves: plant(shape.farLeaves, foliage, trees),
    };
  });
  let detail = 1;
  return {
    group,
    obstacles: placements
      .filter((tree) => Math.hypot(tree.x, tree.z) < WALKABLE_RADIUS + 3)
      .map(({ x, z, scale }) => ({ x, z, radius: 0.42 * scale + 0.25 })),
    setDetail(share: number) {
      detail = share;
    },
    update(viewer: Spot) {
      for (const grove of groves) {
        const distance = distanceBetween(grove, viewer);
        const near = distance < DETAILED_DISTANCE * detail;
        const visible = distance < FARTHEST_DISTANCE * (0.45 + 0.55 * detail);
        grove.wood.visible = visible;
        grove.leaves.visible = near;
        grove.farLeaves.visible = visible && !near;
      }
    },
  };
}

function groupByGrove(placements: readonly Placement[]): Map<string, Placement[]> {
  const groves = new Map<string, Placement[]>();
  for (const tree of placements) {
    const key = `${Math.floor(tree.x / GROVE_SIZE)},${Math.floor(tree.z / GROVE_SIZE)}`;
    const grove = groves.get(key) ?? [];
    grove.push(tree);
    groves.set(key, grove);
  }
  return groves;
}
