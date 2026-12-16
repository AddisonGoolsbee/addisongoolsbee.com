// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Quaternion, Scene, Vector3 } from "three";
import { Grabber, World, box, sphere, zone } from "../../src/engine/physics3d";
import { JUG, createJug, massProps, sloshOmega, sloshStep, spillRate } from "../../src/engine/props/jug";
import { SLICES, below, level } from "../../src/engine/props/jug/model";
import { SPILL, acquireSpill, releaseSpill } from "../../src/engine/props/jug/spill";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const run = (w: World, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / w.fixed); i++) w.fixedStep();
};

function room() {
  const w = new World({ gravity: [zone.plane(v(0, -9.81, 0))] });
  w.add({ shape: box(40, 1, 40), kind: "static", position: v(0, -0.5, 0), friction: 0.8 });
  return w;
}

const tilt = (q: Quaternion) => Math.acos(Math.min(1, v(0, 1, 0).applyQuaternion(q).y));

describe("fill to mass and centre of mass", () => {
  it("weighs about 19 kg full and 0.8 kg empty, linear in between", () => {
    expect(massProps(1).mass).toBeCloseTo(19, 5);
    expect(massProps(0).mass).toBeCloseTo(0.8, 5);
    expect(massProps(0.5).mass).toBeCloseTo((19 + 0.8) / 2, 5);
    expect(massProps(2).mass).toBeCloseTo(19, 5);
  });

  it("drops the centre of mass as water goes in, lowest when partly full", () => {
    const empty = massProps(0).com;
    const half = massProps(0.5).com;
    const full = massProps(1).com;
    expect(full).toBeLessThan(empty);
    expect(half).toBeLessThan(full);
    expect(massProps(0.15).com).toBeLessThan(half);
    const m = massProps(0.7);
    expect(m.com).toBeCloseTo((JUG.shellMass * empty + m.water * m.waterCom) / m.mass, 6);
  });

  it("grows the moment of inertia with the water and keeps it symmetric about the neck", () => {
    const [ex, ey, ez] = massProps(0).inertia;
    const [fx, fy, fz] = massProps(1).inertia;
    expect(fx).toBeGreaterThan(ex * 5);
    expect(fy).toBeGreaterThan(ey * 5);
    expect(ex).toBe(ez);
    expect(fx).toBe(fz);
  });

  it("finds a water level that holds the right volume at any tilt and moves the water to the low side", () => {
    for (const [n, f] of [
      [v(0, 1, 0), 0.5],
      [v(0.3, 1, 0.1), 0.8],
      [v(1, 0, 0), 0.4],
      [v(0.2, -1, 0.4), 0.3],
    ] as const) {
      const volume = f * JUG.capacity;
      const dir = n.clone().normalize();
      const lv = level(dir, volume);
      expect(below(dir, lv.d) / volume).toBeCloseTo(1, 4);
    }
    const side = level(v(1, 0, 0), 0.4 * JUG.capacity);
    expect(side.com.x).toBeLessThan(-0.03);
    expect(level(v(0, 1, 0), JUG.capacity).d).toBeLessThan(0.36);
    expect(SLICES.volume).toBeGreaterThan(JUG.capacity);
  });
});

describe("spill rate", () => {
  it("pours nothing while the mouth is above the water or in zero g", () => {
    expect(spillRate(-0.05, 9.81)).toBe(0);
    expect(spillRate(-JUG.mouth.radius, 9.81)).toBe(0);
    expect(spillRate(0.1, 0)).toBe(0);
  });

  it("follows Torricelli: faster with depth and the square root of gravity", () => {
    expect(spillRate(0, 9.81)).toBeGreaterThan(0);
    expect(spillRate(0.1, 9.81)).toBeGreaterThan(spillRate(0.02, 9.81));
    expect(spillRate(0.1, 9.81 * 4) / spillRate(0.1, 9.81)).toBeCloseTo(2, 6);
    const litres = spillRate(0.1, 9.81) * 1000;
    expect(litres).toBeGreaterThan(0.8);
    expect(litres).toBeLessThan(2);
  });
});

