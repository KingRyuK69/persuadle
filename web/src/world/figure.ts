import {
  BoxGeometry,
  type BufferGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  SphereGeometry,
  Vector2,
} from "three";
import { enchant } from "./enchant";
import { createBeard, createFaceShell, createHair, createSkull, paintFace } from "./head";
import { loft } from "./loft";
import { mergeParts } from "./mergeParts";
import { createPoseBlend } from "./motion";
import { clamp01, lerp, noise, smoothstep } from "./noise";

export interface Outfit {
  skin: string;
  hair: string;
  tunic: string;
  trousers: string;
  cloak: string;
  trim: string;
  beard?: boolean;
  robe?: boolean;
  longHair?: boolean;
  eyes?: string;
  /** Softer features, longer lashes and a slimmer frame. */
  soft?: boolean;
  /** 0 for young, 1 for old. */
  age?: number;
}

export interface Figure {
  root: Group;
  stone: { value: number };
  hand: Group;
  /** Joints that armour can be fixed to. */
  mounts: {
    head: Group;
    chest: Group;
    arms: readonly { shoulder: Group; elbow: Group; side: number }[];
    legs: readonly { hip: Group; knee: Group; side: number }[];
  };
  animate(motion: Motion, delta: number): void;
}

export interface Motion {
  time: number;
  speed: number;
  airborne: boolean;
  speaking: boolean;
  lean: number;
  /** 0 to 1 through a swing. Below 0 the weapon is still rising, and above 1 it is coming back. */
  swing?: number | undefined;
  riding?: boolean;
  /** Which cut of the three-hit combo this is. */
  combo?: number;
}

export const HIP_HEIGHT = 0.93;
/** Steps per metre, walking and running, so feet land instead of blurring. */
const WALK_STRIDE = 2.1;
const RUN_STRIDE = 1.6;
const SWING_JOIN_SECONDS = 0.1;
const JOIN_SECONDS = 0.2;

type Pose = readonly [raise: number, sweep: number, spread: number, twist: number];
/** Down-cut, back-cut, then a heavy overhead finish. */
const CUTS: readonly [readonly [Pose, Pose], ...(readonly [Pose, Pose])[]] = [
  [
    [-2.5, -0.9, -0.6, 0.6],
    [-0.4, 0.95, 0.35, -0.65],
  ],
  [
    [-1.15, 1.35, 0.2, -0.75],
    [-1.5, -1.15, -0.65, 0.7],
  ],
  [
    [-3.05, 0.1, -0.12, 0.1],
    [-0.25, 0.1, 0.05, -0.1],
  ],
];

function lathe(
  points: readonly (readonly [number, number])[],
  start = 0,
  sweep = Math.PI * 2,
): BufferGeometry {
  return new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)).reverse(), 48, start, sweep);
}

