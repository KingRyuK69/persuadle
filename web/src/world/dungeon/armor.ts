import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { enchant } from "../enchant";
import type { Figure } from "../figure";
import { loft } from "../loft";
import { seededRandom } from "../noise";

export interface ArmorStyle {
  metal: string;
  glow: string;
  /** Broken spikes around the helm, for someone who once ruled. */
  crowned: boolean;
}

const lathe = (points: readonly (readonly [number, number])[], sides = 22): BufferGeometry =>
  new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)).reverse(), sides);

function merge(parts: readonly BufferGeometry[]): BufferGeometry {
  return mergeGeometries(
    parts.map((part) => {
      const plain = part.index ? part.toNonIndexed() : part;
      plain.deleteAttribute("uv");
      return plain;
    }),
  );
}

export function createMetal(color: string): MeshStandardMaterial {
  return enchant(
    new MeshStandardMaterial({ color, roughness: 0.46, metalness: 0.35, side: DoubleSide }),
    {
      surface: /* glsl */ `
        float wear = layeredNoise(vWorld.xy * 5.0 + vWorld.z * 4.0);
        float scratch = smoothstep(0.62, 0.7, layeredNoise(vec2(vWorld.x + vWorld.z, vWorld.y * 0.25) * 22.0));
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.55 + wear * 0.8), vec3(0.2, 0.09, 0.04), smoothstep(0.6, 0.85, wear) * 0.5);
        diffuseColor.rgb += scratch * 0.07;
      `,
      light: /* glsl */ `
        vec3 worldNormal = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float rim = pow(1.0 - max(dot(normalize(cameraPosition - vWorld), worldNormal), 0.0), 3.0);
        outgoingLight += vec3(0.5, 0.42, 0.36) * rim * 0.45;
      `,
      hushShare: 0,
    },
  );
}

function helm(crowned: boolean): BufferGeometry {
  const shell = lathe([
    [0.002, 0.262],
    [0.05, 0.252],
    [0.092, 0.216],
    [0.117, 0.155],
    [0.124, 0.09],
    [0.121, 0.02],
    [0.108, -0.04],
    [0.13, -0.065],
  ]).scale(1, 1, 1.12);
  const brow = new BoxGeometry(0.02, 0.2, 0.03).rotateX(-0.12).translate(0, 0.16, 0.127);
  const cheeks = [-1, 1].map((side) =>
    new BoxGeometry(0.016, 0.12, 0.09).rotateY(side * 0.5).translate(side * 0.092, 0.02, 0.09),
  );
  const random = seededRandom(9);
  const spikes = Array.from({ length: crowned ? 9 : 0 }, (_, i) => {
    const angle = (i / 9) * Math.PI * 2 + 0.2;
    const height = 0.13 + random() * 0.15;
    return new ConeGeometry(0.021, height, 5)
      .translate(0, height / 2, 0)
      .rotateX(0.24)
      .rotateY(angle)
      .translate(Math.sin(angle) * 0.108, 0.188, Math.cos(angle) * 0.12);
  });
  return merge([shell, brow, ...cheeks, ...spikes]);
}

function breastplate(): BufferGeometry {
  const plate = loft(
    (
      [
        [-0.05, 0.004, 0.158, 0.128],
        [0.05, 0.008, 0.15, 0.12],
        [0.16, 0.012, 0.176, 0.138],
        [0.27, 0.012, 0.196, 0.15],
        [0.36, 0.002, 0.19, 0.128],
        [0.415, -0.008, 0.13, 0.1],
      ] as const
    ).map(([y, z, width, height]) => ({ at: [0, y, z] as const, width, height })),
    "y",
    16,
    24,
  );
  const ridge = new BoxGeometry(0.016, 0.34, 0.03).rotateX(0.04).translate(0, 0.2, 0.152);
  const collar = lathe([
    [0.088, 0.5],
    [0.092, 0.45],
    [0.135, 0.4],
  ]);
  const skirt = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 9) * Math.PI * 2;
    return new BoxGeometry(0.128, 0.26, 0.012)
      .translate(0, -0.13, 0)
      .rotateX(-0.3)
      .translate(0, -0.03, 0.165)
      .rotateY(angle);
  });
  return merge([plate, ridge, collar, ...skirt]);
}

