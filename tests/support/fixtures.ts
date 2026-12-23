import { test as base, expect, type Page, type Route } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SLOW, keyOf } from "./tiers";
import { REWARDS } from "../../src/worlds/arcade/rewards";

export const HIGH_FIVES_BEFORE = 1234;
export const HIGH_FIVES_AFTER = 1235;
export const DEV_COUNTER_PATH = "/__counter";

export type SiteProbe = {
  played: string[];
  opened: string[];
  canvasText: string[];
  canvasImages: string[];
  arcs: number;
  cryptoInFlight: number;
  cryptoFailures: string[];
};

declare global {
  interface Window {
    __probe: {
      played: string[];
      opened: string[];
      canvasText: Set<string>;
      canvasImages: Set<string>;
      arcs: number;
      cryptoInFlight: number;
      cryptoFailures: string[];
    };
  }
}

function installProbe() {
  if (location.protocol === "about:") return;
  const probe: Window["__probe"] = {
    played: [],
    opened: [],
    canvasText: new Set(),
    canvasImages: new Set(),
    arcs: 0,
    cryptoInFlight: 0,
    cryptoFailures: [],
  };
  Object.defineProperty(window, "__probe", { value: probe });
  const subtle = SubtleCrypto.prototype as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  for (const method of ["importKey", "deriveKey", "decrypt"]) {
    const original = subtle[method];
    subtle[method] = function (...args: unknown[]) {
      probe.cryptoInFlight++;
      return original.apply(this, args).then(
        (value) => {
          probe.cryptoInFlight--;
          return value;
        },
        (error: Error) => {
          probe.cryptoInFlight--;
          probe.cryptoFailures.push(`${method}: ${error.name} ${error.message}`);
          throw error;
        },
      );
    };
  }
  HTMLMediaElement.prototype.play = function () {
    probe.played.push(new URL(this.currentSrc || this.src).pathname);
    return Promise.resolve();
  };
  window.open = (url?: string | URL) => {
    probe.opened.push(String(url));
    return null;
  };
  const ctx = CanvasRenderingContext2D.prototype;
  const fillText = ctx.fillText;
  ctx.fillText = function (text: string, ...rest: [number, number, number?]) {
    probe.canvasText.add(String(text));
    return fillText.call(this, text, ...rest);
  };
  const drawImage = ctx.drawImage as (...args: unknown[]) => void;
  ctx.drawImage = function (...args: unknown[]) {
    const source = args[0];
    if (source instanceof HTMLImageElement) probe.canvasImages.add(source.src);
    return drawImage.apply(this, args);
  } as typeof ctx.drawImage;
  const arc = ctx.arc;
  ctx.arc = function (...args: Parameters<typeof arc>) {
    probe.arcs++;
    return arc.apply(this, args);
  };
}

function installNoDraw() {
  for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype] as unknown as Record<string, unknown>[])
    for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements", "clear", "blitFramebuffer"])
      if (name in proto) proto[name] = () => undefined;
}

function installWarp(k: number) {
  if (location.protocol === "about:") return;
  const real = performance.now.bind(performance);
  const origin = real();
  const epoch = Date.now();
  const now = () => origin + (real() - origin) * k;
  performance.now = now;
  const RealDate = Date;
  class WarpDate extends RealDate {
    constructor(...args: ConstructorParameters<DateConstructor> | []) {
      if (args.length) super(...(args as ConstructorParameters<DateConstructor>));
      else super(epoch + now() - origin);
    }
    static now() {
      return epoch + now() - origin;
    }
  }
  window.Date = WarpDate as DateConstructor;
  const timeout = window.setTimeout.bind(window);
  const interval = window.setInterval.bind(window);
  window.setTimeout = ((fn: TimerHandler, ms = 0, ...args: unknown[]) => timeout(fn, ms / k, ...args)) as typeof setTimeout;
  window.setInterval = ((fn: TimerHandler, ms = 0, ...args: unknown[]) => interval(fn, ms / k, ...args)) as typeof setInterval;
}

function installLite() {
  if (location.protocol === "about:") return;
  Object.defineProperty(window, "devicePixelRatio", { get: () => 0.5, configurable: true });
  const frame = window.requestAnimationFrame.bind(window);
  let queue = new Map<number, FrameRequestCallback>();
  let next = 1;
  let timer = 0;
  let presented = true;
  let waiting = false;
  const tick = () => {
    if (presented) flush();
    else waiting = true;
  };
  const flush = () => {
    timer = 0;
    waiting = false;
    presented = false;
    frame(() => {
      presented = true;
      if (waiting) window.setTimeout(flush);
    });
    const due = queue;
    queue = new Map();
    const now = performance.now();
    due.forEach((callback) => callback(now));
  };
  window.requestAnimationFrame = (callback) => {
    const id = next++;
    queue.set(id, callback);
    if (!timer) timer = window.setTimeout(tick, 50);
    return id;
  };
  window.cancelAnimationFrame = (id) => void queue.delete(id);
}

