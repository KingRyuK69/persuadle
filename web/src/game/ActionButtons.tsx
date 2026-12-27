import type { ReactNode } from "react";
import type { Action } from "../world/controls";
import { ELEMENTS, type Element } from "../world/magic";
import type { Hud } from "../world/World";
import { type Feed, useFeed } from "./Feed";

interface ButtonProps {
  label: string;
  hotkey: string;
  isTouch: boolean;
  /** How much of the button is still waiting, 0 to 1. */
  waiting?: number;
  color?: string;
  className: string;
  onPress(): void;
  children: ReactNode;
}

function RoundButton({
  label,
  hotkey,
  isTouch,
  waiting = 0,
  color,
  className,
  onPress,
  children,
}: ButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault();
        onPress();
      }}
      className={`relative grid touch-none place-items-center rounded-full border-2 border-parchment/60 bg-night/55 text-parchment active:scale-92 active:bg-night/80 ${className}`}
      style={
        waiting === 0 && color
          ? { borderColor: color, color, boxShadow: `0 0 18px 1px ${color}66` }
          : undefined
      }
    >
      <svg
        viewBox="0 0 32 32"
        aria-hidden="true"
        className="size-[58%]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.400"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
      {waiting > 0 && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(rgb(10 14 12 / 0.72) ${waiting * 360}deg, transparent 0)`,
          }}
        />
      )}
      {!isTouch && (
        <kbd className="absolute -bottom-2 rounded bg-night/85 px-1.5 font-plain text-xs text-parchment">
          {hotkey}
        </kbd>
      )}
    </button>
  );
}

export function ActionButtons({
  hud,
  element,
  isTouch,
  riding,
  onAction,
}: {
  hud: Feed<Hud>;
  element: Element;
  isTouch: boolean;
  riding: boolean;
  onAction(action: Action): void;
}) {
  const { color, skill, ultimate } = ELEMENTS[element];
  const skillWait = useFeed(hud, (now) => Math.ceil(now.skillWait * 60) / 60);
  const energy = useFeed(hud, (now) => now.energy);
  const isTired = useFeed(hud, (now) => now.stamina < 0.16);
  const press = (action: Action) => () => onAction(action);
  const skillButton = (className: string) => (
    <RoundButton
      label={skill}
      hotkey="E"
      isTouch={isTouch}
      waiting={skillWait}
      color={color}
      className={className}
      onPress={press("skill")}
    >
      <path d="M5 23C9 10 20 6 28 8 19 11 13 17 12 27M12 27l-5-5M17 25c1-6 5-10 11-12" />
    </RoundButton>
  );
  const ultimateButton = (className: string) => (
    <RoundButton
      label={ultimate}
      hotkey="Q"
      isTouch={isTouch}
      waiting={1 - energy}
      color={color}
      className={className}
      onPress={press("ultimate")}
    >
      <path d="M16 3v6M16 23v6M3 16h6M23 16h6M7 7l4 4M21 21l4 4M25 7l-4 4M11 21l-4 4" />
      <circle cx="16" cy="16" r="4.500" fill="currentColor" />
    </RoundButton>
  );
  if (!isTouch) {
    return (
      <div className="absolute right-6 bottom-8 flex items-end gap-4">
        {skillButton("size-14")}
        {ultimateButton("size-18")}
      </div>
    );
  }
  return (
    <div className="pointer-events-none absolute right-[max(0.75rem,env(safe-area-inset-right))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] size-54 *:pointer-events-auto *:absolute!">
      <RoundButton
        label={riding ? "Get off" : "Attack"}
        hotkey=""
        isTouch
        className="right-5 bottom-5 size-21 border-ember! bg-ember/85! text-night!"
        onPress={press("attack")}
      >
        <path d="M6 26l5-5M8 19l5 5M11 21 26 4l2 2-15 17Z" />
      </RoundButton>
      {skillButton("right-29 bottom-3 size-14")}
      {ultimateButton("right-26 bottom-22 size-15")}
      <RoundButton
        label="Jump"
        hotkey=""
        isTouch
        className="right-1 bottom-31 size-13"
        onPress={press("jump")}
      >
        <path d="M8 18l8-9 8 9M8 26l8-9 8 9" />
      </RoundButton>
      <RoundButton
        label="Dash"
        hotkey=""
        isTouch
        waiting={isTired ? 1 : 0}
        className="right-45 bottom-12 size-13"
        onPress={press("dash")}
      >
        <path d="M6 9l8 7-8 7M17 9l8 7-8 7" />
      </RoundButton>
    </div>
  );
}
