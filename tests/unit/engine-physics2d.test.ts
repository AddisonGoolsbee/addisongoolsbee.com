// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import Matter from "matter-js";
import { acquireStage, createStage, joinStage, releaseStage } from "../../src/engine/physics2d";

const run = (stage: ReturnType<typeof createStage>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) stage.step(1 / 60);
};

function box(el: HTMLElement, x: number, y: number, w: number, h: number) {
  el.getBoundingClientRect = () => ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, x, y, toJSON() {} }) as DOMRect;
  document.body.append(el);
  return el;
}

describe("shared 2d stage", () => {
  afterEach(() => document.body.replaceChildren());

  it("works in px and seconds", () => {
    const stage = createStage(Matter);
    stage.setGravity(0, 1000);
    const ball = Matter.Bodies.circle(0, 0, 10, { frictionAir: 0 });
    stage.add(ball, { owner: "test", layer: "piece" });
    run(stage, 1);
    expect(ball.position.y).toBeGreaterThan(480);
    expect(ball.position.y).toBeLessThan(520);
    expect(stage.speed(ball).y).toBeCloseTo(1000, -2);
  });

  it("lets a floating planet, falling page pieces, a cord node and a button all collide", () => {
    const stage = createStage(Matter);
    stage.bounds(1000, 800);
    const planet = Matter.Bodies.circle(500, 400, 60, { frictionAir: 0.02 });
    const p = stage.add(planet, { owner: "space", layer: "planet", gravityScale: 0 });
    const pieces = Array.from({ length: 6 }, (_, i) => {
      const b = Matter.Bodies.rectangle(470 + i * 12, 100 - i * 40, 40, 20);
      stage.add(b, { owner: "collapse", layer: "piece" });
      return b;
    });
    const cord = Matter.Bodies.circle(560, 300, 6, { isStatic: true });
    stage.add(cord, { owner: "cord", layer: "cord" });
    const button = stage.element(box(document.createElement("button"), 300, 700, 120, 40), { owner: "card", layer: "button", static: true });
    const hits = new Set<string>();
    stage.onCollide("space", (c) => hits.add(c.other.owner));
    run(stage, 3);
    expect(hits.has("collapse")).toBe(true);
    expect(Math.hypot(planet.position.x - 500, planet.position.y - 400)).toBeGreaterThan(3);
    expect(planet.position.y).toBeLessThan(800);
    expect(pieces.every((b) => b.position.y < 800)).toBe(true);
    expect(button.body.position).toEqual({ x: 360, y: 720 });
    expect(p.gravityScale).toBe(0);
  });

  it("maps a DOM element to a body and writes its motion back as a transform", () => {
    const stage = createStage(Matter);
    stage.bounds(1000, 800);
    const el = box(document.createElement("div"), 100, 100, 80, 40);
    const card = stage.element(el, { owner: "card", layer: "card" });
    expect(card.body.position.x).toBeCloseTo(140);
    expect(card.body.bounds.max.x - card.body.bounds.min.x).toBeCloseTo(80);
    run(stage, 0.5);
    card.write();
    expect(el.style.transform).toMatch(/^translate3d\(0\.00px, [1-9]\d*\.\d\dpx, 0\) rotate/);
    const wall = stage.element(box(document.createElement("div"), 0, 300, 100, 20), { owner: "card", layer: "card", static: true });
    box(wall.el, 0, 300, 200, 20);
    wall.measure();
    expect(wall.body.bounds.max.x - wall.body.bounds.min.x).toBeCloseTo(200);
    expect(wall.body.position.x).toBeCloseTo(100);
  });

  it("registers and unregisters bodies per owner, collisions included", () => {
    const stage = createStage(Matter);
    for (const owner of ["space", "collapse", "collapse"])
      stage.add(Matter.Bodies.circle(Math.random() * 100, 0, 5), { owner, layer: owner === "space" ? "planet" : "piece" });
    stage.removeOwner("collapse");
    expect(stage.owned("collapse")).toHaveLength(0);
    expect(stage.owned("space")).toHaveLength(1);
  });

  it("filters layers when an owner asks for fewer collisions", () => {
    const stage = createStage(Matter);
    stage.setGravity(0, 0);
    const a = Matter.Bodies.circle(0, 0, 10);
    const b = Matter.Bodies.circle(25, 0, 10);
    stage.add(a, { owner: "x", layer: "planet", collides: ["wall"] });
    stage.add(b, { owner: "y", layer: "piece" });
    stage.velocity(a, 600, 0);
    run(stage, 0.3);
    expect(a.position.x).toBeGreaterThan(b.position.x);
  });

  it("bounces cheap particles off bodies and lets them push dynamic ones", () => {
    const stage = createStage(Matter);
    stage.setGravity(0, 1000);
    const ledge = Matter.Bodies.rectangle(200, 300, 300, 20, { isStatic: true });
    stage.add(ledge, { owner: "card", layer: "card" });
    const crate = Matter.Bodies.rectangle(600, 300, 40, 40, { frictionAir: 0 });
    stage.add(crate, { owner: "collapse", layer: "piece", gravityScale: 0 });
    const { field } = stage.particles(60, { radius: 3, restitution: 0.2, mass: 0.5 });
    for (let i = 0; i < 50; i++) field.spawn(i, 120 + i * 3, 200);
    field.spawn(55, 400, 300, 1500, 0);
    run(stage, 1);
    let resting = 0;
    for (let i = 0; i < 50; i++) if (field.y[i] < 292 && field.y[i] > 280) resting++;
    expect(resting).toBeGreaterThan(40);
    expect(crate.position.x).toBeGreaterThan(600.5);
    expect(field.hits).toBeGreaterThan(50);
  });

  it("piles particles that come to rest, and drops the pile when its support leaves", () => {
    const stage = createStage(Matter);
    stage.bounds(1000, 800);
    const shelf = stage.add(Matter.Bodies.rectangle(500, 400, 120, 20, { isStatic: true }), { owner: "card", layer: "button" });
    const { field } = stage.particles(40, { radius: 4 });
    for (let i = 0; i < 40; i++) field.spawn(i, 500 + ((i % 5) - 2) * 3, 300 - i * 9);
    run(stage, 3);
    expect(field.moving).toBe(0);
    const tops = Array.from(field.y).filter((y) => y < 400);
    expect(tops.length).toBeGreaterThan(30);
    expect(Math.min(...tops)).toBeLessThan(380);
    stage.remove(shelf);
    run(stage, 0.1);
    expect(field.moving).toBe(tops.length);
    run(stage, 3);
    expect(Array.from(field.y).every((y) => y > 780)).toBe(true);
  });

  it("an empty field still reports moving bodies, and a particle freed later lands on the moved body", () => {
    const stage = createStage(Matter);
    stage.bounds(1000, 800);
    const shelf = stage.add(Matter.Bodies.rectangle(500, 400, 120, 20, { isStatic: true }), { owner: "card", layer: "button" });
    const { field } = stage.particles(4, { radius: 4 });
    field.spawn(0, 500, 380);
    field.kill(0);
    expect(field.live).toBe(0);
    run(stage, 0.5);
    Matter.Body.setPosition(shelf.body, { x: 520, y: 400 });
    stage.step(1 / 60);
    expect(field.movers.map((m) => m.body)).toEqual([shelf.body]);
    field.spawn(1, 520, 380);
    field.spawn(1, 520, 380);
    expect(field.live).toBe(1);
    run(stage, 2);
    expect(field.y[1]).toBeCloseTo(386, 0);
    expect(field.x[1]).toBeCloseTo(520, 0);
  });

  it("lets a ghost particle rise out of a body before it collides, then land on it", () => {
    const stage = createStage(Matter);
    stage.bounds(1000, 800);
    stage.add(Matter.Bodies.rectangle(500, 500, 300, 100, { isStatic: true }), { owner: "card", layer: "button" });
    const { field } = stage.particles(2, { radius: 4 });
    field.spawn(0, 500, 520, 0, -900, true);
    field.spawn(1, 500, 520, 0, -900);
    let top = 520;
    for (let i = 0; i < 120; i++) {
      stage.step(1 / 60);
      top = Math.min(top, field.y[0]);
    }
    expect(top).toBeLessThan(420);
    expect(field.y[0]).toBeCloseTo(446, 0);
    expect(field.y[1]).toBeGreaterThan(550);
  });

  it("wakes resting particles when gravity turns", () => {
    const stage = createStage(Matter);
    stage.bounds(1000, 800);
    const { field } = stage.particles(10, { radius: 4 });
    for (let i = 0; i < 10; i++) field.spawn(i, 100 + i * 20, 780);
    run(stage, 1);
    expect(field.moving).toBe(0);
    stage.setGravity(1350, 0);
    run(stage, 2);
    expect(Array.from(field.x).every((x) => x > 990)).toBe(true);
  });

  it("runs step hooks before every fixed step and reports busy frames", () => {
    const stage = createStage(Matter);
    let steps = 0;
    stage.onStep(() => steps++);
    stage.onFrame((_, dt) => dt > 0);
    stage.step(1 / 30 + 1e-6);
    expect(steps).toBe(2);
    expect(stage.busy).toBe(true);
  });

  it("joins passive members whenever a stage exists and leaves them when it goes", async () => {
    const seen: string[] = [];
    const leave = joinStage((s) => {
      seen.push("in");
      s.add(Matter.Bodies.circle(0, 0, 4), { owner: "furniture", layer: "button" });
      return () => seen.push("out");
    });
    expect(seen).toEqual([]);
    const a = await acquireStage("confetti");
    expect(seen).toEqual(["in"]);
    expect(a.owned("furniture")).toHaveLength(1);
    releaseStage("confetti");
    expect(seen).toEqual(["in", "out"]);
    await acquireStage("confetti");
    expect(seen).toEqual(["in", "out", "in"]);
    leave();
    expect(seen).toEqual(["in", "out", "in", "out"]);
    releaseStage("confetti");
  });

  it("loads matter lazily, shares one stage between owners and tears down after the last", async () => {
    const a = await acquireStage("space");
    const b = await acquireStage("collapse");
    expect(a).toBe(b);
    a.add(Matter.Bodies.circle(0, 0, 4), { owner: "space", layer: "planet" });
    releaseStage("space");
    expect(b.owned("space")).toHaveLength(0);
    releaseStage("collapse");
    const c = await acquireStage("portrait");
    expect(c).not.toBe(a);
    releaseStage("portrait");
  });
});
