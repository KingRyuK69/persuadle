import { expect, test } from "vitest";
import { PLACE_INFO } from "../src/adventure/placeInfo";
import { STORY } from "../src/adventure/quests";
import { chooseTarget } from "../src/world/aim";
import { daylightAt } from "../src/world/daylight";
import { summarizeFrames } from "../src/world/frameMeter";
import { grassAmount, groundHeight, POND, WALKABLE_RADIUS } from "../src/world/ground";
import { DEWFIELD, GLOOP_HOLLOW, PLACES, RACE_GATES, ROADS, START } from "../src/world/places";
import { lowerQuality } from "../src/world/quality";
import { BOUNDS, boundsFor, isOpen } from "../src/world/regions";

test("light and colour never jump during a day", () => {
  const step = 0.02;
  for (let hour = 0; hour < 24; hour += step) {
    const now = daylightAt(hour);
    const next = daylightAt(hour + step);
    expect(Math.abs(now.lightStrength - next.lightStrength)).toBeLessThan(0.35);
    expect(Math.abs(now.horizon.g - next.horizon.g)).toBeLessThan(0.03);
    expect(now.lightDirection.y).toBeGreaterThan(-0.05);
  }
});

test("the light fades out before it swaps between sun and moon", () => {
  for (let hour = 0; hour < 24; hour += 0.01) {
    const now = daylightAt(hour);
    const next = daylightAt(hour + 0.01);
    if (now.lightDirection.angleTo(next.lightDirection) > 0.2) {
      expect(Math.max(now.lightStrength, next.lightStrength)).toBeLessThan(0.1);
    }
  }
});

test("the pond holds water and grows no grass, and the camp stays dry", () => {
  expect(groundHeight(POND.x, POND.z)).toBeLessThan(POND.waterLevel - 0.8);
  expect(grassAmount(POND.x, POND.z)).toBe(0);
  expect(groundHeight(0, -6)).toBeGreaterThan(POND.waterLevel + 0.3);
});

test("frame reports separate the average from the worst moments", () => {
  const frames = [...Array<number>(95).fill(1 / 60), ...Array<number>(5).fill(1 / 10)];
  expect(summarizeFrames(frames)).toEqual({ seconds: 2.1, averageFps: 48, slowestFps: 10 });
  expect(summarizeFrames([])).toEqual({ seconds: 0, averageFps: 0, slowestFps: 0 });
});

test("quality steps down until there is nothing lower", () => {
  expect(lowerQuality("high")).toBe("medium");
  expect(lowerQuality("low")).toBeUndefined();
});

test("every quest, ring and place can be reached on foot", () => {
  const spots = [...STORY.map((quest) => quest.spot), ...RACE_GATES, ...PLACES, START];
  for (const spot of spots) {
    expect(Math.hypot(spot.x, spot.z)).toBeLessThan(WALKABLE_RADIUS);
    expect(groundHeight(spot.x, spot.z)).toBeGreaterThan(POND.waterLevel - 2.5);
  }
});

test("roads are never steeper than a horse can look good on", () => {
  for (const road of ROADS) {
    for (let i = 1; i < road.length; i++) {
      const [from, to] = [road[i - 1], road[i]];
      if (!from || !to) continue;
      for (let step = 0; step < 20; step++) {
        const at = (n: number) =>
          groundHeight(from.x + ((to.x - from.x) * n) / 20, from.z + ((to.z - from.z) * n) / 20);
        const run = Math.hypot(to.x - from.x, to.z - from.z) / 20;
        expect(Math.abs(at(step + 1) - at(step)) / run).toBeLessThan(0.75);
      }
    }
  }
});

test("the land each quest needs is open by the time it is asked for", () => {
  STORY.forEach((quest, done) => {
    const bounds = boundsFor(done);
    expect(Math.hypot(quest.spot.x - bounds.x, quest.spot.z - bounds.z)).toBeLessThan(
      bounds.radius,
    );
    if (quest.needs !== "raced") return;
    for (const gate of RACE_GATES)
      expect(Math.hypot(gate.x - bounds.x, gate.z - bounds.z)).toBeLessThan(bounds.radius - 2);
  });
  expect(isOpen(DEWFIELD, 0)).toBe(false);
  expect(isOpen(DEWFIELD, 1)).toBe(true);
  expect(isOpen(GLOOP_HOLLOW, 4)).toBe(false);
  for (const place of PLACES) expect(isOpen(place, STORY.length)).toBe(true);
});

test("fast travel always lands on open, dry ground", () => {
  for (const { arrival, place } of PLACE_INFO) {
    if (!arrival) continue;
    const opened = BOUNDS.find(({ questsNeeded }) => isOpen(place, questsNeeded));
    expect(Math.hypot(arrival.x - (opened?.x ?? 999), arrival.z - (opened?.z ?? 999))).toBeLessThan(
      opened?.radius ?? 0,
    );
    expect(groundHeight(arrival.x, arrival.z)).toBeGreaterThan(POND.waterLevel - 2);
  }
});

test("aim prefers the enemy the player is facing, and does nothing when off", () => {
  const ahead = { x: 0, z: 5 };
  const behind = { x: 0, z: -3 };
  const here = { x: 0, z: 0 };
  expect(chooseTarget(here, 0, [behind, ahead], "assist")).toBe(ahead);
  expect(chooseTarget(here, 0, [behind], "assist")).toBeUndefined();
  expect(chooseTarget(here, 0, [behind], "auto")).toBe(behind);
  expect(chooseTarget(here, 0, [ahead], "off")).toBeUndefined();
  expect(chooseTarget(here, 0, [{ x: 0, z: 40 }], "auto")).toBeUndefined();
});
