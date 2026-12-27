import { useSyncExternalStore } from "react";

const PORTRAIT = "(orientation: portrait) and (pointer: coarse)";

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: "landscape") => Promise<void>;
};

/** Must be called from a tap. Android then turns by itself; iPhones ignore it and see the prompt. */
export async function enterLandscape(): Promise<void> {
  if (!matchMedia("(pointer: coarse)").matches) return;
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    await (screen.orientation as LockableOrientation).lock?.("landscape");
  } catch {
    return;
  }
}

export function useIsHeldUpright(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const query = matchMedia(PORTRAIT);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => matchMedia(PORTRAIT).matches,
  );
}
