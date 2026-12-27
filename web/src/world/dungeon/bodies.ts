import {
  AdditiveBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  type Vector3,
} from "three";
import { shared } from "../enchant";
import { createFigure, type Figure, type Outfit } from "../figure";
import { clamp01, lerp } from "../noise";
import { createGreatsword, createHood, dressInArmor } from "./armor";
import type { Danger, Foe, Foes } from "./Foes";
import { ANGRY_HASTE, type FoeName } from "./foeKinds";

const EMBER = "#ff9a3c";
const ICE = "#9fe0ff";
const SINK_SECONDS = 1.6;
/** A foe this close to the camera would fill the screen, so it is not drawn. */
const FACE_ROOM = 0.62;
const BOSS_KNEELS_SECONDS = 4.5;
const MOST_DANGERS = 12;
const MOST_BOLTS = 10;

const RAGS: Outfit = {
  skin: "#8a8078",
  hair: "#2a2724",
  tunic: "#4a3a34",
  trousers: "#2c2a2b",
  cloak: "#3b2226",
  trim: "#6d5a3a",
  age: 0.6,
};

interface Body {
  foe: Foe;
  figure: Figure;
  /** How much of them stays stone once they move. */
  crust: number;
  orb: Mesh | undefined;
}

function createBody(foe: Foe): Body {
  const outfits: Record<FoeName, Outfit> = {
    hollow: RAGS,
    captain: { ...RAGS, cloak: "#5a2024", tunic: "#3a2c2c" },
    mute: { ...RAGS, robe: true, tunic: "#3d3f4a", cloak: "#2b2d38" },
    edrane: { ...RAGS, tunic: "#1d1b20", trousers: "#17161a", cloak: "#4d1519" },
  };
  const figure = createFigure(outfits[foe.name]);
  let orb: Mesh | undefined;
  if (foe.name === "mute") {
    figure.mounts.head.add(createHood("#30323f"));
    orb = new Mesh(new SphereGeometry(0.09, 14, 10), new MeshBasicMaterial({ color: ICE }));
    orb.position.y = -0.05;
    figure.hand.add(orb);
  } else {
    const isBoss = foe.name === "edrane";
    const metal = { hollow: "#5a5e63", captain: "#6b5136", edrane: "#26272d", mute: "" }[foe.name];
    dressInArmor(figure, { metal, glow: EMBER, crowned: isBoss });
    figure.hand.add(
      isBoss ? createGreatsword(1.12, 0.13, EMBER) : createGreatsword(0.74, 0.075, "#4a3322"),
    );
  }
  figure.root.scale.setScalar(foe.kind.scale);
  figure.root.rotation.order = "YXZ";
  return { foe, figure, orb, crust: foe.name === "edrane" ? 0.24 : 0.34 };
}

/** -1 to 0 raises the weapon, 0 to 1 cuts, 1 to 2 brings it back to rest. */
function swingOf({ state, since, attack, angry }: Foe): number | undefined {
  if (!attack) return undefined;
  const haste = angry ? ANGRY_HASTE : 1;
  if (state === "winding") return Math.min(-0.001, -1 + (since * haste * 2.4) / attack.tell);
  if (state === "striking") return Math.min(1, since / Math.min(0.32, attack.strike));
  if (state === "recovering") return Math.min(2, 1 + (since * haste) / attack.recover);
  return undefined;
}

function comboOf({ attack }: Foe): number {
  return attack?.shape.type === "arc" ? 1 : 2;
}

function createDangerMark(): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: shared.uTime,
      uKind: { value: 0 },
      uReach: { value: 1 },
      uAngle: { value: Math.PI },
      uWidth: { value: 1 },
      uShare: { value: 0 },
    },
    vertexShader:
      "varying vec2 vSpot; void main() { vec4 world = modelMatrix * vec4(position, 1.0); vSpot = position.xz * vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz)); gl_Position = projectionMatrix * viewMatrix * world; }",
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uKind;
      uniform float uReach;
      uniform float uAngle;
      uniform float uWidth;
      uniform float uShare;
      varying vec2 vSpot;
      void main() {
        float inside;
        float along;
        if (uKind < 0.5) {
          float away = length(vSpot);
          float off = abs(atan(vSpot.x, vSpot.y));
          inside = min(uReach - away, uAngle > 3.1 ? 9.0 : (uAngle - off) * max(away, 0.4));
          along = away / uReach;
        } else {
          inside = min(uWidth * 0.5 - abs(vSpot.x), min(vSpot.y, uReach - vSpot.y));
          along = vSpot.y / uReach;
        }
        if (inside < 0.0) discard;
        float edge = smoothstep(0.16, 0.03, inside);
        float filled = 1.0 - smoothstep(uShare - 0.04, uShare, along);
        float front = smoothstep(0.09, 0.0, abs(along - uShare));
        float light = 0.13 + filled * 0.3 + edge * 0.95 + front * 0.6;
        light *= 0.75 + 0.25 * smoothstep(0.7, 1.0, uShare) * sin(uTime * 40.0) + uShare * 0.35;
        gl_FragColor = vec4(mix(vec3(0.95, 0.09, 0.03), vec3(1.0, 0.38, 0.12), edge) * light, light);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
  mesh.renderOrder = 2;
  mesh.visible = false;
  return mesh;
}

