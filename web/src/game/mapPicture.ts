import { grassAmount, groundHeight, POND } from "../world/ground";
import { clamp01, layeredNoise, seededRandom } from "../world/noise";
import {
  distanceBetween,
  GLOOP_HOLLOW,
  PLACES,
  QUARRY,
  RACE_GATES,
  ROADS,
  type Spot,
  TOWN,
} from "../world/places";

export const MAP_REACH = 150;
const SIZE = 1200;
const INK = "#33251a";
const CONTOUR_STEP = 0.85;
const STORY_FONT = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

type Brush = CanvasRenderingContext2D;

/** Turns a spot in the world into a 0 to 1 position on the map. */
export function onMap({ x, z }: Spot): { left: number; top: number } {
  return { left: (x + MAP_REACH) / (MAP_REACH * 2), top: (z + MAP_REACH) / (MAP_REACH * 2) };
}

const at = (spot: Spot): readonly [number, number] => {
  const { left, top } = onMap(spot);
  return [left * SIZE, top * SIZE];
};

function drawPaper(brush: Brush): void {
  const half = SIZE / 2;
  const image = brush.createImageData(half, half);
  const step = (MAP_REACH * 2) / half;
  const heights = new Float32Array((half + 1) * (half + 1));
  for (let row = 0; row <= half; row++)
    for (let column = 0; column <= half; column++)
      heights[row * (half + 1) + column] = groundHeight(
        column * step - MAP_REACH,
        row * step - MAP_REACH,
      );
  const heightAt = (row: number, column: number) => heights[row * (half + 1) + column] ?? 0;
  for (let row = 0; row < half; row++) {
    for (let column = 0; column < half; column++) {
      const x = column * step - MAP_REACH;
      const z = row * step - MAP_REACH;
      const inside = clamp01((130 - Math.hypot(x, z)) / 14);
      const height = heightAt(row, column);
      const [right, below] = [heightAt(row, column + 1), heightAt(row + 1, column)];
      const band = Math.floor(height / CONTOUR_STEP);
      const isContour =
        band !== Math.floor(right / CONTOUR_STEP) || band !== Math.floor(below / CONTOUR_STEP);
      const relief = (height * 2 - right - below) * -52 * inside;
      const stain =
        layeredNoise(column * 0.012, row * 0.012) * 30 +
        layeredNoise(column * 0.21, row * 0.21) * 11;
      const edge = Math.max(Math.abs(column / half - 0.5), Math.abs(row / half - 0.5)) * 2;
      const burn = edge ** 7 * 62;
      const wash = grassAmount(x, z) * inside;
      const light = stain + relief - burn - (isContour ? 21 * inside : 0);
      const i = (row * half + column) * 4;
      image.data[i] = 203 + light - wash * 44;
      image.data[i + 1] = 180 + light - wash * 24;
      image.data[i + 2] = 137 + light - wash * 32;
      image.data[i + 3] = 255;
    }
  }
  const small = document.createElement("canvas");
  small.width = half;
  small.height = half;
  small.getContext("2d")?.putImageData(image, 0, 0);
  brush.imageSmoothingQuality = "high";
  brush.drawImage(small, 0, 0, SIZE, SIZE);
}

function stroke(brush: Brush, path: Path2D, width: number, color = INK): void {
  brush.lineWidth = width;
  brush.strokeStyle = color;
  brush.stroke(path);
}

