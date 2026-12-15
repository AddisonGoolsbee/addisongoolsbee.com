import * as THREE from "three";
import { createCaptions } from "./captions";
import { languageColor } from "./colors";
import { importance, type Repo } from "./data";
import { arrivalFind, childSeat, LAYER, PARENT } from "./layers";
import { createPictures } from "./pictures";
import { BAND, createScene, NEST, type Box, type Nest } from "./scene";
import { direction, layout as makeLayout, R, separation, shortestAngle, START, wrap } from "./sphere";
import { Controls, LOOK, Look, MOVE_KEYS, bindLook } from "../../engine/look";
import { pocket } from "../../pocket";
import { palette } from "../../palette";

const POLISHED = "polished-sky";
const SHINE = { sweep: 1.6, every: 9 };
import { sfx, zoomCue } from "../../engine/sound";

const DEG = Math.PI / 180;
const MAX_PITCH = 1.52;
const KEY_TURN = 1.2;
const ZOOM = { min: 0.42, max: 1.3 };
const KEEP = 120;
const LARGE_AT = 560;
const Y_OUT = R * 2.3;
const Y_END = R * (NEST - 1);
const ORBIT_MAX = 1.1;
const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const across = (degrees: number, aspect: number) => (2 * Math.atan(Math.tan((degrees * DEG) / 2) / aspect)) / DEG;
const SHOT_W = 1024;
const TRIP_STEP = 80;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const outCubic = (t: number) => 1 - (1 - Math.min(1, t)) ** 3;

function solve(f: (x: number) => number, lo: number, hi: number) {
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function pageFit(w: number, h: number, aspect: number) {
  const cy = (BAND * h) / 2;
  const halfU = (x: number) => {
    const z = -(Math.sin(cy) ** 2) - Math.cos(cy) ** 2 * Math.cos(x);
    return (Math.cos(cy) * Math.sin(x)) / -z;
  };
  const ratio = (ex: number, ey: number) => halfU(ex) / Math.tan(ey);
  const tall = ((1 - BAND) * h) / 2;
  if (ratio(w / 2, tall) >= aspect) return { ex: solve((ex) => aspect - ratio(ex, tall), 0, w / 2), ey: tall, cy };
  return { ex: w / 2, ey: solve((ey) => ratio(w / 2, ey) - aspect, 1e-4, tall), cy };
}

export interface HoverInfo {
  repo: number;
  box: Box;
}

export interface WorldEvents {
  select(repo: number | null): void;
  hover(info: HoverInfo | null): void;
  ready(): void;
  home(): void;
  pinned(quad: number[], front: boolean): void;
}

export type Trip = "page" | "sphere";

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  repos: Repo[];
  calm: boolean;
  entry: { yaw: number; pitch: number } | null;
  fromPage: boolean;
  events: WorldEvents;
}