describe("slosh spring", () => {
  it("rings at its natural frequency and dies away at the damping rate", () => {
    const omega = sloshOmega(9.81, 0.3);
    const zeta = 0.05;
    const s = { d: v(0.02, 0, 0), v: v(0, 0, 0) };
    const h = 1 / 600;
    const crossings: number[] = [];
    let prev = s.d.x;
    for (let i = 1; i < 6000; i++) {
      sloshStep(s, v(0, 0, 0), omega, zeta, h);
      if (prev > 0 && s.d.x <= 0) crossings.push(i * h);
      prev = s.d.x;
    }
    const period = (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1);
    expect(period).toBeCloseTo((2 * Math.PI) / (omega * Math.sqrt(1 - zeta * zeta)), 2);
    expect(Math.abs(s.d.x)).toBeLessThan(0.02 * Math.exp(-zeta * omega * 9) * 1.5);
  });

  it("leans against a steady push by a over omega squared and stiffens with depth and gravity", () => {
    const omega = sloshOmega(9.81, 0.2);
    const s = { d: v(0, 0, 0), v: v(0, 0, 0) };
    for (let i = 0; i < 6000; i++) sloshStep(s, v(2, 0, 0), omega, 0.2, 1 / 600);
    expect(s.d.x).toBeCloseTo(-2 / (omega * omega), 5);
    expect(sloshOmega(9.81, 0.3)).toBeGreaterThan(sloshOmega(9.81, 0.02));
    expect(sloshOmega(1.6, 0.3)).toBeLessThan(sloshOmega(9.81, 0.3));
    expect(sloshOmega(0, 0.3)).toBe(0);
  });
});

