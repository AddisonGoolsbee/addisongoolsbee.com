import type { CueOptions } from "./index";
import { cents, hz, jitter, pick, type Rand } from "./scale";
import type { Rule } from "./scheduler";
import type { Voices } from "./voices";

export interface Cue {
  level?: number;
  rule?: Rule;
  play(v: Voices, t: number, o: CueOptions, r: Rand): number;
}

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const note = (r: Rand, steps: readonly number[]) => cents(hz(pick(r, steps)), jitter(r, 6));
const run = (v: Voices, t: number, steps: readonly number[], gap: number, gain: number, r: Rand, kind: "bell" | "pluck" = "bell", decay = 0.8) =>
  Math.max(...steps.map((s, i) => v[kind](t + i * gap + jitter(r, 0.004) + 0.004, cents(hz(s), jitter(r, 5)), gain * (1 - i * 0.08), decay)));
const CLAP_RULE: Rule = { gap: 0.03, max: 4, priority: 1, renew: true };
const impact = (o: CueOptions) => clamp((o.speed ?? 0) / 1800);

export const CUES: Record<string, Cue> = {
  "ui.hover": {
    level: 14,
    rule: { gap: 0.05, max: 2 },
    play: (v, t, _o, r) => v.pluck(t, note(r, [10, 11, 12]), 0.022, 0.06, 0),
  },
  "ui.press": {
    level: 3,
    rule: { gap: 0.03 },
    play: (v, t, _o, r) => {
      v.tick(t, 3200 + jitter(r, 300), 0.03);
      return v.pluck(t, note(r, [5, 6, 7]), 0.07, 0.12, 0.25);
    },
  },
  "plant.bloop": {
    level: 6,
    rule: { gap: 0.07, max: 3, priority: 1 },
    play: (v, t, o, r) => {
      const f = cents(hz(-3 + ((o.value ?? 0) % 4)), jitter(r, 10));
      v.glide(t, f * 0.55, f * 1.6, 0.12, 0.15);
      v.knock(t + 0.1, f * 2, 0.05, 0.09);
      return v.pluck(t + 0.13, f * 3, 0.035, 0.3, 0.15);
    },
  },
  "plant.leaf": {
    level: 6,
    rule: { gap: 0.03, max: 4, priority: 1 },
    play: (v, t, o, r) => {
      const f = cents(hz(o.value ?? 5), jitter(r, 4));
      v.knock(t, f * 4, 0.012, 0.03);
      v.bell(t, f * 2, 0.012, 0.5);
      return v.pluck(t, f, 0.07, 0.55, 0.35);
    },
  },
  "plant.pot": {
    level: 0.5,
    rule: { gap: 0.12, max: 2, priority: 1 },
    play: (v, t, _o, r) => {
      const f = cents(hz(-3), jitter(r, 6));
      v.knock(t, f * 1.5, 0.08, 0.06);
      v.bell(t, f * 2.76, 0.025, 0.9);
      v.bell(t + 0.004, f * 5.4, 0.012, 0.6);
      return v.bell(t, f, 0.07, 1.4);
    },
  },
  "plant.rustle": {
    level: 7.4,
    rule: { gap: 0.2, max: 1, priority: 1 },
    play: (v, t, _o, r) => {
      let end = t;
      for (let i = 0; i < 6; i++) end = Math.max(end, v.air(t + i * (0.05 + r() * 0.04), 1800 + r() * 2000, 3000 + r() * 2500, 0.035 * (1 - i * 0.12), 0.12, 2.4));
      return end;
    },
  },
  "plant.chirp": {
    level: 4,
    rule: { gap: 0.06, max: 3, priority: 1 },
    play: (v, t, _o, r) => {
      const f = cents(hz(13), jitter(r, 40));
      v.glide(t, f, f * 1.4, 0.04, 0.06);
      return v.glide(t + 0.09, f * 1.1, f * 1.6, 0.035, 0.07);
    },
  },
  "plant.plip": {
    level: 6,
    rule: { gap: 0.08, max: 2, priority: 1 },
    play: (v, t, _o, r) => {
      const f = cents(hz(10), jitter(r, 30));
      v.glide(t, f * 0.7, f * 1.8, 0.06, 0.07);
      return v.noise(t + 0.02, "highpass", 3500, 1, 0.025, 0.08);
    },
  },
  "plant.fold": {
    level: 7.3,
    rule: { gap: 0.2, max: 1, priority: 1 },
    play: (v, t, _o, r) => {
      v.tick(t, 2600 + jitter(r, 200), 0.05, 0.02);
      v.tick(t + 0.08, 3100 + jitter(r, 200), 0.05, 0.02);
      return v.air(t + 0.12, 600, 2400, 0.04, 0.5);
    },
  },
  "plant.yawn": {
    level: 5,
    rule: { gap: 0.3, max: 1, priority: 1 },
    play: (v, t, o) => {
      const [a, b] = o.kind === "wake" ? [hz(2), hz(5)] : [hz(4), hz(0)];
      return v.glide(t, a, b, 0.06, 0.45);
    },
  },
  "plant.chime": {
    level: 1.6,
    rule: { gap: 0.3, max: 1, priority: 1 },
    play: (v, t, _o, r) => run(v, t, [5, 7, 9, 10, 12], 0.07, 0.04, r, "bell", 0.9),
  },
  name: {
    level: 10,
    rule: { gap: 0.06 },
    play: (v, t, _o, r) => {
      const f = note(r, [2, 3, 4]);
      v.glide(t, f, f * 2, 0.07, 0.11);
      return v.pluck(t + 0.07, f * 3, 0.03, 0.1, 0);
    },
  },
  "panel.open": {
    level: 8,
    rule: { gap: 0.15, priority: 1 },
    play: (v, t, _o, r) => {
      v.air(t, 500, 2600, 0.035, 0.26);
      return run(v, t, [3, 5], 0.07, 0.055, r, "pluck", 0.22);
    },
  },
  "panel.close": {
    level: 10,
    rule: { gap: 0.15, priority: 1 },
    play: (v, t, _o, r) => {
      v.air(t, 2400, 500, 0.03, 0.22);
      return run(v, t, [5, 3], 0.07, 0.045, r, "pluck", 0.2);
    },
  },
  "secrets.open": {
    level: 4,
    rule: { gap: 0.15, priority: 1 },
    play: (v, t, _o, r) => {
      v.air(t, 700, 3200, 0.03, 0.3);
      return run(v, t, [8, 10, 12], 0.06, 0.04, r, "bell", 0.6);
    },
  },
  "secrets.close": {
    level: 8.5,
    rule: { gap: 0.15, priority: 1 },
    play: (v, t, _o, r) => {
      v.air(t, 3000, 600, 0.025, 0.24);
      return run(v, t, [10, 8], 0.06, 0.035, r, "bell", 0.4);
    },
  },
  "locked.rattle": {
    level: 12,
    rule: { gap: 0.25, priority: 1 },
    play: (v, t, _o, r) => {
      let end = t;
      for (let i = 0; i < 4; i++) {
        const at = t + i * (0.045 + r() * 0.015);
        v.tick(at, 2200 + r() * 900, 0.05 * (1 - i * 0.15), 0.02);
        end = Math.max(end, v.knock(at, cents(hz(-3), jitter(r, 25)), 0.06 * (1 - i * 0.15), 0.05));
      }
      return end;
    },
  },
  "locked.clunk": {
    level: 5.5,
    rule: { gap: 0.25, priority: 1 },
    play: (v, t, _o, r) => {
      v.noise(t, "lowpass", 600, 0.8, 0.08, 0.12);
      v.knock(t, cents(hz(-9), jitter(r, 15)), 0.13, 0.18);
      return v.knock(t + 0.11, cents(hz(-10), jitter(r, 15)), 0.07, 0.14);
    },
  },
  "locked.open": {
    level: 7.8,
    rule: { gap: 0.3, priority: 2 },
    play: (v, t, _o, r) => {
      v.tick(t, 2600 + jitter(r, 200), 0.04, 0.02);
      v.knock(t + 0.32, cents(hz(-5), jitter(r, 10)), 0.09, 0.12);
      v.tick(t + 0.42, 3400, 0.05, 0.02);
      return run(v, t + 0.6, [3, 7, 10], 0.07, 0.05, r, "bell", 0.8);
    },
  },
  "locked.sputter": {
    level: 9,
    rule: { gap: 0.4, priority: 1 },
    play: (v, t, _o, r) => {
      v.glide(t, hz(0), hz(-7), 0.06, 0.32);
      let end = t + 0.32;
      for (let i = 0; i < 5; i++) end = Math.max(end, v.noise(t + i * (0.06 + r() * 0.03), "bandpass", 700 - i * 90, 2, 0.06 * (1 - i * 0.16), 0.04));
      return end;
    },
  },
  "machine.flip": {
    rule: { gap: 0.08 },
    play: (v, t, _o, r) => {
      v.tick(t, 4200 + jitter(r, 300), 0.06, 0.015);
      return v.knock(t + 0.004, cents(hz(4), jitter(r, 15)), 0.09, 0.06);
    },
  },
  "machine.lid": {
    rule: { gap: 0.2 },
    play: (v, t, _o, r) => {
      v.air(t, 600, 1800, 0.03, 0.18);
      return v.knock(t, cents(hz(-2), jitter(r, 20)), 0.06, 0.09);
    },
  },
  "machine.off": {
    rule: { gap: 0.08, priority: 1 },
    play: (v, t, _o, r) => {
      v.tick(t, 3400 + jitter(r, 300), 0.07, 0.015);
      v.glide(t, hz(-5), hz(-3), 0.03, 0.12);
      return v.knock(t + 0.004, cents(hz(2), jitter(r, 15)), 0.1, 0.07);
    },
  },
  "machine.shut": {
    rule: { gap: 0.2 },
    play: (v, t, _o, r) => {
      v.noise(t, "lowpass", 500, 0.8, 0.06, 0.08);
      return v.knock(t, cents(hz(-7), jitter(r, 15)), 0.11, 0.14);
    },
  },
  "pocket.open": {
    level: 9,
    rule: { gap: 0.15, priority: 1 },
    play: (v, t, _o, r) => {
      v.knock(t, hz(0), 0.06, 0.1);
      return run(v, t + 0.03, [3, 5], 0.06, 0.045, r, "pluck", 0.18);
    },
  },
  "pocket.close": {
    level: 11,
    rule: { gap: 0.15, priority: 1 },
    play: (v, t, _o, r) => {
      run(v, t, [5, 3], 0.05, 0.035, r, "pluck", 0.14);
      return v.knock(t + 0.09, hz(-2), 0.05, 0.1);
    },
  },
  "pocket.find": {
    rule: { gap: 0.3, priority: 2 },
    play: (v, t, _o, r) => {
      v.knock(t, hz(-1), 0.05, 0.09);
      v.tick(t + 0.3, 6000, 0.02, 0.02);
      return run(v, t + 0.04, [5, 7, 8, 10], 0.075, 0.05, r, "bell", 1);
    },
  },
  "jukebox.add": {
    level: -1,
    rule: { gap: 0.3, priority: 2 },
    play: (v, t, _o, r) => run(v, t, [12, 16], 0.12, 0.05, r, "bell", 1.2),
  },
  "pocket.pick": {
    level: 16.5,
    rule: { gap: 0.05 },
    play: (v, t, _o, r) => v.pluck(t, note(r, [8, 10]), 0.04, 0.1, 0.2),
  },
  "pocket.whoosh": {
    level: 14.5,
    rule: { gap: 0.5 },
    play: (v, t) => v.air(t, 400, 3000, 0.035, 1.2, 0.9),
  },
  "type.key": {
    level: 23.5,
    rule: { gap: 0.012, max: 4 },
    play: (v, t, _o, r) => {
      v.tick(t, 3600 + jitter(r, 700), 0.03, 0.01);
      return v.pluck(t, note(r, [12, 13, 14, 15]), 0.014, 0.05, 0);
    },
  },
  "type.erase": {
    level: 25,
    rule: { gap: 0.012, max: 4 },
    play: (v, t, _o, r) => {
      v.tick(t, 1900 + jitter(r, 200), 0.03, 0.012);
      return v.pluck(t, note(r, [6, 7, 8]), 0.014, 0.05, 0);
    },
  },
  "type.right": {
    level: -1.5,
    rule: { gap: 0.4, priority: 2 },
    play: (v, t, _o, r) => {
      v.air(t, 800, 4000, 0.025, 0.4);
      return run(v, t, [5, 8, 10, 12], 0.055, 0.055, r, "bell", 1.1);
    },
  },
  "type.wrong": {
    level: 11,
    rule: { gap: 0.4 },
    play: (v, t, _o, r) => run(v, t, [4, 2], 0.1, 0.04, r, "pluck", 0.2),
  },
  "toy.grab": {
    level: 12,
    rule: { gap: 0.08 },
    play: (v, t, o, r) => {
      const base = hz(o.kind === "moon" ? -2 : 1);
      v.glide(t, cents(base, jitter(r, 20)), base * 1.5, 0.05, 0.12);
      return v.knock(t, base, 0.03, 0.08);
    },
  },
  "toy.throw": {
    level: 16.5,
    rule: { gap: 0.1 },
    play: (v, t, o) => {
      const s = impact(o);
      return v.air(t, 300, 900 + 2400 * s, 0.015 + 0.05 * s, 0.25 + 0.25 * s, 0.8);
    },
  },
  "toy.poke": {
    level: 13,
    rule: { gap: 0.06 },
    play: (v, t, o, r) => {
      const f = note(r, o.kind === "moon" ? [0, 1] : [3, 4]);
      v.glide(t, f, f * 1.33, 0.05, 0.09);
      return v.pluck(t + 0.05, f * 2, 0.025, 0.12, 0);
    },
  },
  "toy.bump": {
    level: 9,
    rule: { gap: 0.05, max: 3 },
    play: (v, t, o, r) => {
      const s = impact(o);
      const base = o.kind === "moon" ? -5 : -1;
      const f = cents(hz(base + Math.round(s * 5)), jitter(r, 10));
      if (o.kind !== "moon") v.bell(t, f * 2, 0.01 + 0.04 * s, 0.25);
      return v.knock(t, f, 0.02 + 0.13 * s, 0.07 + 0.08 * s);
    },
  },
  "moon.near": {
    rule: { gap: 0.1 },
    play: (v, t, o) => {
      const step = -11 + 2 * (o.value ?? 1);
      v.glide(t, hz(step - 1), hz(step), 0.06, 0.55);
      return v.bell(t + 0.05, hz(step + 5), 0.014, 0.7);
    },
  },
  "toy.clash": {
    level: 6.5,
    rule: { gap: 0.07, max: 2 },
    play: (v, t, o, r) => {
      const s = impact(o);
      v.knock(t, cents(hz(-1 + Math.round(s * 3)), jitter(r, 10)), 0.03 + 0.1 * s, 0.1);
      return run(v, t + 0.005, [pick(r, [8, 9]), 10 + Math.round(s * 2)], 0.012, 0.015 + 0.04 * s, r, "bell", 0.35 + 0.3 * s);
    },
  },
  "face.scatter": {
    level: 13.5,
    rule: { gap: 0.3, priority: 1 },
    play: (v, t, _o, r) => {
      v.air(t, 3200, 700, 0.025, 0.5);
      let end = t;
      for (let i = 0; i < 7; i++) end = Math.max(end, v.pluck(t + r() * 0.35, note(r, [10, 11, 12, 13, 14, 15, 16]), 0.012 + r() * 0.012, 0.08, 0));
      return end;
    },
  },
  "face.fling": {
    level: 22.5,
    rule: { gap: 0.05 },
    play: (v, t, _o, r) => {
      let end = t;
      for (let i = 0; i < 3; i++) end = Math.max(end, v.pluck(t + r() * 0.12, note(r, [12, 13, 14, 15]), 0.012, 0.07, 0));
      return end;
    },
  },
  "travel.go": {
    level: 14.5,
    rule: { gap: 0.5, priority: 2 },
    play: (v, t, o) => {
      const dur = o.kind === "calm" ? 0.22 : 0.76;
      v.air(t, 220, 2200, 0.05, dur, 0.8);
      return v.glide(t, hz(-5), hz(5), 0.04, dur);
    },
  },
  "travel.back": {
    level: 14.5,
    rule: { gap: 0.5, priority: 2 },
    play: (v, t, o) => {
      const dur = o.kind === "calm" ? 0.22 : 0.76;
      v.air(t, 2200, 260, 0.045, dur, 0.8);
      return v.glide(t, hz(5), hz(-5), 0.035, dur);
    },
  },
  route: {
    level: 6,
    rule: { gap: 0.4 },
    play: (v, t, _o, r) => run(v, t + 0.05, [0, 5], 0.09, 0.035, r, "bell", 0.9),
  },
  "tile.hover": {
    level: 15.5,
    rule: { gap: 0.04, max: 2 },
    play: (v, t, _o, r) => v.pluck(t, note(r, [12, 13, 14]), 0.018, 0.05, 0),
  },
  "tile.open": {
    level: 4.5,
    rule: { gap: 0.15, priority: 1 },
    play: (v, t, _o, r) => {
      v.air(t, 600, 2800, 0.03, 0.3);
      return run(v, t, [5, 8], 0.07, 0.05, r, "bell", 0.6);
    },
  },
  "tile.close": {
    level: 10.5,
    rule: { gap: 0.15, priority: 1 },
    play: (v, t, _o, r) => {
      v.air(t, 2600, 600, 0.025, 0.26);
      return run(v, t, [8, 5], 0.07, 0.04, r, "pluck", 0.2);
    },
  },
  "zoom.detent": {
    level: 16.5,
    rule: { gap: 0.025, max: 3 },
    play: (v, t, o) => v.pluck(t, hz(5 + Math.round(o.value ?? 0)), 0.02, 0.05, 0.4),
  },
  "zoom.limit": {
    level: 7.5,
    rule: { gap: 0.25 },
    play: (v, t, o) => v.knock(t, hz((o.value ?? 0) > 0 ? 3 : -2), 0.05, 0.09),
  },
  "view.reset": {
    level: 9.5,
    rule: { gap: 0.3, priority: 1 },
    play: (v, t, _o, r) => {
      v.air(t, 2400, 400, 0.03, 0.45);
      return run(v, t, [10, 8, 7, 5], 0.06, 0.035, r, "pluck", 0.18);
    },
  },
  reset: {
    level: 13,
    rule: { gap: 0.5, priority: 2 },
    play: (v, t, _o, r) => {
      v.air(t, 3000, 300, 0.035, 0.6);
      return run(v, t, [12, 10, 8, 7, 5, 3, 0], 0.05, 0.035, r, "pluck", 0.22);
    },
  },
  "party.on": {
    level: 10,
    rule: { gap: 0.3, priority: 1 },
    play: (v, t, _o, r) => run(v, t, [5, 7, 8, 10, 12], 0.045, 0.04, r, "bell", 0.5),
  },
  "party.horn": {
    level: 7.5,
    rule: { gap: 1, priority: 2 },
    play: (v, t, _o, r) => {
      const toot = (at: number, f0: number, f1: number, dur: number, gain: number) => {
        for (const k of [1, 2, 3, 4]) v.glide(at, f0 * k, f1 * k, gain / k, dur);
        return v.noise(at, "bandpass", f0 * 3, 6, gain * 0.5, dur, f1 * 3);
      };
      v.noise(t, "highpass", 2400, 0.7, 0.05, 0.08);
      v.air(t, 900, 4200, 0.03, 0.5);
      toot(t + 0.02, hz(2), hz(4), 0.13, 0.05);
      toot(t + 0.19, hz(4), hz(9), 0.55, 0.06);
      return run(v, t + 0.62, [7, 9, 10, 12, 15], 0.055, 0.045, r, "bell", 0.6);
    },
  },
  "party.off": {
    level: 16.5,
    rule: { gap: 0.3, priority: 1 },
    play: (v, t, _o, r) => run(v, t, [10, 8, 5], 0.06, 0.035, r, "pluck", 0.2),
  },
  choir: {
    level: 10,
    rule: { gap: 0.08, max: 4 },
    play: (v, t, o) => v.pluck(t, hz(Math.floor((o.value ?? 0) * 6) % 6), 0.025, 1.4, 0),
  },
  "arcade.move": {
    level: 16.5,
    rule: { gap: 0.03, max: 2 },
    play: (v, t, o, r) => {
      v.tick(t, 1500 + (o.value ?? 0) * 120 + jitter(r, 60), 0.02, 0.01);
      return v.pluck(t, hz(10 + Math.round(o.value ?? 0)), 0.02, 0.04, 0);
    },
  },
  "arcade.pickup": {
    level: 10.5,
    rule: { gap: 0.04, max: 3, priority: 1 },
    play: (v, t, o, r) => run(v, t, [5 + Math.round(o.value ?? 0), 7 + Math.round(o.value ?? 0)], 0.045, 0.045, r, "pluck", 0.18),
  },
  "arcade.hit": {
    level: 15.5,
    rule: { gap: 0.03, max: 3 },
    play: (v, t, o, r) => v.pluck(t, note(r, [5 + Math.round(o.value ?? 0)]), 0.04, 0.12, 0.5),
  },
  "arcade.hurt": {
    level: 6,
    rule: { gap: 0.15, priority: 2 },
    play: (v, t, _o, r) => {
      v.knock(t, hz(-3), 0.09, 0.16);
      return run(v, t + 0.03, [3, 0], 0.07, 0.05, r, "pluck", 0.2);
    },
  },
  "arcade.wrong": {
    level: 14.5,
    rule: { gap: 0.06, max: 2 },
    play: (v, t, _o, r) => v.knock(t, cents(hz(-1), jitter(r, 20)), 0.06, 0.08),
  },
  "arcade.level": {
    level: 10,
    rule: { gap: 0.3, priority: 2 },
    play: (v, t, _o, r) => run(v, t, [5, 7, 10], 0.07, 0.045, r, "bell", 0.6),
  },
  "arcade.start": {
    level: 13.5,
    rule: { gap: 0.3, priority: 1 },
    play: (v, t, _o, r) => run(v, t, [0, 5], 0.08, 0.04, r, "bell", 0.5),
  },
  "arcade.over": {
    level: 10,
    rule: { gap: 0.5, priority: 3 },
    play: (v, t, _o, r) => {
      v.glide(t, hz(5), hz(-2), 0.06, 0.5);
      return run(v, t + 0.1, [4, 2, 0, -3], 0.1, 0.05, r, "pluck", 0.3);
    },
  },
  "arcade.win": {
    level: 5.5,
    rule: { gap: 0.5, priority: 3 },
    play: (v, t, _o, r) => run(v, t, [5, 7, 10, 12, 15], 0.07, 0.05, r, "bell", 0.9),
  },
  recursion: {
    level: 17.5,
    rule: { gap: 0.08 },
    play: (v, t, o, r) => {
      const f = hz(10 - (Math.round(o.value ?? 0) % 10));
      v.glide(t, f * 2, f, 0.04, 0.14);
      return v.knock(t + 0.1, cents(hz(-3), jitter(r, 15)), 0.04, 0.08);
    },
  },
  "clap.stadium": {
    level: 3.5,
    rule: CLAP_RULE,
    play: (v, t, o, r) => {
      const g = o.gain ?? 1;
      v.glide(t, 150 + jitter(r, 12), 62, 0.16 * g, 0.1);
      v.noise(t, "bandpass", 950 + jitter(r, 120), 0.9, 0.12 * g, 0.06);
      v.noise(t + 0.011, "bandpass", 1350 + jitter(r, 150), 1, 0.08 * g, 0.05);
      return v.noise(t + 0.014, "lowpass", 1600, 0.5, 0.035 * g, 0.34, 420);
    },
  },
  "clap.snap": {
    level: 15,
    rule: CLAP_RULE,
    play: (v, t, o, r) => {
      const g = o.gain ?? 1;
      v.noise(t, "highpass", 3800 + jitter(r, 300), 0.7, 0.05 * g, 0.035);
      v.pluck(t, 1650 + jitter(r, 90), 0.025 * g, 0.03, 0);
      return v.tick(t, 2700 + jitter(r, 250), 0.16 * g, 0.022);
    },
  },
  "clap.block": {
    level: 5.5,
    rule: CLAP_RULE,
    play: (v, t, o, r) => {
      const g = o.gain ?? 1;
      const f = note(r, [11, 12, 13, 14, 15]);
      v.tick(t, f * 2.7, 0.05 * g, 0.012);
      return v.knock(t, f, 0.12 * g, 0.075);
    },
  },
  "clap.bubble": {
    level: 7.5,
    rule: CLAP_RULE,
    play: (v, t, o, r) => {
      const g = o.gain ?? 1;
      const f = 330 + r() * 160;
      v.glide(t, f, f * 2.8, 0.11 * g, 0.065);
      return v.pluck(t + 0.05, f * 2.8, 0.025 * g, 0.04, 0);
    },
  },
  "clap.bell": {
    level: 4,
    rule: CLAP_RULE,
    play: (v, t, o, r) => {
      const g = o.gain ?? 1;
      v.tick(t, 6000, 0.02 * g, 0.008);
      return v.bell(t, note(r, [15, 16, 17, 18, 19]), 0.05 * g, 0.42);
    },
  },
  "clap.crowd": {
    level: 16.5,
    rule: CLAP_RULE,
    play: (v, t, o, r) => {
      const g = o.gain ?? 1;
      let end = t;
      for (let i = 0; i < 6; i++) end = Math.max(end, v.noise(t + r() * 0.075, "bandpass", 700 + r() * 1300, 1.2, (0.05 + 0.05 * r()) * g, 0.03 + 0.025 * r()));
      return Math.max(end, v.noise(t, "lowpass", 1200, 0.5, 0.02 * g, 0.22, 500));
    },
  },
};
