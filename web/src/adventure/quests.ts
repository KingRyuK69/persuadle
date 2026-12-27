import text from "@story/text.json";
import type { EnemyName } from "../world/enemies";
import {
  DEWFIELD,
  GLOOP_HOLLOW,
  GUILD_MASTER,
  QUARRY,
  RACE_GATES,
  SILENT_STAIR,
  type Spot,
  STABLE_KEEPER,
} from "../world/places";
import { type Adventurer, type Deed, type Rank, rankOf } from "./adventurer";
import { SPOILS, type Spoils } from "./spoils";

export interface Quest {
  title: string;
  /** What Maela says through the guild card when the quest begins. */
  brief: string;
  task: string;
  tip: string;
  needs: Deed["type"];
  what?: EnemyName;
  within?: number;
  count: number;
  spot: Spot;
  xp: number;
  gold: number;
}

const RACE_START = RACE_GATES[0] as Spot;

type Words = Pick<Quest, "title" | "brief" | "task" | "tip">;

const words = (quest: number) => text.quests[quest] as Words;
const job = (contract: number) => text.contracts[contract] as Pick<Quest, "title" | "brief">;

export const STORY: readonly Quest[] = [
  {
    ...words(0),
    needs: "registered",
    count: 1,
    spot: GUILD_MASTER,
    xp: 20,
    gold: 20,
  },
  {
    ...words(1),
    needs: "slew",
    what: "slime",
    count: 5,
    spot: DEWFIELD,
    xp: 35,
    gold: 40,
  },
  {
    ...words(2),
    needs: "mined",
    count: 4,
    spot: QUARRY,
    xp: 40,
    gold: 40,
  },
  {
    ...words(3),
    needs: "boughtHorse",
    count: 1,
    spot: STABLE_KEEPER,
    xp: 30,
    gold: 0,
  },
  {
    ...words(4),
    needs: "raced",
    within: 30,
    count: 1,
    spot: RACE_START,
    xp: 50,
    gold: 60,
  },
  {
    ...words(5),
    needs: "slew",
    what: "gloop",
    count: 1,
    spot: GLOOP_HOLLOW,
    xp: 90,
    gold: 120,
  },
  {
    ...words(6),
    needs: "reported",
    count: 1,
    spot: GUILD_MASTER,
    xp: 60,
    gold: 100,
  },
  {
    ...words(7),
    needs: "cleared",
    count: 2,
    spot: SILENT_STAIR,
    xp: 80,
    gold: 90,
  },
  {
    ...words(8),
    needs: "slew",
    what: "edrane",
    count: 1,
    spot: SILENT_STAIR,
    xp: 150,
    gold: 200,
  },
  {
    ...words(9),
    needs: "reported",
    count: 1,
    spot: GUILD_MASTER,
    xp: 60,
    gold: 80,
  },
];

const CHAPTER_ONE_LENGTH = 7;

const CONTRACTS = [
  {
    ...job(0),
    from: STORY[1] as Quest,
    count: 8,
  },
  {
    ...job(1),
    from: STORY[2] as Quest,
    count: 6,
  },
  {
    ...job(2),
    from: STORY[4] as Quest,
    count: 1,
  },
  {
    ...job(3),
    from: STORY[5] as Quest,
    count: 1,
  },
  {
    ...job(4),
    from: STORY[8] as Quest,
    count: 1,
  },
] as const;

export function questFor(questsDone: number): Quest {
  const story = STORY[questsDone];
  if (story) return story;
  const contract = CONTRACTS[(questsDone - STORY.length) % CONTRACTS.length] ?? CONTRACTS[0];
  return { ...contract.from, title: contract.title, brief: contract.brief, count: contract.count };
}

/** Chapter one ends when the road is lit. The Silent Stair opens then. */
export function hasLitTheRoad(questsDone: number): boolean {
  return questsDone >= CHAPTER_ONE_LENGTH;
}

export function chapterOf(questsDone: number): { chapter: string; step: number; steps: number } {
  return hasLitTheRoad(questsDone)
    ? {
        chapter: "Chapter two",
        step: questsDone - CHAPTER_ONE_LENGTH + 1,
        steps: STORY.length - CHAPTER_ONE_LENGTH,
      }
    : { chapter: "Chapter one", step: questsDone + 1, steps: CHAPTER_ONE_LENGTH };
}

export function isStoryDone(questsDone: number): boolean {
  return questsDone >= STORY.length;
}

export interface Outcome {
  adventurer: Adventurer;
  finished: Quest | undefined;
  rankedUp: Rank | undefined;
}

const LOOT: Record<Exclude<Deed["type"], "slew">, Spoils> = {
  registered: { xp: 0, gold: 0, ore: 0 },
  boughtHorse: { xp: 0, gold: 0, ore: 0 },
  cleared: { xp: 25, gold: 25, ore: 2 },
  mined: { xp: 2, gold: 0, ore: 1 },
  raced: { xp: 5, gold: 5, ore: 0 },
  befriended: { xp: 90, gold: 60, ore: 0 },
  reported: { xp: 0, gold: 0, ore: 0 },
};

function advances(quest: Quest, deed: Deed, progress: number): boolean {
  if (deed.type !== quest.needs) return false;
  if (deed.type === "slew") return deed.what === quest.what;
  if (deed.type === "cleared") return deed.floor >= progress;
  if (deed.type === "raced") return deed.seconds <= (quest.within ?? Number.POSITIVE_INFINITY);
  return true;
}

/** Some jobs can be done before anyone asks. Those are ticked off, reward and all. */
export function catchUp(adventurer: Adventurer): Adventurer {
  const quest = questFor(adventurer.questsDone);
  if (quest.needs !== "boughtHorse" || !adventurer.hasHorse) return adventurer;
  return catchUp({
    ...adventurer,
    xp: adventurer.xp + quest.xp,
    gold: adventurer.gold + quest.gold,
    questsDone: adventurer.questsDone + 1,
    progress: 0,
  });
}

export function record(before: Adventurer, deed: Deed): Outcome {
  if (deed.type === "befriended" && before.friends.includes(deed.who)) {
    return { adventurer: before, finished: undefined, rankedUp: undefined };
  }
  const quest = questFor(before.questsDone);
  const loot = deed.type === "slew" ? SPOILS[deed.what] : LOOT[deed.type];
  const progress = before.progress + (advances(quest, deed, before.progress) ? 1 : 0);
  const finished = progress >= quest.count ? quest : undefined;
  const bestRaceSeconds =
    deed.type === "raced"
      ? Math.min(deed.seconds, before.bestRaceSeconds ?? deed.seconds)
      : before.bestRaceSeconds;
  const adventurer = catchUp({
    ...before,
    bestRaceSeconds,
    xp: before.xp + loot.xp + (finished?.xp ?? 0),
    gold:
      before.gold +
      loot.gold +
      (finished?.gold ?? 0) -
      (deed.type === "boughtHorse" ? deed.price : 0),
    hasHorse: before.hasHorse || deed.type === "boughtHorse",
    friends: deed.type === "befriended" ? [...before.friends, deed.who] : before.friends,
    ore: before.ore + loot.ore,
    questsDone: before.questsDone + (finished ? 1 : 0),
    progress: finished ? 0 : progress,
  });
  const rank = rankOf(adventurer.xp).letter;
  return { adventurer, finished, rankedUp: rank === rankOf(before.xp).letter ? undefined : rank };
}
