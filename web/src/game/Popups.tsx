import type { Popup } from "../world/World";
import { type Feed, useFeed } from "./Feed";

const STYLE: Record<Popup["kind"], string> = {
  hit: "text-white text-2xl lg:text-3xl",
  strong: "text-ember text-3xl lg:text-5xl",
  hurt: "text-[#ff7a66] text-3xl lg:text-4xl",
  gain: "text-[#bff29a] text-lg lg:text-2xl",
};

export function Popups({ feed }: { feed: Feed<readonly Popup[]> }) {
  const popups = useFeed(feed, (shown) => shown);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {popups.map(({ id, kind, text, left, top }) => (
        <span
          key={id}
          className={`popup absolute font-story font-bold tabular-nums ${STYLE[kind]}`}
          style={{ left: `${left * 100}%`, top: `${top * 100}%` }}
        >
          {text}
        </span>
      ))}
    </div>
  );
}
