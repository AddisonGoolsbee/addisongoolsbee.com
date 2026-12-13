import { createComponent, render } from "solid-js/web";
import { createRenderer, disposeShared, fit } from "../../../../engine/style";
import type { ArcadeHost } from "../../types";
import { Sound } from "./audio";
import { Field } from "./field";
import type { Spawn } from "./forest";
import { Hud } from "./hud";
import { clearPouch } from "./pouch";
import { LANTERN_AT, LANTERN_START, lanternLit, lightRadius, sunlight } from "./ramp";
import { hash2 } from "./rng";
import { Run } from "./run";
import { css } from "./style";
import { Thumbs } from "./thumbs";
import type { Traits } from "./traits";
import { createUi, type Actions, type Phase } from "./ui";

const randomSeed = () => 1 + Math.floor(Math.random() * 99998);

function initialSeed() {
  const value = Number(new URLSearchParams(location.search).get("seed"));
  return Number.isInteger(value) && value > 0 ? value : randomSeed();
}

interface Probe {
  stand(x: number, z: number): void;
  face(id: number): void;
  basket(): void;
  look(dx: number, dy: number): void;
  screen(id: number): { x: number; y: number };
}

declare global {
  interface Window {
    __forage?: Probe;
  }
}

export function forage(root: HTMLElement, host: ArcadeHost) {
  const reduced = host.reducedMotion;
  const container = document.createElement("div");
  container.className = "fg";
  container.dataset.testid = "forage";
  container.dataset.reduced = reduced ? "1" : "0";
  const style = document.createElement("style");
  style.textContent = css;
  const canvas = document.createElement("canvas");
  canvas.className = "fg-field";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "The woods");
  const renderer = createRenderer(canvas);
  const dark = document.createElement("div");
  dark.className = "fg-dark";
  container.append(style, canvas, dark);
  root.append(container);

  const [ui, setUi] = createUi(host.touch, reduced);
  const sound = new Sound();
  const thumbs = new Thumbs();
  let run!: Run;
  let field!: Field;
  let thumbQueue: { id: string; traits: Traits; px: number; variant: number }[] = [];
  let width = 1;
  let height = 1;
  let gainLeft = 0;
  let toastLeft = 0;
  let jugToast = false;
  let stepClock = 0;
  let popCooldown = 0;
  let lanternRung = false;
  let closing = 0;
  let time = 0;
  let last = performance.now();
  let raf = 0;
  let freed = 0;

  const events = {
    emerge(spawn: Spawn) {
      const p = field.player;
      if (Math.hypot(spawn.x - p.x, spawn.z - p.z) < 11 && popCooldown <= 0) {
        sound.pop();
        popCooldown = 0.4;
      }
    },
    press() {
      sound.squish();
      publish();
    },
    snap() {
      sound.pluck();
      publish();
    },
    toss: () => sound.turn(),
    basket(spawn: Spawn) {
      const end = run.pick(spawn);
      if (end) {
        sound.deadly();
        return finish();
      }
      sound.chime();
      setUi({ grams: run.grams, count: run.basket.length, gain: { id: spawn.id, grams: spawn.grams, name: spawn.species!.name } });
      gainLeft = 1.9;
    },
  };

  function newRun(seed: number, phase: Phase) {
    field?.dispose();
    run = new Run(seed);
    field = new Field(run, container, canvas, reduced, events);
    resize();
    lanternRung = false;
    jugToast = false;
    toastLeft = 0;
    closing = 0;
    thumbQueue = run.guide.species.map((s, i) => ({ id: s.id, traits: s.traits, px: s.deadly ? 96 : 208, variant: Math.floor(hash2(seed, i, 5) * 1e9) }));
    setUi({ phase, seed, guide: run.guide, thumbs: {}, grams: 0, count: 0, t: 0, end: null, guideOpen: false, confirmHome: false, paused: false, banked: 0, culprit: null, newBest: false, best: host.best(), gain: null, toast: null });
    container.dataset.seed = String(seed);
  }

  function finish() {
    if (ui.phase === "over") return;
    const before = host.best();
    const banked = run.banked;
    host.submit(banked);
    const end = run.end!;
    const culprit = end.spawn ? thumbs.render(end.spawn.traits, end.spawn.variant, 192) : null;
    setUi({ phase: "over", end, banked, culprit, best: host.best(), newBest: banked > before, guideOpen: false, confirmHome: false, paused: false });
    if (end.reason !== "deadly") sound.chime();
  }

  const actions: Actions = {
    enter() {
      sound.start();
      sound.open();
      setUi("phase", "play");
    },
    toggleGuide() {
      if (ui.phase !== "play") return;
      sound.open();
      setUi("guideOpen", !ui.guideOpen);
    },
    askHome() {
      if (ui.phase === "play" && !run.end) setUi({ confirmHome: true, guideOpen: false, paused: false });
    },
    pause() {
      if (playing() && !run.end) setUi("paused", true);
    },
    resume() {
      setUi("paused", false);
    },
    cancelHome() {
      setUi("confirmHome", false);
    },
    goHome() {
      setUi({ confirmHome: false, paused: false });
      run.goHome();
      finish();
    },
    again(same) {
      newRun(same ? ui.seed : randomSeed(), "guide");
      sound.open();
    },
    exit() {
      host.exit();
    },
    toggleMute() {
      sound.setMuted(!ui.muted);
      setUi("muted", !ui.muted);
    },
  };

  const playing = () => ui.phase === "play" && !ui.guideOpen && !ui.confirmHome && !ui.paused;

  const onLockChange = () => {
    if (!document.pointerLockElement) freed = performance.now();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === "escape" && ui.phase === "play") {
      e.stopPropagation();
      if (field.locked || performance.now() - freed < 400 || e.repeat) return;
      if (ui.paused) actions.resume();
      else if (ui.confirmHome) actions.cancelHome();
      else if (ui.guideOpen) actions.toggleGuide();
      else actions.pause();
      return;
    }
    if (e.repeat) return;
    if (key === "m") return actions.toggleMute();
    if (ui.phase === "over") {
      if (key === "r") actions.again(true);
      return;
    }
    if (ui.phase !== "play") return;
    if (key === "p") return ui.paused ? actions.resume() : actions.pause();
    if (ui.paused) {
      if (key === "h") actions.goHome();
    } else if (key === "g" && !ui.confirmHome) actions.toggleGuide();
    else if (key === "h" && !ui.guideOpen) actions.askHome();
  };
  const onPointer = () => sound.start();
  window.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("pointerlockchange", onLockChange);
  canvas.addEventListener("pointerdown", onPointer);

  function updateDark() {
    const t = run.t;
    const sun = sunlight(t);
    if (!lanternLit(t)) {
      dark.style.background = `radial-gradient(130% 100% at 50% 50%, rgba(5,7,15,0) 50%, rgba(5,7,15,${(0.24 + 0.3 * (1 - sun)).toFixed(3)}))`;
      return;
    }
    const r = Math.max(1, (lightRadius(t) / LANTERN_START) * Math.hypot(width, height) * 0.5 * (1 - closing));
    const k = Math.min(1, (t - LANTERN_AT) / (1 - LANTERN_AT));
    const depth = Math.min(0.97, 0.45 + 0.45 * k + closing);
    dark.style.background = `radial-gradient(circle at 50% 58%, rgba(5,7,15,0) ${(r * 0.42).toFixed(1)}px, rgba(5,7,15,${(depth * 0.6).toFixed(3)}) ${(r * 0.82).toFixed(1)}px, rgba(5,7,15,${depth.toFixed(3)}) ${(r * 1.15).toFixed(1)}px)`;
  }

  function publish() {
    const d = container.dataset;
    const held = field.held;
    d.phase = ui.phase;
    d.grams = String(run.grams);
    d.count = String(run.basket.length);
    d.t = run.t.toFixed(3);
    d.near = field.hovered >= 0 ? String(field.hovered) : "";
    d.held = held ? String(held.spawn.id) : "";
    d.over = field.overBasket ? "1" : "0";
    d.underside = field.underside ? "1" : "0";
    d.crouched = field.crouched ? "1" : "0";
    d.pressed = field.pressed >= 0 ? String(field.pressed) : "";
    d.end = run.end?.reason ?? "";
    d.thumbs = String(Object.keys(ui.thumbs).length);
    d.locked = String(field.locked);
    d.menu = ui.paused ? "pause" : ui.confirmHome ? "home" : ui.guideOpen ? "guide" : "";
    d.banked = String(ui.banked);
    const p = field.player;
    d.player = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
  }

  function step(dt: number) {
    if (thumbQueue.length) {
      const next = thumbQueue.shift()!;
      setUi("thumbs", next.id, thumbs.render(next.traits, next.variant, next.px));
    }
    popCooldown -= dt;
    if (gainLeft > 0 && (gainLeft -= dt) <= 0) setUi("gain", null);
    if (toastLeft > 0 && (toastLeft -= dt) <= 0) setUi("toast", null);
    const live = playing();
    field.suspend(!live);
    if (live) {
      run.advance(dt, !!field.held);
      if (!jugToast && Math.hypot(run.forest.jug.x - field.player.x, run.forest.jug.z - field.player.z) < 1.8) {
        jugToast = true;
        setUi("toast", "A five gallon water jug, alone in the woods. Somebody's art installation.");
        toastLeft = 2.8;
      }
      stepClock += dt * field.speed;
      if (stepClock > 1.45) {
        stepClock = 0;
        sound.step();
      }
    }
    if (run.t >= LANTERN_AT && !lanternRung) {
      lanternRung = true;
      sound.lantern();
    }
    if (run.end && ui.phase !== "over") {
      if (run.end.reason === "night") {
        closing = Math.min(1, closing + dt * 1.2);
        if (closing >= 1 || reduced) finish();
      } else finish();
    }
    field.update(dt, time, live);
    if (Math.abs(ui.t - run.t) > 0.002) setUi("t", run.t);
    if (sound.started) sound.ambience(dt, sunlight(run.t));
    updateDark();
    field.render(renderer);
    publish();
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    step(dt);
  }

  function resize() {
    width = Math.max(1, root.clientWidth);
    height = Math.max(1, root.clientHeight);
    if (field) {
      fit(renderer, field.camera, root, 70);
      field.fov = field.camera.fov;
      field.fitTouch(height);
    }
    const narrow = width < 760 || width / height < 0.85;
    container.dataset.narrow = narrow ? "1" : "0";
    clearPouch(container, narrow);
    setUi("narrow", narrow);
  }
  const rootObserver = new ResizeObserver(resize);
  rootObserver.observe(root);

  const onVisibility = () => {
    const hidden = document.hidden;
    container.dataset.paused = hidden ? "1" : "0";
    cancelAnimationFrame(raf);
    if (!hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  newRun(initialSeed(), "guide");
  const disposeHud = render(() => createComponent(Hud, { ui, act: actions }), container);
  container.dataset.paused = "0";
  if (!document.hidden) raf = requestAnimationFrame(frame);

  if (import.meta.env.DEV)
    window.__forage = {
      stand: (x, z) => field.stand(x, z),
      face: (id) => field.face(field.capOf(id)),
      basket: () => field.lookAtBasket(),
      look: (dx, dy) => field.look.move(dx, dy),
      screen: (id) => {
        const v = field.capOf(id).project(field.camera);
        const r = canvas.getBoundingClientRect();
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
      },
    };

  return () => {
    cancelAnimationFrame(raf);
    rootObserver.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("pointerlockchange", onLockChange);
    window.removeEventListener("keydown", onKeyDown, true);
    canvas.removeEventListener("pointerdown", onPointer);
    if (window.__forage) delete window.__forage;
    disposeHud();
    field.dispose();
    thumbs.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    disposeShared();
    sound.dispose();
    container.remove();
  };
}
