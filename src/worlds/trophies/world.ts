import { DirectionalLight, Vector3 } from "three";
import type { Handoff } from "../../engine/handoff";
import { poseOf, putAt } from "../../engine/lightRide";
import { box, zone } from "../../engine/physics3d";
import { absolute, relative, type EdgeId } from "../../engine/portals";
import { createRig } from "../../engine/rig";
import { createSynth } from "../../engine/rig/synth";
import { color, moonlight } from "../../engine/style";
import { carryPocket } from "../../pocket/hand";
import { edgeOpen } from "../../secrets/keys";
import { TROPHIES, trophies } from "../../trophies";
import { buildHall } from "./build";
import { DOOR, DOOR_FRAME, DROP_FRAME, PEDESTAL, ROOM, WELL, WELL_FRAME, pedestalSpots, spawnFor } from "./layout";
import { dress, placePedestal, type Pedestal } from "./pedestal";

export interface RoomStatus {
  earned: string;
  shown: string;
  well: "open" | "shut";
  door: "open" | "shut";
  area: "room" | "porch" | "well";
}

export interface RoomOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  reduced: boolean;
  arrival: Handoff | null;
  onStatus(s: RoomStatus): void;
  onTravel(route: string, h: Handoff): void;
}

const Y = new Vector3(0, 1, 0);

export function createTrophyRoom(o: RoomOptions) {
  const spawn = spawnFor(o.root.clientWidth / o.root.clientHeight);
  const rig = createRig({
    root: o.root,
    canvas: o.canvas,
    gravity: [zone.plane(new Vector3(0, -9.8, 0))],
    feet: spawn.feet,
    yaw: spawn.yaw,
    pitch: spawn.pitch,
    far: 2400,
    reduced: o.reduced,
    carry: carryPocket,
  });
  const { scene, world, character, interact, look } = rig;
  const synth = createSynth(rig.audio, 0.4);
  moonlight(scene, { sun: 1.9, sky: 1.35 });
  const fill = new DirectionalLight(color("seafoam"), 0.7);
  fill.position.set(6, 3, -8);
  scene.add(fill);
  const hall = buildHall(world);
  scene.add(hall.group);

  const wellOpen = edgeOpen("hall-well", "trophies");
  const doorOpen = edgeOpen("hall-door", "trophies");
  hall.lid.visible = !wellOpen;
  hall.leaf.visible = !doorOpen;
  if (!wellOpen) world.add({ shape: box(WELL.inner * 2, 0.1, WELL.inner * 2), kind: "static", position: WELL.at.clone().setY(WELL.curb - 0.11) });
  if (!doorOpen) world.add({ shape: box(DOOR.width, DOOR.height, 0.1), kind: "static", position: hall.leaf.position.clone() });

  const spots = pedestalSpots(TROPHIES.length);
  const pedestals: Pedestal[] = TROPHIES.map((t, i) => {
    const p = placePedestal(world, t, spots[i].at, spots[i].angle);
    scene.add(p.group);
    return p;
  });
  const offTargets: (() => void)[] = [];
  let alive = true;
  let status: RoomStatus = { earned: "", shown: "", well: wellOpen ? "open" : "shut", door: doorOpen ? "open" : "shut", area: "room" };
  const report = (s: Partial<RoomStatus>) => {
    status = { ...status, ...s };
    o.onStatus(status);
  };

  const shown = () => pedestals.filter((p) => p.earned && p.model).map((p) => p.trophy.id);
  const refresh = async () => {
    const won = new Set(trophies.won().map((w) => w.id));
    await Promise.all(pedestals.filter((p) => p.display === null || p.earned !== won.has(p.trophy.id)).map((p) => dress(p, won.has(p.trophy.id))));
    if (!alive) return;
    for (const off of offTargets.splice(0)) off();
    for (const p of pedestals)
      if (p.earned && p.display)
        offTargets.push(
          interact.register({
            id: `trophy-${p.trophy.id}`,
            object: p.display,
            label: p.trophy.name,
            act: () => {
              p.spin += 9;
              synth.tone(880 + Math.random() * 120, { dur: 0.5, gain: 0.05 });
              synth.tone(1320, { dur: 0.7, gain: 0.025, at: 0.05 });
            },
          }),
        );
    report({ earned: [...won].join(" "), shown: shown().join(" ") });
  };
  void refresh();
  const offChange = trophies.on(() => void refresh());

  const arrive = (h: Handoff | null) => {
    if (h?.edge === "hall") {
      putAt(character, look, absolute(DROP_FRAME, h), Y);
      if (o.reduced) {
        character.teleport(new Vector3(0, 0, 0), Y);
        character.body.velocity.set(0, 0, 0);
      }
    } else if (h?.edge === "hall-door") putAt(character, look, absolute(DOOR_FRAME, h), Y);
    else {
      character.teleport(spawn.feet, Y);
      look.set(spawn.yaw, spawn.pitch);
    }
  };
  arrive(o.arrival);

  let pending: { route: string; h: Handoff } | null = null;
  const leave = (edge: EdgeId, route: string, frame: typeof DOOR_FRAME) => {
    if (pending || !alive) return;
    pending = { route, h: { edge, ...relative(frame, poseOf(character, Y)) } };
  };

  let t = 0;
  rig.use({
    step(dt) {
      t += dt;
      const feet = character.feet;
      if (feet.z > DOOR_FRAME.origin[2] && doorOpen) leave("hall-door", "/galaxy", DOOR_FRAME);
      if (feet.y < WELL_FRAME.origin[1] && wellOpen) leave("hall-well", "/projects", WELL_FRAME);
      if (feet.y < -12) {
        character.teleport(spawn.feet, Y);
        character.body.velocity.set(0, 0, 0);
      }
      const area = feet.y < -0.2 ? "well" : Math.hypot(feet.x, feet.z) > ROOM.radius ? "porch" : "room";
      if (area !== status.area) report({ area });
    },
    frame(dt) {
      for (const p of pedestals) {
        if (!p.display) continue;
        if (p.model) {
          p.spin *= Math.exp(-1.6 * dt);
          p.turn += dt * (o.reduced ? 0 : 0.35 + p.spin);
          p.display.rotation.y = p.turn;
          p.display.position.y = PEDESTAL.height + 0.024 + (o.reduced ? 0 : Math.min(0.06, p.spin * 0.008));
          p.model.tick(o.reduced ? 99 : t);
        }
      }
    },
    after() {
      if (!pending) return;
      const p = pending;
      pending = null;
      alive = false;
      o.onTravel(p.route, p.h);
    },
  });

  rig.start();
  o.root.dataset.ready = "1";

  return {
    probe: {
      ...rig.probe,
      pedestal: (id: string) => {
        const p = pedestals.find((x) => x.trophy.id === id)!;
        return p.group.position.toArray();
      },
      well: () => WELL.at.toArray(),
      door: () => DOOR_FRAME.origin,
    },
    dispose() {
      alive = false;
      offChange();
      for (const off of offTargets.splice(0)) off();
      rig.dispose();
    },
  };
}

export type TrophyRoom = ReturnType<typeof createTrophyRoom>;
