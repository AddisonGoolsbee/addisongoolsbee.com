import { palette } from "../../../../palette";
import { createShoe, draw as drawFrom, handValue, isBlackjack, needsReshuffle, reshuffle, type Card } from "../../../../vendor/chipstack/blackjack/engine";
import { drawCard, drawSlot, drawStack, flipOf, pill, sprite, steer, type Sprite } from "../../casino/deck";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { canDouble, canSplit, dealerMustDraw, finished, OUTCOME, settleRound, type Hand } from "./rules";

type Phase = "idle" | "dealing" | "player" | "dealer" | "settled";

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "bust", label: "A card table", accent: palette.berry });
  const shoe = createShoe();
  const looks = new Map<Card, Sprite>();
  let phase: Phase = "idle";
  let hands: Hand[] = [];
  let dealer: Card[] = [];
  let active = 0;
  let holeUp = false;
  const gap = () => (t.calm ? 60 : 260);

  const give = (to: Card[], delay: number, up = true) => {
    const c = drawFrom(shoe);
    to.push(c);
    const at = t.now() + delay;
    looks.set(c, sprite(at, up ? at : -1));
    return c;
  };

  const sync = () => {
    t.set({
      state: phase,
      player: hands.map((h) => handValue(h.cards).total).join(","),
      dealer: handValue(holeUp ? dealer : dealer.slice(0, 1)).total,
      active,
    });
    const hand = hands[active];
    if (phase === "player") {
      t.actions([
        ...(canSplit(hands, t.chips()) ? [{ id: "split", label: "Split", keys: ["KeyP"], run: split, left: true }] : []),
        ...(canDouble(hand, t.chips()) ? [{ id: "double", label: "Double", keys: ["KeyD"], run: double, left: true }] : []),
        { id: "hit", label: "Hit", keys: ["KeyH", "Space"], run: hit },
        { id: "stand", label: "Stand", keys: ["KeyS", "Enter"], run: stand, gold: true },
      ]);
    } else if (phase === "idle" || phase === "settled") {
      t.actions([{ id: "deal", label: "Deal", keys: ["Space", "Enter"], run: deal, gold: true, stakes: true }]);
    } else t.actions([]);
  };

  const deal = () => {
    const wager = t.bet();
    if (!t.stake(wager)) return;
    if (needsReshuffle(shoe)) reshuffle(shoe);
    t.busy(true);
    t.say("");
    looks.clear();
    hands = [{ cards: [], wager, natural: false, done: false }];
    dealer = [];
    active = 0;
    holeUp = false;
    phase = "dealing";
    give(hands[0].cards, 0);
    give(dealer, gap());
    give(hands[0].cards, gap() * 2);
    give(dealer, gap() * 3, false);
    hands[0].natural = isBlackjack(hands[0].cards);
    sync();
    t.after(gap() * 4, () => {
      if (hands[0].natural || isBlackjack(dealer)) return dealerTurn(false);
      phase = "player";
      sync();
    });
  };

  const advance = () => {
    while (active < hands.length && finished(hands[active])) active++;
    if (active >= hands.length) dealerTurn(false);
    else sync();
  };

  const hit = () => {
    give(hands[active].cards, 0);
    t.play("cardDeal");
    advance();
  };
  const stand = () => {
    hands[active].done = true;
    advance();
  };
  const double = () => {
    const hand = hands[active];
    if (!t.stake(hand.wager)) return;
    hand.wager *= 2;
    give(hand.cards, 0);
    hand.done = true;
    advance();
  };
  const split = () => {
    const [a, b] = hands[0].cards;
    if (!t.stake(hands[0].wager)) return;
    hands = [
      { cards: [a], wager: hands[0].wager, natural: false, done: false },
      { cards: [b], wager: hands[0].wager, natural: false, done: false },
    ];
    give(hands[0].cards, gap());
    give(hands[1].cards, gap() * 2);
    advance();
  };

  const reveal = () => {
    holeUp = true;
    const s = looks.get(dealer[1]);
    if (s) s.flipAt = t.now();
  };

  const dealerTurn = (instant: boolean) => {
    phase = "dealer";
    active = hands.length;
    reveal();
    sync();
    if (instant) {
      while (dealerMustDraw(dealer, hands)) give(dealer, 0);
      return settle();
    }
    const next = () => {
      if (phase !== "dealer") return;
      if (!dealerMustDraw(dealer, hands)) return settle();
      give(dealer, 0);
      t.play("cardFlip");
      sync();
      t.after(gap() * 2, next);
    };
    t.after(gap() * 2, next);
  };

  const settle = () => {
    const { outcomes, gross, staked } = settleRound(hands, dealer);
    phase = "settled";
    t.pay(gross, staked);
    const net = gross - staked;
    t.say(outcomes.length === 1 ? OUTCOME[outcomes[0]] : outcomes.map((o) => OUTCOME[o]).join(" · "), net > 0 ? `+${net}` : net < 0 ? `−${-net}` : "");
    t.set({ outcome: outcomes.join(",") });
    t.busy(false);
    sync();
  };

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    const cw = 11.5 * u;
    const sx = t.w * 0.86;
    const sy = t.h * 0.33;
    drawStack(ctx, sx, sy, cw * 0.8);
    const row = (cards: Card[], cx: number, cy: number, glow?: string) => {
      const spread = Math.min(cw * 0.72, (34 * u) / Math.max(1, cards.length - 1));
      let drawn = 0;
      cards.forEach((c, i) => {
        const s = looks.get(c)!;
        if (!steer(s, cx + (i - (cards.length - 1) / 2) * spread, cy, sx, sy, now, dt, t.calm)) return;
        drawn++;
        drawCard(ctx, s.x, s.y, cw, c, { flip: flipOf(s, now, t.calm), glow });
      });
      return drawn;
    };
    const top = t.h * 0.32;
    const low = t.h * 0.67;
    if (!hands.length) for (const y of [top, low]) drawSlot(ctx, t.w / 2, y, cw);
    if (row(dealer, t.w / 2, top) > 1) {
      const shown = handValue(holeUp ? dealer : dealer.slice(0, 1));
      pill(ctx, String(shown.total), t.w / 2 - 26 * u, top, 3.4 * u, palette.night, palette.starlight);
    }
    hands.forEach((h, i) => {
      const cx = hands.length === 1 ? t.w / 2 : t.w * (i ? 0.72 : 0.28);
      const on = phase === "player" && i === active && hands.length > 1;
      if (row(h.cards, cx, low, on ? palette.gold : undefined) === h.cards.length && h.cards.length > 1) {
        const v = handValue(h.cards);
        pill(ctx, v.soft && v.total < 21 ? `${v.total - 10}/${v.total}` : String(v.total), cx, low + cw * 0.95, 3.4 * u, v.total > 21 ? palette.berry : palette.cream);
      }
    });
  });

  sync();

  return () => {
    if (phase === "dealing" || phase === "player") {
      for (const h of hands) h.done = true;
      dealerTurn(true);
    } else if (phase === "dealer") dealerTurn(true);
    t.dispose();
  };
};

export default mount;
