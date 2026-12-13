import * as THREE from "three";
import { box, convex, type Body, type Shape, type World } from "../../../engine/physics3d";
import type { Interact } from "../../../engine/interact";
import { disposeTree } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { ITEM } from "../pocket";
import { CABINET_CENTER, CABINET_SIZE, RETURN, type Cabinet } from "./cabinet";
import type { createRoomSound } from "./sfx";

type Sound = ReturnType<typeof createRoomSound>;

const STIFF = 48;
const DAMP = 0.7;
const HAND = 60;
const HAND_MAX = 2.6;
const LEAD = 0.07;
const MAX_TILT = 0.24;
const BOUNCE = 0.35;
const HALF = CABINET_SIZE[0] / 2;
const FLAP_MAX = 1.1;
const RATTLES = 4;
const RATTLE_WINDOW = 3;

export interface RockingCabinet {
  index: number;
  id: string;
  title: string;
  node: THREE.Object3D;
  mirror: THREE.Object3D;
  cab: Cabinet;
  slug: boolean;
  cartridge: boolean;
}

interface Rocker extends RockingCabinet {
  body: Body;
  tilt: number;
  spin: number;
  hand: number | null;
  flap: number;
  flapHeld: boolean;
  deep: boolean;
  rattles: number[];
}

interface Loose {
  body: Body;
  mesh: THREE.Mesh;
  item: string;
  label: string;
  off: (() => void) | null;
}

