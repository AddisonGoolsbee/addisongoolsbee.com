import {
  assignDepths,
  classifyLayer,
  clip,
  humanize,
  layerLabel,
  showsBackface,
  union,
  type LayerFacts,
  type LayerKind,
  type Rect,
} from "./layers";
import type { Metrics } from "./spring";

export const OWN = "bs-own";

export type Prop = { rect: Rect; label: string };

export type Layer = {
  index: number;
  kind: LayerKind;
  z: number;
  label: string;
  rect: Rect;
  radius: string;
  images: { src: string; rect: Rect }[];
  props: Prop[];
  wire: { x: number; y: number } | null;
  stars: { x: number; y: number; r: number }[];
};

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

const transparent = (color: string) => color === "transparent" || /rgba\(.*,\s*0\)$/.test(color);

function paints(el: Element, cs: CSSStyleDeclaration) {
  if (el instanceof HTMLImageElement || el instanceof HTMLCanvasElement || el instanceof SVGSVGElement) return true;
  if (!transparent(cs.backgroundColor) || cs.backgroundImage !== "none") return true;
  for (const node of el.childNodes) if (node.nodeType === Node.TEXT_NODE && node.textContent!.trim()) return true;
  return false;
}

function collectPainted(el: Element, out: { el: Element; rect: Rect; cs: CSSStyleDeclaration }[]) {
  const cs = getComputedStyle(el);
  if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.02) return;
  if (paints(el, cs)) {
    const rect = rectOf(el);
    if (rect.w > 0 && rect.h > 0) out.push({ el, rect, cs });
    return;
  }
  for (const child of el.children) collectPainted(child, out);
}

function createsContext(cs: CSSStyleDeclaration) {
  return (
    (cs.position !== "static" && cs.zIndex !== "auto") ||
    cs.position === "fixed" ||
    cs.position === "sticky" ||
    cs.transform !== "none" ||
    Number(cs.opacity) < 1 ||
    cs.filter !== "none" ||
    cs.isolation === "isolate"
  );
}

function paintZ(el: Element): number {
  const cs = getComputedStyle(el);
  if (createsContext(cs)) return cs.zIndex === "auto" ? 0 : Number(cs.zIndex);
  const base = cs.position === "static" ? -1 : 0;
  let z = base;
  for (const child of el.children) z = Math.max(z, paintZ(child));
  return z;
}

function factsOf(el: Element, painted: Rect | null, pieces: number): LayerFacts {
  const img = el.querySelector("img");
  return {
    canvas: el instanceof HTMLCanvasElement,
    painted,
    pieces,
    images: el.querySelectorAll("img").length,
    buttons: el.querySelectorAll("button").length,
    testid: el.getAttribute("data-testid") ?? undefined,
    alt: img?.alt || undefined,
    card: !!(el.matches("[data-testid=blurb]") || el.querySelector("[data-testid=blurb]")),
  };
}

export function discoverLayers(sky: HTMLElement, metrics: Metrics): Layer[] {
  const { width, height, depth } = metrics;
  const children = [...sky.children];
  const found = children
    .map((el, index) => ({ el, index }))
    .filter(({ el }) => !el.classList.contains(OWN))
    .map(({ el, index }) => {
      const pieces: { el: Element; rect: Rect; cs: CSSStyleDeclaration }[] = [];
      collectPainted(el, pieces);
      const painted = union(pieces.map((p) => p.rect));
      const facts = factsOf(el, painted, pieces.length);
      const kind = classifyLayer(facts, width, height);
      return { el, index, pieces, painted, facts, kind, paintZ: paintZ(el) };
    });
  const depths = assignDepths(
    found.map((f) => ({ paintZ: f.paintZ, visible: f.kind !== "none" })),
    depth,
  );
  return found.map((f, i) => {
    const biggest = f.pieces.reduce<(typeof f.pieces)[number] | null>(
      (best, p) => (!best || p.rect.w * p.rect.h > best.rect.w * best.rect.h ? p : best),
      null,
    );
    const images = [...f.el.querySelectorAll("img")]
      .map((img) => ({ src: img.currentSrc || img.src, rect: rectOf(img) }))
      .filter((img) => img.rect.w > 0 && img.rect.h > 0);
    const props = [...f.el.querySelectorAll("canvas")]
      .map((canvas) => ({ rect: rectOf(canvas), label: humanize(canvas.getAttribute("data-testid") || "prop") }))
      .filter((p) => p.rect.w > 0 && p.rect.w * p.rect.h < width * height * 0.25);
    const button = [...f.el.querySelectorAll("button")].find((b) => /high\s*five/i.test(b.textContent || ""));
    const wire = button ? rectOf(button) : null;
    return {
      index: f.index,
      kind: f.kind,
      z: depths[i],
      label: layerLabel(f.kind, f.facts),
      rect: f.painted ? clip(f.painted, width, height) : { x: 0, y: 0, w: 0, h: 0 },
      radius: f.kind === "flat" && biggest ? radiusOf(biggest.el) : "0px",
      images: f.kind === "cutout" ? images : [],
      props: f.kind === "none" ? [] : props,
      wire: f.kind === "flat" && wire ? { x: wire.x + wire.w / 2, y: wire.y + wire.h / 2 } : null,
      stars:
        f.kind === "stars"
          ? f.pieces.map((p) => ({ x: p.rect.x + p.rect.w / 2, y: p.rect.y + p.rect.h / 2, r: Math.min(p.rect.w, p.rect.h) }))
          : [],
    };
  });
}

function radiusOf(el: Element) {
  let node: Element | null = el;
  while (node && node.parentElement) {
    const r = getComputedStyle(node).borderTopLeftRadius;
    if (r && r !== "0px") return r;
    node = node.parentElement;
    if (node.classList.contains("sky")) break;
  }
  return "0px";
}

export function depthRules(layers: Layer[]) {
  return layers
    .map(
      (l) =>
        `.bs-turning > :nth-child(${l.index + 1}) { translate: 0 0 calc(var(--bs-s, 0) * ${l.z}px); backface-visibility: ${
          showsBackface(l.kind) ? "visible" : "hidden"
        }; }`,
    )
    .join("\n");
}
