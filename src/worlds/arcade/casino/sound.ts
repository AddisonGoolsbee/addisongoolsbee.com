import { play } from "../../../engine/sound";
import { hz } from "../../../engine/sound/scale";
import { voices } from "../../../engine/sound/voices";

type Note = readonly [step: number, at: number];

const tune = (id: string, notes: readonly Note[], gain: number, kind: "bell" | "pluck" = "bell") =>
  play(id, (ctx, out, t) => {
    const v = voices(ctx, out);
    return Math.max(...notes.map(([s, at]) => (kind === "bell" ? v.bell(t + at, hz(s), gain, 0.5) : v.pluck(t + at, hz(s), gain, 0.18, 0.4))));
  });

export const sound = {
  coin: (pitch = 0) => play("casino.coin", (ctx, out, t) => voices(ctx, out).bell(t, hz(12 + (pitch % 6)), 0.05, 0.22)),
  deal: () => play("casino.deal", (ctx, out, t) => voices(ctx, out).air(t, 1800, 5200, 0.05, 0.09, 1.4)),
  flip: () => play("casino.flip", (ctx, out, t) => voices(ctx, out).tick(t, 2600, 0.07, 0.02)),
  tap: () => play("casino.tap", (ctx, out, t) => voices(ctx, out).knock(t, 520, 0.12, 0.08)),
  tick: (pitch = 0) => play("casino.tick", (ctx, out, t) => voices(ctx, out).tick(t, 1500 + pitch * 90, 0.05, 0.012)),
  stop: () => play("casino.stop", (ctx, out, t) => voices(ctx, out).knock(t, 300, 0.2, 0.12)),
  step: (n: number) => tune("casino.step", [[7 + n, 0], [9 + n, 0.06]], 0.09),
  win: (streak = 0) => tune("casino.win", [[5 + streak, 0], [7 + streak, 0.07], [9 + streak, 0.14], [10 + streak, 0.21]], 0.08),
  big: () => tune("casino.big", [[5, 0], [7, 0.06], [9, 0.12], [10, 0.18], [12, 0.26], [14, 0.32], [15, 0.4]], 0.09),
  push: () => tune("casino.push", [[7, 0], [7, 0.12]], 0.07, "pluck"),
  lose: () => tune("casino.lose", [[4, 0], [3, 0.14], [1, 0.28]], 0.1, "pluck"),
};
