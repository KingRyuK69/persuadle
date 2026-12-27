import { BufferAttribute, BufferGeometry, CanvasTexture, SRGBColorSpace } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loft, type Slice } from "./loft";
import { clamp01, lerp, seededRandom, smoothstep } from "./noise";

/** The head stands on its chin: y runs from 0 at the chin to CROWN, and z faces forward. */
export const CROWN = 0.228;
const FACE_HALF_WIDTH = 0.088;
const FRAME = 512;

const SKULL: readonly Slice[] = [
  { at: [0, 0, 0.056], width: 0.016, height: 0.014 },
  { at: [0, 0.014, 0.043], width: 0.034, height: 0.038 },
  { at: [0, 0.042, 0.022], width: 0.0535, height: 0.066 },
  { at: [0, 0.08, 0.008], width: 0.0665, height: 0.083 },
  { at: [0, 0.118, 0.002], width: 0.0725, height: 0.0905 },
  { at: [0, 0.155, -0.002], width: 0.0745, height: 0.0935 },
  { at: [0, 0.19, -0.005], width: 0.067, height: 0.083 },
  { at: [0, 0.215, -0.007], width: 0.045, height: 0.056 },
  { at: [0, CROWN, -0.008], width: 0.01, height: 0.013 },
];

const bump = (distance: number, spread: number) => Math.exp(-((distance / spread) ** 2));

function features(x: number, y: number): number {
  const side = Math.abs(x);
  return (
    0.0165 * bump(x, 0.0088) * bump(y - 0.0835, 0.0115) +
    0.0085 * bump(x, 0.0068) * bump(y - 0.107, 0.021) +
    0.0036 * bump(side - 0.0105, 0.0052) * bump(y - 0.078, 0.0065) -
    0.0062 * bump(side - 0.031, 0.0165) * bump(y - 0.1125, 0.0125) +
    0.0026 * bump(side - 0.03, 0.02) * bump(y - 0.131, 0.0085) +
    0.0021 * bump(side - 0.04, 0.016) * bump(y - 0.088, 0.016) +
    0.0046 * bump(x, 0.0155) * bump(y - 0.0535, 0.0045) +
    0.005 * bump(x, 0.0135) * bump(y - 0.0445, 0.0055) -
    0.0026 * bump(x, 0.02) * bump(y - 0.0487, 0.0022) +
    0.0028 * bump(x, 0.014) * bump(y - 0.018, 0.012)
  );
}

export function createSkull(): BufferGeometry {
  const geometry = loft(SKULL, "y", 64, 56);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const front = smoothstep(0.012, 0.055, z);
    position.setZ(i, z + features(x, y) * front);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The front of the skull, a hair's breadth larger, carrying the painted eyes, brows and lips. */
export function createFaceShell(skull: BufferGeometry): BufferGeometry {
  const position = skull.getAttribute("position");
  const normal = skull.getAttribute("normal");
  const uv = new Float32Array(position.count * 2);
  const grown = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = clamp01(position.getX(i) / (FACE_HALF_WIDTH * 2) + 0.5) * 0.5;
    uv[i * 2 + 1] = clamp01(position.getY(i) / CROWN) * 0.5;
    for (let axis = 0; axis < 3; axis++)
      grown[i * 3 + axis] = position.getComponent(i, axis) + normal.getComponent(i, axis) * 0.0007;
  }
  const index = skull.getIndex();
  const kept: number[] = [];
  for (let i = 0; index && i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (corners.every((corner) => position.getZ(corner) > 0.02)) kept.push(...corners);
  }
  const shell = new BufferGeometry();
  shell.setAttribute("position", new BufferAttribute(grown, 3));
  shell.setAttribute("normal", normal.clone());
  shell.setAttribute("uv", new BufferAttribute(uv, 2));
  shell.setIndex(kept);
  return shell;
}

export interface FacePaint {
  iris: string;
  brows: string;
  lips: string;
  /** 0 for young, 1 for deep lines. */
  age: number;
  soft: boolean;
}

