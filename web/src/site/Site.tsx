import { useEffect, useRef, useState } from "react";
import { RANKS } from "../adventure/adventurer";
import { CONTROLS, INSTALL, NEXT, QUESTIONS, SUPPORT_URL } from "./content";
import { GuildLife } from "./GuildLife";
import { Journey } from "./Journey";
import { useSmoothScroll } from "./useSmoothScroll";

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

function useInstallPrompt(): InstallPrompt | undefined {
  const [prompt, setPrompt] = useState<InstallPrompt>();
  useEffect(() => {
    const keep = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const forget = () => setPrompt(undefined);
    addEventListener("beforeinstallprompt", keep);
    addEventListener("appinstalled", forget);
    return () => {
      removeEventListener("beforeinstallprompt", keep);
      removeEventListener("appinstalled", forget);
    };
  }, []);
  return prompt;
}

function PlayButton({ onPlay, children }: { onPlay(): void; children: string }) {
  return (
    <button
      type="button"
      onClick={onPlay}
      className="rounded-full bg-ember px-8 py-4 text-lg font-semibold text-night hover:bg-parchment"
    >
      {children}
    </button>
  );
}

const heading = "font-story text-3xl text-balance sm:text-5xl";

export function Site({ onPlay }: { onPlay(): void }) {
  const installPrompt = useInstallPrompt();
  const page = useRef<HTMLDivElement>(null);
  useSmoothScroll(page);
  return (
    <div ref={page} className="h-full overflow-x-clip overflow-y-auto bg-night text-parchment">
      <div>
        <header
          id="top"
          className="relative flex min-h-svh flex-col justify-between overflow-hidden"
        >
          <img
            src="/art/hero.webp"
            alt="A rider looking over a green valley with floating islands at sunset"
            className="hero-drift absolute inset-0 size-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-linear-to-t from-night via-night/5 to-night/35"
          />
          <nav
            aria-label="Main"
            className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 sm:px-10"
          >
            <a href="#top" className="font-story text-xl">
              Persuadle World
            </a>
            <div className="flex gap-5 text-sm">
              <a href="#guild" className="py-2 hover:text-ember">
                The guild
              </a>
              <a href="#road" className="py-2 hover:text-ember">
                The road
              </a>
              <a href="#play" className="py-2 hover:text-ember">
                How to play
              </a>
              <a href="#install" className="py-2 hover:text-ember">
                Install
              </a>
            </div>
          </nav>
          <div className="relative flex flex-col items-start gap-6 px-5 pb-28 sm:px-10 sm:pb-32">
            <h1 className="legible max-w-xl font-story text-5xl leading-[1.04] text-balance sm:text-6xl xl:max-w-2xl xl:text-7xl">
              Some monsters need a sword. Some need a kind word.
            </h1>
            <p className="legible max-w-xl text-lg leading-relaxed text-pretty">
              Join the guild, take its contracts, bring down the king in the hollow, and talk a
              stone man back to life. Free, in your browser.
            </p>
            <PlayButton onPlay={onPlay}>Play now</PlayButton>
          </div>
          <a
            href="#hush"
            className="absolute inset-x-0 bottom-4 mx-auto flex w-fit flex-col items-center gap-2 rounded-full px-4 py-1 hover:text-ember"
          >
            <span className="legible">See the road ahead</span>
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

        <main>
          <section
            id="hush"
            className="mx-auto flex min-h-svh max-w-4xl flex-col justify-center px-5 py-20"
          >
            <h2 className={heading}>The Hush</h2>
            <div className="mt-6 flex flex-col gap-8 font-story text-2xl leading-relaxed text-parchment/95 sm:text-3xl">
              <p className="reveal">
                In this world, words hold things together. A name keeps a person whole. A promise
                keeps a bridge standing.
              </p>
              <p className="reveal">
                A year ago, a silence began to spread. People call it the Hush. Whoever it touches
                forgets their own story, a little at a time, until they turn to stone.
              </p>
              <p className="reveal">
                A few people's words still have power. They are called Speakers, and the guild in
                Lanternrest is looking for one more.
              </p>
            </div>
          </section>

          <GuildLife />

          <Journey />

          <section className="bg-parchment px-5 py-20 text-night sm:px-10">
            <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
              <div>
                <h2 className={heading}>Earn your rank</h2>
                <p className="mt-4 max-w-md text-lg leading-relaxed">
                  Every contract, race and boss adds experience to your guild card. Start at F. When
                  the story ends, the guild keeps sending contracts, all the way to S.
                </p>
              </div>
              <ol className="flex items-end justify-between gap-1">
                {RANKS.map((rank, i) => (
                  <li key={rank.letter} className="flex flex-col items-center gap-1">
                    <span
                      className="font-story leading-none"
                      style={{ fontSize: `${2 + i * 0.62}rem` }}
                    >
                      {rank.letter}
                    </span>
                    <span className="text-xs text-night/75 tabular-nums">{rank.xp}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section id="play" className="mx-auto max-w-4xl px-5 py-20 sm:py-28">
            <h2 className={heading}>How to play</h2>
            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-md text-left">
                <thead className="text-sm text-parchment/70">
                  <tr>
                    <th className="py-2 font-normal">Action</th>
                    <th className="py-2 font-normal">Computer</th>
                    <th className="py-2 font-normal">Phone</th>
                  </tr>
                </thead>
                <tbody>
                  {CONTROLS.map(([action, computer, phone]) => (
                    <tr key={action} className="border-t border-parchment/15">
                      <th scope="row" className="py-3 pr-4 font-normal">
                        {action}
                      </th>
                      <td className="py-3 pr-4 text-ember">{computer}</td>
                      <td className="py-3 text-parchment/85">{phone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3 className="mt-14 font-story text-2xl">Talking to Oren</h3>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-parchment/85">
              There is no correct sentence. Notice what is around him, ask gentle questions and be
              honest. Orders and flattery make him close up. If you get stuck, the game gives you
              hints.
            </p>
          </section>

          <section id="install" className="bg-river px-5 py-20 sm:px-10">
            <div className="mx-auto max-w-6xl">
              <h2 className={heading}>Put it on your home screen</h2>
              <p className="mt-4 max-w-2xl text-lg leading-relaxed text-parchment/90">
                There is no app store and no big download. Install it from this page and it opens
                like any other app. You need an internet connection to play.
              </p>
              {installPrompt && (
                <button
                  type="button"
                  onClick={() => void installPrompt.prompt()}
                  className="mt-8 rounded-full bg-parchment px-7 py-4 text-lg font-semibold text-night hover:bg-ember"
                >
                  Install on this device
                </button>
              )}
              <dl className="mt-10 grid gap-8 md:grid-cols-3">
                {INSTALL.map(([device, steps]) => (
                  <div key={device}>
                    <dt className="font-story text-2xl">{device}</dt>
                    <dd className="mt-2 leading-relaxed text-parchment/90">{steps}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section className="mx-auto grid max-w-6xl gap-16 px-5 py-20 sm:px-10 sm:py-28 md:grid-cols-2">
            <div>
              <h2 className="font-story text-3xl sm:text-4xl">Not built yet</h2>
              <dl className="mt-6 flex flex-col gap-5">
                {NEXT.map(([title, detail]) => (
                  <div key={title}>
                    <dt className="text-lg text-ember">{title}</dt>
                    <dd className="mt-1 leading-relaxed text-parchment/85">{detail}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div>
              <h2 className="font-story text-3xl sm:text-4xl">Questions</h2>
              <div className="mt-6 flex flex-col">
                {QUESTIONS.map(([question, answer]) => (
                  <details key={question} className="border-t border-parchment/15 py-4">
                    <summary className="cursor-pointer text-lg hover:text-ember">
                      {question}
                    </summary>
                    <p className="mt-2 leading-relaxed text-parchment/85">{answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        </main>

        <section className="mx-auto max-w-4xl px-5 py-20 sm:py-28">
          <h2 className={heading}>Who made this</h2>
          <p className="reveal mt-6 max-w-2xl font-story text-xl leading-relaxed sm:text-2xl">
            Persuadle World is made by Sohom Neogi, a full stack and AI engineer in Kolkata who
            wanted a game where listening is a superpower.
          </p>
          <a
            href="https://github.com/KingRyuK69"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-block text-lg text-ember underline underline-offset-4 hover:text-parchment"
          >
            See his work on GitHub
          </a>
        </section>

        <footer className="flex flex-col items-center gap-8 px-5 pt-6 pb-20 text-center">
          <h2 className={heading}>Oren is waiting.</h2>
          <PlayButton onPlay={onPlay}>Play now</PlayButton>
          {SUPPORT_URL && (
            <a
              href={SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-parchment/85 underline decoration-ember underline-offset-4 hover:text-ember"
            >
              Like the game? Buy me a coffee
            </a>
          )}
        </footer>
      </div>
    </div>
  );
}
