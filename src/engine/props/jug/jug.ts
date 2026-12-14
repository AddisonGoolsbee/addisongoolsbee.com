import { Group, Mesh, Quaternion, Vector3, type Object3D } from "three";
import { SLEEP, convex, type Body, type Shape, type World } from "../../physics3d";
import { withOutline } from "../../style";
import { HULL_PROFILE, JUG, SLICES, SLOSH_K, level, massProps, sloshNormal, sloshOmega, sloshStep, spillRate, type Slosh } from "./model";
import { DEFAULT_TINT, SIDES, acquireKit, blobMaterial, releaseKit, tint as tintFor, waterMaterial } from "./parts";
import { acquireSpill, releaseSpill, SPILL, type Floor } from "./spill";
import { acquireSound, clunk, glug, releaseSound, slosh as sloshSound } from "./sound";

type Hull = Extract<Shape, { type: "hull" }>["hull"];

export interface JugOptions {
  position: Vector3;
  quaternion?: Quaternion;
  fill?: number;
  capped?: boolean;
  tint?: string;
  item?: string;
  name?: string;
  sleeping?: boolean;
}

export type JugEvent = "tipped" | "spilled" | "empty";

const CAP_ROWS: [number, number][] = [
  [0.046, 0.53],
  [0.036, 0.537],
];

function jugHull(rows: [number, number][]): Hull {
  const points: Vector3[] = [];
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2;
    for (const [r, y] of rows) points.push(new Vector3(r * Math.sin(a), y, r * Math.cos(a)));
  }
  const { shape, center } = convex(points);
  return translate((shape as { hull: Hull }).hull, center);
}

function translate(h: Hull, o: Vector3): Hull {
  const verts = h.verts.map((v) => v.clone().add(o));
  return {
    verts,
    faces: h.faces.map((f) => ({ normal: f.normal, offset: f.offset + f.normal.dot(o), verts: f.verts })),
    edges: h.edges,
    radius: Math.max(...verts.map((v) => v.length())),
  };
}

let hulls: { open: Hull; capped: Hull } | null = null;

const MOUTH = new Vector3(0, JUG.mouth.y, 0);
const UP = new Vector3(0, 1, 0);
const INSIDE = 0.132;
const BASE = 0.006;

