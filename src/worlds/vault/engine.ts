import * as THREE from "three";
import { pocket } from "../../pocket";
import { TUBE_PLACE } from "../../pocket/vaultArchive";
import type { Use } from "../../pocket/types";
import { palette } from "../../palette";
import { buildAntechamber, flicker } from "./antechamber";
import { buildArchive, LADDER } from "./archive";
import { VaultAudio } from "./audio";
import { createCabinet } from "./cabinet";
import { VaultDoor, type DoorEvent } from "./door";
import { buildFinds } from "./finds";
import { disposeTree, glowTexture, hash } from "./geo";
import { Input } from "./input";
import {
  ARCADE_ANGLE,
  ARCHIVE,
  aroundArchive,
  CABINET,
  deg,
  DOOR,
  DOOR_FRONT,
  EYE,
  FACE_Z,
  LADDER_ANGLE,
  TUNNEL,
  VERSION_ANGLES,
} from "./layout";
import { DialDrag, lockedAt, openLock, pull, step, undo, type Lock, type LockEvent } from "./lock";
import { combination, footprints, muralAim, muralEye } from "./puzzle";
import { createVersionDoor, OPENING, type VersionDoor } from "./versionDoors";
import { archiveVersions } from "./versions";
import { createSwitchboard } from "./switchboard";
import { createTube } from "./tube";
import { slide, vaultWalkMap } from "./walk";

export type Phase = "fall" | "walk" | "dial" | "inspect" | "cutscene" | "leaving";

export interface Spot {
  x: number;
  z: number;
  yaw: number;
}

export interface HudState {
  phase: Phase;
  prompt: string | null;
  detail: string | null;
  hover: string | null;
  notice: string | null;
  lock: "locked" | "open";
  entered: string;
  dial: number;
  target: string;
  aim: string;
  area: "antechamber" | "tunnel" | "archive";
  highfives: string;
  fade: string | null;
  ready: boolean;
}

export interface VaultOptions {
  canvas: HTMLCanvasElement;
  solved: boolean;
  spawn: Spot | null;
  reducedMotion: boolean;
  touch: boolean;
  highfives: Promise<number>;
  hud(state: Partial<HudState>): void;
  clue(): void;
  leave(route: string, spot: Spot | null): void;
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
  detail?: string;
  at: THREE.Vector3;
  reach: number;
  look: boolean;
  pick?: THREE.Object3D;
  inner?: boolean;
  enabled(): boolean;
  act(): void;
  far?(): void;
}

interface Waypoint {
  x: number;
  z: number;
  wait?: () => boolean;
}

