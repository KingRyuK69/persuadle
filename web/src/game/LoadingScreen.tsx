import { useEffect, useState } from "react";

const TIPS = [
  "Dash through an attack and it cannot touch you.",
  "The third cut of a combo hits hardest.",
  "Toma lowers his price for people who ask about the horse.",
  "Travel to any place you have visited from the map.",
  "Old Gloop's shockwave stays low. Jump.",
  "People who feel heard tell you more than people who feel questioned.",
  "Songstone makes your blade stronger. Spend it at the guild card.",
] as const;
const TIP_MILLISECONDS = 3200;
const LAMPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1] as const;

export function LoadingScreen({ share, onBegin }: { share: number; onBegin?: () => void }) {
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const timer = setInterval(() => setTip((now) => (now + 1) % TIPS.length), TIP_MILLISECONDS);
    return () => clearInterval(timer);
  }, []);
  const oil = 92 - share * 56;
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 overflow-hidden bg-night px-6 lg:gap-8">
      <img
        src="/art/hero.webp"
        alt=""
        className="absolute inset-0 size-full scale-105 object-cover opacity-30 blur-sm"
      />
      <svg viewBox="0 0 120 130" aria-hidden="true" className="relative h-32 lg:h-52">
        <defs>
          <clipPath id="glass">
            <path d="M34 34h52l8 58a8 8 0 0 1-8 9H34a8 8 0 0 1-8-9Z" />
          </clipPath>
          <radialGradient id="glow">
            <stop offset="0" stopColor="#ffd98a" stopOpacity={0.15 + share * 0.75} />
            <stop offset="1" stopColor="#f6b65b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="66" r="60" fill="url(#glow)" />
        <path
          d="M44 24a16 14 0 0 1 32 0M36 34h48l-7-10H43Z"
          fill="none"
          stroke="#d9cfb8"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <g clipPath="url(#glass)">
          <rect x="20" y="30" width="80" height="74" fill="#0f1815" opacity="0.7" />
          {[0, 1, 2].map((drop) => (
            <path
              key={drop}
              className="oil-drop"
              style={{ animationDelay: `${drop * 0.5}s` }}
              d="M60 30c3 5 4 7 4 9a4 4 0 0 1-8 0c0-2 1-4 4-9Z"
              fill="#ffd98a"
            />
          ))}
          <g
            className="transition-transform duration-300"
            style={{ transform: `translateY(${oil}px)` }}
          >
            <path
              className="oil-wave"
              d="M-40 4Q-30-2-20 4T0 4 20 4 40 4 60 4 80 4 100 4 120 4 140 4V90H-40Z"
              fill="#f6b65b"
            />
          </g>
        </g>
        <path
          d="M34 34h52l8 58a8 8 0 0 1-8 9H34a8 8 0 0 1-8-9Z"
          fill="none"
          stroke="#d9cfb8"
          strokeWidth="4"
        />
        <path d="M30 104h60v8H30Z" fill="#d9cfb8" />
      </svg>
      <div
        role="progressbar"
        aria-label="Loading"
        aria-valuenow={Math.round(share * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative flex w-full max-w-xl items-center justify-between"
      >
        <div className="absolute inset-x-1 h-1.5 overflow-hidden rounded-full bg-parchment/20">
          <div
            className="h-full rounded-full bg-ember transition-[width] duration-300"
            style={{ width: `${share * 100}%` }}
          />
        </div>
        {LAMPS.map((lamp) => {
          const isLit = share >= lamp - 0.01;
          return (
            <span
              key={lamp}
              className={`relative size-4 rounded-full border-2 transition-all duration-300 ${isLit ? "border-parchment bg-ember shadow-[0_0_16px_4px_rgb(246_182_91/0.65)]" : "border-parchment/40 bg-night"}`}
            />
          );
        })}
      </div>
      {onBegin ? (
        <button
          type="button"
          onClick={onBegin}
          className="rise relative min-h-12 rounded-full bg-ember px-10 py-3 font-story text-xl text-night hover:bg-parchment"
        >
          Begin
        </button>
      ) : (
        <p
          key={tip}
          className="rise relative min-h-12 max-w-lg text-center font-story text-lg text-balance lg:text-xl"
        >
          {TIPS[tip]}
        </p>
      )}
    </div>
  );
}
