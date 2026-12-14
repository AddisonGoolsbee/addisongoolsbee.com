import { sfx } from "../../../../engine/sound";
import { palette, ramps } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { FONT } from "../hew/kit/cabinet";
import { darken, lighten, mix, poly, rounded, Shake, Shards, Spring, text, type Pt } from "../hew/kit/paint";
import { FRESH, H, PER_LEVEL, rocksFor, Snake, W, type Cell, type Dir } from "./rules";

const KEYS: Record<string, Dir> = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
const HUD = 34;

const mount: ArcadeMount = (root, host) => {
  const el = document.createElement("div");
  el.dataset.testid = "snake";
  el.className = "absolute inset-0 overflow-hidden select-none";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Snake");
  el.append(canvas);
  root.append(el);
  const ctx = canvas.getContext("2d")!;
  const calm = host.reducedMotion;

  let s = new Snake();
  let paused = false;
  let best = host.best();
  let w = 1;
  let h = 1;
  let u = 1;
  let dpr = 1;
  let raf = 0;
  let last = 0;
  let clock = 0;
  let since = 0;
  let flash = 0;
  let banner = "";
  let sub = "";
  let bannerT = 0;
  const shake = new Shake(calm);
  const shards = new Shards(0);
  const headPop = new Spring(1, 1, 520, 14);
  const heartPop = new Spring(1, 1, 400, 10);
  const overPop = new Spring(0, 0, 260, 15);
  const pops: { at: Cell; text: string; age: number; color: string; size: number }[] = [];
  const gulps: { d: number; gold: boolean }[] = [];
  const pipPop = new Spring(1, 1, 500, 12);

  const board = () => {
    const top = HUD * u;
    const cell = Math.floor(Math.min((w - 12 * u) / W, (h - top - 8 * u) / H) * 4) / 4;
    const bw = cell * W;
    const bh = cell * H;
    return { cell, x: (w - bw) / 2, y: top + (h - top - bh) / 2, bw, bh };
  };

  const centre = (c: Cell) => {
    const b = board();
    return [b.x + (c[0] + 0.5) * b.cell, b.y + (c[1] + 0.5) * b.cell] as const;
  };

  const restart = () => {
    s = new Snake();
    paused = false;
    overPop.target = 0;
    overPop.x = 0;
    shards.list = [];
    pops.length = 0;
    gulps.length = 0;
  };

  const handle = () => {
    for (const e of s.take()) {
      if (e.kind === "eat") {
        const [x, y] = centre(e.at);
        headPop.x = e.gold ? 1.6 : 1.4;
        pipPop.x = 1.5;
        gulps.push({ d: 0, gold: e.gold });
        shake.hit((e.gold ? 5 : 2) * u);
        shards.burst(x, y, e.gold ? 18 : 10, e.gold ? [palette.cream, palette.gold, palette.seafoam] : [palette.gold, palette.cream, palette.seafoam], 180 * u, 4 * u);
        pops.push({ at: e.at, text: `+${e.points}`, age: 0, color: e.gold ? palette.cream : palette.gold, size: 16 });
        if (!e.gold && e.streak > 1) pops.push({ at: [e.at[0], e.at[1] - 0.8], text: `streak ×${e.streak}`, age: -0.08, color: palette.seafoam, size: 13 + Math.min(4, e.streak) });
        sfx("arcade.pickup", { value: e.gold ? 5 : Math.min(5, e.streak - 1) });
      } else if (e.kind === "level") {
        banner = `Level ${e.level + 1}`;
        sub = rocksFor(e.level) > rocksFor(e.level - 1) ? "faster, more rocks" : "faster";
        bannerT = 1.8;
        sfx("arcade.level");
      } else if (e.kind === "crash") {
        const [x, y] = centre(e.at);
        shake.hit(9 * u);
        flash = calm ? 0 : 1;
        heartPop.x = 1.6;
        shards.burst(x, y, 12, [palette.berry, palette.starlight], 200 * u, 4 * u);
        if (e.lives > 0) sfx("arcade.hurt");
      } else if (e.kind === "over") {
        host.submit(e.score);
        best = Math.max(best, host.best());
        overPop.target = 1;
        since = 0;
        sfx("arcade.over");
      } else if (e.kind === "gold") sfx("arcade.hit", { value: 7 });
      else if (e.kind === "rock") {
        const [x, y] = centre(e.at);
        shards.burst(x, y, 5, [palette.dusk, palette.starlight], 80 * u, 3 * u);
      }
    }
  };

  const steer = (d: Dir) => {
    if (s.phase === "over") return;
    if (paused) resume();
    const was = s.phase;
    s.turn(d);
    if (was === "ready" && s.phase === "play") sfx("arcade.start");
    else sfx("arcade.move", { value: d });
  };

  const drawHeart = (x: number, y: number, r: number, full: boolean) => {
    const pts: [number, number][] = [
      [x, y + r * 0.95],
      [x - r, y - r * 0.05],
      [x - r * 0.75, y - r * 0.7],
      [x - r * 0.25, y - r * 0.75],
      [x, y - r * 0.35],
      [x + r * 0.25, y - r * 0.75],
      [x + r * 0.75, y - r * 0.7],
      [x + r, y - r * 0.05],
    ];
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.5 * u;
    ctx.strokeStyle = palette.ink;
    poly(ctx, pts, full ? palette.berry : darken(palette.dusk, 0.3));
    ctx.stroke();
  };

  const outline = (width: number) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = palette.ink;
    ctx.lineJoin = "round";
    ctx.stroke();
  };

  const drawBoard = () => {
    const b = board();
    const pad = 6 * u;
    rounded(ctx, b.x - pad, b.y - pad, b.bw + pad * 2, b.bh + pad * 2, 24 * u, palette.turquoise);
    ctx.fillStyle = mix(palette.turquoise, palette["turquoise-deep"], 0.45);
    const inset = Math.max(1, b.cell * 0.08);
    for (let y = 0; y < H; y++)
      for (let x = (y % 2); x < W; x += 2) {
        ctx.beginPath();
        ctx.roundRect(b.x + x * b.cell + inset, b.y + y * b.cell + inset, b.cell - inset * 2, b.cell - inset * 2, b.cell * 0.24);
        ctx.fill();
      }
    for (const r of s.rocks) {
      const [cx, cy] = centre(r);
      const k = b.cell * 0.46;
      const top: Pt = [cx - k * 0.1, cy - k];
      const pts: Pt[] = [[cx - k, cy + k * 0.6], [cx - k * 0.7, cy - k * 0.5], top, [cx + k * 0.8, cy - k * 0.6], [cx + k, cy + k * 0.5], [cx + k * 0.2, cy + k]];
      poly(ctx, pts, palette.dusk);
      poly(ctx, [[cx - k * 0.7, cy - k * 0.5], top, [cx + k * 0.15, cy - k * 0.05]], lighten(palette.dusk, 0.22));
      poly(ctx, [[cx + k * 0.15, cy - k * 0.05], [cx + k, cy + k * 0.5], [cx + k * 0.2, cy + k]], darken(palette.dusk, 0.25));
      poly(ctx, pts, "transparent");
      outline(2.5 * u);
    }
    const [fx, fy] = centre(s.fruit);
    const bob = calm ? 0 : Math.sin(clock * 5) * 0.06;
    const fresh = s.phase === "play" ? Math.max(0, 1 - s.age / FRESH) : 1;
    if (fresh > 0) {
      ctx.beginPath();
      ctx.arc(fx, fy, b.cell * 0.66, -Math.PI / 2, -Math.PI / 2 + fresh * Math.PI * 2);
      ctx.lineWidth = 3 * u;
      ctx.strokeStyle = palette.seafoam;
      ctx.lineCap = "round";
      ctx.stroke();
    }
    facetGem(fx, fy, b.cell * (0.46 + bob), ramps.gold[1], ramps.gold[2], ramps.gold[4]);
    if (s.gold) {
      const [gx, gy] = centre(s.gold);
      const blink = s.goldLeft < 1.6 && !calm && Math.floor(clock * 8) % 2 === 0;
      if (!blink) {
        facetGem(gx, gy, b.cell * 0.56, palette.cream, palette.moon, ramps.moon[2], clock * 0.8);
        ctx.beginPath();
        ctx.arc(gx, gy, b.cell * 0.78, -Math.PI / 2, -Math.PI / 2 + (s.goldLeft / 6) * Math.PI * 2);
        ctx.lineWidth = 3 * u;
        ctx.strokeStyle = palette.gold;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    }
  };

  const facetGem = (x: number, y: number, r: number, light: string, mid: string, dark: string, turn = 0) => {
    const pts: Pt[] = [];
    for (let i = 0; i < 6; i++) {
      const a = turn - Math.PI / 2 + (i / 6) * Math.PI * 2;
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    const c: Pt = [x - r * 0.12, y - r * 0.12];
    poly(ctx, pts, mid);
    poly(ctx, [pts[4], pts[5], pts[0], c], light);
    poly(ctx, [pts[1], pts[2], pts[3], c], dark);
    poly(ctx, pts, "transparent");
    outline(2.5 * u);
  };

  const trail = (): Pt[] => {
    const f = s.phase === "play" ? Math.min(1, s.acc / s.step) : 1;
    const n = s.body.length;
    const lerp = (a: Cell, c: Cell): Pt => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f];
    const pts: Pt[] = [s.phase === "play" && n > 1 ? lerp(s.body[1], s.body[0]) : [s.body[0][0], s.body[0][1]]];
    for (let i = 1; i < n; i++) pts.push([s.body[i][0], s.body[i][1]]);
    if (s.phase === "play" && s.prev.length === n) pts.push(lerp(s.prev[n - 1], s.body[n - 1]));
    return pts;
  };

  const along = (pts: Pt[], d: number): Pt => {
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (d <= len || i === pts.length - 1) {
        const t = len ? Math.min(1, d / len) : 0;
        return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
      }
      d -= len;
    }
    return pts[0];
  };

  const drawSnake = () => {
    const b = board();
    const hidden = s.phase === "stun" && !calm && Math.floor(clock * 10) % 2 === 0;
    if (hidden) return;
    const cells = trail();
    const px = (c: Pt): Pt => [b.x + (c[0] + 0.5) * b.cell, b.y + (c[1] + 0.5) * b.cell];
    const pts = cells.map(px);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const path = (dx = 0, dy = 0) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
    };
    const fat = b.cell * 0.78;
    path();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = fat + 5 * u;
    ctx.stroke();
    for (const g of gulps) {
      const [x, y] = px(along(cells, g.d));
      ctx.beginPath();
      ctx.arc(x, y, fat * 0.62 + 2.5 * u, 0, Math.PI * 2);
      ctx.fillStyle = palette.ink;
      ctx.fill();
    }
    path();
    ctx.strokeStyle = ramps.moon[2];
    ctx.lineWidth = fat;
    ctx.stroke();
    for (const g of gulps) {
      const [x, y] = px(along(cells, g.d));
      ctx.beginPath();
      ctx.arc(x, y, fat * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = g.gold ? palette.gold : ramps.moon[2];
      ctx.fill();
    }
    path(-fat * 0.12, -fat * 0.12);
    ctx.strokeStyle = palette.moon;
    ctx.lineWidth = fat * 0.42;
    ctx.stroke();
    const [hx, hy] = pts[0];
    const r = b.cell * 0.56 * headPop.x;
    const dx = [0, 1, 0, -1][s.dir];
    const dy = [-1, 0, 1, 0][s.dir];
    const head: Pt[] = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.atan2(dy, dx) + (i / 6) * Math.PI * 2;
      const k = i === 0 ? 1.12 : i === 3 ? 0.9 : 1;
      head.push([hx + Math.cos(a) * r * k, hy + Math.sin(a) * r * k]);
    }
    poly(ctx, head, palette.moon);
    poly(ctx, [head[3], head[4], head[5], [hx, hy]], palette.cream);
    poly(ctx, [head[0], head[1], head[2], [hx, hy]], ramps.moon[2]);
    poly(ctx, head, "transparent");
    outline(2.5 * u);
    for (const side of [-1, 1]) {
      const ex = hx + dx * r * 0.28 - dy * side * r * 0.42;
      const ey = hy + dy * r * 0.28 + dx * side * r * 0.42;
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = palette.ink;
      ctx.fill();
    }
  };

  const drawHud = () => {
    const y = HUD * u * 0.5;
    text(ctx, s.score.toLocaleString("en-US"), 14 * u, y, 22 * u, palette.starlight, "left", 700);
    for (let i = 0; i < 3; i++) {
      const pop = i === s.lives ? heartPop.x : 1;
      drawHeart(w / 2 + (i - 1) * 24 * u, y, 8.5 * u * pop, i < s.lives);
    }
    const got = s.eaten % PER_LEVEL;
    for (let i = 0; i < PER_LEVEL; i++) {
      const x = w - 14 * u - (PER_LEVEL - 1 - i) * 13 * u - 4 * u;
      const r = 4.5 * u * (i === got - 1 ? pipPop.x : 1);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = i < got ? palette.gold : palette["turquoise-deep"];
      ctx.fill();
      ctx.lineWidth = 2 * u;
      ctx.strokeStyle = palette.ink;
      ctx.stroke();
    }
    text(ctx, `Level ${s.level + 1}`, w - 14 * u - PER_LEVEL * 13 * u - 4 * u, y, 16 * u, palette.seafoam, "right", 600);
  };

  const panel = (lines: [string, number, string][], pop = 1) => {
    const cw = Math.min(w * 0.8, 420 * u);
    const ch = lines.reduce((a, [, size]) => a + size * 1.45 * u, 0) + 36 * u;
    ctx.save();
    ctx.translate(w / 2, h / 2 + HUD * u * 0.3);
    ctx.scale(pop, pop);
    rounded(ctx, -cw / 2 - 3 * u, -ch / 2 - 3 * u, cw + 6 * u, ch + 6 * u, 24 * u, palette.ink);
    rounded(ctx, -cw / 2, -ch / 2, cw, ch, 22 * u, palette.moonlit);
    let y = -ch / 2 + 18 * u;
    for (const [str, size, color] of lines) {
      const lh = size * 1.45 * u;
      text(ctx, str, 0, y + lh / 2, size * u, color, "center", size >= 20 ? 600 : 500);
      y += lh;
    }
    ctx.restore();
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (!paused) {
      clock += dt;
      since += dt;
      s.advance(dt);
      handle();
      shake.step(dt);
      shards.step(dt);
      headPop.step(dt);
      pipPop.step(dt);
      for (const g of gulps) g.d += dt * 16;
      while (gulps.length && gulps[0].d > s.body.length) gulps.shift();
      heartPop.step(dt);
      overPop.step(dt);
      flash = Math.max(0, flash - dt * 3);
      bannerT = Math.max(0, bannerT - dt);
      for (const p of pops) p.age += dt;
      while (pops.length && pops[0].age > 0.9) pops.shift();
    }
    paint();
    sync();
  };

  const paint = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = palette.space;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(shake.x, shake.y);
    drawBoard();
    drawSnake();
    shards.draw(ctx);
    for (const p of pops) {
      const [x, y] = centre(p.at);
      ctx.globalAlpha = Math.max(0, 1 - p.age / 0.9);
      if (p.age < 0) continue;
      const rise = 1 - (1 - Math.min(1, p.age / 0.5)) ** 3;
      text(ctx, p.text, x, y - rise * 30 * u - 10 * u, p.size * u * (1 + 0.3 * Math.max(0, 1 - p.age / 0.15)), p.color, "center", 700);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    drawHud();
    if (flash > 0) {
      ctx.globalAlpha = flash * 0.35;
      ctx.fillStyle = palette.berry;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (bannerT > 0 && s.phase !== "over") {
      ctx.globalAlpha = Math.min(1, bannerT * 2);
      text(ctx, banner, w / 2, h * 0.3, 34 * u, palette.gold, "center", 600);
      text(ctx, sub, w / 2, h * 0.3 + 26 * u, 15 * u, palette.cream, "center", 500);
      ctx.globalAlpha = 1;
    }
    if (s.phase === "ready")
      panel([
        ["Snake", 34, palette.turquoise],
        ["Eat fast to build a streak", 15, palette.muted],
        ...(best > 0 ? [[`Best ${best.toLocaleString("en-US")}`, 16, palette["gold-deep"]] as [string, number, string]] : []),
      ]);
    else if (s.phase === "wait") text(ctx, "Pick a direction", w / 2, h * 0.88, 18 * u, palette.cream, "center", 600);
    if (paused) panel([["Paused", 30, palette.turquoise]]);
    if (s.phase === "over")
      panel(
        [
          ["Game over", 30, palette.berry],
          [s.score.toLocaleString("en-US"), 40, palette.ink],
          [`Level ${s.level + 1} · length ${s.body.length}`, 14, palette.muted],
          [s.score >= best && s.score > 0 ? "New best!" : `Best ${best.toLocaleString("en-US")}`, 16, palette.turquoise],
          ["Space to play again", 14, palette.muted],
        ],
        overPop.x,
      );
  };

  let synced: Record<string, string> = {};
  const sync = () => {
    const data: Record<string, string> = {
      state: paused ? "paused" : s.phase,
      score: String(s.score),
      lives: String(s.lives),
      level: String(s.level),
      length: String(s.body.length),
      dir: String(s.dir),
      head: s.head.join(","),
      fruit: s.fruit.join(","),
      gold: s.gold ? s.gold.join(",") : "",
      rocks: s.rocks.map((c) => c.join(",")).join(";"),
      body: s.body.map((c) => c.join(",")).join(";"),
    };
    for (const [k, v] of Object.entries(data)) if (synced[k] !== v) el.dataset[k] = v;
    synced = data;
  };

  const resize = () => {
    w = Math.max(1, root.clientWidth);
    h = Math.max(1, root.clientHeight);
    u = Math.min(w / 600, h / 450);
    dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.font = `600 12px ${FONT}`;
    paint();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  const pause = () => {
    paused = true;
    host.legend(true);
    sync();
  };

  const resume = () => {
    paused = false;
    host.legend(false);
  };

  const busy = () => s.phase === "play" || s.phase === "stun" || s.phase === "wait";

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || paused || !busy()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pause();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const d = KEYS[e.code];
    if (d !== undefined) {
      e.preventDefault();
      if (s.phase === "over") return;
      steer(d);
      return;
    }
    if ((e.code === "Space" || e.code === "Enter" || e.code === "KeyZ") && !e.repeat) {
      e.preventDefault();
      if (s.phase === "over" && since > 0.6) restart();
      else if (paused) resume();
    }
  };

  let touch: { id: number; x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (s.phase === "over" && since > 0.6) restart();
    else if (paused) resume();
  };
  const onMove = (e: PointerEvent) => {
    if (!touch || touch.id !== e.pointerId) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    if (Math.hypot(dx, dy) < 18) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (touch?.id === e.pointerId) touch = null;
  };
  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      if (busy() && !paused) pause();
      return;
    }
    last = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  };

  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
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
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
    el.remove();
  };
};

export default mount;
