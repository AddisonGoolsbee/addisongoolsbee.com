/* @refresh reload */
import { Dynamic, render } from "solid-js/web";
import { Router, useLocation } from "@solidjs/router";

import App, { WORLD_PATHS } from "./App";
import Pocket from "./pocket/Mount";
import { createSignal, onMount, Show, type Component } from "solid-js";
import type { TypingMode } from "./components/SecretTypingOverlay";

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

render(
  () => (
    <Router
      root={(props) => (
        <>
          {props.children}
          <Pocket />
          <Typing />
        </>
      )}
    >
      <App />
    </Router>
  ),
  document.getElementById("root")
);
