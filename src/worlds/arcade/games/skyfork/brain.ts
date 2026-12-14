import { BODY, FALL_G, GROUND, JUMP_V, REACH, SPARK_FALL, SPEED, sparkH, STRIKE_R, W, type Input, type Skill, type Storm, type Who } from "./sim";

type Span = [number, number];

export function dangers(s: Storm, caution: number): Span[] {
  const out: Span[] = [];
  for (const b of s.bolts) {
    if (b.strike > 0 || !b.tips.length) continue;
    const low = [...b.tips].sort((a, c) => c.y - a.y).slice(0, 2);
    for (const tip of low) {
      if (tip.y / GROUND < caution) continue;
      const px = tip.x + (tip.vx * (GROUND - tip.y)) / Math.max(1, tip.vy);
      out.push([Math.min(px, tip.x) - STRIKE_R - 2, Math.max(px, tip.x) + STRIKE_R + 2]);
    }
  }
  for (const h of s.hail) if (h.warn < 1.3) out.push([h.x - 4, h.x + 4]);
  return out;
}

const inside = (x: number, spans: Span[]) => spans.some(([a, b]) => x > a && x < b);
const APEX = (JUMP_V * JUMP_V) / (2 * FALL_G);

export function think(s: Storm, who: Who, k: Skill, r: () => number): Input {
  const me = who === "me" ? s.me : s.rival;
  const them = who === "me" ? s.rival : s.me;
  if (me.stun > 0) return { dir: 0, dash: false, jump: false };
  const spans = dangers(s, k.caution);
  for (const b of s.balls) {
    if (b.warn > 0) continue;
    const toward = b.dir * (me.x - b.x);
    const d = Math.abs(me.x - b.x);
    if (toward > 0 && d < 14) {
      if (me.z <= 0 && d < 7 && r() < k.hop) return { dir: 0, dash: false, jump: true };
      if (me.cool <= 0 && d < 7 && r() < 0.3 + k.dash * 0.6) return { dir: b.dir === 1 ? -1 : 1, dash: true, jump: false };
      if (d < 9) return { dir: b.dir, dash: false, jump: false };
    }
  }
  const speed = SPEED * (who === "rival" ? k.speed : 1);
  let goal: number | null = null;
  let goalH = 0;
  let bestValue = 0;
  const consider = (x: number, value: number, h: number) => {
    if (inside(x, spans)) value *= 0.15;
    const mine = Math.abs(x - me.x) / speed;
    const theirs = Math.abs(x - them.x) / SPEED;
    if (theirs + 0.3 < mine) value *= 1 - k.greed * 0.85;
    const v = value / (mine + 0.4);
    if (v > bestValue) {
      bestValue = v;
      goal = x;
      goalH = h;
    }
  };
  for (const sp of s.sparks) {
    const h = sparkH(sp);
    const fall = h > 0 ? h / SPARK_FALL : 0;
    const air = h > 3 && h < APEX + BODY;
    consider(Math.min(W - 1, Math.max(1, sp.x + sp.vx * Math.min(fall, 1.2))), (sp.wait > 0.2 ? 0.5 : 1) * (air ? 1.6 : 1), h);
  }
  for (const l of s.lanterns) if ((l.vx > 0 ? l.x < W - 4 : l.x > 4) && l.x > 0 && l.x < W) consider(l.x + l.vx * 0.5, 3 * k.greed, l.h);
  if (!me.rod) for (const rod of s.rods) consider(rod.x, 2.5, 0);
  if (goal === null) {
    const open = s.bolts.filter((b) => b.tips.length && b.strike <= 0).map((b) => b.tips[0].x);
    const sky = s.charges.map((c) => c.x);
    const all = [...open, ...sky];
    goal = all.length ? all[Math.floor(r() * all.length)] : W / 2;
  }
  let target: number = goal;
  const here = inside(me.x, spans);
  if (here) {
    let escape = me.x;
    for (let d = 1; d < W; d++) {
      const towards = Math.sign(target - me.x) || 1;
      const a = me.x + towards * d;
      const b = me.x - towards * d;
      if (a > 2 && a < W - 2 && !inside(a, spans)) {
        escape = a;
        break;
      }
      if (b > 2 && b < W - 2 && !inside(b, spans)) {
        escape = b;
        break;
      }
    }
    target = escape;
  }
  const dx = target - me.x;
  const jump = !here && me.z <= 0 && Math.abs(dx) < REACH * 1.4 && goalH > BODY + 1 && goalH < APEX + BODY + 2 && r() < k.hop;
  if (Math.abs(dx) < REACH * 0.5) return { dir: 0, dash: false, jump };
  const dir = dx > 0 ? 1 : -1;
  if (!here && inside(me.x + dir * 3, spans)) return { dir: 0, dash: false, jump: false };
  const far = Math.abs(dx) > 13;
  const dash = me.cool <= 0 && (here || far) && !inside(me.x + dir * 15, spans) && r() < k.dash * (here ? 1 : 0.6);
  return { dir, dash, jump };
}
