import { lock, turn, pitch, pano, where, centre, text } from "./common.mjs";
import { labels, click } from "./moon3.mjs";

const buttons = (c) => c.filter((i) => i.tag === "button" || i.tag === "a" || i.role === "button").map((i) => [(i.text || i.label).slice(0, 30), i.box]);

async function party(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.page.mouse.click(5, h.H - 10);
  for (let round = 1; round <= 10; round++) {
    await h.type("party", 120);
    await h.sleep(round % 3 === 0 ? 1500 : 6000);
    await h.shot(`in-${round}`);
    const c = await h.census("in" + round);
    const nav = c.find((i) => i.text === "party");
    h.mark("in " + round, { nav: !!nav, n: c.length });
    if (round % 2 === 0 && nav) {
      await h.click(...centre(nav));
      await h.sleep(3500);
      await h.shot(`out-nav-${round}`);
    } else {
      await h.page.mouse.click(5, h.H - 10);
      await h.type("party", 120);
      await h.sleep(3500);
      await h.shot(`out-typed-${round}`);
    }
    const c2 = await h.census("out" + round);
    h.mark("out " + round, { navParty: !!c2.find((i) => i.text === "party"), blurb: !!c2.find((i) => i.id === "blurb"), canv: c2.filter((i) => i.tag === "canvas").map((i) => i.id) });
  }
  await h.sleep(3000);
  await h.shot("final");
  h.mark("storage", await h.storage());
}

async function pills(h) {
  for (const p of ["/moon", "/vault", "/galaxy", "/station", "/arcade", "/lab"]) {
    await h.goto(p);
    await h.sleep(9000);
    await lock(h);
    await h.hold("KeyW", 800);
    await h.page.keyboard.press("Escape");
    await h.sleep(800);
    const o = await h.observed();
    const home = (await h.census("pill" + p.slice(1))).find((i) => /Home/.test(i.text));
    h.mark("pill " + p, { locked: o?.locked, home: home?.box });
    if (home) {
      await h.click(...centre(home));
      await h.sleep(5000);
    }
    await h.shot("after-pill" + p.replace("/", "-"));
    h.mark("url after pill " + p, h.page.url().split("4782")[1]);
  }
}

async function arcadeEdge(h) {
  await h.goto("/arcade");
  await h.sleep(10000);
  await lock(h);
  await turn(h, 180);
  await h.hold("KeyW", 6000);
  await h.sleep(3000);
  await h.shot("fell");
  await pano(h, "below", 6);
  await pitch(h, 40);
  await h.shot("look-up");
  await pitch(h, -40);
  for (let i = 0; i < 4; i++) {
    await h.hold(["KeyW", "Space"], 2500);
    await turn(h, 45);
    await h.shot("wander-" + i);
  }
  h.mark("labels", await labels(h, "lb"));
  await h.page.keyboard.press("Escape");
  h.mark("url", h.page.url());
}

export const sessions = [
  { name: "party10", run: party },
  { name: "home-pills", run: pills },
  { name: "arcade-edge", run: arcadeEdge },
];
