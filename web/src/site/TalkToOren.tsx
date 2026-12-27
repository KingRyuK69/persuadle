import { useEffect, useRef, useState } from "react";
import { type Exchange, talk } from "../talk/client";

const FIRST_TRUST = 20;
const STARTERS = [
  "Do you mind if I sit here a while?",
  "Why is your lantern out?",
  "Who taught you to light them?",
] as const;

/** The same Oren as in the game, met on the page itself. Typing only, and nothing is kept. */
export function TalkToOren({ onPlay }: { onPlay(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState("");
  const [history, setHistory] = useState<readonly Exchange[]>([]);
  const [trust, setTrust] = useState(FIRST_TRUST);
  const [isFreed, setIsFreed] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [said, setSaid] = useState("");

  useEffect(() => {
    if (!box.current) return;
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      watcher.disconnect();
      fetch("/api/scenes/oren")
        .then((response) => response.json())
        .then((scene: { opening_line: string }) => setLine((now) => now || scene.opening_line))
        .catch(() => setLine("…"));
    });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);

  const say = async (words: string) => {
    const player = words.trim();
    if (!player || isThinking) return;
    setSaid("");
    setIsThinking(true);
    let character = "";
    try {
      const request = { said: player, trust, history };
      for await (const event of talk("oren", request, AbortSignal.timeout(20000))) {
        if (event.type === "reaction") {
          setTrust(event.trust);
          setIsFreed(event.freed);
        }
        if (event.type === "speech") {
          character = `${character} ${event.text}`.trim();
          setLine(character);
        }
      }
      setHistory([...history, { player, character }].slice(-8));
    } catch {
      setLine("The wind takes his answer. Try again in a moment.");
    } finally {
      setIsThinking(false);
    }
  };

  const lastSaid = history.at(-1)?.player;
  return (
    <div ref={box} className="mt-6 rounded-3xl bg-night/80 p-5 sm:p-6">
      {lastSaid && !isThinking && <p className="text-sm text-parchment/75">You: {lastSaid}</p>}
      <p aria-live="polite" className="mt-1 min-h-16 font-story text-xl leading-snug sm:text-2xl">
        {isThinking ? <span className="text-parchment/60">Oren looks at you…</span> : line}
      </p>
      <div className="mt-3 flex items-center gap-3 text-sm text-parchment/80">
        <span id="oren-trust">He trusts you</span>
        <div
          role="progressbar"
          aria-labelledby="oren-trust"
          aria-valuenow={trust}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 flex-1 overflow-hidden rounded-full bg-parchment/15"
        >
          <div
            className="h-full origin-left rounded-full bg-ember transition-transform duration-700"
            style={{ transform: `scaleX(${trust / 100})` }}
          />
        </div>
      </div>
      {isFreed ? (
        <button
          type="button"
          onClick={onPlay}
          className="mt-5 rounded-full bg-ember px-6 py-3 font-semibold text-night hover:bg-parchment"
        >
          Light the lantern in the game
        </button>
      ) : (
        <form
          className="mt-5 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void say(said);
          }}
        >
          <input
            value={said}
            onChange={(event) => setSaid(event.target.value)}
            maxLength={300}
            aria-label="Say something to Oren"
            placeholder="Say something to him"
            className="min-w-0 flex-1 rounded-full border border-parchment/40 bg-night/60 px-5 py-3 text-base placeholder:text-parchment/65"
          />
          <button
            type="submit"
            disabled={isThinking}
            className="rounded-full bg-ember px-5 py-3 font-semibold text-night hover:bg-parchment disabled:opacity-60"
          >
            Say it
          </button>
        </form>
      )}
      {history.length === 0 && !isThinking && (
        <div className="mt-3 flex flex-wrap gap-2">
          {STARTERS.map((words) => (
            <button
              key={words}
              type="button"
              onClick={() => void say(words)}
              className="rounded-full border border-parchment/30 px-4 py-2.5 text-left text-sm hover:border-ember hover:text-ember"
            >
              {words}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
