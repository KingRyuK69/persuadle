import { spawn } from "node:child_process";
import { createSign, generateKeyPairSync, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const DATABASE = process.env.PERSUADLE_TEST_DATABASE_URL;
if (!DATABASE) throw new Error("Set PERSUADLE_TEST_DATABASE_URL to a throwaway, migrated database");
const [AUTH, API, WEB] = [
  "http://localhost:9998",
  "http://127.0.0.1:8011",
  "http://localhost:4199",
];
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const players = new Map();
const codes = new Map();
const asked = [];

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function session(email) {
  if (!players.has(email)) players.set(email, randomUUID());
  const id = players.get(email);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const claims = { sub: id, email, aud: "authenticated", iss: `${AUTH}/auth/v1`, exp };
  const text = `${encode({ alg: "ES256", kid: "test", typ: "JWT" })}.${encode(claims)}`;
  const signature = createSign("SHA256")
    .update(text)
    .sign({ key: privateKey, dsaEncoding: "ieee-p1363" });
  const user = {
    id,
    email,
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "",
  };
  return {
    access_token: `${text}.${signature.toString("base64url")}`,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: exp,
    refresh_token: randomUUID(),
    user,
  };
}

/** Stands in for Supabase, so the test needs no project, no email and no secrets. */
const supabase = createServer(async (request, response) => {
  let text = "";
  for await (const part of request) text += part;
  const body = text ? JSON.parse(text) : {};
  const { pathname, searchParams } = new URL(request.url, AUTH);
  if (pathname === "/auth/v1/authorize") {
    const provider = searchParams.get("provider");
    asked.push(provider);
    codes.set(`${provider}@example.com`, provider);
    const back = new URL(searchParams.get("redirect_to"));
    back.searchParams.set("code", provider);
    response.writeHead(302, { location: back.href }).end();
    return;
  }
  const answer = {
    "/auth/v1/.well-known/jwks.json": () => ({
      keys: [{ ...publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256", use: "sig" }],
    }),
    "/auth/v1/otp": () => {
      codes.set(body.email, randomUUID());
      return {};
    },
    "/auth/v1/token": () => session([...codes].find(([, code]) => code === body.auth_code)[0]),
    "/auth/v1/logout": () => ({}),
  }[pathname];
  response.writeHead(request.method === "OPTIONS" || answer ? 200 : 404, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  });
  response.end(request.method === "OPTIONS" || !answer ? "" : JSON.stringify(answer()));
}).listen(9998);

const output = await mkdtemp(join(tmpdir(), "persuadle-accounts-"));
const run = (command, args, options = {}) =>
  spawn(command, args, {
    stdio: ["ignore", "ignore", "inherit"],
    ...options,
    env: { ...process.env, ...options.env },
  });
const done = (child) =>
  new Promise((resolve, reject) =>
    child.on("exit", (code) => (code ? reject(new Error(`exit ${code}`)) : resolve())),
  );
const ready = async (url) => {
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`${url} did not start`);
};
const web = {
  VITE_SUPABASE_URL: AUTH,
  VITE_SUPABASE_KEY: "test",
  VITE_SIGN_IN_WAYS: "google,microsoft,email",
  API_URL: API,
};
const servers = [
  run(
    "uv",
    ["run", "uvicorn", "persuadle.entrypoints.asgi:app", "--port", "8011", "--log-level", "error"],
    {
      cwd: "../server",
      env: {
        VIRTUAL_ENV: "",
        PERSUADLE_SUPABASE_URL: AUTH,
        PERSUADLE_DATABASE_URL: DATABASE,
        PERSUADLE_LLMS: "[]",
        PERSUADLE_VOICES: "[]",
      },
    },
  ),
];
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-angle=metal", "--enable-gpu"],
});
const problems = [];
const check = (name, isTrue) => (isTrue ? console.log(`ok  ${name}`) : problems.push(name));

