import { useState } from "react";
import { LOOKS, type Look } from "../adventure/adventurer";
import { CHARACTERS } from "../adventure/looks";

const PROLOGUE =
  "Words hold this world together. A silence called the Hush is eating them, village by village. Whoever it touches forgets who they are and turns to stone. A few people's words still have power. They are called Speakers. You are one.";

export function ChooseCharacter({
  onChoose,
  onBack,
}: {
  onChoose(look: Look): void;
  onBack(): void;
}) {
  const [look, setLook] = useState<Look>("wren");
  return (
    <main className="h-full overflow-y-auto bg-night">
      <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-8 px-5 py-10">
        <p className="max-w-2xl font-story text-lg leading-relaxed text-pretty text-parchment/90 sm:text-xl">
          {PROLOGUE}
        </p>
        <h1 className="font-story text-3xl sm:text-4xl">Who are you?</h1>
        <div
          role="radiogroup"
          aria-label="Character"
          className="grid grid-cols-2 gap-3 md:grid-cols-4"
        >
          {LOOKS.map((id) => {
            const { name, line } = CHARACTERS[id];
            const isChosen = id === look;
            return (
              <label
                key={id}
                className={`cursor-pointer overflow-hidden rounded-2xl outline-2 -outline-offset-2 transition-colors has-focus-visible:outline-parchment ${isChosen ? "bg-parchment text-night outline-ember" : "bg-parchment/8 outline-transparent hover:bg-parchment/15"}`}
              >
                <input
                  type="radio"
                  name="look"
                  value={id}
                  checked={isChosen}
                  onChange={() => setLook(id)}
                  className="sr-only"
                />
                <img
                  src={`/art/${id}.webp`}
                  alt=""
                  width={360}
                  height={420}
                  className="aspect-6/7 w-full object-cover"
                />
                <span className="block px-4 pt-3 font-story text-xl">{name}</span>
                <span className="block px-4 pt-1 pb-4 text-sm leading-snug opacity-80">{line}</span>
              </label>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onChoose(look)}
            className="rounded-full bg-ember px-8 py-4 text-lg font-semibold text-night hover:bg-parchment"
          >
            Enter Lanternrest as {CHARACTERS[look].name}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-3 text-parchment/80 hover:text-parchment"
          >
            Back
          </button>
        </div>
      </div>
    </main>
  );
}
