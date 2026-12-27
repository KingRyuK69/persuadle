import { expect, test } from "vitest";
import type { Controls } from "../src/world/controls";
import {
  DEWFIELD,
  distanceBetween,
  GLOOP_HOLLOW,
  GUILD_MASTER,
  RACE_GATES,
  type Spot,
  START,
  TOWN,
} from "../src/world/places";
import { Race, type RaceEvent } from "../src/world/race";
import { DEW_SLIME, OLD_GLOOP, Slimes } from "../src/world/slimes";
import { Walker } from "../src/world/walker";

const STEP = 1 / 60;
const SWING_EVERY = 0.34;
const REACH = 2.1;

function steer(from: Spot, to: Spot, run: boolean, jump = false): Controls {
  const yaw = Math.atan2(from.x - to.x, from.z - to.z);
  return { yaw, move: { x: 0, y: 1, run }, takeJump: () => jump } as unknown as Controls;
}

const STAND = {
  yaw: 0,
  move: { x: 0, y: 0, run: false },
  takeJump: () => false,
} as unknown as Controls;

test("a rider who simply aims for each ring finishes in time, but not by much", () => {
  const start = RACE_GATES[0] as Spot;
  const walker = new Walker({ x: start.x - 12, z: start.z + 4 }, []);
  walker.riding = true;
  const race = new Race();
  let finish: RaceEvent | undefined;
  for (let time = 0; time < 90 && finish?.type !== "finished"; time += STEP) {
    const gate = RACE_GATES[race.state?.gate ?? 0] as Spot;
    walker.update(steer(walker.position, gate, true), STEP);
    finish = race.update(walker.position, true, STEP, time) ?? finish;
  }
  expect(finish?.type).toBe("finished");
  if (finish?.type !== "finished") return;
  expect(finish.seconds).toBeLessThan(24);
  expect(finish.seconds).toBeGreaterThan(14);
});

test("the race cannot be started on foot", () => {
  const race = new Race();
  expect(race.update(RACE_GATES[0] as Spot, false, STEP, 0)).toBeUndefined();
  expect(race.state).toBeUndefined();
});

function fight(slimes: Slimes, start: Spot, power: number, kills: number, dodge: boolean) {
  const walker = new Walker(start, []);
  let killed = 0;
  let damage = 0;
  let sinceHurt = 1;
  let untilSwing = 0;
  let time = 0;
  for (; time < 120 && killed < kills; time += STEP) {
    const target = slimes.nearest(walker.position);
    sinceHurt += STEP;
    untilSwing -= STEP;
    if (target) {
      const close = target.distance < REACH * 0.8 + target.size;
      const away = { x: walker.position.x * 2 - target.x, z: walker.position.z * 2 - target.z };
      if (dodge && target.airborne && target.distance < 7)
        walker.update(steer(walker.position, away, true), STEP);
      else if (close) {
        walker.update(STAND, STEP);
        walker.face(target, STEP);
      } else walker.update(steer(walker.position, target, false), STEP);
      if (untilSwing <= 0 && close) {
        untilSwing = SWING_EVERY;
        killed += slimes
          .strike(walker.position, walker.facing, REACH, power)
          .filter((impact) => impact.killed).length;
      }
    } else walker.update(STAND, STEP);
    const hit = slimes.update(walker.position, STEP, sinceHurt > 0.9);
    if (hit) {
      damage += hit.damage;
      sinceHurt = 0;
      walker.knockFrom(hit.from, 6);
    }
  }
  return { killed, damage, time };
}

test("a new adventurer can clear five slimes quickly without being knocked out", () => {
  const { killed, damage, time } = fight(
    new Slimes(DEWFIELD, DEW_SLIME, 11),
    { x: 66, z: 6 },
    1,
    5,
    false,
  );
  expect(killed).toBeGreaterThanOrEqual(5);
  expect(time).toBeLessThan(45);
  expect(damage).toBeLessThan(100);
});

test("Old Gloop falls to someone who dodges, and hurts someone who does not", () => {
  const start = { x: GLOOP_HOLLOW.x, z: GLOOP_HOLLOW.z - 14 };
  const careful = fight(new Slimes(GLOOP_HOLLOW, OLD_GLOOP, 1), start, 2, 1, true);
  expect(careful.killed).toBe(1);
  expect(careful.time).toBeGreaterThan(8);
  expect(careful.time).toBeLessThan(75);
  const careless = fight(new Slimes(GLOOP_HOLLOW, OLD_GLOOP, 1), start, 2, 1, false);
  expect(careless.damage).toBeGreaterThan(careful.damage);
});

test("a first-time player who only holds forward still reaches Maela", () => {
  const fountain = { x: TOWN.x, z: TOWN.z, radius: 3.6 };
  const walker = new Walker(START, [fountain, { ...GUILD_MASTER, radius: 0.9 }]);
  const forward = {
    yaw: Math.PI,
    move: { x: 0, y: 1, run: false },
    takeJump: () => false,
  } as unknown as Controls;
  let reached = false;
  for (let time = 0; time < 12 && !reached; time += STEP) {
    walker.update(forward, STEP);
    reached = distanceBetween(walker.position, GUILD_MASTER) < 4;
  }
  expect(reached).toBe(true);
});
