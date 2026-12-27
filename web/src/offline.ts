import recordings from "@story/recordings.json";

const PICTURES = [
  "hero",
  "map",
  "town",
  "guild",
  "quarry",
  "run",
  "hollow",
  "clearing",
  "dewfield",
  "stable",
  "stair",
  "hall",
  "edrane",
  "wren",
  "kai",
  "suri",
  "ash",
];
const whenIdle = (work: () => void) =>
  "requestIdleCallback" in window
    ? requestIdleCallback(work, { timeout: 4000 })
    : setTimeout(work, 1500);

/** Saves the whole game into the browser quietly, so the next visit starts at once. */
export function keepGameInBrowser(loadGame: () => Promise<unknown>): void {
  whenIdle(() => void loadGame().catch(() => {}));
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const version = new URL(import.meta.url).pathname.split("/").pop() ?? "1";
  navigator.serviceWorker
    .register(`/sw.js?v=${version}`)
    .then(() => navigator.serviceWorker.ready)
    .then(({ active }) =>
      whenIdle(() =>
        active?.postMessage([
          ...recordings.map((key) => `/voices/${key}.m4a`),
          ...PICTURES.map((name) => `/art/${name}.webp`),
        ]),
      ),
    )
    .catch(() => {});
}
