import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";
import type { Daylight } from "./daylight";
import { GLSL_NOISE, shared } from "./enchant";

export interface Sky {
  mesh: Mesh;
  update(daylight: Daylight): void;
}

export function createSky(): Sky {
  const uniforms = {
    uTime: shared.uTime,
    uNoise: shared.uNoise,
    uZenith: { value: new Color() },
    uHorizon: { value: new Color() },
    uSunColor: { value: new Color() },
    uSun: { value: new Vector3() },
    uMoon: { value: new Vector3() },
    uNight: { value: 0 },
  };
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        vec4 clip = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSun;
      uniform vec3 uMoon;
      uniform float uNight;
      varying vec3 vDirection;
      ${GLSL_NOISE}
      void main() {
        vec3 direction = normalize(vDirection);
        float up = max(direction.y, 0.0);
        vec3 color = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.62, up), 0.62));

        float towardSun = max(dot(direction, uSun), 0.0);
        float sunUp = smoothstep(-0.12, 0.05, uSun.y);
        color += uSunColor * (pow(towardSun, 5.0) * 0.16 + pow(towardSun, 48.0) * 0.32) * sunUp;
        color += uSunColor * smoothstep(0.99935, 0.9997, towardSun) * 9.0 * sunUp;

        vec2 starGrid = direction.xz / (direction.y + 0.35) * 85.0;
        float star = hash21(floor(starGrid));
        float twinkle = 0.65 + 0.35 * sin(uTime * 1.7 + star * 400.0);
        float point = smoothstep(0.1 + star * 0.16, 0.0, length(fract(starGrid) - 0.5));
        color += vec3(0.85, 0.92, 1.0) * step(0.97, star) * (0.35 + 0.65 * hash21(floor(starGrid) + 7.0)) * point * twinkle * uNight * smoothstep(0.03, 0.3, up) * 1.6;
        float band = pow(max(0.0, 1.0 - abs(dot(direction, normalize(vec3(0.6, 0.35, 0.5)))) * 2.4), 2.0);
        color += vec3(0.12, 0.14, 0.26) * band * layeredNoise(starGrid * 0.05) * uNight;

        float towardMoon = max(dot(direction, uMoon), 0.0);
        vec3 moonLight = vec3(0.86, 0.91, 1.0);
        color += moonLight * (smoothstep(0.9989, 0.9992, towardMoon) * 1.9 + pow(towardMoon, 220.0) * 0.28) * uNight;

        vec2 cloudPlane = direction.xz / (direction.y + 0.16);
        vec2 drift = vec2(uTime * 0.004, uTime * 0.0017);
        float shape = layeredNoise(cloudPlane * 0.85 + drift + layeredNoise(cloudPlane * 1.7) * 0.35);
        float cloud = smoothstep(0.5, 0.74, shape) * smoothstep(0.015, 0.2, direction.y);
        float lit = smoothstep(0.0, 0.18, shape - layeredNoise(cloudPlane * 0.85 + drift + uSun.xz * 0.16 + 0.05));
        vec3 shade = mix(uHorizon, uZenith, 0.45) * 0.92;
        vec3 bright = mix(uHorizon * 1.1 + 0.06, uSunColor * 0.5 + uHorizon * 0.65, 0.6 * sunUp);
        color = mix(color, mix(shade, bright, 0.35 + lit * 0.65), cloud * mix(0.82, 0.45, uNight));

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(new SphereGeometry(1, 32, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    update(daylight) {
      uniforms.uZenith.value.copy(daylight.zenith);
      uniforms.uHorizon.value.copy(daylight.horizon);
      uniforms.uSunColor.value.copy(daylight.lightColor);
      uniforms.uSun.value.copy(daylight.sunDirection);
      uniforms.uMoon.value.set(-0.45, 0.42, -0.79).normalize();
      uniforms.uNight.value = daylight.night;
    },
  };
}
