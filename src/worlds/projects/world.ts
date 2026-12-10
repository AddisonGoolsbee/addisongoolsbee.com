import { createChimes, type Chimes } from "./chimes";
import { countUpTo, type Projects } from "./data";
import { direction, lonOf, MAX_LAT, regionAt, type Layout } from "./layout";
import { createRig, flyTo, fling, grabScale, look, shortestAngle, stepRig, zoom, MAX_PITCH, MIN_DIST, type Drive } from "./rig";
import { pocket } from "../../pocket";
import { createScene, GAP, GAP_LAT, GAP_LON, R, type View } from "./scene";
import type { Timeline } from "./timeline";

const INTRO_SECONDS = 9;
const FLING_WINDOW = 100;
const TOP = 112;
const MAX_FLING = 3;
const EDGE = 0.12;
const EDGE_RATE = 1.4;
const LOOK_GAIN = 0.5;
const PLAY_SECONDS = 26;

export type Box = [number, number, number, number];

export interface HoverInfo {
  repo: number;
  commit: number | null;
  box: Box;
  touch: boolean;
}

interface Target {
  repo: number;
  commit: number | null;
  star: number;
  label: boolean;
  x: number;
  y: number;
  touch: boolean;
}

export interface WorldEvents {
  select(repo: number | null, commit: number | null): void;
  hover(info: HoverInfo | null): void;
  clock(u: number, playing: boolean, intro: boolean): void;
  ready(): void;
}

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  labels: HTMLElement[];
  years: HTMLElement[];
  now: HTMLElement;
  projects: Projects;
  timeline: Timeline;
  layout: Layout;
  calm: boolean;
  intro: boolean;
  blockers: () => Iterable<Element>;
  events: WorldEvents;
}

export interface World {
  select(repo: number | null): void;
  togglePlay(): void;
  seek(u: number): void;
  skipIntro(): void;
  setMatches(flags: boolean[]): void;
  setPanel(x: number, y: number): void;
  setSound(on: boolean): void;
  zoomBy(delta: number): void;
  resetView(): void;
  resize(): void;
  dispose(): void;
  test: { flyTo(yaw: number, pitch: number, dist: number): void };
}

const MARK_STARS: [number, number][] = [
  [0.15, 0.04],
  [1.75, 0.046],
  [3.05, 0.036],
  [4.6, 0.043],
];

const around = (angle: number, radius: number) =>
  direction(GAP_LON + (Math.cos(angle) * radius) / Math.cos(GAP_LAT), GAP_LAT + Math.sin(angle) * radius).map((x) => x * R * 0.99);

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const introEase = (t: number) => 0.3 * t + 0.7 * (1 - Math.cos(Math.PI * t)) / 2;

const KEYS: Record<string, keyof Drive | "-yaw" | "-pitch" | "-dist"> = {
  KeyW: "dist",
  KeyS: "-dist",
  KeyA: "-yaw",
  KeyD: "yaw",
  ArrowLeft: "-yaw",
  ArrowRight: "yaw",
  ArrowUp: "pitch",
  ArrowDown: "-pitch",
};

function pitchTrack(projects: Projects, layout: Layout, timeline: Timeline) {
  const BINS = 160;
  const sum = new Float64Array(BINS);
  const weight = new Float64Array(BINS);
  for (const c of projects.commits) {
    const p = timeline.warp(timeline.toU(c.time));
    const lat = layout.placed[c.repo][c.index].lat;
    for (let b = 0; b < BINS; b++) {
      const w = Math.exp(-(((b + 0.5) / BINS - p) ** 2) / 0.0006);
      sum[b] += lat * w;
      weight[b] += w;
    }
  }
  const table = Array.from(sum, (s, b) => (weight[b] > 1e-6 ? s / weight[b] : 0));
  return (p: number) => {
    const x = Math.min(BINS - 1, Math.max(0, p * BINS - 0.5));
    const i = Math.min(BINS - 2, Math.floor(x));
    return table[i] + (table[i + 1] - table[i]) * (x - i);
  };
}

