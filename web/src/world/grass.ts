import {
  BufferAttribute,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshLambertMaterial,
} from "three";
import { enchant } from "./enchant";
import { GLSL_GROUND, GRASS_COLORS } from "./ground";
import { seededRandom } from "./noise";
import { QUALITIES } from "./quality";

const MAX_BLADES = QUALITIES.high.grassBlades;
const BLADE_ROWS = [0, 0.35, 0.7] as const;

export interface Grass {
  mesh: Mesh;
  setDensity(blades: number, area: number): void;
}

function createBlade(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  const points: number[] = [];
  for (const height of BLADE_ROWS) {
    const halfWidth = 0.5 * (1 - height * 0.75);
    points.push(-halfWidth, height, 0, halfWidth, height, 0);
  }
  points.push(0, 1, 0);
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  geometry.setAttribute(
    "normal",
    new BufferAttribute(new Float32Array(points.length).fill(0.577), 3),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);

  const random = seededRandom(11);
  const blades = new Float32Array(MAX_BLADES * 4);
  for (let i = 0; i < blades.length; i++) blades[i] = random();
  geometry.setAttribute("aBlade", new InstancedBufferAttribute(blades, 4));
  return geometry;
}

export function createGrass(): Grass {
  const geometry = createBlade();
  const area = { value: QUALITIES.high.grassArea };
  const material = enchant(new MeshLambertMaterial({ side: DoubleSide }), {
    uniforms: {
      uArea: area,
      uGrassRoot: { value: GRASS_COLORS.root },
      uGrassTip: { value: new Color("#a4d149") },
      uGrassDry: { value: GRASS_COLORS.dry },
    },
    softNormals: true,
    vertexHeader: /* glsl */ `
      attribute vec4 aBlade;
      uniform float uArea;
      varying float vTip;
      varying float vShade;
      ${GLSL_GROUND}
      vec3 groundNormalAt(vec2 xz) {
        float e = 0.6;
        float dx = groundAt(xz + vec2(e, 0.0)).r - groundAt(xz - vec2(e, 0.0)).r;
        float dz = groundAt(xz + vec2(0.0, e)).r - groundAt(xz - vec2(0.0, e)).r;
        return normalize(vec3(-dx, 2.0 * e, -dz));
      }
    `,
    vertexNormal: /* glsl */ `
      float reach = uArea * (aBlade.z < 0.45 ? 0.34 : 1.0);
      vec2 bladeRoot = mod(aBlade.xy * reach - uFocus.xz, reach) - reach * 0.5 + uFocus.xz;
      objectNormal = groundNormalAt(bladeRoot);
    `,
    vertexPosition: /* glsl */ `
      vec4 ground = groundAt(bladeRoot);
      float fromFocus = distance(bladeRoot, uFocus.xz);
      float fade = 1.0 - smoothstep(reach * 0.34, reach * 0.5, fromFocus);
      float tuft = layeredNoise(bladeRoot * 0.45);
      float grown = smoothstep(aBlade.w * 0.7, aBlade.w * 0.7 + 0.2, ground.g);
      float tall = (0.12 + tuft * 0.5) * (0.6 + fract(aBlade.w * 7.0) * 0.65) * grown * fade * smoothstep(0.9, 2.2, distance(bladeRoot, cameraPosition.xz));
      float wide = 0.044 * (0.75 + fract(aBlade.w * 13.0) * 0.6) * (1.0 + fromFocus * 0.035) * step(0.02, tall);

      float turn = aBlade.w * 6.2832;
      vec2 facing = vec2(cos(turn), sin(turn));
      float bend = position.y * position.y;
      float gust = layeredNoise(bladeRoot * 0.11 - uTime * vec2(0.42, 0.26)) - 0.42;
      vec2 sway = vec2(0.85, 0.5) * gust * 1.15 * uWind;
      sway += 0.05 * sin(uTime * 2.6 + aBlade.z * 40.0) * uWind;
      sway += vec2(-facing.y, facing.x) * (aBlade.z - 0.35) * 0.55;
      vec2 away = bladeRoot - uFocus.xz;
      sway += normalize(away + 0.0001) * (1.0 - smoothstep(0.15, 0.85, length(away))) * 1.6;

      transformed.xz = bladeRoot + facing * position.x * wide + sway * bend * tall;
      transformed.y = ground.r - 0.02 + position.y * tall * (1.0 - min(0.5, dot(sway, sway) * 0.3) * bend);
      vTip = position.y;
      vShade = tuft;
    `,
    fragmentHeader: /* glsl */ `
      uniform vec3 uGrassRoot;
      uniform vec3 uGrassTip;
      uniform vec3 uGrassDry;
      varying float vTip;
      varying float vShade;
    `,
    surface: /* glsl */ `
      vec3 blade = mix(uGrassRoot * 0.8, uGrassTip, vTip);
      blade = mix(blade, uGrassDry, smoothstep(0.52, 0.8, layeredNoise(vWorld.xz * 0.16)) * 0.55 * vTip);
      diffuseColor.rgb = blade * (0.78 + vShade * 0.5);
    `,
    light: /* glsl */ `
      float through = pow(max(dot(normalize(vWorld - cameraPosition), uSunDirection), 0.0), 3.0);
      outgoingLight += diffuseColor.rgb * uSunColor * through * vTip * 0.6;
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    setDensity(blades, size) {
      geometry.instanceCount = Math.min(blades, MAX_BLADES);
      area.value = size;
    },
  };
}
