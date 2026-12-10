import * as THREE from "three";
import type { ArcadeShowcase } from "../types";
import { buildCabinet, SCREEN, type Cabinet } from "./cabinet";
import { buildBoard, buildDoor, buildDust, buildIsland, buildSign, buildSky } from "./props";
import { createRoomSound } from "./sfx";
import { settled, stepSpring, type Spring } from "./spring";
import { EDGE_PITCH_SPEED, EDGE_YAW_SPEED, LOOK_GAIN, clampPitch, clampYaw, edgePush } from "./look";
import { RADIUS, flickStation, nearestStation, rubberBand, stationAngle, type Station } from "./stations";
import { dotTexture, glowTexture } from "./textures";

export interface RoomOptions {
  canvas: HTMLCanvasElement;
  stations: Station[];
  focus: number;
  inside: boolean;
  calm: boolean;
  intro: boolean;
  scores: Record<string, number | null>;
  showcases: Record<string, ArcadeShowcase | undefined>;
  onFocus(i: number): void;
  onActivate(i: number): void;
  onHover(i: number, x: number, y: number): void;
}

export type Room = ReturnType<typeof createRoom>;

const EYE = 1.6;
const ENTER_SECONDS = 1.15;
const TOKEN_SECONDS = 0.7;
const TOKEN_FALL = 20;
const stationKey = (s: Station) => (s.kind === "game" ? s.game.meta.id : s.kind);
const INTRO_SECONDS = 3.6;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

function progressAt(eased: number) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (easeInOut(mid) < eased) lo = mid;
    else hi = mid;
  }
  return lo;
}

function bezier(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, t: number, out: THREE.Vector3) {
  const u = 1 - t;
  return out
    .copy(a)
    .multiplyScalar(u * u * u)
    .addScaledVector(b, 3 * u * u * t)
    .addScaledVector(c, 3 * u * t * t)
    .addScaledVector(d, t * t * t);
}

