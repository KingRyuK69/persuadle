import { expect, test } from "vitest";
import { Pacing, type Picture, usualFps } from "../src/world/pacing";

const DETAIL = { low: 1, medium: 2, high: 4 };

function play(first: Picture, fpsOf: (picture: Picture) => number): Pacing {
  const pacing = new Pacing(first);
  for (let i = 0; i < 20; i++) pacing.judge(fpsOf(pacing.picture));
  return pacing;
}

test("a loading pause does not count as a slow device", () => {
  const frames = [...Array(66).fill(1 / 60), 0.4, 0.2, 0.1];
  expect(usualFps(frames)).toBeCloseTo(60);
});

test("a fast device keeps the full picture", () => {
  const start: Picture = { quality: "high", sharpness: 1 };
  expect(play(start, () => 60).picture).toEqual(start);
});

test("a device that struggles with pixels ends up smooth", () => {
  const fps = ({ quality, sharpness }: Picture) =>
    Math.min(60, 110 / (DETAIL[quality] * sharpness ** 2));
  expect(fps(play({ quality: "high", sharpness: 1 }, fps).picture)).toBeGreaterThanOrEqual(52);
});

test("a device that struggles with detail drops detail and stays sharp", () => {
  const { picture } = play({ quality: "medium", sharpness: 1 }, ({ quality }) =>
    quality === "low" ? 60 : 42,
  );
  expect(picture).toEqual({ quality: "low", sharpness: 1 });
});

test.each([30, 40])("a phone held at %i fps by its battery saver keeps its picture", (fps) => {
  const start: Picture = { quality: "medium", sharpness: 1 };
  const pacing = play(start, () => fps);
  expect(pacing.picture).toEqual(start);
  expect(pacing.isSettled).toBe(true);
});