function pauldron(side: number): BufferGeometry {
  const layers = [0, 1, 2].map((layer) =>
    new SphereGeometry(0.108 - layer * 0.013, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)
      .scale(1.05, 0.72, 1.1)
      .rotateZ(-side * 0.42)
      .translate(side * (0.022 + layer * 0.012), 0.03 - layer * 0.052, 0),
  );
  const spike = new ConeGeometry(0.02, 0.12, 5).rotateZ(-side * 0.9).translate(side * 0.1, 0.11, 0);
  return merge([...layers, spike]);
}

const sleeve = (top: number, bottom: number, from: number, to: number): BufferGeometry =>
  merge([
    new CylinderGeometry(top, bottom, from - to, 12, 1, true).translate(0, (from + to) / 2, 0),
    new TorusGeometry(top, 0.008, 6, 16).rotateX(Math.PI / 2).translate(0, from, 0),
  ]);

/** Covers a figure in plate. Each joint gets one mesh, so a whole knight stays cheap to draw. */
export function dressInArmor(figure: Figure, { metal, glow, crowned }: ArmorStyle): void {
  const material = createMetal(metal);
  const wear = (joint: Object3D, geometry: BufferGeometry) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    joint.add(mesh);
  };
  const { head, chest, arms, legs } = figure.mounts;
  for (const hidden of head.children) hidden.visible = false;
  wear(head, helm(crowned));
  wear(chest, breastplate());
  for (const { shoulder, elbow, side } of arms) {
    wear(shoulder, pauldron(side));
    wear(elbow, sleeve(0.052, 0.042, 0.0, -0.21));
  }
  for (const { hip, knee } of legs) {
    wear(hip, sleeve(0.094, 0.074, -0.08, -0.36));
    wear(knee, sleeve(0.068, 0.054, 0.02, -0.36));
  }
  const slit = new Mesh(
    new TorusGeometry(0.128, 0.0065, 6, 20, 1.5)
      .rotateX(Math.PI / 2)
      .rotateY(-Math.PI / 2 + 0.75)
      .scale(1, 1, 1.12)
      .translate(0, 0.098, 0),
    new MeshBasicMaterial({ color: glow }),
  );
  head.add(slit);
}

export function createHood(color: string): Mesh {
  const shell = new SphereGeometry(0.15, 24, 18, Math.PI * 0.86, Math.PI * 1.28, 0, Math.PI * 0.86)
    .scale(0.92, 1.2, 1.05)
    .translate(0, 0.11, -0.012);
  const material = enchant(new MeshStandardMaterial({ color, roughness: 1, side: DoubleSide }), {
    surface: "diffuseColor.rgb *= 0.6 + layeredNoise(vWorld.xy * 12.0 + vWorld.z * 9.0) * 0.7;",
    hushShare: 0,
  });
  const mesh = new Mesh(shell, material);
  mesh.castShadow = true;
  return mesh;
}

export function createGreatsword(length: number, width: number, glow: string): Group {
  const steel = createMetal("#7d8792");
  const blade = merge([
    new CylinderGeometry(width * 0.5, width * 0.5, length, 4)
      .scale(1, 1, 0.2)
      .translate(0, length / 2 + 0.12, 0),
    new ConeGeometry(width * 0.5, width * 2.4, 4)
      .scale(1, 1, 0.2)
      .translate(0, length + 0.12 + width * 1.2, 0),
    new BoxGeometry(width * 3.6, 0.035, 0.045).translate(0, 0.11, 0),
    new CylinderGeometry(0.018, 0.018, 0.3, 8).translate(0, -0.04, 0),
    new SphereGeometry(0.036, 10, 8).translate(0, -0.2, 0),
  ]);
  const root = new Group();
  const mesh = new Mesh(blade, steel);
  mesh.castShadow = true;
  const groove = new Mesh(
    new BoxGeometry(width * 0.1, length * 0.8, width * 0.24).translate(0, length * 0.5 + 0.12, 0),
    new MeshBasicMaterial({ color: glow }),
  );
  root.add(mesh, groove);
  root.rotation.x = Math.PI / 2 - 0.12;
  return root;
}
