import text from "@story/text.json";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { accounts } from "../account";
import { ServerSaves } from "../account/cloud";
import type { Account } from "../account/ports";
import { BrowserMarks, type OpeningChoice, SaveSync, type SyncStatus } from "../account/SaveSync";
import {
  type Adventurer,
  createAdventurer,
  type Deed,
  type FriendId,
  horsePrice,
  improveBlade,
  rankOf,
} from "../adventure/adventurer";
import { CHARACTERS } from "../adventure/looks";
import { PLACE_INFO } from "../adventure/placeInfo";
import { hasLitTheRoad, type Quest, questFor, record } from "../adventure/quests";
import { BrowserSaves } from "../adventure/saves";
import { createBrowserSpeech } from "../speech/browser";
import { allowSound, Narrator } from "../speech/narrator";
import type { SpeechEngine } from "../speech/ports";
import { Conversation, FULL_TRUST } from "../talk/Conversation";
import { CHARACTERS_TO_TALK_TO } from "../talk/character";
import { wakeServer } from "../talk/client";
import type { AimMode } from "../world/aim";
import type { StickState } from "../world/controls";
import type { DoorId } from "../world/dungeon/Dungeon";
import type { Place } from "../world/places";
import { isQualityName, type QualityName, suggestedQuality } from "../world/quality";
import { buildScenery } from "../world/scenery";
import { type Hud, type NpcId, type Popup, World } from "../world/World";
import { AccountPanel } from "./AccountPanel";
import { ActionButtons } from "./ActionButtons";
import { BigMap } from "./BigMap";
import { ChooseAdventure } from "./ChooseAdventure";
import { ChooseCharacter } from "./ChooseCharacter";
import { GuildCard } from "./GuildCard";
import { GuildDesk } from "./GuildDesk";
import { QuestTracker, Vitals } from "./Hud";
import { LoadingScreen } from "./LoadingScreen";
import { useIsHeldUpright } from "./landscape";
import { MiniMap } from "./MiniMap";
import { PauseMenu } from "./PauseMenu";
import { Popups } from "./Popups";
import { Settings } from "./Settings";
import { TalkPanel } from "./TalkPanel";
import { useRecent } from "./useRecent";

const MORNING = 10.2;
const BYTES_PER_MEGABYTE = 1e6;
const CODE_SHARE = 0.12;
const MOST_POPUPS = 13;
const SCENERY_SHARE = 0.68;
const MESSAGE_MILLISECONDS = 3600;
const BRIEF_MILLISECONDS = 11000;
const BOSS_LINE_MILLISECONDS = 6000;
const DEPTH_MARK = "floor-";
const isTouch = matchMedia("(pointer: coarse)").matches;
const NO_HUD: Hud = {
  health: 1,
  boss: undefined,
  floor: undefined,
  race: undefined,
  targetDistance: undefined,
  targetAngle: 0,
  skillWait: 0,
  energy: 0,
  stamina: 1,
  x: 0,
  z: 0,
  facing: 0,
  yaw: 0,
  bounds: { x: 0, z: 0, radius: 1 },
};

interface Message {
  title: string;
  detail: string;
}

function withNarrator(engine: SpeechEngine): SpeechEngine {
  return { ...engine, voice: new Narrator(engine.voice) };
}

function startOptions() {
  const query = new URLSearchParams(location.search);
  const asked = query.get("quality");
  const hour = Number.parseFloat(query.get("hour") ?? "");
  const [x, z] = (query.get("at") ?? "").split(",").map(Number);
  const floor = Number.parseInt(query.get("floor") ?? "", 10);
  return {
    floor: Number.isFinite(floor) ? floor : undefined,
    quality: isQualityName(asked) ? asked : suggestedQuality(),
    autoQuality: !isQualityName(asked),
    hour: Number.isFinite(hour) ? hour : MORNING,
    holdTime: query.has("hold"),
    start:
      Number.isFinite(x) && Number.isFinite(z) ? { x: x as number, z: z as number } : undefined,
  };
}

const DOORS: Record<DoorId, string> = {
  enter: "Go down the Silent Stair",
  down: "Go deeper",
  leave: "Go back to the valley",
};

