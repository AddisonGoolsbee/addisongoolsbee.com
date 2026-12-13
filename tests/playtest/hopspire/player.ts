import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { createRig, REACH } from "../../../src/worlds/arcade/games/hopspire/rig";
import { jump, search, settle, type Jump } from "./search";

type Plan = { jumps: Jump[]; lands: { x: number; y: number }[] };
type Ctx = { deadline: number; note(s: string): void; shot(name: string): Promise<void>; game: ReturnType<Page["getByTestId"]> };

const plan: Plan = JSON.parse(readFileSync(process.env.HOPSPIRE_PLAN ?? "tests/playtest/hopspire/plan.json", "utf8"));
const near = (x: number, y: number, l: { x: number; y: number }) => Math.abs(x - l.x) < 0.7 && Math.abs(y - l.y) < 0.35;
const wait = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

export async function play(page: Page, { deadline, note, shot, game }: Ctx) {
  const box = (await game.boundingBox())!;
  const y = box.y + box.height * 0.45;
  const at = (aim: number) => box.x + box.width * (0.1 + 0.8 * ((Math.max(-REACH, Math.min(REACH, aim)) / REACH + 1) / 2));
  const read = async () => {
    const v = await game.evaluate((el) => ({ ...el.dataset }));
    return { mode: v.mode, x: Number(v.x), h: Number(v.height), peak: Number(v.peak), section: v.section, falls: Number(v.falls), state: v.state, time: Number(v.time) };
  };
  let k = 0;
  let queue: Jump[] = [];
  let jumps = 0;
  let reroutes = 0;
  let lastSection = "";
  let shots = 0;
  let first = true;
  let pending = "";
  let pos = await read();
  await page.mouse.move(at(0), y);
  await page.mouse.down();
  const until = async (pred: (s: Awaited<ReturnType<typeof read>>) => boolean, ms: number) => {
    const end = Date.now() + ms;
    let prevH = Infinity;
    let falling = false;
    while (Date.now() < end) {
      const s = await read();
      if (pred(s)) return s;
      if (s.mode === "air") {
        if (s.h < prevH - 0.02) falling = true;
        else if (falling && s.h > prevH + 0.05) return { ...s, mode: "bounce" };
        prevH = s.h;
      }
      await wait(4);
    }
    return read();
  };
  while (Date.now() < deadline) {
    pos = await until((s) => s.mode === "planted" || s.state === "summit", 8000);
    if (pos.state === "summit") {
      note(`summit at ${pos.time}s`);
      await shot("summit");
      break;
    }
    const plantedAt = Date.now();
    if (pos.section !== lastSection) {
      note(`section ${pos.section} height ${pos.h} falls ${pos.falls}`);
      lastSection = pos.section;
      if (shots++ < 12) pending = pos.section;
    }
    let j: Jump | undefined = queue.shift();
    if (!j && first) {
      first = false;
      j = plan.jumps[0];
    }
    if (!j) {
      if (k < plan.lands.length && near(pos.x, pos.h, plan.lands[k])) k++;
      else {
        let m = -1;
        for (let i = plan.lands.length - 1; i >= 0; i--) if (near(pos.x, pos.h, plan.lands[i])) {
          m = i;
          break;
        }
        if (m >= 0) k = m + 1;
        else if (pos.mode === "planted") {
          reroutes++;
          const from = settle(createRig(pos.x, pos.h + 0.05));
          const found = search(from, 50, (n) => n.mode === "planted" && plan.lands.some((l) => near(n.fx, n.fy, l) && l.y >= pos.h - 0.3));
          queue = found.path.map((p) => p.jump);
          note(`off route at ${pos.x},${pos.h}: ${queue.length ? `${queue.length} jumps back` : "no way back, hopping"}`);
          await page.mouse.up();
          await wait(20);
          await page.mouse.down();
          continue;
        }
      }
      j = plan.jumps[Math.min(k, plan.jumps.length - 1)];
    }
    if (pos.mode === "bounce") {
      await page.mouse.move(at(j.air), y);
      jumps++;
      continue;
    }
    await page.mouse.move(at(j.aim), y, { steps: 2 });
    await wait(plantedAt + j.hold * 1000 - 18 - Date.now());
    await page.mouse.up();
    jumps++;
    await wait(120);
    await page.mouse.move(at(j.air), y, { steps: 2 });
    await page.mouse.down();
    await until((s) => s.mode === "air", 300);
    if (pending) {
      await shot(pending);
      pending = "";
    }
  }
  await page.mouse.up();
  const end = await read();
  return { peak: end.peak, height: end.h, falls: end.falls, time: end.time, jumps, reroutes, section: end.section };
}
