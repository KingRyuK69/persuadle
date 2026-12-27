export interface FrameReport {
  seconds: number;
  averageFps: number;
  slowestFps: number;
}

const SLOWEST_SHARE = 0.05;

export function summarizeFrames(frameTimes: readonly number[]): FrameReport {
  if (frameTimes.length === 0) return { seconds: 0, averageFps: 0, slowestFps: 0 };
  const total = frameTimes.reduce((sum, time) => sum + time, 0);
  const slowestFirst = [...frameTimes].sort((a, b) => b - a);
  const slowest = slowestFirst.slice(0, Math.max(1, Math.floor(frameTimes.length * SLOWEST_SHARE)));
  const slowestTotal = slowest.reduce((sum, time) => sum + time, 0);
  return {
    seconds: Math.round(total * 10) / 10,
    averageFps: Math.round(frameTimes.length / total),
    slowestFps: Math.round(slowest.length / slowestTotal),
  };
}