function showDanger(mesh: Mesh<PlaneGeometry, ShaderMaterial>, danger: Danger | undefined): void {
  mesh.visible = danger !== undefined;
  if (!danger) return;
  const { shape, x, z, turn, share } = danger;
  const set = (name: string, value: number) => {
    const uniform = mesh.material.uniforms[name];
    if (uniform) uniform.value = value;
  };
  const isLine = shape.type === "line";
  const reach = shape.type === "arc" ? shape.reach : isLine ? shape.length : shape.radius;
  mesh.position.set(x, 0.045, z);
  mesh.rotation.y = turn;
  mesh.scale.set(reach * 2, 1, reach * 2);
  set("uKind", isLine ? 1 : 0);
  set("uReach", reach);
  set("uAngle", shape.type === "arc" ? shape.angle : Math.PI);
  set("uWidth", isLine ? shape.width : 0);
  set("uShare", share);
}

/** Shows what the foes on a floor are doing. */
export class Bodies {
  readonly group = new Group();
  private readonly bodies: Body[];
  private readonly marks = Array.from({ length: MOST_DANGERS }, createDangerMark);
  private readonly bolts: Mesh[];

  constructor(private readonly foes: Foes) {
    this.bodies = foes.all.map(createBody);
    const glow = new MeshBasicMaterial({ color: ICE });
    this.bolts = Array.from(
      { length: MOST_BOLTS },
      () => new Mesh(new SphereGeometry(0.22, 14, 10), glow),
    );
    this.group.add(...this.bodies.map(({ figure }) => figure.root), ...this.marks, ...this.bolts);
  }

  update(time: number, delta: number, eye?: Vector3): void {
    this.bodies.forEach((body, i) => {
      this.show(body, time + i * 1.7, delta);
      const { root } = body.figure;
      const isInFace = eye && Math.hypot(root.position.x - eye.x, root.position.z - eye.z);
      if (isInFace !== undefined && isInFace < body.foe.kind.scale * FACE_ROOM)
        root.visible = false;
    });
    const { dangers } = this.foes;
    this.marks.forEach((mark, i) => {
      showDanger(mark, dangers[i]);
    });
    this.bolts.forEach((mesh, i) => {
      const bolt = this.foes.bolts[i];
      mesh.visible = bolt !== undefined;
      if (!bolt) return;
      mesh.position.set(bolt.x, 1.15 + Math.sin(time * 9 + i) * 0.05, bolt.z);
      mesh.scale.setScalar(Math.min(1, 0.3 + bolt.age * 4) * (1 + Math.sin(time * 30) * 0.12));
    });
  }

  private show({ foe, figure, crust, orb }: Body, time: number, delta: number): void {
    const { root, stone } = figure;
    const isStill = foe.state === "asleep" || foe.state === "dead";
    const wanted = isStill ? 1 : foe.state === "rising" && !foe.angry ? 0.62 : crust;
    stone.value = lerp(stone.value, wanted, 1 - Math.exp(-delta * (isStill ? 7 : 2.2)));
    if (delta === 0) stone.value = wanted;
    const fades = foe.kind.isBoss ? BOSS_KNEELS_SECONDS : SINK_SECONDS;
    const gone = foe.state === "dead" ? clamp01(foe.since / fades) : 0;
    root.visible = gone < 1;
    if (!root.visible) return;
    const kneel = foe.state === "stunned" ? 0.42 : foe.kind.isBoss ? clamp01(gone * 3) : 0;
    root.position.set(
      foe.x,
      -kneel * 0.32 * foe.kind.scale - clamp01(gone * 2 - 1) * 2.2 * foe.kind.scale,
      foe.z,
    );
    root.rotation.y = foe.turn;
    const leans = foe.state === "striking" && foe.attack?.shape.type === "line" ? 0.32 : 0;
    root.rotation.x = lerp(
      root.rotation.x,
      kneel * 0.5 + leans + foe.hurt * -0.1,
      1 - Math.exp(-delta * 14),
    );
    root.rotation.z = Math.sin(foe.hurt * 9) * 0.05 * foe.hurt;
    figure.animate(
      {
        time: isStill ? 0 : time,
        speed: Math.min(7, Math.abs(foe.speed) / foe.kind.scale),
        airborne: false,
        lean: 0,
        speaking: false,
        swing: swingOf(foe),
        combo: comboOf(foe),
      },
      delta,
    );
    orb?.scale.setScalar(foe.state === "winding" ? 0.6 + foe.since * 1.9 : 0.6);
  }
}