/** Four pictures of one face: eyes open or shut, mouth shut or open. Offsets of 0.5 pick between them. */
export function paintFace(paint: FacePaint): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = FRAME * 2;
  canvas.height = FRAME * 2;
  const brush = canvas.getContext("2d");
  if (!brush) throw new Error("This browser cannot draw textures");
  const px = (x: number) => (x / (FACE_HALF_WIDTH * 2) + 0.5) * FRAME;
  const py = (y: number) => (1 - y / CROWN) * FRAME;
  for (const [column, isShut] of [
    [0, false],
    [1, true],
  ] as const) {
    for (const [row, isTalking] of [
      [1, false],
      [0, true],
    ] as const) {
      brush.save();
      brush.translate(column * FRAME, row * FRAME);
      for (const side of [-1, 1])
        paintEyeArea(brush, px(side * 0.0315), py(0.111), side, isShut, paint);
      paintMouth(brush, px(0), py(0.0487), isTalking, paint);
      if (paint.age > 0) paintLines(brush, px, py, paint.age);
      brush.restore();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function paintEyeArea(
  brush: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  isShut: boolean,
  { iris, brows, soft, age }: FacePaint,
): void {
  brush.save();
  brush.translate(x, y);
  brush.scale(side, 1);
  const open = soft ? 1.12 : 0.94;
  const glow = brush.createRadialGradient(4, 2, 8, 4, 2, 62);
  glow.addColorStop(0, "rgb(90 42 34 / 0.3)");
  glow.addColorStop(1, "rgb(90 42 34 / 0)");
  brush.fillStyle = glow;
  brush.fillRect(-64, -48, 134, 96);
  brush.lineCap = "round";
  brush.lineJoin = "round";
  if (isShut) {
    brush.strokeStyle = "#24161a";
    brush.lineWidth = 6;
    brush.stroke(new Path2D("M-44 4C-22 18 20 19 50 -2"));
  } else {
    brush.save();
    brush.scale(1, open);
    const white = new Path2D(
      "M-45 8C-34 -14 -8 -27 16 -23C36 -19 48 -8 53 -2C42 14 20 24 -4 23C-24 22 -38 16 -45 8Z",
    );
    brush.fillStyle = "#f6efe9";
    brush.fill(white);
    brush.save();
    brush.clip(white);
    const depth = brush.createLinearGradient(0, -28, 0, 26);
    depth.addColorStop(0, "#1a1016");
    depth.addColorStop(0.35, iris);
    depth.addColorStop(1, `color-mix(in srgb, ${iris} 58%, white)`);
    brush.fillStyle = depth;
    brush.beginPath();
    brush.ellipse(4, -1, 23, 25, 0, 0, Math.PI * 2);
    brush.fill();
    brush.strokeStyle = "rgb(20 10 16 / 0.75)";
    brush.lineWidth = 3;
    brush.stroke();
    brush.fillStyle = "#0d080c";
    brush.beginPath();
    brush.ellipse(4, -2, 9.5, 11, 0, 0, Math.PI * 2);
    brush.fill();
    brush.fillStyle = "rgb(30 16 22 / 0.42)";
    brush.fillRect(-60, -34, 130, 21);
    brush.restore();
    brush.fillStyle = "#ffffff";
    brush.beginPath();
    brush.ellipse(13, -11, 6.5, 7.5, 0, 0, Math.PI * 2);
    brush.ellipse(-6, 10, 3, 3.5, 0, 0, Math.PI * 2);
    brush.fill();
    brush.strokeStyle = "#1d1116";
    brush.lineWidth = soft ? 8 : 6;
    brush.stroke(new Path2D("M-47 9C-36 -16 -8 -29 17 -25C37 -21 49 -10 57 -5"));
    brush.lineWidth = 2;
    brush.stroke(new Path2D("M-34 17C-18 26 20 26 47 5"));
    brush.lineWidth = 2.5;
    brush.strokeStyle = "rgb(70 34 30 / 0.6)";
    brush.stroke(new Path2D("M-34 -22C-16 -39 18 -40 44 -24"));
    if (soft) {
      brush.strokeStyle = "#1d1116";
      brush.lineWidth = 4;
      brush.stroke(new Path2D("M50 -9L63 -17M41 -16L52 -27"));
    }
    brush.restore();
  }
  brush.strokeStyle = brows;
  brush.lineWidth = soft ? 8 : 12;
  brush.stroke(new Path2D("M-38 -53C-18 -64 16 -67 40 -58"));
  brush.lineWidth = soft ? 4 : 7;
  brush.stroke(new Path2D("M38 -59C48 -56 54 -52 60 -46"));
  if (age > 0.4) {
    brush.strokeStyle = `rgb(80 40 30 / ${age * 0.4})`;
    brush.lineWidth = 3;
    brush.stroke(new Path2D("M-30 30C-12 42 16 42 34 32M62 2L76 -4M62 8L77 9"));
  }
  brush.restore();
}

function paintMouth(
  brush: CanvasRenderingContext2D,
  x: number,
  y: number,
  isTalking: boolean,
  { lips, soft }: FacePaint,
): void {
  brush.save();
  brush.translate(x, y);
  brush.globalAlpha = soft ? 0.85 : 0.6;
  brush.fillStyle = lips;
  const drop = isTalking ? 15 : 0;
  brush.fill(
    new Path2D(
      `M-42 0C-26 -9 -12 -15 0 -11C12 -15 26 -9 42 0C26 ${4 + drop} 14 ${15 + drop} 0 ${15 + drop}C-14 ${15 + drop} -26 ${4 + drop} -42 0Z`,
    ),
  );
  brush.globalAlpha = 1;
  if (isTalking) {
    brush.fillStyle = "#3a1216";
    brush.fill(new Path2D("M-31 -1C-14 -5 14 -5 31 -1C20 15 10 18 0 18C-10 18 -20 15 -31 -1Z"));
    brush.fillStyle = "#f1e6df";
    brush.fill(new Path2D("M-22 -2C-10 -5 10 -5 22 -2C14 3 -14 3 -22 -2Z"));
  } else {
    brush.strokeStyle = "rgb(74 26 26 / 0.85)";
    brush.lineWidth = 3.5;
    brush.lineCap = "round";
    brush.stroke(new Path2D("M-43 0C-22 4 -9 -1 0 2C9 -1 22 4 43 -1"));
  }
  brush.restore();
}

function paintLines(
  brush: CanvasRenderingContext2D,
  px: (x: number) => number,
  py: (y: number) => number,
  age: number,
): void {
  brush.strokeStyle = `rgb(84 44 34 / ${0.36 * age})`;
  brush.lineWidth = 3.5;
  brush.lineCap = "round";
  brush.beginPath();
  for (const side of [-1, 1]) {
    brush.moveTo(px(side * 0.016), py(0.079));
    brush.quadraticCurveTo(px(side * 0.03), py(0.066), px(side * 0.031), py(0.047));
  }
  for (const height of [0.152, 0.161]) {
    brush.moveTo(px(-0.032), py(height));
    brush.quadraticCurveTo(px(0), py(height + 0.004), px(0.032), py(height));
  }
  brush.stroke();
}

type Vec = readonly [number, number, number];

/** One flat, slightly folded lock of hair that follows a line of points. */
function strand(points: readonly Vec[], outward: Vec, width: number): BufferGeometry {
  const rows = 9;
  const positions: number[] = [];
  const indices: number[] = [];
  const at = (share: number): Vec => {
    const scaled = share * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(scaled));
    const t = scaled - i;
    const eased = t * t * (3 - 2 * t);
    const [a, b] = [points[i] as Vec, points[i + 1] as Vec];
    return [
      lerp(a[0], b[0], (t + eased) / 2),
      lerp(a[1], b[1], (t + eased) / 2),
      lerp(a[2], b[2], (t + eased) / 2),
    ];
  };
  for (let row = 0; row <= rows; row++) {
    const share = row / rows;
    const here = at(share);
    const next = at(Math.min(1, share + 0.05));
    const back = at(Math.max(0, share - 0.05));
    const along: Vec = [next[0] - back[0], next[1] - back[1], next[2] - back[2]];
    const across: Vec = [
      along[1] * outward[2] - along[2] * outward[1],
      along[2] * outward[0] - along[0] * outward[2],
      along[0] * outward[1] - along[1] * outward[0],
    ];
    const length = Math.hypot(...across) || 1;
    const half =
      width * Math.sin(Math.PI * Math.min(1, 0.22 + share * 0.78)) ** 0.7 * (1 - share ** 5);
    for (const [offset, lift] of [
      [-1, 0],
      [0, 0.32],
      [1, 0],
    ] as const) {
      for (let axis = 0; axis < 3; axis++)
        positions.push(
          (here[axis] ?? 0) +
            (((across[axis] ?? 0) / length) * offset + (outward[axis] ?? 0) * lift) * half,
        );
    }
    if (row === rows) continue;
    const a = row * 3;
    indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A point on the scalp. Around 0 is the front; down 0 is the crown and 1 the hairline. */
function scalp(around: number, down: number, lift: number): Vec {
  const angle = down * Math.PI * 0.5;
  const reach = Math.sin(angle);
  return [
    Math.sin(around) * reach * (0.0745 + lift),
    0.142 + Math.cos(angle) * (0.088 + lift),
    -0.004 + Math.cos(around) * reach * (0.094 + lift),
  ];
}

export interface HairStyle {
  length: "short" | "long";
  seed: number;
  fringe: number;
}

export function createHair({ length, seed, fringe }: HairStyle): BufferGeometry {
  const random = seededRandom(seed);
  const vary = (amount: number) => (random() - 0.5) * 2 * amount;
  const locks: BufferGeometry[] = [];
  const cap = loft(
    SKULL.slice(3).map((slice) => ({
      ...slice,
      width: slice.width * 1.045,
      height: slice.height * 1.045,
    })),
    "y",
    26,
    40,
  );
  const position = cap.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    const y = position.getY(i);
    const hairline = 0.176 - Math.abs(position.getX(i)) * 0.5;
    if (z > 0.03 && y < hairline) position.setZ(i, z - 0.03);
  }
  cap.computeVertexNormals();
  locks.push(cap);

  for (let layer = 0; layer < 3; layer++) {
    const count = 17 + layer * 3;
    for (let i = 0; i < count; i++) {
      const around = (i / count) * Math.PI * 2 + layer * 0.19 + vary(0.09);
      const facing = Math.cos(around);
      const isFront = facing > 0.52;
      const isSide = !isFront && facing > -0.25;
      const lift = 0.005 + layer * 0.0045 + random() * 0.003;
      const root = scalp(around + vary(0.12), 0.08 + layer * 0.1, lift + 0.003);
      const middle = scalp(around, 0.62 + vary(0.06), lift + 0.008);
      const outward: Vec = [Math.sin(around), 0.25, Math.cos(around)];
      const sweep = vary(0.012) + Math.sin(around) * 0.006;
      let tip: Vec;
      if (isFront) {
        const edge = scalp(around, 0.98, lift + 0.006);
        tip = [
          edge[0] + sweep + fringe * 0.012,
          0.146 - Math.abs(edge[0]) * 0.45 + vary(0.01),
          edge[2] + 0.007,
        ];
      } else {
        const edge = scalp(around, 1.06, lift + 0.007);
        const drop =
          length === "long"
            ? lerp(0.27, 0.37, random())
            : isSide
              ? 0.055 + random() * 0.02
              : 0.088 + random() * 0.022;
        const fall = length === "long" ? 0.55 : 0.92;
        tip = [
          edge[0] * fall + sweep * 2,
          edge[1] - drop,
          edge[2] * fall - (length === "long" ? 0.018 : 0.004),
        ];
      }
      const wide = scalp(around, 1.02, lift + 0.009);
      const points = isFront ? [root, middle, tip] : [root, middle, wide, tip];
      locks.push(strand(points, outward, (isFront ? 0.0165 : 0.021) + random() * 0.006));
    }
  }
  if (length === "long") {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = side * (0.066 + i * 0.006);
        locks.push(
          strand(
            [
              [x * 0.9, 0.165, 0.045 - i * 0.02],
              [x * 1.12, 0.1, 0.044 - i * 0.02],
              [x * 1.05, 0.01, 0.04 - i * 0.016],
              [x * 0.95, -0.13 - i * 0.03, 0.045 - i * 0.012],
            ],
            [side, 0, 0.5],
            0.013,
          ),
        );
      }
    }
  }
  return mergeGeometries(locks.map((lock) => lock.toNonIndexed()));
}

