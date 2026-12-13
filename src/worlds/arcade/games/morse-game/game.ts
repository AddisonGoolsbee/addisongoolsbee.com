import { sfx } from "../../../../engine/sound";
import { palette } from "../../../../palette";
import type { ArcadeMount } from "../../types";
import { gem, poly, rounded, Shake, Shards, Spring, text } from "../hew/kit/paint";
import { CODE, LIVES, Morse, type Mark } from "./rules";

const MARK_KEYS: Record<string, Mark> = { KeyZ: ".", KeyX: "-" };

const mount: ArcadeMount = (root, host) => {
  const el = document.createElement("div");
  el.dataset.testid = "morse-game";
  el.className = "absolute inset-0 overflow-hidden select-none";
  el.style.touchAction = "none";
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 h-full w-full";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Letters sailing toward a lighthouse");
  el.append(canvas);
  root.append(el);
  const ctx = canvas.getContext("2d")!;
  const calm = host.reducedMotion;

  let m = new Morse();
  let paused = false;
  let best = host.best();
  let bestBefore = best;
  let w = 1;
  let h = 1;
  let u = 1;
  let dpr = 1;
  let raf = 0;
  let last = 0;
  let clock = 0;
  let since = 0;
  let hurt = 0;
  let beam = 0;
  let banner = "";
  let bannerT = 0;
  let spaceAt = -1;
  const shake = new Shake(calm);
  const shards = new Shards(500);
  const heartPop = new Spring(1, 1, 400, 10);
  const overPop = new Spring(0, 0, 260, 15);
  const scorePop = new Spring(1, 1, 500, 14);
  const hints = new Map<string, Spring>();
  const pressed = { ".": 0, "-": 0 };

  const sea = () => h * 0.6;
  const house = () => ({ x: w * 0.1, base: sea(), top: sea() - h * 0.36, half: w * 0.045 });
  const laneX = (x: number) => w * 0.19 + x * w * 0.74;
  const buttons = () => {
    const r = Math.min(w, h) * 0.1;
    return { r, y: h - r * 1.25, dot: w * 0.14, dash: w * 0.86 };
  };

  const hintAlpha = (ch: string) => {
    let s = hints.get(ch);
    if (!s) {
      s = new Spring(1, 1, 120, 14);
      hints.set(ch, s);
    }
    s.target = m.hint(ch);
    return Math.max(0, Math.min(1, s.x));
  };

  const restart = () => {
    m = new Morse();
    bestBefore = best;
    overPop.target = 0;
    overPop.x = 0;
    shards.list = [];
    hints.clear();
    banner = "";
    bannerT = 0;
  };

  const handle = () => {
    for (const e of m.take()) {
      if (e.kind === "mark") sfx("arcade.move", { value: e.mark === "." ? 2 : -2 });
      else if (e.kind === "right") {
        shards.burst(laneX(e.x), sea() - 30 * u, 10, [palette.gold, palette.cream, palette.go], 220 * u, 5 * u, 120 * u);
        scorePop.x = 1.4;
        beam = 1;
        sfx("arcade.pickup", { value: Math.min(5, Math.floor(e.combo / 3)) });
      } else if (e.kind === "wrong") {
        shake.hit(5 * u);
        sfx("arcade.wrong");
      } else if (e.kind === "hurt") {
        shake.hit(9 * u);
        hurt = calm ? 0 : 1;
        heartPop.x = 1.7;
        const hs = house();
        shards.burst(hs.x, hs.base - 20 * u, 12, [palette.berry, palette.starlight], 240 * u, 5 * u, 140 * u);
        sfx("arcade.hurt");
      } else if (e.kind === "wave") {
        banner = e.letters.split("").join(" ");
        bannerT = 2.2;
        if (m.wave > 0) sfx("arcade.level");
      } else if (e.kind === "over") {
        host.submit(e.score);
        best = Math.max(best, host.best());
        overPop.target = 1;
        since = 0;
        sfx("arcade.over");
      }
    }
  };

  const drawCode = (code: string, cx: number, cy: number, size: number, color: string, alpha = 1) => {
    if (alpha <= 0.01) return;
    const dot = size * 0.5;
    const dash = size * 1.5;
    const gap = size * 0.45;
    const total = [...code].reduce((a, c) => a + (c === "." ? dot : dash), 0) + gap * Math.max(0, code.length - 1);
    let x = cx - total / 2;
    ctx.globalAlpha = alpha;
    for (const c of code) {
      const len = c === "." ? dot : dash;
      rounded(ctx, x, cy - dot / 2, len, dot, dot / 2, color);
      x += len + gap;
    }
    ctx.globalAlpha = 1;
  };

  const drawWorld = () => {
    ctx.fillStyle = palette.space;
    ctx.fillRect(0, 0, w, h);
    const s = sea();
    ctx.fillStyle = palette.night;
    ctx.fillRect(0, s, w, h - s);
    for (let i = 0; i < 4; i++) {
      const y = s + (h - s) * (0.12 + i * 0.2);
      const off = calm ? 0 : Math.sin(clock * 0.8 + i) * 10 * u;
      for (let x = -40 * u + off + (i % 2) * 30 * u; x < w; x += 90 * u) rounded(ctx, x, y, 36 * u, 3 * u, 1.5 * u, palette.dusk);
    }
    const hs = house();
    if (beam > 0) {
      ctx.globalAlpha = beam * 0.22;
      poly(ctx, [[hs.x, hs.top - 6 * u], [w, hs.top - 70 * u], [w, hs.top + 50 * u]], palette.gold);
      ctx.globalAlpha = 1;
    }
    ctx.lineJoin = "round";
    ctx.lineWidth = 3 * u;
    ctx.strokeStyle = palette.ink;
    const tower: [number, number][] = [[hs.x - hs.half, hs.base], [hs.x - hs.half * 0.62, hs.top], [hs.x + hs.half * 0.62, hs.top], [hs.x + hs.half, hs.base]];
    poly(ctx, tower, palette.moonlit);
    ctx.stroke();
    for (let k = 0; k < 2; k++) {
      const y0 = hs.base - (hs.base - hs.top) * (0.22 + k * 0.36);
      const y1 = y0 - (hs.base - hs.top) * 0.14;
      const at = (y: number) => hs.half * (0.62 + 0.38 * ((y - hs.top) / (hs.base - hs.top)));
      poly(ctx, [[hs.x - at(y0), y0], [hs.x - at(y1), y1], [hs.x + at(y1), y1], [hs.x + at(y0), y0]], palette.berry);
    }
    poly(ctx, tower, "rgba(0,0,0,0)");
    ctx.stroke();
    rounded(ctx, hs.x - hs.half * 0.8, hs.top - 22 * u, hs.half * 1.6, 22 * u, 6 * u, palette.ink);
    gem(ctx, hs.x, hs.top - 11 * u, 9 * u * (1 + beam * 0.4), palette.gold, 6, clock);
    poly(ctx, [[hs.x - hs.half * 0.9, hs.top - 22 * u], [hs.x, hs.top - 40 * u], [hs.x + hs.half * 0.9, hs.top - 22 * u]], palette.turquoise);
    ctx.stroke();
  };

  const drawLetters = () => {
    const s = sea();
    const size = Math.min(56 * u, w * 0.07);
    for (let i = m.letters.length - 1; i >= 0; i--) {
      const l = m.letters[i];
      const x = laneX(l.x);
      const bob = calm ? 0 : Math.sin(clock * 2 + l.id) * 4 * u;
      const y = s - size * 0.55 + bob;
      const front = i === 0;
      rounded(ctx, x - size / 2 - 3 * u, y - size / 2 - 3 * u, size + 6 * u, size + 6 * u, 14 * u, front ? palette.gold : palette.ink);
      rounded(ctx, x - size / 2, y - size / 2, size, size, 11 * u, palette.moonlit);
      text(ctx, l.ch, x, y + 2 * u, size * 0.7, palette.ink, "center", 600);
      drawCode(CODE[l.ch], x, y + size * 0.95, 12 * u, palette.seafoam, hintAlpha(l.ch));
    }
  };

  const drawKeyed = () => {
    const y = sea() + (h - sea()) * 0.3;
    if (m.marks) drawCode(m.marks, w / 2, y, 22 * u, palette.gold);
    if (spaceAt >= 0 && m.phase === "play") {
      const held = (performance.now() - spaceAt) / 1000;
      rounded(ctx, w / 2 - 40 * u, y + 26 * u, 80 * u * Math.min(1, held / 0.4), 6 * u, 3 * u, held < 0.2 ? palette.seafoam : palette.gold);
    }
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
    poly(ctx, pts, full ? palette.berry : palette.dusk);
    ctx.stroke();
  };

  const drawHud = () => {
    ctx.save();
    ctx.translate(22 * u, 34 * u);
    ctx.scale(scorePop.x, scorePop.x);
    text(ctx, String(m.score), 0, 0, 40 * u, bestBefore > 0 && m.score > bestBefore ? palette.gold : palette.cream, "left", 700);
    ctx.restore();
    if (m.combo >= 3) text(ctx, `${m.combo} in a row`, 24 * u, 68 * u, 15 * u, palette.seafoam, "left", 600);
    for (let i = 0; i < LIVES; i++) drawHeart(w - 28 * u - i * 28 * u, 30 * u, 10 * u * (i === m.lives ? heartPop.x : 1), i < m.lives);
    if (bannerT > 0 && m.phase === "play") {
      ctx.globalAlpha = Math.min(1, bannerT * 2);
      text(ctx, m.wave === 0 ? "Letters" : "New letters", w / 2, h * 0.14, 18 * u, palette.cream, "center", 500);
      text(ctx, banner, w / 2, h * 0.14 + 32 * u, 34 * u, palette.gold, "center", 600);
      ctx.globalAlpha = 1;
    }
    if (host.touch) {
      const b = buttons();
      for (const [kind, x, label] of [[".", b.dot, "dot"], ["-", b.dash, "dash"]] as const) {
        const lit = pressed[kind];
        ctx.beginPath();
        ctx.arc(x, b.y + lit * 2 * u, b.r, 0, Math.PI * 2);
        ctx.fillStyle = lit > 0.3 ? palette.gold : palette.moonlit;
        ctx.fill();
        ctx.lineWidth = 3 * u;
        ctx.strokeStyle = palette.ink;
        ctx.stroke();
        drawCode(kind, x, b.y - b.r * 0.15 + lit * 2 * u, b.r * 0.32, palette.ink);
        text(ctx, label, x, b.y + b.r * 0.42 + lit * 2 * u, b.r * 0.3, palette.ink, "center", 600);
      }
    }
    if (hurt > 0) {
      ctx.globalAlpha = hurt * 0.35;
      ctx.fillStyle = palette.berry;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  };

  const panel = (lines: [string, number, string][], pop = 1) => {
    const cw = Math.min(w * 0.8, 420 * u);
    const ch = lines.reduce((a, [, size]) => a + size * 1.45 * u, 0) + 36 * u;
    ctx.save();
    ctx.translate(w / 2, h * 0.42);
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

  const paint = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.translate(shake.x, shake.y);
    drawWorld();
    drawLetters();
    shards.draw(ctx);
    ctx.restore();
    drawKeyed();
    drawHud();
    if (m.phase === "ready") panel([["Morse", 34, palette.turquoise], [best > 0 ? `Best ${best}` : "Three hearts", 16, palette["gold-deep"]]]);
    if (paused) panel([["Paused", 30, palette.turquoise]]);
    if (m.phase === "over")
      panel(
        [
          ["The lighthouse went dark", 22, palette.berry],
          [String(m.score), 44, palette.ink],
          ["letters sent", 14, palette.muted],
          [m.score > bestBefore && m.score > 0 ? "New best!" : `Best ${best}`, 16, palette.turquoise],
          ["Space to play again", 14, palette.muted],
        ],
        overPop.x,
      );
  };

  let synced: Record<string, string> = {};
  const sync = () => {
    const f = m.front;
    const data: Record<string, string> = {
      state: paused ? "paused" : m.phase,
      score: String(m.score),
      lives: String(m.lives),
      front: f?.ch ?? "",
      code: f ? CODE[f.ch] : "",
      marks: m.marks,
      letters: String(m.letters.length),
    };
    for (const [k, v] of Object.entries(data)) if (synced[k] !== v) el.dataset[k] = v;
    synced = data;
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (!paused) {
      clock += dt;
      since += dt;
      m.advance(dt);
      handle();
      shake.step(dt);
      shards.step(dt);
      heartPop.step(dt);
      overPop.step(dt);
      scorePop.step(dt);
      for (const s of hints.values()) s.step(dt);
      hurt = Math.max(0, hurt - dt * 3);
      beam = Math.max(0, beam - dt * 2.5);
      bannerT = Math.max(0, bannerT - dt);
      pressed["."] = Math.max(0, pressed["."] - dt * 6);
      pressed["-"] = Math.max(0, pressed["-"] - dt * 6);
    }
    paint();
    sync();
  };

  const resize = () => {
    w = Math.max(1, root.clientWidth);
    h = Math.max(1, root.clientHeight);
    u = Math.min(w / 600, h / 450);
    dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    paint();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  const pause = () => {
    paused = true;
    spaceAt = -1;
    m.holding = false;
    host.legend(true);
    sync();
  };
  const resume = () => {
    paused = false;
    host.legend(false);
  };

  const begin = () => {
    if (m.phase === "ready") {
      m.start();
      sfx("arcade.start");
      handle();
      return true;
    }
    if (m.phase === "over") {
      if (since > 0.6) restart();
      return true;
    }
    if (paused) {
      resume();
      return true;
    }
    return false;
  };

  const markOf = (kind: Mark) => {
    pressed[kind] = 1;
    m.mark(kind);
    handle();
  };

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== "Escape" || paused || m.phase !== "play") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pause();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const kind = MARK_KEYS[e.code];
    const space = e.code === "Space";
    if (!kind && !space && e.code !== "Enter") return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.type === "keyup") {
      if (space && spaceAt >= 0) {
        const held = (performance.now() - spaceAt) / 1000;
        spaceAt = -1;
        pressed[held < 0.2 ? "." : "-"] = 1;
        m.up(held);
        handle();
      }
      return;
    }
    if (begin()) return;
    if (kind) markOf(kind);
    else if (space) {
      spaceAt = performance.now();
      m.down();
    }
  };

  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    if (begin()) return;
    if (!host.touch) return;
    const box = el.getBoundingClientRect();
    const x = ((e.clientX - box.left) * w) / box.width;
    markOf(x < w / 2 ? "." : "-");
  };

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      if (m.phase === "play" && !paused) pause();
      return;
    }
    last = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  };

  el.addEventListener("pointerdown", onDown);
  window.addEventListener("keydown", onEscape, true);
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  document.addEventListener("visibilitychange", onVisibility);
  resize();
  sync();
  onVisibility();

  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    el.removeEventListener("pointerdown", onDown);
    window.removeEventListener("keydown", onEscape, true);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
    el.remove();
  };
};

export default mount;