async function device(save) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(String(error)));
  if (save) {
    const adventurer = {
      version: 3,
      name: "Mira",
      look: "kai",
      xp: 70,
      gold: 60,
      ore: 4,
      blade: 2,
      questsDone: 3,
      progress: 0,
      bestRaceSeconds: null,
      hasHorse: false,
      friends: [],
      visited: ["town"],
      ...save,
    };
    await page.addInitScript(
      (text) =>
        localStorage.getItem("persuadle.adventurer") ??
        localStorage.setItem("persuadle.adventurer", text),
      JSON.stringify(adventurer),
    );
  }
  await page.goto(`${WEB}/#adventure`);
  return page;
}
const playing = (page) => page.getByRole("button", { name: "Menu" }).waitFor({ timeout: 40000 });
const local = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("persuadle.adventurer")));
async function openAccount(page, label) {
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: label, exact: true }).click();
}
async function signIn(page, email) {
  await openAccount(page, "Sign in");
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await page.getByText("Check your email").waitFor();
  await page.goto(`${WEB}/?code=${codes.get(email)}#adventure`);
}
const savedToAccount = (page) =>
  page.getByText("saved to your account").waitFor({ timeout: 15000 });

try {
  await done(
    run("npx", ["vite", "build", "--outDir", output, "--logLevel", "error"], { env: web }),
  );
  servers.push(
    run(
      "npx",
      ["vite", "preview", "--outDir", output, "--port", "4199", "--strictPort", "--bypass-lock"],
      {
        env: web,
      },
    ),
  );
  await Promise.all([ready(`${API}/api/health`), ready(WEB)]);

  for (const [company, provider] of [
    ["Google", "google"],
    ["Microsoft", "azure"],
  ]) {
    const guest = await device({ name: company });
    await playing(guest);
    await openAccount(guest, "Sign in");
    await guest.getByRole("button", { name: `Continue with ${company}` }).click();
    await playing(guest);
    await openAccount(guest, "Account");
    await savedToAccount(guest);
    check(
      `${company} sign-in returns to the game`,
      asked.at(-1) === provider && (await local(guest)).name === company,
    );
    await guest.context().close();
  }

  const laptop = await device({});
  await playing(laptop);
  await signIn(laptop, "mira@example.com");
  await playing(laptop);
  await openAccount(laptop, "Account");
  await savedToAccount(laptop);
  check("a guest's adventure moves into the new account", true);
  check("the login code is removed from the address", !laptop.url().includes("code="));
  await laptop.screenshot({ path: "test-results/account.png" });

  const phone = await device({ name: "Other", xp: 5, questsDone: 1 });
  await playing(phone);
  await signIn(phone, "mira@example.com");
  await phone.getByText("Which adventure is yours?").waitFor({ timeout: 20000 });
  await phone.screenshot({ path: "test-results/account-choice.png" });
  await phone.getByRole("button", { name: /In your account/ }).click();
  await playing(phone);
  check("a second device receives the account's adventure", (await local(phone)).name === "Mira");
  await phone.reload();
  await playing(phone);
  check(
    "the same device is not asked again",
    !(await phone.getByText("Which adventure is yours?").isVisible()),
  );

  const stranger = await device({ name: "Zed" });
  await playing(stranger);
  await signIn(stranger, "zed@example.com");
  await playing(stranger);
  check("another player keeps their own adventure", (await local(stranger)).name === "Zed");

  await openAccount(phone, "Account");
  await phone.getByRole("button", { name: "Delete my online save" }).click();
  await phone.getByRole("button", { name: "Delete it" }).click();
  await phone.waitForFunction(() => !localStorage.getItem("persuadle.account"));
  check(
    "deleting signs out and keeps the copy on this device",
    (await local(phone)).name === "Mira",
  );
} catch (error) {
  problems.push(String(error).split("\n").slice(0, 4).join(" "));
  const pages = browser.contexts().flatMap((context) => context.pages());
  await Promise.all(
    pages.map((page, i) => page.screenshot({ path: `test-results/account-stuck-${i}.png` })),
  );
} finally {
  await browser.close();
  for (const server of servers) server.kill();
  supabase.close();
  await rm(output, { recursive: true, force: true });
}
console.log(problems.join("\n") || "Accounts work from sign-in to deletion");
process.exit(problems.length > 0 ? 1 : 0);
