import type { FoeName } from "./dungeon/foeKinds";
import type { Spot } from "./places";

export type EnemyName = "slime" | "gloop" | FoeName;

export interface Impact {
  spot: Spot;
  damage: number;
  killed: boolean;
  what: EnemyName;
}

export interface Hit {
  damage: number;
  from: Spot;
}

/** Anything the hero can fight, wherever it lives. */
export interface Enemies {
  readonly awake: readonly Spot[];
  strike(from: Spot, facing: number, reach: number, power: number): Impact[];
  /** Hits everyone inside a circle, for skills and ultimates. */
  blast(at: Spot, radius: number, power: number): Impact[];
  /** Moves everyone, and returns what they did to the hero in this step. */
  update(hero: Spot & { y: number }, delta: number, canHurt: boolean): Hit | undefined;
}