/** One engraved peak: a lit side left bare, and a dark side filled with falling strokes. */
function drawMountain(
  brush: Brush,
  x: number,
  y: number,
  size: number,
  random: () => number,
): void {
  const top = y - size * 1.7;
  const ridge: [number, number][] = [[x, top]];
  for (let i = 1; i <= 5; i++)
    ridge.push([x + (random() - 0.35) * size * 0.32, top + (i / 5) * size * 1.62]);
  const slope = (side: -1 | 1) =>
    [0.3, 0.62, 1].map((down) => {
      const jag = down < 1 ? (random() - 0.5) * size * 0.2 : 0;
      return `L${x + side * down * size + jag} ${y - (1 - down) * size * 1.7}`;
    });
  const [left, right] = [slope(-1).join(""), slope(1).join("")];
  const body = new Path2D(
    `M${x} ${top}${left}L${x + size} ${y}${right
      .split("L")
      .reverse()
      .filter(Boolean)
      .map((point) => `L${point}`)
      .join("")}Z`,
  );
  brush.fillStyle = "#c9b186";
  brush.fill(body);
  const shade = new Path2D(
    `M${ridge.map((point) => point.join(" ")).join("L")}L${x + size} ${y}${right
      .split("L")
      .reverse()
      .filter(Boolean)
      .map((point) => `L${point}`)
      .join("")}Z`,
  );
  brush.fillStyle = "rgb(51 37 26 / 0.36)";
  brush.fill(shade);
  brush.save();
  brush.clip(shade);
  for (let i = 0; i < 13; i++) {
    const startX = x + (i / 13) * size;
    const startY = top + (i / 13) * size * 1.5;
    stroke(
      brush,
      new Path2D(
        `M${startX} ${startY}q${size * 0.03} ${size * 0.4} ${size * (0.1 + random() * 0.14)} ${size * (0.7 + random() * 0.6)}`,
      ),
      1.3,
      "rgb(51 37 26 / 0.75)",
    );
  }
  brush.restore();
  stroke(brush, new Path2D(`M${x} ${top}${left}`), 1.6);
  stroke(brush, new Path2D(`M${x} ${top}${right}`), 2.8);
  stroke(brush, new Path2D(`M${ridge.map((point) => point.join(" ")).join("L")}`), 1.4);
}

function drawTree(brush: Brush, x: number, y: number, size: number, color: string): void {
  const crown = new Path2D(`M${x} ${y - size * 2}L${x + size * 0.62} ${y}H${x - size * 0.62}Z`);
  brush.fillStyle = color;
  brush.fill(crown);
  brush.fillStyle = "rgb(30 24 18 / 0.42)";
  brush.fill(new Path2D(`M${x} ${y - size * 2}L${x + size * 0.62} ${y}H${x}Z`));
  stroke(brush, crown, 0.9, "rgb(40 30 20 / 0.8)");
}

function drawHouse(brush: Brush, x: number, y: number, size: number): void {
  const wall = size * 0.62;
  brush.fillStyle = "#b99f76";
  brush.fillRect(x - size, y - wall, size * 2, wall);
  brush.fillStyle = "rgb(51 37 26 / 0.45)";
  brush.fillRect(x + size * 0.2, y - wall, size * 0.8, wall);
  const roof = new Path2D(
    `M${x - size * 1.15} ${y - wall}L${x - size * 0.7} ${y - wall * 2.1}H${x + size * 0.7}L${x + size * 1.15} ${y - wall}Z`,
  );
  brush.fillStyle = "#5d4532";
  brush.fill(roof);
  stroke(brush, roof, 1.4);
  brush.strokeRect(x - size, y - wall, size * 2, wall);
}

function drawGuildHall(brush: Brush, x: number, y: number, size: number): void {
  drawHouse(brush, x, y, size);
  for (const side of [-1, 1]) {
    const middle = x + side * size * 1.15;
    brush.fillStyle = side < 0 ? "#b99f76" : "#8d7453";
    brush.fillRect(middle - size * 0.26, y - size * 1.5, size * 0.52, size * 1.5);
    brush.strokeRect(middle - size * 0.26, y - size * 1.5, size * 0.52, size * 1.5);
    const spire = new Path2D(
      `M${middle - size * 0.38} ${y - size * 1.5}L${middle} ${y - size * 2.5}L${middle + size * 0.38} ${y - size * 1.5}Z`,
    );
    brush.fillStyle = INK;
    brush.fill(spire);
  }
}

/** Strokes that fall inwards, the old way to draw a hole in the ground. */
function drawPit(brush: Brush, x: number, y: number, radius: number): void {
  const hole = brush.createRadialGradient(x, y, 0, x, y, radius);
  hole.addColorStop(0, "rgb(30 22 16 / 0.85)");
  hole.addColorStop(1, "rgb(30 22 16 / 0)");
  brush.fillStyle = hole;
  brush.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle) * 0.68, Math.cos(angle)];
    const inner = radius * (i % 2 ? 0.5 : 0.66);
    stroke(
      brush,
      new Path2D(`M${x + cos * radius} ${y + sin * radius}L${x + cos * inner} ${y + sin * inner}`),
      1.8,
    );
  }
}

