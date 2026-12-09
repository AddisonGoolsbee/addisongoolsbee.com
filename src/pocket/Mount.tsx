import { createSignal, onMount, Show, type Component } from "solid-js";
import { Dynamic } from "solid-js/web";

export default function Mount() {
  const [shell, setShell] = createSignal<Component>();
  onMount(() => void import("./Pocket").then((m) => setShell(() => m.default)));
  return <Show when={shell()}>{(c) => <Dynamic component={c()} />}</Show>;
}