describe("jug body", () => {
  it("is a physics3d body whose mass follows the fill while its base stays put", () => {
    const w = room();
    const jug = createJug(w, new Scene(), { position: v(0, 0, 0), fill: 1 });
    run(w, 1);
    expect(jug.body.mass).toBeCloseTo(19, 5);
    expect(jug.body.position.y).toBeCloseTo(massProps(1).com, 2);
    jug.fill = 0;
    expect(jug.body.mass).toBeCloseTo(0.8, 5);
    expect(jug.body.position.y).toBeCloseTo(massProps(0).com, 2);
    run(w, 0.5);
    expect(jug.body.position.y).toBeCloseTo(massProps(0).com, 2);
    jug.dispose();
    expect(w.bodies).not.toContain(jug.body);
  });

  it("shrugs off a juggling ball when full and goes over when empty", () => {
    const w = room();
    const scene = new Scene();
    const full = createJug(w, scene, { position: v(0, 0, 0), fill: 1 });
    const empty = createJug(w, scene, { position: v(3, 0, 0), fill: 0 });
    run(w, 1);
    for (const j of [full, empty]) w.add({ shape: sphere(0.065), position: j.body.position.clone().add(v(-1, 0.25, 0)), velocity: v(6, 0, 0), mass: 0.13 });
    run(w, 1.5);
    expect(tilt(full.body.quaternion)).toBeLessThan(0.05);
    expect(empty.tipped).toBe(true);
  });

  it("stacks on another jug's cap when placed with care", () => {
    const w = room();
    const scene = new Scene();
    createJug(w, scene, { position: v(0, 0, 0), fill: 1 });
    const top = createJug(w, scene, { position: v(0, 0.537, 0), fill: 0.4 });
    run(w, 4);
    expect(top.body.position.y).toBeGreaterThan(0.6);
    expect(tilt(top.body.quaternion)).toBeLessThan(0.05);
  });

  it("spills when uncapped and knocked over, getting lighter, and stays sealed when capped", () => {
    const w = room();
    const scene = new Scene();
    const open = createJug(w, scene, { position: v(0, 0, 0), fill: 0.7, capped: false });
    const shut = createJug(w, scene, { position: v(3, 0, 0), fill: 0.7 });
    const seen: string[] = [];
    for (const e of ["tipped", "spilled", "empty"] as const) open.on(e, () => seen.push(e));
    run(w, 1);
    for (const j of [open, shut]) j.body.applyImpulse(v(0, 0, 9), j.body.position.clone().add(v(0, 0.25, 0)));
    run(w, 3);
    expect(open.tipped && shut.tipped).toBe(true);
    expect(open.fill).toBeLessThan(0.65);
    expect(open.body.mass).toBeLessThan(massProps(0.65).mass + 0.1);
    expect(shut.fill).toBeCloseTo(0.7, 6);
    expect(seen.slice(0, 2)).toEqual(["tipped", "spilled"]);
    expect(seen.filter((e) => e === "spilled").length).toBe(1);
  });

  it("pools water poured beside a standing jug outside it, never under it", () => {
    const w = room();
    const scene = new Scene();
    const jug = createJug(w, scene, { position: v(0, 0, 0), fill: 0.5, capped: false });
    run(w, 0.5);
    const spill = acquireSpill(w, scene);
    const from = v(0.04, 0.3, 0.02);
    const floor = spill.floor(from, v(0, -1, 0), jug.body);
    for (let i = 0; i < 160; i++) spill.pour(from, v(0, 0, 0), SPILL.dropVolume, floor, jug.body);
    run(w, 1.5);
    expect(spill.puddles.length).toBe(1);
    const p = spill.puddles[0];
    expect(p.r).toBeGreaterThan(0.15);
    expect(Math.hypot(p.center.x - jug.body.position.x, p.center.z - jug.body.position.z)).toBeGreaterThan(SPILL.footprint + SPILL.edge * p.r - 0.02);
    releaseSpill(w);
    jug.dispose();
  });

  it("lags heavily on the grabber when full", () => {
    const swing = (fill: number) => {
      const w = room();
      const jug = createJug(w, new Scene(), { position: v(0, 0, -1.5), fill });
      run(w, 1);
      const eye = v(0, 1.6, 0);
      const g = new Grabber(w, w.add({ shape: sphere(0.2), kind: "kinematic", position: eye }));
      g.grab(jug.body, jug.body.position.clone().add(v(0, 0.25, 0)), eye);
      for (let i = 0; i < 60; i++) {
        g.aim(eye, v(0, 0, -1));
        w.fixedStep();
      }
      const start = jug.body.position.clone();
      const dir = v(-1, 0, 0);
      let steps = 0;
      while (jug.body.position.distanceTo(start) < 0.6 && steps < 300) {
        g.aim(eye, dir);
        w.fixedStep();
        steps++;
      }
      return steps;
    };
    expect(swing(1)).toBeGreaterThan(swing(0) * 1.5);
  });

  it("settles and sleeps after sloshing", () => {
    const w = room();
    const jug = createJug(w, new Scene(), { position: v(0, 0, 0), fill: 0.3 });
    run(w, 1);
    jug.body.applyImpulse(v(2.5, 0, 0), jug.body.position.clone().add(v(0, 0.28, 0)));
    run(w, 1);
    expect(jug.body.sleeping).toBe(false);
    run(w, 14);
    expect(jug.body.sleeping).toBe(true);
  });

  it("lets a standing tower of jugs fall asleep in moon gravity, and again after a bump", () => {
    const w = new World({ gravity: [zone.plane(v(0, -4.2, 0))] });
    w.add({ shape: box(40, 1, 40), kind: "static", position: v(0, -0.5, 0), friction: 0.8 });
    const tower = [0.9, 0.55, 0.3].map((fill, k) =>
      createJug(w, new Scene(), { position: v(0, k * 0.537 + 0.002, 0), quaternion: new Quaternion().setFromAxisAngle(v(0, 1, 0), k * 0.7), fill }),
    );
    run(w, 10);
    expect(tower.map((j) => j.body.sleeping)).toEqual([true, true, true]);
    tower[0].body.applyImpulse(v(1.5, 0, 0), tower[0].body.position.clone().add(v(0, 0.2, 0)));
    run(w, 1);
    expect(tower[0].body.sleeping).toBe(false);
    run(w, JUG.settle + 5);
    expect(tower.map((j) => j.body.sleeping)).toEqual([true, true, true]);
  });

  it("turns the water into a blob in zero g that can leave an open jug", () => {
    const w = new World();
    const open = createJug(w, new Scene(), { position: v(0, 0, 0), fill: 0.5, capped: false });
    const shut = createJug(w, new Scene(), { position: v(3, 0, 0), fill: 0.5 });
    run(w, 0.3);
    expect(open.blob && shut.blob).toBe(true);
    for (let i = 0; i < 3; i++) {
      for (const j of [open, shut]) j.body.velocity.y -= 3;
      run(w, 0.6);
      for (const j of [open, shut]) j.body.velocity.y += 3;
      run(w, 0.6);
    }
    expect(open.fill).toBeLessThan(0.4);
    expect(shut.fill).toBeCloseTo(0.5, 6);
  });
});