function drawRoads(brush: Brush): void {
  brush.lineCap = "round";
  brush.lineJoin = "round";
  for (const road of ROADS) {
    const path = new Path2D();
    road.forEach((spot, i) => {
      const [x, y] = at(spot);
      const next = road[i + 1];
      if (i === 0) path.moveTo(x, y);
      if (!next) path.lineTo(x, y);
      else {
        const [nx, ny] = at(next);
        path.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      }
    });
    stroke(brush, path, 9, "rgb(51 37 26 / 0.8)");
    stroke(brush, path, 5.5, "#cdb486");
  }
  const race = new Path2D();
  RACE_GATES.forEach((gate, i) => {
    const [x, y] = at(gate);
    if (i === 0) race.moveTo(x, y);
    else race.lineTo(x, y);
  });
  brush.setLineDash([2, 9]);
  stroke(brush, race, 3.2, "#7d2f1c");
  brush.setLineDash([]);
}

function drawPond(brush: Brush): void {
  const [x, y] = at(POND);
  const radius = (POND.radius / (MAP_REACH * 2)) * SIZE * 1.15;
  const shore = new Path2D();
  shore.ellipse(x, y, radius * 1.08, radius * 0.9, 0.2, 0, Math.PI * 2);
  brush.fillStyle = "#5f7f80";
  brush.fill(shore);
  stroke(brush, shore, 3.5);
  for (const [dx, dy] of [
    [-0.4, -0.2],
    [0.15, 0.1],
    [-0.2, 0.42],
  ] as const)
    stroke(
      brush,
      new Path2D(`M${x + dx * radius} ${y + dy * radius}q7 -6 14 0t14 0`),
      2.5,
      "#2b4546",
    );
}

function drawLabel(brush: Brush, text: string, spot: Spot, below: number, size: number): void {
  const [x, y] = at(spot);
  brush.font = `italic 600 ${size}px ${STORY_FONT}`;
  brush.textAlign = "center";
  brush.lineJoin = "round";
  brush.strokeStyle = "rgb(206 184 142 / 0.8)";
  brush.lineWidth = 6;
  brush.strokeText(text, x, y + below);
  brush.fillStyle = "#24180f";
  brush.fillText(text, x, y + below);
}

function drawCompass(brush: Brush, x: number, y: number, size: number): void {
  brush.save();
  brush.translate(x, y);
  for (let point = 0; point < 8; point++) {
    const reach = point % 2 ? size * 0.55 : size;
    brush.save();
    brush.rotate((point * Math.PI) / 4);
    brush.fillStyle = "#cdb486";
    brush.fill(new Path2D(`M0 0L${-size * 0.13} ${-size * 0.17}L0 ${-reach}Z`));
    brush.fillStyle = point === 0 ? "#7d2f1c" : INK;
    brush.fill(new Path2D(`M0 0L${size * 0.13} ${-size * 0.17}L0 ${-reach}Z`));
    stroke(
      brush,
      new Path2D(
        `M0 0L${-size * 0.13} ${-size * 0.17}L0 ${-reach}L${size * 0.13} ${-size * 0.17}Z`,
      ),
      1.5,
    );
    brush.restore();
  }
  brush.font = `600 ${size * 0.4}px ${STORY_FONT}`;
  brush.textAlign = "center";
  brush.fillStyle = INK;
  brush.fillText("N", 0, -size * 1.14);
  brush.restore();
}

let picture: HTMLCanvasElement | undefined;

