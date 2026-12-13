import { createSignal, onCleanup, onMount, type Component } from "solid-js";
import { RESET_EVENT } from "../../secrets/resetEvent";
import { Portal } from "solid-js/web";
import { useNavigate } from "@solidjs/router";
import { still } from "../../engine/handoff";
import { carryLock } from "../../engine/look/carry";
import css from "./stage.css?inline";
import { depthRules, discoverLayers, OWN, type Layer } from "./discover";
import {
  dragAngle,
  facesBack,
  isSettled,
  pose,
  releaseTarget,
  restAngle,
  skyTransform,
  stageMetrics,
  stepTurn,
  VelocityTracker,
  type Turn,
} from "./spring";
import { createSound } from "./sound";
import Backstage from "./Backstage";
import { BackCorner, type Breakers } from "./props";

export type Start = { kind: "key" } | { kind: "arrive"; by: "stage-door" | "mouse-hole" } | { kind: "pointer"; id: number; startX: number; x: number; released: boolean };
export type StageState = "turning" | "back";

type Props = {
  sky: HTMLElement;
  corner: HTMLElement;
  start: Start;
  onState: (state: StageState) => void;
  onClose: () => void;
};

const ROOT_CLASSES = ["bs-turning", "bs-behind", "bs-house", "bs-stars-off", "bs-dust-off", "bs-freeze"];
const DRAG_SLOP = 6;

