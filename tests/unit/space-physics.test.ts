// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { calm, lively, releaseVelocity, springStep, Toy } from "../../src/features/space/physics";
import { cardSpan, earX, layout, portraitX } from "../../src/features/space/layout";

function run(toy: Toy, seconds: number, dt = 1 / 60, each?: (toy: Toy) => void) {
  for (let t = 0; t < seconds; t += dt) {
    toy.step(dt);
    each?.(toy);
  }
}

describe("springStep", () => {
  it("overshoots the target when underdamped and settles there", () => {
    let [x, v] = [100, 0];
    let lowest = Infinity;
    for (let i = 0; i < 600; i++) {
      [x, v] = springStep(x, v, 0, { omega: 6, zeta: 0.3 }, 1 / 60);
      lowest = Math.min(lowest, x);
    }
    expect(lowest).toBeLessThan(-20);
    expect(Math.abs(x)).toBeLessThan(0.01);
    expect(Math.abs(v)).toBeLessThan(0.01);
  });

  it("never crosses the target when critically damped", () => {
    let [x, v] = [100, 0];
    for (let i = 0; i < 300; i++) {
      [x, v] = springStep(x, v, 0, { omega: 16, zeta: 1 }, 1 / 60);
      expect(x).toBeGreaterThanOrEqual(0);
    }
    expect(x).toBeLessThan(0.01);
  });

  it("gives the same answer however the time is split", () => {
    const feel = { omega: 9, zeta: 0.2 };
    const once = springStep(40, -300, 5, feel, 0.5);
    let state: [number, number] = [40, -300];
    for (let i = 0; i < 50; i++) state = springStep(state[0], state[1], 5, feel, 0.01);
    expect(state[0]).toBeCloseTo(once[0], 6);
    expect(state[1]).toBeCloseTo(once[1], 6);
  });

  it("coasts when the spring has no stiffness", () => {
    expect(springStep(10, 200, 0, { omega: 0, zeta: 0.3 }, 0.1)).toEqual([30, 200]);
  });
});

describe("releaseVelocity", () => {
  const line = (n: number, step: number, vx: number) =>
    Array.from({ length: n }, (_, i) => ({ x: (vx * i * step) / 1000, y: 0, t: i * step }));

  it("measures the recent pointer speed", () => {
    const [vx, vy] = releaseVelocity(line(10, 16, 1200), 5000, 150);
    expect(vx).toBeCloseTo(1200, 3);
    expect(vy).toBe(0);
  });

  it("ignores samples older than the window", () => {
    const samples = [{ x: -500, y: 0, t: -400 }, ...line(6, 16, 800)];
    expect(releaseVelocity(samples, 5000, 90)[0]).toBeCloseTo(800, 3);
  });

  it("clamps the speed and keeps the direction", () => {
    const samples = [
      { x: 0, y: 0, t: 0 },
      { x: 300, y: 400, t: 50 },
    ];
    const [vx, vy] = releaseVelocity(samples, 1000, 60);
    expect(Math.hypot(vx, vy)).toBeCloseTo(1000, 6);
    expect(vx / vy).toBeCloseTo(0.75, 6);
  });

  it("is zero without movement", () => {
    expect(releaseVelocity([{ x: 1, y: 1, t: 0 }], 1000, 0)).toEqual([0, 0]);
  });

  it("is zero when the pointer held still before letting go", () => {
    expect(releaseVelocity(line(10, 16, 1200), 5000, 144 + 200)).toEqual([0, 0]);
  });

  it("still throws when moves arrive a slow frame apart", () => {
    const samples = [0, 70, 140].map((t) => ({ x: t * 0.6, y: 0, t }));
    expect(releaseVelocity(samples, 5000, 230)[0]).toBeCloseTo(600, 3);
  });
});