/** Draws the valley once, as an inked chart, from the same land the game uses. */
export function mapPicture(): HTMLCanvasElement {
  if (picture) return picture;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const brush = canvas.getContext("2d");
  if (!brush) return canvas;
  const random = seededRandom(17);
  drawPaper(brush);
  drawPond(brush);
  drawRoads(brush);

  const marks: { y: number; draw(): void }[] = [];
  for (let i = 0; i < 118; i++) {
    const angle = i * 2.399963;
    const reach = 131 + (i / 118) * 34;
    const [x, y] = at({ x: Math.cos(angle) * reach, z: Math.sin(angle) * reach });
    const isOnTitle = x < 500 && y < 150;
    const isOnCompass = x < 230 && y > SIZE - 270;
    const isOnFrame = Math.min(x, y - 50, SIZE - x, SIZE - y - 22) < 58;
    if (isOnTitle || isOnCompass || isOnFrame) continue;
    marks.push({ y, draw: () => drawMountain(brush, x, y + 22, 24 + random() * 22, random) });
  }
  const greens = ["#4f5a38", "#5d6440", "#48533a", "#6a6540"] as const;
  for (let i = 0; i < 2600; i++) {
    const spot = { x: (random() * 2 - 1) * 122, z: (random() * 2 - 1) * 122 };
    const isWood =
      Math.hypot(spot.x, spot.z) < 122 && layeredNoise(spot.x * 0.04 + 3, spot.z * 0.04) > 0.02;
    const isClear =
      PLACES.some((place) => distanceBetween(place, spot) < place.radius * 1.02 + 3) ||
      grassAmount(spot.x, spot.z) < 0.6 ||
      distanceBetween(POND, spot) < 14;
    if (!isWood || isClear) continue;
    const [x, y] = at(spot);
    const color = greens[Math.floor(random() * greens.length)] ?? greens[0];
    marks.push({ y, draw: () => drawTree(brush, x, y, 6 + random() * 3.5, color) });
  }
  for (let i = 0; i < 13; i++) {
    const angle = 0.35 + i * 0.483;
    const spread = 1 + (i % 3) * 0.22;
    const [x, y] = at({
      x: TOWN.x + Math.cos(angle) * 17 * spread,
      z: TOWN.z + Math.sin(angle) * 11 * spread,
    });
    marks.push({ y, draw: () => drawHouse(brush, x, y, 8 + random() * 3) });
  }
  const [hallX, hallY] = at({ x: 0, z: TOWN.z + 13 });
  marks.push({ y: hallY, draw: () => drawGuildHall(brush, hallX, hallY, 22) });
  for (const { draw } of marks.sort((a, b) => a.y - b.y)) draw();

  for (const place of [QUARRY, GLOOP_HOLLOW]) drawPit(brush, ...at(place), 38);

  for (const place of PLACES)
    drawLabel(brush, place.name, place, place === TOWN ? 104 : 62, place === TOWN ? 38 : 27);
  drawCompass(brush, 118, SIZE - 128, 62);
  brush.font = `600 44px ${STORY_FONT}`;
  brush.textAlign = "left";
  brush.fillStyle = "#24180f";
  brush.fillText("The Lantern Valley", 62, 92);
  brush.strokeStyle = INK;
  brush.lineWidth = 7;
  brush.strokeRect(20, 20, SIZE - 40, SIZE - 40);
  brush.lineWidth = 2;
  brush.strokeRect(32, 32, SIZE - 64, SIZE - 64);
  picture = canvas;
  return canvas;
}

/** Covers land that is still closed with drifting mist, and rings the open land in blue. */
export function drawClosedLand(
  brush: Brush,
  size: number,
  center: readonly [number, number],
  radius: number,
): void {
  const closed = new Path2D();
  closed.rect(0, 0, size, size);
  closed.arc(center[0], center[1], radius, 0, Math.PI * 2, true);
  brush.save();
  brush.clip(closed, "evenodd");
  brush.fillStyle = "rgb(226 222 212 / 0.66)";
  brush.fillRect(0, 0, size, size);
  const random = seededRandom(5);
  for (let i = 0; i < 90; i++) {
    const x = random() * size;
    const y = random() * size;
    const puff = size * (0.05 + random() * 0.07);
    const mist = brush.createRadialGradient(x, y, 0, x, y, puff);
    mist.addColorStop(0, "rgb(246 243 236 / 0.75)");
    mist.addColorStop(1, "rgb(246 243 236 / 0)");
    brush.fillStyle = mist;
    brush.fillRect(x - puff, y - puff, puff * 2, puff * 2);
  }
  brush.restore();
  brush.beginPath();
  brush.arc(center[0], center[1], radius, 0, Math.PI * 2);
  brush.strokeStyle = "rgb(47 128 214 / 0.32)";
  brush.lineWidth = size * 0.014;
  brush.stroke();
  brush.strokeStyle = "#2f80d6";
  brush.lineWidth = size * 0.0042;
  brush.stroke();
}
