import {
  type BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
} from "three";
import { enchant } from "./enchant";

export interface GelBody {
  root: Group;
  /** 0 is untouched, 1 is freshly hit. */
  hurt: { value: number };
}

let bodyShape: BufferGeometry | undefined;

function createShape(): BufferGeometry {
  const shape = new SphereGeometry(0.62, 26, 20);
  const position = shape.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const wide = y < 0 ? 1.16 + y * 0.12 : 1.1 - (y / 0.62) * 0.12;
    position.setXYZ(
      i,
      position.getX(i) * wide,
      y < 0 ? y * 0.52 + 0.32 : y * 0.98 + 0.32,
      position.getZ(i) * wide,
    );
  }
  shape.computeVertexNormals();
  return shape;
}

export function createGel(color: string, crowned = false): GelBody {
  bodyShape ??= createShape();
  const hurt = { value: 0 };
  const root = new Group();
  const jelly = enchant(new MeshLambertMaterial({ color, transparent: true, opacity: 0.93 }), {
    uniforms: { uHurt: hurt, uCore: { value: new Color(color).offsetHSL(0.025, 0.15, 0.06) } },
    fragmentHeader: "uniform float uHurt;\nuniform vec3 uCore;",
    light: /* glsl */ `
      vec3 toEye = normalize(cameraPosition - vWorld);
      vec3 worldNormal = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
      float facing = max(dot(toEye, worldNormal), 0.0);
      outgoingLight = mix(outgoingLight, uCore * (0.3 + uSunColor * 0.32), pow(facing, 1.6) * 0.55);
      outgoingLight += (uCore + 0.08) * pow(1.0 - facing, 3.0) * (0.12 + uSunColor * 0.3);
      vec3 halfway = normalize(toEye + uSunDirection);
      outgoingLight += uSunColor * pow(max(dot(worldNormal, halfway), 0.0), 110.0) * 0.8;
      outgoingLight = mix(outgoingLight, vec3(1.5), uHurt * 0.75);
    `,
  });
  const dark = enchant(new MeshLambertMaterial({ color: "#1c1f33" }));
  const bright = enchant(new MeshLambertMaterial({ color: "#ffffff" }), {
    glow: "outgoingLight += 0.4;",
  });
  const blush = enchant(new MeshLambertMaterial({ color: "#ff8fa3" }));
  const body = new Mesh(bodyShape, jelly);
  body.castShadow = true;
  root.add(body);
  const put = (
    geometry: BufferGeometry,
    material: MeshLambertMaterial,
    x: number,
    y: number,
    z: number,
    scale: readonly [number, number, number],
  ) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(...scale);
    root.add(mesh);
  };
  for (const side of [-1, 1]) {
    put(new SphereGeometry(0.078, 12, 10), dark, side * 0.2, 0.46, 0.585, [0.8, 1.3, 0.4]);
    put(new SphereGeometry(0.026, 8, 6), bright, side * 0.2 + 0.02, 0.51, 0.615, [1, 1, 0.5]);
    put(new SphereGeometry(0.07, 10, 8), blush, side * 0.36, 0.34, 0.545, [1, 0.55, 0.3]);
  }
  put(new SphereGeometry(0.055, 10, 8), dark, 0, 0.35, 0.625, [1.1, 0.5, 0.3]);
  if (crowned) {
    const gold = enchant(new MeshLambertMaterial({ color: "#f0b93a" }), {
      glow: "outgoingLight += vec3(0.16, 0.1, 0.02);",
    });
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      put(
        new SphereGeometry(0.08, 8, 6),
        gold,
        Math.cos(angle) * 0.24,
        0.98,
        Math.sin(angle) * 0.24,
        [0.7, 2, 0.7],
      );
    }
    put(new SphereGeometry(0.27, 18, 8), gold, 0, 0.87, 0, [1, 0.3, 1]);
  }
  return { root, hurt };
}
