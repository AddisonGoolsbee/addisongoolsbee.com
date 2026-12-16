import type { Page } from "@playwright/test";

export type P = number[];
export type Probe = { start(planet: string): unknown; where(p: P): { distance: number; ahead: number; right: number; above: number }; screen(p: P): number[]; bodies(name: string): P[] };
type LookHook = { move(dx: number, dy: number): void; pitch: number };

export const world = (page: Page) => page.getByTestId("galaxy-world");
export const label = (page: Page) => page.getByTestId("interact-label");
export const probe = <T,>(page: Page, fn: (g: Probe, arg: P) => T, arg: P = []) =>
  page.evaluate(([f, a]) => new Function("g", "a", `return (${f})(g, a)`)((window as unknown as { __galaxy: Probe }).__galaxy, a), [fn.toString(), arg] as const) as Promise<T>;
export const where = (page: Page, p: P) => probe(page, (g, a) => g.where(a), p);
export const turn = (page: Page, dx: number, dy: number) => page.evaluate(([x, y]) => (window as unknown as { __look: LookHook }).__look.move(x, y), [dx, dy]);
export const pitch = (page: Page) => page.evaluate(() => (window as unknown as { __look: LookHook }).__look.pitch);

const until = (page: Page, key: "t" | "frame", by: number) =>
  page.evaluate(
    ([key, by]) =>
      new Promise<void>((done) => {
        const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
        const end = Number(d[key]) + by;
        const step = () => (Number(d[key]) < end ? requestAnimationFrame(step) : done());
        requestAnimationFrame(step);
      }),
    [key, by] as const,
  );
export const frame = (page: Page) => until(page, "frame", 1);
export const wait = (page: Page, seconds: number) => until(page, "t", seconds);

export const WALK = { cap: 20 };

const walk = (page: Page, p: P, within: number, code: "KeyW" | "KeyS") =>
  page.evaluate(
    ([p, within, code, cap]) =>
      new Promise<void>((done, fail) => {
        const w = window as unknown as { __galaxy: Probe; __look: LookHook };
        const press = (type: string) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
        const clock = () => Number(document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset.t);
        const start = clock();
        let down = false;
        const step = () => {
          const at = w.__galaxy.where(p);
          const flat = Math.hypot(at.ahead, at.right);
          if (code === "KeyW" ? flat < within : flat >= within) {
            if (down) press("keyup");
            return done();
          }
          if (clock() - start > cap) {
            if (down) press("keyup");
            return fail(new Error(`${code === "KeyW" ? "walkTo" : "backOff"} [${p.map((c) => c.toFixed(1))}] within ${within} m gave up after ${cap} s of game time, still ${flat.toFixed(2)} m (ahead ${at.ahead}, right ${at.right}, above ${at.above})`));
          }
          const yaw = Math.atan2(at.right, at.ahead);
          if (Math.abs(yaw) >= 0.03) w.__look.move(yaw / 0.0022, 0);
          if (down !== Math.abs(yaw) < 0.3) press((down = !down) ? "keydown" : "keyup");
          requestAnimationFrame(step);
        };
        step();
      }),
    [p, within, code, WALK.cap] as const,
  );

const steer = (page: Page, fn: (g: Probe, look: LookHook, a: P) => boolean, arg: P, steps: number) =>
  page.evaluate(
    ([f, a, steps]) =>
      new Promise<void>((done) => {
        const w = window as unknown as { __galaxy: Probe; __look: LookHook };
        const at = new Function("g", "l", "a", `return (${f})(g, l, a)`) as (g: Probe, l: LookHook, a: P) => boolean;
        let n = 0;
        const step = () => (at(w.__galaxy, w.__look, a) || ++n > steps ? done() : requestAnimationFrame(step));
        step();
      }),
    [fn.toString(), arg, steps] as const,
  );

export const face = (page: Page, p: P) =>
  steer(
    page,
    (g, l, a) => {
      const w = g.where(a);
      const yaw = Math.atan2(w.right, w.ahead);
      if (Math.abs(yaw) < 0.03) return true;
      l.move(yaw / 0.0022, 0);
      return false;
    },
    p,
    8,
  );

