import { createSignal, onCleanup, onMount, type Component } from "solid-js";
import { unseal } from "../secrets/places";

const TYPE_AFTER_MS = 20_000;
const KEY_MS = 140;

const VersionZero: Component = () => {
  const [line, setLine] = createSignal("");
  onMount(() => {
    const title = document.title;
    document.title = "v0.0";
    let tick = 0;
    const wait = window.setTimeout(async () => {
      const word = await unseal("v0");
      let i = 0;
      tick = window.setInterval(() => {
        setLine(word.slice(0, ++i));
        if (i >= word.length) clearInterval(tick);
      }, KEY_MS);
    }, TYPE_AFTER_MS);
    onCleanup(() => {
      clearTimeout(wait);
      clearInterval(tick);
      document.title = title;
    });
  });
  return (
    <main data-testid="version-zero" style={{ background: "#fff", color: "#000", "min-height": "100dvh", padding: "8px", font: "16px/1.4 monospace" }}>
      <span>{line()}</span>
      <span class="v0-caret">▌</span>
      <style>{"@keyframes v0-blink{50%{opacity:0}}.v0-caret{animation:v0-blink 1s steps(1) infinite}"}</style>
    </main>
  );
};

export default VersionZero;