const FALL_FROM = 19;
const PITCH = 1.25;
const EDGE = 0.12;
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
  let flash: { kind: "wrong" | "right" | "short"; t: number } | null = null;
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
  const proxyMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const proxy = (w: number, h: number, d: number, at: { x: number; z: number; facing: number }, y: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), proxyMaterial);
    m.position.set(at.x, y, at.z);
    m.rotation.y = at.facing;
    scene.add(m);
    return m;
  };
  const finds = buildFinds();
  scene.add(finds.group);
  const tube = createTube((s, k) => audio.play(s, k));
  scene.add(tube.group);
  const board = createSwitchboard((s, k) => audio.play(s, k), glowTex);
  scene.add(board.group);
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
  let leaving: { route: string; spot: Spot | null; t: number; push: THREE.Vector3 } | null = null;
  let entering: string | null = null;
  let auto: { steps: Waypoint[]; then?: () => void; still: number } | null = null;
  let modal = false;
  let noticeT = 0;
  let hoverAt: { x: number; y: number } | null = null;
  const lookPending = { yaw: 0, pitch: 0 };
  let hovered: Interactable | null = null;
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
    detail: null,
    hover: null,
    notice: null,
    lock: lock.open ? "open" : "locked",
    entered: lock.entered.join(","),
    dial: lock.value,
    target: "",
    aim: "",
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

  const walkMap = () =>
    vaultWalkMap({
      lockOpen: lock.open,
      doorOpen: doorOpen(),
      versionsOpen: versionDoors.map((v) => v.door.progress > 0.6),
      cabinetOpen: cabinet.progress > 0.6,
    });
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
  const pedestalFront = { x: ARCHIVE.x, z: ARCHIVE.z + 1.45 };
  const pedestalPose = (): Pose => {
    const p = { x: ARCHIVE.x, y: 1.68, z: ARCHIVE.z + 1.75 };
    return { ...p, ...lookAt(p, { x: ARCHIVE.x, y: 1.0, z: ARCHIVE.z + 0.1 }) };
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
    const back = phase === "dial" ? { x: 0.3, z: DOOR_FRONT + 2.5 } : { x: pedestalFront.x, z: pedestalFront.z + 0.4 };
    const look = phase === "dial" ? { x: 0, y: DOOR.y, z: DOOR_FRONT } : { x: ARCHIVE.x, y: 1.1, z: ARCHIVE.z };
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
        notify("Wrong combination. The tumblers reset.");
        if (opts.touch) navigator.vibrate?.([30, 40, 30, 40, 30]);
      } else if (e.type === "short") {
        audio.play("thump", 0.6);
        door.nudge();
        flash = { kind: "short", t: 1.1 };
        door.showTumblers(lock.entered, lock.value, "short");
        notify(e.have === 1 ? "Set all three numbers before pulling." : `Only ${e.have} of 3 numbers set. Keep going.`);
        if (opts.touch) navigator.vibrate?.(40);
      } else if (e.type === "undo") {
        audio.play("set", 0.7);
        notify(`Took back ${String(e.value).padStart(2, "0")}.`);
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

  const notify = (text: string) => {
    noticeT = Math.max(2.4, text.length * 0.07);
    pushHud({ notice: text });
  };

  const undoNumber = () => {
    if (phase !== "dial") return;
    const [next, events] = undo(lock);
    lock = next;
    lockEvents(events);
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
      notify("The vault is open. Walk through to the archive.");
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

  const facingIn = (angle: number, r: number): Spot => {
    const p = aroundArchive(angle, r);
    return { x: p.x, z: p.z, yaw: Math.PI - deg(angle) };
  };
  const aroundPedestal = (from: { x: number; z: number }, to: Waypoint): Waypoint[] => {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz) || 1;
    const t = Math.max(0, Math.min(1, ((ARCHIVE.x - from.x) * dx + (ARCHIVE.z - from.z) * dz) / (len * len)));
    const near = Math.hypot(from.x + dx * t - ARCHIVE.x, from.z + dz * t - ARCHIVE.z);
    if (near > 1.3 || t <= 0 || t >= 1) return [to];
    const nx = -dz / len;
    const nz = dx / len;
    const side = (from.x - ARCHIVE.x) * nx + (from.z - ARCHIVE.z) * nz < 0 ? -1 : 1;
    return [{ x: ARCHIVE.x + nx * side * 1.8, z: ARCHIVE.z + nz * side * 1.8 }, to];
  };
  const walkTo = (steps: Waypoint[], then?: () => void) => {
    const route: Waypoint[] = [];
    let from = { x: player.x, z: player.z };
    for (const step of steps) {
      route.push(...aroundPedestal(from, step));
      from = step;
    }
    auto = { steps: route, then, still: 0 };
  };
  const inArchive = () => phase === "walk" && player.z < FACE_Z;
  const doorFront = (angle: number) => aroundArchive(angle, 6.4);
  const enterThrough = (route: string, angle: number, open: () => number) => {
    entering = route;
    const beyond = aroundArchive(angle, ARCHIVE.r + 0.7);
    walkTo([doorFront(angle), { ...beyond, wait: () => open() > 0.6 }]);
  };
  const inspectPedestal = () => {
    setPhase("inspect");
    startTween(pedestalPose, 0.8, () => {
      odometer?.spin();
    });
  };

  const leaveThrough = (route: string, spot: Spot | null, fade: string, push: THREE.Vector3) => {
    if (leaving) return;
    auto = null;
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
      pick: proxy(DOOR.r * 2, DOOR.r * 2, 0.2, { x: 0, z: DOOR_FRONT + 0.12, facing: 0 }, DOOR.y),
      enabled: () => !lock.open && phase === "walk",
      act: enterDial,
      far: () => walkTo([{ x: 0, z: DOOR_FRONT + 2.2 }], enterDial),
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
      enabled: () => phase === "walk" || phase === "dial",
      act: () => opts.clue(),
      far: () => opts.clue(),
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
      pick: proxy(0.9, 5.6, 0.5, aroundArchive(LADDER_ANGLE, (LADDER.bottom + LADDER.top) / 2), 2.8),
      enabled: inArchive,
      act: climbLadder,
      far: () => walkTo([ladderBase], climbLadder),
    },
    (() => {
      const go = () => walkTo([{ x: 0, z: FACE_Z + 1.2 }, { x: 0, z: ARCHIVE.z + ARCHIVE.walk - 1.2 }]);
      return {
        id: "archive",
        label: "Walk into the archive",
        detail: "Five old versions, an arcade and a way up",
        at: new THREE.Vector3(0, DOOR.y, DOOR_FRONT),
        reach: 5.6,
        look: true,
        pick: proxy(TUNNEL.x1 - TUNNEL.x0, 3.4, 0.3, { x: 0, z: FACE_Z - 0.5, facing: 0 }, 1.7),
        enabled: () => phase === "walk" && doorOpen() && player.z > FACE_Z,
        act: go,
        far: go,
      };
    })(),
    {
      id: "hammer",
      label: "Pick up the hammer",
      at: finds.hammer.at,
      reach: 1.8,
      look: true,
      pick: proxy(0.95, 0.6, 0.5, finds.hammer.spot, 0.2),
      enabled: () => phase === "walk" && archiveLevel > 0.5 && !pocket.has("hammer"),
      act: () => pocket.give("hammer"),
      far: () => walkTo([aroundArchive(-81, 6.0)], () => pocket.give("hammer")),
    },
    {
      id: "chart",
      label: "Peel off the chart",
      at: finds.chart.at,
      reach: 2.0,
      look: true,
      inner: true,
      pick: finds.chart.mesh,
      enabled: () => phase === "walk" && archiveLevel > 0.5 && !pocket.has("chart-left") && !pocket.has("chart"),
      act: () => void pocket.give("chart-left"),
      far: () => walkTo([finds.chart.front], () => pocket.give("chart-left")),
    },
    {
      id: "tube",
      get label() {
        const held = pocket.held();
        const def = held ? pocket.item(held) : undefined;
        return def ? `Send the ${def.name} upstairs` : "Send a capsule upstairs";
      },
      detail: "Pneumatic post",
      at: tube.at,
      reach: 2.6,
      look: true,
      pick: proxy(0.9, 1.0, 0.6, tube.spot, 1.1),
      enabled: () => inArchive() && tube.idle,
      act: () => sendTube(),
      far: () => walkTo([tube.standAt], () => sendTube()),
    },
    ...board.switches.map(
      (sw, pos): Interactable => ({
        id: `switch-v${sw.version}`,
        get label() {
          return `Switch v${sw.version} ${board.isOn(pos) ? "off" : "on"}`;
        },
        detail: "Archive lighting",
        at: board.worldOf(pos),
        reach: 2.6,
        look: true,
        pick: sw.pick,
        enabled: () => inArchive() && board.ready,
        act: () => flip(pos),
        far: () => walkTo([board.standAt], () => flip(pos)),
      }),
    ),
    {
      id: "lantern",
      label: "Bottle the lamplight",
      at: board.lantern.at,
      reach: 2.8,
      look: true,
      pick: board.lantern.pick,
      enabled: () => inArchive() && board.lanternDown && !pocket.has("lamplight"),
      act: () => bottleLamplight(),
      far: () => walkTo([pedestalFront], () => bottleLamplight()),
    },
    {
      id: "pedestal",
      label: "Read the high five count",
      detail: "Live from the home page's high five button",
      at: new THREE.Vector3(ARCHIVE.x, 1.1, ARCHIVE.z),
      reach: 3.6,
      look: true,
      pick: proxy(1.3, 1.9, 1.3, { x: ARCHIVE.x, z: ARCHIVE.z, facing: 0 }, 0.95),
      enabled: inArchive,
      act: () => walkTo([pedestalFront], inspectPedestal),
      far: () => walkTo([pedestalFront], inspectPedestal),
    },
    ...versionDoors.map((v): Interactable => {
      const go = () => enterThrough(v.door.version.route, v.angle, () => v.door.progress);
      return {
        id: v.door.version.route,
        label: `Enter v${v.door.version.version}`,
        detail: `${v.door.version.description} · ${v.door.version.date}`,
        at: new THREE.Vector3(v.x, 1.3, v.z),
        reach: 3.6,
        look: true,
        pick: proxy(OPENING.w + 0.3, OPENING.h + 0.5, 0.4, aroundArchive(v.angle, ARCHIVE.r - 0.15), (OPENING.h + 0.5) / 2),
        enabled: inArchive,
        act: go,
        far: go,
      };
    }),
    (() => {
      const go = () => enterThrough("/arcade", ARCADE_ANGLE, () => cabinet.progress);
      return {
        id: "/arcade",
        label: "Enter the arcade",
        detail: "Walk into the cabinet to play",
        at: new THREE.Vector3(cab.x, 1.2, cab.z),
        reach: 3.6,
        look: true,
        pick: proxy(CABINET.w + 0.2, CABINET.h, 0.5, aroundArchive(ARCADE_ANGLE, ARCHIVE.r - CABINET.front), CABINET.y0 + CABINET.h / 2),
        enabled: inArchive,
        act: go,
        far: go,
      };
    })(),
  ];
  let target: Interactable | null = null;

  const pickTarget = (aimed: Interactable | null) => {
    if (phase === "dial") return interactables[1];
    if (phase !== "walk" || auto) return null;
    const reachOf = (it: Interactable) => Math.hypot(it.at.x - player.x, it.at.z - player.z);
    if (aimed && reachOf(aimed) <= aimed.reach) return aimed;
    let best: Interactable | null = null;
    for (const it of interactables) {
      if (it.look || !it.enabled() || reachOf(it) > it.reach) continue;
      if (!best || reachOf(it) < reachOf(best)) best = it;
    }
    return best;
  };

  const interact = () => {
    if (modal) return;
    if (phase === "inspect") return leaveDial();
    if (phase === "dial") return pullWheel();
    if (phase === "walk" && target) target.act();
  };

  const useFromAfar = (it: Interactable) => {
    if (Math.hypot(it.at.x - player.x, it.at.z - player.z) <= it.reach) it.act();
    else it.far?.();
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
    const hits = raycaster.intersectObjects(
      candidates.map((c) => c.pick!),
      false,
    );
    const owner = (o: THREE.Object3D) => candidates.find((c) => c.pick === o)!;
    const hit = hits.find((h) => owner(h.object).inner) ?? hits[0];
    return hit ? owner(hit.object) : null;
  };

  const screenAt = (p: THREE.Vector3) => {
    const v = p.clone().project(camera);
    const rect = opts.canvas.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  };
  const dialScreen = () => screenAt(dialWorld);
  const dialRadius = () => {
    const c = dialScreen();
    const e = screenAt(new THREE.Vector3(0.42, 0, 0).applyQuaternion(camera.quaternion).add(dialWorld));
    return Math.hypot(e.x - c.x, e.y - c.y);
  };
  let dialGrip = { x: 0, y: 0, sx: 0, sy: 0, moved: 0, wheel: false, slack: 0 };
  let swallowTap = false;

  const input = new Input(
    opts.canvas,
    {
      down(x, y, touch) {
        swallowTap = false;
        if (modal) return "none";
        if (phase === "dial") {
          const hit = pickAt(x, y);
          if (hit?.id === "plaque") {
            opts.clue();
            return "none";
          }
          if (door.busy) return "none";
          const c = dialScreen();
          const r = dialRadius();
          const wheel = hit?.id === "wheel" && Math.hypot(x - c.x, y - c.y) > opts.canvas.getBoundingClientRect().height * 0.18;
          dialGrip = { x, y, sx: x, sy: y, moved: 0, wheel, slack: r * (touch ? 1.6 : 0.5) };
          rawDial = drag.detent;
          return "dial";
        }
        if (phase === "walk") {
          const hit = pickAt(x, y);
          if (hit?.id === "dial") {
            swallowTap = true;
            useFromAfar(hit);
            return "none";
          }
        }
        if (phase === "inspect") {
          leaveDial();
          return "none";
        }
        return "drag";
      },
      look(dx, dy, source) {
        if (modal || (phase !== "walk" && phase !== "fall")) return;
        if (source === "touch") {
          player.yaw -= dx * 0.0062;
          player.pitch = Math.max(-PITCH, Math.min(PITCH, player.pitch - dy * 0.0062));
          return;
        }
        const k = mouseLook();
        lookPending.yaw -= dx * k;
        lookPending.pitch -= dy * k;
      },
      dial(x, y) {
        if (phase !== "dial" || door.busy) return;
        const c = dialScreen();
        const rx = dialGrip.x - c.x;
        const ry = dialGrip.y - c.y;
        const dx = x - dialGrip.x;
        const dy = y - dialGrip.y;
        const r = Math.max(1, Math.hypot(rx, ry));
        dialGrip.x = x;
        dialGrip.y = y;
        dialGrip.moved = Math.max(dialGrip.moved, Math.hypot(x - dialGrip.sx, y - dialGrip.sy));
        const delta = (rx * dy - ry * dx) / (r * Math.max(r, dialGrip.slack));
        rawDial += (delta / (Math.PI * 2)) * 40;
        for (const s of drag.moveTo(rawDial)) turnDial(s);
        door.setDial(drag.shown(rawDial));
      },
      release() {
        rawDial = drag.detent;
        door.setDial(drag.detent);
        if (dialGrip.wheel && dialGrip.moved < 10) pullWheel();
      },
      tap(x, y) {
        if (swallowTap) {
          swallowTap = false;
          return;
        }
        if (phase !== "walk" || modal) return;
        const hit = pickAt(x, y);
        if (hit) useFromAfar(hit);
      },
      hover(x, y) {
        hoverAt = x < 0 ? null : { x, y };
      },
    },
    (code, repeat) => {
      if (modal) return false;
      if (code === "Backspace" && phase === "dial") {
        undoNumber();
        return true;
      }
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

  if (opts.spawn) goTo(opts.spawn.x, opts.spawn.z, opts.spawn.yaw);
  else if (!calm) {
    phase = "fall";
    player.feet = FALL_FROM;
    player.vy = -3.2;
    player.yaw = 0.85;
    player.pitch = -1.38;
    player.airborne = true;
  }
  hud.phase = phase;
  hud.area = areaAt(player.z);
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

  const autoVelocity = (dt: number): [number, number] => {
    const step = auto!.steps[0];
    const dx = step.x - player.x;
    const dz = step.z - player.z;
    const dist = Math.hypot(dx, dz);
    const turnTo = (yaw: number) => {
      player.yaw += wrapAngle(yaw - player.yaw) * (1 - Math.exp(-dt * 6));
      player.pitch += (0.02 - player.pitch) * (1 - Math.exp(-dt * 4));
    };
    if (dist > 0.05) turnTo(Math.atan2(-dx, -dz));
    if (step.wait && !step.wait()) {
      auto!.still = 0;
      return [0, 0];
    }
    if (dist < 0.15) {
      auto!.steps.shift();
      if (!auto!.steps.length) {
        const then = auto!.then;
        auto = null;
        then?.();
      }
      return [0, 0];
    }
    const v = Math.min(1, dist / 0.5) * 2.6;
    return [(dx / dist) * v, (dz / dist) * v];
  };

  const walkUpdate = (dt: number) => {
    const fwd = modal ? 0 : (input.held("KeyW", "ArrowUp") ? 1 : 0) - (input.held("KeyS", "ArrowDown") ? 1 : 0) - input.stick.y;
    const strafe = modal ? 0 : (input.held("KeyD") ? 1 : 0) - (input.held("KeyA") ? 1 : 0) + input.stick.x;
    const turn = modal ? 0 : (input.held("ArrowLeft") ? 1 : 0) - (input.held("ArrowRight") ? 1 : 0);
    if (auto && (fwd || strafe || turn)) {
      auto = null;
      entering = null;
    }
    player.yaw += turn * dt * 2.1;
    const len = Math.min(1, Math.hypot(fwd, strafe));
    const speed = 3.1;
    const dirAngle = Math.atan2(strafe, fwd);
    let tx = len ? -Math.sin(player.yaw - dirAngle) * len * speed : 0;
    let tz = len ? -Math.cos(player.yaw - dirAngle) * len * speed : 0;
    if (auto) [tx, tz] = autoVelocity(dt);
    const a = 1 - Math.exp(-dt * (len || auto ? 9 : 6));
    player.vx += (tx - player.vx) * a;
    player.vz += (tz - player.vz) * a;
    const [nx, nz] = slide(map, player.x, player.z, player.vx * dt, player.vz * dt);
    const moved = Math.hypot(nx - player.x, nz - player.z);
    if (auto && Math.hypot(tx, tz) > 0.5) {
      auto.still = moved < 0.004 ? auto.still + dt : 0;
      if (auto.still > 0.8) {
        auto = null;
        entering = null;
      }
    }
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

  const nearDoor = (v: (typeof versionDoors)[number]) => {
    const l = toLocal(player.x, player.z, v.x, v.z, v.facing);
    return Math.hypot(l.x, l.z) < 3.2 && archiveLevel > 0.5;
  };
  const sendTube = () => {
    let rule: Use | undefined;
    const off = pocket.onUse("*", (u) => {
      if (u.place === TUBE_PLACE) rule = u.rule;
    });
    pocket.at(TUBE_PLACE, true);
    off();
    tube.send(rule?.makes ? "express" : "plain", () => {
      pocket.at(TUBE_PLACE, false);
      if (!rule) notify(tube.note());
      else if (rule.makes) notify("Upstairs: LINT! At last. Enclosed with our thanks.");
    });
  };

  const bottleLamplight = () => {
    if (pocket.give("lamplight")) board.drain();
  };

  const flip = (pos: number) => {
    const result = board.flip(pos);
    if (result === "trip") notify("The breaker trips. The archive came online one version at a time.");
    else if (result === "ring") notify("Every version, all at once.");
  };

  let rewind: { route: string; t: number } | null = null;
  const offWatch = pocket.onUse("watch", (u) => {
    if (u.place !== "vault:version-door") return;
    const v = versionDoors.find(nearDoor);
    if (!v) return;
    rewind = { route: v.door.version.route, t: 1.2 };
    audio.play("swing", 0.6);
  });

  const updateDoors = (dt: number) => {
    if (rewind && (rewind.t -= dt) <= 0) rewind = null;
    for (const v of versionDoors) {
      const l = toLocal(player.x, player.z, v.x, v.z, v.facing);
      const route = v.door.version.route;
      const want = nearDoor(v) || entering === route || leaving?.route === route;
      v.door.update(dt, want && rewind?.route !== route, time);
      if (phase === "walk" && v.door.progress > 0.6 && Math.abs(l.x) < OPENING.w / 2 && l.z < -0.3) {
        const inward = new THREE.Vector3(Math.sin(deg(v.angle)), 0, -Math.cos(deg(v.angle)));
        leaveThrough(route, facingIn(v.angle, 6.2), v.door.version.beyond, inward);
      }
    }
    const lc = toLocal(player.x, player.z, cab.x, cab.z, cab.facing);
    cabinet.update(dt, (Math.hypot(lc.x, lc.z - 0.8) < 3.0 && archiveLevel > 0.5) || entering === "/arcade" || leaving?.route === "/arcade", time);
    if (phase === "walk" && cabinet.progress > 0.6 && Math.abs(lc.x) < CABINET.w / 2 && lc.z < -0.2) {
      leaveThrough("/arcade", facingIn(ARCADE_ANGLE, 6.2), palette.portal, new THREE.Vector3(Math.sin(deg(ARCADE_ANGLE)), 0, -Math.cos(deg(ARCADE_ANGLE))));
    }
    pocket.at("vault:version-door", phase === "walk" && versionDoors.some(nearDoor));
    finds.hammer.mesh.visible = !pocket.has("hammer");
    finds.chart.mesh.visible = !pocket.has("chart-left") && !pocket.has("chart");
  };

  function areaAt(z: number): HudState["area"] {
    return z < ARCHIVE.z + ARCHIVE.r ? "archive" : z < FACE_Z ? "tunnel" : "antechamber";
  }

  const mouseLook = () => {
    const hfov = 2 * Math.atan(Math.tan(deg(camera.fov) / 2) * camera.aspect);
    return (0.4 * hfov) / Math.max(1, opts.canvas.clientWidth);
  };

  const applyLook = (dt: number) => {
    const u = calm ? 1 : 1 - Math.exp(-dt * 20);
    player.yaw += lookPending.yaw * u;
    player.pitch += lookPending.pitch * u;
    lookPending.yaw *= 1 - u;
    lookPending.pitch *= 1 - u;
    if (!calm && hoverAt && !input.pressed && !modal) {
      const rect = opts.canvas.getBoundingClientRect();
      const band = (t: number) => (t < EDGE ? -(((EDGE - t) / EDGE) ** 1.4) : t > 1 - EDGE ? ((t - 1 + EDGE) / EDGE) ** 1.4 : 0);
      player.yaw -= band((hoverAt.x - rect.left) / rect.width) * 2.2 * dt;
      player.pitch -= band((hoverAt.y - rect.top) / rect.height) * 1.1 * dt;
    }
    player.pitch = Math.max(-PITCH, Math.min(PITCH, player.pitch));
  };

  const update = (dt: number) => {
    time += dt;
    if (phase === "walk" || phase === "fall") applyLook(dt);
    else lookPending.yaw = lookPending.pitch = 0;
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
    tube.update(dt);
    board.update(dt, time);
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
      if (u >= 1 && climb > 3.9) leaveThrough("/moon?from=vault", facingIn(LADDER_ANGLE, 6.2), "#e8edff", new THREE.Vector3(0, 1, 0));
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

    const rect = opts.canvas.getBoundingClientRect();
    const aimAt = !opts.touch && hoverAt ? hoverAt : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    let aimed = (phase === "walk" || phase === "dial") && !modal && !auto ? pickAt(aimAt.x, aimAt.y) : null;
    if (aimed?.id === "wheel") aimed = null;
    target = pickTarget(aimed);
    hovered = !opts.touch && hoverAt ? aimed : null;
    opts.canvas.style.cursor = hovered ? "pointer" : "";
    if (noticeT > 0) {
      noticeT -= dt;
      if (noticeT <= 0) pushHud({ notice: null });
    }
    pushHud({
      prompt: target?.label ?? null,
      detail: target?.detail ?? null,
      hover: hovered ? (hovered.detail ? `${hovered.label} · ${hovered.detail}` : hovered.label) : null,
      target: target?.id ?? "",
      aim: aimed?.id ?? "",
      area: areaAt(player.z),
    });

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
    hoverAt = null;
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
    act(id: string) {
      const it = interactables.find((i) => i.id === id)!;
      const ok = it.enabled();
      if (ok) it.act();
      return ok;
    },
    screenOf(id: string) {
      const it = interactables.find((i) => i.id === id)!;
      const v = it.pick!.getWorldPosition(new THREE.Vector3()).project(camera);
      const rect = opts.canvas.getBoundingClientRect();
      return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height, behind: v.z > 1 };
    },
    where() {
      return { x: player.x, z: player.z, yaw: player.yaw };
    },
    ladderSpot() {
      return { x: ladderBase.x, z: ladderBase.z, yaw: -deg(LADDER_ANGLE) };
    },
  };

  return {
    interact,
    back,
    undo: undoNumber,
    turn: nudgeDial,
    setModal(open: boolean) {
      modal = open;
      input.keys.clear();
      input.stick = { x: 0, y: 0 };
      if (open) {
        auto = null;
        entering = null;
      }
    },
    plaqueImage: () => ((ante.plaque.material as THREE.MeshLambertMaterial).map!.image as HTMLCanvasElement).toDataURL(),
    spot(): Spot | null {
      if (leaving) return leaving.spot;
      if (phase === "fall" || climb >= 0) return null;
      return { x: player.x, z: player.z, yaw: player.yaw };
    },
    setStick(x: number, y: number) {
      input.stick.x = x;
      input.stick.y = y;
    },
    test: testHooks,
    destroy() {
      cancelAnimationFrame(raf);
      pocket.at("vault:version-door", false);
      offWatch();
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
