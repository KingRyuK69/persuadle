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
}

export const QUALITIES: Record<QualityName, Quality> = {
  low: {
    pixelRatio: 1.5,
    grassBlades: 12000,
    grassArea: 24,
    plants: 0.22,
    trees: 0.34,
    shadowSize: 768,
    bloom: false,
    shadowReach: 17,
  },
  medium: {
    pixelRatio: 2,
    grassBlades: 34000,
    grassArea: 34,
    plants: 0.5,
    trees: 0.62,
    shadowSize: 1024,
    bloom: false,
    shadowReach: 22,
  },
  high: {
    pixelRatio: 2,
    grassBlades: 110000,
    grassArea: 54,
    plants: 1,
    trees: 1,
    shadowSize: 2048,
    bloom: true,
    shadowReach: 30,
  },
};

export const QUALITY_NAMES = Object.keys(QUALITIES) as QualityName[];

export function lowerQuality(name: QualityName): QualityName | undefined {
  return QUALITY_NAMES[QUALITY_NAMES.indexOf(name) - 1];
}

export function isQualityName(value: string | null): value is QualityName {
  return QUALITY_NAMES.includes(value as QualityName);
}

const REMEMBERED = "persuadle.picture";

export function rememberQuality(name: QualityName): void {
  try {
    localStorage.setItem(REMEMBERED, name);
  } catch {
    return;
  }
}

/** Phones start in the middle and ease off from there if they need to. */
export function suggestedQuality(): QualityName {
  try {
    const remembered = localStorage.getItem(REMEMBERED);
    if (isQualityName(remembered)) return remembered;
  } catch {
    return "low";
  }
  return matchMedia("(pointer: coarse)").matches ? "medium" : "high";
}
