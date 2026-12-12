import type { Handle, Layer, MBody, Stage } from "../../engine/physics2d";
import type { Box } from "./layout";

const COLUMNS = 28;
const SOLID = { isStatic: true, friction: 0.7, frictionStatic: 0.9, restitution: 0.1 };
const HITS: Layer[] = ["piece", "card"];

type Point = { x: number; y: number };

const pouch = () =>
  document.querySelector('[data-testid="pocket"]')?.shadowRoot?.querySelector<HTMLElement>('[data-testid="pocket-pouch"]') ?? null;

function outline(img: HTMLImageElement) {
  const box = img.getBoundingClientRect();
  const aspect = img.naturalHeight / img.naturalWidth;
  const w = Math.min(box.width, box.height / aspect);
  const h = w * aspect;
  const left = box.left + (box.width - w) / 2;
  const top = box.top + (box.height - h) / 2;
  const cols = COLUMNS;
  const rows = Math.round(cols * aspect * 2);
  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, cols, rows);
  const alpha = ctx.getImageData(0, 0, cols, rows).data;
  const tops: (Point | null)[] = [];
  for (let c = 0; c < cols; c++) {
    let row = 0;
    while (row < rows && alpha[(row * cols + c) * 4 + 3] < 128) row++;
    tops.push(row < rows ? { x: left + ((c + 0.5) * w) / cols, y: top + (row / rows) * h } : null);
  }
  return { tops, bottom: Math.min(top + h, innerHeight) };
}

const clear = (verts: Point[], card: Box) =>
  verts.every((v) => v.x <= card.left) || verts.every((v) => v.x >= card.left + card.width) || verts.every((v) => v.y >= card.top + card.height);

export function createFurniture(stage: Stage, owner: string, card: Box) {
  const { Bodies, Body, Vertices } = stage.matter;
  let handles: Handle[] = [];
  let bag: { el: HTMLElement; body: MBody; at: Point } | null = null;

  const solid = (verts: Point[]) => {
    const c = Vertices.centre(verts);
    const body = Bodies.fromVertices(c.x, c.y, [verts], SOLID);
    handles.push(stage.add(body, { owner, layer: "button", collides: HITS }));
  };

  const centre = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.min(r.width, r.height) / 2 };
  };

  const build = () => {
    const corner = document.querySelector<HTMLElement>('[data-testid="backstage-corner"]');
    if (corner) {
      const r = corner.getBoundingClientRect();
      solid([
        { x: r.right, y: r.bottom },
        { x: r.right - r.width, y: r.bottom },
        { x: r.right, y: r.bottom - r.height },
      ]);
    }
    const el = pouch();
    if (el) {
      const at = centre(el);
      const body = Bodies.circle(at.x, at.y, at.r - 4, SOLID);
      handles.push(stage.add(body, { owner, layer: "button", collides: HITS }));
      bag = { el, body, at };
    }
    const img = document.querySelector<HTMLImageElement>("img[data-portrait]");
    if (!img?.naturalWidth) return;
    const { tops, bottom } = outline(img);
    for (let i = 0; i + 1 < tops.length; i++) {
      const a = tops[i];
      const b = tops[i + 1];
      if (!a || !b || bottom - Math.min(a.y, b.y) < 2) continue;
      const verts = [a, b, { x: b.x, y: bottom }, { x: a.x, y: bottom }];
      if (clear(verts, card)) solid(verts);
    }
  };

  const remove = () => {
    for (const h of handles) stage.remove(h);
    handles = [];
    bag = null;
  };

  build();
  return {
    follow() {
      if (!bag) return;
      const at = centre(bag.el);
      if (Math.hypot(at.x - bag.at.x, at.y - bag.at.y) < 1) return;
      bag.at = at;
      Body.setPosition(bag.body, at);
    },
    rebuild() {
      remove();
      build();
    },
    remove,
  };
}
