import * as THREE from "three";
import { palette } from "../../palette";
import { buildAntechamber, flicker } from "./antechamber";
import { buildArchive, LADDER } from "./archive";
import { VaultAudio } from "./audio";
import { CABINET, createCabinet } from "./cabinet";
import { VaultDoor, type DoorEvent } from "./door";
import { disposeTree, glowTexture, hash } from "./geo";
import { Input } from "./input";
import {
  ANTE,
  ARCADE_ANGLE,
  ARCHIVE,
  aroundArchive,
  COLUMN,
  CRATES,
  deg,
  DOOR,
  DOOR_BLOCK,
  DOOR_FRONT,
  EYE,
  FACE_BLOCKS,
  FACE_Z,
  LADDER_ANGLE,
  PEDESTAL_R,
  SWUNG_DOOR,
  TUNNEL,
  VERSION_ANGLES,
} from "./layout";
import { DialDrag, lockedAt, openLock, pull, step, type Lock, type LockEvent } from "./lock";
import { combination, footprints, muralAim, muralEye, mushrooms } from "./puzzle";
import { createVersionDoor, OPENING, type VersionDoor } from "./versionDoors";
import { archiveVersions } from "./versions";
import { slide, type Area, type WalkMap } from "./walk";

export type Phase = "fall" | "walk" | "dial" | "inspect" | "cutscene" | "leaving";

export interface HudState {
  phase: Phase;
  prompt: string | null;
  lock: "locked" | "open";
  entered: string;
  dial: number;
  target: string;
  area: "antechamber" | "tunnel" | "archive";
  highfives: string;
  fade: string | null;
  ready: boolean;
}

export interface VaultOptions {
  canvas: HTMLCanvasElement;
  solved: boolean;
  spawn: string | null;
  reducedMotion: boolean;
  touch: boolean;
  highfives: Promise<number>;
  hud(state: Partial<HudState>): void;
  solvedNow(): void;
  leave(route: string, spot: string | null): void;
}

interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

interface Interactable {
  id: string;
  label: string;
  at: THREE.Vector3;
  reach: number;
  look: boolean;
  pick?: THREE.Object3D;
  enabled(): boolean;
  act(): void;
}

const FALL_FROM = 19;
const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const lookAt = (from: THREE.Vector3Like, to: THREE.Vector3Like) => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
};