export function createBeard(seed: number): BufferGeometry {
  const random = seededRandom(seed);
  const locks: BufferGeometry[] = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 17; i++) {
      const share = (i / 16) * 2 - 1;
      const around = share * 1.42;
      const jaw = 1 - Math.abs(share) ** 2.4;
      const y = lerp(0.092, 0.026, jaw) - layer * 0.01;
      const reach = 1.06 + layer * 0.04;
      const start: Vec = [
        Math.sin(around) * 0.064 * reach,
        y,
        0.008 + Math.cos(around) * 0.076 * reach,
      ];
      const drop = 0.03 + jaw * 0.065 - layer * 0.012 + random() * 0.012;
      const tip: Vec = [start[0] * (0.72 - jaw * 0.2), y - drop, start[2] * 0.94 + 0.006];
      const middle: Vec = [start[0] * 1.02, y - drop * 0.45, start[2] + 0.009];
      locks.push(strand([start, middle, tip], [Math.sin(around), 0, Math.cos(around)], 0.0145));
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      locks.push(
        strand(
          [
            [side * 0.004, 0.067 - i * 0.002, 0.1 - i * 0.002],
            [side * 0.022, 0.064 - i * 0.003, 0.094],
            [side * 0.043, 0.049 - i * 0.004, 0.074],
          ],
          [side * 0.3, 0, 1],
          0.0075,
        ),
      );
    }
  }
  return mergeGeometries(locks.map((lock) => lock.toNonIndexed()));
}
