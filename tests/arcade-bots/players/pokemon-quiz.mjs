import { readFileSync } from "node:fs";

const RAW = /const RAW = "([^"]+)"/.exec(readFileSync(new URL("../../../src/worlds/arcade/games/pokemon-quiz/names.ts", import.meta.url), "utf8"))[1];
const NAMES = RAW.split("|").map((t) => t.replace(/^\+/, "").replace(/#\d+/, "").replace(/!$/, ""));
const CUTS = [151, 251, 386, 493, 649, 721, 809];
const KNOW = [0.95, 0.85, 0.75, 0.65, 0.55, 0.47, 0.4];
const SAY = (n) => n.replace(/(^|\s)(\S)/g, (_m, a, b) => a + b.toUpperCase());

export default async function play(page, { until, log }) {
  const game = page.getByTestId("pokemon-quiz");
  const wait = (ms) => page.waitForTimeout(ms);
  const attr = (k) => game.getAttribute(`data-${k}`);
  let runs = 0;
  while (Date.now() < until) {
    const state = await attr("state");
    if (state === "intro" || state === "over") {
      if (state === "over") log(`run ${++runs}: named ${await attr("score")}`);
      await wait(state === "intro" ? 3500 : 2500);
      await page.keyboard.press("Enter");
      continue;
    }
    if (state === "paused") {
      await page.keyboard.press("Enter");
      continue;
    }
    const next = Number(await attr("next"));
    const gen = CUTS.findIndex((c) => next <= c);
    await wait(900 + Math.random() * 2200);
    if (Math.random() < KNOW[gen]) {
      const name = SAY(NAMES[next - 1]);
      if (Math.random() < 0.04) {
        await page.keyboard.type(name.slice(0, 2) + "x", { delay: 125 });
        await wait(700);
      }
      await page.keyboard.type(name, { delay: 125 });
    } else if (Math.random() < 0.5 && (await attr("hearts")) !== "1") {
      await page.keyboard.type("???", { delay: 400 });
      await wait(900);
      await page.keyboard.type(SAY(NAMES[next - 1]), { delay: 160 });
    } else {
      await page.keyboard.type(SAY(NAMES[Math.min(808, next + 2 + Math.floor(Math.random() * 20))]), { delay: 125 });
    }
    await wait(300);
    await page.keyboard.press("Enter");
  }
  log(`runs finished: ${runs}, last state ${await attr("state")} at ${await attr("score")}`);
}