export function createVault(opts: VaultOptions) {
  const calm = opts.reducedMotion;
  const renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(palette.space);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(palette.space, 9, 34);
  const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 80);
  camera.rotation.order = "YXZ";

  const glowTex = glowTexture();
  const audio = new VaultAudio();
  const ante = buildAntechamber(glowTex);
  scene.add(ante.group);
  const archive = buildArchive(glowTex);
  scene.add(archive.group);

  scene.add(new THREE.HemisphereLight("#3a4670", "#1c1812", 1.1));
  const doorLight = new THREE.PointLight("#ffd08a", 14, 16, 1.4);
  doorLight.position.set(1.2, 3.9, -2.2);
  scene.add(doorLight);
  const archiveLight = new THREE.PointLight("#ffd9a0", 0, 18, 1.2);
  archiveLight.position.set(ARCHIVE.x, 4.6, ARCHIVE.z + 2);
  scene.add(archiveLight);

  let lock: Lock = opts.solved ? openLock(combination) : lockedAt(0);
  const drag = new DialDrag();
  let rawDial = 0;
  let flash: { kind: "wrong" | "right"; t: number } | null = null;
  const door = new VaultDoor((e, i) => doorEvent(e, i ?? 0));
  scene.add(door.pivot);
  if (lock.open) door.setOpen();
  door.showTumblers(lock.entered, lock.value);

  const versionDoors: { door: VersionDoor; angle: number; facing: number; x: number; z: number }[] = archiveVersions.map((v, i) => {
    const d = createVersionDoor(v, (s, k) => audio.play(s, k), glowTex);
    const p = aroundArchive(VERSION_ANGLES[i], ARCHIVE.r);
    d.group.position.set(p.x, 0, p.z);
    d.group.rotation.y = p.facing;
    scene.add(d.group);
    return { door: d, angle: VERSION_ANGLES[i], facing: p.facing, x: p.x, z: p.z };
  });
  const cabinet = createCabinet((s) => audio.play(s));
  const cab = aroundArchive(ARCADE_ANGLE, ARCHIVE.r);
  cabinet.group.position.set(cab.x, 0, cab.z);
  cabinet.group.rotation.y = cab.facing;
  scene.add(cabinet.group);

  const motes = (() => {
    const n = 160;
    const pts = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const inArchive = i % 2 === 1;
      const a = hash(i, 1) * Math.PI * 2;
      const r = Math.sqrt(hash(i, 2)) * (inArchive ? 7.5 : 5.8);
      pts.set([Math.sin(a) * r, 0.3 + hash(i, 3) * 4, (inArchive ? ARCHIVE.z : 0) - Math.cos(a) * r], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const m = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.035, color: "#ffe3a8", transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    scene.add(m);
    return { points: m, home: pts.slice() };
  })();

  const burst = (() => {
    const n = 64;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const mat = new THREE.PointsMaterial({ size: 0.16, map: glowTex, color: "#cfc6b3", transparent: true, opacity: 0, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const dirs = new Float32Array(n * 3);
    const origin = new Float32Array(n * 3);
    let t = -1;
    let life = 1;
    return {
      ring(cx: number, cy: number, cz: number, radius: number, plane: "floor" | "door", speed: number) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + hash(i) * 0.2;
          const s = speed * (0.6 + hash(i, 1) * 0.8);
          if (plane === "floor") {
            origin.set([cx + Math.cos(a) * radius, cy + 0.05, cz + Math.sin(a) * radius], i * 3);
            dirs.set([Math.cos(a) * s, 0.3 + hash(i, 2) * 0.5, Math.sin(a) * s], i * 3);
          } else {
            origin.set([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, cz], i * 3);
            dirs.set([Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6, s * (0.6 + hash(i, 3))], i * 3);
          }
        }
        t = 0;
        life = plane === "floor" ? 1.3 : 2.2;
      },
      update(dt: number) {
        if (t < 0) return;
        t += dt;
        const attr = geo.getAttribute("position") as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const k = (1 - Math.exp(-t * 2.2)) / 2.2;
        for (let i = 0; i < n * 3; i++) arr[i] = origin[i] + dirs[i] * k;
        attr.needsUpdate = true;
        mat.opacity = 0.6 * Math.max(0, 1 - t / life);
        if (t > life) t = -1;
      },
    };
  })();

  const pose: Pose = { x: 0, y: EYE, z: 0, yaw: 0, pitch: 0 };
  const player = { x: 0, z: 0.4, feet: 0, vy: 0, yaw: 0, pitch: -0.05, vx: 0, vz: 0, bob: 0, land: 0, landV: 0, airborne: false };
  let phase: Phase = "walk";
  let shake = 0;
  let tween: { from: Pose; to: () => Pose; t: number; dur: number; then?: () => void } | null = null;
  let archiveLevel = 0;
  let litLamps = 0;
  let lampTimer = -1;
  let leaving: { route: string; spot: string | null; t: number; push: THREE.Vector3 } | null = null;
  let climb = -1;
  let hatchOpen = 0;
  let hatchV = 0;
  let time = 0;
  let count: number | null = null;
  let counted = false;
  let odometer: ReturnType<typeof archive.placeOdometer> | null = null;
  const hud: HudState = {
    phase,
    prompt: null,
    lock: lock.open ? "open" : "locked",
    entered: lock.entered.join(","),
    dial: lock.value,
    target: "",
    area: "antechamber",
    highfives: "",
    fade: null,
    ready: false,
  };
  const pushHud = (patch: Partial<HudState>) => {
    const changed: Partial<HudState> = {};
    let any = false;
    for (const [k, v] of Object.entries(patch) as [keyof HudState, never][]) {
      if (hud[k] !== v) {
        (hud as unknown as Record<string, unknown>)[k] = v;
        (changed as Record<string, unknown>)[k] = v;
        any = true;
      }
    }
    if (any) opts.hud(changed);
  };

  const setArchiveLevel = (level: number) => {
    archiveLevel = level;
    archive.material.color.setScalar(0.12 + 0.88 * level);
    archiveLight.intensity = 16 * level;
  };
  const lightLamp = (i: number) => {
    const g = archive.sconceGlow;
    g.base.set(archive.sconceFull.subarray(i * 3, i * 3 + 3), i * 3);
  };
  const lampCount = archive.sconceFull.length / 3;
  if (lock.open) {
    for (let i = 0; i < lampCount; i++) lightLamp(i);
    litLamps = lampCount;
    setArchiveLevel(1);
  } else setArchiveLevel(0);

  const doorOpen = () => lock.open && door.angle > 1.2;

  const walkMap = (): WalkMap => {
    const regions: Area[] = [
      { kind: "circle", x: 0, z: 0, r: ANTE.walk },
      { kind: "circle", x: ARCHIVE.x, z: ARCHIVE.z, r: ARCHIVE.walk + 0.25 },
    ];
    if (doorOpen()) regions.push({ kind: "rect", x0: TUNNEL.x0, x1: TUNNEL.x1, z0: TUNNEL.z0, z1: TUNNEL.z1 });
    versionDoors.forEach((v) => {
      if (v.door.progress < 0.6) return;
      for (const r of [8.3, 8.9, 9.5]) {
        const p = aroundArchive(v.angle, r);
        regions.push({ kind: "circle", x: p.x, z: p.z, r: 0.78 });
      }
    });
    if (cabinet.progress > 0.6)
      for (const r of [7.6, 8.3, 9.0]) {
        const p = aroundArchive(ARCADE_ANGLE, r);
        regions.push({ kind: "circle", x: p.x, z: p.z, r: 0.75 });
      }
    const blocks: Area[] = [
      ...FACE_BLOCKS.map((b) => ({ kind: "rect" as const, ...b })),
      { kind: "rect", ...(lock.open ? SWUNG_DOOR : DOOR_BLOCK) },
      { kind: "circle", x: COLUMN.x, z: COLUMN.z, r: COLUMN.r + 0.1 },
      ...CRATES.filter((c) => c.min[1] === 0).map((c) => ({ kind: "rect" as const, x0: c.min[0], x1: c.max[0], z0: c.min[2], z1: c.max[2] })),
      ...mushrooms.map((m) => ({ kind: "circle" as const, x: m.x, z: m.z, r: 0.3 })),
      { kind: "circle", x: ARCHIVE.x, z: ARCHIVE.z, r: PEDESTAL_R + 0.15 },
    ];
    for (const s of [-1, 1]) {
      const local = { x: s * (CABINET.w / 2 + 0.25), z: CABINET.front + 0.15 };
      const c = Math.cos(cab.facing);
      const sn = Math.sin(cab.facing);
      blocks.push({ kind: "circle", x: cab.x + local.x * c + local.z * sn, z: cab.z - local.x * sn + local.z * c, r: 0.32 });
    }
    return { regions, blocks };
  };
  let map = walkMap();

  const toLocal = (x: number, z: number, ox: number, oz: number, facing: number) => {
    const dx = x - ox;
    const dz = z - oz;
    return { x: dx * Math.cos(facing) - dz * Math.sin(facing), z: dx * Math.sin(facing) + dz * Math.cos(facing) };
  };

  const walkPose = (): Pose => ({
    x: player.x,
    y: player.feet + EYE + (calm ? 0 : Math.abs(Math.sin(player.bob)) * 0.055) - player.land,
    z: player.z,
    yaw: player.yaw,
    pitch: player.pitch,
  });

  const dialWorld = new THREE.Vector3();
  const dialPose = (): Pose => {
    const p = { x: 0, y: DOOR.y + 0.25, z: DOOR_FRONT + 2.6 };
    return { ...p, ...lookAt(p, { x: 0, y: DOOR.y + 0.42, z: DOOR_FRONT }) };
  };
  const plaquePose = (): Pose => {
    const p = { x: ante.plaque.position.x - 0.05, y: ante.plaque.position.y + 0.03, z: FACE_Z + 0.8 };
    return { ...p, ...lookAt(p, ante.plaque.position) };
  };
  const standBackPose = (): Pose => {
    const p = { x: 2.3, y: EYE, z: -1.0 };
    return { ...p, ...lookAt(p, { x: -0.3, y: DOOR.y - 0.2, z: DOOR_FRONT - 1 }) };
  };

  const startTween = (to: () => Pose, dur: number, then?: () => void) => {
    tween = { from: { ...pose }, to, t: 0, dur: calm ? Math.min(dur, 0.35) : dur, then };
  };

  const setPhase = (p: Phase) => {
    phase = p;
    pushHud({ phase: p });
  };

  const settlePlayer = (p: Pose) => {
    player.x = p.x;
    player.z = p.z;
    player.yaw = p.yaw;
    player.pitch = p.pitch;
  };

  const enterDial = () => {
    setPhase("dial");
    startTween(dialPose, 0.75);
  };
  const leaveDial = () => {
    if (phase !== "dial" && phase !== "inspect") return;
    const back = { x: phase === "dial" ? 0.3 : 2.6, z: phase === "dial" ? DOOR_FRONT + 2.5 : FACE_Z + 1.6 };
    const look = phase === "dial" ? { x: 0, y: DOOR.y, z: DOOR_FRONT } : ante.plaque.position;
    setPhase("cutscene");
    const target = (): Pose => {
      const p = { x: back.x, y: EYE, z: back.z };
      return { ...p, ...lookAt(p, look) };
    };
    startTween(target, 0.6, () => {
      settlePlayer(target());
      setPhase("walk");
    });
  };

  const lockEvents = (events: LockEvent[]) => {
    for (const e of events) {
      if (e.type === "detent") {
        audio.play("tick");
        if (opts.touch) navigator.vibrate?.(5);
      } else if (e.type === "near") audio.play("near");
      else if (e.type === "set") {
        audio.play("set");
        if (opts.touch) navigator.vibrate?.(18);
      } else if (e.type === "rattle") {
        audio.play("rattle");
        door.rattle();
        flash = { kind: "wrong", t: 0.9 };
        door.showTumblers(e.tried, lock.value, "wrong");
        if (opts.touch) navigator.vibrate?.([30, 40, 30, 40, 30]);
      } else if (e.type === "unlock") unlock();
    }
    if (!flash) door.showTumblers(lock.entered, lock.value);
    pushHud({ entered: lock.entered.join(","), dial: lock.value, lock: lock.open ? "open" : "locked" });
  };

  const turnDial = (delta: -1 | 1) => {
    const [next, events] = step(lock, delta, combination);
    lock = next;
    lockEvents(events);
  };

  const nudgeDial = (delta: -1 | 1) => {
    if (phase !== "dial" || door.busy) return;
    rawDial = drag.detent + delta;
    for (const s of drag.moveTo(rawDial)) turnDial(s);
    door.setDial(drag.detent);
  };

  const pullWheel = () => {
    if (phase !== "dial" || door.busy) return;
    const [next, events] = pull(lock, combination);
    lock = next;
    lockEvents(events);
  };

  const unlock = () => {
    flash = { kind: "right", t: 99 };
    door.showTumblers(lock.entered, lock.value, "right");
    setPhase("cutscene");
    startTween(standBackPose, 1.3);
    door.unlock();
    sessionStorage.setItem("vault:solved", "1");
    opts.solvedNow();
  };

  function doorEvent(e: DoorEvent, i: number) {
    if (e === "bolt") {
      audio.play("bolt", 1 + (i % 3) * 0.08);
      shake = Math.max(shake, 0.012);
    } else if (e === "hiss") {
      audio.play("hiss");
      burst.ring(0, DOOR.y, DOOR_FRONT + 0.05, DOOR.r, "door", 1.2);
    } else if (e === "ratchet") audio.play("ratchet");
    else if (e === "swing") {
      audio.play("swing");
      lampTimer = 0.9;
    } else if (e === "settle") {
      audio.play("thud", 0.7);
      shake = Math.max(shake, 0.03);
    } else if (e === "open") {
      map = walkMap();
      settlePlayer(standBackPose());
      setPhase("walk");
      pushHud({ lock: "open" });
    }
  }

  const goTo = (x: number, z: number, yaw: number, pitch = 0) => {
    player.x = x;
    player.z = z;
    player.yaw = yaw;
    player.pitch = pitch;
  };

  const standOnFootprints = () => {
    setPhase("cutscene");
    const target = (): Pose => ({ x: muralEye[0], y: muralEye[1], z: muralEye[2], ...lookAt({ x: muralEye[0], y: muralEye[1], z: muralEye[2] }, { x: muralAim[0], y: muralAim[1], z: muralAim[2] }) });
    startTween(target, 1.1, () => {
      settlePlayer(target());
      setPhase("walk");
    });
  };

  const ladderBase = aroundArchive(LADDER_ANGLE, LADDER.bottom - 0.6);
  const climbLadder = () => {
    setPhase("cutscene");
    const yawOut = -deg(LADDER_ANGLE);
    startTween(() => ({ x: ladderBase.x, y: EYE, z: ladderBase.z, yaw: yawOut, pitch: 0.25 }), 0.7, () => {
      climb = 0;
    });
  };

  const leaveThrough = (route: string, spot: string | null, fade: string, push: THREE.Vector3) => {
    if (leaving) return;
    leaving = { route, spot, t: 0, push };
    setPhase("leaving");
    pushHud({ fade });
  };

  const interactables: Interactable[] = [
    {
      id: "dial",
      label: "Turn the dial",
      at: dialWorld,
      reach: 3.6,
      look: true,
      pick: door.dialPick,
      enabled: () => !lock.open && phase === "walk",
      act: enterDial,
    },
    {
      id: "wheel",
      label: "Pull the wheel",
      at: dialWorld,
      reach: 3.6,
      look: false,
      pick: door.wheelPick,
      enabled: () => !lock.open && phase === "dial",
      act: pullWheel,
    },
    {
      id: "plaque",
      label: "Read the plaque",
      at: ante.plaque.position,
      reach: 3.2,
      look: true,
      pick: ante.plaque,
      enabled: () => phase === "walk",
      act: () => {
        setPhase("inspect");
        startTween(plaquePose, 0.7);
      },
    },
    {
      id: "footprints",
      label: "Stand on the footprints",
      at: new THREE.Vector3(footprints.x, 0, footprints.z),
      reach: 1.25,
      look: false,
      enabled: () => phase === "walk" && Math.hypot(player.x - muralEye[0], player.z - muralEye[2]) > 0.08,
      act: standOnFootprints,
    },
    {
      id: "ladder",
      label: "Climb to the moon",
      at: new THREE.Vector3(ladderBase.x, 1, ladderBase.z),
      reach: 1.9,
      look: false,
      enabled: () => phase === "walk",
      act: climbLadder,
    },
  ];
  let target: Interactable | null = null;

  const pickTarget = () => {
    if (phase !== "walk" && phase !== "dial") return null;
    if (phase === "dial") return interactables[1];
    const fwd = new THREE.Vector3(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch));
    const eye = new THREE.Vector3(pose.x, pose.y, pose.z);
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const it of interactables) {
      if (!it.enabled()) continue;
      const flat = Math.hypot(it.at.x - player.x, it.at.z - player.z);
      if (flat > it.reach) continue;
      let score = flat;
      if (it.look) {
        const dir = it.at.clone().sub(eye).normalize();
        const cos = dir.dot(fwd);
        if (cos < 0.86) continue;
        score = flat * (2 - cos);
      }
      if (score < bestScore) {
        best = it;
        bestScore = score;
      }
    }
    return best;
  };

  const interact = () => {
    if (phase === "inspect") return leaveDial();
    if (phase === "dial") return pullWheel();
    if (phase === "walk" && target) target.act();
  };

  const back = () => {
    if (phase === "dial" || phase === "inspect") leaveDial();
  };

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickAt = (x: number, y: number) => {
    const rect = opts.canvas.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const candidates = interactables.filter((it) => it.pick && it.enabled());
    const hits = raycaster.intersectObjects(candidates.map((c) => c.pick!), false);
    if (!hits.length) return null;
    return candidates.find((c) => c.pick === hits[0].object) ?? null;
  };

  let dialAngle = 0;
  const dialScreen = () => {
    const v = dialWorld.clone().project(camera);
    const rect = opts.canvas.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  };

  const input = new Input(
    opts.canvas,
    {
      down(x, y) {
        if (phase === "dial") {
          if (door.busy) return "none";
          const hit = pickAt(x, y);
          if (hit?.id === "wheel") {
            const c = dialScreen();
            const r = Math.hypot(x - c.x, y - c.y);
            const scale = opts.canvas.getBoundingClientRect().height * 0.18;
            if (r > scale) {
              pullWheel();
              return "none";
            }
          }
          const c = dialScreen();
          dialAngle = Math.atan2(y - c.y, x - c.x);
          rawDial = drag.detent;
          return "dial";
        }
        if (phase === "inspect") {
          leaveDial();
          return "none";
        }
        return "drag";
      },
      look(dx, dy) {
        if (phase !== "walk" && phase !== "fall") return;
        const k = opts.touch ? 0.0062 : 0.0042;
        player.yaw -= dx * k;
        player.pitch = Math.max(-1.25, Math.min(1.25, player.pitch - dy * k));
      },
      dial(x, y) {
        if (phase !== "dial" || door.busy) return;
        const c = dialScreen();
        const a = Math.atan2(y - c.y, x - c.x);
        const delta = wrapAngle(a - dialAngle);
        dialAngle = a;
        rawDial += (delta / (Math.PI * 2)) * 40;
        for (const s of drag.moveTo(rawDial)) turnDial(s);
        door.setDial(drag.shown(rawDial));
      },
      release() {
        rawDial = drag.detent;
        door.setDial(drag.detent);
      },
      tap(x, y) {
        if (phase !== "walk") return;
        const hit = pickAt(x, y);
        if (hit && Math.hypot(hit.at.x - player.x, hit.at.z - player.z) <= hit.reach + 0.6) hit.act();
      },
    },
    (code, repeat) => {
      if (code === "KeyE" || code === "Enter") {
        if (!repeat) interact();
        return true;
      }
      if (code === "Escape" || ((code === "KeyS" || code === "ArrowDown") && phase !== "walk")) {
        back();
        return phase !== "walk";
      }
      if (phase === "dial") {
        if (code === "ArrowRight" || code === "KeyD") nudgeDial(1);
        else if (code === "ArrowLeft" || code === "KeyA") nudgeDial(-1);
        else if (code === "Space") {
          if (!repeat) pullWheel();
        } else return false;
        return true;
      }
      if (phase === "inspect" && /^(Key[WASD]|Arrow)/.test(code)) {
        leaveDial();
        return true;
      }
      if (code === "Space" && phase === "walk") {
        if (!player.airborne && !repeat) {
          player.vy = 3.3;
          player.airborne = true;
          audio.play("step", 0.8);
        }
        return true;
      }
      return code.startsWith("Arrow");
    },
    () => audio.wake(),
  );

  if (opts.spawn) {
    const spotIndex = archiveVersions.findIndex((v) => v.route === opts.spawn);
    const angle = opts.spawn === "/arcade" ? ARCADE_ANGLE : spotIndex >= 0 ? VERSION_ANGLES[spotIndex] : 180;
    const p = aroundArchive(angle, 6.2);
    goTo(p.x, p.z, Math.PI - deg(angle));
  } else if (!calm) {
    phase = "fall";
    player.feet = FALL_FROM;
    player.vy = -3.2;
    player.yaw = 0.85;
    player.pitch = -1.38;
    player.airborne = true;
  }
  hud.phase = phase;
  hud.area = opts.spawn ? "archive" : "antechamber";
  opts.hud({ ...hud });

  opts.highfives.then(
    (n) => {
      count = n;
      odometer = archive.placeOdometer(n);
      pushHud({ highfives: String(n) });
    },
    () => pushHud({ highfives: "failed" }),
  );

  const fallUpdate = (dt: number) => {
    player.vy -= 3.4 * dt;
    player.feet += player.vy * dt;
    const h = Math.max(0, player.feet);
    const near = smooth(1 - h / 4);
    player.yaw = 0.25 + 0.6 * Math.min(1, h / FALL_FROM);
    player.pitch = -1.38 + 0.5 * near + Math.sin(time * 1.7) * 0.03;
    if (player.feet <= 0) {
      player.feet = 0;
      player.airborne = false;
      const impact = -player.vy;
      player.vy = 0;
      player.landV = -impact * 0.16;
      audio.play("thud", 1);
      burst.ring(player.x, 0, player.z, 0.4, "floor", 1.6);
      shake = 0.05;
      setPhase("walk");
      player.yaw = 0;
      player.pitch = 0.03;
      startTween(walkPose, 1.25);
    }
  };

  const walkUpdate = (dt: number) => {
    const fwd = (input.held("KeyW", "ArrowUp") ? 1 : 0) - (input.held("KeyS", "ArrowDown") ? 1 : 0) - input.stick.y;
    const strafe = (input.held("KeyD") ? 1 : 0) - (input.held("KeyA") ? 1 : 0) + input.stick.x;
    const turn = (input.held("ArrowLeft") ? 1 : 0) - (input.held("ArrowRight") ? 1 : 0);
    player.yaw += turn * dt * 2.1;
    const len = Math.min(1, Math.hypot(fwd, strafe));
    const speed = 3.1;
    const dirAngle = Math.atan2(strafe, fwd);
    const tx = len ? (-Math.sin(player.yaw - dirAngle) * len * speed) : 0;
    const tz = len ? (-Math.cos(player.yaw - dirAngle) * len * speed) : 0;
    const a = 1 - Math.exp(-dt * (len ? 9 : 6));
    player.vx += (tx - player.vx) * a;
    player.vz += (tz - player.vz) * a;
    const [nx, nz] = slide(map, player.x, player.z, player.vx * dt, player.vz * dt);
    const moved = Math.hypot(nx - player.x, nz - player.z);
    player.x = nx;
    player.z = nz;
    if (!player.airborne && moved > 0.0005) {
      const before = Math.floor(player.bob / Math.PI);
      player.bob += moved * 2.3;
      if (Math.floor(player.bob / Math.PI) !== before) audio.play("step", 0.7);
    }
    if (player.airborne) {
      player.vy -= 3.4 * dt;
      player.feet += player.vy * dt;
      if (player.feet <= 0) {
        player.feet = 0;
        player.airborne = false;
        player.landV = player.vy * 0.08;
        player.vy = 0;
        audio.play("thud", 0.45);
      }
    }
  };

  const updateDoors = (dt: number) => {
    for (const v of versionDoors) {
      const l = toLocal(player.x, player.z, v.x, v.z, v.facing);
      const near = Math.hypot(l.x, l.z) < 3.2 && archiveLevel > 0.5;
      v.door.update(dt, near || leaving?.spot === v.door.version.route, time);
      if (phase === "walk" && v.door.progress > 0.6 && Math.abs(l.x) < OPENING.w / 2 && l.z < -0.3) {
        const inward = new THREE.Vector3(Math.sin(deg(v.angle)), 0, -Math.cos(deg(v.angle)));
        leaveThrough(v.door.version.route, v.door.version.route, v.door.version.beyond, inward);
      }
    }
    const lc = toLocal(player.x, player.z, cab.x, cab.z, cab.facing);
    cabinet.update(dt, (Math.hypot(lc.x, lc.z - 0.8) < 3.0 && archiveLevel > 0.5) || leaving?.spot === "/arcade", time);
    if (phase === "walk" && cabinet.progress > 0.6 && Math.abs(lc.x) < CABINET.w / 2 && lc.z < -0.2) {
      leaveThrough("/arcade", "/arcade", palette.portal, new THREE.Vector3(Math.sin(deg(ARCADE_ANGLE)), 0, -Math.cos(deg(ARCADE_ANGLE))));
    }
  };

  const update = (dt: number) => {
    time += dt;
    door.dial.getWorldPosition(dialWorld);
    if (phase === "fall") fallUpdate(dt);
    else if (phase === "walk") walkUpdate(dt);

    player.landV += (-player.land * 140 - player.landV * 11) * dt;
    player.land += player.landV * dt;

    if (flash) {
      flash.t -= dt;
      if (flash.t <= 0) {
        flash = null;
        door.showTumblers(lock.entered, lock.value);
      }
    }
    door.update(dt);
    burst.update(dt);

    if (lampTimer >= 0) {
      lampTimer -= dt;
      if (lampTimer < 0 && litLamps < lampCount) {
        lightLamp(litLamps);
        litLamps++;
        audio.play("lamp");
        setArchiveLevel(litLamps / lampCount);
        lampTimer = litLamps < lampCount ? 0.32 : -1;
      }
    }
    if (odometer && !counted && archiveLevel > 0.4) {
      counted = true;
      odometer.roll(count!);
    }
    odometer?.update(dt, () => audio.play("odometer"));

    flicker(ante.lampGlow, time);
    flicker(ante.capGlow, time * 0.4);
    flicker(archive.sconceGlow, time);
    motes.points.rotation.y = Math.sin(time * 0.05) * 0.04;
    motes.points.position.y = Math.sin(time * 0.3) * 0.08;

    updateDoors(dt);
    map = walkMap();

    if (climb >= 0) {
      climb += dt;
      const u = Math.min(1, climb / 3.4);
      const r = LADDER.bottom - 0.6 + (LADDER.top - LADDER.bottom) * u;
      const p = aroundArchive(LADDER_ANGLE, r);
      const rungBefore = Math.floor(((climb - dt) / 3.4) * 12);
      if (Math.floor(u * 12) !== rungBefore && u < 1) audio.play("rung", 0.9 + (Math.floor(u * 12) % 3) * 0.05);
      pose.x = p.x;
      pose.z = p.z;
      pose.y = EYE + u * (LADDER.topY - EYE - 0.6) + Math.sin(climb * 11) * 0.025;
      pose.pitch = 0.25 + u * 0.95;
      if (u >= 1 && hatchOpen === 0) {
        hatchOpen = 0.001;
        archive.moonlight.visible = true;
        audio.play("hatch");
      }
      if (u >= 1 && climb > 3.9) leaveThrough("/moon?from=vault", null, "#e8edff", new THREE.Vector3(0, 1, 0));
    }
    if (hatchOpen > 0) {
      hatchV += ((1 - hatchOpen) * 60 - hatchV * 6) * dt;
      hatchOpen += hatchV * dt;
      archive.hatchPivot.rotation.z = hatchOpen * 1.9;
    }

    if (tween) {
      tween.t += dt;
      const u = smooth(tween.t / tween.dur);
      const to = tween.to();
      pose.x = tween.from.x + (to.x - tween.from.x) * u;
      pose.y = tween.from.y + (to.y - tween.from.y) * u;
      pose.z = tween.from.z + (to.z - tween.from.z) * u;
      pose.yaw = tween.from.yaw + wrapAngle(to.yaw - tween.from.yaw) * u;
      pose.pitch = tween.from.pitch + (to.pitch - tween.from.pitch) * u;
      if (tween.t >= tween.dur) {
        const done = tween.then;
        tween = null;
        done?.();
      }
    } else if (phase === "walk" || phase === "fall") Object.assign(pose, walkPose());

    if (leaving) {
      leaving.t += dt;
      const u = smooth(leaving.t / 0.7);
      pose.x += leaving.push.x * dt * 1.6 * (1 - u);
      pose.y += leaving.push.y * dt * 1.6 * (1 - u);
      pose.z += leaving.push.z * dt * 1.6 * (1 - u);
      if (leaving.t > 0.75) {
        const { route, spot } = leaving;
        leaving.t = -Infinity;
        opts.leave(route, spot);
      }
    }

    const area = player.z < ARCHIVE.z + ARCHIVE.r ? "archive" : player.z < FACE_Z ? "tunnel" : "antechamber";
    target = pickTarget();
    pushHud({ prompt: target?.label ?? null, target: target?.id ?? "", area });

    shake *= Math.exp(-dt * 7);
    placeCamera(calm ? 0 : shake);
  };

  const placeCamera = (s: number) => {
    camera.position.set(pose.x + (Math.random() - 0.5) * s, pose.y + (Math.random() - 0.5) * s, pose.z + (Math.random() - 0.5) * s);
    camera.rotation.set(pose.pitch, pose.yaw, (Math.random() - 0.5) * s * 0.5);
    camera.updateMatrixWorld();
  };

  const resize = () => {
    const w = opts.canvas.clientWidth;
    const h = opts.canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 84 : 72;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(opts.canvas);
  resize();

  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    renderer.render(scene, camera);
    if (!hud.ready) pushHud({ ready: true });
  };
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    audio.pause(document.hidden);
    if (!document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  onVisibility();

  const testHooks = {
    enterDial() {
      goTo(0, DOOR_FRONT + 2.4, 0);
      Object.assign(pose, walkPose());
      if (phase !== "walk") setPhase("walk");
      enterDial();
      tween = null;
      Object.assign(pose, dialPose());
      shake = 0;
      placeCamera(0);
    },
    teleport(x: number, z: number, yaw: number) {
      tween = null;
      if (phase === "fall") {
        player.feet = 0;
        player.airborne = false;
      }
      goTo(x, z, yaw);
      setPhase("walk");
    },
    doorSpot(route: string) {
      const i = archiveVersions.findIndex((v) => v.route === route);
      const p = aroundArchive(VERSION_ANGLES[i], 6.6);
      return { x: p.x, z: p.z, yaw: -deg(VERSION_ANGLES[i]) };
    },
    dialPoint: dialScreen,
    ladderSpot() {
      return { x: ladderBase.x, z: ladderBase.z, yaw: -deg(LADDER_ANGLE) };
    },
  };

  return {
    interact,
    back,
    setStick(x: number, y: number) {
      input.stick.x = x;
      input.stick.y = y;
    },
    test: testHooks,
    destroy() {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      ro.disconnect();
      input.destroy();
      audio.destroy();
      disposeTree(scene);
      glowTex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export type Vault = ReturnType<typeof createVault>;
