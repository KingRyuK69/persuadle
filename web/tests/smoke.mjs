import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";

const choose = (own, sample) => (existsSync(own) ? own : sample);
const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const SERVER = "../server/src/persuadle";
const story = choose("src/story", "src/story.sample");
const { quests, edrane, persuade } = await read(`${story}/text.json`);
const hasVoices = (await read(`${story}/recordings.json`)).length > 0;
const toma = await read(`${choose(`${SERVER}/story`, `${SERVER}/story_sample`)}/toma.json`);
const title = (quest) => quests[quest].title;

const BASE = process.env.GAME_URL ?? "http://localhost:4173";
const OUTPUT = "test-results";

await mkdir(OUTPUT, { recursive: true });
const isWatched = Boolean(process.env.WATCH);
const browser = await chromium.launch({
  headless: !isWatched,
  slowMo: isWatched ? 120 : 0,
  channel: "chrome",
  args: [
    "--use-angle=metal",
    "--enable-gpu",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=user-gesture-required",
  ],
});
const problems = [];

async function open({ at, save, options = {}, floor, hasSound = false }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options });
  const page = await context.newPage();
  page.on(
    "console",
    (message) => ["error", "warning"].includes(message.type()) && problems.push(message.text()),
  );
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.addInitScript(
    ([text, isLoud]) => {
      if (text && !localStorage.getItem("persuadle.adventurer"))
        localStorage.setItem("persuadle.adventurer", text);
      if (isLoud) return;
      HTMLMediaElement.prototype.play = function play() {
        setTimeout(() => this.onended?.(new Event("ended")), 60);
        return Promise.resolve();
      };
      speechSynthesis.speak = (utterance) =>
        setTimeout(() => utterance.onend?.(new Event("end")), 60);
    },
    [
      save &&
        JSON.stringify({
          version: 3,
          name: "Mira",
          look: "kai",
          xp: 70,
          gold: 60,
          ore: 4,
          blade: 2,
          progress: 0,
          bestRaceSeconds: null,
          hasHorse: false,
          friends: [],
          visited: ["town"],
          ...save,
        }),
      hasSound,
    ],
  );
  const below = floor === undefined ? "" : `&floor=${floor}`;
  await page.goto(at ? `${BASE}/?hold&at=${at}${below}#adventure` : BASE);
  return page;
}

const settled = (page) => page.getByRole("button", { name: "Menu" }).waitFor({ timeout: 40000 });
const quest = (page) => page.getByRole("region", { name: "Current quest" });
const PHONES = {
  "iPhone SE": [667, 375],
  "iPhone 15": [852, 393],
  "iPhone Pro Max": [932, 430],
  "small Android": [640, 360],
  "Pixel 8": [915, 412],
  "Galaxy Ultra": [883, 412],
  tablet: [1180, 820],
};
const touch = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function layoutProblems(page) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const parts = {
    map: button("Open the map"),
    quest: quest(page),
    card: button("Card"),
    menu: button("Menu"),
    message: page.getByRole("complementary"),
    health: page.getByRole("progressbar", { name: "Your health" }),
    attack: button("Attack"),
    skill: button("Ember Arc"),
    ultimate: button("Festival of Flames"),
    jump: button("Jump"),
    dash: button("Dash"),
  };
  const { width, height } = page.viewportSize();
  const boxes = await Promise.all(
    Object.entries(parts).map(async ([name, part]) => ({ name, box: await part.boundingBox() })),
  );
  const found = [];
  for (const [i, { name, box: a }] of boxes.entries()) {
    if (!a) {
      found.push(`${name} is missing`);
      continue;
    }
    if (a.x < 0 || a.y < 0 || a.x + a.width > width + 1 || a.y + a.height > height + 1)
      found.push(`${name} leaves the screen`);
    for (const { name: other, box: b } of boxes.slice(i + 1)) {
      const apart =
        !b ||
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      if (!apart) found.push(`${name} covers ${other}`);
    }
  }
  return found;
}

