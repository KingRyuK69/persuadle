import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from "three";
import type { Daylight } from "./daylight";
import { shared } from "./enchant";
import { groundHeight } from "./ground";
import { seededRandom } from "./noise";

const COUNT = 420;

export function createMotes(): {
  points: Points;
  update(daylight: Daylight, pixelRatio: number): void;
} {
  const random = seededRandom(31);
  const positions = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const angle = random() * Math.PI * 2;
    const distance = 2 + Math.sqrt(random()) * 34;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    positions.set([x, groundHeight(x, z) + 0.3 + random() ** 1.6 * 4.5, z], i * 3);
    seeds[i] = random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 1));
  const uniforms = { uTime: shared.uTime, uNight: { value: 0 }, uPixelRatio: { value: 1 } };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uNight;
      uniform float uPixelRatio;
      varying float vGlow;
      void main() {
        vec3 p = position;
        float t = uTime * (0.25 + aSeed * 0.35) + aSeed * 90.0;
        p += vec3(sin(t) + sin(t * 0.37) * 1.5, sin(t * 1.3) * 0.45, cos(t * 0.83) + sin(t * 0.29) * 1.5) * 0.7;
        float blink = smoothstep(0.1, 1.0, sin(uTime * (0.7 + aSeed) + aSeed * 50.0));
        vGlow = mix(0.2 * step(0.45, aSeed), blink, uNight);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_PointSize = mix(30.0, 150.0, uNight) * uPixelRatio * (0.6 + aSeed * 0.6) / -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float light = pow(max(0.0, 1.0 - d), 2.6) + smoothstep(0.24, 0.08, d) * 1.4;
        vec3 color = mix(vec3(1.0, 0.93, 0.72), vec3(0.78, 1.0, 0.35), uNight);
        gl_FragColor = vec4(color * light * vGlow, light * vGlow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return {
    points,
    update(daylight, pixelRatio) {
      uniforms.uNight.value = daylight.night;
      uniforms.uPixelRatio.value = pixelRatio;
    },
  };
}
