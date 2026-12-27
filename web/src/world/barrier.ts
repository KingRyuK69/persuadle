import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  Vector3,
} from "three";
import { GLSL_NOISE, shared } from "./enchant";
import { lerp } from "./noise";
import type { Bounds } from "./regions";

const HEIGHT = 16;

export interface Barrier {
  mesh: Mesh;
  bounds: { x: number; z: number; radius: number };
  open(bounds: Bounds): void;
  update(delta: number): void;
}

/** The blue ring around the land that is open so far. It only shows itself up close. */
export function createBarrier(first: Bounds): Barrier {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, uFocus: { value: new Vector3() } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying float vHeight;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vHeight = position.y / ${HEIGHT.toFixed(1)} + 0.5;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFocus;
      varying vec3 vWorld;
      varying float vHeight;
      ${GLSL_NOISE}
      void main() {
        float near = 1.0 - smoothstep(7.0, 34.0, distance(vWorld, uFocus));
        float veil = layeredNoise(vec2(vWorld.x + vWorld.z, vWorld.y * 0.7) * 0.35 + vec2(uTime * 0.12, -uTime * 0.35));
        float threads = smoothstep(0.56, 0.62, veil) * 0.8 + smoothstep(0.4, 0.75, veil) * 0.25;
        float fade = pow(max(0.0, 1.0 - vHeight), 1.6);
        gl_FragColor = vec4(vec3(0.25, 0.62, 1.0) * (threads + 0.12), near * fade * 0.85);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(new CylinderGeometry(1, 1, HEIGHT, 128, 1, true), material);
  mesh.position.y = HEIGHT / 2 - 5;
  const bounds = { x: first.x, z: first.z, radius: first.radius };
  let target = { ...bounds };
  return {
    mesh,
    bounds,
    open(next) {
      target = { x: next.x, z: next.z, radius: next.radius };
    },
    update(delta) {
      const follow = 1 - Math.exp(-delta * 1.4);
      bounds.x = lerp(bounds.x, target.x, follow);
      bounds.z = lerp(bounds.z, target.z, follow);
      bounds.radius = lerp(bounds.radius, target.radius, follow);
      mesh.position.x = bounds.x;
      mesh.position.z = bounds.z;
      mesh.scale.set(bounds.radius + 0.6, 1, bounds.radius + 0.6);
      material.uniforms.uFocus?.value.copy(shared.uFocus.value);
    },
  };
}