function pleat(
  geometry: BufferGeometry,
  folds: number,
  depth: number,
  top: number,
): BufferGeometry {
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const angle = Math.atan2(x, z);
    const loose = clamp01((top - y) / 0.7);
    const fold = Math.sin(angle * folds + noise(y * 3, 1) * 1.4) * depth * loose;
    position.setXYZ(i, x * (1 + fold), y, z * (1 + fold));
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createFigure(outfit: Outfit): Figure {
  const root = new Group();
  const stone = { value: 0 };
  const sway = { value: 0 };
  const seated = { value: 0 };

  const cloth = (color: string, flowing = false, isSkin = false) =>
    enchant(new MeshLambertMaterial({ color, side: flowing ? DoubleSide : 0 }), {
      uniforms: { uStone: stone, uSway: sway, uSeated: seated },
      vertexHeader: "uniform float uSway;\nuniform float uSeated;",
      vertexPosition: flowing
        ? /* glsl */ `
          float hem = smoothstep(0.62, -0.55, position.y);
          transformed.z -= hem * hem * (uSway * 0.62 + uSeated * 0.55);
          transformed.y += hem * hem * (uSeated * 0.42 + uSway * uSeated * 0.3);
          transformed.xz *= 1.0 + hem * (sin(atan(position.x, position.z) * 9.0 + uTime * 1.6) * 0.07 + uSway * 0.06);
          transformed.x += sin(uTime * 2.3 + position.y * 4.0) * hem * 0.022 * (1.0 + uSway * 2.5);
        `
        : "",
      fragmentHeader: "uniform float uStone;",
      surface: isSkin
        ? "diffuseColor.rgb *= 1.04;"
        : /* glsl */ `
        float weave = layeredNoise(vWorld.xy * 16.0 + vWorld.z * 11.0);
        diffuseColor.rgb *= 0.84 + weave * 0.34;
      `,
      light: /* glsl */ `
        vec3 toEye = normalize(cameraPosition - vWorld);
        vec3 worldNormal = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float rim = pow(1.0 - max(dot(toEye, worldNormal), 0.0), 3.0);
        outgoingLight += (uSunColor * 0.2 + 0.03) * rim * (0.15 + diffuseColor.rgb);
        float crust = valueNoise(vWorld.xy * 3.2 + vWorld.z * 2.4) * 0.45 + valueNoise(vWorld.xy * 11.0) * 0.12;
        crust = crust * 1.55 + 0.02;
        float turned = smoothstep(crust, crust + 0.05, uStone);
        float light = dot(outgoingLight, vec3(0.3, 0.59, 0.11)) / max(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.04);
        vec3 rock = vec3(0.3, 0.305, 0.295) * (0.55 + layeredNoise(vWorld.xy * 7.0 + vWorld.z * 5.0) * 0.9) * min(light, 3.0);
        outgoingLight = mix(outgoingLight, rock, turned);
      `,
      glow: /* glsl */ `
        float seam = smoothstep(0.016, 0.0, abs(uStone - crust)) * step(0.02, uStone);
        outgoingLight += vec3(1.0, 0.5, 0.14) * seam * (0.75 + 0.25 * sin(uTime * 1.9 + vWorld.y * 5.0));
      `,
      hushShare: 0.45,
    });

  const skin = cloth(outfit.skin, false, true);
  const hair = cloth(outfit.hair, true);
  hair.onBeforeCompile = cloth(outfit.hair).onBeforeCompile;
  const tunic = cloth(outfit.tunic);
  const skirt = cloth(outfit.tunic);
  skirt.side = DoubleSide;
  const trousers = cloth(outfit.trousers);
  const cloak = cloth(outfit.cloak, true);
  const trim = cloth(outfit.trim);
  const leather = cloth("#46301f");

  const add = (
    parent: Object3D,
    geometry: BufferGeometry,
    material: MeshLambertMaterial,
    x = 0,
    y = 0,
    z = 0,
  ): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const joint = (parent: Object3D, x: number, y: number, z: number): Group => {
    const group = new Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  };
  const column = (
    points: readonly (readonly [y: number, z: number, width: number, depth: number])[],
    rings = 18,
    sides = 22,
  ) =>
    loft(
      points.map(([y, z, width, height]) => ({ at: [0, y, z] as const, width, height })),
      "y",
      rings,
      sides,
    );

  const isSoft = outfit.soft ?? false;
  const shoulders = isSoft ? 0.158 : 0.186;
  const waist = isSoft ? 0.104 : 0.128;
  const age = outfit.age ?? 0;

  const hips = joint(root, 0, HIP_HEIGHT, 0);
  const chest = joint(hips, 0, 0.1, 0);
  add(
    chest,
    column(
      [
        [-0.14, 0, waist + 0.045, 0.108],
        [-0.05, 0.002, waist + 0.022, 0.096],
        [0.05, 0.004, waist, 0.084],
        [0.16, 0.004, waist + 0.022, 0.097],
        [0.25, isSoft ? 0.012 : 0.006, shoulders - 0.026, isSoft ? 0.118 : 0.112],
        [0.335, -0.002, shoulders + 0.004, 0.1],
        [0.385, -0.01, shoulders - 0.024, 0.077],
        [0.415, -0.013, shoulders - 0.074, 0.066],
        [0.44, -0.014, 0.062, 0.058],
        [0.47, -0.01, 0.05, 0.05],
      ],
      30,
      30,
    ),
    tunic,
  );
  add(
    chest,
    column(
      [
        [-0.062, 0.002, waist + 0.035, 0.106],
        [-0.045, 0.002, waist + 0.036, 0.107],
        [-0.015, 0.003, waist + 0.026, 0.1],
        [-0.004, 0.003, waist + 0.018, 0.094],
      ],
      6,
      30,
    ),
    leather,
  );
  add(chest, new BoxGeometry(0.052, 0.046, 0.012), trim, 0, -0.033, 0.111);
  const seam = [
    [0.4, 0.074],
    [0.33, 0.104],
    [0.24, 0.115],
    [0.14, 0.107],
    [0.04, 0.091],
    [0.0, 0.098],
  ] as const;
  add(
    chest,
    loft(
      seam.map(([y, z]) => ({ at: [0, y, z] as const, width: 0.0065, height: 0.006 })),
      "y",
      18,
      8,
    ),
    trim,
  );
  for (const y of [0.35, 0.27, 0.19, 0.11])
    add(chest, new SphereGeometry(0.0085, 10, 8), trim, 0, y, 0.119 - Math.abs(y - 0.24) * 0.13);
  const hem = outfit.robe ? -0.9 : -0.34;
  const flare = outfit.robe ? 0.3 : 0.205;
  const skirtShape = lathe([
    [waist + 0.03, -0.03],
    [waist + 0.05, -0.1],
    [lerp(waist, flare, 0.62), lerp(-0.1, hem, 0.42)],
    [lerp(waist, flare, 0.86), lerp(-0.1, hem, 0.75)],
    [flare, hem],
  ]);
  add(chest, pleat(skirtShape, 13, 0.075, -0.06), skirt).scale.z = 0.82;
  add(
    chest,
    pleat(
      lathe([
        [flare - 0.006, hem + 0.022],
        [flare + 0.003, hem + 0.002],
      ]),
      13,
      0.075,
      -0.06 + (hem < -0.5 ? 0 : 0),
    ),
    trim,
  ).scale.z = 0.82;

  const neck = joint(chest, 0, 0.44, -0.012);
  add(
    neck,
    column(
      [
        [-0.03, 0, 0.062, 0.06],
        [0.02, 0.004, 0.047, 0.05],
        [0.07, 0.012, 0.045, 0.05],
        [0.11, 0.016, 0.046, 0.052],
      ],
      12,
      22,
    ),
    skin,
  );
  const head = joint(neck, 0, 0.078, 0.014);
  const skull = createSkull();
  add(head, skull, skin);
  const facePaint = paintFace({
    iris: outfit.eyes ?? "#5a3a22",
    brows: outfit.hair,
    lips: isSoft ? "#b4534e" : "#96534a",
    age,
    soft: isSoft,
  });
  const face = new Mesh(
    createFaceShell(skull),
    enchant(
      new MeshLambertMaterial({
        map: facePaint,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      {},
    ),
  );
  head.add(face);
  for (const side of [-1, 1]) {
    const ear = add(head, new SphereGeometry(0.02, 16, 14), skin, side * 0.0725, 0.104, -0.006);
    ear.scale.set(0.36, 1.28, 0.78);
    ear.rotation.y = side * 0.35;
  }
  add(
    head,
    createHair({
      length: outfit.longHair ? "long" : "short",
      seed: outfit.hair.length + Number.parseInt(outfit.skin.slice(1, 5), 16),
      fringe: isSoft ? 1 : -1,
    }),
    hair,
  );
  const beard = outfit.beard ? add(head, createBeard(7), hair) : undefined;

  const capeEnd = outfit.robe ? -0.78 : -0.56;
  const capeShape = lathe(
    [
      [0.07, 0.462],
      [0.125, 0.44],
      [shoulders + 0.012, 0.385],
      [shoulders + 0.028, 0.3],
      [shoulders + 0.03, 0.12],
      [shoulders + 0.05, -0.1],
      [shoulders + 0.08, lerp(-0.1, capeEnd, 0.55)],
      [shoulders + 0.115, capeEnd],
    ],
    Math.PI * 0.42,
    Math.PI * 1.16,
  );
  add(chest, pleat(capeShape, 13, 0.095, 0.34), cloak).scale.z = 0.88;
  add(
    chest,
    column(
      [
        [0.395, -0.01, shoulders - 0.055, 0.092],
        [0.425, -0.012, 0.106, 0.09],
        [0.455, -0.012, 0.078, 0.08],
        [0.485, -0.012, 0.074, 0.076],
        [0.492, -0.012, 0.066, 0.068],
      ],
      10,
      26,
    ),
    cloak,
  );
  add(chest, new SphereGeometry(0.018, 16, 12), trim, 0, 0.425, 0.082).scale.z = 0.6;

  const hand = new Group();
  const arms = [-1, 1].map((side) => {
    const shoulder = joint(chest, side * (shoulders - 0.004), 0.343, -0.006);
    add(
      shoulder,
      column([
        [0.044, 0, 0.02, 0.024],
        [0.03, 0, 0.038, 0.046],
        [-0.01, 0, 0.047, 0.056],
        [-0.06, 0, 0.0475, 0.055],
        [-0.13, 0, 0.042, 0.047],
        [-0.22, 0, 0.037, 0.041],
        [-0.29, 0, 0.034, 0.038],
      ]),
      tunic,
    );
    const elbow = joint(shoulder, 0, -0.27, 0);
    if (outfit.robe)
      add(
        elbow,
        column([
          [0.03, 0, 0.036, 0.04],
          [-0.06, 0, 0.044, 0.05],
          [-0.16, 0.002, 0.062, 0.076],
          [-0.225, 0.004, 0.08, 0.1],
          [-0.226, 0.004, 0.07, 0.09],
        ]),
        tunic,
      );
    else {
      add(
        elbow,
        column([
          [0.03, 0, 0.034, 0.038],
          [-0.04, 0, 0.039, 0.043],
          [-0.13, 0, 0.032, 0.034],
          [-0.2, 0, 0.026, 0.028],
        ]),
        tunic,
      );
      add(
        elbow,
        column(
          [
            [-0.1, 0, 0.041, 0.044],
            [-0.125, 0, 0.039, 0.042],
            [-0.2, 0, 0.033, 0.034],
            [-0.222, 0, 0.036, 0.037],
          ],
          10,
          20,
        ),
        leather,
      );
    }
    add(
      elbow,
      column(
        [
          [-0.19, 0, 0.019, 0.022],
          [-0.235, 0.002, 0.018, 0.028],
          [-0.275, 0.005, 0.0165, 0.037],
          [-0.312, 0.008, 0.0135, 0.036],
          [-0.324, 0.009, 0.008, 0.024],
        ],
        14,
        16,
      ),
      skin,
    );
    for (let finger = 0; finger < 4; finger++) {
      const z = 0.036 - finger * 0.0185;
      const reach = [0.062, 0.071, 0.066, 0.05][finger] ?? 0.06;
      add(
        elbow,
        loft(
          [
            { at: [0, -0.305, z], width: 0.0085, height: 0.0092 },
            { at: [-side * 0.006, -0.305 - reach * 0.5, z + 0.001], width: 0.0078, height: 0.0082 },
            { at: [-side * 0.02, -0.305 - reach * 0.92, z], width: 0.0065, height: 0.0068 },
            { at: [-side * 0.024, -0.305 - reach, z], width: 0.002, height: 0.002 },
          ],
          "y",
          9,
          9,
        ),
        skin,
      );
    }
    add(
      elbow,
      loft(
        [
          { at: [-side * 0.006, -0.252, 0.026], width: 0.011, height: 0.011 },
          { at: [-side * 0.019, -0.282, 0.047], width: 0.009, height: 0.01 },
          { at: [-side * 0.027, -0.312, 0.052], width: 0.0065, height: 0.007 },
          { at: [-side * 0.028, -0.32, 0.052], width: 0.002, height: 0.002 },
        ],
        "y",
        9,
        9,
      ),
      skin,
    );
    if (side < 0) {
      hand.position.set(0.012, -0.31, 0.012);
      elbow.add(hand);
    }
    return { shoulder, elbow, side };
  });

  const legs = [-1, 1].map((side) => {
    const hip = joint(hips, side * 0.082, 0, 0);
    add(
      hip,
      column([
        [0.06, 0, 0.084, 0.098],
        [-0.05, 0.002, 0.086, 0.096],
        [-0.2, 0.004, 0.069, 0.077],
        [-0.35, 0.004, 0.055, 0.06],
        [-0.45, 0.006, 0.05, 0.056],
      ]),
      trousers,
    );
    const knee = joint(hip, 0, -0.43, 0);
    add(
      knee,
      column(
        [
          [0.05, 0.004, 0.05, 0.056],
          [-0.02, 0.004, 0.053, 0.057],
          [-0.03, 0.002, 0.059, 0.064],
          [-0.12, -0.012, 0.06, 0.068],
          [-0.24, -0.008, 0.048, 0.053],
          [-0.36, 0, 0.039, 0.045],
          [-0.42, 0.004, 0.041, 0.05],
        ],
        20,
        22,
      ),
      leather,
    );
    add(
      knee,
      column(
        [
          [-0.018, 0.003, 0.0615, 0.066],
          [-0.052, 0.0, 0.064, 0.069],
        ],
        3,
        22,
      ),
      trim,
    );
    add(
      knee,
      loft(
        [
          { at: [0, -0.435, -0.052], width: 0.026, height: 0.03 },
          { at: [0, -0.43, -0.028], width: 0.039, height: 0.044 },
          { at: [0, -0.432, 0.03], width: 0.042, height: 0.044, wedge: 0.12 },
          { at: [0, -0.448, 0.095], width: 0.046, height: 0.029, wedge: 0.12 },
          { at: [0, -0.456, 0.145], width: 0.036, height: 0.02 },
          { at: [0, -0.46, 0.166], width: 0.012, height: 0.009 },
        ],
        "z",
        18,
        18,
      ),
      leather,
    );
    return { hip, knee, side };
  });

  mergeParts(root, new Set<Object3D>(beard ? [face, beard] : [face]));

  let stride = 0;
  let run = 0;
  let reach = 0;
  const join = createPoseBlend([
    hips,
    chest,
    head,
    ...arms.flatMap(({ shoulder, elbow }) => [shoulder, elbow]),
    ...legs.flatMap(({ hip, knee }) => [hip, knee]),
  ]);

  return {
    root,
    stone,
    hand,
    mounts: { head, chest, arms, legs },
    animate(
      { time, speed: groundSpeed, airborne, speaking, lean, swing, riding = false, combo = 0 },
      delta,
    ) {
      const speed = riding ? 0 : groundSpeed;
      const alive = 1 - clamp01((stone.value - 0.55) / 0.35);
      const follow = 1 - Math.exp(-delta * 10);
      run = lerp(run, clamp01(speed / 8), follow);
      sway.value = lerp(sway.value, clamp01(groundSpeed / 8) + (airborne ? 0.5 : 0), follow * 0.6);
      seated.value = lerp(seated.value, riding ? 1 : 0, follow);
      stride += delta * speed * lerp(WALK_STRIDE, RUN_STRIDE, run);
      const breath = Math.sin(time * 1.7) * alive;
      reach = lerp(reach, Math.min(1, speed / 1.6) * lerp(0.62, 1.02, run), follow);

      hips.position.y = HIP_HEIGHT + Math.abs(Math.sin(stride)) * 0.055 * reach - run * 0.03;
      hips.rotation.x = run * 0.16;
      hips.rotation.y = Math.sin(stride) * 0.11 * reach;
      chest.rotation.set(breath * 0.012 + run * 0.06, -Math.sin(stride) * 0.2 * reach, lean * 0.5);
      chest.scale.setScalar(1 + breath * 0.006);
      const gesture = speaking ? alive : 0;
      head.rotation.x =
        -run * 0.16 + Math.sin(time * 0.6) * 0.03 * alive + gesture * Math.sin(time * 5.1) * 0.045;
      head.rotation.y =
        Math.sin(time * 0.43) * 0.13 * alive * (1 - run) + gesture * Math.sin(time * 2.2) * 0.07;
      head.rotation.z = lean * -0.25 + gesture * Math.sin(time * 1.7) * 0.04;

      for (const { hip, knee, side } of legs) {
        hip.rotation.z = riding ? side * 0.86 : 0;
        if (riding) {
          hip.rotation.x = -0.92;
          knee.rotation.x = 1.15;
          continue;
        }
        const phase = stride + (side > 0 ? 0 : Math.PI);
        hip.rotation.x = airborne ? (side > 0 ? -0.75 : 0.25) : -Math.sin(phase) * 0.92 * reach;
        knee.rotation.x = airborne
          ? 0.95
          : Math.max(0, Math.cos(phase)) * 1.35 * reach + run * 0.12;
      }
      for (const { shoulder, elbow, side } of arms) {
        if (side < 0 && swing !== undefined) {
          const cut = Math.sin(clamp01(swing * 1.35) * Math.PI * 0.5);
          const resting = swing < 0 ? smoothstep(0, 1, -swing) : smoothstep(1, 2, swing);
          const [from, to] = CUTS[combo % CUTS.length] ?? CUTS[0];
          shoulder.rotation.set(
            lerp(lerp(from[0], to[0], cut), 0, resting),
            lerp(lerp(from[1], to[1], cut), 0, resting),
            lerp(lerp(from[2], to[2], cut), -0.15, resting),
          );
          elbow.rotation.x = lerp(-0.9, -0.1, cut);
          chest.rotation.y = lerp(from[3], to[3], cut) * (1 - resting);
          chest.rotation.x += lerp(-0.1, combo === 2 ? 0.45 : 0.14, cut) * (1 - resting);
          continue;
        }
        if (riding) {
          shoulder.rotation.set(
            -0.72 + Math.sin(time * 9) * 0.05 * clamp01(groundSpeed / 8),
            0,
            side * 0.1,
          );
          elbow.rotation.x = -0.62;
          continue;
        }
        shoulder.rotation.y = 0;
        const phase = stride + (side > 0 ? Math.PI : 0);
        const talk = gesture * (Math.sin(time * 2.6 + side) * 0.17 + 0.3) * (side > 0 ? 1 : 0.35);
        shoulder.rotation.x = airborne ? -0.5 : -Math.sin(phase) * 0.85 * reach - talk;
        shoulder.rotation.z = side * (0.15 + run * 0.06 + (airborne ? 0.55 : 0) + breath * 0.012);
        elbow.rotation.x = -0.18 - run * 1.05 - talk * 1.7;
      }
      const isSwinging = swing !== undefined;
      join(
        `${airborne} ${riding} ${isSwinging && combo}`,
        isSwinging ? SWING_JOIN_SECONDS : JOIN_SECONDS,
        delta,
      );
      const open =
        gesture * (0.35 + 0.65 * Math.abs(Math.sin(time * 9.5) * Math.sin(time * 6.1 + 1)));
      if (beard) beard.position.y = -open * 0.006;
      const blink = Math.sin(time * 0.9) > 0.993 || Math.sin(time * 1.37 + 2) > 0.996;
      facePaint.offset.set(blink ? 0.5 : 0, open > 0.45 ? 0.5 : 0);
    },
  };
}
