import { lineBoxes, occurrenceKeys, visibleFraction, wordSpans, type Box, type PieceKind, type Point, type Poly } from "./layout";

export interface Found {
  key: string;
  kind: PieceKind;
  box: Box;
  radius: number;
  tile: Tile | null;
  control: HTMLElement | null;
  make(): HTMLElement;
}

export type Tile = "paper" | "teal" | "night";

export const TILES: Record<Tile, { className: string; grow: [number, number] }> = {
  paper: { className: "-inset-x-1 -inset-y-0.5 rounded-[5px] paper", grow: [5, 2] },
  teal: { className: "-inset-1.5 rounded-xl bg-turquoise", grow: [8, 8] },
  night: { className: "-inset-x-2 -inset-y-1 rounded-xl bg-night/90 ring-1 ring-starlight/15", grow: [10, 4] },
};

export interface Scan {
  card: Box;
  found: Found[];
  originals: HTMLElement[];
}

const TEXT_PROPS = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant-numeric",
  "letter-spacing",
  "text-transform",
  "color",
];
const DECO_PROPS = [
  "text-decoration-line",
  "text-decoration-color",
  "text-decoration-style",
  "text-decoration-thickness",
  "text-underline-offset",
];

const toBox = (r: DOMRect): Box => ({ left: r.left, top: r.top, width: r.width, height: r.height });

const alpha = (color: string) => {
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (!m) return 1;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length > 3 ? parseFloat(parts[3]) : 1;
};

const shown = (el: Element) => {
  const s = getComputedStyle(el);
  return s.display !== "none" && parseFloat(s.opacity) > 0.01;
};

const paints = (el: Element) => {
  const s = getComputedStyle(el);
  return alpha(s.backgroundColor) > 0 || s.backgroundImage !== "none";
};

function visibleText(node: Text, stop: Element) {
  if (!node.data.trim()) return false;
  const parent = node.parentElement;
  if (!parent || alpha(getComputedStyle(parent).color) <= 0) return false;
  for (let el: Element | null = parent; el && el !== stop; el = el.parentElement) if (!shown(el)) return false;
  return true;
}

function hasVisibleText(el: Element) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (visibleText(n as Text, el)) return true;
  return false;
}

const isSolid = (el: Element) =>
  el.tagName === "BUTTON" || (!hasVisibleText(el) && (el.matches("svg, img") || !!el.querySelector("svg, img") || paints(el)));

function copy(from: CSSStyleDeclaration, to: CSSStyleDeclaration, props: string[]) {
  for (const p of props) to.setProperty(p, from.getPropertyValue(p));
}

function decoration(el: Element, stop: Element) {
  for (let e: Element | null = el; e && e !== stop; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (s.textDecorationLine !== "none") return s;
  }
  return null;
}

function wordClone(text: string, parent: Element, surface: Element, box: Box) {
  const el = document.createElement("span");
  el.textContent = text;
  copy(getComputedStyle(parent), el.style, TEXT_PROPS);
  const deco = decoration(parent, surface);
  if (deco) copy(deco, el.style, DECO_PROPS);
  Object.assign(el.style, { position: "relative", display: "block", whiteSpace: "pre", lineHeight: `${box.height}px` });
  return el;
}

function scrub(el: Element) {
  for (const e of [el, ...el.querySelectorAll("*")]) {
    e.removeAttribute("id");
    e.removeAttribute("data-testid");
    e.removeAttribute("tabindex");
  }
}

function solidClone(source: HTMLElement, box: Box) {
  const el = source.cloneNode(true) as HTMLElement;
  scrub(el);
  copy(getComputedStyle(source), el.style, TEXT_PROPS);
  Object.assign(el.style, {
    position: "absolute",
    left: "0",
    top: "0",
    margin: "0",
    width: `${box.width}px`,
    height: `${box.height}px`,
    transform: "none",
    animation: "none",
    transition: "none",
  });
  return el;
}

