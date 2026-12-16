import { describe, expect, it } from "vitest";
import { Color, Mesh, MeshBasicMaterial, ShaderMaterial, TorusGeometry, Vector3 } from "three";
import { TriMesh, World, createArc, sphere, trace, type Body } from "../../src/engine/physics3d";
import { color } from "../../src/engine/style";
import { THROW, TINT, createArcView, createThrowAim } from "../../src/worlds/galaxy/throw";
import { flag, run, setup, stand, type S } from "./galaxy-c-kit";
import { cup, cupTarget, filterFor, holder, horizontal, onPlate, plan, point, ready, spotOut, step, tinyOf, walkCost } from "./galaxy-throw-kit";

function firstTouch(s: S, body: Body, seconds: number) {
  const h = s.world.fixed / s.world.substeps;
  const p = body.position.clone();
  const v = body.velocity.clone();
  let at: Vector3 | null = null;
  const off = s.world.onStepEnd(() => {
    if (at) return;
    for (let i = 0; i < s.world.substeps; i++) {
      v.addScaledVector(s.world.gravityAt(p), h * body.gravityScale).multiplyScalar(1 / (1 + h * body.linearDamping));
      p.addScaledVector(v, h);
    }
    if (body.position.distanceTo(p) > 0.01) at = body.position.clone();
    p.copy(body.position);
    v.copy(body.velocity);
  });
  run(s, seconds);
  off();
  return at as Vector3 | null;
}

const STEPS = { mean: 2400, peak: 16000 };

const hsl = (c: Color) => c.getHSL({ h: 0, s: 0, l: 0 });
const readsGold = (c: Color) => {
  const { h, s, l } = hsl(c);
  return h * 360 > 25 && h * 360 < 70 && s > 0.3 && l > 0.3;
};
const apart = (a: Color, b: Color) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
const tintOf = (m: unknown) => (m instanceof MeshBasicMaterial ? m.color : (m as ShaderMaterial).uniforms?.uTint?.value as Color | undefined);