export function createJug(world: World, scene: Object3D, o: JugOptions) {
  hulls ??= { open: jugHull(HULL_PROFILE), capped: jugHull([...HULL_PROFILE, ...CAP_ROWS]) };
  const kit = acquireKit();
  const spill = acquireSpill(world, scene);
  acquireSound();
  const skin = tintFor(kit, o.tint ?? DEFAULT_TINT);

  const object = new Group();
  object.name = o.name ?? "jug";
  const inner = new Group();
  object.add(inner);
  const back = new Mesh(kit.shell, skin.back);
  back.renderOrder = 1;
  const front = withOutline(new Mesh(kit.shell, skin.front));
  front.renderOrder = 2;
  const cap = withOutline(new Mesh(kit.cap, skin.cap));
  const water = new Mesh(kit.water, waterMaterial());
  const blob = new Mesh(kit.blob, blobMaterial());
  blob.visible = false;
  inner.add(water, blob, back, front, cap);
  scene.add(object);

  let capped = o.capped ?? true;
  let volume = Math.min(1, Math.max(0, o.fill ?? 1)) * JUG.capacity;
  let com = massProps(volume / JUG.capacity).com;
  const q0 = o.quaternion?.clone() ?? new Quaternion();
  const body: Body = world.add({
    shape: { type: "hull", hull: translate(capped ? hulls.capped : hulls.open, new Vector3(0, -com, 0)) },
    position: o.position.clone().add(new Vector3(0, com, 0).applyQuaternion(q0)),
    quaternion: q0,
    mass: 1,
    friction: 0.7,
    item: o.item,
    name: o.name,
  });
  world.bind(body, object);

  let massVolume = -1;
  let waterCom = 0;
  let uprightDepth = 0;

  const axis = new Vector3();
  const shift = new Vector3();
  const reshape = () => {
    const fill = volume / JUG.capacity;
    const mp = massProps(fill);
    body.mass = mp.mass;
    body.invMass = 1 / mp.mass;
    body.invInertiaLocal = [1 / mp.inertia[0], 0, 0, 0, 1 / mp.inertia[1], 0, 0, 0, 1 / mp.inertia[2]];
    body.updateInertia();
    body.restitution = 0.34 - 0.3 * fill;
    shift.set(0, mp.com - com, 0).applyQuaternion(body.quaternion);
    body.position.add(shift);
    body.previous.position.add(shift);
    com = mp.com;
    waterCom = mp.waterCom;
    uprightDepth = volume > 0 ? level(UP, volume).d - BASE : 0;
    body.reshape({ type: "hull", hull: translate(capped ? hulls!.capped : hulls!.open, new Vector3(0, -com, 0)) });
    inner.position.y = -com;
    massVolume = volume;
  };
  reshape();
  if (o.sleeping) body.sleep();

  const listeners: Record<JugEvent, Set<() => void>> = { tipped: new Set(), spilled: new Set(), empty: new Set() };
  const emit = (e: JugEvent) => listeners[e].forEach((fn) => fn());

  const s: Slosh = { d: new Vector3(), v: new Vector3() };
  const g = new Vector3();
  const up = new Vector3();
  const accel = new Vector3();
  const lastVel = new Vector3();
  const qInv = new Quaternion();
  const nW = new Vector3();
  const nL = new Vector3();
  const lcom = new Vector3();
  const arm = new Vector3();
  const mouthW = new Vector3();
  const tmp = new Vector3();
  const jet = new Vector3();
  const bp = new Vector3();
  const bv = new Vector3();
  const local = new Vector3();
  const normal = new Vector3();
  let blobbing = false;
  let blobAmp = 0;
  let blobAmpV = 0;
  let escapeCool = 0;
  let tipped = false;
  let pouring = false;
  let dry = 1;
  let quiet = true;
  let emptied = volume <= 0;
  let awake = false;
  let still = JUG.settle;
  let floor: Floor | null = null;
  let floorAge = 1;
  let pourAcc = 0;
  let glugPhase = 0;
  let sloshCool = 0;
  let clock = 0;
  let lastClunk = -1;
  let seed = 1 + body.id * 7919;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  };
  const uniforms = (water.material as ReturnType<typeof waterMaterial>).uniforms;
  const blobUniforms = (blob.material as ReturnType<typeof blobMaterial>).uniforms;

  const lose = (dv: number) => {
    volume = Math.max(0, volume - dv);
    if (volume < 1e-7) volume = 0;
    if (Math.abs(volume - massVolume) > JUG.capacity * 0.003 || (volume === 0 && massVolume > 0)) reshape();
    if (volume === 0 && !emptied) {
      emptied = true;
      emit("empty");
    }
  };

  const keep = (on: boolean) => {
    if (on === awake) return;
    awake = on;
    world.keepAwake(body, on);
  };

  const origin = (out: Vector3) => out.set(0, -com, 0).applyQuaternion(body.quaternion).add(body.position);
  const attach = new Vector3();
  const surface = (out: Vector3) => out.set(0, uprightDepth + BASE - com, 0).applyQuaternion(body.quaternion).add(body.position);

  const enterBlob = () => {
    blobbing = true;
    origin(bp).add(tmp.set(0, waterCom, 0).applyQuaternion(body.quaternion));
    body.pointVelocity(bp, bv);
    blobAmp = 0.3;
    s.d.set(0, 0, 0);
    s.v.set(0, 0, 0);
  };

  const leaveBlob = () => {
    blobbing = false;
    body.pointVelocity(bp, tmp);
    s.v.subVectors(bv, tmp).multiplyScalar(0.05);
  };

  const stepBlob = (h: number) => {
    bv.addScaledVector(g, h);
    bp.addScaledVector(bv, h);
    const radius = Math.cbrt((3 * volume) / (4 * Math.PI));
    const rh = Math.min(radius, INSIDE - 0.006);
    const rv = Math.min(0.24, (3 * volume) / (4 * Math.PI * rh * rh));
    const lo = BASE + rv;
    const hi = Math.max(lo, 0.4 - rv * 0.6);
    qInv.copy(body.quaternion).invert();
    origin(tmp);
    local.subVectors(bp, tmp).applyQuaternion(qInv);
    normal.set(0, 0, 0);
    const room = Math.max(0, INSIDE - rh);
    const radial = Math.hypot(local.x, local.z);
    if (radial > room) {
      normal.set(local.x / radial, 0, local.z / radial);
      local.x *= room / radial;
      local.z *= room / radial;
    }
    let top = false;
    if (local.y > hi) {
      normal.y += 1;
      local.y = hi;
      top = true;
    } else if (local.y < lo) {
      normal.y -= 1;
      local.y = lo;
    }
    escapeCool -= h;
    if (normal.lengthSq() > 0) {
      normal.normalize().applyQuaternion(body.quaternion);
      bp.copy(local).applyQuaternion(body.quaternion).add(tmp);
      const vn = jet.copy(bv).sub(body.pointVelocity(bp, arm)).dot(normal);
      if (vn > 0) {
        const outward = axis.copy(UP).applyQuaternion(body.quaternion);
        if (top && !capped && escapeCool <= 0 && vn > JUG.escape && normal.dot(outward) > 0.5) {
          const leave = Math.min(volume, Math.max(0.0015, volume * 0.3));
          origin(mouthW).add(tmp.copy(MOUTH).applyQuaternion(body.quaternion)).addScaledVector(outward, 0.04);
          spill.release(mouthW, jet.copy(bv).addScaledVector(outward, 0.15), leave, body);
          escapeCool = 0.5;
          lose(leave);
          emit("spilled");
        }
        bv.addScaledVector(normal, -1.25 * vn);
        body.applyImpulse(tmp.copy(normal).multiplyScalar(1.25 * vn * volume * JUG.density * 0.5), bp);
        blobAmpV += Math.min(3, vn * 1.5);
      }
    }
    blobAmpV += (-blobAmp * 80 - blobAmpV * 3) * h;
    blobAmp += blobAmpV * h;
    blob.position.copy(local);
    blob.scale.set(rh, rv, rh);
    blobUniforms.uTime.value = clock;
    blobUniforms.uAmp.value = 0.04 + Math.min(0.25, Math.abs(blobAmp) * 0.3);
  };

  const stepWater = (h: number, gm: number) => {
    up.copy(g).divideScalar(-gm);
    accel.addScaledVector(up, -accel.dot(up));
    const omega = sloshOmega(gm, uprightDepth);
    sloshStep(s, accel, omega, JUG.sloshDamping, h);
    s.d.addScaledVector(up, -s.d.dot(up));
    s.v.addScaledVector(up, -s.v.dot(up));
    qInv.copy(body.quaternion).invert();
    nL.copy(up).applyQuaternion(qInv);
    level(nL, volume, SLICES, lcom);
    arm.copy(lcom).sub(tmp.set(0, waterCom, 0)).applyQuaternion(body.quaternion);
    body.torque.add(tmp.crossVectors(arm, g).multiplyScalar(volume * JUG.density));
    body.applyForce(jet.copy(s.d).multiplyScalar(omega * omega).addScaledVector(s.v, 2 * JUG.sloshDamping * omega).multiplyScalar(volume * JUG.density * JUG.sloshMass * JUG.wobble), surface(attach));
    sloshNormal(up, s.d, nW);
    nL.copy(nW).applyQuaternion(qInv);
    const lv = level(nL, volume, SLICES, lcom);
    uniforms.uPlane.value.set(nL.x, nL.y, nL.z, lv.d);
    const stir = s.v.length() * SLOSH_K;
    uniforms.uStir.value = Math.min(1, stir * 0.6);
    uniforms.uTime.value = clock;
    const aMag = accel.length();
    sloshCool -= h;
    if (aMag > 7 && volume > 0.001 && sloshCool <= 0) {
      sloshSound(Math.min(1, aMag / 40) * Math.min(1, volume / 0.008), volume / JUG.capacity, body.position);
      sloshCool = 0.32;
    }
    const rate = capped || volume <= 0 ? 0 : spillRate(lv.d - nL.dot(MOUTH), gm);
    dry = rate > 0 ? 0 : dry + h;
    if (rate <= 0) {
      pouring = false;
      return still < JUG.settle && (stir > 0.02 || s.d.length() * SLOSH_K > 0.01);
    }
    if (!pouring && dry === 0 && quiet) {
      glugPhase = 0;
      emit("spilled");
    }
    pouring = true;
    quiet = false;
    const before = glugPhase;
    glugPhase += h * Math.PI * 2 * (3.2 + 3.4 * (1 - volume / JUG.capacity));
    if (Math.floor(before / (Math.PI * 2)) !== Math.floor(glugPhase / (Math.PI * 2))) glug(Math.min(1, rate / 0.0015), volume / JUG.capacity, body.position);
    const pulse = Math.max(0, Math.sin(glugPhase));
    const dv = Math.min(volume, rate * (0.3 + 2.8 * pulse * pulse) * h);
    origin(mouthW).add(tmp.copy(MOUTH).applyQuaternion(body.quaternion));
    floorAge += h;
    if (floorAge > 0.12) {
      floor = spill.floor(mouthW, tmp.copy(up).negate(), body);
      floorAge = 0;
    }
    const exit = Math.sqrt(2 * gm * Math.max(0.01, lv.d - nL.dot(MOUTH) + JUG.mouth.radius));
    pourAcc += dv;
    for (let i = 0; i < 8 && pourAcc >= SPILL.dropVolume; i++) {
      body.pointVelocity(mouthW, jet).addScaledVector(axis, exit * 0.5);
      jet.x += rand() * 0.3;
      jet.y += rand() * 0.3;
      jet.z += rand() * 0.3;
      spill.pour(tmp.copy(mouthW).addScaledVector(axis, 0.01), jet, SPILL.dropVolume, floor, body);
      pourAcc -= SPILL.dropVolume;
    }
    lose(dv);
    return true;
  };

  world.gravityAt(body.position, g);
  if (g.lengthSq() > 0) {
    nL.copy(g).negate().normalize().applyQuaternion(qInv.copy(body.quaternion).invert());
    uniforms.uPlane.value.set(nL.x, nL.y, nL.z, level(nL, volume).d);
  }
  cap.visible = capped;

  const offStep = world.onStep((h) => {
    clock += h;
    still = body.velocity.lengthSq() > SLEEP.linear ** 2 || body.angular.lengthSq() > SLEEP.angular ** 2 ? 0 : still + h;
    body.pointVelocity(surface(attach), tmp);
    accel.subVectors(tmp, lastVel).divideScalar(h);
    if (accel.lengthSq() > 3600) accel.setLength(60);
    lastVel.copy(tmp);
    world.gravityAt(body.position, g);
    const gm = g.length();
    const weightless = gm < JUG.blobBelow;
    if (volume > 0 && weightless !== blobbing && (weightless || gm > JUG.blobBelow * 1.5)) {
      if (weightless) enterBlob();
      else leaveBlob();
    }
    if (dry > 0.6) quiet = true;
    if (gm >= JUG.blobBelow) {
      axis.copy(UP).applyQuaternion(body.quaternion);
      const tilt = Math.acos(Math.min(1, Math.max(-1, -axis.dot(g) / gm)));
      if (!tipped && tilt > JUG.tipAt) {
        tipped = true;
        emit("tipped");
      } else if (tipped && tilt < JUG.rightAt) tipped = false;
    }
    water.visible = volume > 0 && !blobbing;
    blob.visible = volume > 0 && blobbing;
    if (volume <= 0) {
      pouring = false;
      keep(false);
      return;
    }
    if (body.sleeping && !blobbing && !pouring && s.v.lengthSq() * SLOSH_K * SLOSH_K < 1e-5) return;
    if (blobbing) {
      stepBlob(h);
      keep(true);
      return;
    }
    keep(stepWater(h, gm));
  });

  const offImpact = world.onImpact((imp) => {
    if (imp.a !== body && imp.b !== body) return;
    if (clock - lastClunk < 0.06) return;
    lastClunk = clock;
    clunk(imp.speed, volume / JUG.capacity, imp.point);
  });

  return {
    body,
    object,
    get fill() {
      return volume / JUG.capacity;
    },
    set fill(f: number) {
      volume = Math.min(1, Math.max(0, f)) * JUG.capacity;
      emptied = volume <= 0;
      if (blobbing && volume <= 0) blobbing = false;
      reshape();
    },
    get capped() {
      return capped;
    },
    set capped(c: boolean) {
      capped = c;
      cap.visible = c;
      reshape();
    },
    get tipped() {
      return tipped;
    },
    get spilling() {
      return pouring;
    },
    get blob() {
      return blobbing;
    },
    on(e: JugEvent, fn: () => void) {
      listeners[e].add(fn);
      return () => listeners[e].delete(fn);
    },
    dispose() {
      offStep();
      offImpact();
      keep(false);
      world.unbind(object);
      world.remove(body);
      scene.remove(object);
      (water.material as { dispose(): void }).dispose();
      (blob.material as { dispose(): void }).dispose();
      for (const set of Object.values(listeners)) set.clear();
      releaseSpill(world);
      releaseSound();
      releaseKit();
    },
  };
}

export type Jug = ReturnType<typeof createJug>;
