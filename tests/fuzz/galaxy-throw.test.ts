// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3, type Object3D, type PerspectiveCamera } from "three";
import { REACH } from "../../src/engine/reach";
import type { Target } from "../../src/engine/interact";
import { buildGalaxy } from "../../src/worlds/galaxy/game";
import { TOWER } from "../../src/worlds/galaxy/planets/tick";
import { forget, playersOf } from "./kit/capture";
import type { PlaceSpec } from "./kit/driver";
import { walker } from "./kit/nav";
import { headlessRealm, realmProbe } from "./kit/realm";
import { insideRealm } from "./places/realm-bounds";

type Bloom = { id: string; open: boolean; distance: number; ahead: number; right: number; above: number };
type Hook = { start(planet: string): unknown; observe(): { blooms: Bloom[] } };
const hook = () => (window as unknown as { __galaxy: Hook }).__galaxy;

const open = () => {
  localStorage.clear();
  sessionStorage.clear();
  forget();
  return realmProbe(headlessRealm({ builds: { galaxy: buildGalaxy }, first: "galaxy" }));
};
const spec: PlaceSpec = { id: "galaxy", open, inside: insideRealm, frames: 2400 };
const cup = TOWER.wallPlate.at;

function game() {
  const p = open();
  const w = walker(spec, p, { hop: () => false });
  hook().start("tick");
  w.wait(1);
  const place = p.realm.slot.place;
  const camera = p.realm.slot.ctx.camera as PerspectiveCamera;
  const aim = place.aim!;
  const world = playersOf("galaxy")[0].world;
  const status = () => p.status!();
  const tinies = () => world.bodies.filter((b) => b.name === "tiny-planet");
  const targetOf = (id: number) => p.targets!().find((t) => t.id.endsWith(`-${id}`)) as Target;
  const take = () => {
    const feet = p.state()!.feet;
    const body = tinies().sort((a, b) => a.position.distanceTo(feet) - b.position.distanceTo(feet))[0];
    expect(w.click(targetOf(body.id))).toBe(true);
    expect(status().held).toBe("tiny-planet");
    return body;
  };
  const centre = (at: Vector3, steps = 12) => {
    for (let i = 0; i < steps; i++) {
      camera.updateMatrixWorld();
      const q = at.clone().project(camera);
      const v = p.view!();
      const half = (camera.fov * Math.PI) / 360;
      p.aim!(v.yaw - Math.atan(q.x * Math.tan(half) * camera.aspect), v.pitch + Math.atan(q.y * Math.tan(half)));
      w.tick(true);
    }
  };
  const arc = () => place.scene.getObjectByName("throw-arc") as Object3D;
  return { p, w, place, camera, aim, world, status, tinies, targetOf, take, centre, arc };
}

