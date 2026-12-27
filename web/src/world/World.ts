import text from "@story/text.json";
import { Group, Vector3 } from "three";
import type { Deed } from "../adventure/adventurer";
import { SPOILS } from "../adventure/spoils";
import { type AimMode, chooseTarget } from "./aim";
import { type Barrier, createBarrier } from "./barrier";
import { type Action, Controls, type StickState } from "./controls";
import { daylightAt } from "./daylight";
import { type DoorId, DUNGEON_OBSTACLES, Dungeon, type FloorHud } from "./dungeon/Dungeon";
import { createDoorway } from "./dungeon/doorway";
import type { FoeEvent } from "./dungeon/Foes";
import { createBeacon, Sparks } from "./effects";
import { shared } from "./enchant";
import type { Enemies, EnemyName, Impact } from "./enemies";
import { createFigure, type Figure, HIP_HEIGHT, type Outfit } from "./figure";
import { groundHeight } from "./ground";
import { createHorse, SADDLE_HEIGHT } from "./horse";
import { BURST_RADIUS, ELEMENTS, type Element, Magic } from "./magic";
import { trail } from "./motion";
import { clamp01, lerp } from "./noise";
import {
  DEWFIELD,
  distanceBetween,
  GLOOP_HOLLOW,
  GUILD_MASTER,
  OREN,
  type Place,
  placeAt,
  QUARRY,
  SILENT_STAIR,
  type Spot,
  STABLE_KEEPER,
  STABLE_STALL,
  STAIR_DOOR,
  START,
} from "./places";
import { QUALITIES, type QualityName } from "./quality";
import { Race, type RaceState } from "./race";
import { boundsFor } from "./regions";
import { type SpeedReport, Stage } from "./Stage";
import type { Scenery } from "./scenery";
import { DEW_SLIME, OLD_GLOOP, Slimes } from "./slimes";
import { Sounds } from "./sounds";
import { createSword } from "./sword";
import { Walker } from "./walker";

const DAY_LENGTH_SECONDS = 420;
const LONGEST_STEP = 1 / 20;
const TALK_DISTANCE = 4;
const SWING_SECONDS = 0.28;
const COMBO_SECONDS = 0.85;
const COMBO_POWER = [1, 1.15, 1.7] as const;
const SKILL_WAIT_SECONDS = 5;
const SKILL_POWER = 2.4;
const SKILL_RADIUS = 1.7;
const ULTIMATE_POWER = 7;
const ENERGY_PER_HIT = 0.07;
const DASH_COST = 0.16;
const DASH_SAFE_SECONDS = 0.32;
const SPRINT_COST = 0.11;
const STAMINA_BACK = 0.24;
const DOOR_REACH = 3.4;
const VEIL_SECONDS = 0.45;
/** How big each enemy is, for its sparks and the height of its numbers. */
const ENEMY_MARKS: Record<EnemyName, { spark: string; size: number }> = {
  slime: { spark: "#8fdcff", size: 1 },
  gloop: { spark: "#c9a4ff", size: 2.6 },
  hollow: { spark: "#ffb066", size: 1.75 },
  mute: { spark: "#9fe0ff", size: 1.7 },
  captain: { spark: "#ffb066", size: 2.2 },
  edrane: { spark: "#ff8a3c", size: 3.1 },
};
const SWING_HITS_AT = 0.3;
const SWORD_REACH = 2.1;
const FULL_HEALTH = 100;
const HEAL_PER_SECOND = 7;
const HEAL_DELAY = 4;
const SAFE_SECONDS_AFTER_HIT = 0.9;
const BEACON_HIDES_WITHIN = 7;
const HOOF_RATE = 0.42;
/** A little under two frames, so the map and arrow move with the world. */
const HUD_SECONDS = 0.03;
const EYE_ON_FOOT = 1.72;
const EYE_ON_HORSE = 2.75;
const CAMERA_CATCH_UP = 16;
const SADDLE_LIFT = SADDLE_HEIGHT - HIP_HEIGHT + 0.09;
const STEP_DOWN = 1.15;
const SLIME_COLORS = ["#2a9fe0", "#54c43c", "#f0669f", "#f5a81e"] as const;

const MAELA: Outfit = {
  soft: true,
  age: 0.15,
  eyes: "#2f7d86",
  skin: "#a86f4c",
  hair: "#7a2f24",
  tunic: "#2f6274",
  trousers: "#33302f",
  cloak: "#7b3d4f",
  trim: "#e0a83c",
  robe: true,
  longHair: true,
};
const OREN_OUTFIT: Outfit = {
  age: 1,
  eyes: "#6a7f8c",
  skin: "#c99a78",
  hair: "#cfcabd",
  tunic: "#7c5136",
  trousers: "#4a4038",
  cloak: "#5f6b3a",
  trim: "#b98b45",
  beard: true,
  robe: true,
};

const TOMA: Outfit = {
  age: 0.45,
  skin: "#b9794f",
  hair: "#4a2b1c",
  tunic: "#a8482f",
  trousers: "#4b3b2c",
  cloak: "#6d5a34",
  trim: "#d9a441",
  eyes: "#6b4a1f",
  beard: true,
};

export type NpcId = "maela" | "oren" | "toma";

