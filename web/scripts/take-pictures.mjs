import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "vite";

const BASE = process.env.GAME_URL ?? "http://localhost:4173";
const LOOKS = ["wren", "kai", "suri", "ash"];
const TOUCH_PER_MOUSE = 0.0042 / 0.0052;
const HIDE_INTERFACE = "main > :not(canvas) { visibility: hidden !important; }";

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-angle=metal", "--enable-gpu"],
});
await mkdir("public/art", { recursive: true });

async function keep(page, name, base64Png) {
  const webp = await page.evaluate(async (base64) => {
    const image = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${base64}`)).blob(),
    );
    const canvas = new OffscreenCanvas(image.width, image.height);
    canvas.getContext("2d").drawImage(image, 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.82 });
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, base64Png);
  await writeFile(`public/art/${name}.webp`, Buffer.from(webp));
}

/** The map is drawn by the game's own code, without the mist and marks a player sees. */
async function drawMap() {
  const server = await createServer({ server: { port: 5199 }, logLevel: "error" });
  await server.listen();
  const page = await browser.newPage();
  await page.goto("http://localhost:5199/");
  const png = await page.evaluate(async () => {
    const { mapPicture } = await import("/src/game/mapPicture.ts");
    return mapPicture().toDataURL("image/png").split(",")[1];
  });
  await keep(page, "map", png);
  await server.close();
}

async function take({
  name,
  at,
  hour = 10.4,
  size = [1440, 810],
  look = "wren",
  questsDone = 2,
  floor,
  act,
}) {
  const [width, height] = size;
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  const save = {
    version: 3,
    name: "Mira",
    look,
    xp: 70,
    gold: 60,
    ore: 4,
    blade: 2,
    questsDone,
    progress: 0,
    bestRaceSeconds: null,
    hasHorse: true,
    friends: [],
    visited: ["town"],
  };
  await page.addInitScript((text) => {
    localStorage.setItem("persuadle.adventurer", text);
    speechSynthesis.speak = () => {};
  }, JSON.stringify(save));
  await page.goto(
    `${BASE}/?hold&quality=high&hour=${hour}&at=${at}${floor === undefined ? "" : `&floor=${floor}`}#adventure`,
  );
  await page.getByRole("button", { name: "Menu" }).waitFor({ timeout: 40000 });
  const turnCamera = (dx, dy = 0) =>
    page.evaluate(
      ([sideways, upward]) => {
        const canvas = document.querySelector("canvas");
        canvas.setPointerCapture = () => {};
        const send = (type, x, y) =>
          canvas.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 7,
              pointerType: "touch",
              clientX: x,
              clientY: y,
              bubbles: true,
            }),
          );
        const [x, y] = [innerWidth * 0.8, innerHeight * 0.5];
        send("pointerdown", x, y);
        send("pointermove", x + sideways, y + upward);
        send("pointerup", x + sideways, y + upward);
      },
      [dx * TOUCH_PER_MOUSE, dy * TOUCH_PER_MOUSE],
    );
  await act?.(page, turnCamera);
  await page.addStyleTag({ content: HIDE_INTERFACE });
  await page.waitForTimeout(500);
  const png = await page.locator("main > canvas").screenshot({ type: "png" });
  await keep(page, name, png.toString("base64"));
  await page.context().close();
}

const ride = async (page, seconds) => {
  await page.keyboard.press("KeyZ");
  await page.keyboard.down("KeyW");
  await page.keyboard.down("ShiftLeft");
  await page.waitForTimeout(seconds * 1000);
};
const PICTURES = [
  {
    name: "hero",
    at: "-3,34",
    hour: 17.1,
    size: [1920, 1080],
    act: async (page, look) => {
      await look(748);
      await ride(page, 0.5);
      await look(150, -14);
    },
  },
  {
    name: "guild",
    at: "5,64",
    hour: 18.2,
    size: [1920, 1080],
    act: async (_page, look) => look(-60, -25),
  },
  { name: "town", at: "0,65", hour: 10 },
  {
    name: "dewfield",
    at: "57,32",
    look: "kai",
    hour: 16.4,
    act: async (page, look) => {
      await look(500);
      await page.waitForTimeout(1500);
    },
  },
  {
    name: "stable",
    at: "-12.6,72",
    hour: 9.4,
    act: async (_page, look) => look(395, -10),
  },
  {
    name: "stair",
    at: "-35.5,-73",
    hour: 19.4,
    questsDone: 9,
    act: async (page, look) => {
      await look(748, -20);
      await page.keyboard.press("KeyW", { delay: 260 });
    },
  },
  {
    name: "hall",
    at: "700,-3",
    floor: 0,
    questsDone: 7,
    act: async (_page, look) => look(30, -10),
  },
  {
    name: "edrane",
    at: "1100,-24",
    floor: 2,
    look: "ash",
    questsDone: 7,
    act: async (page) => page.waitForTimeout(1500),
  },
  { name: "quarry", at: "-72,17", hour: 9.2 },
  {
    name: "run",
    at: "6,44",
    questsDone: 9,
    hour: 17,
    act: async (page, look) => {
      await look(-390);
      await ride(page, 0.05);
    },
  },
  {
    name: "hollow",
    at: "70,-66",
    hour: 17.3,
    questsDone: 5,
    act: async (page, look) => {
      await look(0, -45);
      await page.waitForTimeout(300);
    },
  },
  {
    name: "clearing",
    at: "2,1.5",
    hour: 17.2,
    questsDone: 6,
    act: async (_page, look) => look(748),
  },
  ...LOOKS.map((look) => ({
    name: look,
    look,
    at: "0,71",
    size: [720, 840],
    act: async (page, turn) => {
      await page.mouse.move(300, 300);
      await page.mouse.wheel(0, -900);
      await turn(690, -20);
      await page.waitForTimeout(1300);
    },
  })),
];
const asked = process.argv.slice(2);
const chosen = PICTURES.filter(({ name }) => asked.length === 0 || asked.includes(name));
for (let i = 0; i < chosen.length; i += 4) await Promise.all(chosen.slice(i, i + 4).map(take));
const isMapAsked = asked.length === 0 || asked.includes("map");
if (isMapAsked) await drawMap();
await browser.close();
console.log(`${chosen.length + Number(isMapAsked)} pictures`);
