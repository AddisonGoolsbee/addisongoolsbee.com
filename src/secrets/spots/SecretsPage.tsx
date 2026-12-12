import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { pocket } from "../../pocket";
import { snapshot } from "../../pocket/live";
import { unseal } from "../places";

export const HINTS = 10;
export const LINGER_MS = 60_000;

export default function SecretsPage(props: { title?: HTMLElement }) {
  const [hints, setHints] = createSignal<string[]>([]);
  const [lingered, setLingered] = createSignal(false);
  const [alt, setAlt] = createSignal(false);
  const [named, setNamed] = createSignal(false);
  const hint = (n: number) => hints()[n - 1] ?? "";

  onMount(async () => {
    setHints(await Promise.all(Array.from({ length: HINTS }, (_, i) => unseal(`hint-${i + 1}`))));
    console.info(hint(6));
    const linger = setTimeout(() => setLingered(true), LINGER_MS);
    const copy = (e: ClipboardEvent) => {
      const picked = getSelection()?.toString();
      if (!picked || !e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData("text/plain", `${picked}\n\n${hint(7)}`);
    };
    const keys = (e: KeyboardEvent) => setAlt(e.altKey);
    const title = () => setNamed(true);
    document.addEventListener("copy", copy);
    window.addEventListener("keydown", keys);
    window.addEventListener("keyup", keys);
    props.title?.addEventListener("dblclick", title);
    onCleanup(() => {
      clearTimeout(linger);
      document.removeEventListener("copy", copy);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("keyup", keys);
      props.title?.removeEventListener("dblclick", title);
    });
  });

  const [last, setLast] = createSignal("");
  const [check, setCheck] = createSignal<() => boolean>();
  onMount(() => void import("../../utils/secrets").then((m) => setCheck(() => m.everythingElse)));
  const all = () => {
    snapshot();
    return !!check()?.();
  };
  createEffect(() => all() && !last() && void unseal("super").then(setLast));
  const found = () => snapshot().found.map((id) => pocket.item(id)?.name ?? id);

  return (
    <div data-testid="secrets-extras" class="mt-6">
      <p data-hint="1" class="text-transparent select-text text-xs">
        {hint(1)}
      </p>
      <p data-hint="2" class="hidden print:block">
        {hint(2)}
      </p>
      <Show when={lingered()}>
        <p data-hint="3" class="text-xs text-ink/50 animate-pop-in">
          {hint(3)}
        </p>
      </Show>
      <p data-hint="4" class="hidden max-[359px]:block text-xs">
        {hint(4)}
      </p>
      <span data-hint="5" role="img" aria-label={hint(5)} class="inline-block w-1 h-1 rounded-full bg-ink/10" />
      <p data-hint="8" class="light-only text-xs">
        {hint(8)}
      </p>
      <Show when={alt()}>
        <p data-hint="9" class="text-xs text-turquoise">
          {hint(9)}
        </p>
      </Show>
      <Show when={named()}>
        <p data-hint="10" class="text-xs text-turquoise">
          {hint(10)}
        </p>
      </Show>
      <div class="h-[2px] rounded-full bg-ink/10 w-full mt-4 mb-3"></div>
      <p class="font-semibold">Found so far: {found().length}</p>
      <ol data-testid="secrets-found" class="list-decimal ml-6 mt-2 space-y-1 text-sm">
        <For each={found()}>{(name) => <li>{name}</li>}</For>
      </ol>
      <Show when={all() && last()}>
        <p data-testid="secrets-last" class="mt-3 font-display text-lg text-turquoise">
          One more: {last()}
        </p>
      </Show>
    </div>
  );
}
