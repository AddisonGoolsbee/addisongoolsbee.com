import { createEffect, createMemo, createSignal, onCleanup, onMount, type Component } from "solid-js";
import { RESET_EVENT } from "../../secrets/resetEvent";
import { STAGE } from "../../engine/physics2d/layers";
import { joinStage, onTick } from "../../engine/physics2d/loop";
import type { Stage } from "../../engine/physics2d/stage";
import { blurbType, changelogVisible, partyModeActive } from "../../utils/state";
import { freeFor, holdTakeover } from "../../utils/takeover";
import { lettersOpen } from "../neighbor";
import { placeCord, type Box } from "./layout";
import { H, Rope } from "./rope";
import type { Collapse, Gravity } from "./types";

type Phase = "idle" | "loading" | "falling" | "down" | "rising";

const GOLD = ["#ffe58f", "#ffcf3f", "#f0b81d", "#b98a00"];
const TEAL = ["#a7f3e4", "#5fd3c1", "#2a9d8f", "#115e59"];
const FLOAT_GAP = 52;
const BEAD = 11;
const KICK = 6;

const toBox = (el: Element | null): Box | null => {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
};

function spot() {
  const card = toBox(document.querySelector('[data-testid="blurb"]'));
  const logo = toBox(document.querySelector('img[alt="logo"]'));
  const row = document.querySelector("[data-nav]")?.getBoundingClientRect();
  const nav = row && { left: row.left, top: row.top, width: row.width, height: row.height };
  return card && logo && nav ? placeCord(logo, nav, card) : null;
}

