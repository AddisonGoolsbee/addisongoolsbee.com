import type { ArcadeMount } from "../../types";
import { createSound, type Sound } from "./audio";
import { CATCH_TIME, Climb, score, terrain, type ClimbEvent, type Saved } from "./climb";
import { createInput } from "./input";
import { C, type RGB } from "./look";
import { CAMPS, SECTIONS, SPARKS } from "./mountain";
import { createRenderer, VIEW, type Camera, type Particle } from "./render";
import { charge, footX, footY, gripLeft, STEP } from "./rig";
import type { Shape } from "./terrain";
import { installProbe } from "./probe";

const RUN = "arcade:hopspire:run";
const TIME = "arcade:hopspire:time";
const MUTED = "arcade:hopspire:muted";
const SUMMIT_VIEW = 300;
const ICONS = {
  sound: '<path d="M3.5 8v4h3l4 3.5v-11L6.5 8h-3ZM13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10" />',
  muted: '<path d="M3.5 8v4h3l4 3.5v-11L6.5 8h-3ZM13.5 8l4 4M17.5 8l-4 4" />',
  restart: '<path d="M4 10a6 6 0 1 0 2-4.5M4 3.5V6h2.5" />',
};
const TOOL = "press grid h-9 w-9 place-items-center rounded-full bg-white/10 text-starlight hover:bg-white/20 transition-colors";
const icon = (name: keyof typeof ICONS) =>
  `<svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

export const clock = (t: number) => {
  const s = Math.floor(t);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

function load(): Saved | null {
  const raw = localStorage.getItem(RUN);
  if (!raw) return null;
  const saved = JSON.parse(raw) as Saved;
  return saved.v === 2 ? saved : null;
}

const mount: ArcadeMount = (root, host) => {
  const el = document.createElement("div");
  el.dataset.testid = "hopspire";
  el.className = "absolute inset-0 overflow-hidden select-none font-display text-starlight";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "A rider on a pogo stick at the foot of a tall mountain");
  const hud = document.createElement("div");
  hud.className = "pointer-events-none absolute left-[3%] top-[3%] leading-none drop-shadow";
  hud.innerHTML = `<p data-role="height" class="font-bold"></p><p data-role="best" class="mt-1 opacity-70"></p><p data-role="drop" class="mt-1 font-bold text-berry transition-opacity duration-700"></p>`;
  const clockEl = document.createElement("p");
  clockEl.className = "pointer-events-none absolute right-[3%] top-[3.5%] font-bold tabular-nums opacity-80 drop-shadow";
  const tools = document.createElement("div");
  tools.className = "absolute bottom-[3%] right-[3%] flex gap-2";
  tools.style.transformOrigin = "100% 100%";
  tools.innerHTML = `<button data-testid="hopspire-restart" aria-label="Start over" class="${TOOL}">${icon("restart")}</button><button data-testid="hopspire-mute" class="${TOOL}"></button>`;
  const [restartButton, muteButton] = tools.querySelectorAll("button");
  const card = document.createElement("div");
  card.className =
    "paper pointer-events-none absolute left-1/2 top-[8%] w-[min(80%,22rem)] -translate-x-1/2 rounded-3xl px-6 py-4 text-center text-ink shadow-float transition-[transform,opacity] duration-700 ease-spring";
  card.innerHTML = `<p class="text-2xl font-bold text-gold-deep">Summit</p><p data-role="time" class="mt-1 text-5xl font-bold leading-none"></p><p data-role="stats" class="mt-2 font-sans text-sm text-muted"></p>`;
  const pads = document.createElement("div");
  pads.className = "pointer-events-none absolute inset-0";
  pads.innerHTML = `<div data-role="tilt" class="absolute bottom-[5%] left-[5%] h-[11%] w-[34%] rounded-full border border-white/15 bg-white/[0.04]"><div data-role="knob" class="absolute top-1/2 h-[80%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full bg-lagoon/50"></div></div><div data-role="spring" class="absolute bottom-[5%] right-[5%] aspect-square h-[20%] rounded-full border border-white/15 bg-white/[0.04] transition-transform duration-150 ease-spring"><div data-role="fill" class="absolute inset-[14%] rounded-full bg-gold/50"></div></div>`;
  el.append(canvas, hud);
  if (host.touch) {
    el.append(pads);
    tools.className = "absolute right-[3%] top-[12%] flex gap-2";
    tools.style.transformOrigin = "100% 0";
  }
  el.append(clockEl, tools, card);
  root.append(el);
  const field = (box: HTMLElement, name: string) => box.querySelector<HTMLElement>(`[data-role=${name}]`)!;

  let muted = localStorage.getItem(MUTED) === "1";
  let sound: Sound | null = null;
  const unlock = () => {
    sound ??= createSound(muted);
    sound.resume();
  };
  const render = createRenderer(canvas, terrain);
  const input = createInput(el, host.touch, unlock);
  let climb = new Climb(load());
  let cam: Camera = { x: climb.rig.x, y: climb.rig.y + 1.2, width: VIEW };
  let particles: Particle[] = [];
  const drumPulse = new Map<Shape, number>();
  let summitAt = climb.done ? -1 : 0;
  let bellRing = 0;
  let clockTime = 0;
  let acc = 0;
  let last = 0;
  let raf = 0;
  let paused = false;
  let armed = 0;
  let dropShown = 0;
  let saveAt = 0;
  let ui = 1;
  let wasHold = false;
  let campFlash = 0;
  let shake = 0;

  const paintMute = () => {
    muteButton.innerHTML = icon(muted ? "muted" : "sound");
    muteButton.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    muteButton.setAttribute("aria-pressed", String(muted));
  };

  const persist = () => localStorage.setItem(RUN, JSON.stringify(climb.save()));
  const bestTime = () => {
    const v = localStorage.getItem(TIME);
    return v === null ? null : Number(v);
  };

  const showCard = (on: boolean) => {
    card.style.opacity = on ? "1" : "0";
    card.style.transform = `translateX(-50%) scale(${on ? 1 : 0.85})`;
    card.style.visibility = on ? "visible" : "hidden";
    if (!on) return;
    field(card, "time").textContent = clock(climb.time);
    const best = bestTime();
    const falls = climb.falls.reduce((a, b) => a + b, 0);
    field(card, "stats").textContent = `${falls} ${falls === 1 ? "fall" : "falls"} · ${Math.round(climb.fallen)} m fallen · ${climb.sparks.size} of ${SPARKS.length} sparks${best !== null ? ` · best ${clock(best)}` : ""}`;
  };

  const resize = () => {
    const width = root.clientWidth;
    const height = root.clientHeight;
    ui = Math.max(0.6, Math.min(1.6, width / 600));
    field(hud, "height").style.fontSize = `${30 * ui}px`;
    field(hud, "best").style.fontSize = `${13 * ui}px`;
    field(hud, "drop").style.fontSize = `${16 * ui}px`;
    clockEl.style.fontSize = `${16 * ui}px`;
    tools.style.transform = `scale(${Math.min(1, ui * 1.1)})`;
    card.style.fontSize = `${Math.max(11, 16 * ui)}px`;
    render.resize(width, height, Math.min(window.devicePixelRatio, 2));
  };
  const ro = new ResizeObserver(() => {
    resize();
    draw();
  });
  ro.observe(root);

  const burst = (x: number, y: number, n: number, color: RGB, speed: number, size = 0.08) => {
    const count = host.reducedMotion ? Math.ceil(n / 2) : n;
    for (let i = 0; i < count; i++) {
      const a = Math.PI * (0.15 + 0.7 * (i / Math.max(1, count - 1))) + (Math.random() - 0.5) * 0.4;
      const v = speed * (0.4 + Math.random() * 0.8);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, max: 0.5, size, color });
    }
  };

  const drumAt = (x: number, y: number) =>
    terrain.shapes.find((s) => s.mat === "drum" && s.points.some(([px, py]) => Math.abs(px - x) < 3.2 && Math.abs(py - y) < 1));

  const handle = (events: ClimbEvent[]) => {
    for (const e of events) {
      if (e.kind === "hop") {
        sound?.hop(e.speed, e.mat, e.charged);
        sound?.charge(null);
        burst(e.x, e.y, e.charged ? 7 : 3, e.mat === "ice" ? C.crystal : e.mat === "drum" ? C.berry : C.seafoam, 1 + e.speed * 0.25);
        if (e.mat === "drum") {
          const d = drumAt(e.x, e.y);
          if (d) drumPulse.set(d, 1);
        }
      } else if (e.kind === "plant") {
        sound?.plant(e.speed, e.mat);
        burst(e.x, e.y, 3, C.seafoam, 1.2, 0.06);
      } else if (e.kind === "bonk") {
        sound?.bonk(e.speed, e.mat);
        burst(climb.rig.x, climb.rig.y + 0.6, 4, C.gold, 2.5, 0.06);
      } else if (e.kind === "slip") sound?.slip();
      else if (e.kind === "spark") {
        sound?.spark();
        burst(climb.rig.x, climb.rig.y, 10, C.gold, 3, 0.07);
      }
      else if (e.kind === "camp") {
        sound?.camp();
        campFlash = 1;
        burst(climb.rig.fx, climb.rig.fy + 1.4, 14, C.gold, 3.5, 0.09);
        field(hud, "drop").textContent = "lantern lit";
        field(hud, "drop").style.color = "var(--c-gold)";
        dropShown = 1.6;
      } else if (e.kind === "catch") {
        sound?.catch();
        shake = host.reducedMotion ? 0 : 0.5;
        burst(climb.rig.x, climb.rig.y, 12, C.seafoam, 3, 0.08);
        field(hud, "drop").textContent = e.drop >= 1 ? `caught · −${Math.round(e.drop)} m` : "caught";
        field(hud, "drop").style.color = "";
        dropShown = 2.2;
      } else if (e.kind === "caught") {
        sound?.plant(4, "rock");
        burst(climb.rig.x, climb.rig.y - 1, 8, C.seafoam, 2, 0.07);
      } else if (e.kind === "fall") {
        sound?.thud(e.drop);
        if (e.drop >= 8) {
          field(hud, "drop").textContent = `−${Math.round(e.drop)} m`;
          field(hud, "drop").style.color = "";
          dropShown = 2.2;
        }
      } else if (e.kind === "summit") {
        summitAt = performance.now();
        bellRing = 1;
        sound?.bell();
        burst(climb.rig.x, climb.rig.y + 1, 18, C.gold, 5, 0.12);
        const best = bestTime();
        if (best === null || e.time < best) localStorage.setItem(TIME, String(e.time));
        host.submit(score(climb));
        persist();
        showCard(true);
      }
    }
  };

  const sync = () => {
    const r = climb.rig;
    const data: Record<string, string> = {
      state: climb.done ? "summit" : climb.started ? "climbing" : "ready",
      mode: r.mode,
      height: footY(r).toFixed(1),
      x: footX(r).toFixed(1),
      peak: String(score(climb)),
      section: SECTIONS[climb.section].id,
      falls: String(climb.falls.reduce((a, b) => a + b, 0)),
      time: climb.time.toFixed(2),
      sparks: String(climb.sparks.size),
      aim: r.a.toFixed(2),
      camp: String(climb.camp),
      caught: climb.catching ? "1" : "0",
      paused: String(paused),
    };
    for (const [k, v] of Object.entries(data)) if (el.dataset[k] !== v) el.dataset[k] = v;
    const hText = `${Math.floor(climb.height)} m`;
    const heightEl = field(hud, "height");
    if (heightEl.textContent !== hText) heightEl.textContent = hText;
    const best = Math.max(host.best(), score(climb));
    const lit = climb.camp ? `${climb.camp} of ${CAMPS.length - 1} lanterns` : "";
    const bText = [best > 0 ? `best ${best} m` : "", lit].filter(Boolean).join(" · ");
    const bestEl = field(hud, "best");
    if (bestEl.textContent !== bText) bestEl.textContent = bText;
    const cText = climb.started ? clock(climb.time) : "";
    if (clockEl.textContent !== cText) clockEl.textContent = cText;
    field(hud, "drop").style.opacity = dropShown > 0 ? "1" : "0";
    if (host.touch) {
      field(pads, "knob").style.left = `${50 + (r.a / 1.75) * 45}%`;
      const c = r.mode === "planted" ? charge(r.hold) : 0;
      field(pads, "fill").style.transform = `scale(${0.3 + c * 0.7})`;
      field(pads, "spring").style.transform = `scale(${input.touching.includes("hold") ? 0.92 : 1})`;
    }
  };

  const draw = () => {
    render.draw({
      rig: climb.rig,
      cam,
      time: clockTime,
      particles,
      trail: summitAt ? climb.trail : null,
      trailShow: summitAt > 0 ? Math.min(1, (performance.now() - summitAt) / 3500) : summitAt < 0 ? 1 : 0,
      bellRing,
      calm: host.reducedMotion,
      drumPulse,
      sparks: climb.sparks,
      camp: climb.camp,
      campFlash,
      carried: climb.catching ? climb.catching.t / CATCH_TIME : null,
    });
  };

  const follow = (dt: number) => {
    const r = climb.rig;
    const viewing = summitAt !== 0;
    const tw = viewing ? SUMMIT_VIEW : VIEW;
    const tx = viewing ? 0 : r.x;
    const ty = viewing ? 100 : r.y + (r.mode === "planted" ? 2 : r.vy < -8 ? -1 : 1.2);
    const k = 1 - Math.exp(-dt * (viewing ? 1.4 : r.vy < -10 ? 7 : 5));
    cam = { x: cam.x + (tx - cam.x) * k, y: cam.y + (ty - cam.y) * k, width: cam.width + (tw - cam.width) * (1 - Math.exp(-dt * (viewing ? 1.1 : 3))) };
  };

  const advance = (steps: number, read: () => { aim: number; hold: boolean }) => {
    const all: ClimbEvent[] = [];
    for (let i = 0; i < steps; i++) {
      climb.tick(read());
      const events = climb.drain();
      handle(events);
      all.push(...events);
    }
    return all;
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    clockTime += dt;
    if (paused) return;
    const inp = input.read(dt);
    if (summitAt !== 0 && inp.hold && !wasHold && (summitAt < 0 || now - summitAt > 2500)) {
      summitAt = 0;
      showCard(false);
    }
    wasHold = inp.hold;
    acc += dt;
    const steps = Math.floor(acc / STEP);
    acc -= steps * STEP;
    advance(steps, () => inp);
    const r = climb.rig;
    sound?.fall(r.mode === "air" ? -r.vy : 0);
    sound?.charge(r.mode === "planted" ? charge(r.hold) : null);
    const grip = gripLeft(r);
    if (grip !== null && grip < 0.5 && Math.random() < dt * 40 * (1 - grip / 0.5)) burst(r.fx, r.fy, 1, C.muted, 0.8, 0.05);
    for (const p of particles) {
      p.life -= dt;
      p.vy -= 9 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    particles = particles.filter((p) => p.life > 0);
    for (const [s, v] of drumPulse) {
      const next = v - dt * 3;
      if (next <= 0) drumPulse.delete(s);
      else drumPulse.set(s, next);
    }
    bellRing = Math.max(0, bellRing - dt * 0.25);
    campFlash = Math.max(0, campFlash - dt * 1.2);
    shake = Math.max(0, shake - dt * 2);
    dropShown -= dt;
    if (armed && now > armed) {
      armed = 0;
      restartButton.classList.remove("!bg-berry");
    }
    follow(dt);
    if (shake > 0) cam = { ...cam, x: cam.x + (Math.random() - 0.5) * shake, y: cam.y + (Math.random() - 0.5) * shake };
    draw();
    sync();
    if (now > saveAt) {
      saveAt = now + 4000;
      persist();
    }
  };

  const restart = () => {
    host.submit(score(climb));
    if (paused) setPaused(false);
    climb = new Climb(null);
    particles = [];
    summitAt = 0;
    showCard(false);
    cam = { x: climb.rig.x, y: climb.rig.y + 1.2, width: VIEW };
    persist();
    sync();
  };

  const onRestart = (e: Event) => {
    e.stopPropagation();
    unlock();
    if (!armed) {
      armed = performance.now() + 2500;
      restartButton.classList.add("!bg-berry");
      return;
    }
    armed = 0;
    restartButton.classList.remove("!bg-berry");
    restart();
  };
  const onMute = (e: Event) => {
    e.stopPropagation();
    muted = !muted;
    localStorage.setItem(MUTED, muted ? "1" : "0");
    unlock();
    sound?.mute(muted);
    paintMute();
  };
  const stop = (e: Event) => e.stopPropagation();

  const setPaused = (on: boolean) => {
    paused = on;
    last = 0;
    input.release();
    sound?.charge(null);
    sound?.fall(0);
    host.legend(on);
    sync();
  };
  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || paused || !climb.started || climb.done) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setPaused(true);
  };
  const onResume = (e: Event) => {
    if (!paused || (e instanceof KeyboardEvent && (e.code === "Escape" || e.metaKey || e.ctrlKey || e.altKey))) return;
    setPaused(false);
  };

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      input.release();
      sound?.suspend();
      persist();
      return;
    }
    if (sound) sound.resume();
    last = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  };

  window.addEventListener("keydown", onEscape, true);
  window.addEventListener("keydown", onResume);
  el.addEventListener("pointerdown", onResume);
  restartButton.addEventListener("click", onRestart);
  muteButton.addEventListener("click", onMute);
  for (const b of [restartButton, muteButton]) b.addEventListener("pointerdown", stop);
  document.addEventListener("visibilitychange", onVisibility);

  const unprobe = import.meta.env.DEV
    ? installProbe({
        climb: () => climb,
        set: (c) => {
          climb = c;
          cam = { x: c.rig.x, y: c.rig.y + 1.2, width: VIEW };
        },
        advance,
        pause: (on) => {
          paused = on;
          last = 0;
        },
        render: () => {
          for (let i = 0; i < 40; i++) follow(1 / 30);
          draw();
          sync();
        },
        reset: restart,
      })
    : () => undefined;

  paintMute();
  showCard(climb.done);
  resize();
  sync();
  onVisibility();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    unprobe();
    host.submit(score(climb));
    persist();
    ro.disconnect();
    input.dispose();
    restartButton.removeEventListener("click", onRestart);
    muteButton.removeEventListener("click", onMute);
    for (const b of [restartButton, muteButton]) b.removeEventListener("pointerdown", stop);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onResume);
    el.removeEventListener("pointerdown", onResume);
    sound?.dispose();
    el.remove();
  };
};

export default mount;
