import { describe, expect, test } from "vitest";
import type { Controls } from "../src/world/controls";
import { type Danger, Foes } from "../src/world/dungeon/Foes";
import {
  FLOORS,
  type FloorPlan,
  isInRoom,
  isOnFloor,
  PILLAR_RADIUS,
} from "../src/world/dungeon/plan";
import { distanceBetween, type Spot } from "../src/world/places";
import { Walker } from "../src/world/walker";

const STEP = 1 / 60;
const REACH = 2.1;
const SWING_EVERY = 0.34;
const COMBO = [1, 1.15, 1.7] as const;
const FULL_HEALTH = 100;

const pillarsOf = (plan: FloorPlan) =>
  plan.pillars.map((spot) => ({ ...spot, radius: PILLAR_RADIUS }));
const foesOf = (plan: FloorPlan) =>
  new Foes(plan.foes, {
    allows: (x, z, margin) => isOnFloor(plan, x, z, margin),
    pillars: pillarsOf(plan),
  });

describe.each(FLOORS)("$name", (plan) => {
  test("the stair and every guard can be reached from the start", () => {
    const seen = new Set<string>();
    const queue: Spot[] = [plan.start];
    const pillars = pillarsOf(plan);
    while (queue.length > 0) {
      const { x, z } = queue.pop() as Spot;
      const key = `${Math.round(x)},${Math.round(z)}`;
      const isOpen =
        isOnFloor(plan, x, z, 0.5) &&
        pillars.every((p) => distanceBetween(p, { x, z }) > p.radius + 0.4);
      if (seen.has(key) || !isOpen) continue;
      seen.add(key);
      queue.push({ x: x + 1, z }, { x: x - 1, z }, { x, z: z + 1 }, { x, z: z - 1 });
    }
    const isReached = (spot: Spot) =>
      [...seen].some((key) => {
        const [x = 0, z = 0] = key.split(",").map(Number);
        return Math.hypot(x - spot.x, z - spot.z) < 1.5;
      });
    for (const spot of [plan.stair, ...plan.foes]) expect(isReached(spot)).toBe(true);
  });

  test("nothing stands inside a wall or a pillar", () => {
    for (const spot of [...plan.foes, ...plan.statues, ...plan.braziers, plan.start, plan.stair]) {
      expect(isOnFloor(plan, spot.x, spot.z, 0.4)).toBe(true);
      for (const pillar of pillarsOf(plan))
        expect(distanceBetween(pillar, spot)).toBeGreaterThan(pillar.radius + 0.5);
    }
  });
});

test("a hero can never walk or be knocked through a wall", () => {
  const plan = FLOORS[0] as FloorPlan;
  const walker = new Walker(plan.start, pillarsOf(plan));
  walker.walls = (x, z, margin) => isOnFloor(plan, x, z, margin);
  for (let i = 0; i < 6000; i++) {
    const controls = {
      yaw: Math.floor(i / 90) * 2.4,
      move: { x: 0, y: 1, run: true },
      takeJump: () => false,
    };
    if (i % 200 === 0) walker.lunge(14);
    walker.update(controls as unknown as Controls, STEP);
    expect(isOnFloor(plan, walker.position.x, walker.position.z, 0.4)).toBe(true);
  }
});

function isInDanger({ x, z, turn, shape }: Danger, spot: Spot, margin: number): boolean {
  const distance = Math.hypot(spot.x - x, spot.z - z);
  const towards = Math.atan2(spot.x - x, spot.z - z) - turn;
  const off = Math.abs(Math.atan2(Math.sin(towards), Math.cos(towards)));
  if (shape.type === "circle") return distance < shape.radius + margin;
  if (shape.type === "arc") return distance < shape.reach + margin && off < shape.angle + 0.25;
  if (shape.type !== "line") return false;
  const ahead = Math.cos(off) * distance;
  return (
    ahead > -1 && ahead < shape.length + 1 && Math.sin(off) * distance < shape.width / 2 + margin
  );
}

