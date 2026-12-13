import { acquireStage, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import type { Layer, MBody } from "../../engine/physics2d/stage";
import { springStep } from "../space/physics";
import { fan, upright } from "./windup";

export const OWNER = "logo";
const HITS: Layer[] = ["wall", "piece", "card", "planet", "moon", "cord", "particle"];
const LOOSE_S = 4.5;
const STAGGER_S = 0.35;
const HOME = { omega: 9, zeta: 1 };
const TURN = { omega: 10, zeta: 0.45 };

interface Star {
  el: HTMLElement;
  size: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  va: number;
  body: MBody | null;
  docked: boolean;
}

export async function fling(opts: { socket: HTMLImageElement; count: number; angle: number; spin: number; onDocked: () => void }) {
  const stage = await acquireStage(OWNER);
  const { Bodies, Body } = stage.matter;
  const r = opts.socket.getBoundingClientRect();
  const home = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  const full = Math.max(r.width, r.height);
  const size = opts.count === 1 ? full : full * 0.62;
  const speed = Math.max(1500, Math.min(innerWidth, innerHeight) * 2.1) * (opts.count === 1 ? 1 : 0.8);
  const stars: Star[] = fan(opts.count, home, innerWidth, innerHeight).map((aim) => {
    const el = document.createElement("div");
    el.dataset.loose = "";
    el.setAttribute("aria-hidden", "true");
    Object.assign(el.style, { position: "fixed", left: "0", top: "0", width: `${size}px`, height: `${size}px`, zIndex: "2100", pointerEvents: "none", willChange: "transform" });
    const img = opts.socket.cloneNode() as HTMLImageElement;
    img.removeAttribute("alt");
    img.removeAttribute("style");
    el.append(img);
    document.body.append(el);
    const body = Bodies.polygon(home.x, home.y, 5, size * 0.42, { restitution: 0.92, friction: 0.01, frictionAir: 0.004, density: 0.003 });
    stage.add(body, { owner: OWNER, layer: "piece", collides: HITS, gravityScale: 0 });
    Body.setAngle(body, opts.angle);
    stage.velocity(body, Math.cos(aim) * speed, Math.sin(aim) * speed);
    Body.setAngularVelocity(body, opts.spin / 60);
    return { el, size, x: home.x, y: home.y, vx: 0, vy: 0, angle: opts.angle, va: 0, body, docked: false };
  });

  let t = 0;
  const offStep = stage.onStep(() => {
    for (const s of stars) {
      const b = s.body;
      if (!b) continue;
      const v = stage.speed(b);
      if (b.position.y < s.size / 2 && v.y < 0) stage.velocity(b, v.x, -v.y * 0.92);
    }
  });

  const recall = (s: Star) => {
    const b = s.body!;
    const v = stage.speed(b);
    Object.assign(s, { x: b.position.x, y: b.position.y, vx: v.x, vy: v.y, angle: b.angle, va: b.angularVelocity * 60, body: null });
    stage.remove(stage.owned(OWNER).find((h) => h.body === b)!);
  };

  return new Promise<void>((done) => {
    const offFrame = stage.onFrame((_alpha, dt) => {
      t += dt;
      stars.forEach((s, i) => {
        if (s.docked) return;
        if (s.body && t > LOOSE_S + i * STAGGER_S) recall(s);
        if (s.body) {
          s.x = s.body.position.x;
          s.y = s.body.position.y;
          s.angle = s.body.angle;
        } else {
          [s.x, s.vx] = springStep(s.x, s.vx, home.x, HOME, dt);
          [s.y, s.vy] = springStep(s.y, s.vy, home.y, HOME, dt);
          [s.angle, s.va] = springStep(s.angle, s.va, upright(s.angle), TURN, dt);
          if (Math.hypot(s.x - home.x, s.y - home.y) < 1.5 && Math.hypot(s.vx, s.vy) < 30) {
            s.docked = true;
            s.el.remove();
            if (stars.every((x) => x.docked)) {
              offFrame();
              offStep();
              stage.removeOwner(OWNER);
              releaseStage(OWNER);
              opts.onDocked();
              done();
            }
            return;
          }
        }
        s.el.style.transform = `translate(${(s.x - s.size / 2).toFixed(1)}px, ${(s.y - s.size / 2).toFixed(1)}px) rotate(${s.angle.toFixed(3)}rad)`;
      });
      return true;
    });
    wakeStage();
  });
}
