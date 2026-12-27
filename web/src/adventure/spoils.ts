import type { EnemyName } from "../world/enemies";

export interface Spoils {
  xp: number;
  gold: number;
  ore: number;
}

export const SPOILS: Record<EnemyName, Spoils> = {
  slime: { xp: 4, gold: 5, ore: 0 },
  gloop: { xp: 20, gold: 25, ore: 0 },
  hollow: { xp: 9, gold: 8, ore: 0 },
  mute: { xp: 9, gold: 8, ore: 0 },
  captain: { xp: 25, gold: 25, ore: 1 },
  edrane: { xp: 90, gold: 110, ore: 4 },
};
