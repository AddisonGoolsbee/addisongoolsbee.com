import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { pocket } from "../../pocket";
import { snapshot } from "../../pocket/live";
import { unseal } from "../places";
import { wordUnlock } from "../words";
import { clues, morse, numbers, shifted, spread } from "./pageChain";
import { wholePage } from "../wholePage";
import Machine from "./Machine";

const BLINK_MS = 240;

function letters(root: HTMLElement, word: string) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walk.nextNode()) {
    const n = walk.currentNode as Text;
    const el = n.parentElement;
    if (el && el.checkVisibility() && !el.closest(".text-transparent, [data-testid^=page-]")) nodes.push(n);
  }
  const text = nodes.map((n) => n.data).join("");
  const ranges = spread(text, word).map((at) => {
    let i = 0;
    while (at >= nodes[i].length) at -= nodes[i++].length;
    const r = new Range();
    r.setStart(nodes[i], at);
    r.setEnd(nodes[i], at + 1);
    return r;
  });
  CSS.highlights.set("page-letters", new Highlight(...ranges));
  return () => CSS.highlights.delete("page-letters");
}

export const HINTS = 25;
export const WAYS_IN: [number, string?][] = [[13], [14], [15], [16], [17], [18, "moon"], [19, "moon"], [20, "galaxy"], [21, "station"], [22, "station"], [23, "station"], [24, "lighthouse"], [25, "backstage"]];
export const LINGER_MS = 60_000;

export default function SecretsPage(props: { title?: HTMLElement }) {
  const [hints, setHints] = createSignal<string[]>([]);
  const [lingered, setLingered] = createSignal(false);
  const [named, setNamed] = createSignal(false);
  const hint = (n: number) => hints()[n - 1] ?? "";

  onMount(() => {
    void Promise.all(Array.from({ length: HINTS }, (_, i) => unseal(`hint-${i + 1}`))).then(setHints);
    const linger = setTimeout(() => setLingered(true), LINGER_MS);
    const copy = (e: ClipboardEvent) => {
      const picked = getSelection()?.toString();
      if (!picked || !e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData("text/plain", `${picked}\n\n${hint(7)}`);
    };
    const title = () => setNamed(true);
    document.addEventListener("copy", copy);
    props.title?.addEventListener("dblclick", title);
    onCleanup(() => {
      clearTimeout(linger);
      document.removeEventListener("copy", copy);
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
  const open = (n: number) => snapshot().found.includes(wordUnlock(`page-${n}`));
  const [bottom, setBottom] = createSignal("");
  onMount(async () => setBottom(await unseal("page-1")));
  createEffect(() => {
    const word = open(3) && clues()[4];
    const root = props.title?.parentElement;
    if (word && root) onCleanup(letters(root, word));
  });
  const [lit, setLit] = createSignal(false);
  createEffect(() => {
    const word = open(4) && clues()[5];
    if (!word) return;
    const beats = morse(word);
    let i = 0;
    const timer = setInterval(() => setLit(beats[i++ % beats.length]), BLINK_MS);
    onCleanup(() => clearInterval(timer));
  });

  return (
    <div data-testid="secrets-extras" class="text-xs leading-snug">
      <Show when={wholePage()}>
        <p data-testid="page-done" class="mt-1 font-display text-base text-gold">
          You read the whole page. ★
        </p>
      </Show>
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
      <p data-hint="12" class="mt-1 text-ink/50 italic">
        {hint(12)}
      </p>
      <Show when={lingered()}>
        <p data-hint="3" class="mt-1 text-ink/50 italic animate-pop-in">
          {hint(3)}
        </p>
      </Show>
      <p data-hint="9" class="mt-1 text-turquoise">
        {hint(9)}
      </p>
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
      <p class="mt-5 mb-1 text-sm font-semibold">Ways in</p>
      <For each={WAYS_IN.filter(([, after]) => !after || snapshot().found.includes(wordUnlock(after)))}>
        {([n]) => (
          <p data-hint={n} class="mt-1 text-ink/70">
            {hint(n)}
          </p>
        )}
      </For>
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
      <Show when={open(4) && clues()[5]}>
        <div data-testid="page-blink" data-lit={lit() ? "1" : undefined} class="mt-4 h-[3px] w-10 rounded-full bg-turquoise" style={{ opacity: lit() ? 1 : 0.08 }} />
      </Show>
      <Show when={open(5) && clues()[6]}>
        <p data-testid="page-count" class="mt-3 font-mono text-ink/60">
          a = 1, b = 2 … <span class="whitespace-pre">{numbers(clues()[6])}</span>
        </p>
      </Show>
      <Show when={open(6) && clues()[7]}>
        <p data-testid="page-shift" class="mt-2 font-mono text-ink/60">
          Every letter here went one too far: {shifted(clues()[7])}
        </p>
      </Show>
      <div data-testid="page-deep" class="h-[260vh] flex flex-col justify-center">
        <Show when={open(2) && clues()[3]}>
          <Machine />
        </Show>
      </div>
      <p data-testid="page-bottom" class="italic text-ink/40">
        {bottom()}
      </p>
      <Show when={open(1) && clues()[2]}>
        <p data-testid="page-wide" class="mt-2 italic text-ink/40" classList={{ "w-[900%] text-right": !open(2) }}>
          {clues()[2]}
        </p>
      </Show>
    </div>
  );
}
