import type { StickState } from "../world/controls";
import { type Feed, useFeed } from "./Feed";

export function Stick({ feed }: { feed: Feed<StickState | undefined> }) {
  const stick = useFeed(feed, (state) => state);
  if (!stick) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 size-28 rounded-full border border-parchment/40 bg-night/25"
      style={{
        transform: `translate(${stick.originX}px, ${stick.originY}px) translate(-50%, -50%)`,
      }}
    >
      <div
        className="absolute top-1/2 left-1/2 size-12 rounded-full bg-parchment/70"
        style={{ transform: `translate(-50%, -50%) translate(${stick.x}px, ${stick.y}px)` }}
      />
    </div>
  );
}
