import { sfx } from "../../../../engine/sound";
import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { FONT } from "../hew/kit/cabinet";
import { darken, gem, lighten, poly, rounded, Shake, Shards, Spring, text, type Ctx } from "../hew/kit/paint";
import { H, Snake, W, type Cell, type Dir } from "./rules";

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
  let bannerT = 0;
  const shake = new Shake(calm);
  const shards = new Shards(0);
  const headPop = new Spring(1, 1, 520, 14);
  const heartPop = new Spring(1, 1, 400, 10);
  const overPop = new Spring(0, 0, 260, 15);
  const pops: { at: Cell; text: string; age: number; color: string }[] = [];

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
  };

  const handle = () => {
    for (const e of s.take()) {
      if (e.kind === "eat") {
        const [x, y] = centre(e.at);
        headPop.x = 1.45;
        shards.burst(x, y, e.gold ? 16 : 8, e.gold ? [palette.cream, palette.gold, palette.berry] : [palette.gold, palette.cream], 160 * u, 4 * u);
        pops.push({ at: e.at, text: `+${e.points}`, age: 0, color: e.gold ? palette.cream : palette.gold });
        sfx("arcade.pickup", { value: e.gold ? 5 : Math.min(5, s.level) });
      } else if (e.kind === "level") {
        banner = `Level ${e.level + 1}`;
        bannerT = 1.6;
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
    rounded(ctx, b.x - 4 * u, b.y - 4 * u, b.bw + 8 * u, b.bh + 8 * u, 14 * u, palette.ink);
    rounded(ctx, b.x, b.y, b.bw, b.bh, 10 * u, palette.night);
    ctx.fillStyle = darken(palette.dusk, 0.45);
    for (let y = 0; y < H; y++) for (let x = (y % 2); x < W; x += 2) ctx.fillRect(b.x + x * b.cell, b.y + y * b.cell, b.cell, b.cell);
    for (const r of s.rocks) {
      const [cx, cy] = centre(r);
      const k = b.cell * 0.46;
      const pts: [number, number][] = [
        [cx - k, cy + k * 0.6],
        [cx - k * 0.7, cy - k * 0.5],
        [cx - k * 0.1, cy - k],
        [cx + k * 0.8, cy - k * 0.6],
        [cx + k, cy + k * 0.5],
        [cx + k * 0.2, cy + k],
      ];
      poly(ctx, pts, palette.dusk);
      outline(2 * u);
      poly(ctx, [[cx - k * 0.7, cy - k * 0.5], [cx - k * 0.1, cy - k], [cx + k * 0.2, cy - k * 0.1]], lighten(palette.dusk, 0.2));
    }
    const bob = calm ? 0 : Math.sin(clock * 5) * 0.08;
    const [fx, fy] = centre(s.fruit);
    gem(ctx, fx, fy, b.cell * (0.42 + bob), palette.gold, 6, Math.PI / 6);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
      ctx.lineTo(fx + Math.cos(a) * b.cell * (0.42 + bob), fy + Math.sin(a) * b.cell * (0.42 + bob));
    }
    ctx.closePath();
    outline(2 * u);
    if (s.gold) {
      const [gx, gy] = centre(s.gold);
      const blink = s.goldLeft < 1.6 && !calm && Math.floor(clock * 8) % 2 === 0;
      if (!blink) {
        gem(ctx, gx, gy, b.cell * 0.55, palette.cream, 8, clock);
        ctx.beginPath();
        ctx.arc(gx, gy, b.cell * 0.72, -Math.PI / 2, -Math.PI / 2 + (s.goldLeft / 6) * Math.PI * 2);
        ctx.lineWidth = 2.5 * u;
        ctx.strokeStyle = palette.gold;
        ctx.stroke();
      }
    }
  };

  const drawSnake = () => {
    const b = board();
    const f = s.phase === "play" ? Math.min(1, s.acc / s.step) : 1;
    const hidden = (s.phase === "stun" || s.phase === "wait") && !calm && Math.floor(clock * 10) % 2 === 0;
    if (hidden) return;
    const pos = s.body.map((c, i) => {
      const from = s.prev[i] ?? c;
      return [from[0] + (c[0] - from[0]) * f, from[1] + (c[1] - from[1]) * f] as const;
    });
    const px = (c: readonly [number, number]) => [b.x + (c[0] + 0.5) * b.cell, b.y + (c[1] + 0.5) * b.cell] as const;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const path = () => {
      ctx.beginPath();
      pos.forEach((c, i) => {
        const [x, y] = px(c);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
    };
    path();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = b.cell * 0.82 + 5 * u;
    ctx.stroke();
    path();
    ctx.strokeStyle = palette["lagoon-deep"];
    ctx.lineWidth = b.cell * 0.82;
    ctx.stroke();
    path();
    ctx.strokeStyle = palette.lagoon;
    ctx.lineWidth = b.cell * 0.42;
    ctx.stroke();
    const [hx, hy] = px(pos[0]);
    const r = b.cell * 0.52 * headPop.x;
    ctx.beginPath();
    ctx.arc(hx, hy, r, 0, Math.PI * 2);
    ctx.fillStyle = palette.seafoam;
    ctx.fill();
    outline(2.5 * u);
    const dx = [0, 1, 0, -1][s.dir];
    const dy = [-1, 0, 1, 0][s.dir];
    for (const side of [-1, 1]) {
      const ex = hx + dx * r * 0.3 - dy * side * r * 0.42;
      const ey = hy + dy * r * 0.3 + dx * side * r * 0.42;
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = palette.cream;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + dx * r * 0.08, ey + dy * r * 0.08, r * 0.12, 0, Math.PI * 2);
      ctx.fillStyle = palette.ink;
      ctx.fill();
    }
  };

  const drawHud = () => {
    text(ctx, s.score.toLocaleString("en-US"), 14 * u, HUD * u * 0.5, 22 * u, palette.cream, "left", 700);
    for (let i = 0; i < 3; i++) {
      const pop = i === s.lives ? heartPop.x : 1;
      drawHeart(w / 2 + (i - 1) * 24 * u, HUD * u * 0.5, 8.5 * u * pop, i < s.lives);
    }
    text(ctx, `Level ${s.level + 1}`, w - 14 * u, HUD * u * 0.5, 16 * u, palette.seafoam, "right", 600);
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
      text(ctx, p.text, x, y - p.age * 40 * u - 10 * u, 15 * u, p.color, "center", 700);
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
      text(ctx, "faster", w / 2, h * 0.3 + 26 * u, 15 * u, palette.cream, "center", 500);
      ctx.globalAlpha = 1;
    }
    if (s.phase === "ready")
      panel([
        ["Snake", 34, palette.turquoise],
        [best > 0 ? `Best ${best.toLocaleString("en-US")}` : "Three hearts", 16, palette["gold-deep"]],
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
