import { useSyncExternalStore } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

export type Device =
  "ios" | "ios-other" | "in-app" | "android" | "mac-safari" | "firefox" | "computer";

let prompt: InstallPrompt | undefined;
const listeners = new Set<() => void>();
const change = (next: InstallPrompt | undefined) => {
  prompt = next;
  for (const listener of listeners) listener();
};

// Browsers offer this once, often before the page is drawn, so it is caught as early as possible.
addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  change(event as InstallPrompt);
});
addEventListener("appinstalled", () => change(undefined));

/** The browser's own install window, when it has one ready. */
export function useInstallPrompt(): (() => void) | undefined {
  const ready = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => prompt,
  );
  return ready && (() => void ready.prompt().finally(() => change(undefined)));
}

export function isInstalled(): boolean {
  return (
    matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches ||
    ("standalone" in navigator && navigator.standalone === true)
  );
}

/** Which set of steps this visitor needs. */
export function deviceOf(agent: string, touchPoints: number): Device {
  const isApplePhone =
    /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1);
  if (/Instagram|FBAN|FBAV|Line\/|WhatsApp|LinkedInApp|Snapchat|; wv\)/.test(agent))
    return "in-app";
  if (isApplePhone) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(agent) ? "ios-other" : "ios";
  if (/Android/.test(agent)) return "android";
  if (/Firefox/.test(agent)) return "firefox";
  if (/Macintosh/.test(agent) && !/Chrome|Chromium|Edg/.test(agent)) return "mac-safari";
  return "computer";
}