export const ALL_KEYS = JSON.parse(
  readFileSync(resolve(__dirname, "../../src/secrets/keys.ts"), "utf8")
    .match(/export const KEYS = (\[[^\]]*\])/)![1]
    .replace(/,\s*\]/, "]"),
) as string[];

function seedKeys(keys: string[]) {
  if (location.protocol === "about:") return;
  const seed = () => localStorage.setItem("keys", JSON.stringify({ v: 1, keys }));
  if (localStorage.getItem("keys") === null && !sessionStorage.getItem("__keysSeeded")) {
    seed();
    sessionStorage.setItem("__keysSeeded", "1");
  }
  const clear = Storage.prototype.clear;
  Storage.prototype.clear = function () {
    clear.call(this);
    if (this === localStorage) seed();
  };
}

export const ALL_LOCKS = [...readFileSync(resolve(__dirname, "../../src/pocket/locks.ts"), "utf8").matchAll(/\{ id: "([^"]+)", world: "/g)].map((m) => m[1]);

function seedLocks(open: string[]) {
  if (location.protocol === "about:") return;
  const seed = () => localStorage.setItem("locks", JSON.stringify({ v: 1, open }));
  if (localStorage.getItem("locks") === null && !sessionStorage.getItem("__locksSeeded")) {
    seed();
    sessionStorage.setItem("__locksSeeded", "1");
  }
  const clear = Storage.prototype.clear;
  Storage.prototype.clear = function () {
    clear.call(this);
    if (this === localStorage) seed();
  };
}

const GAMES = resolve(__dirname, "../../src/worlds/arcade/games");
const META_KEYS = readdirSync(GAMES).flatMap((id) => /^\s*key: "([^"]+)"/m.exec(readFileSync(resolve(GAMES, id, "meta.ts"), "utf8"))?.[1] ?? []);
export const ARCADE_FINDS = [...new Set([...Object.values(REWARDS), ...META_KEYS])];

function seedFinds(found: string[]) {
  if (!location.pathname.startsWith("/arcade")) return;
  const seed = () => localStorage.setItem("pocket", JSON.stringify({ v: 1, items: [], found, held: null }));
  if (localStorage.getItem("pocket") === null && !sessionStorage.getItem("__findsSeeded")) {
    seed();
    sessionStorage.setItem("__findsSeeded", "1");
  }
  const clear = Storage.prototype.clear;
  Storage.prototype.clear = function () {
    clear.call(this);
    if (this === localStorage) seed();
  };
}

export async function readProbe(page: Page): Promise<SiteProbe> {
  return page.evaluate(() => ({
    played: [...window.__probe.played],
    opened: [...window.__probe.opened],
    canvasText: [...window.__probe.canvasText],
    canvasImages: [...window.__probe.canvasImages],
    arcs: window.__probe.arcs,
    cryptoInFlight: window.__probe.cryptoInFlight,
    cryptoFailures: [...window.__probe.cryptoFailures],
  }));
}

export type Access = "all" | "none";
// e2e tests skip WebGL draw calls and run page time 4 times faster than the wall clock (warp), because
// software WebGL and real time waits were most of their cost. A test that reads pixels tags itself
// @draw; one that needs real time (audio clocks, frame rates) tags itself @realtime. Both work as
// test.use({ draw: true }) or test.use({ warp: 1 }) for a whole spec or describe.
// Headless Chrome can't be trusted with pointer lock: macOS refuses it, and Linux floods itself with
// synthesized mouse moves (50,000 a second) while it's held, which starves every frame. e2e stands one in.
const fakePointerLock = () => {
  if (!Element.prototype.requestPointerLock.toString().includes("[native code]")) return;
  let held: Element | null = null;
  const set = (el: Element | null) => {
    if (held === el) return;
    held = el;
    document.dispatchEvent(new Event("pointerlockchange"));
  };
  Object.defineProperty(Document.prototype, "pointerLockElement", { get: () => held, configurable: true });
  Element.prototype.requestPointerLock = function (this: Element) {
    return new Promise<void>((done) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        port1.close();
        set(this);
        done();
      };
      port2.postMessage(0);
    });
  } as typeof Element.prototype.requestPointerLock;
  Document.prototype.exitPointerLock = () => set(null);
  addEventListener("keydown", (e) => e.key === "Escape" && set(null), true);
};

