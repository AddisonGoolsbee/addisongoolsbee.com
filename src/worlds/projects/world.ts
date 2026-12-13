import { languageColor } from "./colors";
import { type Repo } from "./data";
import { createPictures } from "./pictures";
import { createScene, GAP, type Box } from "./scene";
import { grid as makeGrid, separation, shortestAngle, START, wrap } from "./sphere";
import { Controls, LOOK, Look, MOVE_KEYS, bindLook } from "../../engine/look";
import { pocket } from "../../pocket";
import { sfx, zoomCue } from "../../engine/sound";

const DEG = Math.PI / 180;
const MAX_PITCH = 1.1;
const KEY_TURN = 1.2;
const ZOOM = { min: 0.42, max: 1.3 };
const KEEP = 120;
const LARGE_AT = 560;
const across = (degrees: number, aspect: number) => (2 * Math.atan(Math.tan((degrees * DEG) / 2) / aspect)) / DEG;

export interface HoverInfo {
  repo: number;
  box: Box;
}

export interface WorldEvents {
  select(repo: number | null): void;
  hover(info: HoverInfo | null): void;
  ready(): void;
}

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  repos: Repo[];
  calm: boolean;
  entry: { yaw: number; pitch: number } | null;
  events: WorldEvents;
}

export interface World {
  select(repo: number | null): void;
  setPanel(x: number, y: number, width: number, height: number): void;
  zoomBy(delta: number): void;
  resetView(): void;
  resize(): void;
  dispose(): void;
  test: {
    flyTo(yaw: number, pitch: number): void;
    tile(repo: number): { x: number; y: number; size: number; front: boolean };
    draw(): void;
  };
}

class TurnKeys extends Controls {
  press(code: string, down: boolean) {
    return code in MOVE_KEYS && super.press(code, down);
  }
}

interface Spring {
  x: number;
  v: number;
  goal: number;
  delay: number;
}

function step(s: Spring, dt: number, stiff: number, ratio: number) {
  if (s.delay > 0) {
    s.delay -= dt;
    return true;
  }
  const n = Math.max(1, Math.ceil(dt * 120));
  const h = dt / n;
  const damp = 2 * ratio * Math.sqrt(stiff);
  for (let i = 0; i < n; i++) {
    s.v += ((s.goal - s.x) * stiff - s.v * damp) * h;
    s.x += s.v * h;
  }
  if (Math.abs(s.goal - s.x) < 1e-4 && Math.abs(s.v) < 1e-3) {
    s.x = s.goal;
    s.v = 0;
    return false;
  }
  return true;
}

const spring = (x: number, goal = x, delay = 0): Spring => ({ x, v: 0, goal, delay });

