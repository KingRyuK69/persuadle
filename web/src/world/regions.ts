import type { Place, Spot } from "./places";

/** Land the player may enter. Each stage opens when enough quests are done. */
export interface Bounds extends Spot {
  radius: number;
  questsNeeded: number;
}

export const BOUNDS: readonly Bounds[] = [
  { x: 0, z: 78, radius: 42, questsNeeded: 0 },
  { x: 26, z: 56, radius: 76, questsNeeded: 1 },
  { x: 0, z: 50, radius: 101, questsNeeded: 2 },
  { x: 0, z: 0, radius: 124, questsNeeded: 5 },
];

export function boundsFor(questsDone: number): Bounds {
  return BOUNDS.findLast((bounds) => questsDone >= bounds.questsNeeded) ?? (BOUNDS[0] as Bounds);
}

export function isOpen(place: Place, questsDone: number): boolean {
  const bounds = boundsFor(questsDone);
  return (
    Math.hypot(place.x - bounds.x, place.z - bounds.z) + place.radius * 0.8 <= bounds.radius + 1
  );
}
