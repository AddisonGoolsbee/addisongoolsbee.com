import { Navigate, useNavigate } from "@solidjs/router";
import { createSignal, onCleanup, onMount, Show, type Component } from "solid-js";
import HomePill from "../../components/HomePill";
import { take } from "../../engine/handoff";
import { attachPlace, detachPlace, realmHost, realmOn } from "../../engine/realm";
import type { NeighborHud } from "../../features/neighbor/hud";
import { moved } from "../../features/neighbor/live";
import { REALM_CONFIG } from "../realm";

const TITLE = "Far away | Addison Goolsbee";

const Hush: Component = () => {
  const navigate = useNavigate();
  const handoff = take();
  const walkedIn = realmOn("hush");
  const [fade, setFade] = createSignal({ color: "#05070f", opacity: handoff || walkedIn ? 0 : 1, ms: 600 });
  let root!: HTMLDivElement;
  const previousTitle = document.title;

  onMount(() => {
    document.title = TITLE;
    const hud: NeighborHud = { root, fade: (color, opacity, ms) => setFade({ color, opacity, ms }) };
    attachPlace(REALM_CONFIG, "hush", navigate, hud, handoff);
    if (!handoff && !walkedIn) requestAnimationFrame(() => setFade((f) => ({ ...f, opacity: 0 })));
    onCleanup(() => {
      detachPlace("hush");
      document.title = previousTitle;
    });
  });

  return (
    <div ref={root} data-testid="hush" class="fixed inset-0 overflow-hidden pointer-events-none select-none font-display text-starlight">
      <div class="absolute top-0 inset-x-0 p-3 sm:p-5 flex items-start justify-between gap-2 pointer-events-none">
        <HomePill scene={() => realmHost()!} testid="hush-home" />
      </div>
      <div class="absolute inset-0 pointer-events-none" style={{ background: fade().color, opacity: fade().opacity, transition: `opacity ${fade().ms}ms ease-in` }} />
    </div>
  );
};

const Far: Component = () => (
  <Show when={moved() || realmOn("hush") || !!history.state?.handoff} fallback={<Navigate href="/moon" />}>
    <Hush />
  </Show>
);

export default Far;
