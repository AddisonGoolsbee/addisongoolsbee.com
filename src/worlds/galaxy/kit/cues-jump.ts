import { BoxGeometry, CylinderGeometry, Group, Mesh, type Vector3 } from "three";
import { shaded, type Kit } from "./art";
import { chevron } from "./cues-sign";
import type { Spot } from "./types";

export const JUMP_CUE = { dwell: 1.2, lift: 2.5, bob: 0.08, rate: 3.2, grow: 0.2, pulse: 900 };

export function jumpCue(kit: Kit) {
  const group = new Group();
  group.name = "jump-cue";
  const token = shaded(kit, new CylinderGeometry(0.3, 0.3, 0.07, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8), "night", 0.05);
  const arrow = chevron(kit, "gold", 0.22);
  arrow.position.set(0, 0.05, 0.04);
  const bar = new Mesh(new BoxGeometry(0.26, 0.055, 0.01), kit.glow("gold"));
  bar.position.set(0, -0.11, 0.04);
  group.add(token, arrow, bar);
  group.traverse((o) => (o.raycast = () => undefined));
  group.visible = false;
  let shown = 0;
  return {
    group,
    show(spot: Spot | null, dt: number, t: number, eye: Vector3, reduced: boolean) {
      group.visible = !!spot;
      if (!spot) {
        shown = 0;
        return;
      }
      shown = reduced ? 1 : Math.min(1, shown + dt / JUMP_CUE.grow);
      const bob = reduced ? 0 : Math.sin(t * JUMP_CUE.rate) * JUMP_CUE.bob;
      group.position.copy(spot.at).addScaledVector(spot.up, JUMP_CUE.lift + bob);
      group.up.copy(spot.up);
      group.lookAt(eye);
      group.scale.setScalar(shown * shown * (3 - 2 * shown));
    },
  };
}

export function jumpPulse(button: HTMLElement, reduced: boolean) {
  let pulse: Animation | null = null;
  return (on: boolean) => {
    button.toggleAttribute("data-cue", on);
    button.classList.toggle("ring-4", on);
    button.classList.toggle("ring-gold", on);
    pulse?.cancel();
    pulse = on && !reduced ? button.animate([{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: JUMP_CUE.pulse, iterations: Infinity, easing: "ease-in-out" }) : null;
  };
}
