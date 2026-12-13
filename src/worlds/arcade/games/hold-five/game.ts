import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { drawCard, drawSlot, drawStack, flipOf, pill, sprite, steer, type Sprite } from "../../casino/deck";
import type { Picture } from "../../casino/glyphs";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { capFor, dealerHolds, HANDS, payout, shuffled, strength } from "./rules";

type Phase = "idle" | "dealing" | "hold" | "drawing" | "settled";
interface Card {
  p: Picture;
  look: Sprite;
}
const DIGITS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"];

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "hold-five", label: "Five picture cards each against the dealer", accent: palette.gold, sayAt: "54%" });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let deck: Picture[] = [];
  let you: Card[] = [];
  let house: Card[] = [];
  let held = [false, false, false, false, false];
  let houseHeld = held;
  let bet = 0;
  let streak = Number(localStorage.getItem("arcade:hold-five:streak")) || 0;
  let revealed = false;
  const gap = () => (t.calm ? 40 : 110);
  const pics = (cards: Card[]) => cards.map((c) => c.p);

  const card = (delay: number, up: boolean): Card => {
    const at = t.now() + delay;
    return { p: deck.pop()!, look: sprite(at, up ? at : -1) };
  };

  const sync = () => {
    t.cap(capFor(streak));
    t.set({ state: phase, hand: pics(you).join(" "), held: held.map(Number).join(""), streak, pot: bet, yours: you.length ? HANDS[strength(pics(you))[0]] : "" });
    if (phase === "hold")
      t.actions([
        { id: "raise", label: "Bet", keys: ["KeyB", "ArrowUp"], run: raise, left: true, off: bet >= capFor(streak) || !t.coins() },
        { id: "draw", label: "Draw", keys: ["Space", "Enter"], run: () => redraw(false), gold: true },
      ]);
    else if (phase === "idle" || phase === "settled") t.actions([{ id: "deal", label: "Deal", keys: ["Space", "Enter"], run: deal, gold: true, stakes: true }]);
    else t.actions([]);
  };

  const raise = () => {
    if (phase !== "hold" || bet >= capFor(streak) || !t.stake(1)) return;
    bet++;
    t.showBet(bet);
    t.react("think");
    sync();
  };

  const deal = () => {
    if (!t.stake(1)) return;
    bet = 1;
    t.busy(true, false);
    t.showBet(bet);
    t.onBet(raise);
    t.say("");
    deck = shuffled(rng);
    held = [false, false, false, false, false];
    houseHeld = held;
    revealed = false;
    you = [];
    house = [];
    for (let i = 0; i < 5; i++) {
      house.push(card(gap() * (i * 2), false));
      you.push(card(gap() * (i * 2 + 1), true));
    }
    t.jingle("deal");
    phase = "dealing";
    sync();
    t.after(gap() * 10 + 120, () => {
      phase = "hold";
      sync();
    });
  };

  const toggle = (i: number) => {
    if (phase !== "hold") return;
    held[i] = !held[i];
    t.play("cardFlip");
    sync();
  };

  const redraw = (instant: boolean) => {
    phase = "drawing";
    t.onBet(null);
    t.lockBet(true);
    let delay = 0;
    you = you.map((c, i) => (held[i] ? c : card((delay += gap()), true)));
    houseHeld = dealerHolds(pics(house));
    t.react("think");
    delay += gap() * 5;
    house = house.map((c, i) => (houseHeld[i] ? c : card((delay += gap()), false)));
    sync();
    if (instant) return settle();
    t.play("cardDeal");
    t.after(delay + gap() * 4, () => {
      revealed = true;
      for (const c of house) c.look.flipAt = t.now();
      t.play("cardFlip");
      t.after(gap() * 5, settle);
    });
  };

  const settle = () => {
    revealed = true;
    phase = "settled";
    const gross = payout(pics(you), pics(house), bet);
    const mine = HANDS[strength(pics(you))[0]];
    const theirs = HANDS[strength(pics(house))[0]];
    streak = gross > bet ? streak + 1 : gross === bet ? streak : 0;
    localStorage.setItem("arcade:hold-five:streak", String(streak));
    t.pay(gross, bet);
    t.say(gross > bet ? mine : gross < bet ? theirs : "Draw", gross > bet ? `+${gross - bet}` : gross < bet ? `−${bet}` : "");
    t.set({ outcome: gross > bet ? "win" : gross < bet ? "lose" : "push", house: theirs });
    t.busy(false);
    t.lockBet(true);
    t.showBet(1);
    sync();
  };

  const layout = (i: number, top: boolean) => {
    const u = t.w / 100;
    return { x: t.w / 2 + (i - 2) * 14 * u, y: t.h * (top ? 0.37 : 0.73), w: 12 * u };
  };

  t.tap((x, y) => {
    for (let i = 0; i < 5; i++) {
      const s = layout(i, false);
      if (Math.abs(x - s.x) < s.w * 0.55 && Math.abs(y - s.y) < s.w * 0.8) toggle(i);
    }
  });
  t.key((e) => {
    const i = DIGITS.indexOf(e.code.replace("Numpad", "Digit"));
    if (i < 0) return false;
    toggle(i);
    return true;
  });

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    const sx = t.w * 0.91;
    const sy = t.h * 0.55;
    t.pot(t.w * 0.09, t.h * 0.56);
    drawStack(ctx, sx, sy, 8 * u);
    t.pile(t.w * 0.09, t.h * 0.58, phase === "idle" || phase === "settled" ? 0 : bet);
    if (!you.length)
      for (let i = 0; i < 5; i++) for (const top of [true, false]) drawSlot(ctx, layout(i, top).x, layout(i, top).y, layout(i, top).w);
    const row = (cards: Card[], top: boolean, lift: boolean[]) =>
      cards.forEach((c, i) => {
        const l = layout(i, top);
        const up = lift[i] ? (top ? -2 : 3) * u : 0;
        if (!steer(c.look, l.x, l.y - up, sx, sy, now, dt, t.calm)) return;
        drawCard(ctx, c.look.x, c.look.y, l.w, c.p, { flip: flipOf(c.look, now, t.calm), glow: lift[i] && !top ? palette.gold : undefined });
      });
    row(house, true, phase === "drawing" && !revealed ? houseHeld : []);
    row(you, false, phase === "hold" ? held : []);
    if (phase === "hold") pill(ctx, HANDS[strength(pics(you))[0]], t.w / 2, t.h * 0.73 - 11.6 * u, 2.8 * u);
  });

  t.lockBet(true);
  t.showBet(1);
  sync();

  return () => {
    if (phase === "hold") redraw(true);
    else if (phase === "dealing") {
      held = [true, true, true, true, true];
      redraw(true);
    } else if (phase === "drawing") settle();
    t.dispose();
  };
};

export default mount;
