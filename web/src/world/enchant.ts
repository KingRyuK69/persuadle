import { Color, type Material, type Texture, Vector2, Vector3 } from "three";
import { createNoiseTexture, NOISE_CELLS } from "./noiseTexture";

export const shared = {
  uNoise: { value: createNoiseTexture() },
  uTime: { value: 0 },
  uWind: { value: 1 },
  uFocus: { value: new Vector3() },
  uGround: { value: null as Texture | null },
  uHushCenter: { value: new Vector2() },
  uHushRadius: { value: 26 },
  uHushStrength: { value: 0.8 },
  uSunDirection: { value: new Vector3(0, 1, 0) },
  uSunColor: { value: new Color() },
  uNight: { value: 0 },
};

export const GLSL_NOISE = /* glsl */ `
uniform sampler2D uNoise;
const float NOISE_SCALE = ${(1 / NOISE_CELLS).toFixed(6)};
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float valueNoise(vec2 p) { return texture2D(uNoise, p * NOISE_SCALE).r; }
float layeredNoise(vec2 p) { return texture2D(uNoise, p * NOISE_SCALE).g; }
`;

const VERTEX_HEADER = /* glsl */ `
uniform float uTime;
uniform float uWind;
uniform vec3 uFocus;
varying vec3 vWorld;
${GLSL_NOISE}
`;

const FRAGMENT_HEADER = /* glsl */ `
uniform float uTime;
uniform vec2 uHushCenter;
uniform float uHushRadius;
uniform float uHushStrength;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform float uNight;
varying vec3 vWorld;
${GLSL_NOISE}
vec3 applyHush(vec3 color) {
  float edge = distance(vWorld.xz, uHushCenter) + valueNoise(vWorld.xz * 0.35 + uTime * 0.05) * 5.0;
  float hushed = uHushStrength * (1.0 - smoothstep(uHushRadius * 0.6, uHushRadius, edge));
  float grey = dot(color, vec3(0.3, 0.59, 0.11));
  color = mix(color, vec3(grey) * vec3(0.55, 0.78, 1.25), uNight * 0.55);
  return mix(color, vec3(grey) * vec3(0.84, 0.92, 1.04), hushed);
}
`;

const WORLD_POSITION = /* glsl */ `
#ifdef USE_INSTANCING
  vWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`;

const ONE_SIDED_NORMAL = /* glsl */ `
float faceDirection = 1.0;
vec3 normal = normalize(vNormal);
vec3 nonPerturbedNormal = normal;
`;

export interface Enchantment {
  uniforms?: Record<string, { value: unknown }>;
  vertexHeader?: string;
  vertexNormal?: string;
  vertexPosition?: string;
  fragmentHeader?: string;
  surface?: string;
  light?: string;
  glow?: string;
  hushShare?: number;
  softNormals?: boolean;
}

export function enchant<T extends Material>(material: T, spell: Enchantment = {}): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, spell.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${VERTEX_HEADER}\n${spell.vertexHeader ?? ""}`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>\n${spell.vertexNormal ?? ""}`,
      )
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${spell.vertexPosition ?? ""}`)
      .replace("#include <fog_vertex>", `#include <fog_vertex>\n${WORLD_POSITION}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\n${FRAGMENT_HEADER}\n${spell.fragmentHeader ?? ""}`,
      )
      .replace("#include <color_fragment>", `#include <color_fragment>\n${spell.surface ?? ""}`)
      .replace(
        "#include <opaque_fragment>",
        `${spell.light ?? ""}\noutgoingLight = mix(outgoingLight, applyHush(outgoingLight), ${(spell.hushShare ?? 1).toFixed(2)});\n${spell.glow ?? ""}\n#include <opaque_fragment>`,
      );
    if (spell.softNormals) {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        ONE_SIDED_NORMAL,
      );
    }
  };
  material.customProgramCacheKey = () =>
    [
      spell.vertexHeader,
      spell.vertexNormal,
      spell.vertexPosition,
      spell.fragmentHeader,
      spell.surface,
      spell.light,
      spell.glow,
      spell.hushShare,
      spell.softNormals,
    ].join("|");
  return material;
}
