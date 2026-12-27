import { distanceBetween, type Spot } from "./places";

export const AIM_MODES = ["off", "assist", "auto"] as const;
export type AimMode = (typeof AIM_MODES)[number];

const REACH: Record<AimMode, { distance: number; angle: number }> = {
  off: { distance: 0, angle: 0 },
  assist: { distance: 7, angle: 1.25 },
  auto: { distance: 16, angle: Math.PI },
};

/** Picks the enemy the player most likely means, preferring those ahead and close. */
export function chooseTarget<T extends Spot>(
  from: Spot,
  facing: number,
  enemies: readonly T[],
  mode: AimMode,
): T | undefined {
  const { distance: farthest, angle: widest } = REACH[mode];
  let best: T | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const enemy of enemies) {
    const distance = distanceBetween(from, enemy);
    if (distance > farthest) continue;
    const towards = Math.atan2(enemy.x - from.x, enemy.z - from.z);
    const off = Math.abs(Math.atan2(Math.sin(towards - facing), Math.cos(towards - facing)));
    if (off > widest) continue;
    const score = distance * (1 + off * 0.8);
    if (score < bestScore) {
      best = enemy;
      bestScore = score;
    }
  }
  return best;
}
