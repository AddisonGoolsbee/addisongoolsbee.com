import { it } from "vitest";
import { createBot } from "../../../src/worlds/arcade/games/tidewarden/bots";
import { create, mulberry32, step, take } from "../../../src/worlds/arcade/games/tidewarden/sim";

it("profile", () => {
  let tStep = 0;
  let tBot = 0;
  let steps = 0;
  let foes = 0;
  let bolts = 0;
  let shots = 0;
  for (let i = 0; i < 20; i++) {
    const s = create(1000 + i);
    const bot = createBot("competent", mulberry32(7 + i));
    while (!s.over && s.t < 420) {
      const a = performance.now();
      const inp = bot.input(s);
      const b = performance.now();
      step(s, inp);
      take(s);
      tStep += performance.now() - b;
      tBot += b - a;
      steps++;
      foes += s.foes.length;
      bolts += s.bolts.length;
      shots += s.shots.length;
    }
  }
  console.log(`steps ${steps} step ${(tStep * 1000 / steps).toFixed(2)}us bot ${(tBot * 1000 / steps).toFixed(2)}us avg foes ${(foes / steps).toFixed(1)} bolts ${(bolts / steps).toFixed(1)} shots ${(shots / steps).toFixed(1)}`);
}, 300_000);
