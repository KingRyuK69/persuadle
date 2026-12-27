import { type KeyboardEvent, useRef, useState } from "react";
import { bladeCost, horsePrice, MAX_BLADE, RANKS } from "../adventure/adventurer";
import { SPOILS } from "../adventure/spoils";
import { CONTROLS, FIRST_STEPS, ITEMS, MONSTERS, PEOPLE, TIPS } from "./content";

const FULL_TRUST = 100;

function Start() {
  return (
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[3fr_2fr]">
      <ol className="flex flex-col">
        {FIRST_STEPS.map(([what, how], i) => (
          <li key={what} className="flex gap-5 border-t border-night/15 py-4 first:border-0">
            <span className="w-8 shrink-0 font-story text-3xl text-[#a8482f] tabular-nums">
              {i + 1}
            </span>
            <div>
              <h4 className="font-story text-xl">{what}</h4>
              <p className="mt-0.5 leading-relaxed text-night/85">{how}</p>
            </div>
          </li>
        ))}
      </ol>
      <div>
        <h4 className="font-story text-2xl">Good to know</h4>
        <ul className="mt-3 flex flex-col gap-3 leading-relaxed text-night/85">
          {TIPS.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
        <h4 className="mt-8 font-story text-2xl">Ranks</h4>
        <ol className="mt-2 flex items-end justify-between gap-1">
          {RANKS.map(({ letter, xp }, i) => (
            <li key={letter} className="flex flex-col items-center">
              <span className="font-story leading-none" style={{ fontSize: `${1.3 + i * 0.3}rem` }}>
                {letter}
              </span>
              <span className="text-xs text-night/75 tabular-nums">{xp}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-sm text-night/75">The XP you need for each rank.</p>
      </div>
    </div>
  );
}

function Monsters() {
  return (
    <ul className="flex flex-col">
      {MONSTERS.map(({ id, name, level, picture, focus, about, advice }) => (
        <li
          key={id}
          className="grid items-center gap-x-8 gap-y-3 border-t border-night/15 py-5 first:border-0 first:pt-0 sm:grid-cols-[14rem_1fr]"
        >
          <img
            src={`/art/${picture}.webp`}
            alt=""
            loading="lazy"
            className="aspect-video w-full rounded-xl object-cover"
            style={{ objectPosition: focus }}
          />
          <div>
            <h4 className="font-story text-2xl">
              {name} <span className="font-plain text-base text-[#a8482f]">level {level}</span>
            </h4>
            <p className="mt-1 leading-relaxed text-night/85">{about}</p>
            <p className="mt-1 leading-relaxed">
              <strong className="font-semibold">To win:</strong> {advice}
            </p>
            <p className="mt-1 text-sm text-night/75">
              Worth {SPOILS[id].xp} XP and {SPOILS[id].gold} glims.
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function People() {
  return (
    <ul className="grid gap-x-12 gap-y-8 md:grid-cols-3">
      {PEOPLE.map(({ name, role, about, picture, focus }) => (
        <li key={name}>
          <img
            src={`/art/${picture}.webp`}
            alt=""
            loading="lazy"
            className="aspect-video w-full rounded-xl object-cover"
            style={{ objectPosition: focus }}
          />
          <h4 className="mt-3 font-story text-2xl">{name}</h4>
          <p className="text-[#a8482f]">{role}</p>
          <p className="mt-1 leading-relaxed text-night/85">{about}</p>
          {name === "Toma" && (
            <p className="mt-1 text-sm text-night/75">
              A horse costs {horsePrice(0)} glims from a stranger, and {horsePrice(FULL_TRUST)} from
              a friend.
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function Items() {
  const levels = Array.from({ length: MAX_BLADE - 1 }, (_, i) => i + 1);
  return (
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-2">
      <dl className="flex flex-col gap-5">
        {ITEMS.map(([item, about]) => (
          <div key={item}>
            <dt className="font-story text-2xl">{item}</dt>
            <dd className="mt-0.5 leading-relaxed text-night/85">{about}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h4 className="font-story text-2xl">Making your blade stronger</h4>
        <table className="mt-3 w-full text-left tabular-nums">
          <thead className="text-sm text-night/75">
            <tr>
              <th className="py-2 font-normal">Blade</th>
              <th className="py-2 font-normal">Songstone</th>
              <th className="py-2 font-normal">Glims</th>
            </tr>
          </thead>
          <tbody>
            {levels.map((level) => (
              <tr key={level} className="border-t border-night/15">
                <th scope="row" className="py-2.5 font-normal">
                  Level {level} to {level + 1}
                </th>
                <td className="py-2.5">{bladeCost(level).ore}</td>
                <td className="py-2.5">{bladeCost(level).gold}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ControlsTable() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-md text-left">
        <thead className="text-sm text-night/75">
          <tr>
            <th className="py-2 font-normal">Action</th>
            <th className="py-2 font-normal">Computer</th>
            <th className="py-2 font-normal">Phone or tablet</th>
          </tr>
        </thead>
        <tbody>
          {CONTROLS.map(([action, computer, phone]) => (
            <tr key={action} className="border-t border-night/15">
              <th scope="row" className="py-2.5 pr-4 font-story text-lg font-normal">
                {action}
              </th>
              <td className="py-2.5 pr-4 text-[#a8482f]">{computer}</td>
              <td className="py-2.5 text-night/85">{phone}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PAGES = [
  { id: "start", name: "New here", Page: Start },
  { id: "monsters", name: "Monsters", Page: Monsters },
  { id: "people", name: "People and shops", Page: People },
  { id: "items", name: "Items", Page: Items },
  { id: "controls", name: "Controls", Page: ControlsTable },
] as const;

export function FieldGuide() {
  const [open, setOpen] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const step = (event: KeyboardEvent) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!move) return;
    const next = (open + move + PAGES.length) % PAGES.length;
    setOpen(next);
    (tabs.current?.children[next] as HTMLElement | undefined)?.focus();
  };
  const { id, Page } = PAGES[open] ?? PAGES[0];
  return (
    <section id="guide" className="bg-parchment px-5 pt-32 pb-20 text-night sm:px-10 lg:py-28">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-story text-4xl sm:text-6xl">Maela's field guide</h2>
        <p className="mt-3 max-w-xl text-lg text-night/85">
          She hands one to every new Speaker. Most of them read it after the first slime.
        </p>
        <div
          ref={tabs}
          role="tablist"
          aria-label="Field guide pages"
          onKeyDown={step}
          className="-mx-5 mt-8 flex gap-1 overflow-x-auto border-b-2 border-night/80 px-5 sm:mx-0 sm:px-0"
        >
          {PAGES.map(({ id: page, name }, i) => (
            <button
              key={page}
              type="button"
              role="tab"
              id={`tab-${page}`}
              aria-controls="guide-page"
              aria-selected={i === open}
              tabIndex={i === open ? 0 : -1}
              onClick={() => setOpen(i)}
              className={`shrink-0 rounded-t-xl px-4 py-3 font-story text-lg sm:px-5 sm:text-xl ${i === open ? "bg-night text-parchment" : "hover:bg-night/10"}`}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          key={id}
          id="guide-page"
          role="tabpanel"
          aria-labelledby={`tab-${id}`}
          className="rise pt-8 lg:min-h-[34rem]"
        >
          <Page />
        </div>
      </div>
    </section>
  );
}
