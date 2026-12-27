import { useEffect, useRef, useState } from "react";
import { CHAPTERS, type Chapter } from "./content";
import { TalkToOren } from "./TalkToOren";

const between = (from: number, to: number, share: number) => from + (to - from) * share;
const glide = (share: number) => share * share * (3 - 2 * share);

/** How far through the chapters the middle of the screen is: 2.5 is halfway from the third to the fourth. */
function readingPlace(chapters: readonly Element[]): number {
  const middle = innerHeight / 2;
  const centers = chapters.map((chapter) => {
    const { top, height } = chapter.getBoundingClientRect();
    return top + height / 2 - middle;
  });
  const next = centers.findIndex((center) => center > 0);
  if (next === 0) return 0;
  if (next === -1) return centers.length - 1;
  const [before, after] = [centers[next - 1] ?? 0, centers[next] ?? 1];
  return next - 1 + -before / (after - before);
}

/** The game's own round map. It rides from place to place as the reader scrolls. */
function moveMap(sheet: HTMLElement, arrow: SVGElement, place: number): void {
  const at = Math.min(CHAPTERS.length - 1, Math.floor(place));
  const from = CHAPTERS[at] as Chapter;
  const to = CHAPTERS[at + 1] ?? from;
  const share = glide(Math.min(1, Math.max(0, (place - at - 0.25) / 0.5)));
  const left = between(from.onMap.left, to.onMap.left, share);
  const top = between(from.onMap.top, to.onMap.top, share);
  sheet.style.transform = `translate(${-left * 100}%, ${-top * 100}%)`;
  const [dx, dy] = [to.onMap.left - from.onMap.left, to.onMap.top - from.onMap.top];
  if (Math.hypot(dx, dy) > 0.01)
    arrow.style.transform = `rotate(${Math.atan2(dx, -dy).toFixed(2)}rad)`;
}

export function Story({ onPlay }: { onPlay(): void }) {
  const list = useRef<HTMLOListElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const arrow = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const chapters = [...(list.current?.children ?? [])];
    const update = () => {
      const place = readingPlace(chapters);
      setActive(Math.round(place));
      if (sheet.current && arrow.current) moveMap(sheet.current, arrow.current, place);
    };
    update();
    addEventListener("scroll", update, { passive: true, capture: true });
    addEventListener("resize", update);
    return () => {
      removeEventListener("scroll", update, { capture: true });
      removeEventListener("resize", update);
    };
  }, []);

  const here = CHAPTERS[active] ?? CHAPTERS[0];
  return (
    <section id="story" aria-label="The story" className="relative">
      <div className="sticky top-0 h-svh overflow-hidden">
        {CHAPTERS.map(({ id, picture }, i) => (
          <img
            key={id}
            src={`/art/${picture}.webp`}
            alt=""
            loading={i < 2 ? "eager" : "lazy"}
            className={`absolute inset-0 size-full object-cover transition-[opacity,scale] duration-1000 ease-out ${i === active ? "scale-100 opacity-100" : "scale-108 opacity-0"}`}
          />
        ))}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-night via-night/55 to-night/40 lg:bg-linear-to-r lg:from-night/95 lg:via-night/55 lg:to-night/5"
        />
        <div
          className={`absolute top-32 right-4 flex flex-col items-center gap-2 transition-opacity duration-500 lg:top-auto lg:right-12 lg:bottom-12 lg:gap-3 ${here?.id === "clearing" ? "max-lg:opacity-0" : ""}`}
        >
          <div className="relative size-24 overflow-hidden rounded-full border-4 border-[#5b3d24] shadow-xl shadow-night/60 lg:size-60 lg:border-6">
            <div ref={sheet} className="absolute top-1/2 left-1/2 aspect-square w-[320%]">
              <img src="/art/map.webp" alt="" width={1200} height={1200} className="size-full" />
              {CHAPTERS.map(({ id, onMap }, i) => (
                <span
                  key={id}
                  className={`absolute size-[1.4%] -translate-1/2 rounded-full ${i <= active ? "bg-ember" : "bg-[#5b3d24]"}`}
                  style={{ left: `${onMap.left * 100}%`, top: `${onMap.top * 100}%` }}
                />
              ))}
            </div>
            <svg
              ref={arrow}
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="absolute inset-0 m-auto size-5 lg:size-8"
            >
              <path
                d="M12 1 20 21 12 16 4 21Z"
                className="fill-white stroke-[#17303b]"
                strokeWidth="1.8"
              />
            </svg>
          </div>
          <p aria-hidden="true" className="legible hidden font-story text-lg lg:block">
            {here?.place}
          </p>
        </div>
      </div>

      <ol ref={list} className="relative -mt-[100svh]">
        {CHAPTERS.map(({ id, place, title, story, facts }) => (
          <li
            key={id}
            className="flex min-h-[135svh] items-end px-5 pb-[18svh] sm:px-10 lg:min-h-[150svh] lg:items-center lg:pb-0"
          >
            <article className="w-full max-w-xl lg:ml-[4vw]">
              <p className="legible text-ember">{place}</p>
              <h3 className="legible mt-1 font-story text-4xl leading-[1.08] text-balance sm:text-5xl lg:text-6xl">
                {title}
              </h3>
              {story.map((words) => (
                <p
                  key={words}
                  className="legible mt-4 text-lg leading-relaxed text-pretty text-parchment/95 lg:text-xl"
                >
                  {words}
                </p>
              ))}
              {facts && (
                <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
                  {facts.map(([label, value]) => (
                    <div key={label}>
                      <dt className="legible text-sm text-parchment/75">{label}</dt>
                      <dd className="legible font-story text-xl">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {id === "clearing" && <TalkToOren onPlay={onPlay} />}
            </article>
          </li>
        ))}
      </ol>
    </section>
  );
}
