import type { Adventurer } from "../adventure/adventurer";
import type { SaveStore } from "../adventure/saves";
import type { CloudSave, CloudSaves } from "./cloud";

export type SyncStatus = "saved" | "saving" | "offline" | "refused";

export type OpeningChoice =
  | { type: "ready"; adventurer: Adventurer | undefined }
  | { type: "choose"; here: Adventurer; cloud: Adventurer };

/** What this browser and the account last agreed on. It shows which side has moved since. */
export interface SyncMark {
  account: string;
  save: CloudSave;
}

export interface SyncMarks {
  load(): SyncMark | undefined;
  save(mark: SyncMark): void;
}

const MARK_KEY = "persuadle.synced";

export class BrowserMarks implements SyncMarks {
  load(): SyncMark | undefined {
    try {
      const mark = JSON.parse(localStorage.getItem(MARK_KEY) ?? "null");
      return mark?.account && mark.save?.adventurer ? mark : undefined;
    } catch {
      return undefined;
    }
  }

  save(mark: SyncMark): void {
    try {
      localStorage.setItem(MARK_KEY, JSON.stringify(mark));
    } catch {
      return;
    }
  }
}

const WAIT_MILLISECONDS = 4000;
const RETRY_MILLISECONDS = 15000;

function isSameProgress(a: Adventurer, b: Adventurer): boolean {
  return JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
}

/** Saves in this browser at once and in the cloud soon after. The game never waits for it. */
export class SaveSync {
  status: SyncStatus = "saving";
  onStatus: (status: SyncStatus) => void = () => {};
  /** Another device saved something different while this one was being played. */
  onClash: (choice: OpeningChoice) => void = () => {};

  private revision = 0;
  private latest: Adventurer | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sending: Promise<void> | undefined;
  private isClosed = false;
  private pending: CloudSave | undefined;
  private clash: OpeningChoice | undefined;

  constructor(
    private readonly account: string,
    private readonly browser: SaveStore,
    private readonly cloud: CloudSaves,
    private readonly marks: SyncMarks,
  ) {}

  async open(): Promise<OpeningChoice> {
    const here = this.browser.load();
    const found = await this.cloud.load();
    const mark = this.marks.load();
    const known = mark?.account === this.account ? mark.save : undefined;
    if (found === undefined) {
      this.revision = known?.revision ?? 0;
      this.report("offline");
      return { type: "ready", adventurer: here };
    }
    this.revision = found?.revision ?? 0;
    if (here && (!found || known?.revision === found.revision)) {
      this.save(here);
      await this.flush();
      return this.clash ?? { type: "ready", adventurer: here };
    }
    if (!found) return { type: "ready", adventurer: undefined };
    const isOnlyOlder = here && known && isSameProgress(here, known.adventurer);
    if (here && !isOnlyOlder && !isSameProgress(here, found.adventurer))
      return this.ask(here, found);
    this.adopt(found);
    return { type: "ready", adventurer: found.adventurer };
  }

  /** Settles a choice between two adventures. */
  async keep(which: "here" | "cloud"): Promise<Adventurer | undefined> {
    const here = this.browser.load();
    const cloud = this.pending;
    this.pending = undefined;
    this.clash = undefined;
    if (which === "cloud" && cloud) {
      this.adopt(cloud);
      return cloud.adventurer;
    }
    if (here && (await this.cloud.delete())) {
      this.revision = 0;
      this.save(here);
    }
    return here;
  }

  /** Deletes the cloud copy and stops sending. The copy in this browser stays. */
  async forget(): Promise<boolean> {
    this.stop();
    return this.cloud.delete();
  }

  save(adventurer: Adventurer): void {
    this.browser.save(adventurer);
    if (this.clash) return;
    this.latest = adventurer;
    this.schedule(WAIT_MILLISECONDS);
  }

  /** Sends what is waiting, for when the page is closing. */
  flush(isLeaving = false): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    return this.send(isLeaving);
  }

  /** Sends what is waiting, then never writes again. */
  async close(): Promise<void> {
    await this.flush();
    this.isClosed = true;
    this.stop();
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.latest = undefined;
  }

  private schedule(wait: number): void {
    if (this.isClosed) return;
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      void this.send(false);
    }, wait);
  }

  private async send(isLeaving: boolean): Promise<void> {
    await this.sending;
    const { latest } = this;
    if (!latest) return;
    this.latest = undefined;
    this.sending = this.deliver(latest, isLeaving);
    await this.sending;
    this.sending = undefined;
  }

  private async deliver(adventurer: Adventurer, isLeaving: boolean): Promise<void> {
    this.report("saving");
    const result = await this.cloud.store({ revision: this.revision, adventurer }, isLeaving);
    if (result.type === "stored") {
      this.revision = result.revision;
      this.marks.save({ account: this.account, save: { revision: result.revision, adventurer } });
      this.report("saved");
      if (this.latest) this.schedule(WAIT_MILLISECONDS);
    } else if (result.type === "stale") await this.compare(adventurer);
    else if (result.type === "refused") this.report("refused");
    else {
      this.latest ??= adventurer;
      this.report("offline");
      this.schedule(RETRY_MILLISECONDS);
    }
  }

  private adopt(save: CloudSave): void {
    this.revision = save.revision;
    this.browser.save(save.adventurer);
    this.marks.save({ account: this.account, save });
    this.report("saved");
  }

  private ask(here: Adventurer, found: CloudSave): OpeningChoice {
    this.stop();
    this.pending = found;
    this.clash = { type: "choose", here, cloud: found.adventurer };
    return this.clash;
  }

  private async compare(sent: Adventurer): Promise<void> {
    const found = await this.cloud.load();
    const here = this.latest ?? sent;
    if (!found) {
      this.latest = here;
      if (found === null) this.revision = 0;
      this.report("offline");
      this.schedule(RETRY_MILLISECONDS);
    } else if (isSameProgress(here, found.adventurer)) this.adopt(found);
    else this.onClash(this.ask(here, found));
  }

  private report(status: SyncStatus): void {
    this.status = status;
    this.onStatus(status);
  }
}