function cardClone(card: HTMLElement, box: Box) {
  const s = getComputedStyle(card);
  const layers = [...card.children].map((surface) => {
    const r = surface.getBoundingClientRect();
    const ss = getComputedStyle(surface);
    return {
      left: `${r.left - box.left}px`,
      top: `${r.top - box.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      backgroundColor: ss.backgroundColor,
      backgroundImage: ss.backgroundImage,
    };
  });
  return () => {
    const el = document.createElement("div");
    Object.assign(el.style, { position: "absolute", inset: "0", borderRadius: s.borderRadius, overflow: "hidden" });
    for (const layer of layers) {
      const div = document.createElement("div");
      Object.assign(div.style, { position: "absolute", ...layer });
      el.append(div);
    }
    return el;
  };
}

const radiusOf = (el: Element, box: Box) => {
  const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  return Math.min(r, box.width / 2 - 0.5, box.height / 2 - 0.5);
};

interface Raw {
  name: string;
  kind: PieceKind;
  box: Box;
  radius: number;
  tile: Tile | null;
  control: HTMLElement | null;
  make(): HTMLElement;
}

const CONTROL = "a, button";

function words(node: Text, surface: Element, clip: Box, out: Raw[]) {
  if (!visibleText(node, surface)) return;
  const parent = node.parentElement!;
  const range = document.createRange();
  for (const span of wordSpans(node.data)) {
    range.setStart(node, span.start);
    range.setEnd(node, span.end);
    const [box] = lineBoxes([...range.getClientRects()].map(toBox));
    if (!box || visibleFraction(box, clip) < 0.5) continue;
    out.push({
      name: `w:${span.text}`,
      kind: "word",
      box,
      radius: Math.min(5, box.height / 3),
      tile: "paper",
      control: parent.closest<HTMLElement>(CONTROL),
      make: () => wordClone(span.text, parent, surface, box),
    });
  }
}

function walk(node: Node, surface: Element, clip: Box, out: Raw[]) {
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      words(child as Text, surface, clip, out);
      continue;
    }
    if (!(child instanceof HTMLElement) || !shown(child)) continue;
    if (!isSolid(child)) {
      walk(child, surface, clip, out);
      continue;
    }
    const box = toBox(child.getBoundingClientRect());
    if (visibleFraction(box, clip) < 0.5) continue;
    out.push({
      name: `s:${child.tagName}:${(child.textContent ?? "").trim().slice(0, 24)}`,
      kind: "solid",
      box,
      radius: radiusOf(child, box),
      tile: child.tagName === "BUTTON" ? null : child.querySelector("svg, img") ? "teal" : "paper",
      control: child.closest<HTMLElement>(CONTROL),
      make: () => solidClone(child, box),
    });
  }
}

function top(el: HTMLElement, name: string): Raw {
  const box = toBox(el.getBoundingClientRect());
  return { name, kind: "top", box, radius: Math.min(8, box.height / 3), tile: "night", control: el.closest<HTMLElement>(CONTROL), make: () => solidClone(el, box) };
}

export function scanPage(): Scan | null {
  const card = document.querySelector<HTMLElement>('[data-testid="blurb"]');
  const logo = document.querySelector<HTMLElement>('img[alt="logo"]')?.parentElement;
  if (!card || !logo) return null;
  const nav = [...document.querySelectorAll<HTMLElement>(".navbarButton")].filter(
    (b) => getComputedStyle(b).display !== "none" && alpha(getComputedStyle(b).color) > 0,
  );
  const cardBox = toBox(card.getBoundingClientRect());
  const raw: Raw[] = [
    top(logo, "t:logo"),
    ...nav.map((b) => top(b, `t:${b.textContent}`)),
    {
      name: "card",
      kind: "card",
      box: cardBox,
      radius: radiusOf(card, cardBox),
      tile: null,
      control: null,
      make: cardClone(card, cardBox),
    },
  ];
  for (const surface of card.children) {
    const clip = toBox(surface.getBoundingClientRect());
    walk(surface, surface, clip, raw);
  }
  const keys = occurrenceKeys(raw.map((r) => r.name));
  return {
    card: cardBox,
    found: raw.map((r, i) => ({ key: keys[i], kind: r.kind, box: r.box, radius: r.radius, tile: r.tile, control: r.control, make: r.make })),
    originals: [card, logo, ...nav],
  };
}

export function frame(found: Found) {
  const { width, height } = found.box;
  const wrap = shell(width, height, width / 2, height / 2);
  if (found.tile) {
    const tile = document.createElement("div");
    tile.dataset.tile = "";
    tile.className = `absolute ${TILES[found.tile].className} shadow-[0_4px_10px_-3px_rgba(0,0,0,.6)] opacity-0 transition-opacity duration-300`;
    wrap.append(tile);
  }
  const inner = found.make();
  inner.style.pointerEvents = "none";
  wrap.append(inner);
  return wrap;
}

function shell(width: number, height: number, ox: number, oy: number) {
  const wrap = document.createElement("div");
  Object.assign(wrap.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: `${width}px`,
    height: `${height}px`,
    transformOrigin: `${ox}px ${oy}px`,
    willChange: "transform",
  });
  return wrap;
}

export function shardFrame(card: Found, poly: Poly, origin: Point, shade: number) {
  const { width, height } = card.box;
  const wrap = shell(width, height, origin[0], origin[1]);
  const points = poly.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ");
  wrap.style.clipPath = `polygon(${points})`;
  const inner = card.make();
  const tint = document.createElement("div");
  Object.assign(tint.style, {
    position: "absolute",
    inset: "0",
    background: shade > 0 ? `rgba(255, 255, 255, ${shade})` : `rgba(26, 33, 56, ${-shade})`,
  });
  const edge = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  edge.setAttribute("width", String(width));
  edge.setAttribute("height", String(height));
  edge.style.position = "absolute";
  edge.style.inset = "0";
  const outline = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  outline.setAttribute("points", poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
  outline.setAttribute("fill", "none");
  outline.setAttribute("stroke", "rgba(255, 255, 255, 0.75)");
  outline.setAttribute("stroke-width", "2.5");
  edge.append(outline);
  tint.dataset.tile = "";
  edge.dataset.tile = "";
  for (const el of [inner, tint, edge]) el.style.pointerEvents = "none";
  wrap.append(inner, tint, edge);
  return wrap;
}

export const transformAt = (x: number, y: number, ox: number, oy: number, angle: number, scale = 1) =>
  `translate3d(${x - ox}px, ${y - oy}px, 0) rotate(${angle}rad) scale(${scale})`;

export function hide(els: HTMLElement[]) {
  const had = els.map((el) => el.hasAttribute("style"));
  for (const el of els) {
    el.style.setProperty("transition", "none", "important");
    el.style.setProperty("visibility", "hidden", "important");
  }
  return () => {
    for (const el of els) el.style.removeProperty("visibility");
    void document.body.offsetWidth;
    els.forEach((el, i) => {
      el.style.removeProperty("transition");
      if (!had[i] && !el.getAttribute("style")) el.removeAttribute("style");
    });
  };
}

export function overlay() {
  const root = document.createElement("div");
  root.dataset.collapse = "scene";
  root.setAttribute("aria-hidden", "true");
  root.className = "fixed inset-0 overflow-hidden pointer-events-none z-[2400] select-none";
  const layer = document.createElement("div");
  layer.className = "absolute inset-0";
  root.append(layer);
  document.body.append(root);
  return { root, layer };
}
