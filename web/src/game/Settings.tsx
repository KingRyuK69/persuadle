import { useState } from "react";
import type { SpeechEngine } from "../speech/ports";
import type { AimMode } from "../world/aim";
import { QUALITY_NAMES, type QualityName } from "../world/quality";
import type { SpeedReport, World } from "../world/World";

const TEST_SECONDS = 20;
const AIM_CHOICES = [
  ["off", "Free"],
  ["assist", "Assist"],
  ["auto", "Auto"],
] as const;
const AIM_HELP: Record<AimMode, string> = {
  off: "You strike exactly where you face.",
  assist: "You turn towards a close enemy in front of you.",
  auto: "You turn towards the nearest enemy, and skills follow it.",
};

interface Props {
  world: World;
  quality: QualityName;
  engine: SpeechEngine;
  loadedMegabytes: number | undefined;
  onUseDeviceSpeech(): void;
  aim: AimMode;
  onAim(mode: AimMode): void;
  sensitivity: number;
  onSensitivity(value: number): void;
  onExit(): void;
  onClose(): void;
}

type FullReport = SpeedReport & { speech: string; speechRounds: number; device: string };

async function runSpeedTest(world: World, engine: SpeechEngine): Promise<FullReport> {
  let running = true;
  let speechRounds = 0;
  const keepTalking = (async () => {
    while (running) {
      await engine.exercise();
      speechRounds++;
    }
  })();
  const report = await world.measure(TEST_SECONDS);
  running = false;
  engine.voice?.cancel();
  await keepTalking;
  return { ...report, speech: engine.name, speechRounds, device: navigator.userAgent };
}

export function Settings({
  world,
  quality,
  engine,
  loadedMegabytes,
  onUseDeviceSpeech,
  aim,
  onAim,
  sensitivity,
  onSensitivity,
  onExit,
  onClose,
}: Props) {
  const [hour, setHour] = useState(world.hour % 24);
  const [muted, setMuted] = useState(world.sounds.muted);
  const [testing, setTesting] = useState(false);
  const [report, setReport] = useState<FullReport>();
  const [failure, setFailure] = useState("");

  const test = async () => {
    setTesting(true);
    setFailure("");
    try {
      setReport(await runSpeedTest(world, engine));
    } catch {
      setFailure("The test stopped because speech failed.");
    } finally {
      setTesting(false);
    }
  };

  return (
    <section
      aria-label="Settings"
      className="rise absolute top-3 right-3 z-30 flex max-h-[calc(100%-1.5rem)] w-80 max-w-[calc(100%-2rem)] flex-col gap-5 overflow-y-auto rounded-2xl bg-night/90 p-5 text-sm"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-story text-lg">Settings</h2>
        <button
          type="button"
          onClick={onClose}
          className="-m-2 p-2 text-parchment/80 hover:text-parchment"
        >
          Close
        </button>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-parchment/80">Graphics</legend>
        <div className="grid grid-cols-3 gap-1 rounded-full bg-parchment/10 p-1">
          {QUALITY_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === quality}
              onClick={() => world.setQuality(name)}
              className={`rounded-full py-2 capitalize ${name === quality ? "bg-parchment font-semibold text-night" : "hover:bg-parchment/15"}`}
            >
              {name}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-parchment/80">Aim</legend>
        <div className="grid grid-cols-3 gap-1 rounded-full bg-parchment/10 p-1">
          {AIM_CHOICES.map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={mode === aim}
              onClick={() => onAim(mode)}
              className={`rounded-full py-2 ${mode === aim ? "bg-parchment font-semibold text-night" : "hover:bg-parchment/15"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-parchment/80">{AIM_HELP[aim]}</p>
      </fieldset>
      <label className="flex flex-col gap-2">
        <span className="text-parchment/80">Camera speed</span>
        <input
          type="range"
          min={0.4}
          max={2}
          step={0.1}
          value={sensitivity}
          onChange={(event) => onSensitivity(Number(event.target.value))}
          className="accent-ember"
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-parchment/80">Time of day</span>
        <input
          type="range"
          min={0}
          max={23.9}
          step={0.1}
          value={hour}
          onChange={(event) => {
            world.hour = Number(event.target.value);
            setHour(world.hour);
          }}
          className="accent-ember"
        />
      </label>
      <div className="flex flex-col gap-2">
        <span className="text-parchment/80">Speech</span>
        {engine.name === "device" ? (
          <p>Running on this device. Your voice never leaves it.</p>
        ) : (
          <>
            <p>
              The microphone uses your browser's speech service, which may send your voice to its
              maker.
            </p>
            <button
              type="button"
              disabled={loadedMegabytes !== undefined}
              onClick={onUseDeviceSpeech}
              className="rounded-full border border-parchment/30 px-4 py-2 hover:bg-parchment/10 disabled:opacity-60"
            >
              {loadedMegabytes === undefined
                ? "Use natural voices on this device (155 to 390 MB)"
                : `Downloading… ${loadedMegabytes} MB`}
            </button>
          </>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-parchment/80">Speed test</span>
        <button
          type="button"
          disabled={testing}
          onClick={test}
          className="rounded-full border border-parchment/30 px-4 py-2 hover:bg-parchment/10 disabled:opacity-60"
        >
          {testing ? `Measuring for ${TEST_SECONDS} seconds…` : "Measure with speech running"}
        </button>
        {failure && <p role="alert">{failure}</p>}
        {report && (
          <>
            <p>
              {report.averageFps} fps on average, {report.slowestFps} fps in the slowest moments,{" "}
              {report.quality} graphics, {report.speech} speech.
            </p>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(JSON.stringify(report, null, 2))}
              className="self-start text-ember hover:text-parchment"
            >
              Copy full result
            </button>
          </>
        )}
      </div>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={!muted}
          onChange={(event) => {
            world.sounds.muted = !event.target.checked;
            setMuted(world.sounds.muted);
          }}
          className="size-5 accent-ember"
        />
        Sound effects
      </label>
      <button type="button" onClick={onExit} className="self-start text-ember hover:text-parchment">
        Leave the valley
      </button>
    </section>
  );
}