const Stage: Component<Props> = (props) => {
  const sky = props.sky;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const navigate = useNavigate();
  const sound = createSound();
  const hadStyle = sky.getAttribute("style");
  const wings = sky.parentElement as HTMLElement;
  const wingsClass = wings.getAttribute("class");
  const [metrics, setMetrics] = createSignal(stageMetrics(window.innerWidth, window.innerHeight));
  const [layers, setLayers] = createSignal<Layer[]>([]);
  const [settledBack, setSettledBack] = createSignal(false);
  const [breakers, setBreakers] = createSignal<Breakers>({ house: false, stars: true, dust: true, motion: true });
  const turn: Turn = { angle: 0, velocity: 0, target: 0 };
  const tracker = new VelocityTracker();
  const sheet = document.createElement("style");
  const depthSheet = document.createElement("style");
  let rig: HTMLDivElement | undefined;
  let hall: HTMLDivElement | undefined;
  let blackout: HTMLDivElement | undefined;
  let drag: { id: number; startX: number; startAngle: number; moved: boolean; corner: boolean } | null = null;
  let raf = 0;
  let last = 0;
  let separation = -1;
  let busy = false;
  let keyboard = props.start.kind === "key";

  const measure = () => {
    const mine = ROOT_CLASSES.filter((c) => sky.classList.contains(c));
    const transform = sky.style.transform;
    sky.classList.remove(...mine);
    sky.style.transform = "";
    const m = stageMetrics(window.innerWidth, window.innerHeight);
    const found = discoverLayers(sky, m);
    sky.classList.add(...mine);
    sky.style.transform = transform;
    depthSheet.textContent = depthRules(found);
    setMetrics(m);
    setLayers(found);
  };

  const apply = () => {
    const m = metrics();
    const p = pose(turn.angle, m);
    if (Math.abs(p.separation - separation) > 1e-4) {
      separation = p.separation;
      sky.style.setProperty("--bs-s", separation.toFixed(4));
    }
    sky.style.transform = skyTransform(turn.angle, p, m);
    sky.classList.toggle("bs-behind", Math.cos(turn.angle) < 0);
    rig?.style.setProperty("--bs-open", p.open.toFixed(4));
  };

  const inStage = (el: Element | null) => !!el && (!!rig?.contains(el) || !!hall?.contains(el));

  const report = (state: StageState) => {
    setSettledBack(state === "back");
    props.onState(state);
  };

  const settle = (quiet = false) => {
    turn.angle = turn.target = restAngle(turn.target);
    turn.velocity = 0;
    if (!facesBack(turn.angle)) {
      const active = document.activeElement as HTMLElement | null;
      if (active && (inStage(active) || active === props.corner)) {
        if (keyboard) props.corner.focus({ preventScroll: true });
        else active.blur();
      }
      props.onClose();
      return;
    }
    apply();
    if (!quiet) sound.knock();
    report("back");
    if (keyboard) hall?.querySelector<HTMLElement>("[data-testid=backstage-back-corner]")?.focus({ preventScroll: true });
  };

  const frame = (now: number) => {
    raf = 0;
    const dt = (now - last) / 1000;
    last = now;
    if (!drag) stepTurn(turn, dt);
    apply();
    if (!drag && isSettled(turn)) return settle();
    raf = requestAnimationFrame(frame);
  };

  const wake = () => {
    if (raf || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const cut = (swap: () => void) => {
    if (!blackout || busy) return;
    busy = true;
    blackout.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-in", fill: "forwards" }).finished.then(() => {
      swap();
      busy = false;
      blackout?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-out", fill: "forwards" });
    });
  };

  const onReset = () => facesBack(turn.target) && toggle();

  const toggle = () => {
    report("turning");
    const target = facesBack(turn.target) ? turn.target - Math.PI : turn.target + Math.PI;
    if (reduced) {
      cut(() => {
        turn.target = turn.angle = target;
        turn.velocity = 0;
        settle();
      });
      return;
    }
    turn.target = target;
    wake();
  };

  const beginDrag = (id: number, x: number, corner: boolean) => {
    drag = { id, startX: x, startAngle: turn.angle, moved: false, corner };
    tracker.reset();
    tracker.add(performance.now(), turn.angle);
  };

  const moveDrag = (x: number) => {
    if (!drag || reduced) return;
    if (!drag.moved && Math.abs(x - drag.startX) < DRAG_SLOP) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.startAngle = turn.angle;
      turn.velocity = 0;
      report("turning");
    }
    turn.angle = dragAngle(drag.startAngle, drag.startX, x, metrics().width);
    tracker.add(performance.now(), turn.angle);
    wake();
  };

  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      if (d.corner) toggle();
      return;
    }
    turn.velocity = tracker.velocity();
    turn.target = releaseTarget(turn.angle, turn.velocity);
    wake();
  };

  const onPointerDown = (e: PointerEvent) => {
    if (drag || e.button > 0) return;
    const target = e.target as Element;
    if (target.closest?.(".bs-control")) return;
    beginDrag(e.pointerId, e.clientX, false);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) moveDrag(e.clientX);
  };
  const onPointerUp = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) endDrag();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && facesBack(turn.target)) {
      keyboard = true;
      toggle();
      return;
    }
    const active = document.activeElement;
    if (e.key === "Enter" && active instanceof HTMLButtonElement && inStage(active)) {
      keyboard = true;
      active.click();
      return;
    }
    if (e.key !== "Tab" || !settledBack() || !rig || !hall) return;
    keyboard = true;
    const stops = [rig, hall].flatMap((el) => [...el.querySelectorAll<HTMLElement>("button:not([disabled])")]);
    if (!stops.length) return;
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const next = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
    e.preventDefault();
    stops[next].focus({ preventScroll: true });
  };

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!settledBack()) wake();
  };

  let resizeFrame = 0;
  const remeasure = () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      measure();
      apply();
    });
  };
  const observer = new MutationObserver(remeasure);
  const onSettled = (e: TransitionEvent) => {
    if (!(e.target as Element).closest(`.${OWN}`)) remeasure();
  };

  const setBreaker = (key: keyof Breakers) => {
    const next = { ...breakers(), [key]: !breakers()[key] };
    setBreakers(next);
    sky.classList.toggle("bs-house", next.house);
    sky.classList.toggle("bs-stars-off", !next.stars);
    sky.classList.toggle("bs-dust-off", !next.dust);
    sky.classList.toggle("bs-freeze", !next.motion);
    sound.breaker(next[key]);
  };

  sheet.textContent = css;
  document.head.append(sheet, depthSheet);
  measure();
  sky.classList.add("bs-turning");
  wings.classList.add("bs-wings");
  apply();

  onMount(() => {
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", remeasure);
    document.addEventListener("visibilitychange", onVisibility);
    observer.observe(sky, { childList: true });
    sky.addEventListener("transitionend", onSettled);
    addEventListener(RESET_EVENT, onReset);

    const start = props.start;
    if (start.kind === "arrive") {
      turn.angle = turn.target = Math.PI;
      settle(true);
    } else if (start.kind === "key" || start.released) toggle();
    else {
      beginDrag(start.id, start.startX, true);
      moveDrag(start.x);
    }
  });

  onCleanup(() => {
    cancelAnimationFrame(raf);
    cancelAnimationFrame(resizeFrame);
    observer.disconnect();
    sky.removeEventListener("transitionend", onSettled);
    removeEventListener(RESET_EVENT, onReset);
    window.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", remeasure);
    document.removeEventListener("visibilitychange", onVisibility);
    sound.close();
    sky.classList.remove(...ROOT_CLASSES);
    sky.style.removeProperty("transform");
    sky.style.removeProperty("--bs-s");
    if (hadStyle === null && !sky.getAttribute("style")) sky.removeAttribute("style");
    if (wingsClass === null) wings.removeAttribute("class");
    else wings.setAttribute("class", wingsClass);
    sheet.remove();
    depthSheet.remove();
  });

  return (
    <>
      <Portal mount={sky} ref={(el) => el.classList.add(OWN, "bs-portal")}>
        <div ref={rig} class="bs-rig" data-testid="backstage" data-state={settledBack() ? "back" : "turning"}>
          <Backstage
            layers={layers()}
            metrics={metrics()}
            breakers={breakers()}
            reduced={reduced}
            live={settledBack()}
            sound={sound}
            onBreaker={setBreaker}
            arrived={props.start.kind === "arrive" ? props.start.by : null}
            onDoor={() => {
              carryLock("/moon");
              navigate("/moon", { state: { handoff: still("stage-door") } });
            }}
          />
        </div>
      </Portal>
      <Portal
        mount={document.body}
        ref={(el) => {
          el.classList.add(OWN, "bs-hall-portal");
          hall = el;
        }}
      >
        <div class="bs-hall" classList={{ "bs-hall-lit": breakers().house }} />
        <BackCorner
          size={metrics().width > metrics().height ? 64 : 58}
          shown={settledBack()}
          onGrab={(e) => beginDrag(e.pointerId, e.clientX, true)}
          onBack={toggle}
        />
        <div ref={blackout} class="bs-blackout" />
      </Portal>
    </>
  );
};

export default Stage;
