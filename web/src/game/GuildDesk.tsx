import { type FormEvent, useState } from "react";
import { type Adventurer, canImproveBlade } from "../adventure/adventurer";
import { Dialogue } from "./Dialogue";

interface Props {
  adventurer: Adventurer;
  isRegistered: boolean;
  line: string;
  onRegister(name: string): void;
  onOpenCard(): void;
  onLeave(): void;
}

export function GuildDesk({
  adventurer,
  isRegistered,
  line,
  onRegister,
  onOpenCard,
  onLeave,
}: Props) {
  const [name, setName] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onRegister(name);
  };
  return (
    <Dialogue name="Maela" title="Guild master" text={line} onClose={onLeave}>
      {isRegistered ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onLeave}
            className="rounded-full bg-ember px-7 py-3 font-semibold text-night hover:bg-parchment"
          >
            On my way
          </button>
          <button
            type="button"
            onClick={onOpenCard}
            className="rounded-full bg-parchment/15 px-6 py-3 hover:bg-parchment/25"
          >
            {canImproveBlade(adventurer) ? "Improve my blade" : "Show my card"}
          </button>
        </div>
      ) : (
        <form
          onSubmit={submit}
          className="flex w-full max-w-md items-center rounded-full bg-parchment pl-6 text-night"
        >
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={16}
            required
            aria-label="Your name"
            placeholder="Your name"
            autoComplete="nickname"
            className="h-12 min-w-0 flex-1 bg-transparent font-story text-xl outline-none placeholder:text-night/55"
          />
          <button
            type="submit"
            className="h-12 rounded-full bg-ember px-7 font-semibold hover:bg-night hover:text-parchment"
          >
            Sign the book
          </button>
        </form>
      )}
    </Dialogue>
  );
}
