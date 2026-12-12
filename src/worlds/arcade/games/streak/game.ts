import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { cardKey, shuffledDeck, type Card } from "../../../../vendor/chipstack/videopoker/cards";
import { drawCard, drawSlot, drawStack, flipOf, pill, sprite, steer, type Sprite } from "../../casino/deck";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { judge, odds, type Call } from "./rules";

type Phase = "idle" | "play" | "reveal" | "settled";

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "streak", label: "A card table", accent: palette.go, sayAt: "86%" });
  const rng = createRng(randomSeed());
  const looks = new Map<Card, Sprite>();
  let phase: Phase = "idle";
  let deck: Card[] = [];
  let seen: Card[] = [];
  let wager = 0;
  let pot = 0;
  let run = 0;
  let pending: (() => void) | null = null;
  const wait = () => (t.calm ? 200 : 560);

  const sync = () => {
    const current = seen.at(-1);
    const o = current ? odds(deck, current) : { higher: 0, lower: 0 };
    t.set({ state: phase, card: current ? cardKey(current) : "", run, pot: Math.floor(pot), higher: o.higher, lower: o.lower });
    if (phase === "play")
      t.actions([
        { id: "cash", label: "Cash out", keys: ["KeyC", "Enter"], run: cashOut, left: true, gold: run > 0 },
        { id: "lower", label: `Lower ×${o.lower.toFixed(2)}`, keys: ["ArrowDown", "KeyS"], run: () => call("lower"), off: !o.lower },
        { id: "higher", label: `Higher ×${o.higher.toFixed(2)}`, keys: ["ArrowUp", "KeyW"], run: () => call("higher"), off: !o.higher },
      ]);
    else if (phase === "reveal") t.actions([]);
    else t.actions([{ id: "deal", label: "Deal", keys: ["Space", "Enter"], run: deal, gold: true, stakes: true }]);
  };

  const flipNext = () => {
    const c = deck.pop()!;
    seen.push(c);
    looks.set(c, sprite(t.now()));
    t.play("cardFlip");
    return c;
  };

  const deal = () => {
    wager = t.bet();
    if (!t.stake(wager)) return;
    t.busy(true);
    t.say("");
    looks.clear();
    deck = shuffledDeck(rng);
    seen = [];
    pot = wager;
    run = 0;
    flipNext();
    phase = "play";
    sync();
  };

  const call = (c: Call) => {
    const current = seen.at(-1)!;
    const price = odds(deck, current)[c];
    if (!price) return;
    phase = "reveal";
    const verdict = judge(current, flipNext(), c);
    sync();
    pending = () => {
      pending = null;
      if (verdict === "wrong") return lose();
      if (verdict === "right") {
        pot *= price;
        run++;
        t.play("chipBet");
      }
      phase = "play";
      if (!deck.length) return cashOut();
      sync();
    };
    t.after(wait(), () => pending?.());
  };

  const lose = () => {
    phase = "settled";
    t.pay(0, wager);
    t.say(run ? `Streak of ${run} ends` : "Wrong way", `−${wager}`);
    t.set({ outcome: "lose" });
    t.busy(false);
    sync();
  };

  const cashOut = () => {
    const gross = Math.floor(pot);
    phase = "settled";
    t.pay(gross, wager);
    t.say(run ? `Streak of ${run}` : "Even", gross > wager ? `+${gross - wager}` : "");
    t.set({ outcome: "cash" });
    t.busy(false);
    sync();
  };

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    const sx = t.w * 0.86;
    const sy = t.h * 0.47;
    drawStack(ctx, sx, sy, 11 * u);
    if (!seen.length) drawSlot(ctx, t.w / 2, t.h * 0.47, 19 * u);
    const shown = seen.slice(-6);
    shown.forEach((c, i) => {
      const k = shown.length - 1 - i;
      const s = looks.get(c)!;
      const big = k === 0;
      const tx = big ? t.w / 2 : t.w * 0.27 - (k - 1) * 4.2 * u;
      if (!steer(s, tx, t.h * (big ? 0.47 : 0.5), sx, sy, now, dt, t.calm)) return;
      drawCard(ctx, s.x, s.y, big ? 19 * u : 11 * u, c, { flip: flipOf(s, now, t.calm), dim: !big });
    });
    if (!seen.length) return;
    pill(ctx, Math.floor(pot).toLocaleString("en-US"), t.w / 2, t.h * 0.47 - 18.5 * u, 3.6 * u, palette.gold, palette.ink);
    for (let k = 0; k < Math.min(run, 12); k++) {
      const x = t.w / 2 + (k - (Math.min(run, 12) - 1) / 2) * 3 * u;
      const y = t.h * 0.47 + 17 * u;
      ctx.fillStyle = palette.go;
      ctx.beginPath();
      ctx.moveTo(x, y - 1.2 * u);
      ctx.lineTo(x + 1 * u, y);
      ctx.lineTo(x, y + 1.2 * u);
      ctx.lineTo(x - 1 * u, y);
      ctx.fill();
    }
  });

  sync();

  return () => {
    pending?.();
    if (phase === "play") cashOut();
    t.dispose();
  };
};

export default mount;
