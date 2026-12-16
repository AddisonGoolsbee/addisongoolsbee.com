/* @refresh reload */
import { Dynamic, render } from "solid-js/web";
import { Router, useLocation } from "@solidjs/router";

import App from "./App";
import Pocket from "./pocket/Mount";
import Message from "./components/Message";
import { createSignal, lazy, Match, onMount, Show, Switch, type Component } from "solid-js";
import { trollKey, trollLabel } from "./secrets/troll/host";
import type { TypingMode } from "./components/SecretTypingOverlay";
import { installSound } from "./engine/sound/loader";
import TotalResetPrompt from "./secrets/spots/TotalReset";
import MittenCursors from "./features/neighbor/mittens/MittenCursors";

installSound();
void import("./trophies/wiring");
const Sound = lazy(() => import("./engine/sound/Route"));

const Typing = () => {
  const location = useLocation();
  const mode = (): TypingMode => (location.pathname === "/" ? "free" : "off");
  const [overlay, setOverlay] = createSignal<Component<{ mode: () => TypingMode }>>();
  onMount(() => void import("./components/SecretTypingOverlay").then((m) => setOverlay(() => m.default)));
  return <Show when={overlay()}>{(c) => <Dynamic component={c()} mode={mode} />}</Show>;
};

const Messages = () => {
  const location = useLocation();
  return (
    <Show when={!/^\/v\d/.test(location.pathname)}>
      <Message />
    </Show>
  );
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
        <Messages />
        <Typing />
        <TotalResetPrompt />
        <Sound />
        <MittenCursors />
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
