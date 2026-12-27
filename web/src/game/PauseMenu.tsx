import { useEffect, useRef } from "react";

interface Props {
  hasCard: boolean;
  onResume(): void;
  onMap(): void;
  onCard(): void;
  onSettings(): void;
  /** Undefined when accounts are not set up. */
  accountLabel: string | undefined;
  onAccount(): void;
  onHome(): void;
}

export function PauseMenu({
  hasCard,
  onResume,
  onMap,
  onCard,
  onSettings,
  accountLabel,
  onAccount,
  onHome,
}: Props) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const item =
    "w-full rounded-xl px-6 py-2.5 text-left font-story text-xl hover:bg-ember hover:text-night focus-visible:bg-ember focus-visible:text-night focus-visible:outline-none lg:py-3.5 lg:text-3xl";
  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label="Paused"
      className="absolute inset-0 z-40 flex items-center bg-linear-to-r from-night/95 via-night/75 to-night/20"
    >
      <div className="flex max-h-full w-full max-w-md flex-col gap-1 overflow-y-auto py-4 pl-[max(1.5rem,env(safe-area-inset-left))] lg:gap-2 lg:pl-20">
        <h2 className="mb-2 px-6 text-parchment/75 lg:text-lg">Paused</h2>
        <button ref={first} type="button" onClick={onResume} className={item}>
          Keep playing
        </button>
        <button type="button" onClick={onMap} className={item}>
          Map
        </button>
        {hasCard && (
          <button type="button" onClick={onCard} className={item}>
            Guild card
          </button>
        )}
        <button type="button" onClick={onSettings} className={item}>
          Settings
        </button>
        {accountLabel && (
          <button type="button" onClick={onAccount} className={item}>
            {accountLabel}
          </button>
        )}
        <button type="button" onClick={onHome} className={item}>
          Home screen
        </button>
        <p className="mt-2 px-6 text-sm text-parchment/75">Your progress is saved as you play.</p>
      </div>
    </section>
  );
}
