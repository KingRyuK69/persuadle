import { Color, Vector3 } from "three";
import { clamp01, smoothstep } from "./noise";

export interface Daylight {
  sunDirection: Vector3;
  lightDirection: Vector3;
  lightColor: Color;
  lightStrength: number;
  zenith: Color;
  horizon: Color;
  skyFill: Color;
  groundFill: Color;
  fillStrength: number;
  night: number;
  /** How quickly things fade with distance. */
  mist: number;
}

interface Palette {
  hour: number;
  zenith: string;
  horizon: string;
  light: string;
  strength: number;
  skyFill: string;
  groundFill: string;
  fill: number;
}

const PALETTES: readonly Palette[] = [
  {
    hour: 0,
    zenith: "#0a1a3a",
    horizon: "#2a4a78",
    light: "#a9c6ff",
    strength: 1.5,
    skyFill: "#5f86cc",
    groundFill: "#1d2c38",
    fill: 1.25,
  },
  {
    hour: 5,
    zenith: "#16294f",
    horizon: "#59678c",
    light: "#a9c6ff",
    strength: 0.7,
    skyFill: "#6d88bf",
    groundFill: "#222f33",
    fill: 1.25,
  },
  {
    hour: 6.4,
    zenith: "#4f7fc4",
    horizon: "#ffc391",
    light: "#ffb97e",
    strength: 2.8,
    skyFill: "#c0c9ea",
    groundFill: "#6b5a40",
    fill: 1.9,
  },
  {
    hour: 8.5,
    zenith: "#2b85e0",
    horizon: "#b9e2fb",
    light: "#ffebc6",
    strength: 3.7,
    skyFill: "#cfe6ff",
    groundFill: "#6f6e44",
    fill: 1.75,
  },
  {
    hour: 13,
    zenith: "#1f78dd",
    horizon: "#a9dcfa",
    light: "#fff5df",
    strength: 3.7,
    skyFill: "#d2e9ff",
    groundFill: "#6f7446",
    fill: 1.75,
  },
  {
    hour: 16.3,
    zenith: "#3a86d8",
    horizon: "#ffe0a8",
    light: "#ffdc9c",
    strength: 4.8,
    skyFill: "#d6dcf0",
    groundFill: "#8a7446",
    fill: 2.1,
  },
  {
    hour: 17.6,
    zenith: "#5a7ac0",
    horizon: "#ffb56b",
    light: "#ffae57",
    strength: 4.4,
    skyFill: "#cfbfdc",
    groundFill: "#80603c",
    fill: 2.0,
  },
  {
    hour: 18.8,
    zenith: "#35427f",
    horizon: "#d97f78",
    light: "#e09aa8",
    strength: 0.9,
    skyFill: "#9797cc",
    groundFill: "#41383d",
    fill: 1.6,
  },
  {
    hour: 20.5,
    zenith: "#0e2048",
    horizon: "#345786",
    light: "#a9c6ff",
    strength: 1.4,
    skyFill: "#5f86cc",
    groundFill: "#1e2d38",
    fill: 1.3,
  },
];

const HOURS = 24;

export function sunDirectionAt(hour: number): Vector3 {
  const angle = ((hour - 6) / HOURS) * Math.PI * 2;
  return new Vector3(0.42, Math.sin(angle) * 0.95, Math.cos(angle)).normalize();
}

export function daylightAt(hourOfDay: number): Daylight {
  const hour = ((hourOfDay % HOURS) + HOURS) % HOURS;
  const next = PALETTES.findIndex((palette) => palette.hour > hour);
  const toIndex = next === -1 ? 0 : next;
  const from = PALETTES[(toIndex + PALETTES.length - 1) % PALETTES.length] as Palette;
  const to = PALETTES[toIndex] as Palette;
  const span = (to.hour - from.hour + HOURS) % HOURS;
  const t = clamp01((hour - from.hour) / span);
  const mix = (a: string, b: string) => new Color(a).lerp(new Color(b), t);
  const mixNumber = (a: number, b: number) => a + (b - a) * t;

  const sunDirection = sunDirectionAt(hour);
  const moonDirection = new Vector3(
    -0.35,
    -sunDirection.y + 0.35,
    sunDirection.z * -0.8 - 0.3,
  ).normalize();
  const sunIsUp = sunDirection.y > -0.02;
  const nearHorizon = smoothstep(0.0, 0.09, Math.abs(sunDirection.y + 0.02));

  return {
    sunDirection,
    lightDirection: sunIsUp ? sunDirection : moonDirection,
    lightColor: mix(from.light, to.light),
    lightStrength: mixNumber(from.strength, to.strength) * nearHorizon,
    zenith: mix(from.zenith, to.zenith),
    horizon: mix(from.horizon, to.horizon),
    skyFill: mix(from.skyFill, to.skyFill),
    groundFill: mix(from.groundFill, to.groundFill),
    fillStrength: mixNumber(from.fill, to.fill),
    night: 1 - smoothstep(-0.22, 0.06, sunDirection.y),
    mist: 0.0036,
  };
}
