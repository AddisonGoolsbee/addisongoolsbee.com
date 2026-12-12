import { createSignal, For, onMount, Show } from "solid-js";
import { decryptWithPassword } from "../../utils/cryptography";
import { SEALED_BY_WORD } from "../sealed";
import { his } from "../his";

type Copy = {
  name: string;
  hello: string;
  fundTitle: string;
  fund: string;
  donate: string;
  declined: string;
  rollTitle: string;
  roll: string;
  nice: string;
  spoilersTitle: string;
  spoilers: string[];
  footer: string;
  lost: string;
};

const rot13 = (s: string) => s.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.toLowerCase().charCodeAt(0) - 84) % 26) + (c === c.toLowerCase() ? 97 : 65)));
const SPOIL = [
  (s: string) => <span class="inline-block -scale-x-100">{s}</span>,
  (s: string) => <span>{rot13(s)}</span>,
  (s: string) => <span class="text-[3px] leading-none">{s}</span>,
  (s: string) => <span class="tracking-[0.9em]">{[...s].reverse().join("")}</span>,
  (s: string) => <span class="font-mono">{btoa(s)}</span>,
];

export default function TrollSite(props: { keyword: string }) {
  const [copy, setCopy] = createSignal<Copy>();
  const [declined, setDeclined] = createSignal(false);
  const [rolled, setRolled] = createSignal<number>();
  const [blackmail, setBlackmail] = createSignal("");
  const home = location.pathname === "/";
  onMount(async () => {
    const c = JSON.parse(await decryptWithPassword(SEALED_BY_WORD["troll-site"], props.keyword)) as Copy;
    document.title = c.name;
    setCopy(c);
  });
  const roll = async () => {
    const n = 1 + Math.floor(Math.random() * 100);
    setRolled(n);
    if (n === 69 && his("belly")) setBlackmail(await decryptWithPassword(SEALED_BY_WORD["troll-69"], props.keyword));
  };
  return (
    <Show when={copy()}>
      {(c) => (
        <main data-testid="troll-site" class="min-h-[100dvh] bg-[#1a0f0f] text-[#f3e6d0] font-display flex flex-col items-center px-6 pt-12">
          <h1 class="text-5xl sm:text-6xl font-semibold text-[#ff5a3c] -rotate-2">{c().name}</h1>
          <Show
            when={home}
            fallback={
              <p data-testid="troll-404" class="mt-10 text-2xl max-w-xl text-center">
                {c().lost}
              </p>
            }
          >
            <p class="mt-6 text-xl max-w-xl text-center">{c().hello}</p>
            <section data-testid="troll-fund" class="mt-10 w-full max-w-md rounded-3xl bg-[#2a1616] p-6 text-center shadow-float">
              <h2 class="text-2xl font-semibold">{c().fundTitle}</h2>
              <p class="mt-3">{c().fund}</p>
              <button class="press press-gold mt-5 rounded-full px-6 pt-2 pb-2.5 text-ink font-semibold" onClick={() => setDeclined(true)}>
                {c().donate}
              </button>
              <Show when={declined()}>
                <p data-testid="troll-declined" class="mt-3 text-[#ff5a3c]">
                  {c().declined}
                </p>
              </Show>
            </section>
            <section class="mt-8 w-full max-w-md rounded-3xl bg-[#2a1616] p-6 text-center">
              <h2 class="text-2xl font-semibold">{c().rollTitle}</h2>
              <button data-testid="troll-roll" class="press press-gold mt-4 rounded-full px-6 pt-2 pb-2.5 text-ink font-semibold" onClick={roll}>
                {c().roll}
              </button>
              <Show when={rolled()}>
                <p data-testid="troll-rolled" class="mt-3 text-4xl tabular-nums">
                  {rolled()}
                </p>
              </Show>
              <Show when={rolled() === 69}>
                <p data-testid="troll-nice" class="mt-2">
                  {c().nice} <span class="font-semibold">{blackmail()}</span>
                </p>
              </Show>
            </section>
            <section class="mt-8 w-full max-w-md">
              <h2 class="text-2xl font-semibold text-center">{c().spoilersTitle}</h2>
              <ul class="mt-3 space-y-3">
                <For each={c().spoilers}>{(s, i) => <li data-testid="troll-spoiler">{SPOIL[i() % SPOIL.length](s)}</li>}</For>
              </ul>
            </section>
          </Show>
          <footer class="mt-auto py-6 text-sm opacity-70">{c().footer}</footer>
        </main>
      )}
    </Show>
  );
}
