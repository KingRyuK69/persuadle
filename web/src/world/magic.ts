import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
} from "three";
import { GLSL_NOISE, shared } from "./enchant";
import { groundHeight } from "./ground";
import { clamp01 } from "./noise";
import type { Spot } from "./places";

export type Element = "wind" | "fire" | "water" | "stone" | "light" | "dark";

export const ELEMENTS: Record<
  Element,
  { name: string; color: string; glow: string; skill: string; ultimate: string }
> = {
  wind: {
    name: "Wind",
    color: "#5ff0c0",
    glow: "#d8fff2",
    skill: "Gale Cut",
    ultimate: "Eye of the Storm",
  },
  fire: {
    name: "Fire",
    color: "#ff6a1f",
    glow: "#ffd98a",
    skill: "Ember Arc",
    ultimate: "Festival of Flames",
  },
  water: {
    name: "Water",
    color: "#2f9bff",
    glow: "#c9efff",
    skill: "Tide Blade",
    ultimate: "Moonlit Flood",
  },
  stone: {
    name: "Stone",
    color: "#e0a02f",
    glow: "#fff0b8",
    skill: "Fault Line",
    ultimate: "Mountain's Answer",
  },
  light: {
    name: "Light",
    color: "#ffe27a",
    glow: "#ffffff",
    skill: "Dawn Edge",
    ultimate: "First Sunrise",
  },
  dark: {
    name: "Dark",
    color: "#9a4dff",
    glow: "#f0c8ff",
    skill: "Night Thread",
    ultimate: "Starless Hour",
  },
};

const WAVE_SPEED = 24;
const WAVE_SECONDS = 0.62;
const BURST_SECONDS = 1.15;
export const BURST_RADIUS = 8.5;
const WAVES = 3;
const WAVE_TILT = 0.95;

interface Wave extends Spot {
  mesh: Mesh<RingGeometry, ShaderMaterial>;
  turn: number;
  age: number;
  hit: Set<number>;
}

function createFlowMaterial(glsl: string): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uTime: shared.uTime,
      uNoise: shared.uNoise,
      uAge: { value: 0 },
      uColor: { value: new Color() },
      uGlow: { value: new Color() },
    },
    vertexShader:
      "varying vec2 vUv; varying vec3 vSpot; void main() { vUv = uv; vSpot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uTime; uniform float uAge; uniform vec3 uColor; uniform vec3 uGlow; varying vec2 vUv; varying vec3 vSpot;\n${GLSL_NOISE}\nvoid main() {\n${glsl}\n#include <colorspace_fragment>\n}`,
  });
}

/** Skill waves and ultimates. Damage is decided by the world; this shows and moves them. */
export class Magic {
  readonly group = new Group();
  private readonly waves: Wave[];
  private readonly dome: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private burstAge = BURST_SECONDS;
  private next = 0;

  constructor(element: Element) {
    const { color, glow } = ELEMENTS[element];
    this.waves = Array.from({ length: WAVES }, () => {
      const material = createFlowMaterial(/* glsl */ `
        float along = atan(vSpot.x, vSpot.y);
        float across = length(vSpot.xy) - 1.0;
        float tip = smoothstep(1.35, 0.5, abs(along));
        float streak = layeredNoise(vec2(along * 3.0, across * 6.0 - uTime * 9.0));
        float edge = smoothstep(0.0, 0.55, across) * smoothstep(1.0, 0.72, across);
        float light = edge * tip * (0.6 + streak) * (1.0 - uAge);
        gl_FragColor = vec4(mix(uColor, uGlow, smoothstep(0.35, 0.8, across) * 0.85) * light * 3.2, light);
      `);
      material.uniforms.uColor?.value.set(color);
      material.uniforms.uGlow?.value.set(glow);
      const mesh = new Mesh(
        new RingGeometry(1, 2, 40, 3, Math.PI * 0.08, Math.PI * 0.84),
        material,
      );
      mesh.visible = false;
      this.group.add(mesh);
      return { mesh, x: 0, z: 0, turn: 0, age: WAVE_SECONDS, hit: new Set<number>() };
    });
    const domeMaterial = createFlowMaterial(/* glsl */ `
      float swirl = layeredNoise(vec2(vUv.x * 9.0 + uTime * 1.6, vUv.y * 5.0 - uTime * 2.6));
      float rim = pow(1.0 - vUv.y, 0.6);
      float light = smoothstep(0.42, 0.8, swirl + rim * 0.3) * pow(1.0 - uAge, 1.3);
      gl_FragColor = vec4(mix(uColor, uGlow, swirl * 0.9) * light * 1.9, light * 0.85);
    `);
    domeMaterial.uniforms.uColor?.value.set(color);
    domeMaterial.uniforms.uGlow?.value.set(glow);
    this.dome = new Mesh(
      new SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2),
      domeMaterial,
    );
    this.ring = new Mesh(
      new RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        color: glow,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.dome.visible = false;
    this.ring.visible = false;
    this.group.add(this.dome, this.ring);
  }

  castWave(from: Spot, turn: number): void {
    const wave = this.waves[this.next] as Wave;
    this.next = (this.next + 1) % WAVES;
    Object.assign(wave, { x: from.x, z: from.z, turn, age: 0 });
    wave.hit.clear();
  }

  castBurst(at: Spot): void {
    this.burstAge = 0;
    const height = groundHeight(at.x, at.z);
    this.dome.position.set(at.x, height, at.z);
    this.ring.position.set(at.x, height + 0.15, at.z);
  }

  /** Moves everything on and reports where each live wave is now. */
  update(delta: number, target: (from: Spot, turn: number) => Spot | undefined): Spot[] {
    const live: Spot[] = [];
    for (const wave of this.waves) {
      wave.age += delta;
      wave.mesh.visible = wave.age < WAVE_SECONDS;
      if (!wave.mesh.visible) continue;
      const aim = target(wave, wave.turn);
      if (aim) {
        const wanted = Math.atan2(aim.x - wave.x, aim.z - wave.z);
        wave.turn +=
          Math.atan2(Math.sin(wanted - wave.turn), Math.cos(wanted - wave.turn)) *
          (1 - Math.exp(-delta * 7));
      }
      wave.x += Math.sin(wave.turn) * WAVE_SPEED * delta;
      wave.z += Math.cos(wave.turn) * WAVE_SPEED * delta;
      const size = 0.8 + wave.age * 1.5;
      wave.mesh.position.set(wave.x, groundHeight(wave.x, wave.z) + 0.7, wave.z);
      wave.mesh.rotation.set(Math.PI / 2 - WAVE_TILT, wave.turn, 0.42, "YXZ");
      wave.mesh.scale.setScalar(size);
      const age = wave.mesh.material.uniforms.uAge;
      if (age) age.value = (wave.age / WAVE_SECONDS) ** 2;
      live.push({ x: wave.x, z: wave.z });
    }
    this.burstAge += delta;
    const share = clamp01(this.burstAge / BURST_SECONDS);
    this.dome.visible = share < 1;
    this.ring.visible = share < 1;
    if (share < 1) {
      const grown = 1 - (1 - share) ** 4;
      this.dome.scale.set(BURST_RADIUS * grown, BURST_RADIUS * 0.72 * grown, BURST_RADIUS * grown);
      this.dome.rotation.y += delta * 2.4;
      const age = this.dome.material.uniforms.uAge;
      if (age) age.value = share;
      this.ring.scale.setScalar(BURST_RADIUS * (0.2 + grown * 1.15));
      this.ring.material.opacity = (1 - share) ** 2;
    }
    return live;
  }
}
