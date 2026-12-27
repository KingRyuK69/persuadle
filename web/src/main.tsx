import { lazy, StrictMode, Suspense, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { LoadingScreen } from "./game/LoadingScreen";
import { enterLandscape } from "./game/landscape";
import { keepGameInBrowser } from "./offline";
import { Site } from "./site/Site";
import "./install";
import "./styles.css";

const PLAY_HASH = "#adventure";
const loadGame = () => import("./game/Game");
const Game = lazy(() =>
  loadGame().then(
    (module) => ({ default: module.Game }),
    (error) => {
      dispatchEvent(new Event("persuadle:missing-file"));
      throw error;
    },
  ),
);

function subscribe(listener: () => void): () => void {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

function App() {
  const isPlaying = useSyncExternalStore(subscribe, () => location.hash === PLAY_HASH);
  const open = (hash: string) => () => {
    location.hash = hash;
  };
  if (!isPlaying)
    return (
      <Site
        onPlay={() => {
          void enterLandscape();
          open(PLAY_HASH)();
        }}
      />
    );
  return (
    <Suspense fallback={<LoadingScreen share={0.06} />}>
      <Game onExit={open("#top")} />
    </Suspense>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("The page has no root element");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

keepGameInBrowser(loadGame);
