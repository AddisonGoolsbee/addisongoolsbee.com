import { toMoon, lock, turn } from "./common.mjs";
import { navTo, hud } from "./nav.mjs";
import { click } from "./moon3.mjs";
import { pitchTo } from "./r2finds.mjs";
import { toDoor } from "./r2crates.mjs";

const R = 36;
const len = (a) => Math.hypot(...a);
const norm = (a) => a.map((v) => v / len(a));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rot = (v, axis, ang) => {
  const c = Math.cos(ang), s = Math.sin(ang), k = cross(axis, v), d = dot(axis, v) * (1 - c);
  return v.map((x, i) => x * c + k[i] * s + axis[i] * d);
};
const tangent = (v, up) => v.map((x, i) => x - up[i] * dot(v, up));
const surfacePoint = (origin, heading, arc) => {
  const up = norm(origin);
  return rot(up, norm(cross(up, norm(tangent(heading, up)))), arc);
};
const UP = norm([0.18, -0.55, 1]);
const FWD = norm(cross(Math.abs(UP[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], UP));
const approach = (i, r) => surfacePoint(UP, rot(FWD, UP, (i / 7) * Math.PI * 2), r / R).map((v) => v * R);

const STARTS = [22, 23, 25, 28, 30, 31, 34];
const towerOf = (id) => {
  const n = Number(id.split("-")[1]);
  let t = 0;
  STARTS.forEach((v, i) => n >= v && (t = i));
  return t;
};
const pocket = (h) => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}"));
const hover = (h) => h.page.evaluate(() => document.querySelector("[data-testid=moon-world]")?.dataset.hover ?? "");
const hasKey = async (h) => JSON.stringify((await pocket(h)).items ?? []).includes("moon-key");

async function seekJug(h, skip) {
  await pitchTo(h, -70);
  await turn(h, -60, 250);
  let dir = 1;
  for (let p = -70; p <= 10; p += 8) {
    for (let i = 0; i <= 15; i++) {
      const hv = await hover(h);
      if (/jug/.test(hv) && !skip.has(hv)) return hv;
      if (i < 15) {
        await turn(h, dir * 8, 80);
        await h.sleep(90);
      }
    }
    dir = -dir;
    await pitchTo(h, p + 8);
  }
  return null;
}

async function henge(h) {
  await toMoon(h);
  await lock(h);
  if ((await hud(h)).flag === "held") {
    await pitchTo(h, -40);
    await click(h);
    await h.sleep(800);
    await pitchTo(h, 0);
  }
  await navTo(h, UP.map((v) => v * R), { stop: 2.5, label: "to henge", maxMs: 240000 });
  const thrown = new Set();
  const done = new Set();
  for (let pass = 0; pass < 3 && !(await hasKey(h)); pass++) {
    for (let i = 0; i < 7 && !(await hasKey(h)); i++) {
      if (done.has(i)) continue;
      const r = await navTo(h, approach(i, 4.4), { stop: 1.7, label: `to tower ${i}`, maxMs: 60000 });
      h.mark(`at tower ${i}`, { d: r && r.d, pos: (await hud(h)).pos });
      const jug = await seekJug(h, thrown);
      h.mark(`jug ${i}`, jug);
      if (!jug) continue;
      await click(h);
      await h.sleep(700);
      if ((await hud(h)).held !== "jug") {
        h.mark(`no grab ${i}`, await hud(h));
        continue;
      }
      thrown.add(jug);
      done.add(towerOf(jug));
      h.mark(`lit ${towerOf(jug)}`, [...done]);
      await pitchTo(h, 20);
      await h.sound(`throw ${pass}.${i} ${jug}`);
      await click(h);
      await h.sleep(2500);
      await h.shot(`thrown-${pass}-${i}`);
      h.mark(`after ${i}`, { items: (await pocket(h)).items, found: (await pocket(h)).found });
    }
  }
  await h.sleep(2500);
  const key = await hasKey(h);
  h.mark("brass key", { key, pocket: await pocket(h) });
  await h.shot("after-henge");
  if (!key) return;
  await toDoor(h, { start: false });
  await h.sound("tap door with key");
  await click(h);
  await h.sleep(2500);
  await h.shot("door-with-key");
  h.mark("after key tap", { hud: await hud(h), pocket: await pocket(h) });
  for (let i = 0; i < 4; i++) {
    await h.hold("KeyW", 700);
    await h.sleep(300);
    h.mark("in " + i, { hud: await hud(h) });
  }
  await h.shot("in-room");
  await pitchTo(h, 10);
  let star = "";
  for (let k = 0; k < 24 && !/star|billing/.test(star); k++) {
    await turn(h, 15, 120);
    await h.sleep(150);
    star = await hover(h);
  }
  h.mark("star", star);
  if (star) {
    await click(h);
    await h.sleep(2000);
    await h.shot("star-tapped");
  }
  await h.hold("KeyW", 2500);
  await h.sleep(2000);
  h.mark("end", { url: h.page.url(), hud: await hud(h), pocket: await pocket(h) });
  await h.shot("end");
}

export const sessions = [{ name: "henge-door", audio: true, run: henge }];
