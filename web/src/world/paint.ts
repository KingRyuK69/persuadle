import { CanvasTexture, SRGBColorSpace } from "three";
import { seededRandom } from "./noise";

type Brush = CanvasRenderingContext2D;

function paint(width: number, height: number, draw: (brush: Brush) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const brush = canvas.getContext("2d");
  if (!brush) throw new Error("This browser cannot draw textures");
  draw(brush);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function leaf(
  brush: Brush,
  x: number,
  y: number,
  length: number,
  width: number,
  angle: number,
  color: string,
) {
  brush.save();
  brush.translate(x, y);
  brush.rotate(angle);
  brush.fillStyle = color;
  brush.beginPath();
  brush.moveTo(0, 0);
  brush.quadraticCurveTo(width, -length * 0.45, 0, -length);
  brush.quadraticCurveTo(-width, -length * 0.45, 0, 0);
  brush.fill();
  brush.restore();
}

export function paintLeaves(): CanvasTexture {
  return paint(256, 256, (brush) => {
    const random = seededRandom(5);
    for (let i = 0; i < 120; i++) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * 92;
      const tone = Math.round(150 + (i / 120) * 90 + random() * 15);
      const x = 128 + Math.cos(angle) * distance;
      const y = 128 + Math.sin(angle) * distance;
      leaf(
        brush,
        x,
        y,
        26 + random() * 14,
        11 + random() * 5,
        angle + Math.PI / 2 + (random() - 0.5) * 1.8,
        `rgb(${tone},${tone},${tone - 12})`,
      );
    }
  });
}

function stem(brush: Brush, fromX: number, toX: number, top: number, width: number) {
  brush.strokeStyle = "#5d7f35";
  brush.lineWidth = width;
  brush.beginPath();
  brush.moveTo(fromX, 256);
  brush.quadraticCurveTo(fromX, (256 + top) / 2, toX, top);
  brush.stroke();
}

export function paintDaisies(): CanvasTexture {
  return paint(128, 256, (brush) => {
    const heads = [
      [36, 60, 20],
      [84, 34, 24],
      [62, 112, 16],
    ] as const;
    for (const [x, y, size] of heads) {
      stem(brush, 60, x, y, 4);
      leaf(brush, (60 + x) / 2, 200, 44, 10, x < 60 ? -0.9 : 0.9, "#5d7f35");
      for (let petal = 0; petal < 11; petal++) {
        leaf(
          brush,
          x,
          y,
          size,
          size * 0.34,
          (petal / 11) * Math.PI * 2,
          petal % 2 ? "#ffffff" : "#e9e6f4",
        );
      }
      brush.fillStyle = "#f0b93a";
      brush.beginPath();
      brush.arc(x, y, size * 0.3, 0, Math.PI * 2);
      brush.fill();
    }
  });
}

export function paintBells(): CanvasTexture {
  return paint(128, 256, (brush) => {
    stem(brush, 64, 72, 22, 5);
    for (let i = 0; i < 13; i++) {
      const y = 30 + i * 10;
      const side = i % 2 ? 1 : -1;
      const size = 14 + i * 1.5;
      leaf(
        brush,
        70 - i * 0.4,
        y,
        size,
        size * 0.62,
        Math.PI * 0.5 * side + side * 0.55,
        i % 3 ? "#ffffff" : "#ddd6ee",
      );
    }
    leaf(brush, 64, 246, 80, 15, -0.55, "#54782f");
    leaf(brush, 64, 246, 88, 15, 0.5, "#648a38");
  });
}

export function paintFern(): CanvasTexture {
  return paint(256, 256, (brush) => {
    for (const [lean, tone] of [
      [-1.05, "#44682b"],
      [1.05, "#4b712e"],
      [-0.55, "#56803a"],
      [0.5, "#5f8a3d"],
      [0, "#6c9945"],
    ] as const) {
      brush.save();
      brush.translate(128, 252);
      brush.rotate(lean);
      for (let i = 0; i < 21; i++) {
        const along = i / 21;
        const size = 46 * Math.sin((0.16 + along * 0.84) * Math.PI) + 5;
        const y = -along * 218 - 8;
        leaf(brush, 0, y, size, 6, 1.15, tone);
        leaf(brush, 0, y, size, 6, -1.15, tone);
      }
      brush.restore();
    }
  });
}

export function paintReeds(): CanvasTexture {
  return paint(128, 256, (brush) => {
    const random = seededRandom(8);
    for (let i = 0; i < 13; i++) {
      leaf(
        brush,
        24 + random() * 80,
        256,
        140 + random() * 90,
        6,
        (random() - 0.5) * 0.5,
        i % 2 ? "#6f8a3c" : "#8a9a4c",
      );
    }
    for (const [x, y] of [
      [44, 34],
      [82, 56],
    ] as const) {
      stem(brush, 64, x, y, 4);
      brush.fillStyle = "#4b3a28";
      brush.beginPath();
      brush.roundRect(x - 6, y - 8, 12, 48, 6);
      brush.fill();
    }
  });
}

export function paintRunes(): CanvasTexture {
  return paint(128, 512, (brush) => {
    brush.fillStyle = "#000000";
    brush.fillRect(0, 0, 128, 512);
    brush.strokeStyle = "#ffffff";
    brush.lineWidth = 7;
    brush.lineCap = "round";
    const random = seededRandom(21);
    for (let row = 0; row < 5; row++) {
      const y = 70 + row * 82;
      brush.beginPath();
      brush.moveTo(64, y);
      brush.lineTo(64, y + 52);
      for (let stroke = 0; stroke < 3; stroke++) {
        const start = y + random() * 44;
        brush.moveTo(64, start);
        brush.lineTo(random() > 0.5 ? 92 : 36, start + (random() - 0.5) * 34);
      }
      brush.stroke();
    }
  });
}
