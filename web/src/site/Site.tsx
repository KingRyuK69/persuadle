import { useEffect, useRef, useState } from "react";
import { ComingNext } from "./ComingNext";
import { QUESTIONS, SECTIONS, SUPPORT_URL } from "./content";
import { FieldGuide } from "./FieldGuide";
import { GetTheApp } from "./GetTheApp";
import { Opening } from "./Opening";
import { Story } from "./Story";
import { useSmoothScroll } from "./useSmoothScroll";

/** Which section is under the middle of the screen. */
function useCurrentSection(): string | undefined {
  const [current, setCurrent] = useState<string>();
  useEffect(() => {
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries)
          setCurrent((now) => (isIntersecting ? target.id : now === target.id ? undefined : now));
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const [id] of SECTIONS) {
      const section = document.getElementById(id);
      if (section) watcher.observe(section);
    }
    return () => watcher.disconnect();
  }, []);
  return current;
}

export function Site({ onPlay }: { onPlay(): void }) {
  const page = useRef<HTMLDivElement>(null);
  const current = useCurrentSection();
  useSmoothScroll(page);
  return (
    <div ref={page} className="h-full overflow-x-clip overflow-y-auto bg-night text-parchment">
      <div>
        <div
          className={`fixed inset-x-0 top-0 z-20 pt-[env(safe-area-inset-top)] max-lg:bg-night/95 ${current && current !== "story" ? "bg-night/95 pb-3" : "bg-linear-to-b from-night/90 via-night/60 to-transparent pb-3 lg:pb-5"}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 pt-3 sm:px-10">
            <a href="#top" className="py-2 font-story text-xl">
              Persuadle<span className="max-sm:hidden"> World</span>
            </a>
            <nav
              aria-label="Main"
              className="order-last -mx-1 flex w-full justify-between text-sm sm:text-base lg:order-none lg:w-auto lg:gap-3"
            >
              {SECTIONS.map(([id, name]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  aria-current={current === id ? "true" : undefined}
                  className={`rounded-full px-2.5 py-2.5 sm:px-4 ${current === id ? "bg-parchment/15 text-ember" : "hover:text-ember"}`}
                >
                  {name}
                </a>
              ))}
            </nav>
            <div className="flex gap-2">
              <GetTheApp className="rounded-full border border-parchment/60 px-4 py-2 text-sm font-semibold hover:border-ember hover:text-ember sm:text-base" />
              <button
                type="button"
                onClick={onPlay}
                className="rounded-full bg-ember px-5 py-2 text-sm font-semibold text-night hover:bg-parchment sm:text-base"
              >
                Play
              </button>
            </div>
          </div>
        </div>

        <Opening onPlay={onPlay} />
        <main>
          <Story onPlay={onPlay} />
          <FieldGuide />
          <ComingNext />

          <section id="maker" className="bg-river px-5 pt-32 pb-20 sm:px-10 lg:py-28">
            <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 lg:grid-cols-[3fr_2fr]">
              <div>
                <h2 className="font-story text-4xl text-balance sm:text-6xl">
                  Hi, I'm Sohom. I taught a rock to have feelings.
                </h2>
                <p className="mt-5 max-w-xl text-lg leading-relaxed sm:text-xl">
                  I'm a full stack and AI engineer in Kolkata. Most games ask how hard you can hit.
                  I wanted one that also asks how well you can listen. Every tree, horse and slime
                  here is drawn by code, with no models from a store.
                </p>
                <a
                  href="https://github.com/KingRyuK69/persuadle"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-block py-2 text-lg text-ember underline underline-offset-4 hover:text-parchment"
                >
                  See how it's built on GitHub
                </a>
                <div className="mt-8 max-w-xl border-l-4 border-ember pl-5">
                  <h3 className="font-story text-2xl">Oren's lamp burns oil. Mine burns coffee.</h3>
                  <p className="mt-1 leading-relaxed text-parchment/90">
                    The whole valley is free to play. If it gave you a good evening, a coffee keeps
                    me up writing the next chapter.
                  </p>
                  <a
                    href={SUPPORT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-block rounded-full bg-parchment px-6 py-3 font-semibold text-night hover:bg-ember"
                  >
                    Buy me a coffee
                  </a>
                </div>
              </div>
              <div>
                <h2 className="font-story text-3xl">Questions people ask</h2>
                <div className="mt-4">
                  {QUESTIONS.map(([question, answer]) => (
                    <details key={question} className="border-t border-parchment/25 py-3.5">
                      <summary className="cursor-pointer text-lg hover:text-ember">
                        {question}
                      </summary>
                      <p className="mt-2 leading-relaxed text-parchment/90">{answer}</p>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="relative flex min-h-[80svh] flex-col items-center justify-center gap-7 overflow-hidden px-5 text-center">
          <img
            src="/art/guild.webp"
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
          <div aria-hidden="true" className="absolute inset-0 bg-night/55" />
          <h2 className="legible relative font-story text-5xl text-balance sm:text-7xl">
            The lamps are lit. Come in.
          </h2>
          <div className="relative flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onPlay}
              className="rounded-full bg-ember px-8 py-4 text-lg font-semibold text-night hover:bg-parchment"
            >
              Play now
            </button>
            <GetTheApp className="rounded-full border-2 border-parchment/80 bg-night/50 px-7 py-4 text-lg font-semibold hover:border-ember hover:text-ember" />
          </div>
        </footer>
      </div>
    </div>
  );
}
