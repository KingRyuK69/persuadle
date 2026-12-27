import text from "@story/text.json";
import { expect, test } from "vitest";
import {
  canImproveBlade,
  createAdventurer,
  type Deed,
  horsePrice,
  improveBlade,
  rankOf,
} from "../src/adventure/adventurer";
import { isStoryDone, type Quest, questFor, record, STORY } from "../src/adventure/quests";
import { parseAdventurer } from "../src/adventure/saves";
import type { EnemyName } from "../src/world/enemies";

const WHOLE_STORY: Deed[] = [
  { type: "registered" },
  ...Array<Deed>(5).fill({ type: "slew", what: "slime" }),
  ...Array<Deed>(4).fill({ type: "mined" }),
  { type: "boughtHorse", price: horsePrice(45) },
  { type: "raced", seconds: 28 },
  { type: "slew", what: "gloop" },
  { type: "reported" },
  { type: "cleared", floor: 0 },
  { type: "cleared", floor: 1 },
  { type: "slew", what: "edrane" },
  { type: "reported" },
];

test("both chapters can be finished in order, and contracts follow", () => {
  let adventurer = createAdventurer("Mira", "suri");
  for (const deed of WHOLE_STORY) adventurer = record(adventurer, deed).adventurer;
  expect(adventurer.questsDone).toBe(STORY.length);
  expect(rankOf(adventurer.xp).letter).toBe("B");
  expect(adventurer.gold).toBeGreaterThanOrEqual(0);
  expect(adventurer.hasHorse).toBe(true);
  expect(questFor(adventurer.questsDone).title).toBe(text.contracts[0]?.title);
  for (let i = 0; i < 9; i++) expect(questFor(STORY.length + i).count).toBeGreaterThan(0);
});

test("the wrong deed gives its loot but does not move the quest", () => {
  const hunting = { ...createAdventurer("A", "kai"), questsDone: 1 };
  const mined = record(hunting, { type: "mined" }).adventurer;
  expect(mined).toMatchObject({ questsDone: 1, progress: 0, ore: 1 });
  expect(record(hunting, { type: "slew", what: "gloop" }).adventurer.progress).toBe(0);
  expect(record(hunting, { type: "slew", what: "slime" }).adventurer.progress).toBe(1);
});

test("a slow race counts as a time but not as a win", () => {
  const racing = { ...createAdventurer("A", "ash"), questsDone: 4, bestRaceSeconds: 70 };
  const slow = record(racing, { type: "raced", seconds: 31 });
  expect(slow.finished).toBeUndefined();
  expect(slow.adventurer.bestRaceSeconds).toBe(31);
  expect(record(racing, { type: "raced", seconds: 30 }).finished?.title).toBe(
    text.quests[4]?.title,
  );
});

test("rank-ups are announced once, when the line is crossed", () => {
  const nearly = { ...createAdventurer("A", "wren"), questsDone: 1, xp: 57 };
  const crossed = record(nearly, { type: "slew", what: "slime" });
  expect(crossed.rankedUp).toBe("E");
  expect(record(crossed.adventurer, { type: "slew", what: "slime" }).rankedUp).toBeUndefined();
  expect(rankOf(99999)).toMatchObject({ letter: "S", share: 1, next: undefined });
});

test("a blade can only be improved when it is paid for", () => {
  const poor = createAdventurer("A", "wren");
  expect(improveBlade(poor)).toBe(poor);
  const rich = { ...poor, ore: 4, gold: 30 };
  expect(improveBlade(rich)).toMatchObject({ blade: 2, ore: 0, gold: 5 });
  expect(canImproveBlade({ ...rich, blade: 6, ore: 99, gold: 999 })).toBe(false);
});

test("the story pays for the first blade by the time it is suggested", () => {
  let adventurer = createAdventurer("A", "wren");
  for (const deed of WHOLE_STORY.slice(0, 10)) adventurer = record(adventurer, deed).adventurer;
  expect(canImproveBlade(adventurer)).toBe(true);
});

test("saves survive a round trip, and damaged ones are ignored", () => {
  const saved = createAdventurer("  A very long name indeed  ", "kai");
  expect(saved.name).toHaveLength(16);
  expect(parseAdventurer(JSON.stringify(saved))).toEqual(saved);
  for (const bad of [
    null,
    "",
    "{",
    "null",
    "[]",
    '{"version":1}',
    JSON.stringify({ ...saved, gold: -5 }),
    JSON.stringify({ ...saved, look: "gandalf" }),
  ]) {
    expect(parseAdventurer(bad)).toBeUndefined();
  }
});

