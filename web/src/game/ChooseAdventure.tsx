import { type Adventurer, rankOf } from "../adventure/adventurer";
import { CHARACTERS } from "../adventure/looks";
import { questFor } from "../adventure/quests";

function Choice({
  title,
  adventurer,
  onChoose,
}: {
  title: string;
  adventurer: Adventurer;
  onChoose(): void;
}) {
  return (
    <button
      type="button"
      onClick={onChoose}
      className="flex items-center gap-4 rounded-2xl bg-parchment/10 p-4 text-left hover:bg-parchment/20"
    >
      <img
        src={`/art/${adventurer.look}.webp`}
        alt={CHARACTERS[adventurer.look].name}
        className="h-28 w-24 rounded-xl object-cover"
      />
      <span>
        <span className="block text-ember">{title}</span>
        <span className="block font-story text-2xl">
          {adventurer.name}, rank {rankOf(adventurer.xp).letter}
        </span>
        <span className="block text-parchment/85">{questFor(adventurer.questsDone).title}</span>
        <span className="block text-sm text-parchment/75 tabular-nums">
          {adventurer.xp} XP, {adventurer.gold} glims
        </span>
      </span>
    </button>
  );
}

export function ChooseAdventure({
  here,
  cloud,
  onKeep,
}: {
  here: Adventurer;
  cloud: Adventurer;
  onKeep(which: "here" | "cloud"): void;
}) {
  return (
    <main className="grid h-full place-items-center overflow-y-auto bg-night p-5">
      <div className="flex w-full max-w-3xl flex-col gap-5">
        <h1 className="font-story text-3xl sm:text-4xl">Which adventure is yours?</h1>
        <p className="text-parchment/85">
          This device and your account hold different ones. The one you don't pick is replaced for
          good.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice title="On this device" adventurer={here} onChoose={() => onKeep("here")} />
          <Choice title="In your account" adventurer={cloud} onChoose={() => onKeep("cloud")} />
        </div>
      </div>
    </main>
  );
}
