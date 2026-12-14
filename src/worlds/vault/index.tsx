import { useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, type Component } from "solid-js";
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

      <HomePill scene={() => realmHost()!} testid="vault-home" />
    </div>
  );
};

export default VaultWorld;