test("nobody can afford the horse at full price in time, but kindness makes it affordable", () => {
  let adventurer = createAdventurer("A", "wren");
  for (const deed of WHOLE_STORY.slice(0, 10)) adventurer = record(adventurer, deed).adventurer;
  expect(adventurer.hasHorse).toBe(false);
  expect(adventurer.gold).toBeLessThan(horsePrice(10));
  expect(adventurer.gold).toBeGreaterThanOrEqual(horsePrice(60));
  expect(horsePrice(100)).toBe(80);
});

test("a friend is rewarded once", () => {
  const once = record(createAdventurer("A", "ash"), { type: "befriended", who: "oren" }).adventurer;
  expect(once.xp).toBeGreaterThan(0);
  expect(record(once, { type: "befriended", who: "oren" }).adventurer).toBe(once);
});

test("saves from the first version keep their progress and their horse", () => {
  const old = {
    version: 1,
    name: "Mira",
    look: "kai",
    xp: 300,
    gold: 90,
    ore: 3,
    blade: 2,
    progress: 2,
    bestRaceSeconds: 41,
  };
  expect(parseAdventurer(JSON.stringify({ ...old, questsDone: 1 }))).toMatchObject({
    version: 3,
    questsDone: 1,
    hasHorse: false,
  });
  expect(parseAdventurer(JSON.stringify({ ...old, questsDone: 4 }))).toMatchObject({
    questsDone: 4,
    hasHorse: true,
    xp: 300,
    blade: 2,
  });
  expect(parseAdventurer(JSON.stringify({ ...old, questsDone: 8 }))).toMatchObject({
    questsDone: 7,
    friends: ["oren"],
  });
});

test("players who were on repeating jobs begin chapter two, and nobody else moves", () => {
  const { version: _, ...old } = createAdventurer("Mira", "kai");
  const load = (questsDone: number) =>
    parseAdventurer(JSON.stringify({ ...old, version: 2, questsDone, progress: 5, xp: 500 }));
  expect(load(12)).toMatchObject({ version: 3, questsDone: 7, progress: 0, xp: 500 });
  expect(load(3)).toMatchObject({ version: 3, questsDone: 3, progress: 5 });
});

test("clearing the first floor twice is not clearing two floors", () => {
  const start = { ...createAdventurer("A", "kai"), questsDone: 7 };
  const once = record(start, { type: "cleared", floor: 0 }).adventurer;
  const twice = record(once, { type: "cleared", floor: 0 }).adventurer;
  expect(twice).toMatchObject({ questsDone: 7, progress: 1 });
  expect(record(twice, { type: "cleared", floor: 1 }).adventurer.questsDone).toBe(8);
});

test("no order of doing things can leave the story stuck", () => {
  const deedFor = (quest: Quest, progress: number): Deed => {
    if (quest.needs === "slew") return { type: "slew", what: quest.what as EnemyName };
    if (quest.needs === "cleared") return { type: "cleared", floor: progress };
    if (quest.needs === "raced") return { type: "raced", seconds: 20 };
    if (quest.needs === "boughtHorse") return { type: "boughtHorse", price: 80 };
    return { type: quest.needs } as Deed;
  };
  for (let boughtAfter = 0; boughtAfter < 4; boughtAfter++) {
    let adventurer = createAdventurer("Early", "kai");
    for (let step = 0; step < 60 && !isStoryDone(adventurer.questsDone); step++) {
      if (!adventurer.hasHorse && adventurer.questsDone >= boughtAfter)
        adventurer = record(adventurer, { type: "boughtHorse", price: 80 }).adventurer;
      const quest = questFor(adventurer.questsDone);
      expect(quest.needs === "boughtHorse" && adventurer.hasHorse).toBe(false);
      adventurer = record(adventurer, deedFor(quest, adventurer.progress)).adventurer;
    }
    expect(isStoryDone(adventurer.questsDone)).toBe(true);
  }
});

test("a save stuck on buying the horse carries on, with its reward", () => {
  const stuck = { ...createAdventurer("Stuck", "kai"), questsDone: 3, hasHorse: true, xp: 100 };
  const saved = parseAdventurer(JSON.stringify(stuck));
  expect(saved?.questsDone).toBe(4);
  expect(saved?.xp).toBe(130);
});
