import { A, useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, Show, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import { counterUrl } from "../../utils/counter";
import { createVault, type HudState, type Vault } from "./engine";
import Stick from "./Stick";

declare global {
  interface Window {
    __vault?: Vault["test"];
  }
}

async function readHighFives() {
  const res = await fetch(`${counterUrl}/get/highfive`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { value } = await res.json();
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Bad count ${JSON.stringify(value)}`);
  return value as number;
}

const VaultWorld: Component = () => {
  const navigate = useNavigate();
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const [hud, setHud] = createStore<HudState>({
    phase: "walk",
    prompt: null,
    lock: "locked",
    entered: "",
    dial: 0,
    target: "",
    area: "antechamber",
    highfives: "",
    fade: null,
    ready: false,
  });
  const [intro, setIntro] = createSignal(true);
  const [arrived, setArrived] = createSignal(false);
  let canvas!: HTMLCanvasElement;
  let vault: Vault | undefined;

  onMount(() => {
    const solved = sessionStorage.getItem("vault:solved") === "1";
    const spawn = solved ? sessionStorage.getItem("vault:return") : null;
    sessionStorage.removeItem("vault:return");
    const highfives = readHighFives();
    highfives.catch((err) => console.error("Failed to fetch high fives:", err));
    vault = createVault({
      canvas,
      solved,
      spawn,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      touch,
      highfives,
      hud: (patch) => setHud(patch),
      solvedNow: () => {},
      leave: (route, spot) => {
        if (spot) sessionStorage.setItem("vault:return", spot);
        navigate(route);
      },
    });
    if (import.meta.env.DEV) window.__vault = vault.test;
    requestAnimationFrame(() => setArrived(true));
    const timer = window.setTimeout(() => setIntro(false), 9000);
    onCleanup(() => {
      window.clearTimeout(timer);
      if (import.meta.env.DEV) delete window.__vault;
      vault?.destroy();
    });
  });

  const dialHint = () =>
    touch ? "Drag around the dial. Reverse direction to set each number." : "Drag around the dial or use ← →. Reverse direction to set each number.";

  return (
    <div
      data-testid="vault"
      data-phase={hud.phase}
      data-lock={hud.lock}
      data-entered={hud.entered}
      data-dial={hud.dial}
      data-target={hud.target}
      data-area={hud.area}
      data-highfives={hud.highfives}
      data-ready={hud.ready ? "1" : "0"}
      class="fixed inset-0 bg-space text-starlight font-display select-none overflow-hidden"
    >
      <canvas ref={canvas} data-testid="vault-canvas" class="absolute inset-0 w-full h-full touch-none outline-none" />

      <div
        class="absolute inset-0 pointer-events-none transition-opacity duration-700 ease-in"
        style={{ "background-color": hud.fade ?? "#05070f", opacity: hud.fade ? 1 : arrived() ? 0 : 1 }}
      />

      <A
        href="/"
        data-testid="vault-home"
        class="press absolute top-4 left-4 z-10 rounded-full bg-moonlit-hi px-4 py-2 text-ink font-semibold text-base hover:-translate-y-0.5 active:translate-y-0.5"
      >
        ← Home
      </A>

      <Show when={hud.phase === "dial" || hud.phase === "inspect"}>
        <button
          data-testid="vault-back"
          onClick={() => vault?.back()}
          class="press absolute top-4 right-4 z-10 rounded-full bg-moonlit-hi px-4 py-2 text-ink font-semibold text-base"
        >
          Step back
        </button>
      </Show>

      <Show when={hud.phase === "dial"}>
        <p class="absolute inset-x-0 top-20 sm:top-6 mx-auto w-fit max-w-[90vw] text-center rounded-2xl bg-space/70 px-4 py-2 text-sm font-sans font-bold text-starlight/90 pointer-events-none">
          {dialHint()}
        </p>
      </Show>

      <Show when={!touch && hud.prompt}>
        <div
          data-testid="vault-prompt"
          class="absolute left-1/2 bottom-10 -translate-x-1/2 flex items-center gap-2 rounded-full bg-space/75 pl-2 pr-4 py-2 text-base pointer-events-none animate-pop-in"
        >
          <span class="grid place-items-center w-8 h-8 rounded-full bg-gold text-ink font-semibold">E</span>
          {hud.prompt}
        </div>
      </Show>

      <Show when={!touch && intro() && hud.phase === "walk" && !hud.prompt}>
        <p class="absolute left-1/2 bottom-10 -translate-x-1/2 text-sm font-sans font-bold text-starlight/70 pointer-events-none animate-fade-in whitespace-nowrap">
          WASD to walk · drag to look · E to use · Space to hop
        </p>
      </Show>

      <Show when={touch}>
        <Stick onMove={(x, y) => vault?.setStick(x, y)} />
        <Show when={hud.prompt}>
          <button
            data-testid="vault-interact"
            onClick={() => vault?.interact()}
            class="press absolute right-5 bottom-8 z-10 rounded-full bg-gold px-5 py-4 text-ink font-semibold text-base max-w-[45vw] animate-pop-in"
          >
            {hud.prompt}
          </button>
        </Show>
      </Show>
    </div>
  );
};

export default VaultWorld;
