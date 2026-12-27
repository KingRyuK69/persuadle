import { useEffect, useRef, useState } from "react";
import { PLACE_INFO } from "../adventure/placeInfo";
import { distanceBetween, type Spot } from "../world/places";
import { isOpen } from "../world/regions";
import type { Hud } from "../world/World";
import { drawClosedLand, MAP_REACH, mapPicture, onMap } from "./mapPicture";
import { PlaceMark } from "./PlaceMark";

interface Props {
  hud: Hud;
  goal: Spot;
  questsDone: number;
  visited: readonly string[];
  onTravel(spot: Spot): void;
  onClose(): void;
}

const percent = (share: number) => `${share * 100}%`;

export function BigMap({ hud, goal, questsDone, visited, onTravel, onClose }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [chosen, setChosen] = useState("town");
  const info = PLACE_INFO.find(({ id }) => id === chosen) ?? PLACE_INFO[0];

  useEffect(() => {
    const brush = canvas.current?.getContext("2d");
    if (!canvas.current || !brush) return;
    const { width } = canvas.current;
    brush.drawImage(mapPicture(), 0, 0, width, width);
    const { left, top } = onMap(hud.bounds);
    drawClosedLand(
      brush,
      width,
      [left * width, top * width],
      (hud.bounds.radius / (MAP_REACH * 2)) * width,
    );
  }, [hud.bounds]);

  if (!info) return null;
  const isChosenOpen = isOpen(info.place, questsDone);
  const hereNow = PLACE_INFO.find(({ place }) => distanceBetween(place, hud) < place.radius);
  const canTravel = isChosenOpen && info.arrival !== undefined && visited.includes(info.id);
  const me = onMap(hud);
  const target = onMap(goal);
  return (
    <section
      aria-label="Map"
      className="absolute inset-0 z-30 flex items-stretch justify-center gap-4 bg-night/95 p-3 lg:gap-10 lg:p-8"
    >
      <div className="relative aspect-square h-full max-h-[min(100%,100vw)] shrink-0">
        <canvas ref={canvas} width={1200} height={1200} className="size-full rounded-2xl" />
        <span
          aria-hidden="true"
          className="absolute size-5 -translate-1/2 animate-pulse rounded-full border-3 border-night bg-ember"
          style={{ left: percent(target.left), top: percent(target.top) }}
        />
        <svg
          aria-label="You are here"
          role="img"
          viewBox="0 0 24 24"
          className="absolute size-7 -translate-1/2"
          style={{
            left: percent(me.left),
            top: percent(me.top),
            rotate: `${Math.PI - hud.facing}rad`,
          }}
        >
          <path d="M12 1 20 21 12 16 4 21Z" className="fill-white stroke-night" strokeWidth="1.6" />
        </svg>
        {PLACE_INFO.map(({ id, place, icon }) => {
          const { left, top } = onMap(place);
          const open = isOpen(place, questsDone);
          return (
            <button
              key={id}
              type="button"
              aria-label={open ? place.name : `${place.name}, locked`}
              aria-pressed={id === chosen}
              onClick={() => setChosen(id)}
              className={`absolute grid size-9 -translate-1/2 place-items-center rounded-full border-2 lg:size-11 ${id === chosen ? "border-[#3c2413] bg-ember text-[#3c2413]" : open ? "border-[#3c2413] bg-[#f6ead0] text-[#3c2413] hover:bg-ember" : "border-[#3c2413]/40 bg-[#e4dfd3] text-[#3c2413]/45"}`}
              style={{ left: percent(left), top: percent(top) }}
            >
              <PlaceMark icon={icon} className="size-5 lg:size-6" />
              {visited.includes(id) && (
                <svg
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 size-4 rounded-full bg-ember p-0.5"
                >
                  <path
                    d="M2 6.500 5 9.300 10 3.200"
                    fill="none"
                    stroke="#141a17"
                    strokeWidth="2.200"
                  />
                </svg>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex w-64 min-w-0 flex-col justify-between gap-3 overflow-y-auto lg:w-80">
        <div>
          <h2 className="font-story text-2xl lg:text-4xl">{info.place.name}</h2>
          <p className="mt-2 leading-snug text-parchment/90 lg:text-lg">{info.about}</p>
          <p className="mt-3 text-sm text-ember lg:text-base">{info.todo}</p>
          <p className="mt-3 text-sm text-parchment/80">
            {!isChosenOpen
              ? "Locked. This land opens as the story moves on."
              : hereNow?.id === info.id
                ? "You are here."
                : visited.includes(info.id)
                  ? "You have been here."
                  : "Go there once to travel back at any time."}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          {canTravel && info.arrival && (
            <button
              type="button"
              onClick={() => onTravel(info.arrival as Spot)}
              className="rounded-full bg-ember px-6 py-3 font-semibold text-night hover:bg-parchment"
            >
              Travel here
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-parchment/40 px-6 py-3 hover:bg-parchment/10"
          >
            Close map
          </button>
        </div>
      </div>
    </section>
  );
}
