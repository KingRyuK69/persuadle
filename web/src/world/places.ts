export interface Spot {
  x: number;
  z: number;
}

export interface Place extends Spot {
  name: string;
  radius: number;
}

export const TOWN: Place = { name: "Lanternrest", x: 0, z: 80, radius: 30 };
export const PLAZA_RADIUS = 13;
export const GUILD_HALL: Spot = { x: 0, z: 101 };
export const GUILD_MASTER: Spot = { x: 0, z: 92.6 };
export const STABLE: Spot = { x: -23, z: 70 };
export const STABLE_KEEPER: Spot = { x: -17.6, z: 71.2 };
export const STABLE_STALL: Spot = { x: -20.6, z: 67.8 };
export const START: Spot = { x: 1.6, z: 66 };

export const OREN: Spot = { x: 0.2, z: -6.6 };
export const DEWFIELD: Place = { name: "Dewfield", x: 66, z: 26, radius: 24 };
export const QUARRY: Place = { name: "Hollow Quarry", x: -72, z: 32, radius: 17 };
export const GLOOP_HOLLOW: Place = { name: "Gloop's Hollow", x: 70, z: -52, radius: 19 };
export const CLEARING: Place = { name: "The Silent Clearing", x: 0, z: -4, radius: 20 };

export const SILENT_STAIR: Place = { name: "The Silent Stair", x: -34, z: -84, radius: 15 };
/** Where the hero stands to go down. */
export const STAIR_DOOR: Spot = { x: -34, z: -85.5 };

export const PLACES: readonly Place[] = [
  TOWN,
  DEWFIELD,
  QUARRY,
  GLOOP_HOLLOW,
  CLEARING,
  SILENT_STAIR,
];

export const RACE_GATES: readonly Spot[] = [
  { x: 17, z: 50 },
  { x: 44, z: 46 },
  { x: 62, z: 24 },
  { x: 58, z: -8 },
  { x: 30, z: -30 },
  { x: -4, z: -40 },
  { x: -36, z: -26 },
  { x: -56, z: 4 },
  { x: -48, z: 34 },
  { x: -18, z: 46 },
  { x: 14, z: 50 },
];

export const ROADS: readonly (readonly Spot[])[] = [
  [
    { x: 0, z: 70 },
    { x: 3, z: 52 },
    { x: -2.5, z: 36 },
    { x: 1.5, z: 20 },
    { x: -1.5, z: 8 },
    { x: 0, z: -4 },
  ],
  [
    { x: 3, z: 54 },
    { x: 22, z: 44 },
    { x: 44, z: 38 },
    { x: 58, z: 30 },
  ],
  [
    { x: 64, z: 18 },
    { x: 74, z: -4 },
    { x: 68, z: -26 },
    { x: 70, z: -42 },
  ],
  [
    { x: 1, z: 55 },
    { x: -20, z: 47 },
    { x: -44, z: 44 },
    { x: -62, z: 36 },
  ],
  [
    { x: 0, z: -12 },
    { x: -5, z: -30 },
    { x: -21, z: -52 },
    { x: -33, z: -74 },
  ],
  [
    { x: -4, z: 72 },
    { x: -20, z: 73 },
  ],
];

export function distanceBetween(a: Spot, b: Spot): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function placeAt(spot: Spot): Place | undefined {
  return PLACES.find((place) => distanceBetween(place, spot) < place.radius);
}
