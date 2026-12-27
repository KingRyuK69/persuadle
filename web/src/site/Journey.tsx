import { useEffect, useRef, useState } from "react";
import { STOPS } from "./content";

const ZOOM = 2.3;

/** The map stays in view and travels from place to place as the reader scrolls. */
export function Journey() {
  const list = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!list.current) return;
    const items = [...list.current.children];
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) setActive(items.indexOf(entry.target));
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const item of items) watcher.observe(item);
    return () => watcher.disconnect();
  }, []);

  const stop = STOPS[active] ?? STOPS[0];
  if (!stop) return null;
  const { left, top } = stop.onMap;
  const shift = (position: number) => Math.min(0, Math.max(1 - ZOOM, 0.5 - position * ZOOM)) * 100;
  return (
    <section id="road" className="relative lg:grid lg:grid-cols-2">
      <div className="sticky top-0 z-10 h-[38svh] overflow-hidden lg:h-svh">
        <div className="journey-map absolute top-1/2 left-1/2 aspect-square w-[max(100%,38svh)] -translate-1/2 lg:w-[max(100%,100svh)]">
          <div
            className="size-full origin-top-left transition-transform duration-[1400ms] ease-[cubic-bezier(0.6,0,0.15,1)] motion-reduce:transition-none"
            style={{ transform: `translate(${shift(left)}%, ${shift(top)}%) scale(${ZOOM})` }}
          >
            <img
              src="/art/map.webp"
              alt="An inked map of the Lantern Valley"
              width={1200}
              height={1200}
              className="size-full"
            />
            {STOPS.map(({ id, onMap }, i) => (
              <span
                key={id}
                aria-hidden="true"
                className={`absolute -translate-1/2 rounded-full transition-all duration-700 ${i === active ? "size-[3%] bg-ember shadow-[0_0_30px_12px_rgb(246_182_91/0.7)]" : i < active ? "size-[1.6%] bg-[#a8482f]" : "size-[1.6%] bg-[#5b3d24]/60"}`}
                style={{ left: `${onMap.left * 100}%`, top: `${onMap.top * 100}%` }}
              />
            ))}
          </div>
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-night via-transparent to-night/60 lg:bg-linear-to-l lg:to-night/20"
        />
      </div>
      <ol ref={list} className="relative">
        {STOPS.map((place, i) => (
          <li
            key={place.id}
            className="flex min-h-[78svh] flex-col justify-center gap-5 px-5 py-14 sm:px-10 lg:min-h-svh lg:px-16"
          >
            <img
              src={`/art/${place.id}.webp`}
              alt=""
              loading="lazy"
              width={1120}
              height={630}
              className="reveal aspect-video w-full rounded-2xl object-cover"
            />
            <h3 className="reveal font-story text-4xl sm:text-5xl">{place.name}</h3>
            <p className="reveal max-w-xl text-lg leading-relaxed text-parchment/90">
              {place.story}
            </p>
            <p className="reveal text-ember sm:text-lg">{place.activity}</p>
            {i === STOPS.length - 1 && (
              <p className="reveal max-w-xl text-parchment/75">
                The road goes on past the mountains. Those lands aren't open yet.
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
