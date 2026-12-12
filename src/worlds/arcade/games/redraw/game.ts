import { palette } from "../../../../palette";
import { createRng, randomSeed } from "../../../../vendor/chipstack/lib/rng";
import { cardKey, shuffledDeck, type Card } from "../../../../vendor/chipstack/videopoker/cards";
import { drawCard, drawSlot, drawStack, flipOf, pill, sprite, steer, type Sprite } from "../../casino/deck";
import { createTable } from "../../casino/table";
import type { ArcadeMount } from "../../types";
import { dealerHolds, NAMES, payout, strength } from "./rules";

type Phase = "idle" | "dealing" | "hold" | "drawing" | "settled";
const DIGITS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"];

const mount: ArcadeMount = (root, host) => {
  const t = createTable(root, host, { id: "redraw", label: "A card table", accent: palette.gold });
  const rng = createRng(randomSeed());
  const looks = new Map<Card, Sprite>();
  let phase: Phase = "idle";
  let deck: Card[] = [];
  let you: Card[] = [];
  let house: Card[] = [];
  let held = [false, false, false, false, false];
  let houseHeld = held;
  let wager = 0;
  let revealed = false;
  const gap = () => (t.calm ? 50 : 140);

  const card = (delay: number, up: boolean) => {
    const c = deck.pop()!;
    const at = t.now() + delay;
    looks.set(c, sprite(at, up ? at : -1));
    return c;
  };

  const sync = () => {
    t.set({
      state: phase,
      hand: you.map(cardKey).join(" "),
      held: held.map(Number).join(""),
      yours: you.length ? NAMES[strength(you)[0]] : "",
      house: revealed ? NAMES[strength(house)[0]] : "",
    });
    if (phase === "hold") t.actions([{ id: "draw", label: "Draw", keys: ["Space", "Enter"], run: () => redraw(false), gold: true }]);
    else if (phase === "idle" || phase === "settled") t.actions([{ id: "deal", label: "Deal", keys: ["Space", "Enter"], run: deal, gold: true, stakes: true }]);
    else t.actions([]);
  };

  const deal = () => {
    wager = t.bet();
    if (!t.stake(wager)) return;
    t.busy(true);
    t.say("");
    looks.clear();
    deck = shuffledDeck(rng);
    held = [false, false, false, false, false];
    houseHeld = held;
    revealed = false;
    you = [];
    house = [];
    for (let i = 0; i < 5; i++) {
      house.push(card(gap() * (i * 2), false));
      you.push(card(gap() * (i * 2 + 1), true));
    }
    phase = "dealing";
    sync();
    t.after(gap() * 11, () => {
      phase = "hold";
      sync();
    });
  };

  const toggle = (i: number) => {
    if (phase !== "hold") return;
    held[i] = !held[i];
    t.play("click");
    sync();
  };

  const redraw = (instant: boolean) => {
    phase = "drawing";
    let delay = 0;
    you = you.map((c, i) => (held[i] ? c : card((delay += gap()), true)));
    houseHeld = dealerHolds(house);
    delay += gap() * 4;
    house = house.map((c, i) => (houseHeld[i] ? c : card((delay += gap()), false)));
    sync();
    if (instant) return settle();
    t.play("cardDeal");
    t.after(delay + gap() * 4, () => {
      revealed = true;
      for (const c of house) looks.get(c)!.flipAt = t.now();
      t.play("cardFlip");
      sync();
      t.after(gap() * 5, settle);
    });
  };

  const settle = () => {
    revealed = true;
    phase = "settled";
    const gross = payout(you, house, wager);
    t.pay(gross, wager);
    const net = gross - wager;
    t.say(net > 0 ? `${NAMES[strength(you)[0]]} wins` : net < 0 ? `House ${NAMES[strength(house)[0]].toLowerCase()}` : "Tie", net > 0 ? `+${net}` : net < 0 ? `−${-net}` : "");
    t.set({ outcome: net > 0 ? "win" : net < 0 ? "lose" : "push" });
    t.busy(false);
    sync();
  };

  const layout = (i: number, top: boolean) => {
    const u = t.w / 100;
    return { x: t.w / 2 + (i - 2) * 14.5 * u, y: t.h * (top ? 0.31 : 0.68), w: 12.5 * u };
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
    const sx = t.w * 0.9;
    const sy = t.h * 0.5;
    drawStack(ctx, sx, sy, 9 * u);
    if (!you.length)
      for (let i = 0; i < 5; i++)
        for (const top of [true, false]) {
          const l = layout(i, top);
          drawSlot(ctx, l.x, l.y, l.w);
        }
    const row = (cards: Card[], top: boolean, lift: boolean[]) =>
      cards.forEach((c, i) => {
        const s = looks.get(c)!;
        const l = layout(i, top);
        const up = lift[i] ? (top ? -2.5 : 3.2) * u : 0;
        if (!steer(s, l.x, l.y - up, sx, sy, now, dt, t.calm)) return;
        drawCard(ctx, s.x, s.y, l.w, c, { flip: flipOf(s, now, t.calm), glow: lift[i] && !top ? palette.gold : undefined });
      });
    row(house, true, phase === "drawing" && !revealed ? houseHeld : []);
    row(you, false, phase === "hold" ? held : []);
    if (revealed) pill(ctx, NAMES[strength(house)[0]], t.w / 2, t.h * 0.31 - 12.4 * u, 3 * u, palette.night, palette.starlight);
    if (you.length && phase !== "dealing") pill(ctx, NAMES[strength(you)[0]], t.w / 2, t.h * 0.68 + 11.8 * u, 3 * u);
  });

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
