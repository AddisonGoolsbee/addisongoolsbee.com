import { A, useNavigate } from "@solidjs/router";
import { createEffect, createSignal, For, onCleanup, onMount, Show, type Component, type JSX } from "solid-js";
import { createStore } from "solid-js/store";
import { counterUrl } from "../../utils/counter";
import { createVault, type HudState, type Spot, type Vault } from "./engine";
import Stick from "./Stick";
import { archiveVersions } from "./versions";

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

const savedSpot = (): Spot | null => {
  const s = (history.state as { vaultSpot?: Spot } | null)?.vaultSpot;
  return s && [s.x, s.z, s.yaw].every(Number.isFinite) ? s : null;
};

const saveSpot = (spot: Spot | null) => {
  if (location.pathname !== "/vault" || !spot) return;
  history.replaceState({ ...(history.state as object | null), vaultSpot: spot }, "");
};

const destinations = [
  ...archiveVersions.map((v) => ({ route: v.route, name: `v${v.version}`, detail: `${v.description} · ${v.date}` })),
  { route: "/arcade", name: "Arcade", detail: "Juggle, jugs and forage" },
  { route: "/moon?from=vault", name: "Up the ladder", detail: "Climb out to the moon" },
];

const pill = "press rounded-full bg-moonlit-hi px-4 py-2 text-ink font-semibold text-base";

const Card: Component<{ testid: string; label: string; onClose: () => void; children: JSX.Element }> = (props) => (
  <div class="absolute inset-0 z-20 grid place-items-center bg-space/70 p-4" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
    <div
      role="dialog"
      aria-label={props.label}
      data-testid={props.testid}
      class="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-paper p-5 text-ink font-sans shadow-float animate-pop-in"
    >
      <button aria-label="Close" onClick={props.onClose} class="press absolute top-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-ink text-paper text-xl font-bold">
        ×
      </button>
      {props.children}
    </div>
  </div>
);

