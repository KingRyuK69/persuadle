import {
  name as orenName,
  opening_line as orenOpening,
  starting_trust as orenTrust,
} from "@scenes/oren.json";
import {
  name as tomaName,
  opening_line as tomaOpening,
  starting_trust as tomaTrust,
} from "@scenes/toma.json";
import text from "@story/text.json";
import type { FriendId } from "../adventure/adventurer";

export interface Hint {
  upTo: number;
  tip: string;
  tries: readonly string[];
}

export interface Character {
  id: FriendId;
  name: string;
  role: string;
  openingLine: string;
  startingTrust: number;
  hints: readonly Hint[];
}

export const CHARACTERS_TO_TALK_TO: Record<FriendId, Character> = {
  oren: {
    id: "oren",
    name: orenName,
    role: "Lantern-keeper",
    openingLine: orenOpening,
    startingTrust: orenTrust,
    hints: text.hints.oren,
  },
  toma: {
    id: "toma",
    name: tomaName,
    role: "Stable keeper",
    openingLine: tomaOpening,
    startingTrust: tomaTrust,
    hints: text.hints.toma,
  },
};

export function hintFor(character: Character, trust: number): Hint {
  return character.hints.find((hint) => trust < hint.upTo) ?? (character.hints[0] as Hint);
}
