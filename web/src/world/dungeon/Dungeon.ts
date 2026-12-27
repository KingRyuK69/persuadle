import { Color, CylinderGeometry, Group, Mesh, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Daylight } from "../daylight";
import { clamp01, lerp } from "../noise";
import { distanceBetween, type Spot } from "../places";
import type { Obstacle } from "../trees";
import type { Walls } from "../walker";
import { createMetal } from "./armor";
import { Bodies } from "./bodies";
import { createDoorway, type Doorway } from "./doorway";
import { type Foe, type FoeEvent, Foes } from "./Foes";
import { buildMasonry, type Masonry } from "./masonry";
import { FLOORS, type FloorPlan, isInRoom, isOnFloor, PILLAR_RADIUS } from "./plan";

const DOOR_REACH = 3.2;
const INTRO_SECONDS = 2.7;
const SCENE_LEAD = 0.35;
const BAR_HEIGHT = 5;
const DOOR_RADIUS = 1.2;

export type DoorId = "enter" | "down" | "leave";

export interface FloorHud {
  plan: FloorPlan;
  left: number;
  total: number;
  isLast: boolean;
}

interface Floor {
  plan: FloorPlan;
  foes: Foes;
  bodies: Bodies;
  masonry: Masonry;
  way: Doorway;
  bars: Group;
  group: Group;
  isOpen: boolean;
}

const UNDERGROUND: Daylight = {
  sunDirection: new Vector3(0, -1, 0),
  lightDirection: new Vector3(0.32, 0.9, 0.3).normalize(),
  lightColor: new Color("#ffb27a"),
  lightStrength: 1.1,
  zenith: new Color("#08070a"),
  horizon: new Color("#0c0a0d"),
  skyFill: new Color("#8d8fb0"),
  groundFill: new Color("#54331f"),
  fillStrength: 0.95,
  night: 1,
  mist: 0.021,
};

const entranceOf = ({ rooms: [first], start }: FloorPlan): Spot => ({
  x: start.x,
  z: first ? first.z + first.depth / 2 - 0.9 : start.z,
});

/** Everything solid in every floor. The hero's collisions are filed once, when the world is made. */
export const DUNGEON_OBSTACLES: readonly Obstacle[] = FLOORS.flatMap((plan) => [
  ...plan.pillars.map((spot) => ({ ...spot, radius: PILLAR_RADIUS + 0.35 })),
  ...plan.braziers.map((spot) => ({ ...spot, radius: 0.75 })),
  ...plan.statues.map((spot) => ({ ...spot, radius: 0.6 })),
  { ...plan.stair, radius: DOOR_RADIUS },
  { ...entranceOf(plan), radius: DOOR_RADIUS },
]);

function createBars(plan: FloorPlan): Group {
  const group = new Group();
  const { arena } = plan;
  if (!arena) return group;
  const bars = Array.from({ length: 13 }, (_, i) =>
    new CylinderGeometry(0.06, 0.06, BAR_HEIGHT, 6).translate((i - 6) * 0.5, BAR_HEIGHT / 2, 0),
  );
  const rails = [1.2, 3.2].map((y) =>
    new CylinderGeometry(0.05, 0.05, 6.2, 6).rotateZ(Math.PI / 2).translate(0, y, 0),
  );
  group.add(new Mesh(mergeGeometries([...bars, ...rails]), createMetal("#3a3634")));
  group.position.set(arena.x, -BAR_HEIGHT, arena.z + arena.depth / 2);
  return group;
}

function buildFloor(plan: FloorPlan): Floor {
  const foes = new Foes(plan.foes, {
    allows: (x, z, margin) => isOnFloor(plan, x, z, margin),
    pillars: plan.pillars.map((spot) => ({ ...spot, radius: PILLAR_RADIUS })),
  });
  const bodies = new Bodies(foes);
  const masonry = buildMasonry(plan);
  const way = createDoorway();
  way.root.position.set(plan.stair.x, 0, plan.stair.z);
  const back = createDoorway();
  const entrance = entranceOf(plan);
  back.root.position.set(entrance.x, 0, entrance.z);
  back.root.rotation.y = Math.PI;
  back.setOpen(true);
  back.update(10);
  const bars = createBars(plan);
  const group = new Group();
  group.add(masonry.group, bodies.group, way.root, back.root, bars);
  return { plan, foes, bodies, masonry, way, bars, group, isOpen: false };
}

/** Runs the floors under the valley: which one the hero is on, and when the way opens. */
export class Dungeon {
  readonly group = new Group();
  readonly light = UNDERGROUND;
  private readonly floors = new Map<number, Floor>();
  private index: number | undefined;
  private time = 0;
  private sinceIntro = Number.POSITIVE_INFINITY;
  private bell = { angle: 0, speed: 0 };

