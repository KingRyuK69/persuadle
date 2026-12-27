import type { Spot } from "../places";
import type { FoeName } from "./foeKinds";

/** A rectangle of floor, measured from its middle. Rooms join wherever they overlap. */
export interface Room extends Spot {
  width: number;
  depth: number;
}

export interface FoePost extends Spot {
  foe: FoeName;
  /** Stays a statue until the boss calls. */
  waits?: boolean;
}

export interface FloorPlan {
  name: string;
  rooms: readonly Room[];
  pillars: readonly Spot[];
  braziers: readonly Spot[];
  /** People who never moved again. */
  statues: readonly Spot[];
  foes: readonly FoePost[];
  start: Spot;
  /** The way down, or the way home on the last floor. */
  stair: Spot;
  /** Closes behind the hero while its master is awake. */
  arena?: Room;
}

export const PILLAR_RADIUS = 1.1;

const ring = (count: number, reach: number, middle: Spot, turn = 0): Spot[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = turn + (i / count) * Math.PI * 2;
    return { x: middle.x + Math.sin(angle) * reach, z: middle.z + Math.cos(angle) * reach };
  });

const ARENA: Room = { x: 0, z: -34, width: 40, depth: 40 };

const PLANS: readonly FloorPlan[] = [
  {
    name: "The Hall of Names",
    rooms: [
      { x: 0, z: 0, width: 14, depth: 14 },
      { x: 0, z: -12, width: 6, depth: 14 },
      { x: 0, z: -30, width: 26, depth: 26 },
      { x: 8, z: -47, width: 6, depth: 12 },
      { x: 8, z: -59, width: 18, depth: 16 },
    ],
    pillars: [
      { x: -6, z: -24 },
      { x: 6, z: -24 },
      { x: -6, z: -36 },
      { x: 6, z: -36 },
    ],
    braziers: [
      { x: -5.5, z: -5.5 },
      { x: 5.5, z: -5.5 },
      { x: -11.5, z: -30 },
      { x: 11.5, z: -30 },
      { x: 0.5, z: -52.5 },
      { x: 15.5, z: -52.5 },
    ],
    statues: [
      { x: -5, z: 1 },
      { x: -11, z: -20 },
      { x: 11, z: -40.5 },
    ],
    foes: [
      { foe: "hollow", x: -3, z: -25 },
      { foe: "hollow", x: 4, z: -29 },
      { foe: "mute", x: 0, z: -39 },
      { foe: "hollow", x: 3, z: -57 },
      { foe: "hollow", x: 13, z: -58 },
    ],
    start: { x: 0, z: 4 },
    stair: { x: 8, z: -64 },
  },
  {
    name: "The Listening Gallery",
    rooms: [
      { x: 0, z: 0, width: 12, depth: 12 },
      { x: 0, z: -10, width: 6, depth: 12 },
      { x: 0, z: -31, width: 36, depth: 34 },
      { x: -12, z: -52, width: 6, depth: 12 },
      { x: -12, z: -64, width: 20, depth: 16 },
    ],
    pillars: [-24, -38].flatMap((z) => [-11, 0, 11].map((x) => ({ x, z }))),
    braziers: [
      { x: -4.5, z: -4.5 },
      { x: 4.5, z: -4.5 },
      { x: -16.5, z: -31 },
      { x: 16.5, z: -31 },
      { x: -20.5, z: -57.5 },
      { x: -3.5, z: -57.5 },
    ],
    statues: [
      { x: 16, z: -16 },
      { x: -16, z: -46 },
      { x: 5, z: -46.5 },
    ],
    foes: [
      { foe: "hollow", x: -5, z: -23 },
      { foe: "hollow", x: 5, z: -26 },
      { foe: "mute", x: -14, z: -42 },
      { foe: "mute", x: 14, z: -42 },
      { foe: "hollow", x: -5, z: -41 },
      { foe: "captain", x: -12, z: -65 },
      { foe: "mute", x: -5, z: -68 },
    ],
    start: { x: 0, z: 3 },
    stair: { x: -12, z: -69 },
  },
  {
    name: "The Cold Bell",
    rooms: [{ x: 0, z: 0, width: 12, depth: 12 }, { x: 0, z: -10, width: 6, depth: 12 }, ARENA],
    pillars: ring(6, 13, ARENA, Math.PI / 6),
    braziers: [{ x: -4.5, z: -4.5 }, { x: 4.5, z: -4.5 }, ...ring(4, 25, ARENA, Math.PI / 4)],
    statues: [
      { x: -17, z: -27 },
      { x: 17, z: -41 },
      { x: -4.5, z: 3 },
    ],
    foes: [
      { foe: "edrane", x: 0, z: -36 },
      { foe: "hollow", x: -16, z: -50, waits: true },
      { foe: "hollow", x: 16, z: -50, waits: true },
    ],
    start: { x: 0, z: 3 },
    stair: { x: 0, z: -50 },
    arena: ARENA,
  },
];

const ORIGIN = 700;
const APART = 200;

function shift(plan: FloorPlan, dx: number): FloorPlan {
  const move = <T extends Spot>(spot: T): T => ({ ...spot, x: spot.x + dx });
  return {
    ...plan,
    rooms: plan.rooms.map(move),
    pillars: plan.pillars.map(move),
    braziers: plan.braziers.map(move),
    statues: plan.statues.map(move),
    foes: plan.foes.map(move),
    start: move(plan.start),
    stair: move(plan.stair),
    ...(plan.arena && { arena: move(plan.arena) }),
  };
}

/** Each floor lies far outside the valley, so one set of coordinates serves both. */
export const FLOORS: readonly FloorPlan[] = PLANS.map((plan, i) => shift(plan, ORIGIN + i * APART));

export function isInRoom(room: Room, x: number, z: number, margin: number): boolean {
  return (
    Math.abs(x - room.x) <= room.width / 2 - margin &&
    Math.abs(z - room.z) <= room.depth / 2 - margin
  );
}

export function isOnFloor(plan: FloorPlan, x: number, z: number, margin: number): boolean {
  return plan.rooms.some((room) => isInRoom(room, x, z, margin));
}
