import { NEXT } from "./content";

/** The road ahead. Lamps are lit for what is being built now. */
export function ComingNext() {
  return (
    <section id="next" className="mx-auto max-w-5xl px-5 pt-32 pb-24 sm:px-10">
      <h2 className="font-story text-4xl text-balance sm:text-6xl">The road doesn't end here</h2>
      <p className="mt-3 max-w-xl text-lg leading-relaxed text-parchment/90">
        These chapters aren't in the game yet. The lit lamp is the one being written now.
      </p>
      <ol className="mt-12">
        {NEXT.map(({ title, detail, isNow }) => (
          <li key={title} className="reveal relative flex gap-6 pb-12 last:pb-0 sm:gap-9">
            <span
              aria-hidden="true"
              className="absolute top-10 bottom-0 left-5 border-l-2 border-dashed border-parchment/25 sm:left-6"
            />
            <svg
              viewBox="0 0 40 52"
              aria-hidden="true"
              className={`relative h-14 w-10 shrink-0 bg-night sm:w-12 ${isNow ? "text-ember drop-shadow-[0_0_14px_rgb(246_182_91/0.8)]" : "text-parchment/45"}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.400"
              strokeLinejoin="round"
            >
              <path d="M14 10c0-8 12-8 12 0M9 11h22l-2 6H11zM11 17h18l2 22H9zM8 39h24v5H8z" />
              {isNow && (
                <path d="M20 22c5 5 5 8 5 10a5 5 0 0 1-10 0c0-3 1-5 5-10z" fill="currentColor" />
              )}
            </svg>
            <div className="pt-1">
              <h3 className="font-story text-2xl sm:text-3xl">{title}</h3>
              {isNow && <p className="text-ember">Being written now</p>}
              <p className="mt-1 max-w-2xl text-lg leading-relaxed text-parchment/85">{detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
