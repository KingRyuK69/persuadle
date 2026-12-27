import { createDistance } from "./distance";
import { createGrass } from "./grass";
import { createGround } from "./ground";
import { createLantern } from "./lantern";
import { createMotes } from "./motes";
import { createScatter, createStoneCircle } from "./scatter";
import { createSky } from "./sky";
import { Songstone } from "./songstone";
import { createTown } from "./town";
import { createTrees } from "./trees";
import { createWater } from "./water";

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/** Builds the land one part at a time, so the loading screen keeps moving. */
export async function buildScenery(report: (share: number) => void) {
  let done = 0;
  const parts = 11;
  const step = async <T>(build: () => T): Promise<T> => {
    const part = build();
    done++;
    report(done / parts);
    await nextFrame();
    return part;
  };
  return {
    sky: await step(createSky),
    ground: await step(createGround),
    water: await step(createWater),
    grass: await step(createGrass),
    trees: await step(createTrees),
    town: await step(createTown),
    scatter: await step(createScatter),
    circle: await step(createStoneCircle),
    distance: await step(createDistance),
    motes: await step(createMotes),
    lantern: createLantern(),
    songstone: await step(() => new Songstone()),
  };
}

export type Scenery = Awaited<ReturnType<typeof buildScenery>>;
