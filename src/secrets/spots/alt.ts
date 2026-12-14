import { pocket } from "../../pocket";
import { juggling, startJuggle } from "../../features/juggle/state";

const ALT = [
  { id: "juggle", name: "Juggle", blurb: "The clap button had another trick.", match: "[data-high-five]" },
  { id: "backwards", name: "Seman Sdrawkcab", blurb: "The name, the other way round.", match: '[data-testid="name"]' },
  { id: "spin", name: "Spin Cycle", blurb: "The portrait spun on the spot.", match: 'img[data-portrait]' },
  { id: "logo-spin", name: "Logo Roll", blurb: "The logo stayed home and did a barrel roll.", match: 'a[aria-label="home"]' },
] as const;

pocket.register({ unlocks: ALT.map(({ id, name, blurb }) => ({ id: `alt:${id}`, name, blurb, model: { shape: "disc", color: "#b9c2ff", accent: "#1b1836" } })) });

const HOLD_MS = 600;
const SLOP = 12;

const spin = (el: HTMLElement) => el.animate([{ rotate: "0deg" }, { rotate: "360deg" }], { duration: 800, easing: "ease-in-out" });

const ACTIONS: Record<(typeof ALT)[number]["id"], (el: HTMLElement) => void> = {
  juggle: () => void startJuggle(),
  backwards: (el) => {
    el.dataset.backwards = "1";
    setTimeout(() => delete el.dataset.backwards, 2000);
  },
  spin: (el) => spin(el),
  "logo-spin": (el) => spin(el),
};

export function altMode() {
  const root = document.documentElement;
  const keys = (e: KeyboardEvent) => {
    if (e.altKey) root.dataset.alt = "1";
    else delete root.dataset.alt;
  };
  const press = (e: PointerEvent | MouseEvent) => {
    if (!e.altKey || juggling()) return;
    for (const a of ALT) {
      const el = (e.target as Element | null)?.closest<HTMLElement>(a.match);
      if (!el) continue;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === "pointerdown") {
        ACTIONS[a.id](el);
        pocket.unlock(`alt:${a.id}`);
      }
      return;
    }
  };
  const enter = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== "Enter" && e.key !== " ")) return;
    const el = (e.target as Element | null)?.closest?.<HTMLElement>(ALT[0].match);
    if (!el) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    ACTIONS.juggle(el);
    pocket.unlock("alt:juggle");
  };
  let hold: { timer: number; x: number; y: number; fire: () => void } | null = null;
  let swallowUntil = 0;
  const letGo = () => {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  };
  const touchDown = (e: PointerEvent) => {
    letGo();
    if (e.pointerType !== "touch" || e.altKey || juggling()) return;
    for (const a of ALT) {
      if (a.id === "juggle") continue;
      const el = (e.target as Element | null)?.closest<HTMLElement>(a.match);
      if (!el) continue;
      const fire = () => {
        letGo();
        swallowUntil = performance.now() + 1000;
        ACTIONS[a.id](el);
        pocket.unlock(`alt:${a.id}`);
      };
      hold = { timer: window.setTimeout(fire, HOLD_MS), x: e.clientX, y: e.clientY, fire };
      return;
    }
  };
  const touchMove = (e: PointerEvent) => {
    if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > SLOP) letGo();
  };
  const swallow = (e: Event) => {
    if (e.type === "contextmenu" && hold) hold.fire();
    if (performance.now() > swallowUntil) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === "click") swallowUntil = 0;
  };
  window.addEventListener("keydown", enter, true);
  window.addEventListener("keydown", keys);
  window.addEventListener("keyup", keys);
  window.addEventListener("pointerdown", press, true);
  window.addEventListener("click", press, true);
  window.addEventListener("pointerdown", touchDown, true);
  window.addEventListener("pointermove", touchMove, true);
  window.addEventListener("pointerup", letGo, true);
  window.addEventListener("pointercancel", letGo, true);
  window.addEventListener("contextmenu", swallow, true);
  window.addEventListener("click", swallow, true);
  return () => {
    letGo();
    window.removeEventListener("pointerdown", touchDown, true);
    window.removeEventListener("pointermove", touchMove, true);
    window.removeEventListener("pointerup", letGo, true);
    window.removeEventListener("pointercancel", letGo, true);
    window.removeEventListener("contextmenu", swallow, true);
    window.removeEventListener("click", swallow, true);
    window.removeEventListener("keydown", enter, true);
    window.removeEventListener("keydown", keys);
    window.removeEventListener("keyup", keys);
    window.removeEventListener("pointerdown", press, true);
    window.removeEventListener("click", press, true);
    delete root.dataset.alt;
  };
}