/** Plays like a person: sees danger a moment late, runs out of it, and swings when it is safe. */
function fight(plan: FloorPlan, start: Spot, power: number, dodges: boolean) {
  const foes = foesOf(plan);
  const walker = new Walker(start, pillarsOf(plan));
  walker.walls = (x, z, margin) => isOnFloor(plan, x, z, margin);
  let [health, time, sinceHurt, untilSwing, untilSkill, energy, combo, taken] = [
    FULL_HEALTH,
    0,
    9,
    0,
    2,
    0,
    0,
    0,
  ];
  const go = (to: Spot, run: boolean) => {
    const yaw = Math.atan2(walker.position.x - to.x, walker.position.z - to.z);
    walker.update(
      { yaw, move: { x: 0, y: 1, run }, takeJump: () => false } as unknown as Controls,
      STEP,
    );
  };
  const stand = {
    yaw: 0,
    move: { x: 0, y: 0, run: false },
    takeJump: () => false,
  } as unknown as Controls;
  for (; time < 400 && health > 0 && foes.left > 0; time += STEP) {
    const here = { x: walker.position.x, z: walker.position.z };
    sinceHurt += STEP;
    untilSwing -= STEP;
    untilSkill -= STEP;
    if (sinceHurt > 4) health = Math.min(FULL_HEALTH, health + 7 * STEP);
    const targets =
      foes.awake.length > 0 ? foes.awake : foes.all.filter((f) => f.state !== "dead" && !f.waits);
    const target = targets.reduce((a, b) =>
      distanceBetween(a, here) <= distanceBetween(b, here) ? a : b,
    );
    const seen = dodges ? foes.dangers.filter(({ share }) => share > 0.28) : [];
    const gap = distanceBetween(target, here) - target.kind.radius;
    if (seen.some((danger) => isInDanger(danger, here, 0.5))) {
      const ways = Array.from({ length: 24 }, (_, i) => {
        const angle = (i / 24) * Math.PI * 2;
        const at = (metres: number) => ({
          x: here.x + Math.sin(angle) * metres,
          z: here.z + Math.cos(angle) * metres,
        });
        const free =
          [1, 2, 3, 4, 5, 6].find((m) => !seen.some((danger) => isInDanger(danger, at(m), 0.4))) ??
          9;
        return { to: at(4), cost: isOnFloor(plan, at(free).x, at(free).z, 0.5) ? free : 20 };
      });
      go(ways.reduce((a, b) => (a.cost <= b.cost ? a : b)).to, true);
    } else if (gap > REACH * 0.8) go(target, false);
    else {
      walker.update(stand, STEP);
      walker.snapTo(target);
    }
    if (gap < REACH && untilSwing <= 0 && !seen.some((danger) => isInDanger(danger, here, 0.5))) {
      untilSwing = SWING_EVERY;
      const impacts = foes.strike(here, walker.facing, REACH, power * (COMBO[combo] ?? 1));
      combo = (combo + 1) % COMBO.length;
      energy += impacts.length * 0.07;
      if (untilSkill <= 0) {
        untilSkill = 5;
        foes.blast(target, 1.7, power * 2.4);
      }
      if (energy >= 1) {
        energy = 0;
        foes.blast(here, 8.5, power * 7);
      }
    }
    const hit = foes.update({ ...here, y: 0 }, STEP, sinceHurt > 0.9);
    if (!hit) continue;
    health -= hit.damage;
    taken += hit.damage;
    sinceHurt = 0;
    walker.knockFrom(hit.from, hit.damage > 15 ? 11 : 6.5);
  }
  return { won: foes.left === 0, health, time: Math.round(time), taken };
}

test.each([0, 1])("floor %i can be cleared by someone who watches the floor", (floor) => {
  const plan = FLOORS[floor] as FloorPlan;
  const rooms = plan.rooms.filter(({ width }) => width > 6).slice(1);
  let taken = 0;
  for (const room of rooms) {
    const only = { ...plan, foes: plan.foes.filter(({ x, z }) => isInRoom(room, x, z, 0)) };
    const result = fight(only, { x: room.x, z: room.z + room.depth / 2 - 1 }, 2, true);
    console.info(plan.name, result);
    expect(result.won).toBe(true);
    taken += result.taken;
  }
  expect(taken).toBeGreaterThan(0);
});

test("Edrane falls to a careful player with a modest blade, after a real fight", () => {
  const plan = FLOORS[2] as FloorPlan;
  const start = { x: plan.start.x, z: -17 };
  const results = [2, 3, 5].map((power) => fight(plan, start, power, true));
  console.info("Edrane, careful", results);
  for (const { won } of results) expect(won).toBe(true);
  expect(results[1]?.time).toBeGreaterThan(40);
  expect(results[0]?.time).toBeLessThan(240);
});

test("Edrane beats someone who only swings", () => {
  const plan = FLOORS[2] as FloorPlan;
  for (const power of [1, 2, 3]) {
    const result = fight(plan, { x: plan.start.x, z: -17 }, power, false);
    console.info("Edrane, careless", power, result);
    expect(result.won).toBe(false);
  }
});

test("a charge into a pillar stuns him, and stunned blows count for more", () => {
  const plan = FLOORS[2] as FloorPlan;
  const foes = foesOf(plan);
  const boss = foes.boss;
  const pillar = plan.pillars[0];
  if (!boss || !pillar) throw new Error("no boss");
  const away = Math.atan2(pillar.x - boss.x, pillar.z - boss.z);
  Object.assign(boss, { state: "striking", since: 0, attack: boss.kind.attacks[2], turn: away });
  for (let i = 0; i < 60; i++) foes.update({ ...plan.start, y: 0 }, STEP, true);
  expect(boss.state).toBe("stunned");
  expect(foes.strike(boss, 0, 1, 10)[0]?.damage).toBeCloseTo(16);
});
