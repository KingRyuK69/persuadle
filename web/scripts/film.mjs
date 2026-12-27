import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

/** Films short clips of the real game, for the website and for promotion. */
const BASE = process.env.GAME_URL ?? "http://localhost:4173";
const OUTPUT = process.env.FILM_FOLDER ?? "test-results/film";
const SHAPES = { wide: { width: 1280, height: 720 }, tall: { width: 720, height: 1280 } };
const TOUCH_PER_MOUSE = 0.0042 / 0.0052;

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-angle=metal", "--enable-gpu", "--mute-audio"],
});
await mkdir(OUTPUT, { recursive: true });

async function film({ name, at, floor, hour, seconds, look = "wren", questsDone = 7, act }, shape) {
  const context = await browser.newContext({ viewport: SHAPES[shape], deviceScaleFactor: 1.5 });
  const page = await context.newPage();
  const save = {
    version: 3,
    name: "Mira",
    look,
    xp: 700,
    gold: 160,
    ore: 8,
    blade: 4,
    questsDone,
    progress: 0,
    bestRaceSeconds: null,
    hasHorse: true,
    friends: [],
    visited: ["town"],
  };
  await page.addInitScript(
    (text) => localStorage.setItem("persuadle.adventurer", text),
    JSON.stringify(save),
  );
  const below = floor === undefined ? "" : `&floor=${floor}`;
  await page.goto(`${BASE}/?hold&quality=high&hour=${hour}&at=${at}${below}#adventure`);
  await page.getByRole("button", { name: "Menu" }).waitFor({ timeout: 40000 });
  const turn = (dx, dy = 0, milliseconds = 0) =>
    page.evaluate(
      async ([sideways, upward, time]) => {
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
        const begun = performance.now();
        for (let share = time ? 0 : 1; ; ) {
          const eased = share * share * (3 - 2 * share);
          send("pointermove", x + sideways * eased, y + upward * eased);
          if (share >= 1) break;
          await new Promise(requestAnimationFrame);
          share = Math.min(1, (performance.now() - begun) / time);
        }
        send("pointerup", x + sideways, y + upward);
      },
      [dx * TOUCH_PER_MOUSE, dy * TOUCH_PER_MOUSE, milliseconds],
    );
  const record = () =>
    page.evaluate(() => {
      const stream = document.querySelector("main > canvas").captureStream(60);
      const recorder = new MediaRecorder(stream, {
        mimeType: "video/webm;codecs=vp9",
        videoBitsPerSecond: 40e6,
      });
      const parts = [];
      recorder.ondataavailable = ({ data }) => parts.push(data);
      window.film = () =>
        new Promise((resolve) => {
          recorder.onstop = async () => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.readAsDataURL(new Blob(parts));
          };
          recorder.stop();
        });
      recorder.start();
    });
  await act(page, turn, record);
  await page.waitForTimeout(seconds * 1000);
  const clip = await page.evaluate(() => window.film());
  await writeFile(`${OUTPUT}/${name}-${shape}.webm`, Buffer.from(clip, "base64"));
  await context.close();
}

const gallop = async (page) => {
  await page.keyboard.press("KeyZ");
  await page.keyboard.down("KeyW");
  await page.keyboard.down("ShiftLeft");
};
const fight = async (page, seconds) => {
  for (let i = 0; i < seconds / 0.33; i++) {
    await page.keyboard.press("KeyJ");
    await page.waitForTimeout(330);
    if (i === 3) await page.keyboard.press("KeyE");
  }
};

const CLIPS = [
  {
    name: "ride",
    at: "-3,44",
    hour: 17.1,
    seconds: 1,
    act: async (page, turn, record) => {
      await turn(748);
      await gallop(page);
      await page.waitForTimeout(400);
      await record();
      await turn(120, -14, 3200);
    },
  },
  {
    name: "slimes",
    at: "58,31",
    hour: 16.4,
    look: "kai",
    seconds: 0.4,
    act: async (page, turn, record) => {
      await turn(500);
      await page.waitForTimeout(1200);
      await record();
      await fight(page, 4);
    },
  },
  {
    name: "gloop",
    at: "70,-40",
    hour: 17.6,
    questsDone: 5,
    look: "suri",
    seconds: 0.3,
    act: async (page, turn, record) => {
      await turn(748, -30);
      await page.waitForTimeout(500);
      await record();
      await fight(page, 4.6);
    },
  },
  {
    name: "knight",
    at: "1100,-23",
    floor: 2,
    hour: 12,
    look: "ash",
    seconds: 5,
    act: async (page, _turn, record) => {
      await page.keyboard.down("KeyW");
      await page.waitForTimeout(600);
      await record();
      await page.waitForTimeout(1600);
      await page.keyboard.up("KeyW");
    },
  },
];

const asked = process.argv.slice(2);
const shapes = asked.filter((word) => word in SHAPES);
const names = asked.filter((word) => !(word in SHAPES));
for (const shape of shapes.length > 0 ? shapes : ["wide"])
  for (const clip of CLIPS)
    if (names.length === 0 || names.includes(clip.name)) await film(clip, shape);
await browser.close();