function isDoor(near: NpcId | DoorId | undefined): near is DoorId {
  return near !== undefined && near in DOORS;
}

function deepestFloor(visited: readonly string[]): number {
  const mark = visited.find((id) => id.startsWith(DEPTH_MARK));
  return mark ? Number(mark.slice(DEPTH_MARK.length)) : 0;
}

const nobody = () => () => {};

export function Game({ onExit }: { onExit(): void }) {
  const account = useSyncExternalStore(
    accounts?.subscribe ?? nobody,
    accounts?.current ?? (() => undefined),
  );
  return <Adventure key={account?.id ?? "guest"} account={account} onExit={onExit} />;
}

function openSync({ id }: Account, browser: BrowserSaves): SaveSync | undefined {
  if (!accounts) return undefined;
  const cloud = new ServerSaves(accounts.tokenFor.bind(accounts, id));
  return new SaveSync(id, browser, cloud, new BrowserMarks());
}

function Adventure({ account, onExit }: { account: Account | undefined; onExit(): void }) {
  const [browser] = useState(() => new BrowserSaves());
  const [sync] = useState(() => account && openSync(account, browser));
  const [opening, setOpening] = useState<OpeningChoice | undefined>(() =>
    sync ? undefined : { type: "ready", adventurer: browser.load() },
  );
  const [status, setStatus] = useState<SyncStatus>("saving");

  useEffect(() => {
    if (!sync) return;
    let isGone = false;
    sync.onStatus = setStatus;
    sync.onClash = setOpening;
    void sync.open().then((choice) => {
      if (!isGone) setOpening(choice);
    });
    const leave = () => void sync.flush(true);
    addEventListener("pagehide", leave);
    return () => {
      isGone = true;
      removeEventListener("pagehide", leave);
      void sync.close();
    };
  }, [sync]);

  if (!opening) return <LoadingScreen share={0.08} />;
  if (opening.type === "choose") {
    const keep = (which: "here" | "cloud") =>
      void sync?.keep(which).then((adventurer) => setOpening({ type: "ready", adventurer }));
    return <ChooseAdventure here={opening.here} cloud={opening.cloud} onKeep={keep} />;
  }
  if (!opening.adventurer) {
    return (
      <ChooseCharacter
        onChoose={(look) => setOpening({ type: "ready", adventurer: createAdventurer("", look) })}
        onBack={onExit}
      />
    );
  }
  const signOut = async () => {
    await sync?.close();
    await accounts?.signOut();
  };
  const forget = async () => {
    const isDeleted = (await sync?.forget()) ?? false;
    if (isDeleted) await accounts?.signOut();
    return isDeleted;
  };
  return (
    <Valley
      first={opening.adventurer}
      account={account}
      syncStatus={status}
      onDeleteCloudSave={forget}
      onSignOut={signOut}
      onSave={(next) => (sync ?? browser).save(next)}
      onExit={onExit}
    />
  );
}

interface ValleyProps {
  first: Adventurer;
  account: Account | undefined;
  syncStatus: SyncStatus;
  onDeleteCloudSave(): Promise<boolean>;
  onSignOut(): Promise<void>;
  onSave(adventurer: Adventurer): void;
  onExit(): void;
}