const NPC_SPOTS: Record<NpcId, Spot> = {
  maela: GUILD_MASTER,
  oren: OREN,
  toma: STABLE_KEEPER,
};
const NPC_REST: Record<NpcId, number> = { maela: Math.PI, oren: 0.25, toma: Math.PI / 2 };

export interface WorldOptions {
  quality: QualityName;
  hour: number;
  outfit: Outfit;
  blade: number;
  element: Element;
  hasHorse: boolean;
  questsDone: number;
  isStairOpen: boolean;
  /** The deepest dungeon floor reached, where the next visit begins. */
  deepestFloor: number;
  /** Begins on this dungeon floor instead of in the valley. */
  floor?: number | undefined;
  start?: Spot | undefined;
  holdTime?: boolean;
  autoQuality?: boolean;
}

export interface Hud {
  health: number;
  boss: { name: string; level: number; health: number } | undefined;
  floor: FloorHud | undefined;
  race: RaceState | undefined;
  targetDistance: number | undefined;
  /** Clockwise angle from straight ahead to the goal. */
  targetAngle: number;
  /** 0 when ready, 1 just after use. */
  skillWait: number;
  energy: number;
  stamina: number;
  x: number;
  z: number;
  facing: number;
  yaw: number;
  bounds: { x: number; z: number; radius: number };
}

export interface Popup {
  id: number;
  kind: "hit" | "strong" | "hurt" | "gain";
  text: string;
  /** Where on the screen, from 0 to 1. */
  left: number;
  top: number;
}

export interface WorldEvents {
  onPopup(popup: Popup): void;
  onNear(who: NpcId | DoorId | undefined): void;
  onStick(stick: StickState | undefined): void;
  onQuality(quality: QualityName): void;
  onDeed(deed: Deed): void;
  onPlace(place: Place): void;
  onHud(hud: Hud): void;
  onRiding(riding: boolean): void;
  onNotice(text: string): void;
  /** The screen goes dark while the hero moves between places. */
  onVeil(isDark: boolean): void;
  onBossLine(line: string): void;
  /** Remembers how deep the hero has been. */
  onDepth(floor: number): void;
}

export type { SpeedReport } from "./Stage";

export class World {
  readonly controls: Controls;
  readonly sounds = new Sounds();
  hour: number;

  private readonly stage: Stage;
  private readonly beacon = createBeacon();
  private readonly barrier: Barrier;
  private readonly magic: Magic;
  private readonly sparks = new Sparks();
  private readonly race = new Race();
  private readonly horse = createHorse();
  private readonly sword = createSword();
  private readonly dewSlimes = new Slimes(DEWFIELD, DEW_SLIME, 11, SLIME_COLORS);
  private readonly gloop = new Slimes(GLOOP_HOLLOW, OLD_GLOOP, 1);
  private readonly dungeon = new Dungeon();
  private readonly stairway = createDoorway();
  /** Everything above ground, hidden while the hero is below it. */
  private readonly valley = new Group();
  private readonly hero: Figure;
  private readonly npcs: Record<NpcId, Figure> = {
    maela: createFigure(MAELA),
    oren: createFigure(OREN_OUTFIT),
    toma: createFigure(TOMA),
  };
  private readonly walker: Walker;
  private readonly cameraTarget = new Vector3();
  /** The point the camera circles, a little behind the hero. */
  private readonly focus = new Vector3();
  private readonly heroBefore = new Vector3();
  private eyeHeight = EYE_ON_FOOT;
  private pullBack = 5.2;
  /** What is left of the last scene's camera, or of getting in and out of the saddle. */
  private readonly cameraSlip = new Vector3();
  private readonly targetSlip = new Vector3();
  private readonly heroSlip = new Vector3();
  private readonly horseSpot = new Vector3();

