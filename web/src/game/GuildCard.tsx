import {
  type Adventurer,
  bladeCost,
  canImproveBlade,
  MAX_BLADE,
  RANKS,
  rankOf,
} from "../adventure/adventurer";
import { CHARACTERS } from "../adventure/looks";
import { chapterOf, isStoryDone, questFor } from "../adventure/quests";

interface Props {
  adventurer: Adventurer;
  onImproveBlade(): void;
  onClose(): void;
}

function formatSeconds(seconds: number | null): string {
  return seconds === null ? "No time yet" : `${seconds.toFixed(1)} s`;
}

export function GuildCard({ adventurer, onImproveBlade, onClose }: Props) {
  const { letter, share, next } = rankOf(adventurer.xp);
  const cost = bladeCost(adventurer.blade);
  const isBest = adventurer.blade >= MAX_BLADE;
  const quest = questFor(adventurer.questsDone);
  const { chapter, step, steps } = chapterOf(adventurer.questsDone);
  return (
    <section
      aria-label="Guild card"
      className="rise absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-night/70 p-4"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-parchment text-night">
        <div className="flex gap-4 bg-river p-4 text-parchment">
          <img
            src={`/art/${adventurer.look}.webp`}
            alt=""
            className="h-32 w-27 rounded-xl object-cover"
          />
          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <div>
              <p className="text-sm text-parchment/80">Lanternrest Guild of Speakers</p>
              <h2 className="truncate font-story text-3xl">{adventurer.name}</h2>
              <p className="text-sm text-parchment/80">{CHARACTERS[adventurer.look].line}</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-night/40">
                <div
                  className="h-full rounded-full bg-ember"
                  style={{ width: `${share * 100}%` }}
                />
              </div>
              <span className="text-sm tabular-nums">
                {next === undefined ? `${adventurer.xp} XP` : `${adventurer.xp} of ${next} XP`}
              </span>
            </div>
          </div>
          <p className="self-center font-story text-7xl leading-none text-ember">
            <span className="sr-only">Rank </span>
            {letter}
          </p>
        </div>

        <div className="flex flex-col gap-5 p-5">
          <dl className="grid grid-cols-3 gap-3 text-center">
            {[
              ["Glims", adventurer.gold],
              ["Songstone", adventurer.ore],
              ["Best Lantern Run", formatSeconds(adventurer.bestRaceSeconds)],
            ].map(([label, value]) => (
              <div key={label}>
                <dd className="font-story text-2xl tabular-nums">{value}</dd>
                <dt className="text-sm text-night/70">{label}</dt>
              </div>
            ))}
          </dl>

          <div className="flex items-center justify-between gap-4 rounded-2xl bg-night/8 p-4">
            <div>
              <p className="font-semibold">Singing blade, level {adventurer.blade}</p>
              <p className="text-sm text-night/75">
                {isBest
                  ? "As sharp as a blade can be."
                  : `Next level: ${cost.ore} songstone and ${cost.gold} glims`}
              </p>
            </div>
            {!isBest && (
              <button
                type="button"
                disabled={!canImproveBlade(adventurer)}
                onClick={onImproveBlade}
                className="shrink-0 rounded-full bg-night px-5 py-3 font-semibold text-parchment hover:bg-river disabled:opacity-35"
              >
                Improve
              </button>
            )}
          </div>

          <div>
            <p className="font-semibold">
              {isStoryDone(adventurer.questsDone)
                ? `Contract: ${quest.title}`
                : `${chapter}, ${step} of ${steps}: ${quest.title}`}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-night/80">{quest.brief}</p>
            <p className="mt-2 text-sm leading-relaxed">Tip: {quest.tip}</p>
          </div>

          <div className="flex items-center justify-between">
            <ol aria-label="Ranks" className="flex gap-2 font-story text-lg">
              {RANKS.map((rank) => (
                <li
                  key={rank.letter}
                  aria-current={rank.letter === letter}
                  className={rank.letter === letter ? "text-night" : "text-night/35"}
                >
                  {rank.letter}
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-5 py-3 font-semibold hover:bg-night/10"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
