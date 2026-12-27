import { expect, test, vi } from "vitest";

vi.stubGlobal("addEventListener", () => {});
const { deviceOf } = await import("../src/install");

const APPLE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 8) AppleWebKit/537.36";

test.each([
  [`${APPLE} Version/19.0 Mobile/15E148 Safari/604.1`, 5, "ios"],
  [`${APPLE} CriOS/140.0 Mobile/15E148 Safari/604.1`, 5, "ios-other"],
  [`${APPLE} Mobile/15E148 Instagram 390.0`, 5, "in-app"],
  [`${MAC} AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15`, 5, "ios"],
  [`${MAC} AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15`, 0, "mac-safari"],
  [`${MAC} AppleWebKit/537.36 Chrome/140.0 Safari/537.36`, 0, "computer"],
  [`${ANDROID} Chrome/140.0 Mobile Safari/537.36`, 5, "android"],
  [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0",
    0,
    "firefox",
  ],
] as const)("picks the right steps for %s with %i touch points", (agent, touches, device) => {
  expect(deviceOf(agent, touches)).toBe(device);
});