  private previousTime = 0;
  private clock = 0;
  private near: NpcId | DoorId | undefined;
  private isStairOpen: boolean;
  private deepestFloor: number;
  private isMoving = false;
  private talkingTo: NpcId | undefined;
  private speaking = false;
  private place: Place | undefined;
  private goal: Spot | undefined;
  private power: number;
  private trust = 0;
  private shownTrust = 0;
  private lit = 0;
  private health = FULL_HEALTH;
  private sinceHurt = HEAL_DELAY;
  private swing: number | undefined;
  private swingLanded = false;
  private untilHoof = 0;
  private shake = 0;
  private untilHud = 0;
  private hasHorse: boolean;
  private aimMode: AimMode = "assist";
  private combo = 0;
  private sinceSwing = COMBO_SECONDS;
  private skillWait = 0;
  private energy = 0;
  private stamina = 1;
  private tired = false;
  private waveHitWait = 0;
  private nextPopup = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly scenery: Scenery,
    private readonly options: WorldOptions,
    private readonly events: WorldEvents,
  ) {
    this.hour = options.hour;
    this.power = options.blade;
    this.hasHorse = options.hasHorse;
    this.isStairOpen = options.isStairOpen;
    this.deepestFloor = options.deepestFloor;
    this.barrier = createBarrier(boundsFor(options.questsDone));
    this.magic = new Magic(options.element);
    this.hero = createFigure(options.outfit);
    this.sword.setLevel(options.blade);
    this.hero.hand.add(this.sword.root);
    this.stage = new Stage(canvas, options.autoQuality ?? false, options.quality, (quality) =>
      this.applyQuality(quality),
    );

    const lanternSpot = { x: OREN.x - 1.15, z: OREN.z - 0.1 };
    this.walker = new Walker(
      options.start ?? START,
      [
        ...this.scenery.trees.obstacles,
        ...this.scenery.scatter.obstacles,
        ...this.scenery.circle.obstacles,
        ...this.scenery.town.obstacles,
        { ...OREN, radius: 1.05 },
        { ...GUILD_MASTER, radius: 0.9 },
        { ...lanternSpot, radius: 0.35 },
        { ...STABLE_KEEPER, radius: 0.85 },
        { x: SILENT_STAIR.x, z: STAIR_DOOR.z - 2.5, radius: 1.3 },
        ...DUNGEON_OBSTACLES,
      ],
      this.barrier.bounds,
    );
    this.controls = new Controls(canvas);
    this.controls.onStick = events.onStick;
    this.controls.onAction = (action) => this.act(action);

    for (const [id, figure] of Object.entries(this.npcs)) {
      const { x, z } = NPC_SPOTS[id as NpcId];
      figure.root.position.set(x, groundHeight(x, z), z);
    }
    for (const [id, turn] of Object.entries(NPC_REST))
      this.npcs[id as NpcId].root.rotation.y = turn;
    this.scenery.lantern.root.position.set(
      lanternSpot.x,
      groundHeight(lanternSpot.x, lanternSpot.z),
      lanternSpot.z,
    );
    this.scenery.lantern.root.rotation.y = -0.3;
    this.horseSpot.set(
      STABLE_STALL.x,
      groundHeight(STABLE_STALL.x, STABLE_STALL.z),
      STABLE_STALL.z,
    );
    this.horse.root.rotation.y = Math.PI / 2;
    shared.uHushCenter.value.set(OREN.x, OREN.z);

    const door = { x: SILENT_STAIR.x, z: STAIR_DOOR.z - 2.5 };
    this.stairway.root.position.set(door.x, groundHeight(door.x, door.z), door.z);
    this.stairway.setOpen(options.isStairOpen);

    this.valley.add(
      this.scenery.sky.mesh,
      this.scenery.ground,
      this.scenery.trees.group,
      this.scenery.scatter.group,
      this.scenery.circle.group,
      this.scenery.town.group,
      this.scenery.grass.mesh,
      this.scenery.water.mesh,
      this.scenery.distance.group,
      this.scenery.motes.points,
      this.scenery.lantern.root,
      this.beacon.group,
      this.scenery.songstone.group,
      this.race.group,
      this.horse.root,
      this.dewSlimes.group,
      this.gloop.group,
      this.stairway.root,
      this.npcs.maela.root,
      this.npcs.oren.root,
      this.npcs.toma.root,
      this.barrier.mesh,
    );
    this.stage.scene.add(
      this.valley,
      this.dungeon.group,
      this.sparks.points,
      this.magic.group,
      this.hero.root,
    );
    this.stage.setQuality(options.quality);
    this.snapCamera();
  }

  get spot(): Spot {
    return { x: this.walker.position.x, z: this.walker.position.z };
  }

  async start(): Promise<void> {
    const { floor, start } = this.options;
    if (floor !== undefined) {
      this.goBelow(floor);
      if (start) this.walker.moveTo(start);
      this.snapCamera();
    }
    this.update(0);
    await this.stage.prepare();
    this.stage.loop((time) => this.frame(time));
  }

  setQuality(name: QualityName): void {
    this.stage.setQuality(name);
  }

  measure(seconds: number): Promise<SpeedReport> {
    return this.stage.measure(seconds);
  }

  talkTo(npc: NpcId | undefined): void {
    this.talkingTo = npc;
    this.controls.enabled = npc === undefined;
    if (!npc) return;
    this.controls.release();
    this.dismount();
  }

  setSpeaking(speaking: boolean): void {
    this.speaking = speaking;
  }

  setTrust(trust: number): void {
    this.trust = clamp01(trust / 100);
  }

  setGoal(spot: Spot | undefined): void {
    this.goal = spot;
  }

  setBlade(level: number): void {
    this.power = level;
    this.sword.setLevel(level);
  }

  setAim(mode: AimMode): void {
    this.aimMode = mode;
  }

  /** Opens more land as the story moves on. */
  setProgress(questsDone: number, hasHorse: boolean, isStairOpen: boolean): void {
    this.hasHorse = hasHorse;
    this.isStairOpen = isStairOpen;
    this.stairway.setOpen(isStairOpen);
    this.barrier.open(boundsFor(questsDone));
  }

  travelTo(spot: Spot): boolean {
    if (this.dungeon.floor !== undefined) {
      this.events.onNotice("You can't travel from down here. Go back to a doorway first.");
      return false;
    }
    if (this.enemies.some((enemy) => distanceBetween(enemy, this.spot) < 14)) {
      this.events.onNotice("You can't travel with enemies this close.");
      return false;
    }
    this.dismount();
    this.walker.moveTo(spot);
    this.sparks.burst(spot, 1, "#9fd4ff", 40, 4.5);
    this.sounds.play("gate");
    this.snapCamera();
    return true;
  }

  toggleHorse(): void {
    if (!this.controls.enabled || this.isWatching) return;
    if (this.dungeon.floor !== undefined) {
      this.events.onNotice("Bramble won't go down there. He's waiting at the top.");
      return;
    }
    if (this.walker.riding) {
      this.dismount();
      return;
    }
    if (!this.hasHorse) {
      this.events.onNotice("You don't have a horse yet. Toma keeps the stable in Lanternrest.");
      return;
    }
    this.heroSlip.y -= SADDLE_LIFT;
    this.walker.riding = true;
    this.swing = undefined;
    this.sounds.play("jump");
    this.sparks.burst(this.spot, 0.6, "#ffe2a0", 22, 3.2);
    this.events.onRiding(true);
  }

  /** Goes through whichever door the hero is standing at. */
  async goThroughDoor(): Promise<void> {
    const door = this.near;
    const { floor } = this.dungeon;
    if (this.isMoving || (door !== "enter" && door !== "down" && door !== "leave")) return;
    this.isMoving = true;
    this.dismount();
    this.walker.hold();
    this.sounds.play("gate");
    this.events.onVeil(true);
    await new Promise((resolve) => setTimeout(resolve, VEIL_SECONDS * 1000));
    if (door === "leave") this.goAbove();
    else this.goBelow(door === "enter" ? this.deepestFloor : (floor ?? 0) + 1);
    this.snapCamera();
    this.updateSky();
    await this.stage.prepare();
    this.previousTime = 0;
    this.stage.settle();
    this.isMoving = false;
    this.events.onVeil(false);
  }

  private goBelow(floor: number): void {
    const start = this.dungeon.enter(floor);
    const name = this.dungeon.hud?.plan.name ?? "";
    this.valley.visible = false;
    this.walker.walls = this.dungeon.walls;
    this.walker.moveTo(start);
    this.walker.facing = Math.PI;
    this.controls.yaw = 0;
    if (floor > this.deepestFloor) {
      this.deepestFloor = floor;
      this.events.onDepth(floor);
    }
    this.events.onPlace({ name, ...start, radius: 0 });
  }

  private goAbove(): void {
    this.dungeon.leave();
    this.valley.visible = true;
    this.walker.walls = undefined;
    this.walker.moveTo({ x: STAIR_DOOR.x, z: STAIR_DOOR.z + 2 });
    this.walker.facing = 0;
    this.controls.yaw = Math.PI;
    this.place = undefined;
  }

  /** True while the hero can only look on. */
  private get isWatching(): boolean {
    return this.isMoving || this.dungeon.intro !== undefined;
  }

  /** Everyone the hero can fight where they stand. */
  private get opponents(): readonly Enemies[] {
    const { foes } = this.dungeon;
    return foes ? [foes] : [this.dewSlimes, this.gloop];
  }

  private get enemies(): readonly Spot[] {
    return this.opponents.flatMap(({ awake }) => awake);
  }

  private act(action: Action): void {
    if (action === "jump" || this.isWatching) return;
    if (action === "dash") this.dash();
    else if (this.walker.riding) this.dismount();
    else if (action === "attack") this.attack();
    else if (action === "skill") this.castSkill();
    else this.castUltimate();
  }

  private faceTarget(): Spot | undefined {
    const target = chooseTarget(this.spot, this.walker.facing, this.enemies, this.aimMode);
    if (target) this.walker.snapTo(target);
    return target;
  }

  private attack(): void {
    if (this.swing !== undefined) return;
    this.combo = this.sinceSwing < COMBO_SECONDS ? (this.combo + 1) % COMBO_POWER.length : 0;
    this.sinceSwing = 0;
    this.swing = 0;
    this.swingLanded = false;
    const target = this.faceTarget();
    const reach = SWORD_REACH + 1.2;
    this.walker.lunge(target && distanceBetween(target, this.spot) > reach ? 7.5 : 3);
    this.sounds.play("swing");
  }

  private castSkill(): void {
    if (this.skillWait > 0) return;
    this.skillWait = SKILL_WAIT_SECONDS;
    this.faceTarget();
    this.swing = 0;
    this.swingLanded = true;
    this.magic.castWave(this.spot, this.walker.facing);
    this.sounds.play("skill");
    this.shake = Math.max(this.shake, 0.25);
  }

  private castUltimate(): void {
    if (this.energy < 1) return;
    this.energy = 0;
    this.sinceHurt = 0;
    this.magic.castBurst(this.spot);
    this.sounds.play("ultimate");
    this.shake = 1;
    const { color, glow } = ELEMENTS[this.options.element];
    this.sparks.burst(this.spot, 1, color, 70, 9);
    this.sparks.burst(this.spot, 2, glow, 40, 6);
    this.hitCircle(this.spot, BURST_RADIUS, this.power * ULTIMATE_POWER);
  }

  private dash(): void {
    if (this.stamina < DASH_COST || this.tired) return;
    if (this.walker.riding) return;
    this.stamina -= DASH_COST;
    this.sinceHurt = Math.max(0, SAFE_SECONDS_AFTER_HIT - DASH_SAFE_SECONDS);
    this.walker.lunge(14);
    this.sounds.play("swing");
    this.sparks.burst(this.spot, 0.3, "#dff3ff", 8, 2);
  }

  private popUp(kind: Popup["kind"], text: string, spot: Spot, height: number): void {
    const { camera } = this.stage;
    const spread = () => (Math.random() - 0.5) * 0.7;
    const at = new Vector3(
      spot.x + spread(),
      groundHeight(spot.x, spot.z) + height + spread() * 0.4,
      spot.z + spread(),
    ).project(camera);
    if (at.z > 1) return;
    this.events.onPopup({
      id: this.nextPopup++,
      kind,
      text,
      left: (at.x + 1) / 2,
      top: (1 - at.y) / 2,
    });
  }

  private hitCircle(at: Spot, radius: number, power: number): void {
    for (const enemies of this.opponents) this.celebrate(enemies.blast(at, radius, power));
  }

  dispose(): void {
    this.controls.dispose();
    this.sounds.dispose();
    this.stage.dispose();
  }

  private applyQuality(name: QualityName): void {
    const quality = QUALITIES[name];
    this.scenery.grass.setDensity(quality.grassBlades, quality.grassArea);
    this.scenery.scatter.setPlantDensity(quality.plants);
    this.scenery.trees.setDetail(quality.trees);
    this.events.onQuality(name);
  }

  private frame(time: number): void {
    const elapsed = this.previousTime === 0 ? 0 : time - this.previousTime;
    this.previousTime = time;
    this.update(Math.min(elapsed, LONGEST_STEP));
    this.stage.render(elapsed);
  }

  private update(delta: number): void {
    this.clock += delta;
    if (!this.options.holdTime) this.hour += (delta / DAY_LENGTH_SECONDS) * 24;
    if (this.talkingTo) this.walker.face(NPC_SPOTS[this.talkingTo], delta);
    if (this.isWatching) this.walker.hold();
    else if (this.walker.update(this.controls, delta)) this.sounds.play("jump");
    this.updateFight(delta);
    this.updateDungeon(delta);
    this.stairway.update(delta);
    this.updateStamina(delta);
    if (this.dungeon.floor === undefined) this.updateRace(delta);
    this.barrier.update(delta);
    this.updateHush(delta);
    this.updateFigures(delta);
    this.scenery.songstone.update(delta);
    this.sparks.update(delta);
    this.scenery.trees.update(this.spot);
    this.noticeSurroundings();
    this.placeCamera(delta);
    this.updateSky();
    this.reportHud(delta);
  }

  private dismount(): void {
    if (!this.walker.riding) return;
    this.walker.riding = false;
    this.horseSpot.copy(this.walker.position);
    this.walker.stepAside(STEP_DOWN);
    this.heroSlip.subVectors(this.horseSpot, this.walker.position);
    this.heroSlip.y += SADDLE_LIFT;
    this.events.onRiding(false);
  }

  private updateFight(delta: number): void {
    this.sinceHurt += delta;
    this.sinceSwing += delta;
    this.skillWait = Math.max(0, this.skillWait - delta);
    for (const at of this.magic.update(delta, (from, turn) =>
      this.aimMode === "auto" ? chooseTarget(from, turn, this.enemies, "auto") : undefined,
    )) {
      if (this.waveHitWait > 0) continue;
      this.waveHitWait = 0.12;
      this.hitCircle(at, SKILL_RADIUS, this.power * SKILL_POWER);
    }
    this.waveHitWait -= delta;
    if (this.sinceHurt > HEAL_DELAY)
      this.health = Math.min(FULL_HEALTH, this.health + HEAL_PER_SECOND * delta);
    if (this.swing !== undefined) {
      this.swing += delta / SWING_SECONDS;
      if (this.swing > SWING_HITS_AT && !this.swingLanded) this.landSwing();
      if (this.swing >= 1) this.swing = undefined;
    }
    const canHurt =
      this.sinceHurt > SAFE_SECONDS_AFTER_HIT &&
      this.talkingTo === undefined &&
      !this.walker.riding;
    for (const enemies of this.opponents) {
      const hit = enemies.update(this.walker.position, delta, canHurt);
      if (hit) this.takeHit(hit.damage, hit.from);
    }
    for (const slimes of [this.dewSlimes, this.gloop])
      for (const spot of slimes.takeLandings()) this.feelLanding(spot, "#d7b8ff");
  }

  private updateDungeon(delta: number): void {
    const { floor } = this.dungeon;
    if (floor === undefined) return;
    const { events, hasOpened } = this.dungeon.update(delta, this.stage.camera.position);
    for (const event of events) this.feelFoe(event);
    if (!hasOpened) return;
    this.sounds.play("win");
    const isLast = this.dungeon.hud?.isLast ?? false;
    if (isLast) {
      this.deepestFloor = 0;
      this.events.onDepth(0);
      this.sounds.play("toll");
      this.events.onBossLine(text.edrane.falls);
    } else this.events.onNotice("The way down is open.");
    this.events.onDeed({ type: "cleared", floor });
  }

  private feelFoe({ type, foe, x, z }: FoeEvent): void {
    const spot = { x, z };
    const isBoss = foe?.kind.isBoss ?? false;
    if (type === "swung") this.sounds.play(isBoss ? "clang" : "swing");
    if (type === "shot") this.sounds.play("skill");
    if (type === "landed") this.feelLanding(spot, "#ff9a4c");
    if (type === "crashed" || type === "woke") {
      this.sounds.play("crumble");
      this.sparks.burst(spot, 1.2, "#b9b2a6", 26, 4);
    }
    if (type === "crashed") this.shake = 1;
    if (type === "raged") {
      this.shake = 1;
      this.sparks.burst(spot, 2.4, "#8fd0ff", 70, 9);
      this.events.onBossLine(text.edrane.rages);
    }
    if (!isBoss || (type !== "raged" && type !== "woke")) return;
    this.sounds.play("toll");
    if (type === "woke") this.events.onBossLine(text.edrane.wakes);
  }

  private feelLanding(spot: Spot, dust: string): void {
    if (distanceBetween(spot, this.spot) > 30) return;
    this.sounds.play("land");
    this.shake = Math.max(this.shake, 0.8);
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const edge = { x: spot.x + Math.cos(angle) * 4, z: spot.z + Math.sin(angle) * 4 };
      this.sparks.burst(edge, 0.2, dust, 3, 3.4);
    }
  }

  private landSwing(): void {
    this.swingLanded = true;
    const { facing } = this.walker;
    const power = this.power * (COMBO_POWER[this.combo] ?? 1);
    const impacts = this.opponents.flatMap((enemies) =>
      enemies.strike(this.spot, facing, SWORD_REACH, power),
    );
    this.celebrate(impacts);
    const { touched, broken } = this.scenery.songstone.strike(this.spot, SWORD_REACH);
    for (const spot of touched) this.sparks.burst(spot, 0.7, "#6ff5e2", 12, 3.4);
    if (touched.length > 0) this.sounds.play("stone");
    for (const spot of broken) {
      this.events.onDeed({ type: "mined" });
      this.popUp("gain", "+1 songstone", spot, 1.6);
    }
    if (impacts.length + touched.length > 0) this.shake = Math.max(this.shake, 0.35);
  }

  private celebrate(impacts: readonly Impact[]): void {
    for (const { spot, killed, damage, what } of impacts) {
      const { spark: color, size } = ENEMY_MARKS[what];
      const { xp, gold } = SPOILS[what];
      this.popUp(
        damage >= this.power * 1.6 ? "strong" : "hit",
        String(Math.round(damage * 10)),
        spot,
        0.9 * size,
      );
      if (killed) this.popUp("gain", `+${xp} XP  +${gold} glims`, spot, 1.7 * size);
      this.energy = Math.min(1, this.energy + ENERGY_PER_HIT * (killed ? 2 : 1));
      this.sparks.burst(
        spot,
        0.6 * size,
        color,
        killed ? 34 : 11,
        (killed ? 5.4 : 3.2) * Math.sqrt(size),
      );
      this.sounds.play(killed ? "pop" : "hit");
      if (killed) this.events.onDeed({ type: "slew", what });
    }
  }

  private takeHit(damage: number, from: Spot): void {
    this.sinceHurt = 0;
    this.health -= damage;
    this.popUp("hurt", `-${damage}`, this.spot, 1.9);
    this.shake = 1;
    this.sounds.play("hurt");
    this.walker.knockFrom(from, damage > 15 ? 11 : 6.5);
    if (this.health > 0) return;
    this.health = FULL_HEALTH;
    const start = this.dungeon.restart();
    if (start) {
      this.walker.moveTo(start);
      this.walker.facing = Math.PI;
      this.controls.yaw = 0;
      this.snapCamera();
      this.events.onNotice("You wake at the stair. They have gone back to stone. Try again!");
      return;
    }
    this.walker.moveTo(START);
    this.snapCamera();
    this.sparks.burst(START, 1, "#ffe2a0", 40, 4);
    this.events.onNotice("Maela carried you home. Nothing is lost. Try again!");
  }

  private updateStamina(delta: number): void {
    const { run, x, y } = this.controls.move;
    const isSprinting = run && Math.hypot(x, y) > 0.1 && !this.walker.riding;
    this.stamina = clamp01(this.stamina + (isSprinting ? -SPRINT_COST : STAMINA_BACK) * delta);
    if (this.stamina <= 0) this.tired = true;
    if (this.stamina > 0.35) this.tired = false;
    if (this.tired) this.controls.stopSprinting();
  }

  private updateRace(delta: number): void {
    const event = this.race.update(this.spot, this.walker.riding, delta, this.clock);
    if (!event) return;
    if (event.type === "gaveUp") {
      this.events.onNotice("The Lantern Run is over. Ride back to the first ring to try again.");
      return;
    }
    this.sounds.play(event.type === "finished" ? "win" : "gate");
    this.sparks.burst(this.spot, 2, "#ffd27a", 26, 5);
    if (event.type === "finished") this.events.onDeed({ type: "raced", seconds: event.seconds });
  }

  private updateHush(delta: number): void {
    this.shownTrust = lerp(this.shownTrust, this.trust, 1 - Math.exp(-delta * 1.1));
    this.lit = lerp(this.lit, this.trust >= 1 ? 1 : 0, 1 - Math.exp(-delta * 1.4));
    shared.uTime.value = this.clock;
    shared.uFocus.value.copy(this.walker.position);
    shared.uHushStrength.value = 0.94 * (1 - this.shownTrust) ** 0.7;
    shared.uHushRadius.value = lerp(15, 7, this.shownTrust);
    this.npcs.oren.stone.value = 0.62 * (1 - this.shownTrust);
    this.scenery.circle.runeGlow.value = this.shownTrust ** 2 * 0.55 + this.lit * 0.7;
    this.scenery.lantern.update(this.clock, this.lit < 0.004 ? 0 : this.lit);
  }

  private updateFigures(delta: number): void {
    const { position, facing, speed, airborne, lean, riding } = this.walker;
    const { root } = this.hero;
    root.position.copy(position);
    root.rotation.y = facing;
    this.horse.root.visible = riding || distanceBetween(this.horseSpot, this.spot) < 70;
    if (riding) this.horseSpot.copy(position);
    this.sword.root.visible = !riding;
    this.horse.root.position.copy(this.horseSpot);
    if (riding) this.horse.root.rotation.set(0, facing, lean * 0.4);
    this.horse.animate(riding ? speed : 0, this.clock, delta, riding && airborne);
    if (riding) {
      root.position.y += SADDLE_LIFT + this.horse.rise;
      this.playHooves(speed, airborne, delta);
    }
    this.heroSlip.multiplyScalar(Math.exp(-delta * 11));
    root.position.add(this.heroSlip);
    this.hero.animate(
      {
        time: this.clock,
        speed,
        airborne: airborne && !riding,
        lean,
        speaking: false,
        swing: this.swing,
        combo: this.combo,
        riding,
      },
      delta,
    );

    for (const [name, figure] of Object.entries(this.npcs)) {
      const id = name as NpcId;
      const spot = NPC_SPOTS[id];
      const distance = distanceBetween(spot, this.spot);
      figure.root.visible = distance < 130;
      if (!figure.root.visible) continue;
      const rest = NPC_REST[id];
      const toHero = Math.atan2(position.x - spot.x, position.z - spot.z);
      const difference = Math.atan2(Math.sin(toHero - rest), Math.cos(toHero - rest));
      const wanted = rest + (distance < 9 ? Math.max(-0.95, Math.min(0.95, difference)) : 0);
      figure.root.rotation.y += (wanted - figure.root.rotation.y) * (1 - Math.exp(-delta * 3));
      figure.animate(
        {
          time: this.clock + 4,
          speed: 0,
          airborne: false,
          lean: 0,
          speaking: this.speaking && this.talkingTo === id,
        },
        delta,
      );
    }
  }

  private playHooves(speed: number, airborne: boolean, delta: number): void {
    this.untilHoof -= delta;
    if (this.untilHoof > 0 || airborne || speed < 1) return;
    this.untilHoof = HOOF_RATE * lerp(1, 0.34, clamp01(speed / 18));
    this.sounds.play("hoof");
    if (speed > 9) this.sparks.burst(this.spot, 0.1, "#6b5434", 3, 1.6);
  }

  private noticeSurroundings(): void {
    const { spot } = this;
    const npc = (Object.keys(NPC_SPOTS) as NpcId[]).find(
      (id) => distanceBetween(NPC_SPOTS[id], spot) < TALK_DISTANCE,
    );
    const isAtStair = this.isStairOpen && distanceBetween(STAIR_DOOR, spot) < DOOR_REACH;
    const near = npc ?? (isAtStair ? "enter" : this.dungeon.doorNear(spot));
    if (near !== this.near) {
      this.near = near;
      this.events.onNear(near);
    }
    const place = placeAt(spot);
    if (place && place !== this.place) this.events.onPlace(place);
    if (place) this.place = place;
    this.beacon.point(this.goal && !this.hasArrived(this.goal) ? this.goal : undefined);
  }

  private hasArrived(goal: Spot): boolean {
    const field = [DEWFIELD, GLOOP_HOLLOW, QUARRY].find(
      (place) => distanceBetween(place, goal) < 1,
    );
    const nearEnough = field ? field.radius : BEACON_HIDES_WITHIN;
    return distanceBetween(goal, this.spot) < nearEnough;
  }

  private reportHud(delta: number): void {
    this.untilHud -= delta;
    if (this.untilHud > 0) return;
    this.untilHud = HUD_SECONDS;
    const { spot, dungeon } = this;
    const goal = dungeon.floor === undefined ? this.goal : dungeon.goalFrom(spot);
    const heading = goal ? Math.atan2(-(goal.x - spot.x), -(goal.z - spot.z)) : 0;
    this.events.onHud({
      health: Math.max(0, this.health) / FULL_HEALTH,
      boss: this.bossNear(spot),
      floor: dungeon.hud,
      race: this.race.state,
      targetDistance: goal && distanceBetween(goal, spot),
      targetAngle: this.controls.yaw - heading,
      skillWait: this.skillWait / SKILL_WAIT_SECONDS,
      energy: this.energy,
      stamina: this.stamina,
      x: spot.x,
      z: spot.z,
      facing: this.walker.facing,
      yaw: this.controls.yaw,
      bounds: { ...this.barrier.bounds },
    });
  }

  private bossNear(spot: Spot): Hud["boss"] {
    const { boss } = this.dungeon;
    if (boss) {
      const { title, level, health } = boss.kind;
      return { name: title, level, health: Math.max(0, boss.health / health) };
    }
    const health = this.dungeon.floor === undefined ? this.gloop.healthNear(spot) : undefined;
    return health === undefined ? undefined : { name: "Old Gloop", level: 5, health };
  }

  /** Puts the camera behind the hero at once, after a jump to somewhere else. */
  private snapCamera(): void {
    const { position } = this.walker;
    this.heroBefore.copy(position);
    this.focus.copy(position);
    this.cameraSlip.set(0, 0, 0);
    this.targetSlip.set(0, 0, 0);
    this.heroSlip.set(0, 0, 0);
    this.placeCamera(0);
  }

  private placeCamera(delta: number): void {
    const { camera } = this.stage;
    const isPortrait = camera.aspect < 1;
    const followed = this.followHero(delta);
    const scene = this.sceneCamera(isPortrait);
    if (scene) {
      const follow = 1 - Math.exp(-delta * (this.talkingTo ? 4.5 : 3.2));
      camera.position.lerp(scene.position, follow);
      this.cameraTarget.lerp(scene.target, follow);
      this.cameraSlip.subVectors(camera.position, followed.position);
      this.targetSlip.subVectors(this.cameraTarget, followed.target);
    } else {
      const left = Math.exp(-delta * 7);
      camera.position.copy(followed.position).add(this.cameraSlip.multiplyScalar(left));
      this.cameraTarget.copy(followed.target).add(this.targetSlip.multiplyScalar(left));
    }
    const ground = groundHeight(camera.position.x, camera.position.z);
    camera.position.y = Math.max(camera.position.y, ground + 0.35);
    camera.lookAt(this.cameraTarget);

    this.shake = Math.max(0, this.shake - delta * 3.3);
    if (this.shake > 0) camera.rotation.z += Math.sin(this.clock * 70) * 0.012 * this.shake;
    const rush = this.talkingTo ? 0 : clamp01((this.walker.speed - 6) / 14);
    const wantedFov = (isPortrait ? 64 : 52) + rush * 13;
    if (Math.abs(camera.fov - wantedFov) < 0.05) return;
    camera.fov = lerp(camera.fov, wantedFov, delta === 0 ? 1 : 1 - Math.exp(-delta * 5));
    camera.updateProjectionMatrix();
  }

  /** Looking around answers at once. Only the hero's own movement is trailed. */
  private followHero(delta: number): { position: Vector3; target: Vector3 } {
    const { position, riding } = this.walker;
    const { yaw, pitch, distance } = this.controls;
    for (const axis of ["x", "y", "z"] as const)
      this.focus[axis] = trail(
        this.focus[axis],
        this.heroBefore[axis],
        position[axis],
        CAMERA_CATCH_UP,
        delta,
      );
    this.heroBefore.copy(position);
    const ease = delta === 0 ? 1 : 1 - Math.exp(-delta * 7);
    this.eyeHeight = lerp(this.eyeHeight, riding ? EYE_ON_HORSE : EYE_ON_FOOT, ease);
    const target = this.focus.clone().setY(this.focus.y + this.eyeHeight);
    const away = new Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    const back = riding ? 2.8 : this.dungeon.boss ? 1.6 : 0;
    const clear = this.walker.clearDistance(target, away, distance + back);
    const catchUp = clear < this.pullBack ? 20 : 6;
    this.pullBack = lerp(this.pullBack, clear, delta === 0 ? 1 : 1 - Math.exp(-delta * catchUp));
    return { position: away.multiplyScalar(this.pullBack).add(target), target };
  }

  /** Where the camera stands for a talk or a boss's entrance. */
  private sceneCamera(isPortrait: boolean): { position: Vector3; target: Vector3 } | undefined {
    const { position } = this.walker;
    if (this.talkingTo) {
      const spot = NPC_SPOTS[this.talkingTo];
      const base = this.npcs[this.talkingTo].root.position;
      const toward = new Vector3(position.x - spot.x, 0, position.z - spot.z).normalize();
      const side = new Vector3(toward.z, 0, -toward.x);
      return {
        target: base
          .clone()
          .add(new Vector3(0, isPortrait ? 1.3 : 1.43, 0))
          .addScaledVector(side, isPortrait ? 0 : -0.34),
        position: base
          .clone()
          .addScaledVector(toward, isPortrait ? 2.6 : 1.75)
          .addScaledVector(side, 0.62)
          .setY(base.y + 1.6),
      };
    }
    if (!this.dungeon.intro) return undefined;
    const { x, z } = this.dungeon.intro;
    const toward = new Vector3(position.x - x, 0, position.z - z).normalize();
    const target = new Vector3(x, 2.5, z);
    return {
      target,
      position: target
        .clone()
        .addScaledVector(toward, 6.4)
        .add(new Vector3(toward.z * 2.2, -1.5, -toward.x * 2.2)),
    };
  }

  private updateSky(): void {
    if (this.dungeon.floor !== undefined) {
      this.stage.light(this.dungeon.light, this.walker.position, this.controls.yaw);
      return;
    }
    const daylight = daylightAt(this.hour);
    this.stage.light(daylight, this.walker.position, this.controls.yaw);
    this.scenery.sky.update(daylight);
    this.scenery.water.update(daylight);
    this.scenery.town.update(daylight);
    this.scenery.distance.update();
    this.scenery.motes.update(daylight, this.stage.pixelRatio);
  }
}
