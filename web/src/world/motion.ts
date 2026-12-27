import type { Object3D } from "three";
import { clamp01 } from "./noise";

/**
 * Follows something moving from one point to another during this step. It trails by the same
 * distance however long the step was, so uneven frames never make the picture shake.
 */
export function trail(value: number, from: number, to: number, rate: number, delta: number) {
  if (delta <= 0) return value;
  const behind = (to - from) / delta / rate;
  return to - behind + (value - from + behind) * Math.exp(-rate * delta);
}

type Pose = readonly [number, number, number, number];

const poseOf = ({ rotation, position }: Object3D): Pose => [
  rotation.x,
  rotation.y,
  rotation.z,
  position.y,
];

/**
 * Joins one movement to the next. Call it after posing the joints: when `state` changes, they
 * glide from where they were instead of jumping.
 */
export function createPoseBlend(joints: readonly Object3D[]) {
  let shown = joints.map(poseOf);
  let from = shown;
  let current: string | undefined;
  let share = 1;
  return (state: string, seconds: number, delta: number): void => {
    if (state !== current) {
      share = current === undefined ? 1 : 0;
      from = shown;
      current = state;
    }
    share = clamp01(share + delta / seconds);
    if (share < 1) {
      const eased = share * share * (3 - 2 * share);
      joints.forEach((joint, i) => {
        const [x, y, z, height] = from[i] as Pose;
        joint.rotation.x = x + (joint.rotation.x - x) * eased;
        joint.rotation.y = y + (joint.rotation.y - y) * eased;
        joint.rotation.z = z + (joint.rotation.z - z) * eased;
        joint.position.y = height + (joint.position.y - height) * eased;
      });
    }
    shown = joints.map(poseOf);
  };
}