function Valley({
  first,
  account,
  syncStatus,
  onDeleteCloudSave,
  onSignOut,
  onSave,
  onExit,
}: ValleyProps) {
  const [showAccount, setShowAccount] = useState(false);
  const keepSave = useRef(onSave);
  keepSave.current = onSave;
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(first);
  const [adventurer, setAdventurer] = useState(first);
  const [world, setWorld] = useState<World>();
  const [failure, setFailure] = useState("");
  const [engine, setEngine] = useState(() => withNarrator(createBrowserSpeech()));
  const [conversations] = useState(() => ({
    oren: new Conversation(CHARACTERS_TO_TALK_TO.oren, engine),
    toma: new Conversation(CHARACTERS_TO_TALK_TO.toma, engine),
  }));
  const [progress, setProgress] = useState(0);
  const [hasBegun, setHasBegun] = useState(() => new URLSearchParams(location.search).has("hold"));
  const [popups, setPopups] = useState<readonly Popup[]>([]);
  const [showMap, setShowMap] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [aim, setAim] = useState<AimMode>("assist");
  const [sensitivity, setSensitivity] = useState(1);
  const isUpright = useIsHeldUpright();
  const [near, setNear] = useState<NpcId | DoorId>();
  const [isDark, setIsDark] = useState(false);
  const [bossLine, setBossLine] = useState<{ text: string }>();
  const [talkingTo, setTalkingTo] = useState<NpcId>();
  const [deskLine, setDeskLine] = useState("");
  const [riding, setRiding] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [stick, setStick] = useState<StickState>();
  const [quality, setQuality] = useState<QualityName>("medium");
  const [hud, setHud] = useState<Hud>(NO_HUD);
  const [message, setMessage] = useState<Message>();
  const [brief, setBrief] = useState<Quest>();
  const [loadedMegabytes, setLoadedMegabytes] = useState<number>();
  const friend: FriendId = talkingTo === "toma" ? "toma" : "oren";
  const conversation = conversations[friend];
  const talk = useSyncExternalStore(conversation.subscribe, conversation.snapshot);
  const orenTrust = useSyncExternalStore(
    conversations.oren.subscribe,
    () => conversations.oren.state.trust,
  );
  const showMessage = useRecent(message, MESSAGE_MILLISECONDS);
  const showBossLine = useRecent(bossLine, BOSS_LINE_MILLISECONDS);
  const showBrief = useRecent(brief, BRIEF_MILLISECONDS);
  const isRegistered = adventurer.questsDone > 0;

  const say = useCallback(
    (text: string) => {
      engine.voice?.cancel();
      void engine.voice?.prepare({ text })();
    },
    [engine],
  );

  const announce = useCallback(
    (quest: Quest) => {
      setBrief(quest);
      say(quest.brief);
    },
    [say],
  );

  const update = useCallback((next: Adventurer) => {
    latest.current = next;
    setAdventurer(next);
    keepSave.current(next);
  }, []);

  const onDeed = useCallback(
    (deed: Deed) => {
      const { adventurer: next, finished, rankedUp } = record(latest.current, deed);
      update(next);
      if (rankedUp)
        setMessage({ title: `Rank ${rankedUp}`, detail: "Your guild card has been stamped." });
      else if (finished)
        setMessage({
          title: finished.title,
          detail: `Done. +${finished.xp} XP, +${finished.gold} glims`,
        });
      else if (deed.type === "raced")
        setMessage({
          title: `${deed.seconds.toFixed(1)} seconds`,
          detail: "Not quite. Gallop all the way and cut the corners.",
        });
      if (finished) announce(questFor(next.questsDone));
    },
    [announce, update],
  );

  const onPlace = useCallback(
    (place: Place) => {
      setMessage({ title: place.name, detail: "" });
      const info = PLACE_INFO.find((known) => known.place.name === place.name);
      const { visited } = latest.current;
      if (info && !visited.includes(info.id))
        update({ ...latest.current, visited: [...visited, info.id] });
    },
    [update],
  );

  const onDepth = useCallback(
    (floor: number) => {
      const visited = latest.current.visited.filter((id) => !id.startsWith(DEPTH_MARK));
      update({
        ...latest.current,
        visited: floor > 0 ? [...visited, `${DEPTH_MARK}${floor}`] : visited,
      });
    },
    [update],
  );

  const onBossLine = useCallback(
    (text: string) => {
      setBrief(undefined);
      setBossLine({ text });
      say(text);
    },
    [say],
  );

  const events = useRef({ onDeed, onPlace, onDepth, onBossLine });
  events.current = { onDeed, onPlace, onDepth, onBossLine };

  useEffect(() => {
    if (!canvas.current) return;
    wakeServer();
    const { look, blade, questsDone, hasHorse, friends, visited } = latest.current;
    const surface = canvas.current;
    let created: World | undefined;
    let isGone = false;
    const open = async () => {
      const scenery = await buildScenery((share) =>
        setProgress(CODE_SHARE + share * SCENERY_SHARE),
      );
      if (isGone) return;
      const { outfit, element } = CHARACTERS[look];
      created = new World(
        surface,
        scenery,
        {
          ...startOptions(),
          outfit,
          element,
          blade,
          questsDone,
          hasHorse,
          isStairOpen: hasLitTheRoad(questsDone),
          deepestFloor: deepestFloor(visited),
        },
        {
          onPopup: (popup) => setPopups((shown) => [...shown.slice(-MOST_POPUPS), popup]),
          onNear: setNear,
          onStick: setStick,
          onQuality: setQuality,
          onHud: setHud,
          onRiding: setRiding,
          onDeed: (deed) => events.current.onDeed(deed),
          onPlace: (place: Place) => events.current.onPlace(place),
          onNotice: (detail) => setMessage({ title: "", detail }),
          onVeil: setIsDark,
          onBossLine: (line) => events.current.onBossLine(line),
          onDepth: (floor) => events.current.onDepth(floor),
        },
      );
      if (friends.includes("oren")) created.setTrust(FULL_TRUST);
      await created.start();
      if (isGone) {
        created.dispose();
        return;
      }
      setProgress(1);
      setWorld(created);
    };
    open().catch(() =>
      setFailure(
        "This browser can't draw the world. Try a recent version of Chrome, Edge, Safari or Firefox.",
      ),
    );
    return () => {
      isGone = true;
      created?.dispose();
    };
  }, []);

  useEffect(() => {
    if (world && hasBegun) announce(questFor(latest.current.questsDone));
  }, [world, hasBegun, announce]);
  useEffect(() => {
    addEventListener("pointerup", allowSound, { once: true });
    addEventListener("keyup", allowSound, { once: true });
    return () => {
      removeEventListener("pointerup", allowSound);
      removeEventListener("keyup", allowSound);
    };
  }, []);

  useEffect(
    () => world?.setGoal(questFor(adventurer.questsDone).spot),
    [world, adventurer.questsDone],
  );
  useEffect(() => world?.setBlade(adventurer.blade), [world, adventurer.blade]);
  useEffect(
    () =>
      world?.setProgress(
        adventurer.questsDone,
        adventurer.hasHorse,
        hasLitTheRoad(adventurer.questsDone),
      ),
    [world, adventurer.questsDone, adventurer.hasHorse],
  );
  useEffect(() => world?.setAim(aim), [world, aim]);
  useEffect(() => {
    if (world) world.controls.sensitivity = sensitivity;
  }, [world, sensitivity]);
  useEffect(() => {
    if (world && !talkingTo)
      world.controls.enabled =
        hasBegun &&
        !showMap &&
        !showCard &&
        !showSettings &&
        !isPaused &&
        !showAccount &&
        !isUpright;
  }, [
    world,
    hasBegun,
    talkingTo,
    showMap,
    showCard,
    showSettings,
    isPaused,
    showAccount,
    isUpright,
  ]);
  useEffect(() => {
    if (world) world.controls.onEscape = () => setIsPaused(true);
  }, [world]);
  useEffect(() => world?.talkTo(talkingTo), [world, talkingTo]);
  useEffect(
    () => world?.setSpeaking(talkingTo === "maela" || talk.status === "speaking"),
    [world, talkingTo, talk.status],
  );
  useEffect(() => {
    if (!latest.current.friends.includes("oren")) world?.setTrust(orenTrust);
  }, [world, orenTrust]);

  const beginTalk = useCallback(
    (npc: NpcId) => {
      setShowSettings(false);
      setBrief(undefined);
      setTalkingTo(npc);
      if (npc !== "maela") {
        conversations[npc].begin();
        return;
      }
      const quest = questFor(latest.current.questsDone);
      const line =
        quest.needs === "registered"
          ? text.maela.register
          : quest.needs === "reported"
            ? text.maela.welcome
            : text.maela.idle;
      setDeskLine(line);
      say(line);
      if (quest.needs === "reported") onDeed({ type: "reported" });
    },
    [conversations, onDeed, say],
  );

  const closeScreens = useCallback(() => {
    setShowCard(false);
    setShowSettings(false);
    setShowMap(false);
    setIsPaused(false);
    setShowAccount(false);
  }, []);

  const leaveTalk = useCallback(() => {
    if (talkingTo === "oren" || talkingTo === "toma") {
      conversations[talkingTo].leave();
      if (conversations[talkingTo].state.status === "freed")
        onDeed({ type: "befriended", who: talkingTo });
    }
    setTalkingTo(undefined);
  }, [conversations, onDeed, talkingTo]);

  const register = (name: string) => {
    update({ ...latest.current, name: createAdventurer(name, latest.current.look).name });
    onDeed({ type: "registered" });
    setTalkingTo(undefined);
    setShowCard(true);
  };

  const openFromMenu = (show: (open: boolean) => void) => () => {
    closeScreens();
    show(true);
  };

  const price = horsePrice(
    adventurer.friends.includes("toma") ? FULL_TRUST : conversations.toma.state.trust,
  );
  const buyHorse = () => {
    if (latest.current.gold < price) return;
    leaveTalk();
    onDeed({ type: "boughtHorse", price });
    world?.sounds.play("win");
  };

  const improve = () => {
    update(improveBlade(latest.current));
    world?.sounds.play("win");
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement && event.code !== "Escape") return;
      if (event.code === "Escape") {
        if (talkingTo) leaveTalk();
        else if (showMap || showCard || showSettings || showAccount) closeScreens();
        else setIsPaused((paused) => !paused);
      } else if (talkingTo || isPaused || event.repeat) return;
      else if (event.code === "KeyF" && near) {
        event.preventDefault();
        if (isDoor(near)) void world?.goThroughDoor();
        else beginTalk(near);
      } else if (event.code === "KeyZ") world?.toggleHorse();
      else if (event.code === "KeyC") setShowCard((open) => !open);
      else if (event.code === "KeyM") setShowMap((open) => !open);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [
    near,
    talkingTo,
    world,
    beginTalk,
    leaveTalk,
    closeScreens,
    isPaused,
    showMap,
    showCard,
    showSettings,
    showAccount,
  ]);

  const loadDeviceSpeech = async () => {
    setLoadedMegabytes(0);
    try {
      const { loadDeviceSpeech: load } = await import("../speech/device");
      const loaded = withNarrator(
        await load((bytes) => setLoadedMegabytes(Math.round(bytes / BYTES_PER_MEGABYTE))),
      );
      for (const each of Object.values(conversations)) each.engine = loaded;
      setEngine(loaded);
    } catch {
      setMessage({
        title: "",
        detail: "Natural voices couldn't be loaded, so your browser's voice stays on.",
      });
    } finally {
      setLoadedMegabytes(undefined);
    }
  };

  const quest = questFor(adventurer.questsDone);
  const isPlaying = world !== undefined && hasBegun && !talkingTo;
  const corner =
    "grid h-11 min-w-11 place-items-center rounded-full bg-night/60 px-3 text-sm hover:bg-night/85";
  const nearLabel = isDoor(near)
    ? DOORS[near]
    : near && `Talk to ${near === "maela" ? "Maela" : CHARACTERS_TO_TALK_TO[near].name}`;
  const buyButton = !adventurer.hasHorse && talkingTo === "toma" && (
    <button
      type="button"
      disabled={adventurer.gold < price}
      onClick={buyHorse}
      className="rounded-full bg-ember px-6 py-2.5 font-semibold text-night hover:bg-parchment disabled:bg-parchment/20 disabled:text-parchment/80"
    >
      {adventurer.gold < price
        ? `Bramble costs ${price} glims. You have ${adventurer.gold}`
        : `Buy Bramble for ${price} glims`}
    </button>
  );
  return (
    <main className="relative h-full overflow-hidden select-none">
      <canvas
        ref={canvas}
        aria-label="The valley, seen from behind your character"
        className="absolute inset-0 size-full"
      />
      <div aria-hidden="true" className="vignette pointer-events-none absolute inset-0" />

      {failure && (
        <p
          role="alert"
          className="absolute inset-0 z-50 grid place-items-center bg-night p-8 text-center font-story text-2xl text-balance"
        >
          {failure}
        </p>
      )}
      {!(world && hasBegun) && !failure && (
        <LoadingScreen
          share={progress}
          {...(world && {
            onBegin: () => {
              allowSound();
              setHasBegun(true);
            },
          })}
        />
      )}

      {isPlaying && (
        <>
          <Popups popups={popups} />
          <Vitals hud={hud} name={`${adventurer.name} · Rank ${rankOf(adventurer.xp).letter}`} />
          <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] flex items-start gap-3">
            <div className="lg:fixed lg:bottom-8 lg:left-6">
              <MiniMap
                hud={hud}
                goal={quest.spot}
                visited={adventurer.visited}
                onOpen={() => setShowMap(true)}
              />
            </div>
            <QuestTracker adventurer={adventurer} hud={hud} />
          </div>
          <nav
            aria-label="Menu"
            className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] flex gap-2"
          >
            <span
              className={`${corner} pointer-events-none flex! items-center gap-1.5 tabular-nums`}
            >
              <span
                aria-hidden="true"
                className="size-3.5 rounded-full border-2 border-[#a86f14] bg-ember"
              />
              <span className="sr-only">Glims: </span>
              {adventurer.gold}
            </span>
            {adventurer.hasHorse && (
              <button type="button" onClick={() => world.toggleHorse()} className={corner}>
                {riding ? "Get off" : "Horse"}
                {!isTouch && <kbd className="sr-only">Z</kbd>}
              </button>
            )}
            {isRegistered && (
              <button type="button" onClick={() => setShowCard(true)} className={corner}>
                Card
              </button>
            )}
            <button
              type="button"
              aria-label="Menu"
              onClick={() => setIsPaused(true)}
              className={corner}
            >
              <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
                <path
                  d="M4 6h16M4 12h16M4 18h16"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </nav>
          <ActionButtons
            hud={hud}
            element={CHARACTERS[adventurer.look].element}
            isTouch={isTouch}
            riding={riding}
            onAction={(action) => world.controls.press(action)}
          />
          {near && !isDark && (
            <button
              type="button"
              onClick={() => (isDoor(near) ? void world.goThroughDoor() : beginTalk(near))}
              className="rise absolute top-1/2 right-[26%] z-10 rounded-full bg-night/85 px-5 py-3 font-story text-lg hover:bg-night"
            >
              {nearLabel}
              {!isTouch && (
                <kbd className="ml-3 rounded-md bg-parchment/20 px-2 py-0.5 font-plain text-sm">
                  F
                </kbd>
              )}
            </button>
          )}
          {!isTouch &&
            !hud.race &&
            !world.controls.isMouseCaptured &&
            !showCard &&
            !showMap &&
            !showSettings && (
              <p className="legible pointer-events-none absolute inset-x-0 bottom-24 text-center text-sm">
                Click to look around with the mouse. Hold Alt to free it.
              </p>
            )}
        </>
      )}

      {showMessage && message && !talkingTo && !showMap && (
        <div
          role="status"
          className="rise pointer-events-none absolute inset-x-4 top-[24%] text-center"
        >
          {message.title && (
            <p className="legible font-story text-3xl lg:text-5xl">{message.title}</p>
          )}
          {message.detail && (
            <p className="legible mt-1 text-parchment lg:text-lg">{message.detail}</p>
          )}
        </div>
      )}
      {showBrief && brief && isPlaying && !showCard && !showMap && !showSettings && !isPaused && (
        <aside
          aria-label="Message from Maela"
          className="rise absolute top-14 right-[max(0.75rem,env(safe-area-inset-right))] z-10 flex max-h-26 w-[min(20rem,38vw)] items-start overflow-y-auto lg:max-h-none gap-1 rounded-2xl bg-night/80 py-2 pr-0.5 pl-3 lg:top-20 lg:w-96 lg:py-3 lg:pl-4"
        >
          <div className="min-w-0 flex-1">
            <p className="font-story text-sm leading-snug lg:text-lg">
              <span className="text-ember">Maela: </span>
              {brief.brief}
            </p>
            <p className="mt-1 hidden text-parchment/85 lg:block lg:text-sm">{brief.tip}</p>
          </div>
          <button
            type="button"
            aria-label="Close the message"
            onClick={() => setBrief(undefined)}
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-parchment/15"
          >
            <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
              <path
                d="M5 5 19 19M19 5 5 19"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </aside>
      )}

      {showBossLine && bossLine && isPlaying && (
        <p
          role="status"
          className="legible rise pointer-events-none absolute inset-x-6 bottom-[26%] z-10 mx-auto max-w-2xl text-center font-story text-xl text-balance italic lg:text-3xl"
        >
          “{bossLine.text}”
        </p>
      )}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 bg-[#050406] transition-opacity duration-400 ${isDark ? "opacity-100" : "opacity-0"}`}
      />

      {stick && isPlaying && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute size-28 -translate-1/2 rounded-full border border-parchment/40 bg-night/25"
          style={{ left: stick.originX, top: stick.originY }}
        >
          <div
            className="absolute top-1/2 left-1/2 size-12 -translate-1/2 rounded-full bg-parchment/70"
            style={{ marginLeft: stick.x, marginTop: stick.y }}
          />
        </div>
      )}
      {(talkingTo === "oren" || talkingTo === "toma") && (
        <TalkPanel
          key={talkingTo}
          character={CHARACTERS_TO_TALK_TO[talkingTo]}
          conversation={conversation}
          state={talk}
          onClose={leaveTalk}
          choices={buyButton}
          ending={
            buyButton || (
              <button
                type="button"
                onClick={leaveTalk}
                className="rounded-full bg-ember px-6 py-3 font-semibold text-night hover:bg-parchment"
              >
                {talkingTo === "oren" ? "Light the road home" : "Thank him"}
              </button>
            )
          }
        />
      )}
      {talkingTo === "maela" && (
        <GuildDesk
          adventurer={adventurer}
          isRegistered={isRegistered}
          line={deskLine}
          onRegister={register}
          onLeave={leaveTalk}
          onOpenCard={() => {
            setTalkingTo(undefined);
            setShowCard(true);
          }}
        />
      )}
      {showCard && (
        <GuildCard
          adventurer={adventurer}
          onImproveBlade={improve}
          onClose={() => setShowCard(false)}
        />
      )}
      {showMap && world && (
        <BigMap
          hud={hud}
          goal={quest.spot}
          questsDone={adventurer.questsDone}
          visited={adventurer.visited}
          onClose={() => setShowMap(false)}
          onTravel={(spot) => {
            setShowMap(false);
            world.travelTo(spot);
          }}
        />
      )}
      {showSettings && world && !talkingTo && (
        <Settings
          world={world}
          quality={quality}
          engine={engine}
          loadedMegabytes={loadedMegabytes}
          onUseDeviceSpeech={loadDeviceSpeech}
          aim={aim}
          onAim={setAim}
          sensitivity={sensitivity}
          onSensitivity={setSensitivity}
          onExit={onExit}
          onClose={() => setShowSettings(false)}
        />
      )}
      {isPaused && world && !talkingTo && (
        <PauseMenu
          hasCard={isRegistered}
          onResume={closeScreens}
          onMap={openFromMenu(setShowMap)}
          onCard={openFromMenu(setShowCard)}
          onSettings={openFromMenu(setShowSettings)}
          accountLabel={accounts && (account ? "Account" : "Sign in")}
          onAccount={openFromMenu(setShowAccount)}
          onHome={onExit}
        />
      )}
      {showAccount && accounts && (
        <AccountPanel
          accounts={accounts}
          account={account}
          status={syncStatus}
          adventurer={adventurer}
          onDeleteCloudSave={onDeleteCloudSave}
          onSignOut={onSignOut}
          onClose={closeScreens}
        />
      )}
      {isUpright && (
        <div
          role="alert"
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-night p-8 text-center"
        >
          <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            className="size-24 text-ember"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.500"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="8" y="22" width="48" height="26" rx="5" />
            <path d="M20 12c8-6 18-5 25 1M45 5v8h-8" />
          </svg>
          <p className="font-story text-2xl text-balance">Turn your phone sideways</p>
          <p className="max-w-xs text-parchment/85">
            If the screen doesn't turn, switch off the rotation lock in your phone's quick settings.
          </p>
        </div>
      )}
    </main>
  );
}
