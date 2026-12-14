import { acquireStage, onTick, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import type { PortraitHandle, PortraitSwap } from "./bus";
import { loadFacets } from "./load";
import { createRenderer, type Renderer } from "./renderer";
import type { FacetSet } from "./sampler";
import { PortraitSim, type Ledge } from "./simulation";
import { sfx } from "../../engine/sound";

function seeded(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PULSE_STEP = 0.1;

export type PortraitMode = "particles" | "plain";

declare global {
  interface Window {
    __portrait?: { count(): number; spread(): number; modes(): number[] };
  }
}

export interface PortraitControllerOptions {
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  phone: boolean;
  onMode(mode: PortraitMode, pieces: number): void;
  onMotion(moving: boolean): void;
  onDrawn?(): void;
}

export interface PortraitController extends PortraitHandle {
  start(src: string): void;
  prepare(src: string): void;
  reveal(): Promise<void>;
  explode(): void;
  sync(src: string): void;
  attachImage(img: HTMLImageElement | undefined): void;
  redraw(): void;
  destroy(): void;
}

export function createPortraitController(o: PortraitControllerOptions): PortraitController {
  const { canvas, reducedMotion: calm } = o;
  const target = o.phone ? 2600 : 3600;
  const sim = new PortraitSim({
    portraitCap: target,
    looseCount: o.phone ? 60 : 150,
    random: seeded(Math.random() * 2 ** 32),
  });
  sim.calm = calm;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let mode: PortraitMode = "plain";
  let live = false;
  let pending: { src: string; facets: Promise<FacetSet | null> } | null = null;
  let renderer: Renderer | null = null;
  try {
    renderer = createRenderer(canvas, () => setMode("plain"));
  } catch (error) {
    console.warn("particle portrait unavailable", error);
  }
  let img: HTMLImageElement | null = null;
  let facets: FacetSet | null = null;
  let expected = "";
  let token = 0;
  let looseLaunched = false;
  let hasLedge = false;
  let trackUntil = 0;
  let active = 0;
  let staging: Promise<void> | null = null;
  let unstage = () => {};
  let gone = false;
  let dirty = true;
  let moving = false;
  let quality = 0;
  let qualityStart = 0;
  let windowStart = 0;
  let windowFrames = 0;
  let imgWaiters: (() => void)[] = [];

  const setMode = (m: PortraitMode) => {
    if (mode === m && m !== "particles") return;
    mode = m;
    o.onMode(m, m === "particles" ? sim.portraitCount : 0);
  };

  const imageReady = () => !!img && img.complete && img.naturalWidth > 0;
  const whenImageReady = () =>
    new Promise<void>((resolve) => {
      if (imageReady()) resolve();
      else imgWaiters.push(resolve);
    });
  const onImageLoad = () => {
    if (!imageReady()) return;
    const waiters = imgWaiters;
    imgWaiters = [];
    waiters.forEach((w) => w());
    wake(200);
  };

  const measure = (): boolean => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    let changed = false;
    if (w !== sim.viewW || h !== sim.viewH) {
      sim.setView(w, h);
      renderer?.resize(w, h, dpr);
      changed = true;
    }
    const parent = img?.offsetParent;
    if (img && facets && parent) {
      const pr = parent.getBoundingClientRect();
      const bw = img.offsetWidth;
      const bh = img.offsetHeight;
      const cw = Math.min(bw, bh / facets.aspect);
      const ch = cw * facets.aspect;
      changed =
        sim.setRect({ x: pr.left + img.offsetLeft + (bw - cw) / 2, y: pr.top + img.offsetTop + (bh - ch) / 2, w: cw, h: ch }) ||
        changed;
    }
    let ledge: Ledge | null = null;
    const blurb = document.querySelector(".blurb-container");
    if (blurb) {
      const r = blurb.getBoundingClientRect();
      if (r.width > 60 && r.height > 30) ledge = { y: r.top, x0: r.left + 8, x1: r.right - 8 };
    }
    hasLedge = ledge !== null;
    return sim.setLedge(ledge) || changed;
  };

  const launchLoose = () => {
    if (looseLaunched || !facets || mode !== "particles" || !hasLedge) return;
    looseLaunched = true;
    sim.launchLoose(facets, true);
    dirty = true;
  };

  const draw = () => {
    if (!renderer) {
      dirty = false;
      return;
    }
    if (sim.staticDirty) {
      renderer.setStatic(sim.staticData);
      sim.staticDirty = false;
    }
    sim.writeDyn();
    dirty = !renderer.draw(sim.dyn, sim.capacity, sim.looseStart);
    if (!dirty) o.onDrawn?.();
  };

  const checkQuality = (now: number) => {
    if (quality >= 2 || !qualityStart || now - qualityStart > 2200) return;
    if (!windowStart) {
      windowStart = now;
      windowFrames = 0;
      return;
    }
    windowFrames++;
    const span = now - windowStart;
    if (span < 1000) return;
    const avg = span / windowFrames;
    windowStart = now;
    windowFrames = 0;
    if (avg <= 24) return;
    quality++;
    if (quality === 1) sim.hideOddLoose = true;
    else {
      dpr = 1;
      renderer?.resize(sim.viewW, sim.viewH, dpr);
    }
    dirty = true;
  };

  const staged = () =>
    calm
      ? Promise.resolve()
      : (staging ??= acquireStage("portrait").then((stage) => {
          const { field, remove } = stage.particles(sim.capacity, { radius: 4, restitution: 0.25, friction: 0.3 });
          sim.attach(field);
          const offStep = stage.onStep((dt) => {
            active = sim.step(dt);
          });
          unstage = () => {
            offStep();
            remove();
            releaseStage("portrait");
          };
          if (gone) unstage();
        }));

  const frame = () => {
    if (!live) return false;
    const now = performance.now();
    if (now < trackUntil && measure()) dirty = true;
    launchLoose();
    if (active > 0 || dirty) draw();
    if (active > 0) checkQuality(now);
    if (moving !== sim.portraitActive > 0) {
      moving = sim.portraitActive > 0;
      o.onMotion(moving);
    }
    return active > 0 || dirty || now < trackUntil;
  };

  const markMoving = () => {
    if (calm || moving) return;
    moving = true;
    o.onMotion(true);
  };

  const wake = (ms: number) => {
    if (!live) return;
    trackUntil = Math.max(trackUntil, performance.now() + ms);
    dirty = true;
    wakeStage();
  };

  const load = (src: string) => (renderer && !renderer.lost ? loadFacets(src, target) : Promise.resolve(null));

  const prepare = (src: string) => {
    if (pending?.src !== src) pending = { src, facets: load(src) };
  };

  const explode = () => {
    if (calm || mode !== "particles") return;
    measure();
    sim.explode();
    sfx("face.fling");
    markMoving();
    wake(0);
  };

  const pulse = () => {
    if (calm || mode !== "particles") return;
    measure();
    sim.pulse(PULSE_STEP);
    markMoving();
    wake(0);
  };

  const beginSwap = (src: string): PortraitSwap => {
    expected = src;
    const my = ++token;
    const had = mode === "particles" && sim.portraitCount > 0;
    if (had && !calm) {
      measure();
      sim.scatter(sim.rect.x + sim.rect.w / 2, sim.rect.y + sim.rect.h / 2);
      sfx("face.scatter");
      markMoving();
      wake(0);
    }
    const prep = load(src);
    return {
      finish: async () => {
        const [f] = await Promise.all([prep, staged()]);
        if (my !== token) return;
        if (f && renderer && !renderer.lost) {
          facets = f;
          await whenImageReady();
          if (my !== token) return;
          measure();
          sim.assemble(f, { launch: !had, instant: calm });
          if (!calm && !qualityStart) qualityStart = performance.now();
          markMoving();
          setMode("particles");
          launchLoose();
          wake(0);
          return;
        }
        if (had || sim.portraitCount > 0) sim.release(calm);
        setMode("plain");
        wake(0);
      },
    };
  };

  const enter = async (src: string, prep: Promise<FacetSet | null>) => {
    live = true;
    expected = src;
    const my = token;
    const [f] = await Promise.all([prep, staged()]);
    if (my !== token || !f || !renderer || renderer.lost) return;
    facets = f;
    await whenImageReady();
    if (my !== token) return;
    measure();
    sim.assemble(f, { launch: false, instant: true });
    if (!calm) qualityStart = performance.now();
    draw();
    setMode("particles");
    launchLoose();
    wake(0);
  };

  const onPointerMove = (() => {
    let px = 0;
    let py = 0;
    let pt = 0;
    return (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const dt = e.timeStamp - pt;
      const dx = e.clientX - px;
      const dy = e.clientY - py;
      px = e.clientX;
      py = e.clientY;
      pt = e.timeStamp;
      if (dt <= 0 || dt > 120) return;
      if (sim.gust(px, py, (dx / dt) * 1000, (dy / dt) * 1000) > 0) wake(0);
    };
  })();

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    if ((e.target as Element | null)?.closest?.("a,button,input,textarea")) return;
    if (sim.puff(e.clientX, e.clientY) > 0) wake(0);
  };

  const onResize = () => wake(300);
  const onLayoutMotion = () => wake(1200);
  const onLayoutSettled = () => wake(100);
  const ro = new ResizeObserver(() => wake(200));
  ro.observe(canvas);

  window.addEventListener("resize", onResize);
  const offTick = onTick(frame);
  document.addEventListener("transitionrun", onLayoutMotion);
  document.addEventListener("animationstart", onLayoutMotion);
  document.addEventListener("transitionend", onLayoutSettled);
  document.addEventListener("animationend", onLayoutSettled);
  if (!calm) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
  }
  measure();
  const probe = {
    count: () => sim.portraitCount,
    spread: () => {
      let sum = 0;
      for (let i = 0; i < sim.portraitCount; i++) sum += Math.hypot(sim.x[i] - sim.homeX(i), sim.y[i] - sim.homeY(i));
      return sim.portraitCount ? sum / sim.portraitCount / (sim.rect.w || 1) : 0;
    },
    modes: () => {
      const m: number[] = Array(9).fill(0);
      for (let i = 0; i < sim.portraitCount; i++) m[sim.mode[i]]++;
      return m;
    },
  };
  if (import.meta.env.DEV) window.__portrait = probe;

  return {
    beginSwap,
    start(src) {
      if (!live) void enter(src, load(src));
    },
    prepare,
    async reveal() {
      if (live || !pending) return;
      const { src, facets: prep } = pending;
      pending = null;
      await enter(src, prep);
    },
    sync(src) {
      if (!live) prepare(src);
      else if (src !== expected) void beginSwap(src).finish();
    },
    attachImage(el) {
      if (img === el) return;
      if (img) {
        img.removeEventListener("load", onImageLoad);
        ro.unobserve(img);
      }
      img = el ?? null;
      if (!img) return;
      img.addEventListener("load", onImageLoad);
      ro.observe(img);
      onImageLoad();
    },
    nudge() {
      wake(300);
    },
    redraw() {
      wake(0);
    },
    explode,
    pulse,
    destroy() {
      token++;
      gone = true;
      offTick();
      unstage();
      ro.disconnect();
      img?.removeEventListener("load", onImageLoad);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("transitionrun", onLayoutMotion);
      document.removeEventListener("animationstart", onLayoutMotion);
      document.removeEventListener("transitionend", onLayoutSettled);
      document.removeEventListener("animationend", onLayoutSettled);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      renderer?.destroy();
      if (import.meta.env.DEV && window.__portrait === probe) delete window.__portrait;
    },
  };
}
