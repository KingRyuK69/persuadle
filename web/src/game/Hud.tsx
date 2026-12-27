import type { Adventurer } from "../adventure/adventurer";
import { questFor } from "../adventure/quests";
import type { FloorHud } from "../world/dungeon/Dungeon";
import type { Hud as HudState } from "../world/World";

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
        className={`h-full rounded-full transition-[width] duration-200 ${color}`}
        style={{ width: `${share * 100}%` }}
      />
    </div>
  );
}

function floorTask({ plan, left, total, isLast }: FloorHud) {
  const open = isLast ? "Climb the stair to leave" : "Go down the stair";
  const fight = isLast ? "Defeat Edrane the Unspoken" : "Free everyone the Hush is wearing";
  return { title: plan.name, task: left === 0 ? open : fight, count: left === 0 ? 1 : total };
}

export function QuestTracker({ adventurer, hud }: { adventurer: Adventurer; hud: HudState }) {
  const quest = hud.floor ? floorTask(hud.floor) : questFor(adventurer.questsDone);
  return (
    <section
      aria-label="Current quest"
      className="legible pointer-events-none flex max-w-56 items-start gap-2 lg:max-w-72"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="mt-0.5 size-6 shrink-0 lg:size-7"
        style={{ rotate: `${hud.targetAngle}rad` }}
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
              ({hud.floor ? hud.floor.total - hud.floor.left : adventurer.progress} of {quest.count}
              )
            </span>
          )}
          {hud.targetDistance !== undefined && hud.targetDistance > 8 && (
            <span className="text-parchment/80 tabular-nums">
              {" "}
              · {Math.round(hud.targetDistance)} m
            </span>
          )}
        </p>
      </div>
    </section>
  );
}

export function Vitals({ hud, name }: { hud: HudState; name: string }) {
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] mx-auto flex w-[min(24rem,34vw)] flex-col items-center gap-1">
        {hud.boss && (
          <>
            <p className="legible font-story lg:text-xl">
              {hud.boss.name}{" "}
              <span className="font-plain text-sm text-parchment/85">level {hud.boss.level}</span>
            </p>
            <Bar label={`${hud.boss.name}'s health`} share={hud.boss.health} color="bg-[#e8553a]" />
          </>
        )}
        {hud.race && (
          <p
            role="timer"
            className="legible text-center font-story text-3xl tabular-nums lg:text-4xl"
          >
            {hud.race.seconds.toFixed(1)}
            <span className="block font-plain text-sm text-parchment/90">
              Ring {hud.race.gate + 1} of {hud.race.gates}
            </span>
          </p>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto flex w-[min(17rem,28vw)] flex-col items-center gap-1.5 lg:bottom-8">
        <p className="legible text-xs text-parchment/90 lg:text-sm">{name}</p>
        <Bar
          label="Your health"
          share={hud.health}
          color={hud.health < 0.35 ? "bg-[#f0705a]" : "bg-[#8fce6b]"}
        />
        {hud.stamina < 0.99 && (
          <Bar label="Your stamina" share={hud.stamina} color="bg-ember" thin />
        )}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: Math.max(0, 0.75 - hud.health * 1.2),
          background: "radial-gradient(ellipse at center, transparent 45%, rgb(180 40 30 / 0.65))",
        }}
      />
    </>
  );
}
