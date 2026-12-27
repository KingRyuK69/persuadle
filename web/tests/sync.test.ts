import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { CloudSave, CloudSaves, StoreResult } from "../src/account/cloud";
import { SaveSync, type SyncMark, type SyncMarks } from "../src/account/SaveSync";
import { type Adventurer, createAdventurer } from "../src/adventure/adventurer";
import type { SaveStore } from "../src/adventure/saves";

class FakeBrowser implements SaveStore {
  constructor(public saved?: Adventurer) {}
  load = () => this.saved;
  save = (adventurer: Adventurer) => {
    this.saved = adventurer;
  };
}

class FakeCloud implements CloudSaves {
  isReachable = true;
  writes = 0;
  constructor(public saved: CloudSave | null = null) {}
  load = async () => (this.isReachable ? this.saved : undefined);
  store = async ({ revision, adventurer }: CloudSave): Promise<StoreResult> => {
    if (!this.isReachable) return { type: "offline" };
    if (revision !== (this.saved?.revision ?? 0)) return { type: "stale" };
    this.writes++;
    this.saved = { revision: revision + 1, adventurer };
    return { type: "stored", revision: revision + 1 };
  };
  delete = async () => {
    this.saved = null;
    return this.isReachable;
  };
}

class FakeMarks implements SyncMarks {
  constructor(public mark?: SyncMark) {}
  load = () => this.mark;
  save = (mark: SyncMark) => {
    this.mark = mark;
  };
}

const mira = createAdventurer("Mira", "suri");
const later = { ...mira, xp: 50 };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("a guest's adventure moves into a new account", async () => {
  const cloud = new FakeCloud();
  const sync = new SaveSync("mira", new FakeBrowser(later), cloud, new FakeMarks());
  expect(await sync.open()).toEqual({ type: "ready", adventurer: later });
  await vi.advanceTimersByTimeAsync(5000);
  expect(cloud.saved).toEqual({ revision: 1, adventurer: later });
});

test("a new device picks up the adventure from the account", async () => {
  const browser = new FakeBrowser();
  const sync = new SaveSync(
    "mira",
    browser,
    new FakeCloud({ revision: 7, adventurer: later }),
    new FakeMarks(),
  );
  expect(await sync.open()).toEqual({ type: "ready", adventurer: later });
  expect(browser.saved).toEqual(later);
});

test("two different adventures are never merged without asking", async () => {
  for (const which of ["here", "cloud"] as const) {
    const cloud = new FakeCloud({ revision: 3, adventurer: later });
    const browser = new FakeBrowser(mira);
    const sync = new SaveSync("mira", browser, cloud, new FakeMarks());
    expect(await sync.open()).toEqual({ type: "choose", here: mira, cloud: later });
    const kept = which === "here" ? mira : later;
    expect(await sync.keep(which)).toEqual(kept);
    await vi.advanceTimersByTimeAsync(5000);
    expect(browser.saved).toEqual(kept);
    expect(cloud.saved?.adventurer).toEqual(kept);
  }
});

test("a burst of progress is sent once", async () => {
  const cloud = new FakeCloud();
  const sync = new SaveSync("mira", new FakeBrowser(), cloud, new FakeMarks());
  await sync.open();
  for (let xp = 0; xp < 20; xp++) sync.save({ ...mira, xp });
  await vi.advanceTimersByTimeAsync(5000);
  expect(cloud.writes).toBe(1);
  expect(cloud.saved?.adventurer.xp).toBe(19);
});

test("progress made offline is kept and sent when the connection returns", async () => {
  const cloud = new FakeCloud();
  const browser = new FakeBrowser();
  const sync = new SaveSync("mira", browser, cloud, new FakeMarks());
  await sync.open();
  cloud.isReachable = false;
  sync.save(later);
  await vi.advanceTimersByTimeAsync(5000);
  expect(sync.status).toBe("offline");
  expect(browser.saved).toEqual(later);
  cloud.isReachable = true;
  await vi.advanceTimersByTimeAsync(16000);
  expect(cloud.saved?.adventurer).toEqual(later);
  expect(sync.status).toBe("saved");
});

