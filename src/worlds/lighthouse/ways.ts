import { AdditiveBlending, BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import type { Handoff } from "../../engine/handoff";
import { createLightRide, poseOf, putAt, type Shaft } from "../../engine/lightRide";
import { absolute, frameOf, relative, type Frame } from "../../engine/portals";
import type { Rig } from "../../engine/rig";
import type { createSynth } from "../../engine/rig/synth";
import { toon, withOutline } from "../../engine/style";
import { buildDistantLot } from "../drive-in/distant";
import { toLighthouse } from "../drive-in/routes";
import { buildTrain, LEVER_MAX, type CarPose } from "../ringline/train";
import { COMET, RAILS, WELL, cometDir } from "./routes";
import { edgeOpen } from "../../secrets/keys";

const Y = new Vector3(0, 1, 0);
const FACING = new Quaternion().setFromAxisAngle(Y, Math.PI);
const LEVER_REST = -0.45;

export interface Lamp {
  on(): boolean;
  from: Vector3;
  dir(out: Vector3): Vector3;
  point(yaw: number, pitch: number): void;
}

export interface WaysOptions {
  rig: Rig;
  synth: ReturnType<typeof createSynth>;
  arrival: Handoff | null;
  lamp: Lamp;
  reduced: boolean;
  fade(on: boolean, color?: string): void;
  travel(route: string, h: Handoff, snapshot: boolean): void;
}

function column() {
  const group = new Group();
  for (const [r, opacity] of [
    [WELL.r, 0.22],
    [WELL.r * 0.45, 0.35],
  ]) {
    const m = new Mesh(new CylinderGeometry(r, r, 64, 16, 1, true), new MeshBasicMaterial({ color: WELL.color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }));
    m.position.set(WELL.x, -30.5, WELL.z);
    group.add(m);
  }
  return group;
}

function goldRails() {
  const group = new Group();
  const gold = new MeshBasicMaterial({ color: "#ffcf3f" });
  const bed = RAILS.y - 0.35;
  const from = RAILS.stop - 1.9;
  const to = 240;
  for (let z = from; z < to; z += 1.1) {
    const s = new Mesh(new BoxGeometry(1.6, 0.06, 0.2), gold);
    s.position.set(RAILS.x, bed, z);
    group.add(s);
  }
  for (const x of [-0.5, 0.5]) {
    const r = new Mesh(new BoxGeometry(0.06, 0.06, to - from), gold);
    r.position.set(RAILS.x + x, bed + 0.06, (from + to) / 2);
    group.add(r);
  }
  const stop = withOutline(new Mesh(new BoxGeometry(1.4, 0.5, 0.3), toon("berry")));
  stop.position.set(RAILS.x, bed + 0.4, from);
  group.add(stop);
  return group;
}

export function createWays(o: WaysOptions) {
  const { scene, world, character, look, interact } = o.rig;
  const ride = createLightRide(character);
  const well: Shaft = { from: new Vector3(WELL.x, -WELL.deep, WELL.z), dir: Y.clone(), radius: 0.85, hold: [0, WELL.deep + 0.25 + character.ride] };
  scene.add(column(), goldRails());
  const comet = buildDistantLot(toLighthouse());
  scene.add(comet.group);
  const beamShaft = (dir: Vector3): Shaft => ({ from: o.lamp.from.clone(), dir: dir.clone(), radius: 0.9, hold: [COMET.gallery, 80] });
  const lampDir = new Vector3();
  const offs: (() => void)[] = [];
  let pending: { route: string; h: Handoff; snapshot: boolean } | null = null;
  let gone = false;
  let via = "";

  const trainPose: CarPose = (z, s, p, q) => {
    p.set(RAILS.x, RAILS.y, z + s);
    q.copy(FACING);
  };
  const byTrain = o.arrival?.edge === "last-stop";
  const train = byTrain ? buildTrain(world, scene, RAILS.cut, trainPose) : null;
  const run = { z: RAILS.cut, speed: 0, brake: 0, lever: 0, leaving: false };
  const leverAxis = new Vector3();
  const leverCenter = new Vector3();
  const locoFrame = (): Frame => ({ origin: train!.loco.position.toArray(), up: [0, 1, 0], forward: [0, 0, -1] });

  if (train) {
    via = "last-stop";
    run.speed = Math.max(2, o.arrival!.t!);
    run.brake = (run.speed * run.speed) / (2 * (RAILS.cut - RAILS.stop));
    train.drive(run.z, 0, world.fixed);
    world.fixedStep();
    train.show(run.z, 0, 0);
    putAt(character, look, absolute(frameOf("last-stop", "lighthouse"), o.arrival!), Y);
    o.fade(true, RAILS.color);
    train.knob.rotation.x = LEVER_REST;
    offs.push(
      interact.register({
        id: "throttle",
        object: train.knob,
        grip: {
          motion: { kind: "turn", axis: leverAxis, center: leverCenter },
          move: (m) => {
            const before = run.lever;
            run.lever = Math.max(0, Math.min(LEVER_MAX, run.lever + m));
            if (before < 0.02 && run.lever >= 0.02) o.synth.tone(740, { dur: 0.6, type: "triangle", gain: 0.05, attack: 0.04 });
            return run.lever - before;
          },
        },
      }),
    );
  }

  if (o.arrival?.edge === "beacon") {
    via = "beacon";
    const pose = absolute(frameOf("beacon", "lighthouse"), o.arrival);
    putAt(character, look, pose, Y);
    ride.start(well, Math.max(5, Math.hypot(...pose.velocity)), true);
    o.fade(true, WELL.color);
  }

  if (o.arrival?.edge === "comet") {
    via = "comet";
    o.lamp.point(COMET.bearing, COMET.pitch);
    const pose = absolute(frameOf("comet", "lighthouse"), o.arrival);
    putAt(character, look, pose, Y);
    ride.start(beamShaft(cometDir()), -Math.max(6, Math.hypot(...pose.velocity)), true);
  }

  offs.push(
    world.onStep((h) => {
      if (gone) return;
      if (train) {
        if (run.leaving || (run.lever > 0.12 && edgeOpen("last-stop", "lighthouse"))) {
          run.leaving = true;
          run.speed = Math.min(6, run.speed + 1.6 * h * (run.lever / LEVER_MAX + 0.3));
          run.z += run.speed * h;
        } else if (run.z > RAILS.stop) {
          run.speed = Math.max(0.3, Math.sqrt(2 * run.brake * (run.z - RAILS.stop)));
          run.z = Math.max(RAILS.stop, run.z - run.speed * h);
          if (run.z === RAILS.stop) run.speed = 0;
        }
        train.drive(run.z, 0, h);
      }
      if (!ride.shaft) {
        if (ride.inside(well) && ride.along(well) < WELL.deep - 0.5 && edgeOpen("beacon", "lighthouse")) ride.start(well);
        else if (o.lamp.on() && edgeOpen("comet", "lighthouse")) {
          const sh = beamShaft(o.lamp.dir(lampDir));
          if (ride.inside(sh) && ride.along(sh) < COMET.gallery + 1.5 && ride.leaning(sh)) ride.start(sh, 0);
        }
        return;
      }
      if (ride.shaft !== well && (!o.lamp.on() || ride.shaft.dir.angleTo(o.lamp.dir(lampDir)) > 0.03)) return void ride.stop();
      const e = ride.step(h);
      if (ride.shaft !== well && (e === "low" || e === "high")) ride.stop();
    }),
  );

  return {
    get via() {
      return via;
    },
    get riding() {
      return ride.shaft === well ? "well" : ride.shaft ? "beam" : "";
    },
    get train() {
      return train ? { z: run.z, speed: run.speed, lever: run.lever } : null;
    },
    cab: (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(train!.loco.q).add(train!.loco.position).toArray(),
    throttle: () => train!.knobHead.getWorldPosition(new Vector3()).toArray(),
    frame(dt: number) {
      comet.update(dt, o.reduced);
      if (train) {
        train.show(run.z, 0, run.lever);
        leverAxis.set(1, 0, 0).applyQuaternion(train.loco.group.quaternion);
        train.knob.getWorldPosition(leverCenter);
      }
      if (gone) return;
      if (ride.shaft === well) {
        const y = character.body.position.y;
        o.fade(y < -1.2 && ride.speed < 0, WELL.color);
        if (y <= -WELL.cut && ride.speed < 0) {
          gone = true;
          pending = { route: "/moon", h: { edge: "beacon", ...relative(frameOf("beacon", "lighthouse"), poseOf(character)) }, snapshot: false };
        }
      } else if (ride.shaft && ride.speed > 0 && ride.s >= COMET.cut && ride.shaft.dir.angleTo(cometDir()) < 0.045) {
        gone = true;
        pending = { route: "/drive-in", h: { edge: "comet", ...relative(frameOf("comet", "lighthouse"), poseOf(character)) }, snapshot: true };
      }
      if (train && run.leaving) {
        if (run.z > RAILS.cut - 9) o.fade(true, RAILS.color);
        if (run.z >= RAILS.cut) {
          gone = true;
          pending = { route: "/ringline", h: { edge: "last-stop", phase: "ride", t: run.speed, ...relative(locoFrame(), poseOf(character, Y)) }, snapshot: false };
        }
      }
    },
    after() {
      if (!pending) return;
      const p = pending;
      pending = null;
      o.travel(p.route, p.h, p.snapshot);
    },
    dispose() {
      offs.forEach((off) => off());
    },
  };
}

export type Ways = ReturnType<typeof createWays>;
