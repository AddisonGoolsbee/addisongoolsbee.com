export function matrix(q: number[], w: number, h: number) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const k = (dx1 * dy3 - dx3 * dy1) / det;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + k * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + k * y3;
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map((n) => +n.toFixed(9)).join(",")})`;
}

const PINNED = { position: "fixed", inset: "0", zIndex: "1", transformOrigin: "0 0", pointerEvents: "none", willChange: "transform" } as const;

export function pin(el: HTMLElement, on: boolean) {
  for (const [k, v] of Object.entries(PINNED)) el.style.setProperty(k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), on ? v : null);
  if (!on) el.style.removeProperty("transform");
}

export function hide(el: HTMLElement, hidden: boolean) {
  el.style.visibility = hidden ? "hidden" : "";
  el.toggleAttribute("inert", hidden);
}

const OUTSIDE =
  "body > :not(#root):not(script):not(style):not([data-testid=pocket]):not([data-testid=sound-corner]):not([data-testid=handoff-overlay]):not([data-flat-keep]):not(:has([data-flat-follow])):not(:has([data-testid=projects-home])):not(:has([data-testid=lightbox]))";

export function outside() {
  const style = document.createElement("style");
  style.dataset.snapshotSkip = "";
  document.head.append(style);
  return {
    fade: () => (style.textContent = `${OUTSIDE} { opacity: 0 !important; transition: opacity 150ms linear !important; pointer-events: none !important; }`),
    hide: () => (style.textContent = `${OUTSIDE} { visibility: hidden !important; }`),
    remove: () => style.remove(),
  };
}

export const followers = () => Array.from(document.querySelectorAll<HTMLElement>("body > :not(#root) [data-flat-follow]"));

export function spot(el: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let e: Element | null = el; e instanceof HTMLElement; e = e.offsetParent) {
    x += e.offsetLeft;
    y += e.offsetTop;
  }
  return [x, y];
}

export function follow(page: HTMLElement) {
  const style = document.createElement("style");
  style.dataset.snapshotSkip = "";
  style.textContent = "[data-flat-follow][data-flat-hidden] { visibility: hidden !important; }";
  document.head.append(style);
  const sync = () => {
    const t = page.style.transform;
    const on = !!t && t !== "none";
    for (const el of followers()) {
      const [x, y] = spot(el);
      el.style.transform = on ? t : "";
      el.style.transformOrigin = on ? `${-x}px ${-y}px` : "";
      el.style.opacity = page.style.opacity;
      el.toggleAttribute("data-flat-hidden", page.style.visibility === "hidden");
      el.inert = page.inert;
    }
  };
  const watch = new MutationObserver(sync);
  watch.observe(page, { attributes: true, attributeFilter: ["style", "inert"] });
  watch.observe(document.body, { childList: true });
  sync();
  return () => {
    watch.disconnect();
    style.remove();
    for (const el of followers()) {
      for (const p of ["transform", "transform-origin", "opacity"]) el.style.removeProperty(p);
      el.removeAttribute("data-flat-hidden");
      el.inert = false;
    }
  };
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
export const frame = () => new Promise<number>((done) => requestAnimationFrame(done));

export async function rooted(find: () => HTMLElement | null) {
  for (;;) {
    const root = find();
    if (root?.querySelector("[data-testid=blurb]")) return root;
    await wait(50);
  }
}

export async function settled(root: HTMLElement) {
  for (;;) {
    await document.fonts.ready;
    const pictures = Array.from(root.querySelectorAll("img")).every((img) => img.complete);
    const moving = root.getAnimations({ subtree: true }).some((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity));
    if (pictures && !moving) return;
    await wait(100);
  }
}
