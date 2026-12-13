/* @refresh reload */
import { Dynamic, render } from "solid-js/web";
import { Router, useLocation } from "@solidjs/router";

import App, { WORLD_PATHS } from "./App";
import Pocket from "./pocket/Mount";
import { createEffect, createSignal, lazy, Match, on, onMount, Show, Switch, type Component } from "solid-js";
import { trollKey, trollLabel } from "./secrets/troll/host";
import type { TypingMode } from "./components/SecretTypingOverlay";
import { installSound } from "./engine/sound/loader";
import { unlocked } from "./engine/audio/context";
import { sfx } from "./engine/sound";

installSound();
const SoundToggle = lazy(() => import("./engine/sound/Toggle"));

const Sound = () => {
  const location = useLocation();
  createEffect(on(() => location.pathname, () => sfx("route"), { defer: true }));
  return (
    <Show when={unlocked() && location.pathname === "/"}>
      <SoundToggle />
    </Show>
  );
};

const Typing = () => {
  const location = useLocation();
  const mode = (): TypingMode => {
    const seg = location.pathname.split("/")[1] ?? "";
    return /^v\d/.test(seg) ? "off" : WORLD_PATHS.has(seg) ? "pouch" : "free";
  };
  const [overlay, setOverlay] = createSignal<Component<{ mode: () => TypingMode }>>();
  onMount(() => void import("./components/SecretTypingOverlay").then((m) => setOverlay(() => m.default)));
  return <Show when={overlay()}>{(c) => <Dynamic component={c()} mode={mode} />}</Show>;
};

const root = document.getElementById("root");

if (import.meta.env.DEV && !(root instanceof HTMLElement)) {
  throw new Error(
    "Root element not found. Did you forget to add it to your index.html? Or maybe the id attribute got misspelled?"
  );
}

const TrollSite = lazy(() => import("./secrets/troll/TrollSite"));
const [troll, setTroll] = createSignal<string | null | undefined>(trollLabel(location.hostname) ? undefined : null);
if (troll() === undefined) void trollKey(location.hostname).then(setTroll);

const Site = () => (
  <Router
    root={(props) => (
      <>
        {props.children}
        <Pocket />
        <Typing />
        <Sound />
      </>
    )}
  >
    <App />
  </Router>
);

render(
  () => (
    <Switch>
      <Match when={troll() === null}>
        <Site />
      </Match>
      <Match when={troll()}>{(k) => <TrollSite keyword={k()} />}</Match>
    </Switch>
  ),
  document.getElementById("root")
);
