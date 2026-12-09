import * as THREE from "three";
import { disposeTree, shared } from "./geo";
import { Input } from "./input";
import { areaAt, EYE, SPAWN, type Area, type V3 } from "./layout";
import { createLook, snapLook, stepLook, turnLook, edgeRate, KEY_RATE } from "./look";
import { buildRooms } from "./rooms";
import { BEACONS, buildExterior, buildMoon, buildStars } from "./space";

export interface StationHud {
  ready(): void;
  area(area: Area): void;
}

export interface StationOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  hud: StationHud;
}

const VISIBLE: Record<Area, Area[]> = {
  airlock: ["airlock", "spine"],
  spine: ["airlock", "spine", "hub", "duct"],
  duct: ["duct", "spine", "nook"],
  nook: ["nook", "duct"],
  hub: ["hub", "spine", "cube", "bay", "deck"],
  cube: ["cube", "hub"],
  bay: ["bay", "hub"],
  deck: ["deck", "hub"],
};

export function createStation(o: StationOptions) {
  const calm = o.reducedMotion;
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor("#05070f");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 3000);
  camera.rotation.order = "YXZ";

  const rooms = buildRooms();
  for (const r of rooms.meshes) scene.add(r.mesh);
  const exterior = buildExterior();
  exterior.visible = false;
  scene.add(exterior);
  const moon = buildMoon();
  scene.add(moon);
  const stars = buildStars();
  scene.add(stars);
  const beacons = BEACONS.map((b) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: b.color }));
    m.position.set(...b.pos);
    scene.add(m);
    return { mesh: m, phase: b.phase };
  });

  const look = createLook(SPAWN.yaw);
  const pos = new THREE.Vector3(...SPAWN.pos);
  let area: Area = "airlock";
  let alive = true;
  let raf = 0;
  let last = performance.now();
  let time = 0;
  let frame = 0;

  const input = new Input(o.root, {
    press: () => false,
    drag: () => {},
    release: () => {},
    key: (code) => ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code),
    gesture: () => {},
  });

  const resize = () => {
    const w = o.root.clientWidth;
    const h = o.root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 80 : 70;
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(o.root);

  const setVisible = (a: Area) => {
    const show = VISIBLE[a];
    for (const r of rooms.meshes) r.mesh.visible = show.includes(r.area);
  };
  setVisible(area);

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (document.hidden) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    frame++;

    const { dx, dy } = input.takeLook();
    let turnX = dx;
    let turnY = dy;
    if (!calm && input.cursor.inside && !input.grabbing) {
      turnX += edgeRate(input.cursor.x, o.root.clientWidth) * dt;
      turnY += edgeRate(input.cursor.y, o.root.clientHeight) * dt;
    }
    turnX += ((input.held("ArrowRight") ? 1 : 0) - (input.held("ArrowLeft") ? 1 : 0)) * KEY_RATE * dt;
    turnLook(look, -turnX, -turnY);
    stepLook(look, dt, calm);

    const now3: V3 = [pos.x, pos.y + 0.5, pos.z];
    const here = areaAt(now3);
    if (here && here !== area) {
      area = here;
      setVisible(area);
      o.hud.area(area);
    }

    camera.position.set(pos.x, pos.y + EYE, pos.z);
    camera.rotation.set(look.pitch.value, look.yaw.value, 0);
    for (const b of beacons) b.mesh.visible = ((time * 0.8 + b.phase) % 1) < 0.18;
    shared.flicker.value = 1;
    renderer.render(scene, camera);
    o.root.dataset.frame = String(frame);
  };
  raf = requestAnimationFrame(tick);
  o.hud.ready();

  return {
    test: {
      place(p: V3, yaw: number, pitch: number) {
        pos.set(...p);
        snapLook(look, yaw, pitch);
      },
      lit(v: number) {
        shared.lit.value = v;
      },
      fog(near: number, far: number) {
        shared.fogNear.value = near;
        shared.fogFar.value = far;
      },
      show(areas: Area[], outside: boolean) {
        for (const r of rooms.meshes) r.mesh.visible = areas.includes(r.area);
        exterior.visible = outside;
      },
    },
    destroy() {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      input.destroy();
      disposeTree(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export type Station = ReturnType<typeof createStation>;