export const walkTo = (page: Page, p: P, within: number) => walk(page, p, within, "KeyW");

export const centreOn = (page: Page, p: P) =>
  steer(
    page,
    (g, l, a) => {
      const [x, y] = g.screen(a);
      const f = innerHeight / 2 / Math.tan(((innerWidth < innerHeight ? 78 : 62) * Math.PI) / 360);
      const dx = x - innerWidth / 2;
      const dy = y - innerHeight / 2;
      if (Math.hypot(dx, dy) < 4) return true;
      l.move(Math.atan(dx / f) / 0.0022, Math.atan(dy / f) / 0.0022);
      return false;
    },
    p,
    12,
  );

export const backOff = (page: Page, p: P, within: number) => walk(page, p, within, "KeyS");

export const lookAt = (page: Page, p: P) =>
  steer(
    page,
    (g, l, a) => {
      const w = g.where(a);
      const yaw = Math.atan2(w.right, w.ahead);
      if (Math.abs(yaw) >= 0.03) {
        l.move(yaw / 0.0022, 0);
        return false;
      }
      const want = Math.atan2(w.above - 1.62, Math.hypot(w.ahead, w.right));
      if (Math.abs(l.pitch - want) < 0.01) return true;
      l.move(0, (l.pitch - want) / 0.0022);
      return false;
    },
    p,
    16,
  );

// chrome-headless-shell follows every press and release under pointer lock with a move jumping by minus the cursor position, which turns the view; full Chrome sends none. So the click is dispatched in the page with no movement.
export const click = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        const el = document.pointerLockElement!;
        const send = (type: string, buttons: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons, movementX: 0, movementY: 0 }));
        send("pointerdown", 1);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            send("pointerup", 0);
            done();
          }),
        );
      }),
  );

export const SMALL = { width: 480, height: 300 };

export const approachUntilNamed = (page: Page, body: string, name: string) =>
  page.evaluate(
    ([body, name]) =>
      new Promise<boolean>((done) => {
        const w = window as unknown as { __galaxy: Probe; __look: LookHook };
        const d = document.querySelector<HTMLElement>("[data-testid=galaxy-world]")!.dataset;
        const tag = document.querySelector<HTMLElement>("[data-testid=interact-label]")!;
        const press = (type: string) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { code: "KeyW", bubbles: true, cancelable: true }));
        let round = 0;
        let aim = 0;
        let phase: "aim" | "look" | "step" = "aim";
        let until = 0;
        const nearest = () => {
          let best: { at: number[]; d: number } | null = null;
          for (const at of w.__galaxy.bodies(body)) {
            const dist = w.__galaxy.where(at).distance;
            if (!best || dist < best.d) best = { at, d: dist };
          }
          return best!.at;
        };
        const aimed = () => {
          const at = w.__galaxy.where(nearest());
          const yaw = Math.atan2(at.right, at.ahead);
          if (Math.abs(yaw) >= 0.03) {
            w.__look.move(yaw / 0.0022, 0);
            return false;
          }
          const want = Math.atan2(at.above - 1.62, Math.hypot(at.ahead, at.right));
          if (Math.abs(w.__look.pitch - want) < 0.01) return true;
          w.__look.move(0, (w.__look.pitch - want) / 0.0022);
          return false;
        };
        const step = () => {
          const t = Number(d.t);
          if (phase === "aim" && (aimed() || ++aim > 16)) {
            phase = "look";
            until = t + 0.15;
          } else if (phase === "look" && t >= until) {
            if (tag.textContent === name && getComputedStyle(tag).opacity === "1") return done(true);
            if (++round >= 80) return done(false);
            press("keydown");
            phase = "step";
            until = t + 0.04;
          } else if (phase === "step" && t >= until) {
            press("keyup");
            phase = "aim";
            aim = 0;
          }
          requestAnimationFrame(step);
        };
        step();
      }),
    [body, name] as const,
  );
