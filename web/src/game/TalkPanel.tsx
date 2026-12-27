import { type FormEvent, type ReactNode, useState } from "react";
import { type Conversation, FULL_TRUST, type TalkState } from "../talk/Conversation";
import { type Character, hintFor } from "../talk/character";
import { Dialogue } from "./Dialogue";

interface Props {
  character: Character;
  conversation: Conversation;
  state: TalkState;
  onClose(): void;
  /** Extra choices for this person, such as buying a horse. */
  choices?: ReactNode;
  /** Shown once they are fully won over. */
  ending: ReactNode;
}

function describeChange(change: number): string {
  if (change >= 12) return "That meant something.";
  if (change > 0) return "Listening.";
  if (change === 0) return "Heard that before.";
  return "Closing up. Try kindness.";
}

function TrustLine({ name, state }: { name: string; state: TalkState }) {
  const { trust, change, turns } = state;
  return (
    <div className="flex w-full max-w-sm items-center gap-3 text-xs lg:text-sm">
      <span className="shrink-0 text-parchment/85">Trust</span>
      <div
        role="progressbar"
        aria-label={`${name}'s trust`}
        aria-valuenow={trust}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-parchment/25"
      >
        <div
          className="h-full rounded-full bg-ember transition-[width] duration-1000"
          style={{ width: `${trust}%` }}
        />
      </div>
      {turns > 0 && (
        <span
          key={turns}
          className={`rise shrink-0 ${change > 0 ? "text-ember" : "text-parchment/80"}`}
        >
          {change > 0 ? `+${change}` : change} {describeChange(change)}
        </span>
      )}
    </div>
  );
}

function MicIcon({ stop }: { stop: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
      {stop ? (
        <rect x="6" y="6" width="12" height="12" rx="2.5" />
      ) : (
        <path d="M12 15a3.5 3.5 0 0 0 3.500-3.500v-5a3.500 3.500 0 1 0-7 0v5A3.500 3.500 0 0 0 12 15Zm6.200-3.500a1 1 0 0 0-2 0 4.200 4.200 0 0 1-8.400 0 1 1 0 0 0-2 0A6.200 6.200 0 0 0 11 17.600V20H8.800a1 1 0 0 0 0 2h6.400a1 1 0 0 0 0-2H13v-2.400a6.200 6.200 0 0 0 5.200-6.100Z" />
      )}
    </svg>
  );
}

export function TalkPanel({ character, conversation, state, onClose, choices, ending }: Props) {
  const [draft, setDraft] = useState("");
  const [showHints, setShowHints] = useState(true);
  const isListening = state.status === "listening";
  const isThinking = state.status === "thinking";
  const isBusy = isListening || isThinking;
  const canHear = conversation.engine.hearing !== undefined;
  const hint = hintFor(character, state.trust);
  const yourWords = state.heard && `You: “${state.heard}”`;
  const aside = state.notice || (isListening ? state.heard || "Listening…" : yourWords);

  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    void conversation.tell(draft);
    setDraft("");
  };

  if (state.trust >= FULL_TRUST) {
    return (
      <Dialogue name={character.name} title={character.role} text={state.caption} onClose={onClose}>
        <TrustLine name={character.name} state={state} />
        {state.status === "freed" ? ending : <div className="h-12" />}
      </Dialogue>
    );
  }
  return (
    <Dialogue
      name={character.name}
      title={character.role}
      text={isThinking ? undefined : state.caption}
      onClose={onClose}
    >
      {aside && (
        <p role="status" className="text-center text-sm text-parchment/90">
          {aside}
        </p>
      )}
      <TrustLine name={character.name} state={state} />
      {showHints && (
        <div className="flex max-w-full flex-wrap items-center justify-center gap-2 text-sm">
          <span className="text-parchment/85">{hint.tip}</span>
          {hint.tries.map((text) => (
            <button
              key={text}
              type="button"
              disabled={isBusy}
              onClick={() => void conversation.tell(text)}
              className="rounded-full bg-parchment/15 px-4 py-2 text-left hover:bg-parchment/25 disabled:opacity-50"
            >
              {text}
            </button>
          ))}
        </div>
      )}
      <div className="flex w-full items-center justify-center gap-2">
        {canHear && (
          <button
            type="button"
            aria-label={isListening ? "Stop and send" : "Speak"}
            disabled={isThinking}
            onClick={() =>
              isListening ? conversation.stopListening() : void conversation.listen()
            }
            className={`grid size-12 shrink-0 place-items-center rounded-full text-night transition-colors disabled:opacity-50 ${isListening ? "bg-parchment" : "bg-ember hover:bg-parchment"}`}
          >
            <MicIcon stop={isListening} />
          </button>
        )}
        <form
          onSubmit={send}
          className="flex max-w-lg min-w-0 flex-1 items-center rounded-full border border-parchment/30 bg-night/80 pl-5"
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={400}
            aria-label={`What you say to ${character.name}`}
            placeholder={canHear ? "Speak or type" : "Type what you say"}
            className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-parchment/60"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isThinking}
            className="h-11 rounded-full px-5 font-semibold text-ember disabled:text-parchment/45"
          >
            Say it
          </button>
        </form>
        <button
          type="button"
          aria-pressed={showHints}
          onClick={() => setShowHints((shown) => !shown)}
          className="h-11 shrink-0 rounded-full px-3 text-sm text-parchment/85 hover:text-parchment"
        >
          {showHints ? "Hide hints" : "Hints"}
        </button>
      </div>
      {choices}
    </Dialogue>
  );
}