  get floor(): number | undefined {
    return this.index;
  }

  get foes(): Foes | undefined {
    return this.here?.foes;
  }

  get hud(): FloorHud | undefined {
    const { here, index } = this;
    if (!here) return undefined;
    const total = here.plan.foes.filter(({ waits }) => !waits).length;
    return {
      plan: here.plan,
      left: here.foes.left,
      total,
      isLast: index === FLOORS.length - 1,
    };
  }

  /** The boss, while he is making his entrance. */
  get intro(): Foe | undefined {
    return this.sinceIntro < INTRO_SECONDS ? this.here?.foes.boss : undefined;
  }

  get boss(): Foe | undefined {
    const boss = this.here?.foes.boss;
    return boss && boss.state !== "asleep" && boss.state !== "dead" ? boss : undefined;
  }

  readonly walls: Walls = (x, z, margin) => {
    const plan = this.here?.plan;
    if (!plan) return true;
    if (this.boss && plan.arena) return isInRoom(plan.arena, x, z, margin);
    return isOnFloor(plan, x, z, margin);
  };

  enter(index: number): Spot {
    const plan = FLOORS[index] as FloorPlan;
    const floor = this.floors.get(index) ?? buildFloor(plan);
    this.floors.set(index, floor);
    this.index = index;
    this.group.clear();
    this.group.add(floor.group);
    this.restart();
    return plan.start;
  }

  /** Puts everyone on this floor back where they stood. */
  restart(): Spot | undefined {
    const { here } = this;
    if (!here) return undefined;
    here.foes.reset();
    here.isOpen = false;
    here.way.setOpen(false);
    here.way.update(10);
    here.masonry.cold.value = 0;
    this.sinceIntro = Number.POSITIVE_INFINITY;
    this.bell = { angle: 0, speed: 0 };
    here.bodies.update(this.time, 0);
    return here.plan.start;
  }

  leave(): void {
    this.index = undefined;
    this.group.clear();
  }

  doorNear(spot: Spot): DoorId | undefined {
    const { here } = this;
    if (!here || this.boss) return undefined;
    if (distanceBetween(entranceOf(here.plan), spot) < DOOR_REACH) return "leave";
    if (!here.isOpen || distanceBetween(here.plan.stair, spot) > DOOR_REACH) return undefined;
    return this.index === FLOORS.length - 1 ? "leave" : "down";
  }

  /** Where the hero should head next. */
  goalFrom(spot: Spot): Spot | undefined {
    const { here } = this;
    if (!here) return undefined;
    if (here.isOpen) return here.plan.stair;
    const left = here.foes.all.filter(({ state, waits }) => state !== "dead" && !waits);
    return left.reduce<Foe | undefined>(
      (nearest, foe) =>
        !nearest || distanceBetween(foe, spot) < distanceBetween(nearest, spot) ? foe : nearest,
      undefined,
    );
  }

  /** Returns what happened since the last step, and whether the way has just opened. */
  update(delta: number, eye: Vector3): { events: readonly FoeEvent[]; hasOpened: boolean } {
    const { here } = this;
    if (!here) return { events: [], hasOpened: false };
    this.time += delta;
    this.sinceIntro += delta;
    const events = here.foes.takeEvents();
    for (const { type, foe } of events) {
      if (!foe?.kind.isBoss) continue;
      if (type === "woke") this.sinceIntro = -SCENE_LEAD;
      if (type === "woke" || type === "raged") this.bell.speed = 0.9;
    }
    const hasOpened = !here.isOpen && here.foes.left === 0;
    if (hasOpened) {
      here.isOpen = true;
      here.way.setOpen(true);
    }
    this.bell.speed += (-this.bell.angle * 5 - this.bell.speed * 0.22) * delta;
    this.bell.angle += this.bell.speed * delta;
    here.masonry.swingBell(this.bell.angle);
    const ease = 1 - Math.exp(-delta * 1.6);
    here.masonry.cold.value = lerp(here.masonry.cold.value, this.boss?.angry ? 1 : 0, ease);
    here.bars.position.y = lerp(
      here.bars.position.y,
      this.boss ? 0 : -BAR_HEIGHT,
      clamp01(delta * 5),
    );
    here.way.update(delta);
    here.bodies.update(this.time, delta, eye);
    return { events, hasOpened };
  }

  private get here(): Floor | undefined {
    return this.index === undefined ? undefined : this.floors.get(this.index);
  }
}
