import { type Adventurer, FRIENDS, LOOKS, MAX_BLADE } from "./adventurer";
import { catchUp } from "./quests";

export interface SaveStore {
  load(): Adventurer | undefined;
  save(adventurer: Adventurer): void;
}

const KEY = "persuadle.adventurer";

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Quests were reordered in version 2, so older saves continue from the matching step. */
const OLD_QUEST_STEPS = [0, 1, 1, 2, 4, 5, 6, 6, 7] as const;

/** Version 3 put chapter two where the repeating jobs used to begin. */
const CHAPTER_TWO_STARTS = 7;

function addChapterTwo(saved: Record<string, unknown>): Record<string, unknown> {
  const isPastChapterOne = isCount(saved.questsDone) && saved.questsDone >= CHAPTER_TWO_STARTS;
  return {
    ...saved,
    version: 3,
    ...(isPastChapterOne && { questsDone: CHAPTER_TWO_STARTS, progress: 0 }),
  };
}

function upgrade(saved: Record<string, unknown>): Record<string, unknown> {
  if (saved.version === 2) return addChapterTwo(saved);
  if (saved.version !== 1 || !isCount(saved.questsDone)) return saved;
  const done = saved.questsDone;
  return {
    ...saved,
    version: 3,
    questsDone: OLD_QUEST_STEPS[done] ?? done - 1,
    progress: 0,
    hasHorse: done >= 2,
    friends: done >= 7 ? ["oren"] : [],
    visited: ["town"],
  };
}

export function parseAdventurer(text: string | null): Adventurer | undefined {
  if (!text) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const saved = upgrade(parsed as Record<string, unknown>) as Partial<Adventurer>;
    const isValid =
      saved.version === 3 &&
      typeof saved.name === "string" &&
      LOOKS.some((look) => look === saved.look) &&
      [saved.xp, saved.gold, saved.ore, saved.questsDone, saved.progress, saved.blade].every(
        isCount,
      ) &&
      (saved.blade ?? 0) >= 1 &&
      (saved.blade ?? 0) <= MAX_BLADE &&
      (saved.bestRaceSeconds === null || typeof saved.bestRaceSeconds === "number") &&
      typeof saved.hasHorse === "boolean" &&
      Array.isArray(saved.friends) &&
      saved.friends.every((friend) => FRIENDS.includes(friend)) &&
      Array.isArray(saved.visited) &&
      saved.visited.every((id) => typeof id === "string");
    return isValid ? catchUp(saved as Adventurer) : undefined;
  } catch {
    return undefined;
  }
}

/** Keeps progress in this browser. Private windows may refuse, and the game plays on without saving. */
export class BrowserSaves implements SaveStore {
  load(): Adventurer | undefined {
    try {
      return parseAdventurer(localStorage.getItem(KEY));
    } catch {
      return undefined;
    }
  }

  save(adventurer: Adventurer): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(adventurer));
    } catch {
      return;
    }
  }
}