export function createRoom(o: RoomOptions) {
  const n = o.stations.length;
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.03, 300);
  const kit = { glow: glowTexture(), dot: dotTexture() };
  const sound = createRoomSound();

  scene.add(new THREE.HemisphereLight(0xc0caff, 0x2a1f4a, 1.6));
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.1);
  sun.position.set(-3, 7, 6);
  scene.add(sun);

  const world = new THREE.Group();
  const pools = new THREE.Group();
  const cabinets = new Map<number, Cabinet>();
  let door: ReturnType<typeof buildDoor> | null = null;
  let board: ReturnType<typeof buildBoard> | null = null;

  const nodes = o.stations.map((station, i) => {
    const angle = stationAngle(i, n);
    const node = new THREE.Group();
    node.position.set(Math.sin(angle) * RADIUS, 0, -Math.cos(angle) * RADIUS);
    node.rotation.y = -angle;
    node.userData.station = i;
    let pool: THREE.Mesh;
    if (station.kind === "game") {
      const cab = buildCabinet(station.game.meta, kit);
      cab.setShowcase(o.showcases[station.game.meta.id]);
      cabinets.set(i, cab);
      node.add(cab.group);
      pool = cab.pool;
    } else if (station.kind === "door") {
      door = buildDoor(kit);
      door.moon.name = "door-moon";
      node.add(door.group);
      pool = door.pool;
    } else {
      board = buildBoard(kit);
      node.add(board.group);
      pool = board.pool;
    }
    const spot = new THREE.Group();
    spot.position.copy(node.position);
    spot.rotation.copy(node.rotation);
    spot.add(pool);
    pools.add(spot);
    world.add(node);
    return node;
  });
  world.updateMatrixWorld(true);

  const sign = buildSign();
  sign.sign.position.set(0, 3.95, -6.2);
  world.add(sign.sign);

  const reflection = world.clone();
  reflection.scale.y = -1;
  reflection.traverse((obj) => (obj.renderOrder = -1));
  const reflectedMoon = reflection.getObjectByName("door-moon");
  const mirrored = nodes.map((_, i) => reflection.children[i]);
  const sky = buildSky(kit);
  const dust = buildDust(kit);
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.007, 14),
    new THREE.MeshLambertMaterial({ color: "#ffcf3f", emissive: "#6b4a00", flatShading: true }),
  );
  coin.visible = false;
  const token = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.015, 8, 20),
    new THREE.MeshLambertMaterial({ color: "#ffcf3f", emissive: "#6b4a00", flatShading: true }),
  );
  token.visible = false;
  const tokenFrom = new THREE.Vector3();
  const tokenVelocity = new THREE.Vector3();
  let tokenAt = -1;
  scene.add(buildIsland(), world, reflection, pools, sky.group, dust, coin, token);

  const scores = { ...o.scores };
  const paintScores = () =>
    board?.setScores(
      o.stations.flatMap((s) =>
        s.kind === "game" ? [{ title: s.game.meta.title, accent: s.game.meta.accent, unit: s.game.meta.unit, best: scores[s.game.meta.id] }] : [],
      ),
    );
  paintScores();

  const yaw: Spring = { x: stationAngle(o.focus, n), v: 0 };
  let target = o.focus;
  const dolly: Spring = { x: o.inside ? 1 : 0, v: 0 };
  let dollyStation = o.focus;
  let dollyMode: "rest" | "in" | "held" | "out" = o.inside ? "held" : "rest";
  let enterProgress = o.inside ? 1 : 0;
  let resolveEnter: (() => void) | null = null;
  let intro = o.calm || o.inside || !o.intro ? 1 : 0;
  let introSpeed = 1;
  let time = 0;
  let paused = false;
  let raf = 0;
  let last = 0;
  let frames = 0;
  const focusLevel = o.stations.map((_, i) => (i === target ? 1 : 0));
  const bounce: Spring[] = o.stations.map(() => ({ x: 0, v: 0 }));
  const coinFrom = new THREE.Vector3();
  const coinTo = new THREE.Vector3();
  let hovered = -1;
  const aim = { yaw: yaw.x, pitch: 0 };
  const pitch: Spring = { x: 0, v: 0 };
  const cursor = { inside: false, x: 0, y: 0 };
  let hoverDue = false;

  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const basePos = new THREE.Vector3();
  const baseLook = new THREE.Vector3();
  const goalPos = new THREE.Vector3();
  const goalLook = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const INTRO = [new THREE.Vector3(0, 7.5, 17), new THREE.Vector3(0, 4.4, 10), new THREE.Vector3(0, 2.1, 3.6)];
  const INTRO_LOOK = new THREE.Vector3(0, 0.6, -2.5);

  const hfov = () => 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);

  function basePose(a: number) {
    const dx = Math.sin(a);
    const dz = -Math.cos(a);
    const bob = o.calm ? 0 : Math.sin(time * 0.8) * 0.012;
    basePos.set(-dx * 0.5, EYE + bob, -dz * 0.5);
    baseLook.set(dx * RADIUS, 1.32 + Math.tan(pitch.x) * RADIUS, dz * RADIUS);
  }

  function goalPose(i: number) {
    const node = nodes[i];
    const station = o.stations[i];
    if (station.kind === "game") {
      const cab = cabinets.get(i)!;
      node.localToWorld(goalLook.copy(cab.screenCenter));
      tmp.copy(cab.screenNormal).applyQuaternion(node.quaternion);
      const vf = (camera.fov * Math.PI) / 180;
      const d = Math.min(SCREEN.height / 2 / Math.tan(vf / 2), SCREEN.width / 2 / Math.tan(hfov() / 2)) * 0.9;
      goalPos.copy(goalLook).addScaledVector(tmp, d);
    } else {
      node.localToWorld(goalLook.set(0, 1.25, 0));
      tmp.set(0, 0, 1).applyQuaternion(node.quaternion);
      goalPos.copy(goalLook).addScaledVector(tmp, -0.4);
      goalLook.addScaledVector(tmp, -3);
    }
  }

  function turn(dYaw: number, dPitch: number) {
    aim.yaw = clampYaw(aim.yaw + dYaw, n);
    aim.pitch = clampPitch(aim.pitch + dPitch);
    introSpeed = 4;
    const near = nearestStation(aim.yaw, n);
    if (near !== target) setTarget(near);
  }

  function select(i: number) {
    const next = Math.min(n - 1, Math.max(0, i));
    aim.yaw = stationAngle(next, n);
    setTarget(next);
  }

  function setTarget(i: number) {
    const next = Math.min(n - 1, Math.max(0, i));
    if (next === target) return;
    target = next;
    bounce[next].v += 2.4;
    sound.tick();
    o.onFocus(next);
  }

  function update(dt: number) {
    time += dt;
    if (intro < 1) intro = Math.min(1, intro + (dt / INTRO_SECONDS) * introSpeed);
    if (cursor.inside && !o.calm && dollyMode === "rest" && dt > 0) {
      const push = edgePush(cursor.x, window.innerWidth);
      const lift = edgePush(cursor.y, window.innerHeight);
      if (push) turn(push * Math.abs(push) * EDGE_YAW_SPEED * dt, 0);
      if (lift) turn(0, -lift * Math.abs(lift) * EDGE_PITCH_SPEED * dt);
      if (push || lift || Math.abs(yaw.v) > 0.02) hoverDue = true;
    }
    if (o.calm) {
      yaw.x = aim.yaw;
      pitch.x = aim.pitch;
    } else {
      if (!drag) stepSpring(yaw, aim.yaw, 90, 16, dt);
      stepSpring(pitch, aim.pitch, 90, 16, dt);
    }

    if (dollyMode === "in") {
      enterProgress = Math.min(1, enterProgress + dt / ENTER_SECONDS);
      dolly.x = easeInOut(enterProgress);
      if (enterProgress >= 1) {
        dollyMode = "held";
        resolveEnter?.();
        resolveEnter = null;
      }
    } else if (dollyMode === "out") {
      stepSpring(dolly, 0, 34, 6.5, dt);
      if (settled(dolly, 0)) {
        dolly.x = dolly.v = 0;
        dollyMode = "rest";
      }
    }

    basePose(yaw.x);
    if (intro < 1) {
      const e = easeInOut(intro);
      bezier(INTRO[0], INTRO[1], INTRO[2], basePos, e, pos);
      look.lerpVectors(INTRO_LOOK, baseLook, e);
    } else {
      pos.copy(basePos);
      look.copy(baseLook);
    }
    if (dolly.x !== 0) {
      goalPose(dollyStation);
      pos.lerp(goalPos, dolly.x);
      look.lerp(goalLook, dolly.x);
    }
    camera.position.copy(pos);
    camera.lookAt(look);
    if (hoverDue) {
      hoverDue = false;
      camera.updateMatrixWorld();
      hover();
    }

    if (!o.calm) {
      nodes.forEach((node, i) => {
        const b = stepSpring(bounce[i], 0, 170, 9, dt).x * 0.06;
        node.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5);
        mirrored[i].scale.copy(node.scale);
      });
      dust.rotation.y = time * 0.02;
      dust.position.y = Math.sin(time * 0.3) * 0.1;
    }
    coin.visible = dollyMode === "in" && enterProgress < 0.32 && o.stations[dollyStation].kind === "game";
    if (coin.visible) {
      const u = enterProgress / 0.32;
      coin.position.lerpVectors(coinFrom, coinTo, u);
      coin.position.y += Math.sin(u * Math.PI) * 0.35;
      coin.rotation.set(Math.PI / 2, -yaw.x, u * 14);
    }

    if (tokenAt >= 0) {
      const u = time - tokenAt;
      token.visible = u < TOKEN_SECONDS;
      if (!token.visible) tokenAt = -1;
      token.position.copy(tokenFrom).addScaledVector(tokenVelocity, u);
      token.position.y -= 0.5 * TOKEN_FALL * u * u;
      token.rotation.set(u * 9, u * 14, 0);
    }

    const fps = o.calm ? 2 : 24;
    for (const [i, cab] of cabinets) {
      focusLevel[i] += ((i === target ? 1 : 0) - focusLevel[i]) * (1 - Math.exp(-dt * 6));
      const mode = dollyMode === "in" && i === dollyStation ? "enter" : i === target ? "focus" : "idle";
      const station = o.stations[i];
      const best = station.kind === "game" ? scores[station.game.meta.id] : null;
      cab.update(time, mode, best, enterProgress, focusLevel[i], i === target ? fps : fps / 2, i === dollyStation ? clamp01(dolly.x) : 0);
    }
    door?.update(time, o.calm ? 2 : 20);
    if (door) {
      door.moon.rotation.y = time * 0.6;
      door.moon.position.y = 1.35 + Math.sin(time * 1.3) * 0.05;
      reflectedMoon!.rotation.copy(door.moon.rotation);
      reflectedMoon!.position.copy(door.moon.position);
    }
    sky.update(time);
    const lit = INTRO_SECONDS * intro;
    sign.material.opacity =
      intro < 1 && lit < 1.7 ? (lit < 0.5 ? 0 : Math.sin(lit * 47) > 0.2 ? 1 : 0.15) : o.calm ? 1 : 0.92 + 0.08 * Math.sin(time * 9);
  }

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - (last || now)) / 1000);
    last = now;
    update(dt);
    renderer.render(scene, camera);
    if (++frames % 10 === 1) o.canvas.dataset.frames = String(frames);
  };

  const run = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (paused || document.hidden) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    const box = o.canvas.parentElement!;
    const w = Math.max(1, box.clientWidth);
    const h = Math.max(1, box.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect >= 1 ? 50 : Math.min(74, 50 + (1 - camera.aspect) * 44);
    camera.setViewOffset(w, h, 0, camera.aspect >= 1 ? 0 : h * 0.1, w, h);
    camera.updateProjectionMatrix();
    update(0);
    renderer.render(scene, camera);
  };

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const stationAt = (x: number, y: number) => {
    const box = o.canvas.getBoundingClientRect();
    pointer.set(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    let hit: THREE.Object3D | null = raycaster.intersectObjects(nodes, true).find((h) => (h.object as THREE.Mesh).isMesh)?.object ?? null;
    while (hit && hit.userData.station === undefined) hit = hit.parent;
    return hit ? (hit.userData.station as number) : -1;
  };

  let drag: { id: number; x: number; yaw: number; lastX: number; lastT: number; vel: number; moved: boolean } | null = null;
  let press: { id: number; x: number; y: number } | null = null;

  function hover() {
    const hit = dollyMode === "rest" ? stationAt(cursor.x, cursor.y) : -1;
    if (hit !== hovered && hit >= 0 && !o.calm) bounce[hit].v += 0.9;
    hovered = hit;
    o.canvas.style.cursor = hit >= 0 ? "pointer" : "default";
    o.canvas.dataset.hover = hit >= 0 ? stationKey(o.stations[hit]) : "";
    o.canvas.dataset.hoverAt = `${Math.round(cursor.x)},${Math.round(cursor.y)}`;
    o.onHover(hit, cursor.x, cursor.y);
  }

  const onDown = (e: PointerEvent) => {
    if (e.button > 0 || dollyMode === "in" || dollyMode === "held") return;
    sound.unlock();
    introSpeed = 4;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (e.pointerType === "mouse") return;
    o.canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, yaw: yaw.x, lastX: e.clientX, lastT: e.timeStamp, vel: 0, moved: false };
  };

  const onMove = (e: PointerEvent) => {
    if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) press = null;
    if (e.pointerType === "mouse") {
      const entering = !cursor.inside;
      cursor.inside = true;
      cursor.x = e.clientX;
      cursor.y = e.clientY;
      if (dollyMode === "rest" && !entering) {
        const perPx = (hfov() / o.canvas.clientWidth) * LOOK_GAIN;
        turn(e.movementX * perPx, -e.movementY * perPx * 0.5);
      }
      hover();
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    const perPx = hfov() / o.canvas.clientWidth;
    if (Math.abs(e.clientX - drag.x) > 6) drag.moved = true;
    const dt = Math.max(1, e.timeStamp - drag.lastT) / 1000;
    drag.vel = drag.vel * 0.6 + ((-(e.clientX - drag.lastX) * perPx) / dt) * 0.4;
    drag.lastX = e.clientX;
    drag.lastT = e.timeStamp;
    if (drag.moved) {
      yaw.x = rubberBand(drag.yaw - (e.clientX - drag.x) * perPx, n);
      yaw.v = 0;
      aim.yaw = clampYaw(yaw.x, n);
    }
  };

  const onUp = (e: PointerEvent) => {
    const tap = press?.id === e.pointerId;
    press = null;
    if (drag?.id === e.pointerId) {
      const { moved, lastT } = drag;
      const vel = e.timeStamp - lastT > 120 ? 0 : drag.vel;
      drag = null;
      if (moved) {
        yaw.v = vel * 0.3;
        select(flickStation(yaw.x, vel, n));
        return;
      }
    }
    if (!tap || dollyMode !== "rest") return;
    const hit = stationAt(e.clientX, e.clientY);
    if (hit >= 0) o.onActivate(hit);
  };

  const onCancel = (e: PointerEvent) => {
    press = null;
    if (drag?.id !== e.pointerId) return;
    drag = null;
    select(nearestStation(yaw.x, n));
  };

  const onLeave = () => {
    cursor.inside = false;
    hovered = -1;
    o.onHover(-1, 0, 0);
  };

  const onVisibility = () => {
    cursor.inside = false;
    if (document.hidden) sound.pause();
    else sound.resume();
    run();
  };

  const ro = new ResizeObserver(resize);
  ro.observe(o.canvas.parentElement!);
  o.canvas.addEventListener("pointerdown", onDown);
  o.canvas.addEventListener("pointermove", onMove);
  o.canvas.addEventListener("pointerup", onUp);
  o.canvas.addEventListener("pointercancel", onCancel);
  o.canvas.addEventListener("pointerleave", onLeave);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("blur", onLeave);
  resize();
  run();

  return {
    focus(i: number) {
      introSpeed = 4;
      select(i);
    },
    unlock() {
      sound.unlock();
    },
    enter(i: number) {
      select(i);
      onLeave();
      introSpeed = 4;
      dollyStation = i;
      nodes[i].localToWorld(coinTo.set(0, 0.58, 0.34));
      coinFrom.copy(camera.position).addScaledVector(camera.getWorldDirection(tmp), 0.8);
      coinFrom.y -= 0.45;
      enterProgress = o.calm ? 1 : progressAt(clamp01(dolly.x));
      dollyMode = o.calm ? "held" : "in";
      dolly.v = 0;
      sound.coin();
      sound.whoosh(true);
      return new Promise<void>((resolve) => {
        if (o.calm) resolve();
        else resolveEnter = resolve;
      });
    },
    inside(i: number) {
      target = dollyStation = i;
      yaw.x = aim.yaw = stationAngle(i, n);
      aim.pitch = pitch.x = pitch.v = 0;
      yaw.v = 0;
      intro = 1;
      dolly.x = enterProgress = 1;
      dollyMode = "held";
    },
    leave() {
      resolveEnter = null;
      if (dollyMode === "rest") return;
      sound.whoosh(false);
      if (o.calm) {
        dolly.x = 0;
        dollyMode = "rest";
      } else dollyMode = "out";
    },
    coin() {
      sound.chime();
      const i = o.stations.findIndex((s) => s.kind === "board");
      if (i < 0 || o.calm) return;
      const node = nodes[i];
      node.localToWorld(tokenFrom.set(0, 0.94, 0.12));
      tokenVelocity.set(1.6, 3.6, -4.2).applyQuaternion(node.quaternion);
      tokenAt = time;
    },
    setPaused(next: boolean) {
      paused = next;
      if (paused) {
        update(0);
        renderer.render(scene, camera);
      }
      run();
    },
    setShowcase(id: string, showcase: ArcadeShowcase | undefined) {
      for (const [i, cab] of cabinets) {
        const station = o.stations[i];
        if (station.kind === "game" && station.game.meta.id === id) cab.setShowcase(showcase);
      }
    },
    setScore(id: string, best: number | null) {
      scores[id] = best;
      paintScores();
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      o.canvas.removeEventListener("pointerdown", onDown);
      o.canvas.removeEventListener("pointermove", onMove);
      o.canvas.removeEventListener("pointerup", onUp);
      o.canvas.removeEventListener("pointercancel", onCancel);
      o.canvas.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onLeave);
      sound.dispose();
      const textures = new Set<THREE.Texture>([kit.glow, kit.dot]);
      scene.traverse((obj) => {
        const item = obj as THREE.Mesh;
        item.geometry?.dispose();
        const mats = item.material ? (Array.isArray(item.material) ? item.material : [item.material]) : [];
        for (const m of mats) {
          const map = (m as THREE.MeshBasicMaterial).map;
          if (map) textures.add(map);
          m.dispose();
        }
      });
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
