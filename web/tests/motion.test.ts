import { Group } from "three";
import { expect, test } from "vitest";
import { createPoseBlend, trail } from "../src/world/motion";

test("the camera trails by the same distance when frames are uneven", () => {
  const rate = 16;
  const speed = 9.6;
  let at = 0;
  let camera = 0;
  const gaps: number[] = [];
  for (let i = 0; i < 200; i++) {
    const delta = i % 3 === 0 ? 1 / 30 : 1 / 60;
    const next = at + speed * delta;
    camera = trail(camera, at, next, rate, delta);
    at = next;
    if (i > 100) gaps.push(at - camera);
  }
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.001);
});

test("a joint glides into a new pose and then follows it exactly", () => {
  const joint = new Group();
  const join = createPoseBlend([joint]);
  join("run", 0.2, 1 / 60);
  let last = 0;
  let biggest = 0;
  for (let i = 0; i < 20; i++) {
    joint.rotation.x = 2;
    join("jump", 0.2, 1 / 60);
    biggest = Math.max(biggest, joint.rotation.x - last);
    last = joint.rotation.x;
  }
  expect(last).toBe(2);
  expect(biggest).toBeLessThan(0.3);
});
