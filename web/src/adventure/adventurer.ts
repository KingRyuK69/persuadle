import type { EnemyName } from "../world/enemies";

export const LOOKS = ["wren", "kai", "suri", "ash"] as const;
export type Look = (typeof LOOKS)[number];

export type Deed =
  | { type: "registered" }
  | { type: "boughtHorse"; price: number }
  | { type: "slew"; what: EnemyName }
  | { type: "cleared"; floor: number }
  | { type: "mined" }
  | { type: "raced"; seconds: number }
  | { type: "befriended"; who: FriendId }
  | { type: "reported" };

export const FRIENDS = ["oren", "toma"] as const;
export type FriendId = (typeof FRIENDS)[number];

export interface Adventurer {
  version: 3;
  name: string;
  look: Look;
  xp: number;
  gold: number;
  ore: number;
  blade: number;
  questsDone: number;
  progress: number;
  bestRaceSeconds: number | null;
  hasHorse: boolean;
  friends: readonly FriendId[];
  /** Ids of places reached, for the map and fast travel. */
  visited: readonly string[];
}

export const RANKS = [
  { letter: "F", xp: 0 },
  { letter: "E", xp: 60 },
  { letter: "D", xp: 170 },
  { letter: "C", xp: 340 },
  { letter: "B", xp: 600 },
  { letter: "A", xp: 950 },
  { letter: "S", xp: 1500 },
] as const;

export type Rank = (typeof RANKS)[number]["letter"];

export const MAX_BLADE = 6;
const NAME_LENGTH = 16;

export function createAdventurer(name: string, look: Look): Adventurer {
  return {
    version: 3,
    name: name.trim().slice(0, NAME_LENGTH) || "Speaker",
    look,
    xp: 0,
    gold: 0,
    ore: 0,
    blade: 1,
    questsDone: 0,
    progress: 0,
    bestRaceSeconds: null,
    hasHorse: false,
    friends: [],
    visited: ["town"],
  };
}

export function rankOf(xp: number): { letter: Rank; share: number; next: number | undefined } {
  const index = RANKS.findLastIndex((rank) => xp >= rank.xp);
  const current = RANKS[Math.max(0, index)] ?? RANKS[0];
  const next = RANKS[index + 1]?.xp;
  const share = next === undefined ? 1 : (xp - current.xp) / (next - current.xp);
  return { letter: current.letter, share, next };
}

export function bladeCost(level: number): { ore: number; gold: number } {
  return { ore: level * 2 + 2, gold: level * 25 };
}

export function canImproveBlade({ blade, ore, gold }: Adventurer): boolean {
  const cost = bladeCost(blade);
  return blade < MAX_BLADE && ore >= cost.ore && gold >= cost.gold;
}

export function improveBlade(adventurer: Adventurer): Adventurer {
  if (!canImproveBlade(adventurer)) return adventurer;
  const cost = bladeCost(adventurer.blade);
  return {
    ...adventurer,
    blade: adventurer.blade + 1,
    ore: adventurer.ore - cost.ore,
    gold: adventurer.gold - cost.gold,
  };
}

const FULL_HORSE_PRICE = 160;
const BIGGEST_DISCOUNT = 0.5;

/** Toma asks less the more he trusts the rider. */
export function horsePrice(trust: number): number {
  return Math.round(FULL_HORSE_PRICE * (1 - BIGGEST_DISCOUNT * Math.min(1, trust / 100)));
}
