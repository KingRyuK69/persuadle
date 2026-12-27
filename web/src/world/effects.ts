import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
} from "three";
import { shared } from "./enchant";
import { groundHeight } from "./ground";
import type { Spot } from "./places";

const SPARKS = 360;
const GRAVITY = 9;

export class Sparks {
  readonly points: Points;
  private readonly positions = new Float32Array(SPARKS * 3);
  private readonly colors = new Float32Array(SPARKS * 3);
  private readonly lives = new Float32Array(SPARKS);
  private readonly speeds = new Float32Array(SPARKS * 3);
  private next = 0;
  private alive = false;

  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(this.positions, 3));
    geometry.setAttribute("aColor", new BufferAttribute(this.colors, 3));
    geometry.setAttribute("aLife", new BufferAttribute(this.lives, 1));
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aLife;
        varying vec3 vColor;
        varying float vLife;
        void main() {
          vColor = aColor;
          vLife = aLife;
          vec4 mvPosition = viewMatrix * vec4(position, 1.0);
          gl_PointSize = 210.0 * aLife / -mvPosition.z;
          gl_Position = aLife > 0.0 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vLife;
        void main() {
          float light = pow(max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0), 1.6);
          gl_FragColor = vec4(vColor * light * 1.6, light * min(1.0, vLife * 2.0));
          #include <colorspace_fragment>
        }
      `,
    });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
  }

  burst(spot: Spot, height: number, color: string, count: number, force: number): void {
    const { r, g, b } = new Color(color);
    const ground = groundHeight(spot.x, spot.z) + height;
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % SPARKS;
      const angle = Math.random() * Math.PI * 2;
      const outward = Math.sqrt(Math.random()) * force;
      this.positions.set([spot.x, ground, spot.z], i * 3);
      this.speeds.set(
        [
          Math.cos(angle) * outward,
          force * (0.35 + Math.random() * 0.75),
          Math.sin(angle) * outward,
        ],
        i * 3,
      );
      this.colors.set([r, g, b], i * 3);
      this.lives[i] = 0.6 + Math.random() * 0.5;
    }
    this.alive = true;
  }

  update(delta: number): void {
    if (!this.alive) return;
    this.alive = false;
    for (let i = 0; i < SPARKS; i++) {
      const life = this.lives[i] ?? 0;
      if (life <= 0) continue;
      this.alive = true;
      this.lives[i] = Math.max(0, life - delta * 1.5);
      const p = i * 3;
      this.speeds[p + 1] = (this.speeds[p + 1] ?? 0) - GRAVITY * delta;
      for (let axis = 0; axis < 3; axis++)
        this.positions[p + axis] =
          (this.positions[p + axis] ?? 0) + (this.speeds[p + axis] ?? 0) * delta;
    }
    for (const name of ["position", "aColor", "aLife"]) {
      const attribute = this.points.geometry.getAttribute(name);
      attribute.needsUpdate = true;
    }
  }
}

export interface Beacon {
  group: Group;
  point(spot: Spot | undefined): void;
}

export function createBeacon(): Beacon {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { uTime: shared.uTime },
    vertexShader:
      "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float rise = 0.72 + 0.28 * sin(vUv.y * 46.0 - uTime * 4.0);
        float fade = pow(1.0 - vUv.y, 1.5) * smoothstep(0.0, 0.015, vUv.y);
        gl_FragColor = vec4(vec3(1.0, 0.66, 0.12) * (0.75 + rise * 0.4), fade * 0.55);
        #include <colorspace_fragment>
      }
    `,
  });
  const beam = new Mesh(
    new CylinderGeometry(0.3, 0.5, 46, 20, 1, true).translate(0, 23, 0),
    material,
  );
  const group = new Group().add(beam);
  group.visible = false;
  return {
    group,
    point(spot) {
      group.visible = spot !== undefined;
      if (spot) group.position.set(spot.x, groundHeight(spot.x, spot.z), spot.z);
    },
  };
}
