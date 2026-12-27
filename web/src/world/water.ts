import { CircleGeometry, Color, Mesh, ShaderMaterial, UniformsLib, UniformsUtils } from "three";
import type { Daylight } from "./daylight";
import { GLSL_NOISE, shared } from "./enchant";
import { GLSL_GROUND, POND } from "./ground";

export function createWater(): { mesh: Mesh; update(daylight: Daylight): void } {
  const uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uTime: shared.uTime,
    uNoise: shared.uNoise,
    uGround: shared.uGround,
    uSunDirection: shared.uSunDirection,
    uSunColor: shared.uSunColor,
    uZenith: { value: new Color() },
    uHorizon: { value: new Color() },
  };
  const material = new ShaderMaterial({
    transparent: true,
    fog: true,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorld = worldPosition.xyz;
        vec4 mvPosition = viewMatrix * worldPosition;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDirection;
      uniform vec3 uSunColor;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      varying vec3 vWorld;
      ${GLSL_NOISE}
      ${GLSL_GROUND}
      #include <fog_pars_fragment>
      float ripple(vec2 p) {
        return layeredNoise(p * 1.3 + uTime * vec2(0.16, 0.1)) + layeredNoise(p * 2.1 - uTime * vec2(0.11, 0.19)) * 0.6;
      }
      void main() {
        float depth = ${POND.waterLevel.toFixed(2)} - groundAt(vWorld.xz).r;
        if (depth < 0.0) discard;
        float e = 0.06;
        float calm = 0.55 / (1.0 + distance(cameraPosition, vWorld) * 0.16);
        float here = ripple(vWorld.xz);
        vec3 normal = normalize(vec3((here - ripple(vWorld.xz + vec2(e, 0.0))) * calm / e * 0.1, 1.0, (here - ripple(vWorld.xz + vec2(0.0, e))) * calm / e * 0.1));
        vec3 view = normalize(cameraPosition - vWorld);
        float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(view, normal), 0.0), 5.0);
        vec3 bounced = reflect(-view, normal);
        vec3 sky = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.6, max(bounced.y, 0.0)), 0.6));
        float bank = layeredNoise(vec2(atan(bounced.z, bounced.x) * 7.0, 1.0));
        sky = mix(vec3(0.05, 0.075, 0.035) * (0.4 + uSunColor), sky, smoothstep(0.1, 0.24, bounced.y + bank * 0.12));
        vec3 deep = mix(vec3(0.05, 0.13, 0.1), vec3(0.008, 0.035, 0.04), smoothstep(0.0, 1.3, depth)) * (0.35 + uHorizon);
        vec3 color = mix(deep, sky, fresnel);
        color += uSunColor * pow(max(dot(bounced, uSunDirection), 0.0), 260.0) * 5.0;
        float foam = (1.0 - smoothstep(0.0, 0.07, depth)) * smoothstep(0.35, 0.6, here * 0.6);
        color = mix(color, uHorizon * 0.8, foam * 0.5);
        gl_FragColor = vec4(color, smoothstep(0.0, 0.1, depth) * mix(0.72, 0.97, smoothstep(0.0, 0.9, depth)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  const mesh = new Mesh(new CircleGeometry(POND.radius * 1.9, 48).rotateX(-Math.PI / 2), material);
  mesh.position.set(POND.x, POND.waterLevel, POND.z);
  return {
    mesh,
    update(daylight) {
      uniforms.uZenith.value.copy(daylight.zenith);
      uniforms.uHorizon.value.copy(daylight.horizon);
    },
  };
}
