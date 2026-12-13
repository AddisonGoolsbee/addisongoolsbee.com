import { useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, Show, type Component } from "solid-js";
import { createStore } from "solid-js/store";
import HomePill from "../../components/HomePill";
import { leave, take } from "../../engine/handoff";
import { attachPlace, detachPlace, realmCanvas, realmHost, realmOn } from "../../engine/realm";
import { REALM_CONFIG } from "../realm";
import type { HudState, Shell } from "./engine";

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
  const [arrived, setArrived] = createSignal(!!arrival || realmOn("vault"));

  onMount(() => {
    const shell: Shell = {
      hud: (patch) => setHud(patch),
      leave: (route) => navigate(route),
      handoff: (route, h) => leave(navigate, route, h, realmCanvas()!),
    };
    attachPlace(REALM_CONFIG, "vault", navigate, shell, arrival);
    requestAnimationFrame(() => setArrived(true));
    onCleanup(() => detachPlace("vault"));
  });

  return (
    <div
      data-testid="vault"
      data-phase={hud.phase}
      data-lock={hud.lock}
      data-entered={hud.entered}
      data-dial={hud.dial}
      data-area={hud.area}
      data-highfives={hud.highfives}
      data-ready={hud.ready ? "1" : "0"}
      class="fixed inset-0 pointer-events-none text-starlight font-display select-none overflow-hidden"
    >

      <div
        class="absolute inset-0 pointer-events-none transition-opacity duration-700 ease-in"
        style={{ "background-color": hud.fade ?? "#05070f", opacity: hud.fade ? 1 : arrived() ? 0 : 1 }}
      />

      <HomePill
        scene={() => realmHost()!}
        toward="moon"
        testid="vault-home"
        class="press pointer-events-auto absolute top-4 left-4 z-10 rounded-full bg-moonlit-hi px-4 py-2 text-ink font-semibold text-base 2xl:px-6 2xl:py-3 2xl:text-xl hover:-translate-y-0.5 active:translate-y-0.5"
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
