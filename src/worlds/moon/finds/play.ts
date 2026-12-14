import * as THREE from "three";
import { box, type Body, type World } from "../../../engine/physics3d";
import type { Target } from "../../../engine/interact";
import { pocket } from "../../../pocket";
import { sfx } from "../../../engine/sound";
import type { Sound } from "../sound";
import { DOOR_PLACE, FIND } from "./defs";
import { createDoor, passable, rattle, stepDoor } from "./door";
import { LEAF, type Stage } from "./stage";

const NEAR_DOOR = 2.6;
const BULB_GAP = 0.09;

export interface FindsOptions {
  world: World;
  card: THREE.Object3D;
  stage: Stage;
  sound: Sound;
  register(t: Target): () => void;
  backstage(): boolean;
  playing(): boolean;
  aloft(): boolean;
  busy(): boolean;
  feet(): THREE.Vector3;
}

export function createMoonFinds(o: FindsOptions) {
  const { stage, world, sound } = o;
  const unlocked = () => o.backstage() || pocket.found(FIND.door);
  const door = createDoor(unlocked());
  const turn = o.card.getWorldQuaternion(new THREE.Quaternion());
  const leafAt = stage.leafSolid.center.clone().applyMatrix4(o.card.matrixWorld);
  const doorShape = box(stage.leafSolid.size.x, stage.leafSolid.size.y, stage.leafSolid.size.z);
  let collider: Body | null = null;
  const block = (closed: boolean) => {
    if (closed && !collider) collider = world.add({ kind: "static", friction: 0.9, restitution: 0.1, grabbable: false, shape: doorShape, position: leafAt, quaternion: turn });
    else if (!closed && collider) {
      world.remove(collider);
      collider = null;
    }
  };
  block(!passable(door));
  let glow = door.open ? 1 : 0;
  let wasOpen = door.open;
  let near = false;

  const knock = () => {
    if (door.open || o.busy()) return;
    if (pocket.has(FIND.key)) {
      pocket.hold(FIND.key);
      pocket.at(DOOR_PLACE, true);
      if (pocket.use(true)) return;
    }
    rattle(door);
    sfx("locked.clunk");
  };
  const offUse = pocket.onUse(FIND.key, () => {
    rattle(door);
    sound.latch();
  });

  const take = (id: string, mesh: THREE.Object3D) => {
    if (!pocket.give(id)) return;
    mesh.visible = false;
    sound.found();
  };
  stage.star.visible = !pocket.found(FIND.star);
  stage.tag.visible = !pocket.found(FIND.tag);
  const offs = [
    o.register({ id: "stage-door", object: stage.leaf, enabled: () => o.playing() && !door.open, act: knock }),
    o.register({ id: "top-billing", object: stage.star, assist: 0.5, enabled: () => o.playing() && stage.star.visible && !o.busy(), act: () => take(FIND.star, stage.star) }),
    o.register({ id: "price-tag", object: stage.tag, assist: 0.6, enabled: () => o.playing() && stage.tag.visible && !o.busy(), act: () => take(FIND.tag, stage.tag) }),
  ];

  const toDoor = new THREE.Vector3();
  return {
    door,
    frame(dt: number) {
      door.open = unlocked();
      if (door.open && !wasOpen) {
        sound.creak();
        sound.clang(0.3);
      }
      wasOpen = door.open;
      stage.pivot.rotation.z = stepDoor(door, dt);
      block(!passable(door));
      glow = Math.min(1, Math.max(0, glow + (door.open ? dt : -dt) / (BULB_GAP * stage.bulbs.length)));
      stage.bulbs.forEach((b, i) => (b.uniforms.uGlow.value = glow * stage.bulbs.length >= i + 1 ? 1.6 : 0.1));
      (stage.spill.material as THREE.MeshBasicMaterial).opacity = 0.22 * glow;
      const close = o.playing() && o.aloft() && !door.open && toDoor.copy(o.feet()).distanceTo(leafAt) < NEAR_DOOR;
      if (close !== near) pocket.at(DOOR_PLACE, close);
      near = close;
    },
    leave() {
      pocket.at(DOOR_PLACE, false);
      near = false;
    },
    dispose() {
      offUse();
      offs.forEach((off) => off());
      pocket.at(DOOR_PLACE, false);
      if (collider) world.remove(collider);
      collider = null;
    },
    probe: () => ({
      open: door.open,
      angle: door.angle,
      rattles: door.rattles,
      leaf: leafAt.toArray(),
      star: stage.star.getWorldPosition(new THREE.Vector3()).toArray(),
      tag: stage.tag.getWorldPosition(new THREE.Vector3()).toArray(),
      hinge: LEAF.hinge,
    }),
  };
}