type Options = { allowExternalRequests: boolean; access: Access; lite: boolean; draw: boolean; warp: number };
type Fixtures = { expectedErrors: RegExp[]; siteGuard: void };
// e2e pages composite in software ("flat"), which cuts Chrome CPU by a fifth in worlds and more on
// 2D pages. Specs under full screen canvas confetti run faster with test.use({ scene: "3d" }).
export type Scene = "flat" | "3d";
type WorkerOptions = { scene: Scene };

export const test = base.extend<Options & Fixtures, WorkerOptions>({
  scene: ["flat", { option: true, scope: "worker" }],
  launchOptions: [
    async ({ launchOptions, scene }, use, workerInfo) => {
      const flat = scene === "flat" && workerInfo.project.name === "e2e" && !process.env.GPU;
      await use(flat ? { ...launchOptions, args: [...(launchOptions.args ?? []), "--disable-gpu-compositing"] } : launchOptions);
    },
    { scope: "worker" },
  ],
  allowExternalRequests: [false, { option: true }],
  access: ["all", { option: true }],
  lite: [true, { option: true }],
  draw: [false, { option: true }],
  warp: [4, { option: true }],
  expectedErrors: async ({}, use) => {
    await use([]);
  },
  siteGuard: [
    async ({ context, baseURL, allowExternalRequests, expectedErrors, access, lite, draw, warp }, use, testInfo) => {
      const e2e = testInfo.project.name === "e2e";
      const key = keyOf(testInfo.project.name, testInfo.file, testInfo.titlePath.slice(1));
      testInfo.skip(e2e && !process.env.FULL && SLOW.has(key), "full tier only: run with FULL=1 or name the spec");
      const problems: string[] = [];
      const origin = new URL(baseURL!).origin;

      await context.addInitScript(installProbe);
      if (access === "all") await context.addInitScript(seedKeys, ALL_KEYS);
      if (access === "all") await context.addInitScript(seedLocks, ALL_LOCKS);
      if (access === "all") await context.addInitScript(seedFinds, ARCADE_FINDS);
      const k = e2e && !testInfo.tags.includes("@realtime") ? warp : 1;
      if (k !== 1) {
        await context.addInitScript(installWarp, k);
        const speed = async (page: Page) => {
          const cdp = await context.newCDPSession(page);
          await cdp.send("Animation.enable");
          await cdp.send("Animation.setPlaybackRate", { playbackRate: k });
        };
        context.on("page", (page) => void speed(page).catch((error: Error) => page.isClosed() || problems.push(`warp: ${error.message}`)));
      }
      if (lite && e2e) await context.addInitScript(installLite);
      if (e2e && !draw && !testInfo.tags.includes("@draw")) await context.addInitScript(installNoDraw);
      if (e2e) await context.addInitScript(fakePointerLock);
      await context.route("**/*", (route: Route) => {
        const url = new URL(route.request().url());
        if (url.origin === origin && url.pathname.startsWith(`${DEV_COUNTER_PATH}/`)) {
          const value = route.request().method() === "POST" ? HIGH_FIVES_AFTER : HIGH_FIVES_BEFORE;
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value }) });
        }
        if (url.origin === origin) return route.continue();
        if (url.hostname === "www.googletagmanager.com" || url.hostname.endsWith("google-analytics.com")) {
          return route.fulfill({ status: 200, contentType: "application/javascript", body: "" });
        }
        if (url.hostname === "abacus.jasoncameron.dev") {
          const value = url.pathname.startsWith("/hit/") ? HIGH_FIVES_AFTER : HIGH_FIVES_BEFORE;
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value }) });
        }
        if (allowExternalRequests) return route.continue();
        problems.push(`unexpected external request: ${url.href}`);
        return route.abort();
      });

      const watch = (page: Page) => {
        page.on("pageerror", (error) => problems.push(`pageerror on ${page.url()}: ${error.message}`));
        page.on("console", (message) => {
          if (message.type() === "error") problems.push(`console.error on ${page.url()}: ${message.text()}`);
        });
      };
      context.pages().forEach(watch);
      context.on("page", watch);

      await use();


      const unexpected = problems.filter((problem) => !expectedErrors.some((pattern) => pattern.test(problem)));
      expect(unexpected, "page errors, console errors or unexpected requests").toEqual([]);
      for (const pattern of expectedErrors) {
        expect(problems.some((problem) => pattern.test(problem)), `expected an error matching ${pattern}`).toBe(true);
      }
    },
    { auto: true },
  ],
});

export { expect };