describe("throw arc", () => {
  it("predicts where a real throw first touches down, free on the ground and the tower and locked into the cup", () => {
    const s = setup();
    const hand = holder(s);
    const misses: number[] = [];
    for (const [distance, az, up] of [
      [7, 0, 0],
      [7, 0, 20],
      [6, 0.25, 15],
      [4, -0.25, 10],
      [8, 0, 5],
      [5, 0, 0],
    ]) {
      const { tiny } = ready(s, hand, spotOut(distance, az), up);
      const v = hand.grabber.launch(hand.dir, s.character.up)!;
      const arc = trace(s.world, tiny, tiny.position, v, createArc(), filterFor(s, tiny));
      expect(arc.landed, `${distance} m ${up} deg`).toBe(true);
      const center = arc.points[arc.count - 1].clone();
      hand.grabber.throw(hand.dir, s.character.up, v);
      const hit = firstTouch(s, tiny, arc.time + 0.5);
      expect(hit, `${distance} m ${up} deg`).not.toBeNull();
      misses.push(hit!.distanceTo(center));
    }
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    for (const [distance, az] of [
      [4, 0],
      [6, 0.25],
      [8, -0.25],
    ]) {
      const { tiny } = ready(s, hand, spotOut(distance, az), 0);
      const v = plan(aim, hand, s);
      expect(aim.locked).not.toBeNull();
      const center = aim.arc.points[aim.arc.count - 1].clone();
      hand.grabber.throw(hand.dir, s.character.up, v);
      const hit = firstTouch(s, tiny, aim.arc.time + 0.5);
      misses.push(hit!.distanceTo(center));
    }
    console.log(`arc vs real landing, m: ${misses.map((m) => m.toFixed(3)).join(" ")}`);
    expect(Math.max(...misses)).toBeLessThan(0.1);
  });
  it("puts the landing on the face a mesh pushes it out of, coming from the front or from behind", () => {
    const out: string[] = [];
    for (const [from, v] of [
      [new Vector3(0, 2, 0), new Vector3(0.5, -6, 0)],
      [new Vector3(0, -2, 0), new Vector3(0.5, 6, 0)],
    ]) {
      const world = new World();
      world.addMesh(new TriMesh(new Float32Array([-5, 0, -5, -5, 0, 5, 5, 0, -5, 5, 0, 5]), new Uint32Array([0, 1, 2, 2, 1, 3])));
      const ball = world.add({ shape: sphere(0.3), position: from.clone(), velocity: v.clone() });
      const arc = trace(world, ball, from, v, createArc(), (b) => b !== ball);
      for (let i = 0; i < 60; i++) world.fixedStep();
      out.push(`from y ${from.y}: landed ${arc.landed}, touch y ${arc.touch.y.toFixed(3)}, normal y ${arc.normal.y.toFixed(2)}, ball ends at y ${ball.position.y.toFixed(2)}`);
      expect(arc.landed).toBe(true);
      expect(Math.abs(arc.touch.y)).toBeLessThan(1e-3);
      expect(Math.sign(ball.position.y)).toBe(Math.sign(arc.normal.y));
    }
    console.log(`mesh face sides: ${out.join("; ")}`);
  });

  it("lands as exactly on curved mesh surfaces as on hulls, including shallow skims", () => {
    const s = setup();
    const tiny = tinyOf(s);
    const r = tiny.radius;
    const a = new Vector3();
    const n = new Vector3();
    const up = new Vector3();
    const along = new Vector3();
    const misses: string[] = [];
    let tried = 0;
    let worst = 0;
    for (const { mesh } of s.world.meshes) {
      const count = mesh.indices.length / 3;
      let picked = 0;
      for (let t = 0; t < count && picked < 3; t += 7) {
        a.set(0, 0, 0);
        for (let k = 0; k < 3; k++) a.add(mesh.vertex(t, k, n));
        a.divideScalar(3);
        mesh.normal(t, n);
        s.world.gravityAt(a, up);
        if (up.lengthSq() < 1) continue;
        up.normalize().negate();
        if (n.dot(up) < 0) n.negate();
        if (n.dot(up) < 0.9) continue;
        along.set(1, 0, 0).projectOnPlane(n);
        if (along.lengthSq() < 0.1) along.set(0, 0, 1).projectOnPlane(n);
        along.normalize();
        const from = a.clone().addScaledVector(n, r + 0.5).addScaledVector(along, -3);
        if (s.world.bodies.some((b) => b.query && from.distanceTo(b.position) < b.radius + 4)) continue;
        if (s.world.raycast(from, along, 3)) continue;
        if (s.world.clearance(from, r + 0.1).distanceTo(from) > 1e-6) continue;
        const v = along.clone().multiplyScalar(6).addScaledVector(n, -0.5);
        const ball = s.world.add({ shape: sphere(r), mass: tiny.mass, position: from.clone(), velocity: v.clone(), name: "probe" });
        const arc = trace(s.world, ball, from, v, createArc(), (b) => b !== ball);
        if (!arc.landed) {
          s.world.remove(ball);
          continue;
        }
        picked++;
        tried++;
        const hit = firstTouch(s, ball, arc.time + 0.5);
        s.world.remove(ball);
        const miss = hit ? hit.distanceTo(arc.points[arc.count - 1]) : Infinity;
        worst = Math.max(worst, miss);
        if (miss > 0.1 + v.length() / 60) misses.push(`mesh tri ${t}: ${miss.toFixed(2)} m`);
      }
    }
    console.log(`shallow mesh landings tried ${tried}, worst ${worst.toFixed(3)} m, off by more than 0.1 m plus a frame of travel: ${misses.join(", ") || "none"}`);
    expect(tried).toBeGreaterThanOrEqual(6);
    expect(misses).toEqual([]);
  });
});

