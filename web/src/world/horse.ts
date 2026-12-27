import {
  type BufferGeometry,
  ConeGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { enchant } from "./enchant";
import { loft, type Slice } from "./loft";
import { createPoseBlend } from "./motion";
import { clamp01, lerp } from "./noise";

const SIZE = 1.12;
const THIGH = 0.52;
export const SADDLE_HEIGHT = 1.52 * SIZE;

export interface Horse {
  root: Group;
  /** How far its back is above or below where it stands, for whoever is riding. */
  readonly rise: number;
  animate(speed: number, time: number, delta: number, airborne: boolean): void;
}

const BODY: readonly Slice[] = [
  { at: [0, 1.27, -0.93], width: 0.09, height: 0.13 },
  { at: [0, 1.25, -0.8], width: 0.27, height: 0.29 },
  { at: [0, 1.23, -0.56], width: 0.325, height: 0.345, wedge: 0.06 },
  { at: [0, 1.17, -0.22], width: 0.285, height: 0.31 },
  { at: [0, 1.13, 0.14], width: 0.3, height: 0.33, wedge: 0.05 },
  { at: [0, 1.17, 0.46], width: 0.285, height: 0.36, wedge: 0.16 },
  { at: [0, 1.24, 0.68], width: 0.215, height: 0.31, wedge: 0.2 },
  { at: [0, 1.3, 0.8], width: 0.09, height: 0.17 },
];
const NECK: readonly Slice[] = [
  { at: [0, -0.16, -0.05], width: 0.2, height: 0.31 },
  { at: [0, 0.1, 0.05], width: 0.155, height: 0.245 },
  { at: [0, 0.36, 0.16], width: 0.118, height: 0.178 },
  { at: [0, 0.6, 0.235], width: 0.1, height: 0.14 },
  { at: [0, 0.74, 0.25], width: 0.085, height: 0.1 },
];
const HEAD: readonly Slice[] = [
  { at: [0, 0.02, -0.12], width: 0.06, height: 0.07 },
  { at: [0, 0.0, -0.05], width: 0.108, height: 0.142 },
  { at: [0, -0.02, 0.08], width: 0.108, height: 0.148, wedge: 0.12 },
  { at: [0, -0.035, 0.24], width: 0.078, height: 0.105, wedge: 0.1 },
  { at: [0, -0.05, 0.39], width: 0.066, height: 0.08 },
  { at: [0, -0.06, 0.47], width: 0.068, height: 0.076 },
  { at: [0, -0.065, 0.515], width: 0.04, height: 0.046 },
];

function legSlices(points: readonly (readonly [number, number, number, number])[]): Slice[] {
  return points.map(([y, z, width, height]) => ({ at: [0, y, z] as const, width, height }));
}

const FRONT_THIGH = legSlices([
  [0.16, 0, 0.115, 0.15],
  [0, 0.01, 0.112, 0.14],
  [-0.2, 0.005, 0.082, 0.098],
  [-0.42, 0, 0.058, 0.066],
  [-THIGH - 0.04, 0.004, 0.057, 0.062],
]);
const HIND_THIGH = legSlices([
  [0.2, 0.02, 0.135, 0.22],
  [0, 0.03, 0.142, 0.21],
  [-0.18, 0.02, 0.108, 0.148],
  [-0.36, -0.03, 0.068, 0.084],
  [-THIGH - 0.04, -0.055, 0.055, 0.068],
]);
const SHIN = legSlices([
  [0.04, 0, 0.055, 0.062],
  [-0.08, 0, 0.044, 0.05],
  [-0.3, 0, 0.036, 0.042],
  [-0.41, 0.006, 0.047, 0.052],
  [-0.47, 0.03, 0.04, 0.046],
]);
const HOOF = legSlices([
  [-0.455, 0.034, 0.045, 0.052],
  [-0.5, 0.045, 0.056, 0.066],
  [-0.565, 0.058, 0.066, 0.08],
]);

/** A row of overlapping locks that hang and stream like hair. */
function locks(
  count: number,
  place: (share: number) => {
    at: readonly [number, number, number];
    length: number;
    lean: number;
    side: number;
  },
): BufferGeometry {
  return mergeGeometries(
    Array.from({ length: count }, (_, i) => {
      const { at, length, lean, side } = place(i / (count - 1));
      const lock = loft(
        [
          { at: [0, 0, 0], width: 0.03, height: 0.052 },
          { at: [side * 0.45, -length * 0.35, lean * 0.4], width: 0.036, height: 0.062 },
          { at: [side * 0.85, -length * 0.75, lean * 0.85], width: 0.023, height: 0.042 },
          { at: [side, -length, lean], width: 0.003, height: 0.006 },
        ],
        "y",
        7,
        7,
      );
      return lock.translate(...at);
    }),
  );
}

export function createHorse(): Horse {
  const root = new Group();
  const inner = new Group();
  inner.scale.setScalar(SIZE);
  root.add(inner);
  const material = (color: string, extra = "") =>
    enchant(new MeshLambertMaterial({ color }), {
      vertexHeader: "varying vec3 vCoat;",
      vertexPosition: "vCoat = position;",
      fragmentHeader: "varying vec3 vCoat;",
      surface: `diffuseColor.rgb *= 0.9 + layeredNoise(vCoat.zy * 5.0 + vCoat.x * 3.0) * 0.2;\n${extra}`,
      light: /* glsl */ `
        vec3 worldNormal = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec3 toEye = normalize(cameraPosition - vWorld);
        float sheen = pow(max(dot(worldNormal, normalize(toEye + uSunDirection)), 0.0), 22.0);
        outgoingLight += uSunColor * sheen * 0.16;
        outgoingLight += (uSunColor * 0.16 + 0.02) * pow(1.0 - max(dot(toEye, worldNormal), 0.0), 3.0) * (0.15 + diffuseColor.rgb);
      `,
    });
  const coat = material(
    "#8a4b27",
    "diffuseColor.rgb *= mix(0.72, 1.06, smoothstep(0.8, 1.35, vCoat.y));",
  );
  const limb = material("#7c4323");
  const lower = material("#2c1c16");
  const hair = material("#241712");
  const hoof = material("#1f1815");
  const white = material("#f1e7d8");
  const leather = material("#5a3019");
  const cloth = material("#1f5a74");
  const gold = material("#e0a83c");

  const add = (
    parent: Object3D,
    geometry: BufferGeometry,
    skin: MeshLambertMaterial,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const mesh = new Mesh(geometry, skin);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const joint = (parent: Object3D, x: number, y: number, z: number) => {
    const group = new Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  };

  const body = joint(inner, 0, 0, 0);
  add(body, loft(BODY, "z", 30, 22), coat);
  const blanket = BODY.slice(3, 6).map((slice) => ({
    ...slice,
    at: [0, slice.at[1] + 0.02, slice.at[2] * 0.82 + 0.0] as const,
    width: slice.width + 0.022,
    height: slice.height + 0.006,
  }));
  add(body, loft(blanket, "z", 12, 22), cloth);
  add(
    body,
    loft(
      [
        { at: [0, 1.5, -0.24], width: 0.1, height: 0.075 },
        { at: [0, 1.475, -0.1], width: 0.185, height: 0.05 },
        { at: [0, 1.465, 0.08], width: 0.165, height: 0.045 },
        { at: [0, 1.52, 0.23], width: 0.07, height: 0.075 },
      ],
      "z",
      12,
      16,
    ),
    leather,
  );
  for (const side of [-1, 1]) {
    add(
      body,
      loft(
        [
          { at: [side * 0.29, 1.4, 0.02], width: 0.012, height: 0.1 },
          { at: [side * 0.325, 1.2, 0.03], width: 0.012, height: 0.085 },
          { at: [side * 0.32, 1.02, 0.04], width: 0.01, height: 0.04 },
        ],
        "y",
        6,
        8,
      ),
      leather,
    );
    add(body, new TorusGeometry(0.055, 0.012, 8, 18), gold, side * 0.33, 0.93, 0.05).rotation.y =
      Math.PI / 2;
  }
  add(body, new TorusGeometry(0.31, 0.017, 8, 32), leather, 0, 1.13, 0.17).scale.set(1, 1.09, 1);

  const neck = joint(body, 0, 1.3, 0.6);
  add(neck, loft(NECK, "y", 16, 18), coat);
  add(
    neck,
    locks(13, (share) => ({
      at: [0.02, lerp(0.04, 0.8, share), lerp(-0.17, 0.16, share)],
      length: lerp(0.24, 0.17, share),
      lean: -0.05,
      side: 0.13,
    })),
    hair,
  );
  const head = joint(neck, 0, 0.73, 0.25);
  add(head, loft(HEAD, "z", 22, 18), coat);
  add(
    head,
    loft(
      [
        { at: [0, 0.112, 0.02], width: 0.02, height: 0.014 },
        { at: [0, 0.088, 0.18], width: 0.031, height: 0.014 },
        { at: [0, 0.045, 0.36], width: 0.02, height: 0.012 },
      ],
      "z",
      8,
      10,
    ),
    white,
  );
  add(
    head,
    locks(5, (share) => ({
      at: [lerp(-0.035, 0.035, share), 0.14, -0.02],
      length: 0.17,
      lean: 0.12,
      side: lerp(-0.03, 0.03, share),
    })),
    hair,
  );
  for (const side of [-1, 1]) {
    const ear = add(head, new ConeGeometry(0.036, 0.15, 10), coat, side * 0.062, 0.19, -0.07);
    ear.scale.z = 0.6;
    ear.rotation.set(0.12, 0, -side * 0.18);
    add(head, new SphereGeometry(0.026, 14, 12), hoof, side * 0.098, 0.045, 0.085).scale.set(
      0.6,
      1,
      1.15,
    );
    add(head, new SphereGeometry(0.0065, 8, 6), white, side * 0.114, 0.056, 0.093);
    add(head, new SphereGeometry(0.012, 8, 6), hoof, side * 0.05, -0.035, 0.485);
    add(
      head,
      loft(
        [
          { at: [side * 0.112, 0.02, -0.02], width: 0.007, height: 0.012 },
          { at: [side * 0.085, -0.03, 0.26], width: 0.007, height: 0.012 },
        ],
        "z",
        3,
        6,
      ),
      leather,
    );
  }
  add(head, new TorusGeometry(0.088, 0.011, 8, 22), leather, 0, -0.035, 0.27).scale.set(
    0.96,
    1.22,
    1,
  );

  const tail = joint(body, 0, 1.4, -0.9);
  add(
    tail,
    locks(11, (share) => ({
      at: [lerp(-0.045, 0.045, share), 0, 0],
      length: 0.72 + Math.sin(share * Math.PI) * 0.2,
      lean: -0.2 - Math.sin(share * Math.PI) * 0.06,
      side: lerp(-0.09, 0.09, share),
    })),
    hair,
  );

  const legs = [
    { x: -0.155, z: 0.5, phase: 0, isFront: true },
    { x: 0.155, z: 0.5, phase: 0.9, isFront: true },
    { x: -0.17, z: -0.62, phase: 3.0, isFront: false },
    { x: 0.17, z: -0.62, phase: 3.7, isFront: false },
  ].map(({ x, z, phase, isFront }) => {
    const hip = joint(body, x, 1.1, z);
    add(hip, loft(isFront ? FRONT_THIGH : HIND_THIGH, "y", 14, 14), limb);
    const knee = joint(hip, 0, -THIGH, isFront ? 0 : -0.055);
    add(knee, loft(SHIN, "y", 14, 12), lower);
    add(knee, loft(HOOF, "y", 5, 14), hoof);
    return { hip, knee, phase, isFront };
  });

  let stride = 0;
  let gallop = 0;
  let bob = 0;
  const join = createPoseBlend([body, neck, head, ...legs.flatMap(({ hip, knee }) => [hip, knee])]);
  return {
    root,
    get rise() {
      return body.position.y * SIZE;
    },
    animate(speed, time, delta, airborne) {
      gallop = lerp(gallop, clamp01((speed - 5) / 11), 1 - Math.exp(-delta * 5));
      const step = delta * (4.2 * clamp01(speed) + speed * 0.62);
      stride += step;
      bob += step * lerp(2, 1, gallop);
      const reach = Math.min(1, speed / 3.5) * lerp(0.42, 1, gallop);
      const idle = 1 - Math.min(1, speed / 2);
      body.position.y =
        Math.sin(bob + 0.4) * lerp(0.022, 0.085, gallop) * Math.min(1, speed) +
        Math.sin(time * 1.4) * 0.006 * idle;
      body.rotation.x = Math.sin(stride - 0.7) * 0.085 * gallop - (airborne ? 0.16 : 0);
      neck.rotation.x =
        lerp(0.1, 0.52, gallop) +
        Math.sin(stride + 1.9) * 0.12 * gallop +
        Math.sin(time * 0.7) * 0.04 * idle;
      head.rotation.x =
        lerp(0.42, 0.18, gallop) -
        Math.sin(stride + 1.9) * 0.07 * gallop +
        Math.max(0, Math.sin(time * 0.31)) * 0.12 * idle;
      head.rotation.y = Math.sin(time * 0.47) * 0.12 * idle;
      tail.rotation.x = 0.1 + gallop * 1.0 + Math.sin(stride) * 0.13 * reach;
      tail.rotation.z = Math.sin(time * 1.7) * 0.12 * (idle + 0.3);
      for (const { hip, knee, phase, isFront } of legs) {
        const trot = isFront === hip.position.x < 0 ? 0 : Math.PI;
        const swing = stride + lerp(trot, phase, gallop);
        if (airborne) {
          hip.rotation.x = isFront ? -0.85 : 0.72;
          knee.rotation.x = isFront ? 1.45 : 0.5;
          continue;
        }
        hip.rotation.x = Math.sin(swing) * 0.72 * reach + (isFront ? -0.02 : 0.05);
        const lifted = Math.max(0, Math.cos(swing));
        knee.rotation.x = lifted * (isFront ? 1.5 : 1.05) * reach + (isFront ? 0 : -0.06);
      }
      join(String(airborne), 0.2, delta);
    },
  };
}
