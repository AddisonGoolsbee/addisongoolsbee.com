import { createComponent, render } from "solid-js/web";
import { Vector2, WebGLRenderer } from "three";
import type { ArcadeHost } from "../../types";
import { Sound } from "./audio";
import { Field, REACH, type Shroom } from "./field";
import type { Spawn } from "./forest";
import { Hud } from "./hud";
import { Inspector, type Press } from "./inspect";
import { LANTERN_AT, lanternLit, lightRadius, sunlight } from "./ramp";
import { hash2 } from "./rng";
import { Run } from "./run";
import { css } from "./style";
import type { Traits } from "./traits";
import { createUi, type Actions, type Phase } from "./ui";

const MOVE: Record<string, [number, number]> = {
  w: [0, -1],
  arrowup: [0, -1],
  s: [0, 1],
  arrowdown: [0, 1],
  a: [-1, 0],
  arrowleft: [-1, 0],
  d: [1, 0],
  arrowright: [1, 0],
};

const randomSeed = () => 1 + Math.floor(Math.random() * 99998);

function initialSeed() {
  const value = Number(new URLSearchParams(location.search).get("seed"));
  return Number.isInteger(value) && value > 0 ? value : randomSeed();
}

export function forage(root: HTMLElement, host: ArcadeHost) {
  const reduced = host.reducedMotion;
  const container = document.createElement("div");
  container.className = "fg";
  container.dataset.testid = "forage";
  container.dataset.reduced = reduced ? "1" : "0";
  const style = document.createElement("style");
  style.textContent = css;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  canvas.className = "fg-field";
  const dark = document.createElement("div");
  dark.className = "fg-dark";
  container.append(style, canvas, dark);
  root.append(container);

  const [ui, setUi] = createUi(host.touch, reduced);
  const sound = new Sound();
  const inspector = new Inspector(reduced);
  const presses = new Map<number, Press[]>();
  const held = new Set<string>();
  const steer = { dir: null as [number, number] | null, goal: null as [number, number] | null, stopAt: 0 };
  let run!: Run;
  let field!: Field;
  let pending: number | null = null;
  let dragging = false;
  let busy = false;
  let thumbQueue: { id: string; traits: Traits; px: number; variant: number }[] = [];
  let width = 1;
  let height = 1;
  let stageSize: [number, number] = [1, 1];
  let toastLeft = 0;
  let gainLeft = 0;
  let toastId = 0;
  let stepClock = 0;
  let popCooldown = 0;
  let spotsClock = 0;
  let lanternToast = false;
  let lateToast = false;
  let freshToast = false;
  let jugToast = false;
  let closing = 0;
  let time = 0;
  let last = performance.now();
  let raf = 0;
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

  const toast = (text: string) => {
    setUi("toast", { id: ++toastId, text });
    toastLeft = 2.8;
  };

  const onEmerge = (spawn: Spawn) => {
    const near = Math.hypot(spawn.x - field.player.x, spawn.z - field.player.z) < 11;
    if (near && popCooldown <= 0) {
      sound.pop();
      popCooldown = 0.4;
    }
    if (!freshToast && near) {
      freshToast = true;
      toast("Fresh mushrooms are pushing up through the floor.");
    }
  };

  function newRun(seed: number, phase: Phase) {
    field?.dispose();
    run = new Run(seed);
    field = new Field(run, reduced, onEmerge);
    field.setSize(width, height);
    presses.clear();
    pending = null;
    steer.goal = null;
    lanternToast = lateToast = freshToast = jugToast = false;
    closing = 0;
    thumbQueue = run.guide.species.map((s, i) => ({ id: s.id, traits: s.traits, px: s.deadly ? 96 : 208, variant: Math.floor(hash2(seed, i, 5) * 1e9) }));
    setUi({
      phase,
      seed,
      guide: run.guide,
      thumbs: {},
      grams: 0,
      count: 0,
      t: 0,
      end: null,
      spawn: null,
      near: false,
      moved: false,
      guideOpen: false,
      confirmHome: false,
      paused: false,
      seenUnder: false,
      banked: 0,
      culprit: null,
      newBest: false,
      best: host.best(),
      gain: null,
    });
    container.dataset.seed = String(seed);
  }

  function finish() {
    if (ui.phase === "over") return;
    const before = host.best();
    const banked = run.banked;
    host.submit(banked);
    const end = run.end!;
    const culprit = end.spawn ? inspector.thumbnail(end.spawn.traits, end.spawn.variant, 192) : null;
    setUi({ phase: "over", end, banked, culprit, best: host.best(), newBest: banked > before, spawn: null, guideOpen: false, confirmHome: false, paused: false, near: false });
    if (end.reason !== "deadly") sound.chime();
  }

  function openInspect(s: Shroom) {
    pending = null;
    steer.goal = null;
    held.clear();
    const list = presses.get(s.spawn.id) ?? [];
    presses.set(s.spawn.id, list);
    field.target = s;
    setUi({ phase: "inspect", spawn: s.spawn, underside: false, seenUnder: false, press: null, closing: false, near: false });
    inspector.setSize(stageSize[0], stageSize[1], dpr());
    inspector.show(s.spawn, list);
    setUi("press", inspector.result);
    sound.open();
  }

  const actions: Actions = {
    begin() {
      sound.start();
      sound.open();
      setUi("phase", "guide");
    },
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
      if (!playing() || run.end) return;
      held.clear();
      dragging = false;
      setUi("paused", true);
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
    turnOver() {
      if (ui.phase !== "inspect" || busy) return;
      inspector.turnOver();
      sound.turn();
    },
    press() {
      if (ui.phase !== "inspect" || busy) return;
      if (inspector.pressCentre()) sound.squish();
    },
    pick() {
      const spawn = ui.spawn;
      if (ui.phase !== "inspect" || busy || !spawn) return;
      busy = true;
      setUi("closing", true);
      if (spawn.deadly) sound.deadly();
      else sound.pluck();
      inspector.leave(true, () => {
        busy = false;
        const end = run.pick(spawn);
        field.remove(spawn.id);
        if (end) return finish();
        field.forager.addToBasket(spawn.traits);
        setUi({ phase: "play", spawn: null, grams: run.grams, count: run.basket.length, gain: { id: spawn.id, grams: spawn.grams, name: spawn.species!.name } });
        gainLeft = 1.9;
      });
    },
    leave() {
      if (ui.phase !== "inspect" || busy) return;
      busy = true;
      setUi("closing", true);
      sound.turn();
      inspector.leave(false, () => {
        busy = false;
        setUi({ phase: "play", spawn: null });
      });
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
    stage(el) {
      el.append(inspector.canvas);
      stageObserver.disconnect();
      stageObserver.observe(el);
      let down: { id: number; x: number; y: number; moved: number } | null = null;
      el.addEventListener("pointerdown", (e) => {
        el.setPointerCapture(e.pointerId);
        down = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      });
      el.addEventListener("pointermove", (e) => {
        if (!down || down.id !== e.pointerId) return;
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        down.moved += Math.abs(dx) + Math.abs(dy);
        down.x = e.clientX;
        down.y = e.clientY;
        if (down.moved > 6) inspector.drag(dx, dy);
      });
      const up = (e: PointerEvent) => {
        if (!down || down.id !== e.pointerId) return;
        const tap = down.moved <= 6;
        down = null;
        if (!tap || busy) return;
        const rect = el.getBoundingClientRect();
        const ndc = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        if (inspector.pressAt(ndc)) sound.squish();
      };
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", () => (down = null));
    },
  };

  const stageObserver = new ResizeObserver(([entry]) => {
    stageSize = [entry.contentRect.width, entry.contentRect.height];
    inspector.setSize(stageSize[0], stageSize[1], dpr());
  });

  const ndcOf = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  };
  const playing = () => ui.phase === "play" && !ui.guideOpen && !ui.confirmHome && !ui.paused;

  const onPointerDown = (e: PointerEvent) => {
    if (!playing()) return;
    sound.start();
    canvas.setPointerCapture(e.pointerId);
    const hit = field.pickAt(ndcOf(e));
    if (!hit) return;
    setUi("moved", true);
    if ("shroom" in hit) {
      pending = hit.shroom.spawn.id;
      steer.goal = [hit.shroom.spawn.x, hit.shroom.spawn.z];
      steer.stopAt = 0.9;
      field.poke(hit.shroom);
      dragging = false;
    } else {
      pending = null;
      steer.goal = hit.ground;
      steer.stopAt = 0.05;
      dragging = true;
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging || !playing()) return;
    const ground = field.groundAt(ndcOf(e));
    if (ground) steer.goal = ground;
  };
  const onPointerUp = () => {
    dragging = false;
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  const keyDir = (): [number, number] | null => {
    let x = 0;
    let z = 0;
    for (const key of held) {
      const m = MOVE[key];
      if (m) {
        x += m[0];
        z += m[1];
      }
    }
    const d = Math.hypot(x, z);
    return d ? [x / d, z / d] : null;
  };

  let tabbing = false;
  const chosen = (e: KeyboardEvent) => tabbing && e.target instanceof HTMLButtonElement;
  const onPointerAnywhere = () => (tabbing = false);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === "escape" && (ui.phase === "play" || ui.phase === "inspect")) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
    if (key === "tab") tabbing = true;
    const activates = key === "enter" || key === " ";
    if (activates && chosen(e)) return;
    if (MOVE[key] || activates) e.preventDefault();
    if (MOVE[key]) {
      held.add(key);
      if (playing()) {
        steer.goal = null;
        pending = null;
        setUi("moved", true);
      }
      return;
    }
    if (e.repeat) return;
    if (key === "m") return actions.toggleMute();
    switch (ui.phase) {
      case "title":
        if (key === "enter" || key === " ") actions.begin();
        return;
      case "guide":
        if (key === "enter" || key === " ") actions.enter();
        return;
      case "play":
        if (ui.paused) {
          if (key === "escape" || key === "p" || key === "enter") actions.resume();
          else if (key === "h") actions.goHome();
        } else if (ui.confirmHome) {
          if (key === "enter") actions.goHome();
          if (key === "escape") actions.cancelHome();
        } else if (ui.guideOpen) {
          if (key === "g" || key === "escape" || key === "enter") actions.toggleGuide();
        } else if (key === "e" || key === "enter" || key === " ") {
          const target = field.nearest();
          if (target) openInspect(target);
        } else if (key === "escape" || key === "p") actions.pause();
        else if (key === "g") actions.toggleGuide();
        else if (key === "h") actions.askHome();
        return;
      case "inspect":
        if (key === "enter" || key === "p") actions.pick();
        else if (key === "escape" || key === "l" || key === "backspace") actions.leave();
        else if (key === "f" || key === "t") actions.turnOver();
        else if (key === " ") actions.press();
        return;
      case "over":
        if (key === "enter") actions.again(false);
        else if (key === "r") actions.again(true);
        return;
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    held.delete(key);
    if (key === " " && !chosen(e)) e.preventDefault();
  };
  const onBlur = () => held.clear();
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("pointerdown", onPointerAnywhere, true);

  function updateDark() {
    const t = run.t;
    const sun = sunlight(t);
    if (!lanternLit(t)) {
      dark.style.background = `radial-gradient(130% 100% at 50% 50%, rgba(5,7,15,0) 50%, rgba(5,7,15,${(0.24 + 0.3 * (1 - sun)).toFixed(3)}))`;
      return;
    }
    const p = field.player;
    const y = field.height(p.x, p.z);
    const [px, py] = field.projectPoint(p.x, y + 0.6, p.z, width, height);
    const [qx] = field.projectPoint(p.x + lightRadius(t), y, p.z, width, height);
    const r = Math.max(1, Math.abs(qx - px) * (1 - closing));
    const k = Math.min(1, (t - LANTERN_AT) / (1 - LANTERN_AT));
    const depth = Math.min(0.97, 0.45 + 0.45 * k + closing);
    dark.style.background = `radial-gradient(circle at ${px.toFixed(1)}px ${py.toFixed(1)}px, rgba(5,7,15,0) ${(r * 0.42).toFixed(1)}px, rgba(5,7,15,${(depth * 0.6).toFixed(3)}) ${(r * 0.82).toFixed(1)}px, rgba(5,7,15,${depth.toFixed(3)}) ${(r * 1.15).toFixed(1)}px)`;
  }

  function publish(dt: number) {
    const d = container.dataset;
    d.phase = ui.phase;
    d.grams = String(run.grams);
    d.count = String(run.basket.length);
    d.t = run.t.toFixed(3);
    d.near = field.target && ui.phase === "play" ? String(field.target.spawn.id) : "";
    d.inspecting = ui.spawn ? String(ui.spawn.id) : "";
    d.end = run.end?.reason ?? "";
    d.thumbs = String(Object.keys(ui.thumbs).length);
    d.underside = ui.underside ? "1" : "0";
    d.seen = ui.seenUnder ? "1" : "0";
    d.menu = ui.paused ? "pause" : ui.confirmHome ? "home" : ui.guideOpen ? "guide" : "";
    d.banked = String(ui.banked);
    d.player = `${field.player.x.toFixed(2)},${field.player.z.toFixed(2)}`;
    d.pressed = ui.press ? "1" : "0";
    spotsClock -= dt;
    if (spotsClock <= 0) {
      spotsClock = 0.2;
      const spots: [number, number, number][] = [];
      for (const s of field.shrooms.values()) {
        if (!field.available(s)) continue;
        const at = field.project(s, width, height);
        if (at) spots.push([s.spawn.id, Math.round(at[0]), Math.round(at[1])]);
      }
      d.spots = JSON.stringify(spots);
    }
  }

  function step(dt: number) {
    const phase = ui.phase;
    if (thumbQueue.length && phase !== "inspect") {
      const next = thumbQueue.shift()!;
      setUi("thumbs", next.id, inspector.thumbnail(next.traits, next.variant, next.px));
    }
    popCooldown -= dt;
    if (toastLeft > 0 && (toastLeft -= dt) <= 0) setUi("toast", null);
    if (gainLeft > 0 && (gainLeft -= dt) <= 0) setUi("gain", null);

    if (phase === "play" && playing()) {
      run.advance(dt, false);
      steer.dir = keyDir();
      field.move(dt, steer, false);
      if (pending !== null) {
        const s = field.shrooms.get(pending)!;
        if (!field.available(s)) pending = null;
        else {
          const d = Math.hypot(s.spawn.x - field.player.x, s.spawn.z - field.player.z);
          if (d < 1.3 || (d < REACH && field.speed < 0.15)) openInspect(s);
        }
      }
      if (!jugToast && Math.hypot(run.forest.jug.x - field.player.x, run.forest.jug.z - field.player.z) < 1.8) {
        jugToast = true;
        toast("A five gallon water jug, alone in the woods. Somebody's art installation.");
      }
      stepClock += dt * field.speed;
      if (stepClock > 1.45) {
        stepClock = 0;
        sound.step();
      }
    } else if (phase === "inspect") {
      run.advance(dt, true);
      steer.dir = null;
      field.move(dt, steer, true);
      if (ui.spawn) field.face(ui.spawn.x, ui.spawn.z, dt);
      const yaw = (held.has("a") || held.has("arrowleft") ? -1 : 0) + (held.has("d") || held.has("arrowright") ? 1 : 0);
      const pitch = (held.has("w") || held.has("arrowup") ? -1 : 0) + (held.has("s") || held.has("arrowdown") ? 1 : 0);
      if (yaw || pitch) inspector.drag(yaw * dt * 260, pitch * dt * 200);
      inspector.update(dt, time);
      if (inspector.underside !== ui.underside) setUi({ underside: inspector.underside, seenUnder: ui.seenUnder || inspector.underside });
      const result = inspector.result;
      if (result && result.id !== ui.press?.id) setUi("press", result);
    } else {
      field.move(dt, { dir: null, goal: null, stopAt: 0 }, true);
    }

    if (run.t >= LANTERN_AT && !lanternToast) {
      lanternToast = true;
      sound.lantern();
      toast("The sun is down. You light your lantern.");
    }
    if (run.t >= 0.9 && !lateToast) {
      lateToast = true;
      toast("The lantern is nearly out. Head home or lose half the basket.");
    }
    if (run.end && ui.phase !== "over") {
      if (run.end.reason === "night") {
        closing = Math.min(1, closing + dt * 1.2);
        if (ui.phase === "inspect") setUi({ phase: "play", spawn: null });
        if (closing >= 1 || reduced) finish();
      } else finish();
    }

    const zoom = ui.phase === "title" ? 1.3 : ui.phase === "guide" ? 1.15 : ui.phase === "inspect" ? 0.62 : 1;
    field.update(dt, time, ui.phase === "inspect", zoom);
    if (Math.abs(ui.t - run.t) > 0.002) setUi("t", run.t);
    const near = ui.phase === "play" && !!field.target;
    if (near !== ui.near) {
      setUi("near", near);
      if (near && field.target) field.poke(field.target);
    }
    if (sound.started) sound.ambience(dt, sunlight(run.t));
    updateDark();
    field.render(renderer);
    publish(dt);
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    step(dt);
  }

  const resize = () => {
    width = Math.max(1, root.clientWidth);
    height = Math.max(1, root.clientHeight);
    renderer.setPixelRatio(dpr());
    renderer.setSize(width, height, false);
    field?.setSize(width, height);
    const narrow = width < 760 || width / height < 0.85;
    container.dataset.narrow = narrow ? "1" : "0";
    setUi("narrow", narrow);
  };
  const rootObserver = new ResizeObserver(resize);
  rootObserver.observe(root);

  const onVisibility = () => {
    const hidden = document.hidden;
    container.dataset.paused = hidden ? "1" : "0";
    sound.pause(hidden);
    cancelAnimationFrame(raf);
    held.clear();
    if (!hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  resize();
  newRun(initialSeed(), "title");
  const disposeHud = render(() => createComponent(Hud, { ui, act: actions }), container);
  container.dataset.paused = "0";
  if (!document.hidden) raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    rootObserver.disconnect();
    stageObserver.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("pointerdown", onPointerAnywhere, true);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
    disposeHud();
    field.dispose();
    inspector.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    sound.dispose();
    container.remove();
  };
}
