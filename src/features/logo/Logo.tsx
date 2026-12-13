import { onCleanup, onMount, type Component } from "solid-js";
import { onTick, wakeStage } from "../../engine/physics2d/loop";
import { clearLooks } from "../../secrets/look";
import { RESET_EVENT } from "../../secrets/resetEvent";
import { palette } from "../../palette";
import { springStep } from "../space/physics";
import { tip, TIPS, upright, wind } from "./windup";
import { unlockLogo } from "./finds";

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

const SPARK_LIFE = 0.7;
const TAP_HOLD_S = 0.4;
const SETTLE = { omega: 9, zeta: 0.4 };
const COLORS = [palette.starlight, palette.starlight, palette.gold, palette.cream];

const Logo: Component = () => {
  let img!: HTMLImageElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let held = 0;
  let holding = false;
  let swallowClick = false;
  let angle = 0;
  let spin = 0;
  let turn = 0;
  let state: "still" | "winding" | "loose" = "still";
  let lifts = 0;
  let sparks: Spark[] = [];
  let canvas: HTMLCanvasElement | null = null;
  let owed = 0;
  let stop: (() => void) | null = null;

  const draw = () => {
    if (!sparks.length) {
      canvas?.remove();
      canvas = null;
      return;
    }
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "2001" });
      document.body.append(canvas);
    }
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(innerWidth * dpr)) {
      canvas.width = Math.round(innerWidth * dpr);
      canvas.height = Math.round(innerHeight * dpr);
    }
    const g = canvas.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const s of sparks) {
      const k = s.size * (s.life / SPARK_LIFE);
      g.fillStyle = s.color;
      g.beginPath();
      g.moveTo(s.x, s.y - k);
      g.lineTo(s.x + k * 0.3, s.y - k * 0.3);
      g.lineTo(s.x + k, s.y);
      g.lineTo(s.x + k * 0.3, s.y + k * 0.3);
      g.lineTo(s.x, s.y + k);
      g.lineTo(s.x - k * 0.3, s.y + k * 0.3);
      g.lineTo(s.x - k, s.y);
      g.lineTo(s.x - k * 0.3, s.y - k * 0.3);
      g.closePath();
      g.fill();
    }
  };

  const emit = (dt: number, rate: number) => {
    owed += rate * dt;
    if (owed < 1) return;
    const r = img.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const size = Math.max(r.width, r.height);
    for (; owed >= 1; owed--) {
      const p = tip(Math.floor(Math.random() * TIPS.length), angle, size);
      const fling = Math.min(spin, 30) * 22;
      const len = Math.hypot(p.x, p.y) || 1;
      sparks.push({
        x: cx + p.x,
        y: cy + p.y,
        vx: (-p.y / len) * fling + (p.x / len) * 120 * Math.random(),
        vy: (p.x / len) * fling + (p.y / len) * 120 * Math.random(),
        life: SPARK_LIFE * (0.6 + Math.random() * 0.4),
        size: 2 + Math.random() * 2.5,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      });
    }
  };

  const lift = () => {
    state = "loose";
    lifts++;
    const count = lifts === 1 ? 1 : 5;
    unlockLogo(count);
    if (calm) return dock();
    img.style.visibility = "hidden";
    void import("./fling").then(({ fling }) => fling({ socket: img, count, angle, spin, onDocked: dock }));
  };

  const dock = () => {
    state = "still";
    held = 0;
    angle = spin = turn = 0;
    img.style.visibility = "";
    img.style.rotate = "";
    img.style.translate = "";
    if (!calm) img.animate([{ scale: "1.35 0.7" }, { scale: "0.85 1.2" }, { scale: "1.06 0.95" }, { scale: "1" }], { duration: 520, easing: "ease-out" });
    wakeStage();
  };

  const tick = (dt: number) => {
    if (state === "loose") return false;
    if (holding) held += dt;
    const w = wind(held, lifts > 0);
    if (holding && w.lift) {
      lift();
      return sparks.length > 0;
    }
    if (holding && w.spin > 0) {
      state = "winding";
      spin += (w.spin - spin) * (1 - Math.exp(-dt * 3));
      angle += spin * dt;
    } else if (state === "winding") {
      spin *= Math.exp(-dt * 1.6);
      angle += spin * dt;
      if (spin < 2) {
        state = "still";
        turn = spin;
      }
    } else if (angle) {
      [angle, turn] = springStep(angle, turn, upright(angle), SETTLE, dt);
      if (Math.abs(angle - upright(angle)) < 0.002 && Math.abs(turn) < 0.05) angle = turn = 0;
    }
    if (!calm) {
      if (holding && w.sparks) emit(dt, w.sparks);
      for (const s of sparks) {
        s.life -= dt;
        const k = Math.exp(-2.5 * dt);
        s.vx *= k;
        s.vy = s.vy * k + 420 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      sparks = sparks.filter((s) => s.life > 0);
      draw();
      const a = holding ? w.rattle : 0;
      img.style.rotate = angle ? `${angle.toFixed(3)}rad` : "";
      img.style.translate = a ? `${((Math.random() - 0.5) * a * 2).toFixed(2)}px ${((Math.random() - 0.5) * a * 2).toFixed(2)}px` : "";
    }
    const busy = holding || state === "winding" || angle !== 0 || sparks.length > 0;
    if (!busy) stop = (stop?.(), null);
    return busy;
  };

  const start = () => {
    if (state === "loose") return;
    holding = true;
    stop ??= onTick(tick);
  };
  const end = () => {
    holding = false;
    if (state !== "loose") held = 0;
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    start();
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    swallowClick = held > TAP_HOLD_S || state === "loose";
    end();
  };

  onMount(() => {
    const reset = () => {
      end();
      sparks = [];
      draw();
    };
    addEventListener(RESET_EVENT, reset);
    onCleanup(() => {
      removeEventListener(RESET_EVENT, reset);
      stop?.();
      sparks = [];
      draw();
    });
  });

  return (
    <a
      href="/"
      rel="external"
      aria-label="home"
      data-wind=""
      onClick={(e) => {
        if (swallowClick) {
          swallowClick = false;
          e.preventDefault();
          return;
        }
        clearLooks();
      }}
      onPointerEnter={(e) => e.pointerType === "mouse" && start()}
      onPointerLeave={(e) => e.pointerType === "mouse" && end()}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => holding && e.preventDefault()}
      style={{ "-webkit-touch-callout": "none", "touch-action": "none" }}
      class="relative h-[60%] w-10 sm:w-12 shrink-0 z-[2000] transition-transform duration-300 ease-spring hover:-rotate-6 hover:scale-110 motion-reduce:transition-none"
    >
      <img
        ref={img}
        src="/images/whiteLogo.svg"
        alt="logo"
        class="h-full w-full object-cover select-none drop-shadow-[0_2px_8px_rgba(0,0,0,.45)]"
        draggable="false"
      />
    </a>
  );
};

export default Logo;
