import { useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, Show, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import HomePill from "../../components/HomePill";
import { dissolve, leave, take } from "../../engine/handoff";
import { counterUrl } from "../../utils/counter";
import { createVault, type HudState, type Spot, type Vault } from "./engine";

declare global {
  interface Window {
    __vault?: Vault["test"];
  }
}

async function counted(res: Response) {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { value } = await res.json();
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Bad count ${JSON.stringify(value)}`);
  return value as number;
}

const readHighFives = async () => counted(await fetch(`${counterUrl}/get/highfive`));
const giveHighFive = async () => counted(await fetch(`${counterUrl}/hit/highfive`, { method: "POST" }));

const savedSpot = (): Spot | null => {
  const s = (history.state as { vaultSpot?: Spot } | null)?.vaultSpot;
  return s && [s.x, s.z, s.yaw].every(Number.isFinite) ? s : null;
};

const saveSpot = (spot: Spot | null) => {
  if (location.pathname !== "/vault" || !spot) return;
  history.replaceState({ ...(history.state as object | null), vaultSpot: spot }, "");
};

const VaultWorld: Component = () => {
  const navigate = useNavigate();
  const arrival = take();
  const [hud, setHud] = createStore<HudState>({
    phase: "walk",
    notice: null,
    lock: "locked",
    entered: "",
    dial: 0,
    area: "antechamber",
    highfives: "",
    fade: null,
    ready: false,
  });
  const [arrived, setArrived] = createSignal(!!arrival);
  let root!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;

  onMount(() => {
    const highfives = readHighFives();
    highfives.catch((err) => console.error("Failed to fetch high fives:", err));
    if (arrival?.edge === "freight") sessionStorage.setItem("vault:solved", "1");
    const vault = createVault({
      root,
      canvas,
      solved: sessionStorage.getItem("vault:solved") === "1",
      spawn: savedSpot(),
      arrival,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      highfives,
      highFive: giveHighFive,
      hud: (patch) => setHud(patch),
      leave: (route, spot) => {
        saveSpot(spot);
        navigate(route);
      },
      handoff: (route, h, spot) => {
        saveSpot(spot);
        leave(navigate, route, h, canvas);
      },
      rendered: dissolve,
    });
    if (import.meta.env.DEV) window.__vault = vault.test;
    requestAnimationFrame(() => setArrived(true));
    const keeper = window.setInterval(() => saveSpot(vault.spot()), 1000);
    onCleanup(() => {
      window.clearInterval(keeper);
      if (import.meta.env.DEV) delete window.__vault;
      vault.destroy();
    });
  });

  return (
    <div
      ref={root}
      data-testid="vault"
      data-phase={hud.phase}
      data-lock={hud.lock}
      data-entered={hud.entered}
      data-dial={hud.dial}
      data-area={hud.area}
      data-highfives={hud.highfives}
      data-ready={hud.ready ? "1" : "0"}
      class="fixed inset-0 bg-space text-starlight font-display select-none overflow-hidden"
      style={{ "touch-action": "none" }}
    >
      <canvas ref={canvas} data-testid="vault-canvas" class="absolute inset-0 w-full h-full touch-none outline-none" />

      <div
        class="absolute inset-0 pointer-events-none transition-opacity duration-700 ease-in"
        style={{ "background-color": hud.fade ?? "#05070f", opacity: hud.fade ? 1 : arrived() ? 0 : 1 }}
      />

      <HomePill
        scene={() => root}
        toward="moon"
        testid="vault-home"
        class="press absolute top-4 left-4 z-10 rounded-full bg-moonlit-hi px-4 py-2 text-ink font-semibold text-base 2xl:px-6 2xl:py-3 2xl:text-xl hover:-translate-y-0.5 active:translate-y-0.5"
      >
        ← Home
      </HomePill>

      <Show when={hud.notice}>
        <p
          data-testid="vault-notice"
          role="status"
          class="absolute inset-x-0 top-36 sm:top-32 mx-auto w-fit max-w-[90vw] text-center rounded-2xl bg-paper px-4 py-2 text-base font-sans font-bold text-ink pointer-events-none animate-pop-in"
        >
          {hud.notice}
        </p>
      </Show>
    </div>
  );
};

export default VaultWorld;
