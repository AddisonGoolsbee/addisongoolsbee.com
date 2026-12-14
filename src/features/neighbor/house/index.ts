import * as THREE from "three";
import { absolute, frameOf } from "../../../engine/portals";
import type { Cold, Entry, Place, PlaceContext } from "../../../engine/realm";
import { box, CharacterController, uniform, World } from "../../../engine/physics3d";
import { disposeTree, toon } from "../../../engine/style";
import { widenFov } from "../../../engine/view";
import { palette } from "../../../palette";
import { HOUSE_DOOR, outOfHouse } from "../door";

const ROOM = { radius: 7, wall: 2.6, sides: 24 };
const SPAWN = new THREE.Vector3(0, 0, 5.5);

export function* buildHouse(ctx: PlaceContext, _cold: Cold | null): Generator<unknown, Place> {
  const { camera, look, controls, reduced } = ctx;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(palette.cream, palette.dusk, 1.4));
  const sun = new THREE.DirectionalLight(palette.moon, 1.2);
  sun.position.set(2, 6, 3);
  scene.add(sun);

  const world = new World({ gravity: [uniform(new THREE.Vector3(0, -9.8, 0))] });
  const solid = (size: [number, number, number], at: THREE.Vector3, yaw = 0, tint = "seafoam") => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), toon(tint));
    mesh.position.copy(at);
    mesh.rotation.y = yaw;
    scene.add(mesh);
    world.add({ shape: box(...size), kind: "static", position: at.clone(), quaternion: mesh.quaternion.clone(), grabbable: false, name: "house" });
  };

  solid([ROOM.radius * 2.2, 0.3, ROOM.radius * 2.2], new THREE.Vector3(0, -0.15, 0), 0, "moon");
  const side = 2 * ROOM.radius * Math.tan(Math.PI / ROOM.sides) + 0.05;
  for (let i = 1; i < ROOM.sides; i++) {
    const a = (i / ROOM.sides) * Math.PI * 2;
    solid([side, ROOM.wall, HOUSE_DOOR.wall], new THREE.Vector3(Math.sin(a) * ROOM.radius, ROOM.wall / 2, Math.cos(a) * ROOM.radius), a);
  }
  const jamb = (side - HOUSE_DOOR.width) / 2;
  for (const s of [-1, 1]) solid([jamb, ROOM.wall, HOUSE_DOOR.wall], new THREE.Vector3(s * (HOUSE_DOOR.width + jamb) / 2, ROOM.wall / 2, HOUSE_DOOR.plane));
  solid([HOUSE_DOOR.width, ROOM.wall - HOUSE_DOOR.height, HOUSE_DOOR.wall], new THREE.Vector3(0, (ROOM.wall + HOUSE_DOOR.height) / 2, HOUSE_DOOR.plane));

  const character = new CharacterController(world, { position: SPAWN.clone(), eye: 1.62, speed: 3.2, sprint: 1.6 });
  const c = character;
  let leaving = false;

  const frame = (dt: number) => {
    c.yaw = look.yaw;
    c.pitch = look.pitch;
    controls.read(c.input);
    world.step(dt);
    world.sync();
    c.place(camera, look.pitch, world.alpha, dt, { fov: widenFov(72, camera.aspect), reduced });
    if (leaving || !outOfHouse(c.feet, c.body.velocity)) return;
    const f = c.feet;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const v = c.body.velocity;
    leaving = ctx.cross("neighbor-door", { position: [f.x, f.y, f.z], look: [dir.x, dir.y, dir.z], velocity: [v.x, v.y, v.z] });
    if (!leaving) c.teleport(new THREE.Vector3(f.x, f.y, HOUSE_DOOR.plane));
  };

  const enter = (entry: Entry) => {
    leaving = false;
    if (entry.kind === "cold") {
      c.teleport(SPAWN.clone());
      look.set(0, 0);
      return;
    }
    const p = absolute(frameOf("neighbor-door", "neighbor"), entry.h);
    c.teleport(new THREE.Vector3(p.position[0], p.position[1], Math.min(p.position[2], HOUSE_DOOR.plane - 0.05)));
    c.body.velocity.set(...p.velocity);
    look.set(Math.atan2(-p.look[0], -p.look[2]), Math.asin(Math.max(-1, Math.min(1, p.look[1]))));
  };

  yield;
  return {
    scene,
    clear: palette.night,
    feet: () => c.feet,
    enter,
    leave() {},
    frame,
    idle() {},
    dispose() {
      disposeTree(scene);
      world.clear();
      character.dispose();
    },
  };
}
