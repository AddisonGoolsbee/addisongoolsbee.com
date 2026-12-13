import { sfx } from "../../../../engine/sound";
import { palette, ramps } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { BLOWN, FLAG, Field, HIDDEN, LIVES, OPEN, SIZES, type FieldEvent, type SizeId } from "./rules";

type Mode = "menu" | "play" | "over" | "won";
type Ctx = CanvasRenderingContext2D;

const FONT = "Fredoka, Nunito, ui-rounded, sans-serif";
const HOLD = 0.35;
const NUMBER = ["", palette.turquoise, palette["plum-deep"], palette.berry, palette.ink, palette["gold-deep"], palette["lagoon-deep"], palette.muted, palette.dusk];
const bestKey = (id: SizeId) => `arcade:minesweeper:best:${id}`;
const readBest = (id: SizeId) => Number(localStorage.getItem(bestKey(id))) || 0;

const backOut = (k: number) => {
  const c = 1.9;
  const t = k - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
};

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  s: number;
  color: string;
  life: number;
}

const mount: ArcadeMount = (root, host) => {
  const el = document.createElement("div");
  el.dataset.testid = "minesweeper";
  el.className = "absolute inset-0 overflow-hidden select-none";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Minesweeper");
  el.append(canvas);
  root.append(el);
  const ctx = canvas.getContext("2d")!;
  const calm = host.reducedMotion;
  const touch = host.touch;

  let w = 1;
  let h = 1;
  let u = 1;
  let dpr = 1;
  let mode: Mode = "menu";
  let paused = false;
  let sel = 1;
  let field = new Field(SIZES[sel]);
  let cursor = { x: 4, y: 4 };
  let showCursor = false;
  let flagMode = false;
  let clock = 0;
  let since = 0;
  let shake = 0;
  let flash = 0;
  let fresh = false;
  let best = 0;
  let openAt = new Float32Array(field.w * field.h);
  let flagAt = new Float32Array(field.w * field.h);
  const bits: Bit[] = [];
  let raf = 0;
  let last = 0;
  let frames = 0;
  let press: { id: number; cell: number; x: number; y: number; t: number; used: boolean } | null = null;

  const font = (size: number, weight = 600) => `${weight} ${Math.round(size)}px ${FONT}`;
  const text = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 600) => {
    ctx.font = font(size, weight);
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  };
  const rr = (x: number, y: number, rw: number, rh: number, r: number, fill: string) => {
    ctx.beginPath();
    ctx.roundRect(x, y, rw, rh, r);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const ring = (x: number, y: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x + 1.5, y + 1.5, rw - 3, rh - 3, Math.max(0, r - 1.5));
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 3;
    ctx.stroke();
  };
  const path = (pts: [number, number][]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };

  const flagBtn = () => {
    const s = Math.max(40, 48 * u);
    return { x: w - s - 8 * u, y: h - s - 8 * u, s };
  };

  const layout = () => {
    const top = 44 * u;
    const pad = 6 * u;
    const right = touch ? flagBtn().s + 16 * u : 12 * u;
    const aw = w - 12 * u - right - pad * 2;
    const ah = h - top - 10 * u - pad * 2;
    const cell = Math.floor(Math.min(aw / field.w, ah / field.h));
    const bw = cell * field.w;
    const bh = cell * field.h;
    const x = 12 * u + pad + (aw - bw) / 2;
    const y = top + pad + (ah - bh) / 2;
    return { x, y, cell, bw, bh, pad, top };
  };

  const cards = () => {
    const cw = Math.min(170 * u, (w - 48 * u) / 3);
    const ch = 104 * u;
    const gap = 12 * u;
    const x0 = w / 2 - (cw * 3 + gap * 2) / 2;
    return SIZES.map((s, i) => ({ s, i, x: x0 + i * (cw + gap), y: h * 0.4, w: cw, h: ch }));
  };

  const cardButtons = () => {
    const bw = 110 * u;
    const bh = 34 * u;
    const y = h / 2 + 62 * u;
    return [
      { id: "again", x: w / 2 - bw - 6 * u, y, w: bw, h: bh },
      { id: "boards", x: w / 2 + 6 * u, y, w: bw, h: bh },
    ];
  };

  const begin = (i: number) => {
    sel = i;
    field = new Field(SIZES[sel]);
    openAt = new Float32Array(field.w * field.h).fill(-1);
    flagAt = new Float32Array(field.w * field.h).fill(-1);
    cursor = { x: Math.floor(field.w / 2), y: Math.floor(field.h / 2) };
    best = readBest(field.size.id);
    mode = "play";
    paused = false;
    fresh = false;
    flagMode = false;
    since = 0;
    bits.length = 0;
    sfx("arcade.start");
  };

  const toMenu = () => {
    mode = "menu";
    paused = false;
    since = 0;
    sfx("arcade.move");
  };

  const burst = (n: number, x: number, y: number, colors: string[], power: number) => {
    if (calm) return;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = power * (0.4 + Math.random() * 0.8);
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, s: (4 + Math.random() * 5) * u, color: colors[k % colors.length], life: 1.2 + Math.random() * 0.6 });
    }
  };

  const handle = (events: FieldEvent[]) => {
    const L = layout();
    for (const e of events) {
      if (e.kind === "open") {
        const fx = e.from % field.w;
        const fy = Math.floor(e.from / field.w);
        for (const i of e.cells) {
          const d = Math.hypot((i % field.w) - fx, Math.floor(i / field.w) - fy);
          openAt[i] = clock + (calm ? 0 : Math.min(0.6, d * 0.022));
        }
        sfx(e.cells.length > 6 ? "arcade.pickup" : "arcade.hit", { value: Math.min(5, Math.floor(e.cells.length / 8)) });
      } else if (e.kind === "flag") {
        flagAt[e.cell] = clock;
        sfx("arcade.move", { value: e.on ? 2 : -2 });
      } else if (e.kind === "wrong") {
        sfx("arcade.wrong");
        if (!calm) shake = Math.max(shake, 3 * u);
      } else if (e.kind === "hurt") {
        flagAt[e.cell] = clock;
        sfx("arcade.hurt");
        if (!calm) {
          shake = 10 * u;
          flash = 1;
        }
        const x = L.x + ((e.cell % field.w) + 0.5) * L.cell;
        const y = L.y + (Math.floor(e.cell / field.w) + 0.5) * L.cell;
        burst(12, x, y, [palette.berry, palette.ink, palette.gold], 220 * u);
      } else if (e.kind === "over") {
        mode = "over";
        since = 0;
        sfx("arcade.over");
      } else if (e.kind === "won") {
        mode = "won";
        since = 0;
        const prev = readBest(field.size.id);
        fresh = !prev || e.score < prev;
        if (fresh) localStorage.setItem(bestKey(field.size.id), String(e.score));
        best = readBest(field.size.id);
        host.submit(e.score);
        sfx(fresh ? "arcade.level" : "arcade.win");
        if (fresh) setTimeout(() => sfx("arcade.win"), 200);
        burst(70, L.x + L.bw / 2, L.y + L.bh / 2, [palette.gold, palette.lagoon, palette.cream, palette.berry, palette.seafoam], 420 * u);
      }
    }
  };

  const act = (i: number) => {
    field.act(i);
    handle(field.take());
  };
  const flag = (i: number) => {
    field.flag(i);
    handle(field.take());
  };

  const cellAt = (px: number, py: number) => {
    const L = layout();
    const cx = Math.floor((px - L.x) / L.cell);
    const cy = Math.floor((py - L.y) / L.cell);
    if (cx < 0 || cy < 0 || cx >= field.w || cy >= field.h) return -1;
    return cy * field.w + cx;
  };

  const pause = () => {
    if (mode !== "play" || !field.inProgress || paused) return;
    paused = true;
    since = 0;
    sfx("arcade.move");
  };
  const resume = () => {
    paused = false;
    last = 0;
  };

  const restartReady = () => since > 0.4;

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || mode !== "play" || !field.inProgress || paused) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pause();
  };

  const MOVE: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    KeyA: [-1, 0],
    ArrowRight: [1, 0],
    KeyD: [1, 0],
    ArrowUp: [0, -1],
    KeyW: [0, -1],
    ArrowDown: [0, 1],
    KeyS: [0, 1],
  };
  const PRIMARY = new Set(["Space", "KeyZ", "Enter"]);

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.code === "Escape") return;
    const move = MOVE[e.code];
    if (e.repeat && !move) return;
    if (paused) {
      e.preventDefault();
      return resume();
    }
    if (mode === "menu") {
      if (move) {
        e.preventDefault();
        sel = (sel + (move[0] || move[1]) + SIZES.length) % SIZES.length;
        sfx("arcade.move");
      } else if (PRIMARY.has(e.code)) {
        e.preventDefault();
        begin(sel);
      }
      return;
    }
    if (mode === "over" || mode === "won") {
      if (!restartReady()) return;
      if (PRIMARY.has(e.code) || e.code === "KeyR") {
        e.preventDefault();
        begin(sel);
      } else if (e.code === "KeyX") {
        e.preventDefault();
        toMenu();
      }
      return;
    }
    if (move) {
      e.preventDefault();
      cursor = { x: Math.max(0, Math.min(field.w - 1, cursor.x + move[0])), y: Math.max(0, Math.min(field.h - 1, cursor.y + move[1])) };
      showCursor = true;
      sfx("arcade.move", { value: 1 });
    } else if (PRIMARY.has(e.code)) {
      e.preventDefault();
      showCursor = true;
      act(cursor.y * field.w + cursor.x);
    } else if (e.code === "KeyX") {
      e.preventDefault();
      showCursor = true;
      flag(cursor.y * field.w + cursor.x);
    }
  };

  const local = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return [((e.clientX - box.left) * w) / box.width, ((e.clientY - box.top) * h) / box.height];
  };
  const inside = (x: number, y: number, r: { x: number; y: number; w: number; h: number }) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;

  const onMove = (e: PointerEvent) => {
    const [x, y] = local(e);
    if (press && Math.hypot(x - press.x, y - press.y) > 12 * Math.max(1, u)) press.cell = -1;
    if (mode !== "play" || e.pointerType !== "mouse") return;
    const i = cellAt(x, y);
    if (i < 0) return;
    cursor = { x: i % field.w, y: Math.floor(i / field.w) };
    showCursor = true;
  };

  const onDown = (e: PointerEvent) => {
    e.preventDefault();
    const [x, y] = local(e);
    if (paused) return resume();
    if (mode === "menu") {
      const hit = cards().find((c) => inside(x, y, c));
      if (hit) begin(hit.i);
      return;
    }
    if (mode === "over" || mode === "won") {
      if (!restartReady()) return;
      const b = cardButtons().find((c) => inside(x, y, c));
      if (b?.id === "boards") toMenu();
      else if (b) begin(sel);
      return;
    }
    if (touch || e.pointerType !== "mouse") {
      const fb = flagBtn();
      if (inside(x, y, { x: fb.x, y: fb.y, w: fb.s, h: fb.s })) {
        flagMode = !flagMode;
        sfx("arcade.move", { value: flagMode ? 3 : -3 });
        return;
      }
    }
    const i = cellAt(x, y);
    if (i < 0) return;
    cursor = { x: i % field.w, y: Math.floor(i / field.w) };
    if (e.pointerType === "mouse") {
      if (e.button === 2) flag(i);
      else if (e.button === 0) act(i);
      return;
    }
    showCursor = false;
    press = { id: e.pointerId, cell: i, x, y, t: clock, used: false };
  };

  const onUp = (e: PointerEvent) => {
    if (!press || press.id !== e.pointerId) return;
    const p = press;
    press = null;
    if (p.used || p.cell < 0 || mode !== "play") return;
    if (flagMode) flag(p.cell);
    else act(p.cell);
  };

  const noMenu = (e: Event) => e.preventDefault();

  const drawHeart = (x: number, y: number, s: number, full: boolean) => {
    path([
      [x, y + s * 0.95],
      [x - s, y - s * 0.05],
      [x - s * 0.75, y - s * 0.65],
      [x - s * 0.25, y - s * 0.7],
      [x, y - s * 0.35],
      [x + s * 0.25, y - s * 0.7],
      [x + s * 0.75, y - s * 0.65],
      [x + s, y - s * 0.05],
    ]);
    ctx.fillStyle = full ? palette.berry : palette.night;
    ctx.fill();
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, 2.5 * u);
    ctx.strokeStyle = full ? palette.ink : palette.dusk;
    ctx.stroke();
    if (full) {
      path([
        [x - s * 0.7, y - s * 0.5],
        [x - s * 0.3, y - s * 0.55],
        [x - s * 0.55, y - s * 0.15],
      ]);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = palette.cream;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  };

  const drawFlag = (cx: number, cy: number, s: number, tilt: number) => {
    ctx.save();
    ctx.translate(cx, cy + s * 0.42);
    ctx.rotate(tilt);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(2, s * 0.12);
    ctx.beginPath();
    ctx.moveTo(-s * 0.18, 0);
    ctx.lineTo(-s * 0.18, -s * 0.82);
    ctx.stroke();
    path([
      [-s * 0.18, -s * 0.84],
      [s * 0.42, -s * 0.6],
      [-s * 0.18, -s * 0.34],
    ]);
    ctx.fillStyle = palette.gold;
    ctx.fill();
    ctx.lineWidth = Math.max(2, s * 0.09);
    ctx.stroke();
    ctx.restore();
  };

  const drawMine = (cx: number, cy: number, s: number, dim: boolean) => {
    const pts: [number, number][] = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + 0.2;
      const r = k % 2 ? s * 0.26 : s * 0.4;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    path(pts);
    ctx.fillStyle = dim ? palette.dusk : palette.ink;
    ctx.fill();
    path([
      [cx - s * 0.16, cy - s * 0.18],
      [cx - s * 0.02, cy - s * 0.2],
      [cx - s * 0.14, cy - s * 0.04],
    ]);
    ctx.fillStyle = palette.cream;
    ctx.fill();
  };

  const drawBoard = () => {
    const L = layout();
    const c = L.cell;
    const g = Math.max(1, c * 0.07);
    const line = Math.max(2, c * 0.08);
    rr(L.x - L.pad, L.y - L.pad, L.bw + L.pad * 2, L.bh + L.pad * 2, Math.min(16 * u, c * 0.8), palette.turquoise);
    rr(L.x - g / 2, L.y - g / 2, L.bw + g, L.bh + g, Math.min(10 * u, c * 0.5), palette["turquoise-deep"]);
    const over = mode === "over";
    for (let y = 0; y < field.h; y++)
      for (let x = 0; x < field.w; x++) {
        const i = y * field.w + x;
        const s = field.state[i];
        const px = L.x + x * c + g / 2;
        const py = L.y + y * c + g / 2;
        const cs = c - g;
        const at = openAt[i];
        if (s === OPEN && at >= 0 && clock < at) {
          drawHidden(px, py, cs, line, false);
          continue;
        }
        if (s === OPEN) {
          const k = Math.min(1, (clock - at) / 0.28);
          const sc = calm ? 1 : 0.55 + 0.45 * backOut(k);
          ctx.save();
          ctx.translate(px + cs / 2, py + cs / 2);
          ctx.scale(sc, sc);
          rr(-cs / 2, -cs / 2, cs, cs, cs * 0.18, field.count[i] ? palette["moonlit-lo"] : palette.moonlit);
          if (field.count[i]) text(String(field.count[i]), 0, cs * 0.04, cs * 0.68, NUMBER[field.count[i]], "center", 700);
          ctx.restore();
          continue;
        }
        if (s === BLOWN) {
          rr(px, py, cs, cs, cs * 0.18, palette.berry);
          drawMine(px + cs / 2, py + cs / 2, cs, false);
          continue;
        }
        const hot = showCursor && mode === "play" && cursor.x === x && cursor.y === y;
        drawHidden(px, py, cs, line, hot);
        if (s === FLAG) {
          const t = clock - flagAt[i];
          const tilt = calm || flagAt[i] < 0 ? 0 : Math.sin(t * 22) * Math.exp(-t * 6) * 0.5;
          drawFlag(px + cs / 2, py + cs / 2, cs, tilt);
        } else if (over && field.mine[i]) drawMine(px + cs / 2, py + cs / 2, cs, true);
      }
    if (showCursor && mode === "play" && !paused) {
      const px = L.x + cursor.x * c;
      const py = L.y + cursor.y * c;
      ring(px - 1, py - 1, c + 2, c + 2, c * 0.22);
    }
  };

  const drawHidden = (px: number, py: number, cs: number, line: number, hot: boolean) => {
    const inset = line / 2;
    const x0 = px + inset;
    const y0 = py + inset;
    const s = cs - line;
    path([
      [x0, y0],
      [x0 + s, y0],
      [x0, y0 + s],
    ]);
    ctx.fillStyle = hot ? palette.seafoam : palette.lagoon;
    ctx.fill();
    path([
      [x0 + s, y0],
      [x0 + s, y0 + s],
      [x0, y0 + s],
    ]);
    ctx.fillStyle = hot ? ramps.teal[1] : palette["lagoon-deep"];
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x0, y0, s, s, s * 0.14);
    ctx.lineJoin = "round";
    ctx.lineWidth = line;
    ctx.strokeStyle = palette.ink;
    ctx.stroke();
  };

  const drawHud = () => {
    const y = 24 * u;
    for (let k = 0; k < LIVES; k++) drawHeart(24 * u + k * 30 * u, y, 11 * u, k < field.lives);
    text(`${Math.floor(field.time + field.penalty)} s`, w / 2, y, 24 * u, palette.starlight, "center", 600);
    if (field.penalty) text(`+${field.penalty}`, w / 2 + 48 * u, y + 1 * u, 14 * u, palette.berry, "left", 700);
    const left = field.mines - field.flags;
    text(String(left), w - 16 * u, y, 22 * u, palette.starlight, "right", 600);
    drawFlag(w - 16 * u - ctx.measureText(String(left)).width - 16 * u, y - 2 * u, 22 * u, 0);
    if (touch) {
      const b = flagBtn();
      ctx.beginPath();
      ctx.arc(b.x + b.s / 2, b.y + b.s / 2, b.s / 2 - 1.5, 0, Math.PI * 2);
      ctx.fillStyle = flagMode ? palette.gold : palette.moonlit;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.ink;
      ctx.stroke();
      drawFlag(b.x + b.s / 2 + 2, b.y + b.s / 2 - 2, b.s * 0.55, 0);
    }
  };

  const controls = (y: number, color: string, size = 13) => {
    const lines = touch
      ? ["Tap a square to open it · tap a number to clear around it", "Hold a square, or switch on the flag button, to flag"]
      : ["Click open · Right click flag · Click a number to clear around it", "Arrows or WASD move · Space or Z open · X flag · Esc pause"];
    lines.forEach((l, k) => text(l, w / 2, y + k * (size + 7) * u, size * u, color, "center", 500));
  };

  const drawMenu = () => {
    text("Minesweeper", w / 2, h * 0.12, 40 * u, palette.moonlit, "center", 600);
    text("Clear every safe square. Numbers count the mines next door.", w / 2, h * 0.12 + 36 * u, 15 * u, palette.starlight, "center", 500);
    text(`Three hearts a board. A mine costs one and ${10} seconds.`, w / 2, h * 0.12 + 58 * u, 13 * u, palette.seafoam, "center", 500);
    for (const c of cards()) {
      const on = c.i === sel;
      const lift = on && !calm ? -3 * u : 0;
      rr(c.x, c.y + lift, c.w, c.h, 16 * u, palette.moonlit);
      rr(c.x, c.y + lift, c.w, 8 * u, 4 * u, on ? palette.berry : palette.turquoise);
      if (on) ring(c.x, c.y + lift, c.w, c.h, 16 * u);
      text(c.s.label, c.x + c.w / 2, c.y + lift + 30 * u, 22 * u, palette.ink, "center", 600);
      text(`${c.s.w} × ${c.s.h} · ${c.s.mines} mines`, c.x + c.w / 2, c.y + lift + 56 * u, 12 * u, palette.muted, "center", 600);
      const b = readBest(c.s.id);
      text(b ? `Best ${b} s` : "No best yet", c.x + c.w / 2, c.y + lift + 80 * u, 14 * u, b ? palette.turquoise : palette.muted, "center", 700);
    }
    text(touch ? "Tap a board to start" : "← → pick a board · Space or click to start", w / 2, h * 0.4 + 128 * u, 14 * u, palette.gold, "center", 600);
    controls(h * 0.86, palette.starlight);
  };

  const drawCard = () => {
    const k = Math.min(1, since / 0.45);
    const sc = calm ? 1 : Math.max(0.01, backOut(k));
    const cw = Math.min(320 * u, w - 32 * u);
    const ch = 200 * u;
    ctx.fillStyle = "rgba(5,7,15,0.5)";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(sc, sc);
    rr(-cw / 2, -ch / 2, cw, ch, 24 * u, palette.moonlit);
    const won = mode === "won";
    rr(-cw / 2, -ch / 2, cw, 10 * u, 5 * u, won ? palette.turquoise : palette.berry);
    text(won ? "Cleared!" : "Out of hearts", 0, -ch / 2 + 36 * u, 24 * u, won ? palette.turquoise : palette.berry, "center", 600);
    if (won) {
      text(`${field.score} s`, 0, -6 * u, 46 * u, palette.ink, "center", 600);
      text(fresh ? "New best!" : `Best ${best} s`, 0, 30 * u, 15 * u, fresh ? palette["gold-deep"] : palette.muted, "center", 700);
    } else {
      let open = 0;
      for (const s of field.state) if (s === OPEN) open++;
      const pct = Math.floor((100 * open) / (field.w * field.h - field.mines));
      text(`${pct}% cleared`, 0, -6 * u, 36 * u, palette.ink, "center", 600);
      text(best ? `Best ${best} s` : "No best yet", 0, 30 * u, 15 * u, palette.muted, "center", 700);
    }
    ctx.restore();
    if (sc < 0.95) return;
    for (const b of cardButtons()) {
      const again = b.id === "again";
      rr(b.x, b.y, b.w, b.h, b.h / 2, again ? palette.gold : palette.turquoise);
      if (again) {
        ctx.beginPath();
        ctx.roundRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3, b.h / 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = palette.ink;
        ctx.stroke();
      }
      text(again ? (touch ? "Again" : "Again · Space") : touch ? "Boards" : "Boards · X", b.x + b.w / 2, b.y + b.h / 2, 13 * u, again ? palette.ink : palette.moonlit, "center", 600);
    }
  };

  const drawPause = () => {
    ctx.fillStyle = "rgba(5,7,15,0.72)";
    ctx.fillRect(0, 0, w, h);
    text("Paused", w / 2, h * 0.36, 40 * u, palette.moonlit, "center", 600);
    controls(h * 0.52, palette.starlight, 14);
    text(touch ? "Tap to carry on" : "Any key or click to carry on · Esc again to leave", w / 2, h * 0.7, 14 * u, palette.gold, "center", 600);
  };

  const drawBits = (dt: number) => {
    for (let k = bits.length - 1; k >= 0; k--) {
      const b = bits[k];
      b.life -= dt;
      if (b.life <= 0) {
        bits.splice(k, 1);
        continue;
      }
      b.vy += 900 * u * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.r);
      ctx.globalAlpha = Math.min(1, b.life * 2);
      path([
        [0, -b.s],
        [b.s * 0.9, b.s * 0.6],
        [-b.s * 0.9, b.s * 0.6],
      ]);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };

  const sync = () => {
    const L = layout();
    const data: Record<string, string> = {
      grid: `${Math.round(L.x)},${Math.round(L.y)},${L.cell}`,
      state: paused ? "paused" : mode,
      size: SIZES[sel].id,
      lives: String(field.lives),
      time: String(Math.floor(field.time + field.penalty)),
      cursor: `${cursor.x},${cursor.y}`,
      board: field.board(),
      mines: String(field.mines),
      flagMode: String(flagMode),
      best: String(readBest(SIZES[sel].id) || ""),
      frame: String(frames),
    };
    for (const [k, v] of Object.entries(data)) if (el.dataset[k] !== v) el.dataset[k] = v;
  };

  const paint = (dt: number) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = palette.space;
    ctx.fillRect(0, 0, w, h);
    if (mode === "menu") {
      drawMenu();
      return;
    }
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
    drawBoard();
    ctx.restore();
    drawHud();
    drawBits(dt);
    if (flash > 0.01) {
      ctx.globalAlpha = flash * 0.35;
      ctx.fillStyle = palette.berry;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (mode === "over" || mode === "won") drawCard();
    if (paused) drawPause();
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    frames++;
    if (!paused) {
      clock += dt;
      since += dt;
      if (mode === "play") field.advance(dt);
      shake *= Math.exp(-dt * 12);
      flash *= Math.exp(-dt * 6);
      if (press && !press.used && press.cell >= 0 && clock - press.t >= HOLD && mode === "play") {
        press.used = true;
        flag(press.cell);
      }
    }
    paint(paused ? 0 : dt);
    sync();
  };

  const resize = () => {
    w = Math.max(1, root.clientWidth);
    h = Math.max(1, root.clientHeight);
    u = Math.min(w / 600, h / 450);
    dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    paint(0);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  const onVisibility = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (document.hidden) {
      pause();
      return;
    }
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("contextmenu", noMenu);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("keydown", onEscape, true);
  window.addEventListener("keydown", onKey);
  document.addEventListener("visibilitychange", onVisibility);
  resize();
  sync();
  onVisibility();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    el.removeEventListener("pointerdown", onDown);
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("contextmenu", noMenu);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
    el.remove();
  };
};

export default mount;