describe("throw lock on Tick's gallery cup", () => {
  const spots: [number, number][] = [];
  for (const distance of [4, 5, 6, 7, 8]) for (const az of [0, 0.25, -0.25]) spots.push([distance, az]);

  it("lands a throw aimed at the cup in the cup from 4 to 8 m out, straight on and to either side, within 1.25x the throw speed", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    const missed: string[] = [];
    let slowest = 0;
    for (const [distance, az] of spots) {
      for (const [pitch, yaw] of [
        [0, 0],
        [-5, 0],
        [5, 0],
        [0, 6],
        [0, -6],
      ]) {
        const { tiny } = ready(s, hand, spotOut(distance, az), pitch, yaw);
        const off = `${distance} m az ${az} pitch ${pitch} yaw ${yaw}`;
        const t0 = performance.now();
        const v = plan(aim, hand, s);
        slowest = Math.max(slowest, performance.now() - t0);
        if (!aim.locked) {
          missed.push(`${off} unlocked`);
          hand.grabber.release();
          continue;
        }
        expect(v.length()).toBeLessThanOrEqual(hand.grabber.speed(tiny) * THROW.boost + 1e-6);
        hand.grabber.throw(hand.dir, s.character.up, v);
        run(s, 3);
        if (!onPlate(tiny.position)) missed.push(off);
      }
    }
    console.log(`slowest plan ${slowest.toFixed(1)} ms`);
    expect(missed).toEqual([]);
  });

  it("opens the wall for the timed climb once a locked throw lands", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    ready(s, hand, spotOut(6, 0), 0, 0);
    hand.grabber.throw(hand.dir, s.character.up, plan(aim, hand, s));
    run(s, 3);
    expect(flag(s, "tickWall")).toBe(true);
  });

  it("leaves a throw aimed more than 12 degrees off the cup alone, and it misses", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    const landed: string[] = [];
    for (const [distance, az] of [
      [4, 0],
      [6, 0.25],
      [8, 0],
    ]) {
      for (const [yaw, pitch] of [
        [16, 0],
        [-16, 0],
        [0, -13],
        [0, 13],
        [11, 11],
        [-22, 0],
      ]) {
        const { tiny, off } = ready(s, hand, spotOut(distance, az), pitch, yaw);
        expect(off).toBeGreaterThan(12);
        const v = plan(aim, hand, s);
        expect(aim.locked, `${distance} m yaw ${yaw} pitch ${pitch}`).toBeNull();
        expect(v.distanceTo(hand.grabber.launch(hand.dir, s.character.up)!)).toBeLessThan(1e-6);
        hand.grabber.throw(hand.dir, s.character.up, v);
        run(s, 3);
        if (onPlate(tiny.position)) landed.push(`${distance} m yaw ${yaw} pitch ${pitch}`);
      }
    }
    expect(landed).toEqual([]);
  });


  it("throws exactly the gold arc it draws, so walking away to the edge of the lock's range every gold throw lands in", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    const walkOut = (frames: number) => {
      ready(s, hand, spotOut(7.5, 0), 0);
      let gold = -1;
      for (let f = 0; f < frames; f++) {
        step(s, hand, -1);
        plan(aim, hand, s);
        if (aim.locked) gold = f;
      }
      return gold;
    };
    const last = walkOut(150);
    expect(last).toBeGreaterThan(10);
    hand.grabber.release();
    const out: string[] = [];
    let fired = 0;
    for (const f of [last, last - 1, last - 2, last - 4, last - 8, last - 16]) {
      walkOut(f);
      step(s, hand, -1);
      const drawn = plan(aim, hand, s);
      const tiny = hand.grabber.held!;
      if (!aim.locked) {
        hand.grabber.release();
        continue;
      }
      fired++;
      const at = horizontal({ at: s.character.feet, up: s.character.up });
      aim.fire();
      expect(tiny.velocity.distanceTo(drawn)).toBeLessThan(1e-9);
      run(s, 3);
      const touch = aim.arc.touch.clone().sub(cup.at).projectOnPlane(cup.up).length();
      const slide = aim.arc.velocity.clone().projectOnPlane(cup.up).length();
      out.push(`${at.toFixed(2)} m ${onPlate(tiny.position) ? "in" : "missed"} (off centre ${touch.toFixed(2)} m, slide ${slide.toFixed(1)} m/s, speed ${drawn.length().toFixed(1)})`);
    }
    console.log(`gold throws walking away, last gold frame ${last}: ${out.join(", ")}`);
    expect(fired).toBeGreaterThanOrEqual(4);
    expect(out.filter((o) => o.includes("missed"))).toEqual([]);
  });

  it("lands every gold throw at the edge of the lock's range walking out to either side of the cup", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    const out: string[] = [];
    for (const az of [0.25, -0.25, 0.5]) {
      const walkOut = (frames: number) => {
        ready(s, hand, spotOut(7.5, az), 0);
        let gold = -1;
        for (let f = 0; f < frames; f++) {
          step(s, hand, -1);
          plan(aim, hand, s);
          if (aim.locked) gold = f;
        }
        return gold;
      };
      const last = walkOut(150);
      hand.grabber.release();
      for (const f of [last, last - 1, last - 3, last - 6]) {
        if (f < 0) continue;
        walkOut(f);
        step(s, hand, -1);
        plan(aim, hand, s);
        const tiny = hand.grabber.held!;
        if (!aim.locked) {
          hand.grabber.release();
          continue;
        }
        const slide = aim.arc.velocity.clone().projectOnPlane(cup.up).length();
        aim.fire();
        run(s, 3);
        out.push(`az ${az} frame ${f}: ${onPlate(tiny.position) ? "in" : "missed"} slide ${slide.toFixed(1)}`);
      }
    }
    console.log(`gold edge throws to the side: ${out.join(", ")}`);
    expect(out.length).toBeGreaterThanOrEqual(8);
    expect(out.filter((o) => o.includes("missed"))).toEqual([]);
  });

  it("never goes gold from behind the tower, where the arc runs through the tower, and every gold throw round the tower lands on the plate", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    ready(s, hand, spotOut(3, 3.53), -6);
    plan(aim, hand, s);
    expect(aim.locked).toBeNull();
    const wrong: string[] = [];
    let gold = 0;
    for (const az of [1.6, 2.4, 3.1, 3.9, 4.7])
      for (const distance of [3, 4, 5])
        for (const pitch of [-6, 0, 6]) {
          s.runtime.resetPlanet("tick");
          const { tiny } = ready(s, hand, spotOut(distance, az), pitch);
          const v = plan(aim, hand, s);
          if (!aim.locked) {
            hand.grabber.release();
            continue;
          }
          gold++;
          hand.grabber.throw(hand.dir, s.character.up, v);
          const hit = firstTouch(s, tiny, aim.arc.time + 0.5);
          if (!hit || !onPlate(hit)) wrong.push(`az ${az} ${distance} m pitch ${pitch}`);
        }
    console.log(`gold round the back: ${gold}`);
    expect(wrong).toEqual([]);
  });

  it("marks a landing in the cup with a flash ring, a chime and the lit wall, then shows a steady held outline instead of gold until the planet leaves the plate", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, s.runtime.throwTargets);
    const view = createArcView();
    const [first, second] = s.world.bodies.filter((b) => b.name === "tiny-planet");
    ready(s, hand, spotOut(6, 0), 0);
    const v = plan(aim, hand, s);
    expect(aim.locked).not.toBeNull();
    hand.grabber.throw(hand.dir, s.character.up, v);
    let flashed = false;
    for (let i = 0; i < 180 && !flag(s, "tickHeld"); i++) run(s, 1 / 60);
    for (let i = 0; i < 6; i++) {
      s.runtime.frame(1 / 60, s.character.eye(1));
      flashed ||= !!flag(s, "tickFlash");
      run(s, 1 / 60);
    }
    expect(onPlate(first.position)).toBe(true);
    expect(flag(s, "tickHeld")).toBe(true);
    expect(flashed).toBe(true);
    expect(s.notes.filter((n) => n === "orrery:chime").length).toBe(1);
    expect(s.notes).toContain("tick:gallery");
    expect(flag(s, "tickWall")).toBe(true);
    expect(flag(s, "tickGlow")).toBe(true);

    stand(s, "tick", spotOut(6, 0), 0.4);
    point(s, hand, 0, 0);
    hand.take(second);
    point(s, hand, 0, 0);
    plan(aim, hand, s);
    expect(aim.locked).toBeNull();
    expect(aim.full).not.toBeNull();
    view.show(aim);
    expect(view.group.children.some((o) => o.visible && (o as { scale: Vector3 }).scale.x > 0.5 && (o as { position: Vector3 }).position.distanceTo(cup.at) < 0.1)).toBe(true);

    first.teleport(s.runtime.spotOf("tick").at.clone().addScaledVector(s.character.up, 0.4));
    run(s, 1 / 60);
    expect(flag(s, "tickHeld")).toBe(false);
    for (let i = 0; i < THROW.retry + 2 && !aim.locked; i++) plan(aim, hand, s);
    expect(aim.full).toBeNull();
    expect(aim.locked).not.toBeNull();
    view.dispose();
  });

  it("never draws a held planet or the held plate outline in the lock gold or the plain white, and edges the landing ring dark so it reads on top", () => {
    const gold = color(TINT.lock);
    const plain = color(TINT.plain);
    expect(readsGold(gold)).toBe(true);
    const s = setup();
    const tints: { name: string; c: Color }[] = [];
    for (const tiny of s.world.bodies.filter((b) => b.name === "tiny-planet"))
      for (const o of s.world.objectsOf(tiny))
        o.traverse((m) => {
          const c = m instanceof Mesh ? tintOf(m.material) : undefined;
          if (c) tints.push({ name: `tiny ${m.type}`, c });
        });
    const view = createArcView();
    const meshes = view.group.children.filter((o): o is Mesh => o instanceof Mesh);
    const outline = meshes.find((m) => m.geometry instanceof TorusGeometry && m.geometry.parameters.radius === 1)!;
    const ring = meshes.find((m) => m.geometry instanceof TorusGeometry && m.geometry.parameters.radius === THROW.ring)!;
    tints.push({ name: "plate outline", c: (outline.material as MeshBasicMaterial).color });
    for (const { name, c } of tints) console.log(`${name} #${c.getHexString()} gold gap ${apart(c, gold).toFixed(2)} white gap ${apart(c, plain).toFixed(2)}`);
    expect(tints.length).toBeGreaterThanOrEqual(7);
    expect(tints.filter(({ c }) => readsGold(c) || apart(c, gold) < 0.5).map(({ name }) => name)).toEqual([]);
    const halos = tints.filter(({ c }) => c.equals(color(TINT.held)));
    expect(halos.length).toBeGreaterThanOrEqual(4);
    expect(apart(color(TINT.held), plain)).toBeGreaterThan(0.5);
    const edge = ring.children[0] as Mesh;
    const edgeColor = (edge.material as MeshBasicMaterial).color;
    expect(edge.renderOrder).toBeLessThan(ring.renderOrder);
    expect(outline.renderOrder).toBeLessThan(edge.renderOrder);
    expect((edge.geometry as TorusGeometry).parameters.tube).toBeGreaterThan((ring.geometry as TorusGeometry).parameters.tube);
    expect(hsl(edgeColor).l).toBeLessThan(0.25);
    expect(apart(edgeColor, plain)).toBeGreaterThan(1);
    expect(apart(edgeColor, gold)).toBeGreaterThan(0.8);
    view.dispose();
  });

  it("keeps a separate lock per held body, so a heavier body never reuses a lighter one's throw", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    const { tiny } = ready(s, hand, spotOut(8, 0), 0);
    const light = plan(aim, hand, s);
    expect(aim.locked).not.toBeNull();
    hand.grabber.release();
    tiny.teleport(tiny.position.clone().addScaledVector(s.character.up, 30));
    const heavy = s.world.add({ shape: sphere(tiny.radius), mass: 20, position: tiny.position.clone(), name: "heavy" });
    hand.take(heavy);
    const v = plan(aim, hand, s);
    const cap = hand.grabber.speed(heavy) * THROW.boost;
    console.log(`light ${light.length().toFixed(2)} m/s, heavy ${v.length().toFixed(2)} m/s, heavy cap ${cap.toFixed(2)} m/s, heavy lock ${!!aim.locked}`);
    expect(cap).toBeLessThan(light.length());
    expect(v.length()).toBeLessThanOrEqual(cap + 1e-6);
  });

  it("gives no lock and no arc while not throwing, and a click then throws the plain launch", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
    ready(s, hand, spotOut(6, 0), 0);
    const gold = plan(aim, hand, s);
    expect(aim.locked).not.toBeNull();
    plan(aim, hand, s, false);
    expect(aim.locked).toBeNull();
    expect(aim.shown).toBe(false);
    const plain = hand.grabber.launch(hand.dir, s.character.up)!;
    const tiny = hand.grabber.held!;
    aim.fire();
    console.log(`not throwing: gold ${gold.length().toFixed(2)} m/s, plain ${plain.length().toFixed(2)} m/s, ${gold.distanceTo(plain).toFixed(2)} m/s apart, thrown ${tiny.velocity.length().toFixed(2)} m/s`);
    expect(hand.grabber.held).toBeNull();
    expect(tiny.held).toBe(false);
    expect(gold.distanceTo(plain)).toBeGreaterThan(0.1);
    expect(tiny.velocity.distanceTo(plain)).toBeLessThan(1e-9);
    expect(tiny.velocity.length()).toBeCloseTo(hand.grabber.speed(tiny), 6);
  });

  it("stays under its arc step budget a frame, on average and at the worst frame, walking toward and away from the cup", () => {
    const { lines, mean, peak } = walkCost(setup());
    console.log(`lock cost walking ${lines.join("; ")}`);
    expect(mean).toBeLessThan(STEPS.mean);
    expect(peak).toBeLessThan(STEPS.peak);
  });

  it("registers only Tick's gallery cup as a throw target", () => {
    const s = setup();
    expect(s.runtime.throwTargets.map((t) => t.planet)).toEqual(["tick"]);
    expect(s.runtime.throwTargets[0].at.distanceTo(cup.at)).toBeLessThan(1e-6);
  });
});
