import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, TorusGeometry } from "three";
import { groundHeight } from "./ground";
import { distanceBetween, RACE_GATES, type Spot } from "./places";

const GATE_RADIUS = 3.4;
const CATCH_RADIUS = 5.2;
const GIVE_UP_SECONDS = 150;

export interface RaceState {
  seconds: number;
  gate: number;
  gates: number;
}

export type RaceEvent =
  | { type: "started" }
  | { type: "gate" }
  | { type: "finished"; seconds: number }
  | { type: "gaveUp" };

export class Race {
  readonly group = new Group();
  state: RaceState | undefined;
  private readonly rings: Mesh<TorusGeometry, MeshBasicMaterial>[];

  constructor() {
    this.rings = RACE_GATES.map((gate, i) => {
      const next = RACE_GATES[i + 1] ?? gate;
      const previous = RACE_GATES[i - 1] ?? gate;
      const material = new MeshBasicMaterial({
        color: "#ffc65c",
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const ring = new Mesh(new TorusGeometry(GATE_RADIUS, 0.13, 10, 48), material);
      ring.position.set(gate.x, groundHeight(gate.x, gate.z) + GATE_RADIUS * 0.72, gate.z);
      ring.rotation.y = Math.atan2(next.x - previous.x, next.z - previous.z);
      this.group.add(ring);
      return ring;
    });
  }

  update(hero: Spot, riding: boolean, delta: number, time: number): RaceEvent | undefined {
    const event = this.advance(hero, riding, delta);
    this.rings.forEach((ring, i) => {
      const ahead = this.state ? i - this.state.gate : i;
      ring.visible = this.state ? ahead >= 0 && ahead < 3 : i === 0;
      ring.material.opacity = ahead === 0 ? 0.95 : 0.3;
      ring.material.color
        .copy(new Color(ahead === 0 ? "#ffc65c" : "#8fd3ff"))
        .multiplyScalar(ahead === 0 ? 1.7 + Math.sin(time * 5) * 0.3 : 1);
      ring.scale.setScalar(ahead === 0 ? 1 + Math.sin(time * 4) * 0.03 : 0.94);
    });
    return event;
  }

  private advance(hero: Spot, riding: boolean, delta: number): RaceEvent | undefined {
    if (this.state) this.state = { ...this.state, seconds: this.state.seconds + delta };
    const gate = RACE_GATES[this.state?.gate ?? 0];
    if (this.state && this.state.seconds > GIVE_UP_SECONDS) {
      this.state = undefined;
      return { type: "gaveUp" };
    }
    if (!gate || distanceBetween(gate, hero) > CATCH_RADIUS) return undefined;
    if (!this.state) {
      if (!riding) return undefined;
      this.state = { seconds: 0, gate: 1, gates: RACE_GATES.length };
      return { type: "started" };
    }
    if (this.state.gate < RACE_GATES.length - 1) {
      this.state = { ...this.state, gate: this.state.gate + 1 };
      return { type: "gate" };
    }
    const { seconds } = this.state;
    this.state = undefined;
    return { type: "finished", seconds };
  }
}