function anchors(projects: Projects, layout: Layout) {
  return projects.repos.map((repo) => {
    const region = layout.regions[repo.index];
    const blob = layout.blobs.filter((b) => b.repo === repo.index).sort((a, b) => b.weight - a.weight || b.size - a.size)[0];
    const lon = Math.min(region.lon1, Math.max(region.lon0, blob.lon));
    return { lon, lat: region.lat, top: region.lat + region.height / 2, extent: Math.max(region.height, blob.size * 1.6) };
  });
}

export function createWorld(opts: WorldOptions): World {
  const { canvas, projects, timeline, layout, calm, events } = opts;
  const still = calm || !opts.intro;
  const scene = createScene(canvas, projects, timeline, layout);
  scene.addMark(
    MARK_STARS.map(([a, r]) => around(a, r)),
    Array.from({ length: 48 }, (_, i) => around((i / 48) * Math.PI * 2, 0.025)),
  );
  const gapView: View = { x: 0, y: 0, depth: 0, front: false };
  const repoCount = projects.repos.length;
  const track = pitchTrack(projects, layout, timeline);
  const anchor = anchors(projects, layout);
  const firstU = projects.repos.map((r) => timeline.toU(r.first));
  const topRepos = new Set([...projects.repos].sort((a, b) => b.commits.length - a.commits.length).slice(0, 24).map((r) => r.index));
  const labelPoints = anchor.map((a) => direction(a.lon, a.top + 0.012).map((x) => x * R * 0.97));
  const nowPoint = direction(lonOf(1) + 0.045, 0).map((x) => x * R * 0.97);
  const centerPoints = anchor.map((a) => direction(a.lon, a.lat).map((x) => x * R * 0.97));

  const introStart = timeline.warp(timeline.toU(projects.commits[0].time));
  const startYaw = lonOf(introStart) + 0.06;
  const overview = { yaw: lonOf(0.6), pitch: 0.05, dist: MIN_DIST * 0.9 };
  const rig = still ? createRig(overview.yaw, overview.pitch, overview.dist) : createRig(startYaw, track(introStart) * 0.55, 0.5);
  const emphasis = new Float32Array(repoCount).fill(1);
  let matchesFlags = new Array<boolean>(repoCount).fill(true);
  let selected = -1;
  let hovered = -1;
  let u = still ? 1 : 0;
  let p = still ? 1 : 0;
  let mode: "intro" | "play" | null = still ? null : "intro";
  let modeClock = 0;
  let follow = !still;
  let tween: { from: number; to: number; t: number } | null = null;
  let target: Target | null = null;
  let sentHover = "";
  let flare = 0;
  let frontAlpha = 0;
  let panel = { x: 0, y: 0, tx: 0, ty: 0 };
  let width = 1;
  let height = 1;
  let clock = 0;
  let raf = 0;
  let last = 0;
  let readySent = false;
  let chimes: Chimes | null = null;
  const times = scene.commitRefs.map((c) => c.time);
  const keys = new Set<string>();
  const pointers = new Map<number, { x: number; y: number }>();
  let gesture: { dragged: boolean; startX: number; startY: number; pinch: number; trail: number[][] } | null = null;
  let hoverPoint: { x: number; y: number } | null = null;
  let press: { id: number; x: number; y: number; moved: boolean } | null = null;
  let pending = { yaw: 0, pitch: 0 };
  let looking = false;
  let wheelAnchor: { point: number[]; x: number; y: number; t: number } | null = null;
  let lastInput = -Infinity;
  let hoverDirty = false;

  const view: View = { x: 0, y: 0, depth: 0, front: false };

  const stopCinema = () => {
    follow = false;
    lastInput = clock;
  };

  const pixelAngle = () => scene.vfov() / height;

  const lastU = projects.repos.map((r) => timeline.toU(r.last));

  const timeTo = (goal: number) => {
    mode = null;
    follow = false;
    if (calm) {
      u = goal;
      p = timeline.warp(u);
      tween = null;
    } else tween = { from: p, to: timeline.warp(goal), t: 0 };
  };

  const selectRepo = (repo: number | null) => {
    const had = selected >= 0;
    selected = repo ?? -1;
    target = null;
    if (repo === null) {
      if (had) flyTo(rig, rig.yaw, rig.pitch * 0.6, Math.min(rig.distGoal, 0.05), false);
      return;
    }
    stopCinema();
    if (u < lastU[repo] - 1e-6) timeTo(lastU[repo] >= timeline.toU(projects.commits[projects.commits.length - 1].time) ? 1 : lastU[repo]);
    const a = anchor[repo];
    const dist = 1 - a.extent / (0.5 * scene.vfov());
    flyTo(rig, a.lon, a.lat * 0.92, Math.min(0.72, Math.max(-0.1, dist)), !calm);
  };

  const labelHits: { repo: number; box: Box }[] = [];
  const inside = (b: Box, x: number, y: number, pad: number) => x > b[0] - pad && x < b[2] + pad && y > b[1] - pad && y < b[3] + pad;

  const targetAt = (x: number, y: number, touch: boolean): Target | null => {
    const label = labelHits.find((l) => inside(l.box, x, y, touch ? 6 : 0));
    if (label) return { repo: label.repo, commit: null, star: -1, label: true, x, y, touch };
    const star = scene.commitAt(x, y, touch ? 26 : 14, u);
    if (star >= 0) return { repo: scene.commitRefs[star].repo, commit: scene.commitRefs[star].index, star, label: false, x, y, touch };
    const hit = scene.hitShell(x, y);
    const repo = regionAtShell(hit.lon, hit.lat);
    return repo >= 0 ? { repo, commit: null, star: -1, label: false, x, y, touch } : null;
  };

  const sameTarget = (a: Target | null, b: Target | null) =>
    !!a && !!b && a.repo === b.repo && a.commit === b.commit && a.label === b.label;

  const regionAtShell = (lon: number, lat: number) => {
    const repo = regionAt(layout.regions, lon, lat, 0.012);
    return repo >= 0 && firstU[repo] <= u ? repo : -1;
  };

  const local = (e: PointerEvent | WheelEvent) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const turn = (dYaw: number, dPitch: number) => {
    if (rig.goal && Math.abs(shortestAngle(rig.yaw, rig.goal.yaw)) + Math.abs(rig.goal.pitch - rig.pitch) < 0.02) rig.goal = null;
    if (rig.goal) {
      rig.goal.yaw += dYaw;
      rig.goal.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, rig.goal.pitch + dPitch));
    } else look(rig, dYaw, dPitch);
    hoverDirty = true;
  };

  const edge = (t: number) => (t < EDGE ? -(((EDGE - t) / EDGE) ** 2) : t > 1 - EDGE ? ((t - 1 + EDGE) / EDGE) ** 2 : 0);

  const mouseLook = (dt: number) => {
    if (mode === "intro" || document.hidden) {
      pending = { yaw: 0, pitch: 0 };
      return;
    }
    const take = calm ? 1 : 1 - Math.exp(-dt * 16);
    let dYaw = pending.yaw * take;
    let dPitch = pending.pitch * take;
    pending.yaw -= dYaw;
    pending.pitch -= dPitch;
    if (hoverPoint && !calm) {
      dYaw += edge(hoverPoint.x / width) * EDGE_RATE * grabScale(rig) * dt;
      dPitch -= edge(hoverPoint.y / height) * EDGE_RATE * 0.6 * (1 - rig.dist) * dt;
    }
    looking = Math.abs(dYaw) + Math.abs(dPitch) > 1e-5;
    if (looking) {
      turn(dYaw, dPitch);
      stopCinema();
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    lastInput = clock;
    const pt = local(e);
    if (e.pointerType === "mouse") {
      press = { id: e.pointerId, x: pt.x, y: pt.y, moved: false };
      return;
    }
    pointers.set(e.pointerId, pt);
    rig.vYaw = rig.vPitch = 0;
    if (pointers.size === 1) gesture = { dragged: false, startX: pt.x, startY: pt.y, pinch: 0, trail: [] };
    if (pointers.size === 2 && gesture) {
      const [a, b] = [...pointers.values()];
      gesture.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      gesture.dragged = true;
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const pt = local(e);
    if (e.pointerType === "mouse") {
      if (hoverPoint) {
        const k = pixelAngle() * LOOK_GAIN;
        pending.yaw += (pt.x - hoverPoint.x) * k * grabScale(rig);
        pending.pitch -= (pt.y - hoverPoint.y) * k * (1 - rig.dist);
      }
      if (press && Math.hypot(pt.x - press.x, pt.y - press.y) > 4) press.moved = true;
      hoverPoint = pt;
      hoverDirty = true;
      return;
    }
    const prev = pointers.get(e.pointerId);
    if (!prev || !gesture) return;
    if (pointers.size === 2) {
      const others = [...pointers.entries()].filter(([id]) => id !== e.pointerId).map(([, q]) => q);
      const d = Math.hypot(pt.x - others[0].x, pt.y - others[0].y);
      if (gesture.pinch > 0) zoom(rig, Math.log(d / gesture.pinch) * 0.9);
      gesture.pinch = d;
      const k = pixelAngle() * 0.5;
      look(rig, -(pt.x - prev.x) * k * grabScale(rig), (pt.y - prev.y) * k * (1 - rig.dist));
      stopCinema();
    } else {
      if (!gesture.dragged && Math.hypot(pt.x - gesture.startX, pt.y - gesture.startY) > (e.pointerType === "mouse" ? 4 : 9)) {
        gesture.dragged = true;
        stopCinema();
        target = null;
        hoverDirty = true;
      }
      if (gesture.dragged) {
        const k = pixelAngle();
        const dYaw = -(pt.x - prev.x) * k * grabScale(rig);
        const dPitch = (pt.y - prev.y) * k * (1 - rig.dist);
        look(rig, dYaw, dPitch);
        const now = performance.now();
        gesture.trail.push([now, dYaw, dPitch]);
        while (gesture.trail.length > 1 && now - gesture.trail[0][0] > FLING_WINDOW) gesture.trail.shift();
      }
    }
    pointers.set(e.pointerId, pt);
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === "mouse") {
      if (e.type === "pointerup" && press?.id === e.pointerId && !press.moved) {
        const pt = local(e);
        const hit = targetAt(pt.x, pt.y, false);
        if (hit) {
          target = null;
          events.select(hit.repo, hit.commit);
        }
        hoverDirty = true;
      }
      press = null;
      return;
    }
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (!gesture) return;
    if (pointers.size === 0) {
      if (gesture.dragged) {
        const now = performance.now();
        const recent = gesture.trail.filter(([t]) => now - t < FLING_WINDOW);
        if (!calm && recent.length > 1) {
          const span = Math.max(now - recent[0][0], 16) / 1000;
          const vx = recent.reduce((s, r) => s + r[1], 0) / span;
          const vy = recent.reduce((s, r) => s + r[2], 0) / span;
          const speed = Math.hypot(vx, vy);
          const cap = Math.min(1, MAX_FLING / Math.max(speed, 1e-6));
          fling(rig, vx * cap, vy * cap);
        }
      } else if (e.type === "pointerup") {
        const pt = local(e);
        const touch = e.pointerType !== "mouse";
        const hit = targetAt(pt.x, pt.y, touch);
        if (!hit) {
          target = null;
          events.select(null, null);
        } else if (!touch || (target?.touch && target.repo === hit.repo)) {
          const commit = hit.commit ?? (target?.repo === hit.repo ? target.commit : null);
          target = null;
          events.select(hit.repo, commit);
        } else {
          target = hit;
        }
        hoverDirty = true;
      }
      gesture = null;
    } else if (pointers.size === 1) {
      gesture.pinch = 0;
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const delta = -e.deltaY * scale * (e.ctrlKey ? 0.006 : 0.0011);
    zoom(rig, delta);
    const now = performance.now();
    const pt = local(e);
    if (!wheelAnchor || now - wheelAnchor.t > 300 || Math.hypot(pt.x - wheelAnchor.x, pt.y - wheelAnchor.y) > 24) {
      const hit = scene.hitShell(pt.x, pt.y);
      wheelAnchor = { point: direction(hit.lon, hit.lat).map((x) => x * R * 0.97), x: pt.x, y: pt.y, t: now };
    }
    wheelAnchor.t = now;
    rig.goal = null;
    stopCinema();
  };

  const onPointerLeave = () => {
    hoverPoint = null;
    pending = { yaw: 0, pitch: 0 };
    hoverDirty = true;
  };

  const typing = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
    if (KEYS[e.code]) {
      const target = e.target as HTMLElement | null;
      if (selected >= 0 && (e.code === "ArrowLeft" || e.code === "ArrowRight")) return;
      if (e.code.startsWith("Arrow") && target && target !== document.body && target !== canvas) return;
      keys.add(e.code);
      stopCinema();
      e.preventDefault();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
  const onBlur = () => {
    keys.clear();
    onPointerLeave();
  };

  const drive = (): Drive => {
    const d: Drive = { yaw: 0, pitch: 0, dist: 0 };
    for (const code of keys) {
      const k = KEYS[code];
      if (k.startsWith("-")) d[k.slice(1) as keyof Drive] -= 1;
      else d[k as keyof Drive] += 1;
    }
    return d;
  };

  const updateHover = () => {
    hoverDirty = false;
    if (gesture?.dragged) target = null;
    else if (hoverPoint && !gesture) {
      const hit = targetAt(hoverPoint.x, hoverPoint.y, false);
      target = sameTarget(hit, target) ? { ...target!, x: hoverPoint.x, y: hoverPoint.y } : hit;
    } else if (!target?.touch) target = null;
    if (target && (firstU[target.repo] > u || !matchesFlags[target.repo])) target = null;
    hovered = target?.repo ?? -1;
    const aim = hoverPoint ? `${Math.round(hoverPoint.x)} ${Math.round(hoverPoint.y)}` : "";
    if (canvas.dataset.aim !== aim) canvas.dataset.aim = aim;
    const under = target ? projects.repos[target.repo].name : "";
    if (canvas.dataset.under !== under) canvas.dataset.under = under;
    canvas.style.cursor = gesture?.dragged ? "grabbing" : target ? "pointer" : "default";
    let info: HoverInfo | null = null;
    if (target) {
      let box: Box = [target.x - 16, target.y - 16, target.x + 16, target.y + 16];
      if (target.star >= 0) {
        const i = target.star * 3;
        scene.project(scene.positions[i], scene.positions[i + 1], scene.positions[i + 2], view);
        box = [view.x - 11, view.y - 11, view.x + 11, view.y + 11];
      } else if (target.label) {
        const label = labelHits.find((l) => l.repo === target!.repo);
        if (label) box = label.box;
      }
      info = { repo: target.repo, commit: target.commit, box: box.map(Math.round) as Box, touch: target.touch };
    }
    const key = info ? `${info.repo}:${info.commit}:${info.box.join(",")}:${info.touch}` : "";
    if (key !== sentHover) {
      sentHover = key;
      events.hover(info);
    }
  };

  const advanceTime = (dt: number) => {
    const before = u;
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / 0.9);
      const e = 1 - (1 - tween.t) ** 3;
      p = tween.from + (tween.to - tween.from) * e;
      u = tween.t >= 1 && tween.to >= 1 ? 1 : timeline.unwarp(p);
      if (tween.t >= 1) tween = null;
    }
    if (mode) {
      modeClock += dt;
      if (mode === "intro") {
        const t = Math.min(1, modeClock / INTRO_SECONDS);
        p = Math.max(p, introStart + (1 - introStart) * introEase(t));
      } else {
        p += dt / PLAY_SECONDS;
      }
      u = timeline.unwarp(Math.min(1, p));
      if (p >= 1) {
        u = 1;
        if (mode === "intro" && follow) flyTo(rig, overview.yaw, overview.pitch, overview.dist);
        mode = null;
        follow = false;
      }
    }
    if (chimes && mode && u > before) {
      const end = countUpTo(times, u);
      for (let i = countUpTo(times, before), rung = 0; i < end && rung < 3; i++, rung++) {
        const c = projects.commits[i];
        chimes.ring(layout.placed[c.repo][c.index].lat / MAX_LAT, Math.log2(1 + c.files) / 7);
      }
    }
    const rate = Math.abs(u - before) / Math.max(dt, 1e-3);
    const target = calm ? 0 : Math.min(0.06, rate * 0.9);
    flare += (target - flare) * (1 - Math.exp(-dt * (target > flare ? 20 : 1.6)));
    frontAlpha += ((mode ? 1 : 0) - frontAlpha) * (1 - Math.exp(-dt * 4));
  };

  const lead = () => {
    if (width >= height) return 0.06;
    return -0.11 * 2 * Math.atan(Math.tan(scene.vfov() / 2) * (width / height));
  };

  const holdAnchor = () => {
    if (!wheelAnchor || performance.now() - wheelAnchor.t > 700) return;
    const [x, y, z] = wheelAnchor.point;
    scene.project(x, y, z, view);
    if (!view.front) return;
    const k = pixelAngle() * 0.6;
    look(rig, -(wheelAnchor.x - view.x) * k * grabScale(rig), (wheelAnchor.y - view.y) * k * (1 - rig.dist));
  };

  const cinema = () => {
    if (mode === "play" && !follow && !calm && selected < 0 && clock - lastInput > 3) follow = true;
    if (!follow || !mode) return;
    if (mode === "intro") {
      const t = Math.min(1, modeClock / INTRO_SECONDS);
      rig.goal = null;
      rig.yaw = lonOf(p) + lead();
      rig.pitch = track(p) * 0.55 + 0.03;
      rig.dist = rig.distGoal = 0.5 * (1 - smoothstep(0.55, 1, t));
    } else {
      rig.goal = { yaw: rig.yaw + shortestAngle(rig.yaw, lonOf(p) + lead()), pitch: track(p) * 0.5 };
      rig.bounce = false;
    }
  };

  const pictureLevel = new Float32Array(repoCount);

  const updatePictures = (dt: number) => {
    const pxPerRad = height / scene.vfov();
    const k = 1 - Math.exp(-dt * (calm ? 30 : 4));
    const moving = Math.abs(rig.vYaw) + Math.abs(rig.vPitch) + Math.abs(rig.vDist) > 0.35;
    for (const i of scene.pictureRepos) {
      let want = 0;
      if (firstU[i] <= u && mode !== "intro" && (i === selected || !moving)) {
        const c = centerPoints[i];
        scene.project(c[0], c[1], c[2], view);
        const apparent = (layout.regions[i].height * R * pxPerRad) / Math.max(view.depth, 1) / height;
        const off = Math.max(Math.abs(view.x / width - 0.5), Math.abs(view.y / height - 0.5));
        if (view.front) want = i === selected ? 1 : smoothstep(0.34, 0.5, apparent) * (1 - smoothstep(0.3, 0.45, off)) * Math.min(1, emphasis[i]);
      }
      if (want > 0) scene.loadPicture(i);
      const goal = scene.pictureReady(i) ? want * 0.92 : 0;
      pictureLevel[i] += (goal - pictureLevel[i]) * k;
      if (pictureLevel[i] < 0.002 && goal === 0) pictureLevel[i] = 0;
      scene.setPicture(i, pictureLevel[i]);
    }
  };

  const updateEmphasis = (dt: number) => {
    const k = 1 - Math.exp(-dt * 7);
    for (let i = 0; i < repoCount; i++) {
      let t = matchesFlags[i] ? 1 : 0.1;
      if (selected >= 0) t = i === selected ? 1.55 : t * 0.32;
      else if (hovered === i) t = 1.4;
      emphasis[i] += (t - emphasis[i]) * k;
    }
  };

  const labelState = opts.labels.map(() => ({ shown: false, x: -1, y: -1, w: 0, h: 0 }));
  const bySize = [...projects.repos].sort((a, b) => b.commits.length - a.commits.length).map((r) => r.index);
  const boxes: Box[] = [];
  const yearBoxes: Box[] = [];
  const yearSize: number[][] = [];
  const fixed: Box[] = [];
  const overlaps = (a: Box) => (b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

  const readBlockers = () => {
    fixed.length = 0;
    const origin = canvas.getBoundingClientRect();
    for (const el of opts.blockers()) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) fixed.push([r.left - origin.left - 6, r.top - origin.top - 6, r.right - origin.left + 6, r.bottom - origin.top + 6]);
    }
  };

  const updateLabels = () => {
    const vfov = scene.vfov();
    const pxPerRad = height / vfov;
    readBlockers();
    boxes.length = 0;
    yearBoxes.length = 0;
    labelHits.length = 0;
    const lat = Math.min(1.2, Math.max(-1.2, rig.pitch + vfov * 0.4));
    opts.years.forEach((el, i) => {
      const y = timeline.years[i];
      const pt = direction(lonOf(timeline.warp(y.u)) + 0.006, lat).map((x) => x * R * 0.97);
      scene.project(pt[0], pt[1], pt[2], view);
      let shown = view.front && view.x > -60 && view.x < width + 60 && y.u <= u + 0.002;
      if (shown) {
        if (!yearSize[i]) yearSize[i] = [el.offsetWidth, el.offsetHeight];
        const box: Box = [view.x - 4, view.y - 4, view.x + yearSize[i][0] + 4, view.y + yearSize[i][1] + 4];
        shown = !fixed.some(overlaps(box));
        if (shown) {
          yearBoxes.push(box);
          el.style.transform = `translate3d(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px, 0)`;
        }
      }
      el.style.opacity = shown ? "1" : "0";
    });
    const rest = bySize.filter((i) => i !== selected && i !== hovered);
    const order = [selected, hovered, ...rest.filter((i) => labelState[i].shown), ...rest.filter((i) => !labelState[i].shown)].filter((i) => i >= 0);
    for (const i of order) {
      const el = opts.labels[i];
      const state = labelState[i];
      const pt = labelPoints[i];
      scene.project(pt[0], pt[1], pt[2], view);
      const region = layout.regions[i];
      const apparent = (region.height * R * pxPerRad) / Math.max(view.depth, 1);
      const big = topRepos.has(i) || apparent > 16 || i === selected || i === hovered;
      const lx = view.x;
      let ly = view.y;
      const depth = view.depth;
      const labelFront = view.front;
      const c = centerPoints[i];
      scene.project(c[0], c[1], c[2], view);
      const centerOnScreen = view.front && view.x > 0 && view.x < width && view.y > TOP && view.y < height;
      if (centerOnScreen && (!labelFront || ly < TOP)) ly = TOP;
      const onScreen = (labelFront || centerOnScreen) && lx > -80 && lx < width + 80 && ly > -40 && ly < height + 40;
      let shown = firstU[i] <= u && onScreen && big && matchesFlags[i];
      if (shown) {
        if (!state.w) [state.w, state.h] = [el.offsetWidth, el.offsetHeight];
        const scale = Math.min(1.15, Math.max(0.8, 70 / depth));
        const w = state.w * scale + 6;
        const h = state.h * scale + 4;
        let sx = lx;
        const box: Box = [lx - w / 2, ly - h, lx + w / 2, ly];
        const nudge = Math.max(4 - box[0], 0) + Math.min(width - 4 - box[2], 0);
        box[0] += nudge;
        box[2] += nudge;
        sx += nudge;
        const under = fixed.find(overlaps(box));
        if (under && under[1] < height / 3) {
          const dy = under[3] - box[1];
          box[1] += dy;
          box[3] += dy;
          ly += dy;
        }
        const hits = overlaps(box);
        shown = lx > 0 && lx < width && !fixed.some(hits) && !boxes.some(hits) && (i === selected || i === hovered || !yearBoxes.some(hits));
        if (shown) {
          boxes.push(box);
          labelHits.push({ repo: i, box: [box[0] + 3, box[1] + 2, box[2] - 3, box[3] - 2] });
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${ly.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
          const cx = Math.round(view.x);
          const cy = Math.round(view.y);
          if (cx !== state.x || cy !== state.y) {
            el.dataset.x = String(cx);
            el.dataset.y = String(cy);
            state.x = cx;
            state.y = cy;
          }
        }
      }
      if (shown !== state.shown) {
        el.dataset.shown = String(shown);
        state.shown = shown;
      }
    }
    scene.project(nowPoint[0], nowPoint[1], nowPoint[2], view);
    const nowShown = view.front && u >= 1;
    if (nowShown) opts.now.style.transform = `translate3d(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    opts.now.style.opacity = nowShown ? "1" : "0";
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    clock += dt;
    advanceTime(dt);
    cinema();
    holdAnchor();
    mouseLook(dt);
    stepRig(rig, drive(), dt);
    scene.project(GAP[0], GAP[1], GAP[2], gapView);
    const facing = gapView.front && Math.hypot(gapView.x / width - 0.5, gapView.y / height - 0.5) < 0.12;
    pocket.at("projects:missing-star", facing && mode !== "intro");
    panel.x += (panel.tx - panel.x) * (1 - Math.exp(-dt * 9));
    panel.y += (panel.ty - panel.y) * (1 - Math.exp(-dt * 9));
    if (hoverDirty || hoverPoint || target) updateHover();
    updateEmphasis(dt);
    updatePictures(dt);
    scene.render(rig, {
      time: u,
      flare,
      clock,
      front: lonOf(timeline.warp(u)),
      frontAlpha,
      emphasis,
      offsetX: Math.round(panel.x),
      offsetY: Math.round(panel.y),
    });
    updateLabels();
    const pose = `${rig.yaw.toFixed(2)} ${rig.pitch.toFixed(2)} ${rig.dist.toFixed(2)}`;
    if (pose !== canvas.dataset.pose) canvas.dataset.pose = pose;
    const still = String(!mode && !tween && !looking && Math.abs(rig.vYaw) + Math.abs(rig.vPitch) + Math.abs(rig.vDist) < 0.003 && Math.abs(rig.dist - rig.distGoal) < 0.002);
    if (still !== canvas.dataset.still) canvas.dataset.still = still;
    events.clock(u, mode !== null, mode === "intro");
    if (!readySent) {
      readySent = true;
      events.ready();
    }
  };

  const start = () => {
    cancelAnimationFrame(raf);
    chimes?.pause(document.hidden);
    if (document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    scene.resize(width, height, Math.min(window.devicePixelRatio || 1, 2));
    labelState.forEach((state) => (state.w = 0));
    yearSize.length = 0;
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", start);
  resize();
  start();

  return {
    select: selectRepo,
    togglePlay() {
      if (mode) {
        mode = null;
        follow = false;
        return;
      }
      if (p >= 1) p = 0;
      if (u >= 1) u = 0;
      mode = "play";
      modeClock = 0;
      follow = !calm && selected < 0;
    },
    seek(value) {
      mode = null;
      follow = false;
      tween = null;
      u = Math.min(1, Math.max(0, value));
      p = timeline.warp(u);
      flyTo(rig, lonOf(p) - 0.1, track(p) * 0.5, Math.min(rig.distGoal, 0.2), false);
    },
    skipIntro() {
      if (mode !== "intro") return;
      mode = null;
      follow = false;
      u = p = 1;
      flyTo(rig, overview.yaw, overview.pitch, overview.dist);
    },
    setMatches(flags) {
      matchesFlags = flags;
    },
    setSound(on) {
      if (on && !chimes) chimes = createChimes();
      if (!on && chimes) {
        chimes.dispose();
        chimes = null;
      }
    },
    setPanel(x, y) {
      panel.tx = x;
      panel.ty = y;
      if (calm) panel = { x, y, tx: x, ty: y };
    },
    zoomBy(delta) {
      zoom(rig, delta);
      rig.goal = null;
      stopCinema();
    },
    resetView() {
      stopCinema();
      flyTo(rig, overview.yaw, overview.pitch, overview.dist, !calm);
    },
    resize,
    test: {
      flyTo(yaw, pitch, dist) {
        stopCinema();
        flyTo(rig, yaw, pitch, dist, false);
      },
    },
    dispose() {
      cancelAnimationFrame(raf);
      pocket.at("projects:missing-star", false);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", start);
      chimes?.dispose();
      scene.dispose();
    },
  };
}
