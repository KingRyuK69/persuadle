import {
  CLEARING,
  DEWFIELD,
  GLOOP_HOLLOW,
  type Place,
  QUARRY,
  RACE_GATES,
  SILENT_STAIR,
  type Spot,
  STABLE_KEEPER,
  START,
  TOWN,
} from "../world/places";

export type PlaceIcon =
  "town" | "slime" | "crystal" | "crown" | "lantern" | "horse" | "ring" | "stair";

export interface PlaceInfo {
  id: string;
  place: Place;
  icon: PlaceIcon;
  about: string;
  todo: string;
  /** Where fast travel lands, or undefined when there is no lantern to travel to. */
  arrival: Spot | undefined;
}

const raceStart = RACE_GATES[0] as Spot;

export const PLACE_INFO: readonly PlaceInfo[] = [
  {
    id: "town",
    place: TOWN,
    icon: "town",
    about: "The last town with its lamps still lit.",
    todo: "Guild hall, stable and market",
    arrival: START,
  },
  {
    id: "stable",
    place: { name: "Toma's Stable", ...STABLE_KEEPER, radius: 5 },
    icon: "horse",
    about: "Toma haggles for sport. He softens for people who ask the right questions.",
    todo: "Buy a horse",
    arrival: undefined,
  },
  {
    id: "dewfield",
    place: DEWFIELD,
    icon: "slime",
    about: "Good farmland, until the slimes found it.",
    todo: "Slimes: levels 1 to 3",
    arrival: { x: 56, z: 34 },
  },
  {
    id: "quarry",
    place: QUARRY,
    icon: "crystal",
    about: "Songstone grows here and hums with lost voices.",
    todo: "Mine songstone",
    arrival: { x: -58, z: 38 },
  },
  {
    id: "race",
    place: { name: "The Lantern Run", ...raceStart, radius: 6 },
    icon: "ring",
    about: "Eleven golden rings, the road riders used to light.",
    todo: "Race on horseback",
    arrival: undefined,
  },
  {
    id: "clearing",
    place: CLEARING,
    icon: "lantern",
    about: "A lantern-keeper stands here, half turned to stone.",
    todo: "Side story: Oren",
    arrival: { x: 0, z: 12 },
  },
  {
    id: "hollow",
    place: GLOOP_HOLLOW,
    icon: "crown",
    about: "Something large has been wearing a crown down here.",
    todo: "Boss: Old Gloop, level 5",
    arrival: { x: 70, z: -31 },
  },
  {
    id: "stair",
    place: SILENT_STAIR,
    icon: "stair",
    about: "Three floors of people who stopped speaking, and the knight who told them to.",
    todo: "Dungeon: Edrane the Unspoken, level 9",
    arrival: { x: -34, z: -74 },
  },
];
