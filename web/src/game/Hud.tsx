import { useEffect, useRef } from "react";
import type { Adventurer } from "../adventure/adventurer";
import { questFor } from "../adventure/quests";
import type { FloorPlan } from "../world/dungeon/plan";
import type { Hud as HudState } from "../world/World";
import { type Feed, useFeed } from "./Feed";

function Bar({
  label,
  share,
  color,
  thin = false,
}: {
  label: string;
  share: number;
  color: string;
  thin?: boolean;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(share * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`w-full overflow-hidden rounded-full bg-night/60 ${thin ? "h-1" : "h-2"}`}
    >
      <div
        className={`h-full w-full origin-left rounded-full transition-transform duration-150 ${color}`}
        style={{ transform: `scaleX(${share})` }}
      />
    </div>
  );
}

function floorTask(plan: FloorPlan, left: number, total: number, isLast: boolean) {
  const open = isLast ? "Climb the stair to leave" : "Go down the stair";
  const fight = isLast ? "Defeat Edrane the Unspoken" : "Free everyone the Hush is wearing";
  return { title: plan.name, task: left === 0 ? open : fight, count: left === 0 ? 1 : total };
}

const hundredths = (share: number) => Math.round(share * 100) / 100;

export function QuestTracker({ adventurer, hud }: { adventurer: Adventurer; hud: Feed<HudState> }) {
  const arrow = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const turn = () => {
      if (arrow.current)
        arrow.current.style.transform = `rotate(${hud.current.targetAngle.toFixed(3)}rad)`;
    };
    turn();
    return hud.subscribe(turn);
  }, [hud]);
  const plan = useFeed(hud, ({ floor }) => floor?.plan);
  const left = useFeed(hud, ({ floor }) => floor?.left ?? 0);
  const total = useFeed(hud, ({ floor }) => floor?.total ?? 0);
  const isLast = useFeed(hud, ({ floor }) => floor?.isLast ?? false);
  const metres = useFeed(hud, ({ targetDistance }) => Math.round(targetDistance ?? 0));
  const quest = plan ? floorTask(plan, left, total, isLast) : questFor(adventurer.questsDone);
  return (
    <section
      aria-label="Current quest"
      className="legible pointer-events-none flex max-w-56 items-start gap-2 lg:max-w-72"
    >
      <svg
        ref={arrow}
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="mt-0.5 size-6 shrink-0 lg:size-7"
      >
        <path d="M12 2 19 20 12 16 5 20Z" className="fill-ember" />
      </svg>
      <div>
        <h2 className="font-story leading-tight lg:text-lg">{quest.title}</h2>
        <p className="text-sm leading-snug text-parchment/90">
          {quest.task}
          {quest.count > 1 && (
            <span className="tabular-nums">
              {" "}
              ({plan ? total - left : adventurer.progress} of {quest.count})
            </span>
          )}
          {metres > 8 && <span className="text-parchment/80 tabular-nums"> · {metres} m</span>}
        </p>
      </div>
    </section>
  );
}

function Boss({ hud }: { hud: Feed<HudState> }) {
  const name = useFeed(hud, ({ boss }) => boss?.name);
  const level = useFeed(hud, ({ boss }) => boss?.level);
  const health = useFeed(hud, ({ boss }) => hundredths(boss?.health ?? 0));
  if (!name) return null;
  return (
    <>
      <p className="legible font-story lg:text-xl">
        {name} <span className="font-plain text-sm text-parchment/85">level {level}</span>
      </p>
      <Bar label={`${name}'s health`} share={health} color="bg-[#e8553a]" />
    </>
  );
}

function RaceTimer({ hud }: { hud: Feed<HudState> }) {
  const seconds = useFeed(hud, ({ race }) => race?.seconds.toFixed(1));
  const ring = useFeed(hud, ({ race }) => race && `Ring ${race.gate + 1} of ${race.gates}`);
  if (seconds === undefined) return null;
  return (
    <p role="timer" className="legible text-center font-story text-3xl tabular-nums lg:text-4xl">
      {seconds}
      <span className="block font-plain text-sm text-parchment/90">{ring}</span>
    </p>
  );
}

export function Vitals({ hud, name }: { hud: Feed<HudState>; name: string }) {
  const health = useFeed(hud, (now) => hundredths(now.health));
  const stamina = useFeed(hud, (now) => hundredths(now.stamina));
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] mx-auto flex w-[min(24rem,34vw)] flex-col items-center gap-1">
        <Boss hud={hud} />
        <RaceTimer hud={hud} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto flex w-[min(17rem,28vw)] flex-col items-center gap-1.5 lg:bottom-8">
        <p className="legible text-xs text-parchment/90 lg:text-sm">{name}</p>
        <Bar
          label="Your health"
          share={health}
          color={health < 0.35 ? "bg-[#f0705a]" : "bg-[#8fce6b]"}
        />
        {stamina < 0.99 && <Bar label="Your stamina" share={stamina} color="bg-ember" thin />}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: Math.max(0, 0.75 - health * 1.2),
          background: "radial-gradient(ellipse at center, transparent 45%, rgb(180 40 30 / 0.65))",
        }}
      />
    </>
  );
}