export function createWorld(opts: WorldOptions): World {
  const { canvas, repos, calm, events } = opts;
  const order = repos.map((r) => r.index).sort((a, b) => repos[b].last - repos[a].last);
  const grid = makeGrid(repos.length);
  const scene = createScene(canvas, grid);
  const slotOf = new Array<number>(repos.length);
  const repoOf = new Array<number>(grid.slots.length);
  order.forEach((repo, slot) => {
    slotOf[repo] = slot;
    repoOf[slot] = repo;
    scene.setFrame(slot, languageColor(repos[repo].language));
  });

  const entering = !!opts.entry && !calm;
  const startYaw = opts.entry ? wrap(START.yaw - opts.entry.yaw) : START.yaw;
  const startPitch = opts.entry ? Math.max(-MAX_PITCH, Math.min(MAX_PITCH, opts.entry.pitch)) : START.pitch;
  const yaw = spring(startYaw);
  const pitch = spring(startPitch, entering ? START.pitch : startPitch);
  const zoomGoal = { value: 1 };
  const fovScale = spring(calm ? 1 : entering ? 1.9 : 1.25, 1);
  let flying = entering;
  const pop = grid.slots.map((s) => spring(calm ? 1 : 0, 1, calm ? 0 : 0.12 + separation(s.lon, s.lat, startYaw, startPitch) * (entering ? 0.16 : 0.24)));
  const hoverLift = grid.slots.map(() => spring(0));
  const moving = new Set<number>(calm ? [] : grid.slots.map((_, i) => i));
  const focus = spring(0);

  const look = new Look({ mode: "orbit", pitchRange: [-Infinity, Infinity] });
  const keys = new TurnKeys();
  const held = { x: 0, z: 0, run: false, jump: false };
  let seen = { yaw: look.yaw, pitch: look.pitch };
  let width = 1;
  let height = 1;
  let panel = { w: 0, h: 0 };
  const offset = spring(0);
  const offsetY = spring(0);
  let selected = -1;
  let hovered = -1;
  let pointer: { x: number; y: number } | null = null;
  let press: { id: number; x: number; y: number; moved: boolean } | null = null;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  let tap: { x: number; y: number; moved: boolean } | null = null;
  let dirty = true;
  let raf = 0;
  let last = 0;
  let readySent = false;
  let sentHover = "";
  let loadClock = 0;
  const gapView = { x: 0, y: 0, front: false };
  const probe = { x: 0, y: 0, size: 0, front: false };

  const pictures = createPictures(repos, (repo, resident) => {
    scene.setPicture(slotOf[repo], resident?.texture ?? null, resident?.aspect ?? 1);
    dirty = true;
  });

  const baseFov = () => Math.min(95, Math.max(50, across(100, width / height)));
  const fov = () => baseFov() * fovScale.x;
  const pixelAngle = () => (fov() * DEG) / height;

  const view = () => ({ yaw: yaw.x, pitch: pitch.x, fov: fov(), offsetX: offset.x, offsetY: offsetY.x });

  const tileFov = () => {
    const availW = Math.max(160, width - panel.w);
    const availH = Math.max(160, height - panel.h);
    const aspect = width / height;
    const hNeeded = (grid.w / 0.66) * (width / availW);
    const fromWidth = (2 * Math.atan(Math.tan(hNeeded / 2) / aspect)) / DEG;
    const fromHeight = ((grid.h / 0.5) * (height / availH)) / DEG;
    return Math.max(fromWidth, fromHeight, 14) / baseFov();
  };

  const flyTo = (lon: number, lat: number, scale: number) => {
    flying = true;
    canvas.dataset.still = "false";
    yaw.goal = yaw.x + shortestAngle(yaw.x, lon);
    pitch.goal = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, lat));
    fovScale.goal = scale;
    if (calm) {
      yaw.x = yaw.goal;
      pitch.x = pitch.goal;
      fovScale.x = scale;
    }
    dirty = true;
  };

  const setSelected = (repo: number | null) => {
    const prev = selected;
    selected = repo === null ? -1 : slotOf[repo];
    focus.goal = selected >= 0 ? 1 : 0;
    if (calm) focus.x = focus.goal;
    grid.slots.forEach((_, i) => moving.add(i));
    if (prev >= 0) {
      hoverLift[prev].goal = prev === hovered ? 1 : 0;
      moving.add(prev);
    }
    if (selected >= 0) {
      const s = grid.slots[selected];
      hoverLift[selected].goal = 1.4;
      moving.add(selected);
      pictures.want(repoOf[selected], "large");
      flyTo(s.lon, s.lat, tileFov());
    } else if (prev >= 0) {
      fovScale.goal = zoomGoal.value;
      flying = true;
    }
    dirty = true;
  };

  const local = (e: PointerEvent | WheelEvent) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const stopFlying = () => {
    if (!flying) return;
    flying = false;
    yaw.goal = yaw.x;
    pitch.goal = pitch.x;
    yaw.v = pitch.v = 0;
  };

  const steer = (dt: number) => {
    if (calm && look.coasting) look.set(look.yaw, look.pitch);
    look.update(dt);
    const scale = look.input === "touch" ? (pixelAngle() * width) / LOOK.touchSpan : 1;
    const dYaw = (look.yaw - seen.yaw) * scale;
    const dPitch = -(look.pitch - seen.pitch) * scale;
    seen = { yaw: look.yaw, pitch: look.pitch };
    keys.read(held);
    const kYaw = held.x * KEY_TURN * dt * fovScale.x;
    const kPitch = held.z * KEY_TURN * 0.7 * dt * fovScale.x;
    if (!dYaw && !dPitch && !kYaw && !kPitch) return false;
    stopFlying();
    yaw.x = wrap(yaw.x + dYaw + kYaw);
    pitch.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch.x + dPitch + kPitch));
    yaw.goal = yaw.x;
    pitch.goal = pitch.x;
    return true;
  };

  const sendHover = () => {
    const box = hovered >= 0 && hovered !== selected ? scene.box(hovered) : null;
    const key = box ? `${hovered}:${box.map(Math.round).join(",")}` : "";
    if (key === sentHover) return;
    sentHover = key;
    events.hover(box ? { repo: repoOf[hovered], box } : null);
  };

  const setHovered = (slot: number) => {
    if (slot === hovered) return;
    if (hovered >= 0 && hovered !== selected) {
      hoverLift[hovered].goal = 0;
      moving.add(hovered);
    }
    hovered = slot;
    if (slot >= 0 && slot !== selected) {
      hoverLift[slot].goal = 1;
      moving.add(slot);
    }
    canvas.style.cursor = slot >= 0 ? "pointer" : look.dragging ? "grabbing" : "grab";
    canvas.dataset.hovered = slot >= 0 ? repos[repoOf[slot]].name : "";
  };

  const updateHover = () => {
    const pickable = pointer && !flying && !look.dragging && !look.coasting && pointers.size === 0;
    setHovered(pickable ? scene.pick(pointer!.x, pointer!.y) : -1);
    if (look.dragging) canvas.style.cursor = "grabbing";
    sendHover();
  };

  const loadVisible = () => {
    const v = view();
    const halfDiag = (Math.hypot(1, width / height) * v.fov * DEG) / 2;
    for (let slot = 0; slot < grid.slots.length; slot++) {
      const s = grid.slots[slot];
      if (separation(s.lon, s.lat, v.yaw, v.pitch) > halfDiag + grid.w) continue;
      scene.onScreen(slot, probe);
      const big = probe.size * Math.min(2, window.devicePixelRatio || 1) > LARGE_AT;
      pictures.want(repoOf[slot], big || slot === selected ? "large" : "thumb");
    }
    pictures.trim(KEEP, (repo) => {
      const s = grid.slots[slotOf[repo]];
      return separation(s.lon, s.lat, v.yaw, v.pitch);
    });
  };

  const onPointerDown = (e: PointerEvent) => {
    const pt = local(e);
    if (e.pointerType === "mouse") {
      if (e.button === 0) press = { id: e.pointerId, x: pt.x, y: pt.y, moved: false };
      stopFlying();
      return;
    }
    pointers.set(e.pointerId, pt);
    if (pointers.size === 1) tap = { x: pt.x, y: pt.y, moved: false };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
      if (tap) tap.moved = true;
    }
    stopFlying();
  };

  const onPointerMove = (e: PointerEvent) => {
    const pt = local(e);
    if (e.pointerType === "mouse") {
      pointer = pt;
      if (press && Math.hypot(pt.x - press.x, pt.y - press.y) > 4) press.moved = true;
      dirty = true;
      return;
    }
    if (!pointers.has(e.pointerId)) return;
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
      const d = Math.hypot(pt.x - other.x, pt.y - other.y);
      if (pinch > 0) zoomBy(-Math.log(d / pinch));
      pinch = d;
    } else if (tap && Math.hypot(pt.x - tap.x, pt.y - tap.y) > 9) tap.moved = true;
    pointers.set(e.pointerId, pt);
  };

  const choose = (x: number, y: number) => {
    const slot = scene.pick(x, y);
    if (pocket.use(slot >= 0)) return;
    if (slot >= 0) events.select(repoOf[slot]);
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === "mouse") {
      if (e.type === "pointerup" && press?.id === e.pointerId && !press.moved) {
        const pt = local(e);
        choose(pt.x, pt.y);
      }
      press = null;
      dirty = true;
      return;
    }
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size === 0) {
      if (tap && !tap.moved && e.type === "pointerup") {
        const pt = local(e);
        choose(pt.x, pt.y);
      }
      tap = null;
      pinch = 0;
    }
  };

  const onLeave = () => {
    pointer = null;
    dirty = true;
  };

  function zoomBy(delta: number) {
    zoomGoal.value = Math.max(ZOOM.min, Math.min(ZOOM.max, zoomGoal.value * Math.exp(delta)));
    zoomCue(zoomGoal.value, delta);
    if (selected < 0) {
      fovScale.goal = zoomGoal.value;
      if (calm) fovScale.x = fovScale.goal;
    }
    dirty = true;
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    zoomBy(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012));
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let changed = steer(dt);
    if (flying) {
      const a = step(yaw, dt, 34, 0.72);
      const b = step(pitch, dt, 34, 0.72);
      flying = a || b;
      changed = true;
    }
    if (fovScale.x !== fovScale.goal || fovScale.v) {
      step(fovScale, dt, 40, 0.8);
      changed = true;
    }
    if (offset.x !== offset.goal || offset.v) {
      step(offset, dt, 60, 0.85);
      changed = true;
    }
    if (offsetY.x !== offsetY.goal || offsetY.v) {
      step(offsetY, dt, 60, 0.85);
      changed = true;
    }
    if (changed) look.sensitivity = pixelAngle();
    const focusing = step(focus, dt, 50, 0.9);
    for (const slot of moving) {
      const a = step(pop[slot], dt, 170, 0.42);
      const b = step(hoverLift[slot], dt, 260, 0.5);
      const lift = hoverLift[slot].x;
      scene.style(slot, { scale: Math.max(0, pop[slot].x) * (1 + 0.075 * lift), lift, glow: Math.min(1, lift), dim: slot === selected ? 0 : focus.x });
      if (!a && !b && !focusing) moving.delete(slot);
    }
    if (moving.size) changed = true;
    loadClock -= dt;
    if (changed || loadClock <= 0) {
      loadVisible();
      loadClock = 0.25;
    }
    const rendering = changed || dirty;
    if (rendering) {
      scene.render(view());
      updateHover();
      scene.project(GAP, gapView);
      const facing = gapView.front && Math.hypot(gapView.x / width - 0.5, gapView.y / height - 0.5) < 0.12;
      pocket.at("projects:missing-star", facing);
      dirty = false;
      canvas.dataset.pose = `${yaw.x.toFixed(2)} ${pitch.x.toFixed(2)} ${fov().toFixed(1)}`;
    }
    const still = String(!rendering && !pictures.busy && !look.dragging && !look.coasting);
    if (still !== canvas.dataset.still) canvas.dataset.still = still;
    const loaded = String(pictures.resident.size);
    if (loaded !== canvas.dataset.loaded) canvas.dataset.loaded = loaded;
    if (!readySent) {
      readySent = true;
      events.ready();
    }
  };

  const start = () => {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    scene.resize(width, height, Math.min(window.devicePixelRatio || 1, 2));
    look.sensitivity = pixelAngle();
    if (selected >= 0) fovScale.goal = tileFov();
    dirty = true;
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  const binding = bindLook(canvas, look, { controls: keys, claim: () => pointers.size > 1 });
  document.addEventListener("visibilitychange", start);
  resize();
  if (calm) grid.slots.forEach((_, slot) => scene.style(slot, { scale: 1, lift: 0, glow: 0, dim: 0 }));
  start();

  return {
    select: setSelected,
    setPanel(x, y, w, h) {
      panel = { w, h };
      offset.goal = x;
      offsetY.goal = y;
      if (calm) {
        offset.x = x;
        offsetY.x = y;
      }
      if (selected >= 0) fovScale.goal = tileFov();
      dirty = true;
    },
    zoomBy,
    resetView() {
      sfx("view.reset");
      zoomGoal.value = 1;
      flyTo(START.yaw, START.pitch, selected >= 0 ? tileFov() : 1);
    },
    resize,
    test: {
      flyTo(y, p) {
        flyTo(y, p, fovScale.goal);
      },
      tile(repo) {
        scene.onScreen(slotOf[repo], probe);
        return { ...probe };
      },
      draw() {
        scene.render(view());
      },
    },
    dispose() {
      cancelAnimationFrame(raf);
      pocket.at("projects:missing-star", false);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      binding.dispose();
      document.removeEventListener("visibilitychange", start);
      pictures.dispose();
      scene.dispose();
    },
  };
}