export interface World {
  select(repo: number | null): void;
  setPanel(x: number, y: number, width: number, height: number): void;
  zoomBy(delta: number): void;
  resetView(): void;
  resize(): void;
  travel(to: Trip, ms: number): Promise<boolean>;
  pin(on: boolean): void;
  homeQuad(): { quad: number[]; front: boolean };
  shoot(draw: (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => Promise<void>): Promise<void>;
  pictured(): Promise<void>;
  dispose(): void;
  test: {
    flyTo(yaw: number, pitch: number): void;
    tile(repo: number): { x: number; y: number; size: number; front: boolean };
    port(): { x: number; y: number; front: boolean };
    gap(): { lon: number; lat: number };
    ball(): { x: number; y: number; r: number; front: boolean };
    home(): { quad: number[]; front: boolean; trip: Trip | null; shot: boolean; lon: number; lat: number };
    shotPixel(x: number, y: number): number[] | null;
    unpictured(): number;
    bands(): { name: string; quad: number[]; front: boolean }[];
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
  const plan = makeLayout(repos.map((r) => ({ weight: importance(r), time: r.first })));
  const grid = { slots: plan.slots, rows: plan.rows };
  const home = repos.findIndex((r) => r.name === "addisongoolsbee.com");
  const captions = createCaptions(repos);
  const scene = createScene(canvas, plan, home, captions);
  const slotOf = repos.map((_, i) => i);
  const repoOf = slotOf;
  repos.forEach((r, i) => scene.setFrame(i, languageColor(r.language)));
  const GAP = direction(plan.gap.lon, plan.gap.lat).map((x) => x * R);
  const rowOf = (slot: number) => plan.rows[plan.slots[slot].row];

  const entering = !!opts.entry && !calm;
  const homeAt = plan.slots[home];
  const startYaw = opts.fromPage ? homeAt.lon : opts.entry ? wrap(START.yaw - opts.entry.yaw) : START.yaw;
  const startPitch = opts.fromPage ? homeAt.lat : opts.entry ? Math.max(-MAX_PITCH, Math.min(MAX_PITCH, opts.entry.pitch)) : START.pitch;
  const yaw = spring(startYaw);
  const pitch = spring(startPitch, entering ? START.pitch : startPitch);
  const zoomGoal = { value: 1 };
  const fovScale = spring(calm ? 1 : entering ? 1.9 : 1.25, 1);
  let flying = entering;
  const pop = grid.slots.map((s) => (calm || opts.fromPage ? spring(1) : spring(0, 1, 0.12 + separation(s.lon, s.lat, startYaw, startPitch) * (entering ? 0.16 : 0.24))));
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
  let streaming = false;
  const gapView = { x: 0, y: 0, front: false };
  const ballView = { x: 0, y: 0, r: 0, front: false };
  const probe = { x: 0, y: 0, size: 0, front: false };

  const pictures = createPictures(repos, {
    show(repo, texture) {
      if (repo === home) return;
      scene.setPicture(slotOf[repo], texture);
      dirty = true;
    },
    upload: (texture) => scene.upload(texture),
  });
  void captions.ready.then(() => (dirty = true));

  let loops = 0;
  let looped = pocket.found(LAYER.loop);
  let polished = pocket.found(POLISHED);
  let shineAt = polished && !calm ? 1.2 : Infinity;
  const unpolish = pocket.on("discover", ({ id }) => {
    if (id !== POLISHED || calm) return;
    polished = true;
    shineAt = Math.min(shineAt, 0.3);
  });
  let out = false;
  let found = false;
  let diving: "flying" | "falling" | null = null;
  const journey = spring(-1);
  const orbit = { yaw: 0, pitch: 0 };
  const qStart = new THREE.Quaternion();
  const qUp = new THREE.Quaternion();
  const qDown = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)));
  const qOrbit = new THREE.Quaternion();
  const qId = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 70, offsetX: 0, offsetY: 0 };
  const nest = (): Nest => {
    const child = childSeat(looped);
    return { parent: PARENT, child, grandchild: child, reveal: out ? smooth(journey.x) : 0 };
  };

  const baseFov = () => Math.min(95, Math.max(50, across(100, width / height)));
  const fov = () => baseFov() * fovScale.x;
  const pixelAngle = () => (fov() * DEG) / height;

  const view = () => ({ yaw: yaw.x, pitch: pitch.x, fov: fov() });

  const fit = () => pageFit(rowOf(home).w, rowOf(home).h, width / height);
  const pagePose = () => {
    const f = fit();
    return { yaw: homeAt.lon, pitch: homeAt.lat + f.cy, fov: (2 * f.ey) / DEG };
  };
  type Pose = ReturnType<typeof pagePose>;
  let trip: { to: Trip; at: number; ms: number; from: Pose & { ox: number; oy: number }; done: (finished: boolean) => void } | null = null;
  let pinned = false;
  let shot: THREE.Texture | null = null;
  let shooting = 0;
  let alive = true;
  const quad = new Array<number>(8).fill(0);
  let quadFront = false;

  const shotArea = (cw: number, ch: number): [number, number, number, number] => {
    const f = fit();
    const row = rowOf(home);
    return [(0.5 - f.ex / row.w) * cw, (0.5 - (f.cy + f.ey) / row.h) * ch, (2 * f.ex * cw) / row.w, (2 * f.ey * ch) / row.h];
  };

  const homeQuad = () => {
    const f = fit();
    const q = new Array<number>(8);
    place();
    scene.render(pose, nest());
    const front = scene.quad(home, -f.ex, f.ex, f.cy - f.ey, f.cy + f.ey, q);
    return { quad: q, front };
  };

  const ride = (p: number) => {
    const t = trip!;
    const goal = t.to === "page" ? pagePose() : { ...pagePose(), fov: baseFov() };
    const turn = t.to === "page" ? outCubic(p / 0.6) : outCubic(p);
    yaw.x = yaw.goal = wrap(t.from.yaw + shortestAngle(t.from.yaw, goal.yaw) * turn);
    pitch.x = pitch.goal = t.from.pitch + (goal.pitch - t.from.pitch) * turn;
    yaw.v = pitch.v = 0;
    const l0 = Math.log(Math.tan((t.from.fov * DEG) / 2));
    const l1 = Math.log(Math.tan((goal.fov * DEG) / 2));
    fovScale.x = fovScale.goal = (2 * Math.atan(Math.exp(l0 + (l1 - l0) * inOut(p)))) / DEG / baseFov();
    fovScale.v = 0;
    offset.x = offset.goal = t.from.ox * (1 - turn);
    offsetY.x = offsetY.goal = t.from.oy * (1 - turn);
    offset.v = offsetY.v = 0;
    if (p < 1) return;
    trip = null;
    if (t.to === "sphere") {
      zoomGoal.value = 1;
      fovScale.x = fovScale.goal = 1;
    }
    t.done(true);
  };

  const inside = (q: THREE.Quaternion, y: number, p: number) => q.setFromEuler(euler.set(p, -y, 0, "YXZ"));

  const place = () => {
    pose.fov = fov();
    pose.offsetX = offset.x;
    pose.offsetY = offsetY.x;
    if (!out) {
      pose.position.set(0, 0, 0);
      inside(pose.quaternion, yaw.x, pitch.x);
      return;
    }
    const u = journey.x;
    const y = u < 0 ? Y_OUT * smooth(u + 1) : Y_OUT + (Y_END - Y_OUT) * smooth(u);
    if (u < -0.5) pose.quaternion.slerpQuaternions(qStart, qUp, smooth((u + 1) / 0.5));
    else if (u < 0) pose.quaternion.slerpQuaternions(qUp, qDown, smooth((u + 0.5) / 0.5));
    else pose.quaternion.copy(qDown);
    qOrbit.setFromEuler(euler.set(orbit.pitch, orbit.yaw, 0, "YXZ"));
    qOrbit.slerp(qId, u < 0 ? 1 - smooth(u + 1) : smooth(u));
    pose.position.set(0, y, 0).applyQuaternion(qOrbit);
    pose.quaternion.premultiply(qOrbit);
  };

  const climb = () => {
    out = true;
    found = false;
    if (selected >= 0) events.select(null);
    setHovered(-1);
    sendHover();
    inside(qStart, yaw.x, pitch.x);
    inside(qUp, yaw.x, Math.PI / 2);
    orbit.yaw = orbit.pitch = 0;
    journey.x = -1;
    journey.v = 0;
    journey.goal = 0;
    if (calm) journey.x = 0;
    canvas.dataset.out = "true";
    canvas.dataset.still = "false";
    dirty = true;
  };

  const land = (up: boolean) => {
    out = false;
    canvas.dataset.out = "false";
    if (up) {
      const seat = scene.seat(PARENT);
      loops++;
      looped = true;
      canvas.dataset.looped = "true";
      yaw.x = yaw.goal = wrap(seat.lon);
      pitch.x = pitch.goal = seat.lat;
      const find = arrivalFind(loops);
      if (find) pocket.unlock(find);
    } else {
      pitch.x = pitch.goal = MAX_PITCH;
      if (diving) pocket.unlock(LAYER.inside);
    }
    diving = null;
    yaw.v = pitch.v = 0;
    flying = false;
    canvas.dataset.loops = String(loops);
    dirty = true;
  };

  const fall = () => {
    diving = "falling";
    out = true;
    found = true;
    inside(qStart, yaw.x, MAX_PITCH);
    inside(qUp, yaw.x, Math.PI / 2);
    orbit.yaw = orbit.pitch = 0;
    journey.x = 1;
    journey.v = 0;
    journey.goal = -1;
    if (calm) journey.x = -1;
    canvas.dataset.out = "true";
    canvas.dataset.still = "false";
    dirty = true;
  };

  const tileFov = () => {
    const availW = Math.max(160, width - panel.w);
    const availH = Math.max(160, height - panel.h);
    const aspect = width / height;
    const row = rowOf(Math.max(0, selected));
    const hNeeded = (row.w / 0.66) * (width / availW);
    const fromWidth = (2 * Math.atan(Math.tan(hNeeded / 2) / aspect)) / DEG;
    const fromHeight = ((row.h / 0.5) * (height / availH)) / DEG;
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
    if (out && repo !== null) land(false);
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
      pictures.want(repoOf[selected], "tile2x");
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
    if (!flying || diving) return;
    flying = false;
    yaw.goal = yaw.x;
    pitch.goal = pitch.x;
    yaw.v = pitch.v = 0;
  };

  const steer = (dt: number) => {
    if (calm && look.coasting) look.set(look.yaw, look.pitch);
    look.update(dt);
    const scale = look.input === "touch" ? (pixelAngle() * width) / LOOK.touchSpan : 1;
    const pinching = pointers.size > 1;
    const dYaw = pinching ? 0 : (look.yaw - seen.yaw) * scale;
    const dPitch = pinching ? 0 : -(look.pitch - seen.pitch) * scale;
    seen = { yaw: look.yaw, pitch: look.pitch };
    keys.read(held);
    const kYaw = held.x * KEY_TURN * dt * fovScale.x;
    const kPitch = held.z * KEY_TURN * 0.7 * dt * fovScale.x;
    if ((!dYaw && !dPitch && !kYaw && !kPitch) || diving || trip) return false;
    if (out) {
      orbit.yaw = Math.max(-ORBIT_MAX, Math.min(ORBIT_MAX, orbit.yaw - (dYaw + kYaw) * 1.6));
      orbit.pitch = Math.max(-ORBIT_MAX, Math.min(ORBIT_MAX, orbit.pitch - (dPitch + kPitch) * 1.6));
      return true;
    }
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
    const pickable = pointer && !out && !flying && !trip && !look.dragging && !look.coasting && pointers.size === 0;
    const under = pickable ? scene.pick(pointer!.x, pointer!.y) : -1;
    setHovered(pinned && under === home ? -1 : under);
    const free = pointer && !diving && !look.dragging && pointers.size === 0 && hovered < 0;
    const ball = free && (out ? journey.goal >= 0 && onBall(pointer!.x, pointer!.y, null) : looped && !flying && onBall(pointer!.x, pointer!.y, "gap"));
    canvas.style.cursor = look.dragging ? "grabbing" : hovered >= 0 || ball ? "pointer" : "grab";
    sendHover();
  };

  const aim = () => (trip?.to === "sphere" ? { ...pagePose(), fov: baseFov() } : view());
  const inView = (v: Pose) => {
    const halfDiag = (Math.hypot(1, width / height) * v.fov * DEG) / 2;
    return plan.slots.flatMap((s, slot) => ((slot === home && slot !== selected) || (!out && separation(s.lon, s.lat, v.yaw, v.pitch) > halfDiag + rowOf(slot).w) ? [] : [slot]));
  };
  const waiting: (() => void)[] = [];
  const settle = () => {
    if (!waiting.length || !inView(aim()).every((slot) => pictures.settled(repoOf[slot]))) return;
    pictures.hurry(false);
    waiting.splice(0).forEach((done) => done());
  };

  const loadVisible = () => {
    const v = aim();
    for (const slot of inView(v)) {
      scene.onScreen(slot, probe);
      const big = !out && probe.size * Math.min(2, window.devicePixelRatio || 1) > LARGE_AT;
      pictures.want(repoOf[slot], big || slot === selected ? "tile2x" : "tile");
    }
    pictures.trim(KEEP, (repo) => {
      const s = plan.slots[slotOf[repo]];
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

  const onBall = (x: number, y: number, which: "gap" | null) => {
    scene.ball(which, ballView);
    return ballView.front && Math.hypot(x - ballView.x, y - ballView.y) < Math.max(ballView.r, 18);
  };

  const choose = (x: number, y: number) => {
    if (diving || trip) return;
    if (out) {
      if (journey.goal >= 0 && onBall(x, y, null)) zoomBy(-1);
      return;
    }
    const slot = scene.pick(x, y);
    const port = slot < 0 && scene.pickPort(x, y);
    const gap = slot < 0 && !port && looped && onBall(x, y, "gap");
    if (pocket.use()) return;
    if (slot === home) events.home();
    else if (slot >= 0) events.select(repoOf[slot]);
    else if (port) climb();
    else if (gap) {
      if (selected >= 0) events.select(null);
      diving = "flying";
      const g = scene.seat("gap");
      flyTo(g.lon, g.lat, 1);
    }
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
    if (diving || trip) return;
    if (out) {
      if (journey.goal < 0 && delta > 0) return;
      journey.goal = delta < 0 && journey.goal <= 0 ? -1 : Math.min(1, Math.max(0, journey.goal + delta * 0.75));
      if (calm) journey.x = journey.goal;
      dirty = true;
      return;
    }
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
    const raw = Math.max(0, now - last);
    const dt = Math.min(0.05, raw / 1000);
    last = now;
    let changed = steer(dt);
    if (trip) {
      trip.at += Math.min(TRIP_STEP, raw);
      ride(trip.ms ? Math.min(1, trip.at / trip.ms) : 1);
      changed = true;
    }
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
    if (diving === "flying" && !flying) fall();
    shineAt -= dt;
    if (shineAt < 0) {
      const t = -shineAt / SHINE.sweep;
      scene.shine(t < 1 ? yaw.x - 1.4 + t * 2.8 : null);
      if (t >= 1) shineAt = polished ? SHINE.every : Infinity;
      changed = true;
    }
    if (out && (journey.x !== journey.goal || journey.v)) {
      step(journey, dt, 9, 1);
      changed = true;
    }
    if (out && !found && journey.x > -0.02) {
      found = true;
      pocket.unlock(LAYER.outside);
    }
    if (out && journey.goal === 1 && journey.x > 0.999) land(true);
    else if (out && journey.goal === -1 && journey.x < -0.995) land(false);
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
    if (changed || loadClock <= 0 || streaming) {
      loadVisible();
      loadClock = 0.25;
    }
    const rendering = changed || dirty;
    if (rendering) {
      place();
      scene.render(pose, nest());
      updateHover();
      if (pinned) {
        const f = fit();
        quadFront = scene.quad(home, -f.ex, f.ex, f.cy - f.ey, f.cy + f.ey, quad);
        events.pinned(quad, quadFront);
      }
      scene.project(GAP, gapView);
      const facing = !out && gapView.front && Math.hypot(gapView.x / width - 0.5, gapView.y / height - 0.5) < 0.12;
      pocket.at("projects:missing-star", facing);
      dirty = false;
      canvas.dataset.pose = `${yaw.x.toFixed(2)} ${pitch.x.toFixed(2)} ${fov().toFixed(1)}`;
    }
    streaming = pictures.pump();
    if (streaming) dirty = true;
    settle();
    const still = String(!rendering && !pictures.busy && !look.dragging && !look.coasting && !trip && !shooting);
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
  if (opts.fromPage) {
    const p = pagePose();
    yaw.x = yaw.goal = p.yaw;
    pitch.x = pitch.goal = p.pitch;
    fovScale.x = fovScale.goal = p.fov / baseFov();
    pinned = true;
  }
  if (calm) grid.slots.forEach((_, slot) => scene.style(slot, { scale: 1, lift: 0, glow: 0, dim: 0 }));
  canvas.dataset.loops = "0";
  canvas.dataset.looped = String(looped);
  canvas.dataset.out = "false";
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
    pictured: () =>
      new Promise<void>((done) => {
        waiting.push(done);
        pictures.hurry(true);
        dirty = true;
      }),
    travel(to, ms) {
      trip?.done(false);
      if (out || diving) {
        diving = null;
        land(false);
      }
      if (to === "page") {
        setHovered(-1);
        sendHover();
      }
      return new Promise<boolean>((done) => {
        trip = { to, at: 0, ms, from: { yaw: yaw.x, pitch: pitch.x, fov: fov(), ox: offset.x, oy: offsetY.x }, done };
        canvas.dataset.still = "false";
        dirty = true;
        if (!ms) ride(1);
      });
    },
    homeQuad,
    pin(on) {
      pinned = on;
      if (on) setHovered(-1);
      dirty = true;
    },
    async shoot(draw) {
      shooting++;
      canvas.dataset.still = "false";
      try {
        const row = rowOf(home);
        const cw = Math.round(SHOT_W * Math.min(1.5, Math.max(1, window.devicePixelRatio || 1)));
        const ch = Math.round((cw * row.h) / row.w);
        const c = document.createElement("canvas");
        c.width = cw;
        c.height = ch;
        const g = c.getContext("2d")!;
        g.fillStyle = palette.night;
        g.fillRect(0, 0, cw, ch);
        await draw(g, ...shotArea(cw, ch));
        if (!alive) return;
        const texture = new THREE.CanvasTexture(c);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        scene.upload(texture);
        scene.setPicture(home, texture);
        shot?.dispose();
        shot = texture;
        canvas.dataset.shot = "true";
        dirty = true;
      } finally {
        shooting--;
      }
    },
    resetView() {
      sfx("view.reset");
      if (diving || trip) return;
      if (out) {
        zoomBy(-1);
        return;
      }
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
      port() {
        scene.project([0, R, 0], gapView);
        return { ...gapView };
      },
      gap: () => ({ lon: plan.gap.lon, lat: plan.gap.lat }),
      ball() {
        scene.ball(out ? null : "gap", ballView);
        return { ...ballView };
      },
      home() {
        return { ...homeQuad(), trip: trip?.to ?? null, shot: !!shot, lon: homeAt.lon, lat: homeAt.lat };
      },
      bands: () =>
        plan.slots.map((_, slot) => {
          const { w, h } = rowOf(slot);
          const q = new Array<number>(8);
          const front = scene.quad(slot, -w / 2, w / 2, -h / 2, -h / 2 + BAND * h, q);
          return { name: repos[repoOf[slot]].name, quad: q, front };
        }),
      unpictured: () => inView(aim()).filter((slot) => !pictures.settled(repoOf[slot])).length,
      shotPixel(px, py) {
        const c = shot?.image as HTMLCanvasElement | undefined;
        if (!c) return null;
        const [x, y, w, h] = shotArea(c.width, c.height);
        return Array.from(c.getContext("2d")!.getImageData(Math.floor(x + (px * w) / window.innerWidth), Math.floor(y + (py * h) / window.innerHeight), 1, 1).data);
      },
      draw() {
        place();
        scene.render(pose, nest());
      },
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      shot?.dispose();
      unpolish();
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