describe("galaxy throw arc in the game", () => {
  it("hides the arc when you leave the galaxy holding something", () => {
    const g = game();
    g.take();
    g.w.wait(0.5);
    expect(g.arc().visible).toBe(true);
    g.place.leave();
    expect(g.arc().visible).toBe(false);
    g.p.dispose();
  });

  it("picks along the crosshair and measures reach from the head while the camera is over the shoulder", () => {
    const g = game();
    const head = () => g.w.frameOf().eye;
    g.take();
    g.w.wait(0.5);
    const right = new Vector3().setFromMatrixColumn(g.camera.matrixWorld, 0);
    const forward = g.camera.getWorldDirection(new Vector3());
    const crosshair = g.camera.position.clone().addScaledVector(forward, head().sub(g.camera.position).dot(forward));
    const shifted = crosshair.distanceTo(head());
    const offRay = g.aim.position.clone().sub(g.camera.position).cross(forward).length();
    const other = g.tinies().find((b) => !b.held)!;
    other.teleport(head().addScaledVector(right, -(REACH - 0.2)));
    const within = g.targetOf(other.id).within!();
    const fromCrosshair = crosshair.distanceTo(other.position) - other.radius;
    console.log(`crosshair at head depth ${shifted.toFixed(2)} m off the head, pick origin ${offRay.toFixed(3)} m off the crosshair ray, body ${(REACH - 0.2).toFixed(1)} m left of the head: within ${within}, ${fromCrosshair.toFixed(2)} m from the crosshair point`);
    expect(shifted).toBeGreaterThan(0.6);
    expect(offRay).toBeLessThan(1e-6);
    expect(fromCrosshair).toBeGreaterThan(REACH);
    expect(within).toBe(true);
    g.p.dispose();
  });

  it("labels what is under the crosshair while holding, not what sits beside it", () => {
    const g = game();
    const head = () => g.w.frameOf().eye;
    g.take();
    g.w.wait(0.5);
    const [a, b] = g.tinies().filter((t) => !t.held);
    const hovered = (body: typeof a, at: Vector3) => {
      a.teleport(head().addScaledVector(g.w.frameOf().up, 40));
      b.teleport(head().addScaledVector(g.w.frameOf().up, 44));
      body.teleport(at);
      body.velocity.set(0, 0, 0);
      g.w.tick(true);
      return g.p.hovered!()?.id === g.targetOf(body.id).id;
    };
    const forward = g.camera.getWorldDirection(new Vector3());
    const crosshair = () => g.camera.position.clone().addScaledVector(forward, head().sub(g.camera.position).dot(forward));
    const out: string[] = [];
    for (const depth of [1.2, 1.8]) {
      const under = crosshair().addScaledVector(forward, depth);
      const beside = head().addScaledVector(forward, depth);
      const gap = under.distanceTo(beside);
      out.push(`${depth} m: under ${hovered(a, under)}, ${gap.toFixed(2)} m beside ${hovered(b, beside)}`);
    }
    console.log(`hover while holding: ${out.join("; ")}`);
    expect(out.every((o) => o.includes("under true") && o.endsWith("beside false"))).toBe(true);
    g.p.dispose();
  });

  it("gives no lock and no arc during a bloom flight", () => {
    const g = game();
    g.take();
    expect(g.w.wait(12, () => g.w.flat(cup) < 6.2, () => {
      g.w.face(cup, false);
      return ["KeyW"];
    })).toBe(true);
    g.w.wait(0.4);
    g.centre(cup);
    expect(g.status().throwLock).toBe("true");
    const bloom = hook().observe().blooms.filter((b) => b.open).sort((a, b) => a.distance - b.distance)[0];
    const { s, up, fwd } = g.w.frameOf();
    const yaw = g.p.view!().yaw;
    const side = fwd.clone().cross(up);
    const heading = fwd.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(side, -Math.sin(yaw));
    const pad = s.feet.clone().addScaledVector(heading, bloom.ahead).addScaledVector(heading.clone().cross(up), bloom.right).addScaledVector(up, bloom.above);
    expect(g.w.walkTo(pad, 0.4, 20)).toBe(true);
    expect(g.status().held).toBe("tiny-planet");
    let k = 0;
    expect(g.w.wait(2, () => g.status().flying !== "", () => (k++ % 20 < 3 ? ["Space"] : []))).toBe(true);
    const seen: string[] = [];
    if (cup.clone().project(g.camera).z > 1) g.p.aim!(g.p.view!().yaw + Math.PI, 0);
    for (let i = 0; i < 6 && g.status().flying !== ""; i++) {
      g.centre(cup, 1);
      seen.push(`${g.status().throwLock}/${g.arc().visible}`);
    }
    const off = (g.camera.getWorldDirection(new Vector3()).angleTo(cup.clone().sub(g.camera.position)) * 180) / Math.PI;
    const far = g.camera.position.distanceTo(cup);
    expect(g.status().flying).not.toBe("");
    expect(g.status().held).toBe("tiny-planet");
    const tiny = g.tinies().find((b) => b.held)!;
    g.p.mouse!("down");
    g.w.tick(true);
    g.p.mouse!("up");
    const thrown = tiny.velocity.length();
    const plain = (13 * 8) / (8 + tiny.mass);
    console.log(`bloom ${bloom.id}: lock/arc over ${seen.length} flying frames ${[...new Set(seen)].join(" ")}, cup ${far.toFixed(1)} m away ${off.toFixed(1)} deg off the crosshair, click threw ${thrown.toFixed(3)} m/s, plain launch ${plain.toFixed(3)} m/s`);
    expect(seen.every((x) => x === "false/false")).toBe(true);
    expect(Math.abs(thrown - plain)).toBeLessThan(1e-3);
    g.p.dispose();
  });

  it("gives no lock and no arc on a ride out of the galaxy, and a click then throws the plain launch", () => {
    const g = game();
    const body = g.take();
    const padOf = (id: string) => {
      const bloom = hook().observe().blooms.find((b) => b.id === id)!;
      const { s, up, fwd } = g.w.frameOf();
      const yaw = g.p.view!().yaw;
      const heading = fwd.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(fwd.clone().cross(up), -Math.sin(yaw));
      return { bloom, at: s.feet.clone().addScaledVector(heading, bloom.ahead).addScaledVector(heading.clone().cross(up), bloom.right).addScaledVector(up, bloom.above) };
    };
    const hop = (id: string, until: () => boolean) => {
      const { bloom, at } = padOf(id);
      expect(bloom.open, id).toBe(true);
      expect(g.w.walkTo(at, 0.4, 30), id).toBe(true);
      let k = 0;
      expect(g.w.wait(2, until, () => (k++ % 20 < 3 ? ["Space"] : [])), id).toBe(true);
    };
    hop("tick-wick", () => g.status().flying !== "");
    expect(g.w.wait(12, () => g.status().flying === "" && g.status().mode === "play" && String(g.status().grounded) === "true")).toBe(true);
    expect(body.held).toBe(true);
    hop("wick-card", () => g.status().mode === "leave");
    const seen = new Set<string>();
    let riding = 0;
    for (let i = 0; i < 400 && body.held && g.status().mode === "leave" && riding < 10; i++) {
      g.w.tick(true);
      if (g.status().flying !== "" || !body.held) continue;
      riding++;
      seen.add(`${g.status().throwLock}/${g.arc().visible}`);
    }
    console.log(`ride out: ${riding} held frames on the ride after the bloom flight, lock/arc ${[...seen].join(" ")}`);
    expect(riding).toBe(10);
    expect([...seen]).toEqual(["false/false"]);
    g.p.mouse!("down");
    g.w.tick(true);
    g.p.mouse!("up");
    expect(body.held).toBe(false);
    expect(Math.abs(body.velocity.length() - (13 * 8) / (8 + body.mass))).toBeLessThan(0.1);
    g.p.dispose();
  });

  it("hides the arc and gives no lock while dying", () => {
    const g = game();
    g.take();
    g.w.wait(0.3);
    expect(g.arc().visible).toBe(true);
    const deaths = Number(g.status().deaths);
    const body = playersOf("galaxy")[0].body;
    body.teleport(body.position.clone().multiplyScalar(40));
    body.velocity.set(0, 0, 0);
    expect(g.w.wait(4, () => Number(g.status().deaths) > deaths)).toBe(true);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      g.w.tick(true);
      seen.add(`${g.status().held || "-"} ${g.status().throwLock}/${g.arc().visible}`);
    }
    console.log(`held lock/arc while dying: ${[...seen].join(", ")}`);
    expect([...seen].every((x) => x.endsWith("false/false"))).toBe(true);
    g.p.dispose();
  });
});