const smooth = (r: Rope) => {
  let d = `M${r.x[0].toFixed(1)} ${r.y[0].toFixed(1)}`;
  for (let i = 1; i < r.n; i++) {
    const mx = (r.x[i] + r.x[i + 1]) / 2;
    const my = (r.y[i] + r.y[i + 1]) / 2;
    d += `Q${r.x[i].toFixed(1)} ${r.y[i].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  return d + `L${r.x[r.n].toFixed(1)} ${r.y[r.n].toFixed(1)}`;
};

interface Strand {
  rope: Rope;
  path: SVGPathElement;
  twist: SVGPathElement;
  hit: SVGPathElement;
  cap: SVGCircleElement;
  bead: SVGGElement;
  glow: SVGCircleElement;
  button: HTMLButtonElement;
  pop: number;
}

const Bead = (props: { shades: string[]; ref: (g: SVGGElement) => void; glow: (c: SVGCircleElement) => void }) => (
  <g ref={props.ref}>
    <circle ref={props.glow} cx="0" cy="14" r="17" fill={props.shades[1]} opacity="0" />
    <circle cx="0" cy="1.5" r="2.6" fill="#e8edff" />
    <polygon points="0,3.5 -8,12 0,13.5" fill={props.shades[0]} />
    <polygon points="0,3.5 8,12 0,13.5" fill={props.shades[1]} />
    <polygon points="-8,12 0,27 0,13.5" fill={props.shades[2]} />
    <polygon points="8,12 0,27 0,13.5" fill={props.shades[3]} />
    <polygon points="-1.2,6 -5.2,11 -1.2,12" fill="#fff" opacity="0.6" />
  </g>
);

const Cord: Component = () => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = window.innerWidth < 640;
  const [phase, setPhase] = createSignal<Phase>("idle");
  const [gravity, setGravity] = createSignal<Gravity>("down");
  const [placed, setPlaced] = createSignal(false);
  const available = () => !partyModeActive() && !changelogVisible() && blurbType() === "default" && freeFor("collapse");
  const loose = () => phase() === "falling" || phase() === "down";
  const mainShown = () => available() || phase() !== "idle";
  holdTakeover("collapse", createMemo(() => phase() !== "idle"));

  const main = {} as Strand;
  const float = {} as Strand;
  let collapse: Collapse | null = null;
  let disposed = false;
  let drag: { strand: Strand; id: number } | null = null;
  let auto: { strand: Strand; t: number; x: number; y: number; fired: boolean } | null = null;
  let pointer = { x: 0, y: 0, t: 0 };

  const begin = async () => {
    setPhase("loading");
    const mod = await (calm ? import("./calm") : import("./physics"));
    if (disposed || phase() !== "loading") return;
    if (!available()) {
      setPhase("idle");
      return;
    }
    const made = await mod.createCollapse({ onGravity: setGravity });
    if (disposed || phase() !== "loading") {
      made.destroy();
      return;
    }
    collapse = made;
    setPhase("falling");
    const c = collapse;
    await c.fall();
    if (collapse === c && phase() === "falling") setPhase("down");
  };

  const rebuild = async () => {
    const c = collapse;
    if (!c) return;
    setPhase("rising");
    await c.rise();
    if (collapse !== c) return;
    collapse = null;
    setGravity("down");
    setPhase("idle");
  };

  const onReset = () => loose() && void rebuild();

  const tugMain = () => {
    if (phase() === "idle" && available()) void begin();
    else if (loose()) void rebuild();
  };

  const tugFloat = () => {
    if (phase() === "down" || phase() === "falling") collapse?.float?.();
  };

  createEffect(() => {
    if (!available() && loose()) void rebuild();
  });

  const startDrag = (strand: Strand, e: PointerEvent, handle: boolean) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const index = handle ? strand.rope.n : strand.rope.nearest(e.clientX, e.clientY).index;
    strand.rope.grab(index, e.clientX, e.clientY);
    drag = { strand, id: e.pointerId };
    auto = null;
  };

  const moveDrag = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) drag.strand.rope.moveHold(e.clientX, e.clientY);
  };

  const endDrag = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return;
    const s = drag.strand;
    drag = null;
    if (s.rope.step(1 / 60)) fire(s);
    s.rope.release();
    collapse?.tilt?.();
  };

  const keyPull = (strand: Strand, e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    const tip = strand.rope.tip();
    strand.rope.grab(strand.rope.n, tip.x, tip.y);
    auto = { strand, t: 0, x: tip.x, y: tip.y, fired: false };
  };

  const onBrush = (e: PointerEvent) => {
    const dt = Math.max((e.timeStamp - pointer.t) / 1000, 1 / 240);
    const vx = (e.clientX - pointer.x) / dt;
    const vy = (e.clientY - pointer.y) / dt;
    const fresh = e.timeStamp - pointer.t < 120;
    pointer = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    if (!fresh || !placed()) return;
    for (const [s] of strands) if (drag?.strand !== s) s.rope.brush(e.clientX, e.clientY, vx, vy);
  };

  const bead = (r: Rope) => {
    const tip = r.tip();
    return { x: tip.x - Math.sin(tip.angle) * 14, y: tip.y + Math.cos(tip.angle) * 14 };
  };

  const drawn = new WeakMap<Strand, string>();
  const render = (s: Strand, dt: number) => {
    const r = s.rope;
    if (r.liftTarget > 0 && r.lift > r.liftTarget - 1 && drawn.get(s) === "away") return;
    const d = smooth(r);
    const tip = r.tip();
    s.pop = Math.max(0, s.pop - dt * 3.5);
    const tension = Math.min(1, r.tension);
    const scale = 1 + tension * 0.18 + Math.sin(s.pop * Math.PI) * 0.45;
    const pose = `translate(${tip.x.toFixed(1)} ${tip.y.toFixed(1)}) rotate(${((tip.angle * 180) / Math.PI).toFixed(1)}) scale(${scale.toFixed(3)})`;
    const glow = (tension * 0.45 + s.pop * 0.5).toFixed(2);
    const b = bead(r);
    const button = `translate(${(b.x - 22).toFixed(1)}px, ${(b.y - 22).toFixed(1)}px)`;
    const cx = r.x[0].toFixed(1);
    const cy = r.y[0].toFixed(1);
    const key = r.liftTarget > 0 && r.lift > r.liftTarget - 1 ? "away" : `${d}|${pose}|${glow}|${button}|${cx}|${cy}`;
    if (drawn.get(s) === key) return;
    drawn.set(s, key);
    s.path.setAttribute("d", d);
    s.twist.setAttribute("d", d);
    s.hit.setAttribute("d", d);
    s.bead.setAttribute("transform", pose);
    s.glow.setAttribute("opacity", glow);
    s.button.style.transform = button;
    s.cap.setAttribute("cx", cx);
    s.cap.setAttribute("cy", cy);
  };

  let sinceMeasure = Infinity;
  let shownAt = 0;
  let target = { x: 0, length: 0 };

  const tick = (frameDt: number) => {
    const dt = Math.min(frameDt, 0.05);
    const now = performance.now();

    sinceMeasure += dt;
    if (sinceMeasure > 0.4) {
      sinceMeasure = 0;
      const at = spot();
      if (at && (!placed() || mainShown())) target = at;
      if (at && !placed()) {
        main.rope.moveAnchor(at.x);
        float.rope.moveAnchor(at.x - FLOAT_GAP);
        shownAt = now + 900;
        setPlaced(true);
      }
    }
    if (placed()) {
      const k = 1 - Math.exp(-dt * 6);
      main.rope.moveAnchor(main.rope.anchorX + (target.x - main.rope.anchorX) * k);
      float.rope.moveAnchor(main.rope.anchorX - FLOAT_GAP);
      main.rope.length += (target.length - main.rope.length) * k;
      float.rope.length = Math.max(26, main.rope.length * 0.55);
    }

    const hidden = (r: Rope) => r.length + 60;
    const mail = lettersOpen();
    main.rope.liftTarget = placed() && now > shownAt && !mail && mainShown() ? 0 : hidden(main.rope);
    float.rope.liftTarget = !calm && !mail && loose() ? 0 : hidden(float.rope);

    for (const [s] of strands) {
      if (auto?.strand === s) {
        auto.t += dt;
        const k = Math.min(1, auto.t / 0.28);
        s.rope.moveHold(auto.x, auto.y + (1 - (1 - k) ** 3) * s.rope.maxSlack * 1.7);
        if (k >= 1) {
          s.rope.release();
          if (!auto.fired) fire(s);
          auto = null;
        }
      }
      if (s.rope.step(dt)) {
        if (auto?.strand === s) auto.fired = true;
        fire(s);
      }
      render(s, dt);
    }
    return true;
  };

  const swing = (stage: Stage) => {
    const { Bodies, Body } = stage.matter;
    const beads = strands.map(([s]) => {
      const at = bead(s.rope);
      const body = Bodies.circle(at.x, at.y, BEAD, { frictionAir: 0, density: 0.002, restitution: 0.3 });
      const handle = stage.add(body, { owner: "cord", layer: "cord", collides: ["piece", "card", "planet", "moon", "particle"], gravityScale: 0 });
      return { s, body, handle, vx: 0, vy: 0 };
    });
    const offStep = stage.onStep(() => {
      const g = stage.gravity;
      for (const b of beads) {
        const r = b.s.rope;
        r.pull = { x: g.x / STAGE.gravity, y: g.y / STAGE.gravity };
        const v = stage.speed(b.body);
        const dx = v.x - b.vx;
        const dy = v.y - b.vy;
        if (Math.hypot(dx, dy) > KICK) r.kick(dx, dy);
        const at = bead(r);
        b.vx = (r.x[r.n] - r.px[r.n]) / H;
        b.vy = (r.y[r.n] - r.py[r.n]) / H;
        Body.setPosition(b.body, at);
        stage.velocity(b.body, b.vx, b.vy);
      }
    });
    return () => {
      offStep();
      for (const b of beads) {
        b.s.rope.pull = { x: 0, y: 1 };
        stage.remove(b.handle);
      }
    };
  };

  const onPrint = () => {
    collapse?.destroy();
    collapse = null;
    setGravity("down");
    setPhase("idle");
  };

  const strands: [Strand, () => void][] = calm ? [[main, tugMain]] : [[main, tugMain], [float, tugFloat]];

  const fire = (s: Strand) => {
    s.pop = 1;
    navigator.vibrate?.(12);
    strands.find(([t]) => t === s)![1]();
  };

  onMount(() => {
    const cfg = (length: number, threshold: number, maxSlack: number, segments: number) =>
      ({ length, threshold, maxSlack, segments, breeze: calm ? 0.05 : 1 }) as const;
    main.rope = new Rope(cfg(60, phone ? 36 : 44, phone ? 76 : 96, 12), -200);
    float.rope = new Rope(cfg(34, 28, 62, 7), -200);
    for (const s of [main, float]) {
      s.rope.lift = s.rope.liftTarget = s.rope.length + 60;
      s.pop = 0;
    }
    addEventListener("pointermove", onBrush, { passive: true });
    addEventListener("beforeprint", onPrint);
    addEventListener(RESET_EVENT, onReset);
    const offTick = onTick(tick);
    const leaveStage = joinStage(swing);
    onCleanup(() => {
      offTick();
      leaveStage();
    });
  });

  onCleanup(() => {
    disposed = true;
    removeEventListener("pointermove", onBrush);
    removeEventListener("beforeprint", onPrint);
    removeEventListener(RESET_EVENT, onReset);
    collapse?.destroy();
    collapse = null;
  });

  const strand = (s: Strand, shades: string[], label: string, testId: string, onTug: () => void, shown: () => boolean) => (
    <>
      <svg class="absolute left-0 top-0 overflow-visible pointer-events-none" width="1" height="1" aria-hidden="true">
        <circle ref={(el) => (s.cap = el)} r="4.5" fill={shades[1]} stroke={shades[3]} stroke-width="1.2" />
        <path ref={(el) => (s.path = el)} fill="none" stroke="#e8edff" stroke-opacity="0.85" stroke-width="1.8" stroke-linecap="round" />
        <path
          ref={(el) => (s.twist = el)}
          fill="none"
          stroke="#05070f"
          stroke-opacity="0.35"
          stroke-width="1.8"
          stroke-dasharray="1.4 2.6"
        />
        <path
          ref={(el) => (s.hit = el)}
          fill="none"
          stroke="transparent"
          stroke-width="22"
          class="pointer-events-auto touch-none cursor-grab"
          onPointerDown={(e) => startDrag(s, e, false)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
        <Bead shades={shades} ref={(g) => (s.bead = g)} glow={(c) => (s.glow = c)} />
      </svg>
      <button
        ref={(el) => (s.button = el)}
        data-testid={testId}
        aria-label={label}
        class="group absolute left-0 top-0 w-11 h-11 rounded-full pointer-events-auto touch-none cursor-grab outline-none focus-visible:ring-2 focus-visible:ring-gold"
        classList={{ invisible: !shown() }}
        onPointerDown={(e) => startDrag(s, e, true)}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={(e) => keyPull(s, e)}
        onClick={(e) => e.detail === 0 && onTug()}
      >
        <span
          class="absolute left-11 top-2.5 whitespace-nowrap px-2.5 pt-[2px] pb-[3px] rounded-full font-display font-medium text-xs text-ink bg-gold opacity-0 transition-opacity duration-150 pointer-events-none [@media(hover:hover)]:group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {label}
        </span>
      </button>
    </>
  );

  return (
    <div
      data-collapse="cord"
      data-state={phase()}
      data-available={String(available())}
      data-gravity={gravity()}
      class="fixed left-0 top-0 z-[2600] pointer-events-none select-none"
    >
      {!calm && strand(float, TEAL, "gravity", "collapse-float", tugFloat, loose)}
      {strand(main, GOLD, "cord", "collapse-cord", tugMain, mainShown)}
    </div>
  );
};

export default Cord;