const VaultWorld: Component = () => {
  const navigate = useNavigate();
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const [hud, setHud] = createStore<HudState>({
    phase: "walk",
    prompt: null,
    detail: null,
    hover: null,
    notice: null,
    lock: "locked",
    entered: "",
    dial: 0,
    target: "",
    aim: "",
    area: "antechamber",
    highfives: "",
    fade: null,
    ready: false,
  });
  const [intro, setIntro] = createSignal(true);
  const [arrived, setArrived] = createSignal(false);
  const [clue, setClue] = createSignal(false);
  const [controls, setControls] = createSignal(false);
  const [places, setPlaces] = createSignal(false);
  const [mouse, setMouse] = createSignal({ x: 0, y: 0 });
  const [plaque, setPlaque] = createSignal("");
  let canvas!: HTMLCanvasElement;
  let vault: Vault | undefined;

  const closeAll = () => {
    setClue(false);
    setControls(false);
    setPlaces(false);
  };
  const openClue = () => {
    closeAll();
    setPlaque(vault!.plaqueImage());
    setClue(true);
  };
  const go = (route: string) => {
    saveSpot(vault!.spot());
    navigate(route);
  };

  createEffect(() => {
    const open = clue() || controls() || places();
    vault?.setModal(open);
  });

  onMount(() => {
    const solved = sessionStorage.getItem("vault:solved") === "1";
    const highfives = readHighFives();
    highfives.catch((err) => console.error("Failed to fetch high fives:", err));
    vault = createVault({
      canvas,
      solved,
      spawn: savedSpot(),
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      touch,
      highfives,
      hud: (patch) => setHud(patch),
      clue: openClue,
      leave: (route, spot) => {
        saveSpot(spot);
        navigate(route);
      },
    });
    if (import.meta.env.DEV) window.__vault = vault.test;
    requestAnimationFrame(() => setArrived(true));
    const keeper = window.setInterval(() => saveSpot(vault!.spot()), 1000);
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const open = clue() || controls() || places();
      const handled = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (e.code === "Escape" && open) {
        closeAll();
        handled();
      } else if (e.code === "KeyC" && !e.repeat) {
        if (clue()) closeAll();
        else openClue();
        handled();
      } else if ((e.key === "?" || e.code === "KeyH") && !e.repeat) {
        const was = controls();
        closeAll();
        setControls(!was);
        handled();
      }
    };
    window.addEventListener("keydown", onKey, true);
    onCleanup(() => {
      window.clearInterval(keeper);
      window.removeEventListener("keydown", onKey, true);
      if (import.meta.env.DEV) delete window.__vault;
      vault?.destroy();
    });
  });

  const inDial = () => hud.phase === "dial";
  let introTimer = 0;
  createEffect(() => {
    if (hud.phase === "dial") setIntro(false);
    else if (hud.phase === "walk" && !introTimer) introTimer = window.setTimeout(() => setIntro(false), 10000);
  });
  onCleanup(() => clearTimeout(introTimer));
  let repeat = 0;
  const stopTurn = () => clearTimeout(repeat);
  const startTurn = (dir: -1 | 1) => {
    stopTurn();
    vault?.turn(dir);
    const again = (wait: number) => (repeat = window.setTimeout(() => (vault?.turn(dir), again(110)), wait));
    again(380);
  };
  onCleanup(stopTurn);
  const turnButton = (dir: -1 | 1) => (
    <button
      data-testid={dir < 0 ? "vault-turn-left" : "vault-turn-right"}
      aria-label={dir < 0 ? "Turn the dial left" : "Turn the dial right"}
      onPointerDown={() => startTurn(dir)}
      onPointerUp={stopTurn}
      onPointerLeave={stopTurn}
      onPointerCancel={stopTurn}
      onContextMenu={(e) => e.preventDefault()}
      class={`${pill} w-14 h-14 px-0 text-2xl touch-none`}
    >
      {dir < 0 ? "←" : "→"}
    </button>
  );
  const dialHint = () =>
    touch ? "Drag anywhere around the dial or use the arrows. Reverse direction to set each number." : "Drag around the dial or use ← →. Reverse direction to set each number.";

  return (
    <div
      data-testid="vault"
      data-phase={hud.phase}
      data-lock={hud.lock}
      data-entered={hud.entered}
      data-dial={hud.dial}
      data-target={hud.target}
      data-aim={hud.aim}
      data-area={hud.area}
      data-highfives={hud.highfives}
      data-ready={hud.ready ? "1" : "0"}
      class="fixed inset-0 bg-space text-starlight font-display select-none overflow-hidden"
      onPointerMove={(e) => setMouse({ x: e.clientX, y: e.clientY })}
    >
      <canvas ref={canvas} data-testid="vault-canvas" class="absolute inset-0 w-full h-full touch-none outline-none" />

      <div
        class="absolute inset-0 pointer-events-none transition-opacity duration-700 ease-in"
        style={{ "background-color": hud.fade ?? "#05070f", opacity: hud.fade ? 1 : arrived() ? 0 : 1 }}
      />

      <A href="/" data-testid="vault-home" class={`${pill} absolute top-4 left-4 z-10 hover:-translate-y-0.5 active:translate-y-0.5`}>
        ← Home
      </A>

      <div class="absolute top-4 right-4 z-10 flex gap-2">
        <Show when={hud.phase === "dial" || hud.phase === "inspect"}>
          <button data-testid="vault-back" onClick={() => vault?.back()} class={pill}>
            Step back
          </button>
        </Show>
        <Show when={hud.lock === "locked"}>
          <button data-testid="vault-clue" onClick={openClue} class={pill}>
            Clue
          </button>
        </Show>
        <Show when={hud.lock === "open" && hud.phase !== "inspect"}>
          <button
            data-testid="vault-places"
            aria-expanded={places()}
            onClick={() => {
              const was = places();
              closeAll();
              setPlaces(!was);
            }}
            class={pill}
          >
            Go to…
          </button>
        </Show>
        <button
          data-testid="vault-help"
          aria-label="Controls"
          onClick={() => {
            const was = controls();
            closeAll();
            setControls(!was);
          }}
          class={`${pill} w-10 px-0`}
        >
          ?
        </button>
      </div>

      <Show when={inDial()}>
        <p class={`absolute inset-x-0 ${touch ? "bottom-48" : "top-20"} mx-auto w-fit max-w-[90vw] text-center rounded-2xl bg-space/75 px-4 py-2 text-sm font-sans font-bold text-starlight/90 pointer-events-none`}>
          {dialHint()}
        </p>
      </Show>

      <Show when={hud.notice}>
        <p
          data-testid="vault-notice"
          role="status"
          class="absolute inset-x-0 top-36 sm:top-32 mx-auto w-fit max-w-[90vw] text-center rounded-2xl bg-paper px-4 py-2 text-base font-sans font-bold text-ink pointer-events-none animate-pop-in"
        >
          {hud.notice}
        </p>
      </Show>

      <Show when={intro() && hud.phase === "walk" && hud.lock === "locked"}>
        <div
          data-testid="vault-welcome"
          class="absolute inset-x-0 top-[24%] mx-auto w-fit max-w-[88vw] text-center rounded-3xl bg-space/70 px-6 py-4 pointer-events-none animate-fade-in"
        >
          <p class="text-2xl text-gold">You're in the vault</p>
          <p class="mt-1 text-base font-sans font-bold text-starlight/90">Look around, walk up to the door and crack its combination.</p>
        </div>
      </Show>

      <Show when={touch && inDial() && hud.lock === "locked"}>
        <div class="absolute inset-x-0 bottom-28 z-10 mx-auto flex w-fit items-center gap-3 rounded-full bg-space/80 p-1.5">
          {turnButton(-1)}
          <span data-testid="vault-turn-value" class="w-12 text-center text-3xl text-starlight tabular-nums">
            {String(hud.dial).padStart(2, "0")}
          </span>
          {turnButton(1)}
        </div>
      </Show>

      <Show when={inDial() && hud.entered && hud.lock === "locked"}>
        <button data-testid="vault-undo" onClick={() => vault?.undo()} class={`${pill} absolute left-5 bottom-8 z-10 px-5 py-4`}>
          {touch ? "Undo last number" : "Undo last number (⌫)"}
        </button>
      </Show>

      <Show when={!touch && hud.prompt && !clue() && !controls() && !places()}>
        <div
          data-testid="vault-prompt"
          class="absolute left-1/2 bottom-10 -translate-x-1/2 flex items-center gap-3 rounded-full bg-space/80 pl-2 pr-5 py-2 pointer-events-none animate-pop-in max-w-[90vw]"
        >
          <span class="grid shrink-0 place-items-center w-9 h-9 rounded-full bg-gold text-ink font-semibold">E</span>
          <span class="flex flex-col leading-tight">
            <span class="text-base">{hud.prompt}</span>
            <Show when={hud.detail}>
              <span class="text-xs font-sans font-bold text-starlight/75">{hud.detail}</span>
            </Show>
          </span>
        </div>
      </Show>

      <Show when={!touch && hud.hover && hud.hover !== hud.prompt}>
        <div
          data-testid="vault-hover"
          class="absolute z-10 rounded-xl bg-paper px-3 py-1.5 text-sm font-sans font-bold text-ink pointer-events-none whitespace-nowrap"
          style={{ left: `${mouse().x + 16}px`, top: `${mouse().y + 14}px` }}
        >
          Click: {hud.hover}
        </div>
      </Show>

      <Show when={!touch && intro() && hud.phase === "walk" && !hud.prompt}>
        <p class="absolute left-1/2 bottom-10 -translate-x-1/2 rounded-full bg-space/60 px-4 py-1.5 text-sm font-sans font-bold text-starlight/85 pointer-events-none animate-fade-in whitespace-nowrap">
          Move the mouse to look · WASD or ↑ ↓ to walk · ← → to turn · E or click to use · ? for controls
        </p>
      </Show>

      <Show when={touch && intro() && hud.phase === "walk" && !hud.prompt}>
        <p class="absolute inset-x-0 bottom-44 mx-auto w-fit max-w-[90vw] text-center rounded-2xl bg-space/60 px-4 py-1.5 text-sm font-sans font-bold text-starlight/85 pointer-events-none animate-fade-in">
          Stick to walk · drag to look · tap things to use · ? for help
        </p>
      </Show>

      <Show when={touch}>
        <Show when={hud.phase === "walk" || hud.phase === "fall"}>
          <Stick onMove={(x, y) => vault?.setStick(x, y)} />
        </Show>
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

      <Show when={clue()}>
        <Card testid="vault-clue-card" label="The plaque by the vault door" onClose={closeAll}>
          <img
            src={plaque()}
            alt="Brass plaque reading VAULT 1.3. First row, turning right: a turquoise mushroom, then #. Second row, turning left: a gold lamp, then #. Third row, turning right: a white eye, then a pair of footprints. At the bottom: then pull."
            class="mx-auto block h-auto w-full max-w-[360px] rounded-2xl"
          />
          <p class="mt-3 text-center text-sm font-bold text-ink/70">The plaque beside the door. {touch ? "Tap outside or × to close." : "Press C or Esc to close."}</p>
        </Card>
      </Show>

      <Show when={controls()}>
        <Card testid="vault-controls" label="Controls" onClose={closeAll}>
          <h2 class="font-display text-2xl">Controls</h2>
          <ul class="mt-3 space-y-1.5 text-base">
            <Show
              when={touch}
              fallback={
                <>
                  <li>Move the mouse to look. Hold it near an edge to keep turning.</li>
                  <li>W A S D or ↑ ↓ to walk, ← → to turn</li>
                  <li>Point at a thing to see what it is. E, Enter or click uses it.</li>
                  <li>Space to hop</li>
                  <li>At the dial: ← → or drag to turn, E to pull, ⌫ to undo, Esc to step back</li>
                  <li>C to read the plaque, ? for this list</li>
                </>
              }
            >
              <li>Left stick to walk</li>
              <li>Drag anywhere else to look</li>
              <li>Tap a thing, or the gold button, to use it</li>
              <li>At the dial: drag around it, then pull the wheel</li>
            </Show>
          </ul>
        </Card>
      </Show>

      <Show when={places()}>
        <Card testid="vault-places-list" label="Go to" onClose={closeAll}>
          <h2 class="font-display text-2xl">Go to</h2>
          <ul class="mt-3 space-y-2">
            <For each={destinations}>
              {(d) => (
                <li>
                  <a
                    href={d.route}
                    data-testid={`vault-go-${d.route.split("?")[0].slice(1)}`}
                    onClick={(e) => {
                      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
                      e.preventDefault();
                      go(d.route);
                    }}
                    class="press flex flex-col rounded-2xl bg-cream px-4 py-2 hover:bg-paper-dim"
                  >
                    <span class="font-display text-lg">{d.name}</span>
                    <span class="text-sm font-bold text-ink/70">{d.detail}</span>
                  </a>
                </li>
              )}
            </For>
          </ul>
        </Card>
      </Show>
    </div>
  );
};

export default VaultWorld;
