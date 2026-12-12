import { createSignal, Match, onCleanup, onMount, Show, Switch } from "solid-js";
import { nameStep } from "./nameStep";

const Dots = () => {
  const [n, setN] = createSignal(0);
  onMount(() => {
    const t = setInterval(() => setN((x) => x + 1), 1000);
    onCleanup(() => clearInterval(t));
  });
  return <>{".".repeat(n() % 21)}</>;
};

export default function NameIs() {
  return (
    <Show when={nameStep()}>
      {(s) => (
        <p data-testid="name-is" class="font-display text-lg sm:text-xl text-ink/80 mt-1 text-center sm:text-left">
          <Switch>
            <Match when={s().kind === "hidden"}>
              My name is <span data-testid="name-is-hidden" class="text-transparent select-text">{s().text}</span>
            </Match>
            <Match when={s().kind === "tab"}>My name is in the browser tab</Match>
            <Match when={s().kind === "font"}>
              <span style={{ "font-family": `"${s().font}"` }}>My name is the name of this font</span>
            </Match>
            <Match when={s().kind === "wait"}>
              My name is wait for it<Show when={s().text} fallback={<Dots />}>{` ${s().text}`}</Show>
            </Match>
          </Switch>
        </p>
      )}
    </Show>
  );
}
