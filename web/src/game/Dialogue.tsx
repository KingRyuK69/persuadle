import type { ReactNode } from "react";

interface Props {
  name: string;
  title?: string;
  /** Shown as dots while the other person is thinking. */
  text: string | undefined;
  onClose(): void;
  children?: ReactNode;
}

/** The one box every conversation uses. It never covers the speaker's face and can always be closed. */
export function Dialogue({ name, title, text, onClose, children }: Props) {
  return (
    <section
      aria-label={`Talking with ${name}`}
      className="rise pointer-events-none absolute inset-0 z-20 flex flex-col justify-end"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close the conversation"
        className="pointer-events-auto absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] grid size-12 place-items-center rounded-full bg-night/70 hover:bg-night"
      >
        <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
          <path
            d="M5 5 19 19M19 5 5 19"
            stroke="currentColor"
            strokeWidth="2.400"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <div className="bg-linear-to-t from-night/95 via-night/80 to-transparent px-[max(1rem,env(safe-area-inset-left))] pt-12 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pt-20 lg:pb-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-2 lg:gap-3">
          <h2 className="legible flex items-baseline gap-2 font-story text-lg text-ember lg:text-2xl">
            {name}
            {title && (
              <span className="font-plain text-xs text-parchment/80 lg:text-sm">{title}</span>
            )}
          </h2>
          <p
            aria-live="polite"
            className="min-h-12 text-center font-story text-lg leading-snug text-balance lg:min-h-16 lg:text-2xl"
          >
            {text ?? <span className="animate-pulse text-parchment/70">…</span>}
          </p>
          <div className="pointer-events-auto flex w-full flex-col items-center gap-2 lg:gap-3">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
