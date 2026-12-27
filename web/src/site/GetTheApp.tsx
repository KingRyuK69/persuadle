import { type ReactNode, useRef } from "react";
import { type Device, deviceOf, isInstalled, useInstallPrompt } from "../install";

function Icon({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      aria-label={label}
      className="mx-1 inline size-6 align-[-0.35em] text-ember"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.900"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const share = (
  <Icon label="Share">
    <path d="M12 15V3M8 6.500 12 3l4 3.500M7 10H5v11h14V10h-2" />
  </Icon>
);
const dots = (
  <Icon label="More">
    <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.200" />
  </Icon>
);
const add = (
  <Icon label="Add">
    <path d="M4 4h16v16H4zM12 8v8M8 12h8" />
  </Icon>
);

const HOW: Record<Device, { title: string; steps: ReactNode }> = {
  ios: {
    title: "On your iPhone or iPad",
    steps: (
      <>
        <li>
          {" "}
          Tap {share} at the bottom of Safari. If you don't see it, tap {dots} first.
        </li>
        <li>Scroll down and tap {add} Add to Home Screen.</li>
        <li>Tap Add. Open Persuadle from your home screen and it fills the whole screen.</li>
      </>
    ),
  },
  "ios-other": {
    title: "On your iPhone or iPad",
    steps: (
      <>
        <li>Tap {share} beside the address at the top.</li>
        <li>Scroll down and tap {add} Add to Home Screen.</li>
        <li>No such button? Open this page in Safari and do the same there.</li>
      </>
    ),
  },
  "in-app": {
    title: "First, leave this app",
    steps: (
      <>
        <li>You are reading this inside another app, and those can't install games.</li>
        <li>Tap {dots} and choose to open the page in your browser, Safari or Chrome.</li>
        <li>Then tap Get the app again.</li>
      </>
    ),
  },
  android: {
    title: "On your Android phone",
    steps: (
      <>
        <li>Tap your browser's menu, the three dots at the top or bottom.</li>
        <li>Tap Install app, or Add to Home screen.</li>
        <li>Open Persuadle from your home screen.</li>
      </>
    ),
  },
  "mac-safari": {
    title: "On your Mac",
    steps: (
      <>
        <li>Open the File menu, or tap {share} in the toolbar.</li>
        <li>Choose Add to Dock.</li>
        <li>Click Add. Persuadle now opens from your Dock.</li>
      </>
    ),
  },
  firefox: {
    title: "On your computer",
    steps: (
      <>
        <li>Firefox may not install websites as apps on your computer.</li>
        <li>Open this page in Chrome or Edge and press Get the app there.</li>
        <li>Or stay here. The game plays just as well in a tab.</li>
      </>
    ),
  },
  computer: {
    title: "On your computer",
    steps: (
      <>
        <li>Look for the small install icon at the right end of the address bar.</li>
        <li>Can't see it? Open the browser menu and look for Install, or Save and share.</li>
        <li>Persuadle then opens in its own window, like any other app.</li>
      </>
    ),
  },
};

/** Installs in one tap where the browser allows it, and otherwise shows the steps for this device. */
export function GetTheApp({ className }: { className: string }) {
  const install = useInstallPrompt();
  const guide = useRef<HTMLDialogElement>(null);
  if (isInstalled()) return null;
  const { title, steps } = HOW[deviceOf(navigator.userAgent, navigator.maxTouchPoints)];
  return (
    <>
      <button
        type="button"
        onClick={install ?? (() => guide.current?.showModal())}
        className={className}
      >
        Get the app
      </button>
      <dialog
        ref={guide}
        aria-label="Get the app"
        data-lenis-prevent
        className="m-auto w-[min(30rem,92vw)] rounded-3xl bg-[#1d2622] p-7 text-left text-parchment shadow-2xl shadow-black/60 backdrop:bg-black/70"
      >
        <img src="/icons/icon-192.png" alt="" width={64} height={64} className="rounded-2xl" />
        <h2 className="mt-4 font-story text-3xl">{title}</h2>
        <p className="mt-1 text-parchment/80">
          Free, and it takes a few seconds. There is no app store involved.
        </p>
        <ol className="mt-5 flex list-decimal flex-col gap-4 pl-5 text-lg leading-snug marker:text-ember *:pl-2">
          {steps}
        </ol>
        <form method="dialog" className="mt-7">
          <button
            type="submit"
            className="w-full rounded-full bg-ember px-6 py-3 font-semibold text-night hover:bg-parchment"
          >
            Got it
          </button>
        </form>
      </dialog>
    </>
  );
}
