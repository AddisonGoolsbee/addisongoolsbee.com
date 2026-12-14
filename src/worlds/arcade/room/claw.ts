import * as THREE from "three";
import { box, sphere, type Body, type World } from "../../../engine/physics3d";
import type { Interact } from "../../../engine/interact";
import { palette } from "../../../palette";
import { assemble, chamferBox, lathe, part, ring, rod, type RGB } from "../../../engine/style/shapes";
import { pocket } from "../../../pocket";
import { ITEM, PLACE } from "../pocket";
import type { Kit } from "./cabinet";
import type { createRoomSound } from "./sfx";

type Sound = ReturnType<typeof createRoomSound>;
type V3 = [number, number, number];

const FLOOR = 0.86;
const TOP = 1.76;
const REST = 1.6;
const RANGE = 0.33;
const CHUTE = { x: 0.3, z: 0.3, edge: 0.18 };
const R = 0.055;
const PRONG = 0.1;
const DIAL_STEP = 0.06;
const LEVER_TRAVEL = 0.05;
const LEVER_SPEED = 0.22;
const AIM_SPEED = 0.42;
const TRIES = 3;
const NEAR = 1.4;
const ACCENT = "#ff6fae";
const STOOL = 0.6;
const CATCH = 0.065;
const SLIP = 0.045;

type Phase = "idle" | "ready" | "down" | "close" | "lift" | "carry" | "open";

interface Prize {
  body: Body;
  mesh: THREE.Object3D;
  capsule: boolean;
  tray: number;
}

