import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { pocket } from "../../pocket";
import { snapshot } from "../../pocket/live";
import { unseal } from "../places";
import { wordUnlock } from "../words";

export const HINTS = 11;
export const LINGER_MS = 60_000;

export default function SecretsPage(props: { title?: HTMLElement }) {
  const [hints, setHints] = createSignal<string[]>([]);
  const [lingered, setLingered] = createSignal(false);
  const [alt, setAlt] = createSignal(false);
  const [named, setNamed] = createSignal(false);
  const hint = (n: number) => hints()[n - 1] ?? "";

  onMount(() => {
    void Promise.all(Array.from({ length: HINTS }, (_, i) => unseal(`hint-${i + 1}`))).then((all) => {
      setHints(all);
      console.info(hint(6));
    });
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
    <div data-testid="secrets-extras" class="text-xs leading-snug">
      <p class="mt-1">
        <span data-hint="1" class="text-transparent select-text">
          {hint(1)}
        </span>{" "}
        <span data-hint="5" role="img" aria-label={hint(5)} class="inline-block w-1 h-1 rounded-full bg-ink/10" />
      </p>
      <p data-hint="2" class="hidden print:block">
        {hint(2)}
      </p>
      <p data-hint="4" class="hidden max-[359px]:block">
        {hint(4)}
      </p>
      <p data-hint="8" class="light-only mt-1 text-ink/50 italic">
        {hint(8)}
      </p>
      <Show when={lingered()}>
        <p data-hint="3" class="mt-1 text-ink/50 italic animate-pop-in">
          {hint(3)}
        </p>
      </Show>
      <Show when={alt()}>
        <p data-hint="9" class="mt-1 text-turquoise">
          {hint(9)}
        </p>
      </Show>
      <Show when={named()}>
        <p data-hint="10" class="mt-1 text-turquoise">
          {hint(10)}
        </p>
      </Show>
      <Show when={snapshot().found.includes(wordUnlock("flyer"))}>
        <p data-hint="11" class="mt-1 text-ink/50 italic">
          {hint(11)}
        </p>
      </Show>
      <Show when={found().length}>
        <p class="mt-5 mb-2 text-sm font-semibold">Found so far</p>
        <ol data-testid="secrets-found" class="flex flex-wrap gap-1.5">
          <For each={found()}>
            {(name) => <li class="rounded-full bg-turquoise/10 text-turquoise font-semibold px-2.5 py-0.5">{name}</li>}
          </For>
        </ol>
      </Show>
      <Show when={all() && last()}>
        <p data-testid="secrets-last" class="mt-3 font-display text-lg text-turquoise">
          One more: {last()}
        </p>
      </Show>
    </div>
  );
}
