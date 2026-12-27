import { lowerQuality, type QualityName } from "./quality";

const SMOOTH_FPS = 52;
const FAR_TOO_SLOW_FPS = 36;
/** Easing off has to buy at least this much speed to be kept. */
const WORTHWHILE_GAIN = 1.06;
const SHARPNESS_STEP = 0.14;
const LOWEST_SHARPNESS = 0.55;
/** Loading and other short pauses say nothing about how fast a device can draw. */
const IGNORED_SHARE = 0.15;

export interface Picture {
  quality: QualityName;
  sharpness: number;
}

/** The usual speed over some frames, leaving out the slowest few. */
export function usualFps(frameTimes: readonly number[]): number {
  const quickest = [...frameTimes]
    .sort((a, b) => a - b)
    .slice(0, Math.ceil(frameTimes.length * (1 - IGNORED_SHARE)));
  return quickest.length / quickest.reduce((sum, time) => sum + time, 0);
}

/** Decides what to give up on a slow device: sharpness first, then detail, and only what helps. */
export class Pacing {
  isSettled = false;
  private before: (Picture & { fps: number }) | undefined;

  constructor(public picture: Picture) {}

  /** Takes the latest speed and gives the picture to draw from now on. */
  judge(fps: number): Picture {
    if (this.isSettled) return this.picture;
    if (fps >= SMOOTH_FPS) {
      this.before = undefined;
      return this.picture;
    }
    const { before } = this;
    if (!before || fps >= before.fps * WORTHWHILE_GAIN) return this.easeOff(fps);
    const { quality, sharpness } = before;
    const didDropDetail = quality !== this.picture.quality;
    this.picture = { quality, sharpness };
    const lower = lowerQuality(quality);
    if (didDropDetail || !lower) {
      // Neither helps, so the browser is holding the speed down, as phones do to save power.
      this.isSettled = true;
      return this.picture;
    }
    this.before = { ...this.picture, fps };
    this.picture = { quality: lower, sharpness: 1 };
    return this.picture;
  }

  private easeOff(fps: number): Picture {
    const { quality, sharpness } = this.picture;
    this.before = { quality, sharpness, fps };
    const lower = lowerQuality(quality);
    const canSoften = sharpness - SHARPNESS_STEP >= LOWEST_SHARPNESS;
    if (lower && (fps < FAR_TOO_SLOW_FPS || !canSoften))
      this.picture = { quality: lower, sharpness: 1 };
    else if (canSoften) this.picture = { quality, sharpness: sharpness - SHARPNESS_STEP };
    else this.isSettled = true;
    return this.picture;
  }
}
