import { createSignal, onCleanup, onMount } from "solid-js";
import { svgPath } from "../../engine/props/lockShapes";
import { sfx } from "../../engine/sound";
import { palette } from "../../palette";
import { attempt, carriesKey, lockDef, lockItem, lockOpen, locksVersion, SPARE, type Attempt } from "../locks";
import { cursor, nudge, reducedMotion, snapshot } from "../live";

const NEAR = 220;

export interface FlatLockApi {
  use(): Attempt;
  open(): boolean;
}

export default function FlatLock(props: { id: string; class?: string; ref?: (api: FlatLockApi) => void }) {
  let el!: HTMLSpanElement;
  let shackle!: SVGPathElement;
  const def = lockDef(props.id)!;
  const [gone, setGone] = createSignal(lockOpen(props.id));
  const [opening, setOpening] = createSignal(false);
  const right = () => {
    const held = snapshot().held;
    return held === lockItem(props.id) || held === SPARE;
  };
  const near = () => {
    const c = cursor();
    if (!c || !el) return false;
    const r = el.getBoundingClientRect();
    return Math.hypot(c.x - (r.left + r.width / 2), c.y - (r.top + r.height / 2)) < NEAR;
  };
  const awake = () => {
    locksVersion();
    return !gone() && !opening() && right() && near();
  };
  const shake = (keys: Keyframe[], ms: number) => !reducedMotion() && el.animate(keys, { duration: ms, easing: "ease-out" });

  const use = (): Attempt => {
    const result = attempt(props.id);
    if (result === "open") {
      setOpening(true);
      sfx("locked.open");
      if (reducedMotion()) setGone(true);
      else {
        shackle.animate([{ transform: "translateY(0)" }, { transform: "translateY(0)", offset: 0.4 }, { transform: "translateY(-7px)" }], { duration: 700, fill: "forwards" });
        el.animate(
          [
            { transform: "rotate(0deg) translateY(0)", opacity: 1 },
            { transform: "rotate(0deg) translateY(0)", opacity: 1, offset: 0.55 },
            { transform: "rotate(14deg) translateY(60px)", opacity: 0 },
          ],
          { duration: 1200, easing: "ease-in", fill: "forwards" },
        ).finished.then(() => setGone(true), () => setGone(true));
      }
    } else if (result === "wrong") {
      sfx("locked.clunk");
      shake([{ transform: "translateX(0)" }, { transform: "translateX(6px) rotate(4deg)" }, { transform: "translateX(0)" }], 260);
    } else if (result === "empty") {
      sfx("locked.rattle");
      shake([{ transform: "rotate(0deg)" }, { transform: "rotate(-9deg)" }, { transform: "rotate(7deg)" }, { transform: "rotate(-4deg)" }, { transform: "rotate(0deg)" }], 380);
      if (carriesKey(props.id)) nudge(props.id);
    }
    return result;
  };

  onMount(() => props.ref?.({ use, open: () => lockOpen(props.id) }));
  onCleanup(() => el?.getAnimations().forEach((a) => a.cancel()));

  return (
    <span
      ref={el}
      class={props.class}
      data-testid={`lock-${props.id}`}
      data-lock={gone() ? "open" : opening() ? "opening" : awake() ? "awake" : "shut"}
      aria-hidden="true"
      style={{ display: gone() ? "none" : "block", width: "100%", height: "100%", "pointer-events": "none", "transform-origin": "50% 20%", transition: "filter 0.3s", filter: awake() ? `drop-shadow(0 0 6px ${palette["gold-hi"]})` : undefined }}
    >
      <svg viewBox="0 0 60 72" width="100%" height="100%">
        <path ref={shackle} d="M17 34 V21 a13 13 0 0 1 26 0 V34" fill="none" stroke={palette.starlight} stroke-width="6" stroke-linecap="round" />
        <rect x="7" y="31" width="46" height="38" rx="7" fill={palette["gold-lo"]} />
        <rect x="11" y="35" width="38" height="30" rx="5" fill={palette["gold-deep"]} />
        <path d={svgPath(def.shape, 30, 50, 10)} fill={palette.ink} stroke={awake() ? palette["gold-hi"] : palette.cream} stroke-width="2.4" stroke-linejoin="round" />
      </svg>
    </span>
  );
}
