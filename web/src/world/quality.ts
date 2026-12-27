export type QualityName = "low" | "medium" | "high";

export interface Quality {
  pixelRatio: number;
  grassBlades: number;
  grassArea: number;
  plants: number;
  trees: number;
  shadowSize: number;
  bloom: boolean;
  /** How far shadows reach, in metres. */
  shadowReach: number;
  /** Shadows are redrawn once every this many frames. */
  shadowEvery: number;
  smoothEdges: boolean;
}

export const QUALITIES: Record<QualityName, Quality> = {
  low: {
    pixelRatio: 1.15,
    grassBlades: 12000,
    grassArea: 24,
    plants: 0.22,
    trees: 0.34,
    shadowSize: 768,
    bloom: false,
    shadowReach: 17,
    shadowEvery: 3,
    smoothEdges: false,
  },
  medium: {
    pixelRatio: 1.5,
    grassBlades: 34000,
    grassArea: 34,
    plants: 0.5,
    trees: 0.62,
    shadowSize: 1024,
    bloom: false,
    shadowReach: 22,
    shadowEvery: 2,
    smoothEdges: true,
  },
  high: {
    pixelRatio: 1.5,
    grassBlades: 110000,
    grassArea: 54,
    plants: 1,
    trees: 1,
    shadowSize: 2048,
    bloom: true,
    shadowReach: 30,
    shadowEvery: 1,
    smoothEdges: true,
  },
};

export const QUALITY_NAMES = Object.keys(QUALITIES) as QualityName[];

export function lowerQuality(name: QualityName): QualityName | undefined {
  return QUALITY_NAMES[QUALITY_NAMES.indexOf(name) - 1];
}

export function isQualityName(value: string | null): value is QualityName {
  return QUALITY_NAMES.includes(value as QualityName);
}

const REMEMBERED = "persuadle.quality";

export function rememberQuality(name: QualityName): void {
  try {
    localStorage.setItem(REMEMBERED, name);
  } catch {
    return;
  }
}

/** Phones start light. A phone's processor says nothing about how fast it can draw. */
export function suggestedQuality(): QualityName {
  try {
    const remembered = localStorage.getItem(REMEMBERED);
    if (isQualityName(remembered)) return remembered;
  } catch {
    return "low";
  }
  return matchMedia("(pointer: coarse)").matches ? "low" : "high";
}
