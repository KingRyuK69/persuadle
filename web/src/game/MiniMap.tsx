import { useEffect, useRef } from "react";
import { PLACE_INFO } from "../adventure/placeInfo";
import type { Spot } from "../world/places";
import type { Hud } from "../world/World";
import type { Feed } from "./Feed";
import { MAP_REACH, mapPicture } from "./mapPicture";

const PIXELS = 288;
const METRES_ACROSS = 96;
const DUNGEON_METRES_ACROSS = 52;

function draw(
  brush: CanvasRenderingContext2D,
  hud: Hud,
  goal: Spot,
  visited: readonly string[],
): void {
  const scale = PIXELS / (hud.floor ? DUNGEON_METRES_ACROSS : METRES_ACROSS);
  const place = ({ x, z }: Spot) =>
    [(x - hud.x) * scale + PIXELS / 2, (z - hud.z) * scale + PIXELS / 2] as const;
  const drawHero = () => {
    brush.save();
    brush.translate(PIXELS / 2, PIXELS / 2);
    brush.rotate(Math.PI - hud.facing);
    brush.fillStyle = "#ffffff";
    brush.strokeStyle = "#17303b";
    brush.lineWidth = 5;
    const arrow = new Path2D("M0 -19 L13 15 L0 7 L-13 15 Z");
    brush.stroke(arrow);
    brush.fill(arrow);
    brush.restore();
  };
  if (hud.floor) {
    const { rooms, pillars, stair } = hud.floor.plan;
    const dot = (spot: Spot, radius: number, color: string) => {
      brush.fillStyle = color;
      brush.beginPath();
      brush.arc(...place(spot), radius, 0, Math.PI * 2);
      brush.fill();
    };
    brush.fillStyle = "#17120f";
    brush.fillRect(0, 0, PIXELS, PIXELS);
    brush.fillStyle = "#a58a62";
    for (const { x, z, width, depth } of rooms)
      brush.fillRect(
        ...place({ x: x - width / 2, z: z - depth / 2 }),
        width * scale,
        depth * scale,
      );
    for (const pillar of pillars) dot(pillar, 7, "#4a3823");
    dot(stair, 12, hud.floor.left === 0 ? "#f6b65b" : "#5b4527");
    drawHero();
    return;
  }
  const picture = mapPicture();
  const [left, top] = place({ x: -MAP_REACH, z: -MAP_REACH });
  const size = MAP_REACH * 2 * scale;
  brush.fillStyle = "#e6d3a6";
  brush.fillRect(0, 0, PIXELS, PIXELS);
  brush.drawImage(picture, left, top, size, size);
  const [bx, bz] = place(hud.bounds);
  brush.beginPath();
  brush.arc(bx, bz, hud.bounds.radius * scale, 0, Math.PI * 2);
  brush.strokeStyle = "#2f80d6";
  brush.lineWidth = 6;
  brush.stroke();
  const closed = new Path2D();
  closed.rect(0, 0, PIXELS, PIXELS);
  closed.arc(bx, bz, hud.bounds.radius * scale, 0, Math.PI * 2, true);
  brush.fillStyle = "rgb(236 232 222 / 0.82)";
  brush.fill(closed, "evenodd");
  for (const { id, place: spot } of PLACE_INFO) {
    const [x, y] = place(spot);
    brush.fillStyle = visited.includes(id) ? "#3c2413" : "rgb(60 36 19 / 0.4)";
    brush.beginPath();
    brush.arc(x, y, 8, 0, Math.PI * 2);
    brush.fill();
  }
  const [gx, gy] = place(goal);
  const away = Math.hypot(gx - PIXELS / 2, gy - PIXELS / 2);
  const pull = Math.min(1, (PIXELS / 2 - 18) / (away || 1));
  brush.fillStyle = "#f6b65b";
  brush.strokeStyle = "#3a2408";
  brush.lineWidth = 4;
  brush.beginPath();
  brush.arc(
    PIXELS / 2 + (gx - PIXELS / 2) * pull,
    PIXELS / 2 + (gy - PIXELS / 2) * pull,
    12,
    0,
    Math.PI * 2,
  );
  brush.fill();
  brush.stroke();
  drawHero();
}

export function MiniMap({
  feed,
  goal,
  visited,
  onOpen,
}: {
  feed: Feed<Hud>;
  goal: Spot;
  visited: readonly string[];
  onOpen(): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const brush = canvas.current?.getContext("2d");
    if (!brush) return;
    const show = () => draw(brush, feed.current, goal, visited);
    show();
    return feed.subscribe(show);
  }, [feed, goal, visited]);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open the map"
      className="size-22 overflow-hidden rounded-full border-4 border-[#5b3d24] shadow-lg shadow-night/40 hover:border-ember lg:size-36"
    >
      <canvas ref={canvas} width={PIXELS} height={PIXELS} className="size-full" />
    </button>
  );
}
