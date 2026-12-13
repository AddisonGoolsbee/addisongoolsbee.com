import { GROUND, REACH, SPEED, STRIKE_R, W, type Input, type Skill, type Storm, type Who } from "./sim";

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

export function think(s: Storm, who: Who, k: Skill, r: () => number): Input {
  const me = who === "me" ? s.me : s.rival;
  const them = who === "me" ? s.rival : s.me;
  if (me.stun > 0) return { dir: 0, dash: false };
  const spans = dangers(s, k.caution);
  for (const b of s.balls) {
    const toward = b.dir * (me.x - b.x);
    const d = Math.abs(me.x - b.x);
    if (toward > 0 && d < 14) {
      if (me.cool <= 0 && d < 7 && r() < 0.4 + k.dash * 0.6) return { dir: b.dir === 1 ? -1 : 1, dash: true };
      if (d < 9) return { dir: b.dir, dash: false };
    }
  }
  const speed = SPEED * (who === "rival" ? k.speed : 1);
  let goal: number | null = null;
  let bestValue = 0;
  const consider = (x: number, value: number) => {
    if (inside(x, spans)) value *= 0.15;
    const mine = Math.abs(x - me.x) / speed;
    const theirs = Math.abs(x - them.x) / SPEED;
    if (theirs + 0.3 < mine) value *= 1 - k.greed * 0.85;
    const v = value / (mine + 0.4);
    if (v > bestValue) {
      bestValue = v;
      goal = x;
    }
  };
  for (const sp of s.sparks) {
    const fall = sp.y < GROUND ? Math.sqrt((2 * (GROUND - sp.y)) / 55) : 0;
    consider(Math.min(W - 1, Math.max(1, sp.x + sp.vx * fall)), sp.wait > 0.2 ? 0.5 : 1);
  }
  if (!me.rod) for (const rod of s.rods) consider(rod.x, 2.5);
  if (goal === null) {
    const open = s.bolts.filter((b) => b.tips.length && b.strike <= 0).map((b) => b.tips[0].x);
    goal = open.length ? open[Math.floor(r() * open.length)] : W / 2;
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
  if (Math.abs(dx) < REACH * 0.5) return { dir: 0, dash: false };
  const dir = dx > 0 ? 1 : -1;
  if (!here && inside(me.x + dir * 3, spans)) return { dir: 0, dash: false };
  const far = Math.abs(dx) > 13;
  const dash = me.cool <= 0 && (here || far) && !inside(me.x + dir * 15, spans) && r() < k.dash * (here ? 1 : 0.6);
  return { dir, dash };
}
