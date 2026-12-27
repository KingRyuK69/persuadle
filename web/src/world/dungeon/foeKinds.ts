export type FoeName = "hollow" | "mute" | "captain" | "edrane";

export type Shape =
  /** A cut in front, `angle` to each side. */
  | { type: "arc"; reach: number; angle: number }
  /** A shockwave all around. Jumping clears it. */
  | { type: "circle"; radius: number }
  /** A charge straight ahead. */
  | { type: "line"; length: number; width: number }
  /** Blows that land where the hero was standing, one after another. */
  | { type: "falling"; radius: number; count: number }
  /** A slow shot that pillars stop. */
  | { type: "bolt"; radius: number };

export interface Attack {
  shape: Shape;
  damage: number;
  /** How long the danger shows before it lands. */
  tell: number;
  strike: number;
  recover: number;
  nearest: number;
  farthest: number;
  /** Only used once the foe is angry. */
  angryOnly?: boolean;
}

export interface FoeKind {
  title: string;
  level: number;
  health: number;
  speed: number;
  radius: number;
  scale: number;
  /** Wakes when the hero comes this close, in plain sight. */
  sight: number;
  rise: number;
  /** Casters back away from closer than this. */
  keepsAway: number;
  attacks: readonly Attack[];
  isBoss: boolean;
}

export const FOE_KINDS: Record<FoeName, FoeKind> = {
  hollow: {
    title: "Hollow guard",
    level: 6,
    health: 13,
    speed: 3.2,
    radius: 0.5,
    scale: 1.04,
    sight: 11,
    rise: 1,
    keepsAway: 0,
    isBoss: false,
    attacks: [
      {
        shape: { type: "arc", reach: 2.7, angle: 0.95 },
        damage: 13,
        tell: 0.7,
        strike: 0.25,
        recover: 0.95,
        nearest: 0,
        farthest: 2.2,
      },
    ],
  },
  mute: {
    title: "Mute",
    level: 6,
    health: 9,
    speed: 2.3,
    radius: 0.45,
    scale: 1,
    sight: 16,
    rise: 1.1,
    keepsAway: 5.5,
    isBoss: false,
    attacks: [
      {
        shape: { type: "bolt", radius: 0.5 },
        damage: 11,
        tell: 0.95,
        strike: 0.3,
        recover: 1.7,
        nearest: 0,
        farthest: 15,
      },
    ],
  },
  captain: {
    title: "Hollow captain",
    level: 7,
    health: 52,
    speed: 3.1,
    radius: 0.72,
    scale: 1.34,
    sight: 10,
    rise: 1.4,
    keepsAway: 0,
    isBoss: false,
    attacks: [
      {
        shape: { type: "arc", reach: 3.7, angle: 1.6 },
        damage: 18,
        tell: 0.9,
        strike: 0.3,
        recover: 1.05,
        nearest: 0,
        farthest: 3,
      },
      {
        shape: { type: "line", length: 9, width: 1.8 },
        damage: 18,
        tell: 0.9,
        strike: 0.42,
        recover: 1.2,
        nearest: 3.5,
        farthest: 9,
      },
    ],
  },
  edrane: {
    title: "Edrane the Unspoken",
    level: 9,
    health: 520,
    speed: 3.3,
    radius: 1.05,
    scale: 1.95,
    sight: 15,
    rise: 2.8,
    keepsAway: 0,
    isBoss: true,
    attacks: [
      {
        shape: { type: "arc", reach: 5.6, angle: 1.2 },
        damage: 24,
        tell: 0.95,
        strike: 0.32,
        recover: 0.85,
        nearest: 0,
        farthest: 4.6,
      },
      {
        shape: { type: "circle", radius: 6.6 },
        damage: 30,
        tell: 1.3,
        strike: 0.4,
        recover: 1.25,
        nearest: 0,
        farthest: 5,
      },
      {
        shape: { type: "line", length: 19, width: 2.8 },
        damage: 28,
        tell: 1.15,
        strike: 0.8,
        recover: 1,
        nearest: 5.5,
        farthest: 40,
      },
      {
        shape: { type: "falling", radius: 2.7, count: 4 },
        damage: 20,
        tell: 1,
        strike: 0.5,
        recover: 1.1,
        nearest: 3,
        farthest: 40,
        angryOnly: true,
      },
    ],
  },
};

export const ANGRY_BELOW = 0.5;
export const ANGRY_HASTE = 1.22;