export function createRocking(o: { physics: World; interact: Interact; scene: THREE.Scene; sound: Sound; walking: () => boolean; feet: () => THREE.Vector3; cabinets: RockingCabinet[] }) {
  const pivot = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const pose = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const tiltQuat = new THREE.Quaternion();
  const delta = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  const center = new THREE.Vector3(...CABINET_CENTER);

  const placeLocal = (tilt: number, point: THREE.Vector3, out: THREE.Vector3) => {
    pivot.set(tilt >= 0 ? -HALF : HALF, 0, CABINET_CENTER[2]);
    tiltQuat.setFromAxisAngle(Z, tilt);
    return out.copy(point).sub(pivot).applyQuaternion(tiltQuat).add(pivot);
  };
  const toWorld = (node: THREE.Object3D, p: THREE.Vector3) => p.applyQuaternion(node.quaternion).add(node.position);

  const rockers: Rocker[] = o.cabinets.map((c) => ({
    ...c,
    body: o.physics.add({ shape: box(...CABINET_SIZE), kind: "kinematic", position: toWorld(c.node, center.clone()), quaternion: c.node.quaternion.clone(), friction: 0.6 }),
    tilt: 0,
    spin: 0,
    hand: null,
    flap: 0,
    flapHeld: false,
    deep: false,
    rattles: [],
  }));

  const loose: Loose[] = [];
  const offs: (() => void)[] = [];
  let time = 0;

  const drop = (item: string, label: string, mesh: THREE.Mesh, shape: Shape, at: THREE.Vector3, rotation: THREE.Quaternion, velocity: THREE.Vector3, mass: number, friction: number) => {
    const body = o.physics.add({ shape, position: at, quaternion: rotation, velocity, mass, friction, restitution: 0.15 });
    o.physics.bind(body, mesh);
    o.scene.add(mesh);
    mesh.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ visible: false })));
    const entry: Loose = { body, mesh, item, label, off: null };
    loose.push(entry);
    return entry;
  };
  const reachable = (l: Loose) => l.body.position.y < 0.6 || o.feet().y > 0.35;
  const offer = (l: Loose) => {
    const can = reachable(l);
    if (can && !l.off)
      l.off = o.interact.register({
        id: `loose:${l.item}`,
        object: l.mesh,
        label: l.label,
        enabled: o.walking,
        act: () => {
          if (!o.walking() || !reachable(l) || !pocket.give(l.item)) return;
          o.sound.chime();
          remove(l);
        },
      });
    else if (!can && l.off) {
      l.off();
      l.off = null;
    }
  };
  const remove = (entry: Loose) => {
    entry.off?.();
    o.physics.remove(entry.body);
    o.physics.unbind(entry.mesh);
    o.scene.remove(entry.mesh);
    disposeTree(entry.mesh);
    loose.splice(loose.indexOf(entry), 1);
  };
  const lying = (item: string) => loose.some((l) => l.item === item);

  const coinPoints = Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * Math.PI * 2;
    return [new THREE.Vector3(Math.cos(a) * 0.022, 0.003, Math.sin(a) * 0.022), new THREE.Vector3(Math.cos(a) * 0.022, -0.003, Math.sin(a) * 0.022)];
  }).flat();
  const slugShape = convex(coinPoints).shape;
  const dropSlug = (r: Rocker) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 10), new THREE.MeshLambertMaterial({ color: "#b9c0cf", flatShading: true }));
    const at = toWorld(r.node, placeLocal(r.tilt, new THREE.Vector3(0, RETURN.y - 0.04, RETURN.z + 0.23), new THREE.Vector3()));
    const v = new THREE.Vector3(0.1, 0.3, 0.5).applyQuaternion(r.node.quaternion);
    drop(ITEM.slug, "Slug", mesh, slugShape, at, r.node.quaternion.clone(), v, 0.01, 0.5);
    o.sound.clink();
  };

  const CART: [number, number, number] = [0.13, 0.026, 0.17];
  const cartridgeRest = new THREE.Vector3(HALF - 0.18, CABINET_SIZE[1] + CART[1] / 2 + 0.002, -0.2);
  const placeCartridge = (r: Rocker) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...CART), new THREE.MeshLambertMaterial({ color: "#8a93ab", flatShading: true }));
    const labelMat = new THREE.MeshBasicMaterial({ color: "#ff4d6d", side: THREE.DoubleSide });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.08), labelMat);
    label.rotation.x = -Math.PI / 2;
    label.position.y = CART[1] / 2 + 0.001;
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(CART[2] * 0.8, CART[1] * 0.6), labelMat);
    edge.rotation.y = Math.PI / 2;
    edge.position.x = CART[0] / 2 + 0.001;
    mesh.add(label, edge);
    const rotation = r.node.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5));
    drop(ITEM.cartridge, "Cartridge", mesh, box(...CART), toWorld(r.node, cartridgeRest.clone()), rotation, new THREE.Vector3(), 0.2, 0.15);
  };
  for (const r of rockers) if (r.cartridge && !pocket.has(ITEM.cartridge) && !pocket.has(ITEM.bootleg)) placeCartridge(r);

  const step = (h: number) => {
    time += h;
    for (const r of rockers) {
      let accel = -STIFF * r.tilt - DAMP * r.spin;
      if (r.hand !== null) accel += THREE.MathUtils.clamp(HAND * (r.hand - r.tilt), -HAND_MAX, HAND_MAX);
      if (!o.walking()) accel -= 12 * r.spin + 40 * r.tilt;
      r.spin += accel * h;
      const before = r.tilt;
      r.tilt += r.spin * h;
      if (Math.abs(r.tilt) > MAX_TILT) {
        r.tilt = Math.sign(r.tilt) * MAX_TILT;
        if (Math.abs(r.spin) > 0.3) o.sound.thunk();
        r.spin = -r.spin * BOUNCE;
      }
      if (Math.sign(before) !== Math.sign(r.tilt) && Math.abs(r.spin) > 0.4) o.sound.clack();
      toWorld(r.node, placeLocal(r.tilt, center, pose));
      tiltQuat.setFromAxisAngle(Z, r.tilt);
      quat.copy(r.node.quaternion).multiply(tiltQuat);
      r.body.velocity.subVectors(pose, r.body.position).divideScalar(h);
      delta.copy(quat).multiply(r.body.quaternion.clone().invert());
      if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
      const angle = 2 * Math.acos(Math.min(1, delta.w));
      const s = Math.sqrt(Math.max(0, 1 - delta.w * delta.w));
      if (s > 1e-6) r.body.angular.set(delta.x / s, delta.y / s, delta.z / s).multiplyScalar(angle / h);
      else r.body.angular.set(0, 0, 0);
      if (Math.abs(r.spin) > 0.02) for (const l of loose) l.body.wake();
    }
    for (const l of [...loose]) {
      if (l.body.position.y > -8) continue;
      remove(l);
      const owner = rockers.find((r) => (l.item === ITEM.cartridge ? r.cartridge : r.slug));
      if (owner && l.item === ITEM.cartridge) placeCartridge(owner);
    }
  };
  offs.push(o.physics.onStep(step));
  offs.push(
    o.physics.onImpact(({ a, b, speed }) => {
      const l = loose.find((x) => x.body === a || x.body === b);
      if (!l || speed < 1) return;
      if (l.item === ITEM.slug) o.sound.clink();
      else o.sound.clack();
    }),
  );

  for (const r of rockers) {
    r.cab.panels.forEach((panel, k) =>
      offs.push(
        o.interact.register({
          id: `${r.id}:side${k}`,
          object: panel,
          enabled: o.walking,
          grip: {
            motion: { kind: "turn", axis: Z.clone().applyQuaternion(r.node.quaternion), center: toWorld(r.node, new THREE.Vector3(0, 0, CABINET_CENTER[2])) },
            start: () => (r.hand = r.tilt),
            move: (amount) => {
              const hand = r.hand ?? r.tilt;
              const next = THREE.MathUtils.clamp(hand + amount, r.tilt - LEAD, r.tilt + LEAD);
              r.hand = next;
              return next - hand;
            },
            end: () => (r.hand = null),
          },
        }),
      ),
    );
    offs.push(
      o.interact.register({
        id: `${r.id}:return`,
        object: r.cab.flap,
        label: "Coin return",
        enabled: o.walking,
        grip: {
          motion: { kind: "turn", axis: new THREE.Vector3(1, 0, 0).applyQuaternion(r.node.quaternion), center: toWorld(r.node, new THREE.Vector3(0, RETURN.y, RETURN.z)) },
          start: () => (r.flapHeld = true),
          move: (amount) => {
            const next = THREE.MathUtils.clamp(r.flap + amount, 0, FLAP_MAX);
            const applied = next - r.flap;
            r.flap = next;
            return applied;
          },
          end: () => (r.flapHeld = false),
        },
      }),
    );
  }

  const slugInside = (r: Rocker) => r.slug && !pocket.has(ITEM.slug) && !lying(ITEM.slug);

  return {
    short(id: string) {
      const r = rockers.find((x) => x.id === id)!;
      if (slugInside(r)) dropSlug(r);
    },
    update(dt: number) {
      loose.forEach(offer);
      for (const r of rockers) {
        if (!r.flapHeld && r.flap > 0) {
          r.flap = Math.max(0, r.flap - dt * 9);
          if (r.flap === 0) o.sound.clack();
        }
        if (r.flap > 0.8) r.deep = true;
        else if (r.deep && r.flap < 0.25) {
          r.deep = false;
          if (slugInside(r)) {
            o.sound.clink();
            r.rattles = [...r.rattles.filter((t) => time - t < RATTLE_WINDOW), time];
            if (r.rattles.length >= RATTLES) {
              r.rattles = [];
              dropSlug(r);
            }
          } else o.sound.clack();
        }
        r.cab.flap.rotation.x = r.flap;
        r.cab.glint.visible = r.flap > 0.4 && slugInside(r);
        placeLocal(r.tilt, offset.set(0, 0, 0), pose);
        r.cab.group.position.copy(pose);
        r.cab.group.rotation.set(0, 0, r.tilt);
        const mirrored = r.mirror.children[0];
        mirrored.position.copy(pose);
        mirrored.rotation.set(0, 0, r.tilt);
      }
    },
    part(id: string): THREE.Object3D | undefined {
      const l = loose.find((x) => `loose:${x.item}` === id);
      if (l) return l.mesh;
      const r = rockers.find((x) => id.startsWith(`${x.id}:`));
      if (!r) return undefined;
      return id.endsWith(":return") ? r.cab.flap : r.cab.panels[Number(id.slice(-1))];
    },
    probe: () => ({
      tilts: Object.fromEntries(rockers.map((r) => [r.id, r.tilt])),
      spins: Object.fromEntries(rockers.map((r) => [r.id, r.spin])),
      loose: loose.map((l) => ({ item: l.item, y: l.body.position.y })),
    }),
    dispose() {
      offs.forEach((off) => off());
      for (const l of [...loose]) remove(l);
    },
  };
}
