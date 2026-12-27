import type { Outfit } from "../world/figure";
import type { Element } from "../world/magic";
import type { Look } from "./adventurer";

export const CHARACTERS: Record<
  Look,
  { name: string; line: string; element: Element; outfit: Outfit }
> = {
  wren: {
    name: "Wren",
    element: "wind",
    line: "Raised by riders. Never sits still.",
    outfit: {
      soft: true,
      eyes: "#2f8f7a",
      skin: "#d79f78",
      hair: "#33211c",
      tunic: "#d8c7a0",
      trousers: "#5b4a3c",
      cloak: "#23576b",
      trim: "#c58f3d",
    },
  },
  kai: {
    name: "Kai",
    element: "fire",
    line: "A baker's child who hits things very well.",
    outfit: {
      eyes: "#c2571f",
      skin: "#8d5a3b",
      hair: "#1d1513",
      tunic: "#e9dfcb",
      trousers: "#3d3a44",
      cloak: "#a8382f",
      trim: "#e0a83c",
    },
  },
  suri: {
    name: "Suri",
    element: "water",
    line: "Reads too much. Usually right.",
    outfit: {
      soft: true,
      eyes: "#7b4fd0",
      skin: "#c68a5e",
      hair: "#2b1a2e",
      tunic: "#cfd8c4",
      trousers: "#4a4038",
      cloak: "#5d3f7d",
      trim: "#d9c27a",
      longHair: true,
    },
  },
  ash: {
    name: "Ash",
    element: "dark",
    line: "Came from the Hush. Doesn't say how.",
    outfit: {
      eyes: "#8b1f3d",
      skin: "#eac3a4",
      hair: "#d8d3cf",
      tunic: "#4b5058",
      trousers: "#2c2e35",
      cloak: "#2f5a43",
      trim: "#a9b4bd",
      longHair: true,
    },
  },
};