async function sayUntilWon(page, name, words) {
  const trust = page.getByRole("progressbar", { name: `${name}'s trust` });
  for (const said of words) {
    if ((await trust.getAttribute("aria-valuenow")) === "100") break;
    await page.getByRole("textbox").fill(said);
    const answered = page.waitForResponse("**/talk");
    await page.getByRole("button", { name: "Say it" }).click();
    await (await answered).finished();
    await page.waitForTimeout(450);
  }
}

async function finish(page, name) {
  await page.screenshot({ path: `${OUTPUT}/${name}.png` });
  await page.context().close();
}

const SCENES = {
  async newPlayer() {
    const page = await open({});
    await page.getByRole("button", { name: "Play now" }).first().click();
    await page.getByText("Suri", { exact: true }).click();
    await page.getByRole("button", { name: "Enter Lanternrest as Suri" }).click();
    await page.getByRole("button", { name: "Begin" }).click({ timeout: 40000 });
    await settled(page);
    await page.keyboard.down("KeyW");
    await page.getByRole("button", { name: /Talk to Maela/ }).waitFor({ timeout: 9000 });
    await page.keyboard.up("KeyW");
    await page.keyboard.press("KeyF");
    await page.getByRole("button", { name: "Close the conversation" }).click();
    await page.keyboard.press("KeyF");
    await page.getByRole("textbox", { name: "Your name" }).fill("Mira");
    await page.getByRole("button", { name: "Sign the book" }).click();
    await page.getByRole("heading", { name: "Mira" }).waitFor();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await quest(page).getByText(title(1)).waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Begin" }).click({ timeout: 40000 });
    await settled(page);
    await quest(page).getByText(title(1)).waitFor();
    await finish(page, "new-player");
  },
  async menu() {
    const page = await open({ at: "0,66", save: { questsDone: 2, visited: ["town", "dewfield"] } });
    await settled(page);
    const paused = page.getByRole("dialog", { name: "Paused" });
    await page.keyboard.press("Escape");
    await paused.waitFor();
    await page.keyboard.press("Escape");
    await paused.waitFor({ state: "hidden" });
    await page.keyboard.press("KeyM");
    await page.getByRole("button", { name: "Gloop's Hollow, locked" }).click();
    await page.getByText("Locked. This land opens").waitFor();
    await page.getByRole("button", { name: "Dewfield", exact: true }).click();
    await page.getByRole("button", { name: "Travel here" }).click();
    await page.waitForTimeout(500);
    await page.keyboard.press("KeyM");
    await page.getByRole("button", { name: "Dewfield", exact: true }).click();
    await page.getByText("You are here.").waitFor();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Home screen" }).click();
    await page.getByRole("button", { name: "Play now" }).first().waitFor();
    await finish(page, "menu");
  },
  async mining() {
    const page = await open({ at: "-60.3,34.2", save: { questsDone: 2, progress: 3 } });
    await settled(page);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("KeyJ");
      await page.waitForTimeout(420);
    }
    await quest(page)
      .getByRole("heading", { name: title(3) })
      .waitFor({ timeout: 4000 });
    await finish(page, "mining");
  },
  async slimes() {
    const page = await open({ at: "66,16", save: { questsDone: 1, blade: 3 } });
    await settled(page);
    const progress = quest(page).getByText(new RegExp(`\\([1-5] of 5\\)|${title(2)}`));
    for (let i = 0; i < 70 && (await progress.count()) === 0; i++) {
      await page.keyboard.press(i % 9 === 4 ? "KeyE" : "KeyJ");
      await page.waitForTimeout(300);
    }
    await progress.first().waitFor({ timeout: 1000 });
    await finish(page, "slimes");
  },
  async haggling() {
    const page = await open({ at: "-15.4,71.2", save: { questsDone: 3, gold: 125 } });
    await settled(page);
    await page.keyboard.press("KeyZ");
    await page.getByText("You don't have a horse yet").waitFor();
    await page.keyboard.press("KeyF");
    await page.getByRole("button", { name: /Bramble costs 152 glims/ }).waitFor();
    await sayUntilWon(page, "Toma", persuade.toma);
    await page.getByRole("button", { name: /Buy Bramble for/ }).click({ timeout: 15000 });
    await quest(page)
      .getByRole("heading", { name: title(4) })
      .waitFor();
    await page.keyboard.press("KeyZ");
    await page.getByRole("button", { name: /Get off/ }).waitFor();
    await finish(page, "haggling");
  },
  async oren() {
    const page = await open({ at: "0,-3.2", save: { questsDone: 6 } });
    await settled(page);
    await page.getByRole("button", { name: /Talk to Oren/ }).waitFor({ timeout: 9000 });
    await page.keyboard.press("KeyF");
    await sayUntilWon(page, "Oren", persuade.oren);
    await page.getByRole("button", { name: "Light the road home" }).click({ timeout: 20000 });
    await finish(page, "oren");
  },
  async phones() {
    await Promise.all(
      Object.entries(PHONES).map(async ([name, [width, height]]) => {
        const page = await open({
          at: "0,66",
          save: { questsDone: 3, gold: 1250 },
          options: { ...touch, viewport: { width, height } },
        });
        await settled(page);
        for (const problem of await layoutProblems(page)) problems.push(`${name}: ${problem}`);
        await finish(page, `phone-${name.replaceAll(" ", "-").toLowerCase()}`);
      }),
    );
  },
  /** Chrome's own listening is taken away, as in Firefox, and sound needs a touch, as on phones. */
  async speech() {
    const page = await open({ at: "-15.4,71.2", save: { questsDone: 3 }, hasSound: true });
    await page.addInitScript(() => {
      delete window.SpeechRecognition;
      delete window.webkitSpeechRecognition;
      window.spoken = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function playAndNote() {
        const name = this.src.split("/").pop();
        const playing = play.call(this);
        playing.then(
          () => window.spoken.push(name),
          (error) => window.spoken.push(`${error.name} ${name}`),
        );
        return playing;
      };
      speechSynthesis.speak = ({ text }) => window.spoken.push(`robot: ${text}`);
    });
    await page.route("**/api/health", (route) => route.fulfill({ json: { hearing: true } }));
    let recording = 0;
    await page.route("**/api/hear", (route) => {
      recording = route.request().postDataBuffer()?.length ?? 0;
      return route.fulfill({ json: { text: "Is he a good horse to ride?" } });
    });
    await page.route("**/talk", (route) => {
      const { line } = toma.fallback_turns[0];
      const events = [
        { type: "reaction", mood: "curious", trust: 20, freed: false },
        { type: "speech", text: line, signature: null },
      ];
      return route.fulfill({ body: events.map((event) => JSON.stringify(event)).join("\n") });
    });
    await page.goto(`${BASE}/?at=-15.4,71.2#adventure`);
    await page.reload();
    await page.getByRole("button", { name: "Begin" }).click({ timeout: 40000 });
    await settled(page);
    const hasPlayed = (count) =>
      hasVoices &&
      page.waitForFunction(
        (wanted) =>
          window.spoken.filter((name) => /^[0-9a-f]{16}\.m4a$/.test(name)).length >= wanted,
        count,
        { timeout: 8000 },
      );
    await hasPlayed(1);
    await page.keyboard.press("KeyF");
    await hasPlayed(2);
    await page.getByRole("button", { name: "Speak" }).click();
    await page.getByText("press the button again").waitFor();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Stop and send" }).click();
    await page.getByText("You: “Is he a good horse to ride?”").waitFor();
    await page.getByText(toma.fallback_turns[0].line).waitFor();
    await hasPlayed(3);
    const spoken = await page.evaluate(() => window.spoken);
    const lines = spoken.filter((name) => /^[0-9a-f]{16}\.m4a$/.test(name));
    if ((hasVoices && lines.length !== 3) || spoken.some((name) => /robot|NotAllowed/.test(name)))
      problems.push(`speech: played ${spoken.map((name) => name.slice(0, 60)).join(", ")}`);
    if (recording < 1000) problems.push(`speech: only ${recording} bytes were recorded`);
    await finish(page, "speech");
  },
  async dungeon() {
    const page = await open({ at: "-34,-83", save: { questsDone: 7, blade: 6 } });
    await settled(page);
    await page.getByRole("button", { name: /Go down the Silent Stair/ }).waitFor();
    await page.keyboard.press("KeyF");
    await quest(page).getByText("The Hall of Names").waitFor({ timeout: 15000 });
    await page.keyboard.press("KeyZ");
    await page.getByText("Bramble won't go down there").waitFor();
    await page.getByRole("button", { name: /Go back to the valley/ }).waitFor();
    await page.keyboard.press("KeyF");
    await quest(page)
      .getByRole("heading", { name: title(7) })
      .waitFor({ timeout: 15000 });
    await finish(page, "dungeon");
  },
  async boss() {
    const save = { questsDone: 8, blade: 6 };
    const page = await open({ at: "1100,-23", floor: 2, save });
    await settled(page);
    const health = page.getByRole("progressbar", { name: "Edrane the Unspoken's health" });
    await health.waitFor({ timeout: 6000 });
    await page.getByText(edrane.wakes).waitFor();
    await page.waitForTimeout(3200);
    await page.keyboard.down("KeyW");
    for (let i = 0; i < 40 && (await health.getAttribute("aria-valuenow")) === "100"; i++) {
      await page.keyboard.press("KeyJ");
      await page.waitForTimeout(200);
    }
    if ((await health.getAttribute("aria-valuenow")) === "100")
      problems.push("boss: no blow ever landed on Edrane");
    await page.keyboard.up("KeyW");
    await page.getByText("You wake at the stair").waitFor({ timeout: 45000 });
    await health.waitFor({ state: "hidden" });
    await finish(page, "boss");
  },
  async missingFiles() {
    for (const file of [/assets\/index-.*\.css/, /assets\/index-.*\.js/, /assets\/Game-.*\.js/]) {
      const page = await browser.newPage();
      let isMissing = true;
      await page.route(file, (route) => {
        if (!isMissing) return route.continue();
        isMissing = false;
        return route.fulfill({ status: 404, contentType: "text/plain", body: "" });
      });
      await page.goto(`${BASE}/#adventure`);
      await page
        .getByRole("heading", { name: /character|who/i })
        .first()
        .waitFor({ timeout: 20000 });
      if (isMissing) problems.push(`${file} was never asked for`);
      const hasRecovered = await page.evaluate(() => "persuadle.restarted" in sessionStorage);
      if (!hasRecovered) problems.push(`${file} was missing and the page did not start again`);
      await page.close();
    }
  },
  async upright() {
    const page = await open({
      at: "0,66",
      save: { questsDone: 3 },
      options: { ...touch, viewport: { width: 393, height: 852 } },
    });
    const prompt = page.getByText("Turn your phone sideways");
    await prompt.waitFor({ timeout: 20000 });
    await page.setViewportSize({ width: 852, height: 393 });
    await prompt.waitFor({ state: "hidden" });
    await settled(page);
    await finish(page, "upright");
  },
};

const asked = process.argv.slice(2);
const chosen = asked.length > 0 ? asked : Object.keys(SCENES);
const results = await Promise.allSettled(chosen.map((name) => SCENES[name]()));
await browser.close();
results.forEach((result, i) => {
  if (result.status === "rejected")
    problems.push(`${chosen[i]}: ${String(result.reason).split("\n").slice(0, 4).join(" ")}`);
});
console.log([...new Set(problems)].join("\n") || `Played ${chosen.join(", ")} without problems`);
process.exitCode = problems.length > 0 ? 1 : 0;
