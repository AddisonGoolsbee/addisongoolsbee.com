import { palette } from "../../../../palette";
import { drawCard, drawSlot, drawStack, flipOf, font, pill, sprite, steer, type Sprite } from "../../casino/deck";
import type { Picture } from "../../casino/glyphs";
import { createRng, randomSeed } from "../../casino/rng";
import { sound } from "../../casino/sound";
import { createTable, PRIMARY, SECONDARY } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { compare, HANDS, houseHolds, PAYS, payout, shapeOf, shuffled } from "./rules";

type Phase = "idle" | "dealing" | "hold" | "drawing" | "settled";
interface Card {
  p: Picture;
  look: Sprite;
}
const DIGITS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"];
const STREAK = "arcade:hold-five:streak";
const ROWS: [string, number[]][] = [
  ["Five of a kind", [6]],
  ["Four of a kind", [5]],
  ["Three or full house", [3, 4]],
  ["Pairs or high card", [0, 1, 2]],
];

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "hold-five", label: "Five picture cards each against the house", accent: palette.gold });
  const rng = createRng(randomSeed());
  let phase: Phase = "idle";
  let deck: Picture[] = [];
  let you: Card[] = [];
  let house: Card[] = [];
  let held = [false, false, false, false, false];
  let houseHeld = held;
  let cursor = 2;
  let ante = 0;
  let stake = 0;
  let streak = Number(localStorage.getItem(STREAK)) || 0;
  let revealed = false;
  let result = "";
  const gap = () => (t.calm ? 0 : 45);
  const pics = (cards: Card[]) => cards.map((c) => c.p);

  const card = (delay: number, up: boolean): Card => {
    const at = t.now() + delay;
    return { p: deck.pop()!, look: sprite(at, up ? at : -1) };
  };

  const payCard = () => {
    const mine = you.length ? shapeOf(pics(you)) : -1;
    const rows = ROWS.map(([name, shapes]) => {
      const pay = PAYS[shapes[0]];
      const on = shapes.includes(mine) && phase !== "idle";
      return `<div class="flex justify-between gap-[2cqw] rounded-lg px-[0.8cqw] ${on ? "bg-gold" : ""}"><span>${name}</span><span class="font-display font-semibold">${pay === 1 ? "back" : `×${pay}`}</span></div>`;
    }).join("");
    t.card(`<p class="text-[2cqw] font-extrabold uppercase tracking-[0.08em] text-muted">Beat the house</p>${rows}<p class="mt-[0.6cqw] text-[2cqw] text-muted">House keeps its pairs</p>`);
  };

  const sync = () => {
    t.set({ state: phase, hand: pics(you).join(" "), held: held.map(Number).join(""), streak, pot: stake, cursor, yours: you.length ? HANDS[shapeOf(pics(you))] : "", result });
    t.streak(streak, "wins in a row");
    payCard();
    if (phase === "hold")
      t.actions([
        { id: "raise", label: stake > ante ? "Raised" : `Raise +${ante}`, cap: "X", keys: SECONDARY, run: raise, left: true, off: stake > ante || t.coins() < ante },
        { id: "draw", label: held.some(Boolean) ? "Draw" : "Draw five", cap: "Space", keys: PRIMARY, run: () => redraw(false), gold: true },
      ]);
    else if (phase === "idle" || phase === "settled") t.actions([{ id: "deal", label: "Deal", cap: "Space", keys: PRIMARY, run: deal, gold: true, stakes: true }]);
    else t.actions([]);
  };

  const raise = () => {
    if (phase !== "hold" || stake > ante || !t.stake(ante)) return;
    stake += ante;
    t.showBet(stake);
    sound.step(2);
    sync();
  };

  const deal = () => {
    const b = t.bet();
    if (!t.stake(b)) return;
    ante = stake = b;
    result = "";
    t.busy(true);
    t.showBet(stake);
    t.say("");
    deck = shuffled(rng);
    held = [false, false, false, false, false];
    houseHeld = held;
    revealed = false;
    you = [];
    house = [];
    for (let i = 0; i < 5; i++) {
      house.push(card(gap() * i, false));
      you.push(card(gap() * (i + 5), true));
    }
    sound.deal();
    phase = "dealing";
    sync();
    t.after(gap() * 10 + 150, () => {
      phase = "hold";
      sync();
    });
  };

  const toggle = (i: number, to = !held[i]) => {
    if (phase !== "hold" || held[i] === to) return;
    held[i] = to;
    cursor = i;
    sound.tap();
    sync();
  };

  const redraw = (instant: boolean) => {
    phase = "drawing";
    let delay = 0;
    you = you.map((c, i) => (held[i] ? c : card((delay += gap()), true)));
    houseHeld = houseHolds(pics(house));
    delay += gap() * 4;
    house = house.map((c, i) => (houseHeld[i] ? c : card((delay += gap()), false)));
    sync();
    if (instant) return settle();
    sound.deal();
    t.after(delay + 220, () => {
      revealed = true;
      for (const c of house) c.look.flipAt = t.now();
      sound.flip();
      t.after(320, settle);
    });
  };

  const settle = () => {
    revealed = true;
    phase = "settled";
    const gross = payout(pics(you), pics(house), stake);
    const mine = HANDS[shapeOf(pics(you))];
    const theirs = HANDS[shapeOf(pics(house))];
    streak = gross > stake ? streak + 1 : gross === stake ? streak : 0;
    localStorage.setItem(STREAK, String(streak));
    result = gross > stake ? "win" : gross === stake ? "push" : "lose";
    t.pay(gross, stake, "pot", streak);
    const beat = compare(pics(you), pics(house)) > 0;
    t.say(gross < stake ? `House: ${theirs}` : beat ? mine : "Tie", gross > stake ? `+${gross - stake}` : gross < stake ? `−${stake}` : "coins back");
    t.set({ outcome: result, house: theirs });
    t.busy(false);
    t.showBet(null);
    sync();
  };

  const slot = (i: number, top: boolean) => {
    const u = t.w / 100;
    return { x: t.w * 0.39 + (i - 2) * 11.8 * u, y: t.h * (top ? 0.33 : 0.72), w: 10.5 * u };
  };

  t.tap((x, y) => {
    for (let i = 0; i < 5; i++) {
      const s = slot(i, false);
      if (Math.abs(x - s.x) < s.w * 0.55 && Math.abs(y - s.y) < s.w * 0.8) toggle(i);
    }
  });
  t.key((e) => {
    const i = DIGITS.indexOf(e.code.replace("Numpad", "Digit"));
    if (i >= 0) {
      toggle(i);
      return true;
    }
    if (phase !== "hold") return false;
    if (e.code === "ArrowLeft" || e.code === "KeyA") cursor = (cursor + 4) % 5;
    else if (e.code === "ArrowRight" || e.code === "KeyD") cursor = (cursor + 1) % 5;
    else if (e.code === "ArrowUp" || e.code === "KeyW") toggle(cursor, true);
    else if (e.code === "ArrowDown" || e.code === "KeyS") toggle(cursor, false);
    else return false;
    sync();
    return true;
  });

  t.draw((ctx, now, dt) => {
    const u = t.w / 100;
    const sx = t.w * 0.06;
    const sy = t.h * 0.5;
    t.pot(t.w * 0.39, t.h * 0.52);
    drawStack(ctx, sx, sy, 7 * u);
    t.pile(t.w * 0.39, t.h * 0.52, phase === "idle" || phase === "settled" ? 0 : stake);
    if (stake > ante && phase !== "settled") pill(ctx, "Raised", t.w * 0.39 + 6 * u, t.h * 0.5, 2.2 * u, palette.gold);
    if (!you.length) for (let i = 0; i < 5; i++) for (const top of [true, false]) drawSlot(ctx, slot(i, top).x, slot(i, top).y, slot(i, top).w);
    const row = (cards: Card[], top: boolean, lift: boolean[]) =>
      cards.forEach((c, i) => {
        const l = slot(i, top);
        const up = lift[i] ? (top ? 2 : 3) * u : 0;
        if (!steer(c.look, l.x, l.y - up, sx, sy, now, dt, t.calm)) return;
        const ring = !top && phase === "hold" ? (held[i] ? palette.gold : i === cursor ? palette.seafoam : undefined) : undefined;
        drawCard(ctx, c.look.x, c.look.y, l.w, c.p, { flip: flipOf(c.look, now, t.calm), ring });
      });
    ctx.font = font(2.3 * u, 700);
    ctx.textAlign = "center";
    ctx.fillStyle = palette.starlight;
    ctx.fillText(revealed ? `House · ${HANDS[shapeOf(pics(house))]}` : "House", t.w * 0.39, t.h * 0.33 - 10 * u);
    row(house, true, phase === "drawing" && !revealed ? houseHeld : []);
    row(you, false, phase === "hold" ? held : []);
    if (phase === "hold" || phase === "idle")
      for (let i = 0; i < 5; i++) {
        const l = slot(i, false);
        pill(ctx, held[i] && phase === "hold" ? `${i + 1} held` : String(i + 1), l.x, l.y + l.w * 0.95, 1.9 * u, held[i] && phase === "hold" ? palette.gold : palette.cream);
      }
    if (you.length) pill(ctx, HANDS[shapeOf(pics(you))], t.w * 0.39, t.h * 0.72 - 10.2 * u, 2.6 * u);
  });

  t.showBet(null);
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