describe("Toy", () => {
  it("follows the pointer while held", () => {
    const toy = new Toy(lively);
    toy.grab();
    toy.hold(120, -40);
    run(toy, 1);
    expect(toy.state).toBe("held");
    expect(toy.x).toBeCloseTo(120, 0);
    expect(toy.y).toBeCloseTo(-40, 0);
    expect(toy.scale).toBeGreaterThan(1.1);
  });

  it("flies after a throw, slows down and rests where it stops", () => {
    const toy = new Toy(lively);
    toy.grab();
    toy.release(1500, 0);
    expect(toy.state).toBe("flying");
    run(toy, 8);
    expect(toy.state).toBe("rest");
    expect(toy.free).toBe(true);
    expect(toy.x).toBeGreaterThan(800);
    expect(toy.y).toBe(0);
    expect(Math.abs(toy.angle)).toBeGreaterThan(1);
  });

  it("bounces off its limits and stays inside them", () => {
    const toy = new Toy(lively);
    toy.limits = { minX: -100, maxX: 200, minY: -50, maxY: 50 };
    toy.grab();
    toy.release(3000, -2000);
    let lowest = 0;
    run(toy, 8, 1 / 60, (t) => (lowest = Math.min(lowest, t.vx)));
    expect(lowest).toBeLessThan(0);
    expect(toy.x).toBeGreaterThanOrEqual(-100);
    expect(toy.x).toBeLessThanOrEqual(200);
    expect(toy.y).toBeGreaterThanOrEqual(-50);
    expect(toy.y).toBeLessThanOrEqual(50);
    expect(toy.state).toBe("rest");
  });

  it("is picked up again from where it rests", () => {
    const toy = new Toy(lively);
    toy.grab();
    toy.release(900, 300);
    run(toy, 8);
    const at = [toy.x, toy.y];
    toy.grab();
    expect([toy.tx, toy.ty]).toEqual(at);
    toy.shift(50, 50);
    expect([toy.x, toy.y]).toEqual(at);
  });

  it("squashes, stretches and spins when poked", () => {
    const toy = new Toy(lively);
    toy.poke(10);
    let low = 0;
    let high = 0;
    run(toy, 0.6, 1 / 60, (t) => {
      low = Math.min(low, t.jelly);
      high = Math.max(high, t.jelly);
    });
    expect(low).toBeLessThan(-0.15);
    expect(high).toBeGreaterThan(0.05);
    expect(toy.angle).toBeGreaterThan(0.5);
    run(toy, 6);
    expect(toy.state).toBe("home");
    expect(toy.step(1 / 60)).toBe(false);
  });

  it("jiggles when something hits it, harder for harder hits", () => {
    const soft = new Toy(lively);
    const hard = new Toy(lively);
    soft.bump(200);
    hard.bump(1200);
    expect(hard.vJelly).toBeLessThan(soft.vJelly);
    expect(soft.vJelly).toBeLessThan(0);
    hard.bump(1e6);
    expect(hard.vJelly).toBeGreaterThanOrEqual(-lively.pokeJelly * 2);
    expect(soft.step(1 / 60)).toBe(true);
  });

  it("grows on hover", () => {
    const toy = new Toy(lively);
    toy.hover = true;
    run(toy, 2);
    expect(toy.scale).toBeCloseTo(1.08, 3);
  });

  it("drops in place without a throw under reduced motion", () => {
    const toy = new Toy(calm);
    toy.grab();
    toy.hold(200, 0);
    run(toy, 0.3);
    const dropped = toy.x;
    toy.release(1500, 0);
    let elapsed = 0;
    while (toy.step(1 / 60)) elapsed += 1 / 60;
    expect(toy.x).toBeCloseTo(dropped, 0);
    expect(elapsed).toBeLessThan(1.5);
    expect(toy.state).toBe("rest");

    toy.poke(1);
    elapsed = 0;
    while (toy.step(1 / 60)) elapsed += 1 / 60;
    expect(elapsed).toBeLessThan(1);
  });

  it("glides to a new home", () => {
    const toy = new Toy(lively);
    toy.shift(300, -100);
    expect([toy.x, toy.y, toy.state]).toEqual([300, -100, "gliding"]);
    run(toy, 8);
    expect(toy.state).toBe("home");
  });
});

describe("layout", () => {
  for (const [w, h] of [
    [1280, 800],
    [1440, 900],
    [1920, 1080],
    [1024, 768],
    [2560, 1080],
    [3440, 1440],
    [390, 844],
  ]) {
    for (const party of [false, true]) {
      it(`keeps both planets on screen and apart at ${w}x${h}${party ? " in party mode" : ""}`, () => {
        const { ring, berry } = layout(w, h, party);
        for (const p of [ring, berry]) {
          expect(p.x).toBeGreaterThan(0);
          expect(p.x).toBeLessThan(w);
          expect(p.y).toBeGreaterThan(0);
          expect(p.y).toBeLessThan(h);
          expect(p.r).toBeGreaterThan(10);
        }
        expect(Math.hypot(ring.x - berry.x, ring.y - berry.y)).toBeGreaterThan((ring.r + berry.r) * 2.5);
        expect(berry.x - berry.r * 1.5).toBeGreaterThan(0);
        expect(berry.x + berry.r * 1.5).toBeLessThan(w);
        expect(berry.y + berry.r * 1.2).toBeLessThan(h);
        expect(berry.r).toBeGreaterThanOrEqual(Math.min(w, h) * 0.04);
        if (w >= 640 && berry.y > h / 2) expect(berry.y - berry.r).toBeGreaterThan(h * 0.875);
        if (w >= 640 && berry.y < h / 2) expect(berry.x - berry.r * 1.5).toBeGreaterThan(cardSpan(w, h).right);
      });
    }
  }
});

describe("card span", () => {
  it("centers the card between the right ear and the right edge at every width", () => {
    for (const [w, h] of [
      [640, 800],
      [1024, 768],
      [1280, 800],
      [1440, 900],
      [1920, 1080],
      [2560, 1080],
      [3440, 1440],
    ]) {
      const { left, right } = cardSpan(w, h);
      const ear = earX(w, h);
      expect(ear).toBeGreaterThan(portraitX(w, h));
      expect(left - ear).toBeCloseTo(w - right);
      expect(left - ear).toBeGreaterThanOrEqual((w - ear) * 0.09 - 0.01);
      expect(right - left).toBeLessThanOrEqual(w >= 1536 && h >= 1000 ? 864 : 768);
    }
  });

  it("keeps the laptop placement", () => {
    const { left, right } = cardSpan(1280, 800);
    expect(left).toBeGreaterThan(515);
    expect(left).toBeLessThan(540);
    expect(right).toBeGreaterThan(1200);
    expect(right).toBeLessThan(1220);
  });
});
