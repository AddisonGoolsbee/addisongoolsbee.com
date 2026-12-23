import { createEffect, createSignal, For, on, onCleanup, onMount, type Component } from "solid-js";
import { Art } from "./art";
import { LOOSE, type LooseId } from "./looseItems";
import { createRig, type Rig } from "./rig";
import type { Plan } from "./set";
import type { Sound } from "./sound";
import type { Metrics } from "./spring";

type Props = { plan: Plan; metrics: Metrics; live: boolean; frozen: boolean; reduced: boolean; sound: Sound; onHold: (on: boolean) => void };

const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp"];

const Loose: Component<Props> = (props) => {
  const els = new Map<LooseId, HTMLElement>();
  const [water, setWater] = createSignal(0);
  const defs = LOOSE.filter((d) => props.plan.spots[d.id]);
  let rig: Rig | undefined;

  const release = () => {
    if (!rig?.holding) props.onHold(false);
  };

  onMount(() => {
    rig = createRig({ plan: props.plan, metrics: props.metrics, els, sound: props.sound, onWater: setWater });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    onCleanup(() => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      rig?.dispose();
      props.onHold(false);
    });
  });

  createEffect(on(() => props.frozen, (f) => rig?.freeze(f)));

  return (
    <For each={defs}>
      {(def) => (
        <button
          ref={(el) => els.set(def.id, el)}
          type="button"
          class="bs-control bs-loose"
          classList={{ [`bs-loose-${def.id.split("-")[0]}`]: true }}
          data-testid={`prop-${def.id}`}
          aria-label={def.name}
          style={def.w ? { width: `${def.w * props.plan.k}px`, height: `${def.h * props.plan.k}px` } : undefined}
          onPointerDown={(e) => {
            if (!props.live || e.button > 0) return;
            e.preventDefault();
            rig?.grab(def.id, e);
            props.onHold(true);
          }}
          onKeyDown={(e) => {
            if (props.live && KEYS.includes(e.key) && rig?.push(def.id, e.key)) e.preventDefault();
          }}
          onClick={(e) => {
            if (props.live && e.detail === 0) rig?.push(def.id, "ArrowUp");
          }}
        >
          <Art id={def.id} k={props.plan.k} water={water()} reduced={props.reduced} onCount={() => props.sound.tally()} />
        </button>
      )}
    </For>
  );
};

export default Loose;