export function buildClaw(o: { physics: World; interact: Interact; world: THREE.Group; scene: THREE.Scene; kit: Kit; sound: Sound; walking: () => boolean; enter: () => void }) {
  const shell = new THREE.Group();
  shell.position.set(0, 0, 3.7);
  shell.rotation.y = Math.PI;
  shell.updateMatrixWorld(true);
  const live = new THREE.Group();
  live.position.copy(shell.position);
  live.rotation.copy(shell.rotation);
  o.world.add(shell);
  o.scene.add(live);

  const lambert = (color: string, emissive = "#000000") => new THREE.MeshLambertMaterial({ color, emissive, flatShading: true });
  const bodyMat = lambert("#2a1840");
  const feltMat = lambert("#3b1d5a");
  const trimMat = new THREE.MeshBasicMaterial({ color: ACCENT });
  const solid = (size: V3, at: V3, mat: THREE.Material | null) => {
    let mesh: THREE.Mesh | null = null;
    if (mat) {
      mesh = new THREE.Mesh(chamferBox(...size, Math.min(0.02, Math.min(...size) * 0.25)), mat);
      mesh.position.set(...at);
      shell.add(mesh);
    }
    o.physics.add({ shape: box(...size), kind: "static", position: shell.localToWorld(new THREE.Vector3(...at)), quaternion: shell.quaternion.clone(), friction: 0.7 });
    return mesh;
  };
  solid([0.84, FLOOR, 0.6], [0, FLOOR / 2, -0.12], bodyMat);
  solid([0.6, FLOOR, 0.24], [-0.12, FLOOR / 2, 0.3], bodyMat);
  solid([0.24, 0.3, 0.24], [0.3, 0.15, 0.3], bodyMat);
  solid([0.02, 0.56, 0.24], [0.41, 0.58, 0.3], bodyMat);
  solid([0.24, 0.24, 0.02], [0.3, 0.74, 0.41], bodyMat);
  solid([0.24, 0.04, 0.02], [0.3, 0.32, 0.43], trimMat);
  solid([0.01, 0.07, 0.24], [CHUTE.edge, FLOOR + 0.035, 0.3], null);
  solid([0.24, 0.07, 0.01], [0.3, FLOOR + 0.035, CHUTE.edge], null);
  solid([0.84, 0.06, 0.14], [0, 0.89, 0.49], bodyMat);
  const glassH = TOP - FLOOR;
  solid([0.02, glassH, 0.86], [-0.43, FLOOR + glassH / 2, 0], null);
  solid([0.02, glassH, 0.86], [0.43, FLOOR + glassH / 2, 0], null);
  solid([0.86, glassH, 0.02], [0, FLOOR + glassH / 2, -0.43], null);
  solid([0.86, glassH, 0.02], [0, FLOOR + glassH / 2, 0.43], null);
  const roof = solid([0.9, 0.24, 0.9], [0, TOP + 0.12, 0], lambert(ACCENT, "#5a1238"))!;
  solid([0.24, STOOL, 0.24], [-0.8, STOOL / 2, 0], null);
  const tint = (hex: string, k = 1): RGB => {
    const c = new THREE.Color(hex);
    return [c.r * k, c.g * k, c.b * k];
  };
  const navy = tint("#1e2650");
  const pink = tint(ACCENT);
  const steelTint = tint("#c3c9d8");
  const dressed = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const dressing = new THREE.Mesh(
    assemble([
      part(lathe([[0, 0], [0.16, 0], [0.16, 0.025], [0.06, 0.05], [0, 0.05]], 10), navy, { at: [-0.8, 0, 0] }),
      part(rod(0.03, STOOL - 0.1, 8, 0), steelTint, { at: [-0.8, 0.05 + (STOOL - 0.1) / 2, 0] }),
      part(ring(0.1, 0.012, 4, 14), steelTint, { at: [-0.8, 0.24, 0], rot: [Math.PI / 2, 0, 0] }),
      part(lathe([[0, STOOL - 0.06], [0.12, STOOL - 0.06], [0.15, STOOL - 0.03], [0.15, STOOL - 0.005], [0.12, STOOL], [0, STOOL]], 12), pink, { at: [-0.8, 0, 0] }),
      ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => part(chamferBox(0.04, glassH + 0.02, 0.04, 0.01), pink, { at: [sx * 0.43, FLOOR + glassH / 2, sz * 0.43] })),
      ),
      part(chamferBox(0.88, 0.035, 0.035, 0.008), pink, { at: [0, FLOOR + 0.017, 0.43] }),
      part(chamferBox(0.88, 0.035, 0.035, 0.008), pink, { at: [0, FLOOR + 0.017, -0.43] }),
      part(chamferBox(0.035, 0.035, 0.88, 0.008), pink, { at: [0.43, FLOOR + 0.017, 0] }),
      part(chamferBox(0.035, 0.035, 0.88, 0.008), pink, { at: [-0.43, FLOOR + 0.017, 0] }),
      part(chamferBox(0.62, 0.08, 0.02, 0.006), navy, { at: [-0.12, 0.04, 0.425] }),
    ]),
    dressed,
  );
  shell.add(dressing);

  const felt = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), feltMat);
  felt.rotation.x = -Math.PI / 2;
  felt.position.y = FLOOR + 0.002;
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshBasicMaterial({ color: "#05020a" }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.set(0.3, FLOOR + 0.004, 0.3);
  const lipMat = new THREE.MeshBasicMaterial({ color: "#c8f3ff", transparent: true, opacity: 0.3, depthWrite: false });
  const lipA = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.07), lipMat);
  lipA.position.set(CHUTE.edge, FLOOR + 0.035, 0.3);
  lipA.rotation.y = Math.PI / 2;
  const lipB = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.07), lipMat);
  lipB.position.set(0.3, FLOOR + 0.035, CHUTE.edge);
  shell.add(felt, hole, lipA, lipB);
  const trayPick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.22), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  trayPick.position.set(0.3, 0.49, 0.39);
  shell.add(trayPick);

  const glassMat = new THREE.MeshBasicMaterial({ color: "#9fe8ff", transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  for (const [w, at, ry] of [
    [0.86, [0, FLOOR + glassH / 2, 0.43], 0],
    [0.86, [0, FLOOR + glassH / 2, -0.43], 0],
    [0.86, [0.43, FLOOR + glassH / 2, 0], Math.PI / 2],
    [0.86, [-0.43, FLOOR + glassH / 2, 0], Math.PI / 2],
  ] as [number, V3, number][]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, glassH), glassMat);
    pane.position.set(...at);
    pane.rotation.y = ry;
    shell.add(pane);
  }
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: o.kit.glow, color: ACCENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }),
  );
  halo.position.set(0, TOP + 0.12, 0.5);
  halo.scale.set(1.5, 0.7, 1);
  shell.add(halo);
  const slotMat = new THREE.MeshBasicMaterial({ color: "#3a2010" });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.008), lambert("#8a8fa3"));
  plate.position.set(-0.05, 0.7, 0.424);
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.05), slotMat);
  slot.position.z = 0.0045;
  plate.add(slot);
  shell.add(plate);

  const steel = lambert("#c3c9d8");
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.02, 0.03), steel);
  const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.05), steel);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.004, 1, 0.004), lambert("#1a1a22"));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.04, 8), steel);
  const fingerGeometry = assemble([
    part(rod(0.006, 0.06, 5, 0), steelTint, { at: [0.004, -0.028, 0], rot: [0, 0, 0.14] }),
    part(rod(0.006, 0.05, 5, 0), steelTint, { at: [0.0, -0.075, 0], rot: [0, 0, -0.3] }),
    part(chamferBox(0.03, 0.01, 0.016, 0.003), steelTint, { at: [-0.012, -PRONG, 0], rot: [0, 0, 0.35] }),
    part(new THREE.IcosahedronGeometry(0.009, 0), tint("#1a1a22"), { at: [0.008, -0.054, 0] }),
  ]);
  const prongs = [0, 1, 2].map((k) => {
    const pivot = new THREE.Group();
    pivot.rotation.y = (k * Math.PI * 2) / 3;
    const arm = new THREE.Group();
    arm.position.x = 0.026;
    arm.add(new THREE.Mesh(fingerGeometry, dressed));
    pivot.add(arm);
    hub.add(pivot);
    return arm;
  });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), new THREE.MeshBasicMaterial({ color: "#05020a", transparent: true, opacity: 0.55, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.003, 1, 0.003), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.6, depthWrite: false }));
  live.add(rail, carriage, cable, hub, shadow, beam);

  const panelMat = lambert("#140a22");
  const dial = new THREE.Group();
  dial.position.set(-0.24, 0.92, 0.5);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.022, 14), lambert("#e8edff"));
  disc.position.y = 0.011;
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 8), lambert(ACCENT));
  knob.position.set(0.05, 0.04, 0);
  dial.add(disc, knob);
  const leverPlate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.14), panelMat);
  leverPlate.position.set(0.24, 0.923, 0.5);
  const lever = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6), panelMat);
  stick.position.y = 0.045;
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.026, 0), lambert(palette.gold));
  ball.position.y = 0.095;
  lever.add(stick, ball);
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.024, 12), new THREE.MeshLambertMaterial({ color: palette.berry, emissive: "#3a0812", flatShading: true }));
  button.position.set(0.03, 0.932, 0.52);
  live.add(dial, leverPlate, lever, button);
  live.updateMatrixWorld(true);

  const prizes: Prize[] = [];
  const dudColors = ["#7fe283", "#6fb8ff", "#a26bff", "#ff8a3d", "#2dd4bf", "#e8edff", "#ff4d6d"];
  const addPrize = (local: THREE.Vector3, capsule: boolean, color: string) => {
    let mesh: THREE.Object3D;
    if (capsule) {
      mesh = new THREE.Group();
      const top = new THREE.Mesh(new THREE.SphereGeometry(R, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), lambert(palette.gold, "#3a2a00"));
      const bottom = new THREE.Mesh(new THREE.SphereGeometry(R, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lambert(ACCENT));
      mesh.add(top, bottom);
    } else mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(R, 1), lambert(color));
    const body = o.physics.add({ shape: sphere(R), position: shell.localToWorld(local.clone()), mass: 0.08, friction: 0.9, restitution: 0.05, linearDamping: 0.4, angularDamping: 1.2 });
    o.physics.bind(body, mesh);
    o.scene.add(mesh);
    prizes.push({ body, mesh, capsule, tray: 0 });
  };
  const spots: [number, number][] = [
    [-0.3, -0.3], [-0.18, -0.31], [-0.06, -0.29], [0.07, -0.3], [-0.31, -0.17], [-0.19, -0.18],
    [-0.07, -0.16], [0.06, -0.17], [-0.3, -0.05], [-0.18, -0.04], [0.06, -0.04], [-0.3, 0.08],
  ];
  const capsuleSpot = 6;
  spots.forEach(([x, z], k) => {
    if (k === capsuleSpot && pocket.has(ITEM.capsule)) return;
    addPrize(new THREE.Vector3(x, FLOOR + R + 0.002, z), k === capsuleSpot, dudColors[k % dudColors.length]);
  });

  let phase: Phase = "idle";
  let credits = 0;
  let paying = false;
  const claw = { x: CHUTE.x, z: CHUTE.z, y: REST, open: 0.5, t: 0 };
  let caught: { prize: Prize; offset: THREE.Vector3; grip: number } | null = null;
  let dialAngle = 0;
  let leverAt = 0;
  let whirred = -1;
  let time = 0;
  let won = 0;
  let wonAt = -9;
  let shown = false;
  const steer = { x: 0, z: 0 };
  let aim: { x: number; z: number } | null = null;

  const local = new THREE.Vector3();
  const target = new THREE.Vector3();
  const toLocal = (p: THREE.Vector3) => shell.worldToLocal(local.copy(p));
  const flat = (p: THREE.Vector3) => Math.hypot(p.x - claw.x, p.z - claw.z);

  const release = () => {
    if (!caught) return;
    caught.prize.body.gravityScale = 1;
    caught.prize.body.wake();
    caught = null;
  };

  const move = (dt: number) => {
    if (viewing && phase === "idle" && (steer.x || steer.z || aim)) coin();
    if (phase !== "ready" || !(steer.x || steer.z || aim)) return;
    const dx = aim ? THREE.MathUtils.clamp((aim.x - claw.x) / 0.04, -1, 1) : steer.x;
    const dz = aim ? THREE.MathUtils.clamp((aim.z - claw.z) / 0.04, -1, 1) : steer.z;
    const n = Math.hypot(dx, dz) > 1 ? Math.hypot(dx, dz) : 1;
    const nx = THREE.MathUtils.clamp(claw.x + (dx / n) * AIM_SPEED * dt, -RANGE, RANGE);
    const nz = THREE.MathUtils.clamp(claw.z + (dz / n) * AIM_SPEED * dt, -RANGE, RANGE);
    if (Math.abs(nx - claw.x) + Math.abs(nz - claw.z) > 1e-5) hum();
    claw.x = nx;
    claw.z = nz;
  };

  const step = (h: number) => {
    if (phase === "ready" && leverAt !== 0) {
      const next = THREE.MathUtils.clamp(claw.z + (leverAt / LEVER_TRAVEL) * LEVER_SPEED * h, -RANGE, RANGE);
      if (next !== claw.z) hum();
      claw.z = next;
    }
    if (phase === "down") {
      claw.y -= 0.45 * h;
      let stop = FLOOR + 0.004;
      for (const p of prizes) {
        const at = toLocal(p.body.position);
        if (flat(at) < 0.07) stop = Math.max(stop, at.y + R - 0.035);
      }
      if (claw.y - PRONG <= stop) {
        phase = "close";
        claw.t = 0;
      }
    } else if (phase === "close") {
      claw.t += h;
      claw.open = 0.5 * (1 - Math.min(1, claw.t / 0.4));
      if (claw.t >= 0.4) {
        let best: { prize: Prize; d: number } | null = null;
        for (const p of prizes) {
          const at = toLocal(p.body.position);
          const d = flat(at);
          if (d < CATCH && Math.abs(at.y - (claw.y - PRONG + 0.02)) < 0.09 && (!best || d < best.d)) best = { prize: p, d };
        }
        if (best) {
          const at = toLocal(best.prize.body.position);
          caught = { prize: best.prize, offset: new THREE.Vector3(at.x - claw.x, 0, at.z - claw.z), grip: best.d };
          best.prize.body.gravityScale = 0;
        }
        phase = "lift";
        o.sound.whirr(0.9);
      }
    } else if (phase === "lift") {
      claw.y = Math.min(REST, claw.y + 0.35 * h);
      if (claw.y >= REST) {
        if (caught && caught.grip > SLIP) release();
        phase = "carry";
        o.sound.whirr(1.2);
      }
    } else if (phase === "carry") {
      const dx = CHUTE.x - claw.x;
      const dz = CHUTE.z - claw.z;
      const d = Math.hypot(dx, dz);
      const move = Math.min(d, 0.25 * h);
      if (d > 1e-4) {
        claw.x += (dx / d) * move;
        claw.z += (dz / d) * move;
      }
      if (d < 1e-3) {
        phase = "open";
        claw.t = 0;
      }
    } else if (phase === "open") {
      claw.t += h;
      claw.open = 0.5 * Math.min(1, claw.t / 0.3);
      if (claw.t > 0.1) release();
      if (claw.t >= 0.3) phase = credits > 0 ? "ready" : "idle";
    }
    if (caught) {
      const b = caught.prize.body;
      shell.localToWorld(target.set(claw.x + caught.offset.x, claw.y - PRONG + 0.01, claw.z + caught.offset.z));
      b.wake();
      b.velocity.subVectors(target, b.position).divideScalar(h).clampLength(0, 3);
      b.angular.multiplyScalar(0.8);
    }
    for (const p of prizes) {
      const at = toLocal(p.body.position);
      const inTray = at.y < 0.55 && at.x > CHUTE.edge && at.z > CHUTE.edge;
      if (inTray && p.tray === 0) {
        won++;
        wonAt = time;
        o.sound.chime();
      }
      p.tray = inTray ? p.tray + h : 0;
      if (!p.capsule && p.tray > 1.5) {
        const [x, z] = spots[(prizes.indexOf(p) * 5 + Math.floor(time)) % spots.length];
        p.body.teleport(shell.localToWorld(new THREE.Vector3(x, 1.4, z)));
        p.tray = 0;
      }
    }
  };
  const offStep = o.physics.onStep((h) => {
    time += h;
    step(h);
  });

  const ready = () => o.walking() && phase === "ready";
  let pressed = -1;
  let refused = -1;
  let ticked = 0;
  const tick = (amount: number) => {
    ticked += Math.abs(amount);
    if (ticked < 0.35) return;
    ticked = 0;
    o.sound.clack();
  };
  let viewing = false;
  const coin = () => {
    credits += TRIES;
    if (phase === "idle") phase = "ready";
    o.sound.clink();
  };
  const stepUp = () => {
    if (!o.walking()) return;
    if (phase === "idle") coin();
    o.enter();
  };
  const drop = () => {
    if (phase === "idle") coin();
    if (phase !== "ready") {
      refused = time;
      return false;
    }
    pressed = time;
    credits--;
    aim = null;
    phase = "down";
    claw.open = 0.5;
    o.sound.whirr(1.4);
    return true;
  };
  const hum = () => {
    if (time - whirred < 0.14) return;
    whirred = time;
    o.sound.whirr(0.14);
  };
  const offs = [
    o.interact.register({ id: "claw", object: shell, label: "Claw machine", enabled: o.walking, act: stepUp }),
    o.interact.register({ id: "claw:slot", object: plate, label: "Coin slot", enabled: o.walking, act: stepUp }),
    o.interact.register({
      id: "claw:dial",
      object: dial,
      label: "Dial",
      enabled: o.walking,
      grip: {
        motion: { kind: "turn", axis: new THREE.Vector3(0, 1, 0), center: live.localToWorld(dial.position.clone()) },
        move: (amount) => {
          if (!ready()) {
            dialAngle += amount;
            tick(amount);
            return amount;
          }
          const next = THREE.MathUtils.clamp(claw.x - amount * DIAL_STEP, -RANGE, RANGE);
          const applied = (claw.x - next) / DIAL_STEP;
          claw.x = next;
          dialAngle += applied;
          if (applied !== 0) hum();
          return applied;
        },
      },
    }),
    o.interact.register({
      id: "claw:lever",
      object: lever,
      label: "Lever",
      enabled: o.walking,
      grip: {
        motion: { kind: "slide", axis: new THREE.Vector3(0, 0, 1).applyQuaternion(shell.quaternion) },
        move: (amount) => {
          const next = THREE.MathUtils.clamp(leverAt + amount, -LEVER_TRAVEL, LEVER_TRAVEL);
          const applied = next - leverAt;
          leverAt = next;
          return applied;
        },
        end: () => (leverAt = 0),
      },
    }),
    o.interact.register({
      id: "claw:button",
      object: button,
      label: "Red button",
      enabled: o.walking,
      act: () => {
        if (o.walking()) drop();
      },
    }),
  ];

  let offCapsule: (() => void) | null = null;
  const takeCapsule = (p: Prize) => {
    if (!o.walking() || p.tray <= 0.4) return;
    pocket.give(ITEM.capsule);
    o.sound.chime();
    o.physics.remove(p.body);
    o.physics.unbind(p.mesh);
    o.scene.remove(p.mesh);
    prizes.splice(prizes.indexOf(p), 1);
    offCapsule?.();
    offCapsule = null;
  };
  const offerCapsule = () => {
    const p = prizes.find((x) => x.capsule);
    const can = !!p && p.tray > 0.4;
    if (p && can && !offCapsule) offCapsule = o.interact.register({ id: "claw:capsule", object: trayPick, label: "Capsule", enabled: o.walking, act: () => takeCapsule(p) });
    else if (!can && offCapsule) {
      offCapsule();
      offCapsule = null;
    }
  };

  const offUse = pocket.onUse(ITEM.slug, (ctx) => {
    if (ctx.place === PLACE.claw) paying = true;
  });
  const offTake = pocket.on("take", ({ id }) => {
    if (id !== ITEM.slug || !paying) return;
    paying = false;
    credits += TRIES;
    if (phase === "idle") phase = "ready";
    o.sound.clink();
  });

  const front = new THREE.Vector3();
  shell.localToWorld(front.set(0, 0, 0.75));

  return {
    stool: shell.localToWorld(new THREE.Vector3(-0.8, STOOL, 0)),
    center: shell.position.clone(),
    view(pos: THREE.Vector3, look: THREE.Vector3) {
      shell.localToWorld(pos.set(0, 3.3, 0.3));
      shell.localToWorld(look.set(0, FLOOR, -0.02));
    },
    viewing(on: boolean) {
      viewing = on;
      roof.visible = !on;
      halo.visible = !on;
      rail.visible = !on;
    },
    get tries() {
      return credits;
    },
    steer(x: number, z: number) {
      steer.x = x;
      steer.z = z;
      if (x || z) aim = null;
    },
    aimAt(world: THREE.Vector3 | null) {
      if (!world) {
        aim = null;
        return;
      }
      const at = toLocal(world);
      aim = { x: THREE.MathUtils.clamp(at.x, -RANGE, RANGE), z: THREE.MathUtils.clamp(at.z, -RANGE, RANGE) };
    },
    floor: () => shell.localToWorld(new THREE.Vector3(0, FLOOR + R, 0)).y,
    drop,
    get busy() {
      return phase !== "idle" && phase !== "ready";
    },
    landed() {
      const p = prizes.find((x) => x.capsule);
      if (!p || p.tray <= 0.8) {
        shown = false;
        return null;
      }
      if (shown) return null;
      shown = true;
      return p.body.position.clone();
    },
    get winning() {
      return time - wonAt < 1.2;
    },
    near: (feet: THREE.Vector3) => o.walking() && Math.hypot(feet.x - front.x, feet.z - front.z) < NEAR,
    update(dt: number) {
      move(dt);
      offerCapsule();
      rail.position.set(0, TOP - 0.03, claw.z);
      carriage.position.set(claw.x, TOP - 0.06, claw.z);
      hub.position.set(claw.x, claw.y, claw.z);
      const length = TOP - 0.08 - claw.y;
      cable.scale.y = Math.max(0.001, length);
      cable.position.set(claw.x, claw.y + length / 2 + 0.02, claw.z);
      for (const arm of prongs) arm.rotation.z = claw.open;
      let ground = FLOOR + 0.003;
      for (const p of prizes) {
        const at = toLocal(p.body.position);
        if (flat(at) < R && at.y < claw.y - PRONG) ground = Math.max(ground, at.y + Math.sqrt(R * R - flat(at) ** 2) + 0.002);
      }
      shadow.position.set(claw.x, ground, claw.z);
      const gap = claw.y - PRONG - ground;
      beam.visible = phase === "ready" && gap > 0.01;
      beam.scale.y = Math.max(0.001, gap);
      beam.position.set(claw.x, ground + gap / 2, claw.z);
      dial.rotation.y = dialAngle;
      lever.position.set(0.24, 0.926, 0.5 + leverAt);
      slotMat.color.set(time - refused < 0.5 && Math.sin((time - refused) * 40) > 0 ? palette.berry : phase === "idle" ? "#3a2010" : palette.gold);
      button.position.y = 0.932 - (time - pressed < 0.15 ? 0.01 : 0);
      (halo.material as THREE.SpriteMaterial).opacity = phase === "idle" ? 0.2 : 0.45;
    },
    part: (id: string): THREE.Object3D | undefined =>
      ({ claw: shell, "claw:dial": dial, "claw:knob": knob, "claw:lever": lever, "claw:button": button, "claw:slot": plate, "claw:capsule": prizes.find((p) => p.capsule)?.mesh })[id],
    probe: () => ({
      phase,
      credits,
      won,
      x: claw.x,
      z: claw.z,
      y: claw.y,
      caught: !!caught,
      capsule: prizes.some((p) => p.capsule),
      tray: prizes.some((p) => p.capsule && p.tray > 0.4),
      prizes: prizes.map((p) => p.body.position.toArray()),
    }),
    dispose() {
      offStep();
      offUse();
      offTake();
      offCapsule?.();
      offs.forEach((off) => off());
    },
  };
}