test("two devices played at once ask instead of dropping either one's progress", async () => {
  const cloud = new FakeCloud({ revision: 1, adventurer: mira });
  const browser = new FakeBrowser(mira);
  const sync = new SaveSync("mira", browser, cloud, new FakeMarks());
  await sync.open();
  const elsewhere = { ...mira, xp: 90 };
  cloud.saved = { revision: 2, adventurer: elsewhere };
  const onClash = vi.fn();
  sync.onClash = onClash;
  sync.save(later);
  await vi.advanceTimersByTimeAsync(5000);
  expect(onClash).toHaveBeenCalledWith({ type: "choose", here: later, cloud: elsewhere });
  expect(browser.saved).toEqual(later);
  expect(cloud.saved.adventurer).toEqual(elsewhere);
  expect(await sync.keep("here")).toEqual(later);
  await vi.advanceTimersByTimeAsync(5000);
  expect(cloud.saved?.adventurer).toEqual(later);
});

test("two new devices signing in at the same moment do not overwrite each other", async () => {
  const cloud = new FakeCloud();
  const [first, second] = [mira, later].map(
    (adventurer) => new SaveSync("mira", new FakeBrowser(adventurer), cloud, new FakeMarks()),
  ) as [SaveSync, SaveSync];
  const opened = await Promise.all([first.open(), second.open()]);
  expect(opened.map(({ type }) => type).sort()).toEqual(["choose", "ready"]);
});

test("nothing is called saved before the server has it", async () => {
  const cloud = new FakeCloud();
  const sync = new SaveSync("mira", new FakeBrowser(mira), cloud, new FakeMarks());
  expect(sync.status).toBe("saving");
  await sync.open();
  expect(sync.status).toBe("saved");
  expect(cloud.saved?.adventurer).toEqual(mira);
});

test("deleting stops anything still waiting from being sent", async () => {
  const cloud = new FakeCloud({ revision: 1, adventurer: mira });
  const sync = new SaveSync("mira", new FakeBrowser(mira), cloud, new FakeMarks());
  await sync.open();
  sync.save(later);
  expect(await sync.forget()).toBe(true);
  await vi.advanceTimersByTimeAsync(30000);
  expect(cloud.saved).toBeNull();
});

test("a device that is only behind catches up without asking", async () => {
  const marks = new FakeMarks({ account: "mira", save: { revision: 1, adventurer: mira } });
  const cloud = new FakeCloud({ revision: 4, adventurer: later });
  const sync = new SaveSync("mira", new FakeBrowser(mira), cloud, marks);
  expect(await sync.open()).toEqual({ type: "ready", adventurer: later });
});

test("progress from just before the tab closed is sent next time without asking", async () => {
  const marks = new FakeMarks({ account: "mira", save: { revision: 1, adventurer: mira } });
  const cloud = new FakeCloud({ revision: 1, adventurer: mira });
  const sync = new SaveSync("mira", new FakeBrowser(later), cloud, marks);
  expect(await sync.open()).toEqual({ type: "ready", adventurer: later });
  await vi.advanceTimersByTimeAsync(5000);
  expect(cloud.saved?.adventurer).toEqual(later);
});

test("another player's history on this device is never trusted", async () => {
  const marks = new FakeMarks({ account: "someone", save: { revision: 1, adventurer: mira } });
  const cloud = new FakeCloud({ revision: 1, adventurer: later });
  const sync = new SaveSync("mira", new FakeBrowser(mira), cloud, marks);
  expect((await sync.open()).type).toBe("choose");
});

test("a closed sync sends what was waiting and then nothing more", async () => {
  const cloud = new FakeCloud();
  const sync = new SaveSync("mira", new FakeBrowser(), cloud, new FakeMarks());
  await sync.open();
  sync.save(later);
  await sync.close();
  expect(cloud.saved?.adventurer).toEqual(later);
  sync.save({ ...later, xp: 60 });
  await vi.advanceTimersByTimeAsync(60000);
  expect(cloud.writes).toBe(1);
});
