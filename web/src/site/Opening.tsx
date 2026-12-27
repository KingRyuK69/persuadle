import { useEffect, useRef, useState } from "react";
import { GetTheApp } from "./GetTheApp";

type DataSaver = Navigator & { connection?: { saveData?: boolean } };

/** Real play behind the title. People who save data or prefer stillness keep the picture. */
function useFilm() {
  const [film, setFilm] = useState<string>();
  useEffect(() => {
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (isStill || (navigator as DataSaver).connection?.saveData) return;
    const isSmall = matchMedia("(max-width: 700px)").matches;
    const begin = () => setFilm(isSmall ? "/film/opening-tall.mp4" : "/film/opening.mp4");
    if (document.readyState === "complete") {
      begin();
      return;
    }
    addEventListener("load", begin, { once: true });
    return () => removeEventListener("load", begin);
  }, []);
  return film;
}

export function Opening({ onPlay }: { onPlay(): void }) {
  const film = useFilm();
  const video = useRef<HTMLVideoElement>(null);
  const [isShowing, setIsShowing] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the video appears once its file is chosen.
  useEffect(() => {
    if (!video.current) return;
    const watcher = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void video.current?.play().catch(() => {});
      else video.current?.pause();
    });
    watcher.observe(video.current);
    return () => watcher.disconnect();
  }, [film]);

  return (
    <header id="top" className="relative flex min-h-svh flex-col justify-end overflow-hidden">
      <img
        src="/art/hero.webp"
        alt="A rider looking over a green valley with floating islands at sunset"
        fetchPriority="high"
        className="absolute inset-0 size-full object-cover"
      />
      {film && (
        <video
          ref={video}
          src={film}
          muted
          loop
          playsInline
          tabIndex={-1}
          onPlaying={() => setIsShowing(true)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ${isShowing ? "opacity-100" : "opacity-0"}`}
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-night via-night/20 to-night/40"
      />
      <div className="relative flex flex-col items-start gap-6 px-5 pb-28 sm:px-10 sm:pb-32 lg:px-[max(2.5rem,4vw)]">
        <h1 className="legible max-w-2xl font-story text-5xl leading-[1.04] text-balance sm:text-6xl xl:max-w-3xl xl:text-8xl">
          Some monsters need a sword. Some need a kind word.
        </h1>
        <p className="legible max-w-xl text-lg leading-relaxed text-pretty lg:text-xl">
          Join the last guild in a valley that is forgetting how to speak. Free, in your browser, on
          your phone or computer.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onPlay}
            className="rounded-full bg-ember px-8 py-4 text-lg font-semibold text-night hover:bg-parchment"
          >
            Play now
          </button>
          <GetTheApp className="rounded-full border-2 border-parchment/80 bg-night/40 px-7 py-4 text-lg font-semibold hover:border-ember hover:text-ember" />
        </div>
      </div>
      <a
        href="#story"
        className="absolute inset-x-0 bottom-4 mx-auto flex w-fit flex-col items-center gap-1 rounded-full px-4 py-1 hover:text-ember"
      >
        <span className="legible">Walk in</span>
        <svg
          viewBox="0 0 24 34"
          aria-hidden="true"
          className="scroll-cue h-8 text-ember"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 5l7 7 7-7M5 18l7 7 7-7" />
        </svg>
      </a>
    </header>
  );
}
