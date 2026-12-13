import { toMoon, lock, turn, pitch, pano, where, centre, text } from "./common.mjs";

const byText = async (h, re, label = "c") => (await h.census(label)).find((i) => re.test(i.text || i.label));
const buttons = (c) => c.filter((i) => i.tag === "button" || i.tag === "a" || i.role === "button").map((i) => [(i.text || i.label).slice(0, 30), i.box]);

async function homeRest(h) {
  await h.goto("/");
  await h.sleep(6000);
  const ch = await byText(h, /^changelog$/);
  await h.click(...centre(ch));
  await h.sleep(2500);
  for (let i = 0; i < 6; i++) {
    await h.move(1040, 600);
    await h.wheel(400, 1);
    await h.sleep(500);
  }
  await h.shot("changelog-bottom");
  const v01 = await byText(h, /^Version 0\.1/, "cl");
  h.mark("v01 card", v01?.box);
  await h.click(...centre(v01));
  await h.sleep(5000);
  await h.shot("v01");
  h.mark("v01 url", h.page.url());
  await h.sleep(20000);
  await h.shot("v01-25s");
  h.mark("v01 buttons", buttons(await h.census("v01")));
  await h.page.goBack();
  await h.sleep(5000);
  await h.shot("back-from-v01");
  h.mark("back url", h.page.url());
  const proj = await byText(h, /^projects$/);
  await h.click(...centre(proj));
  await h.sleep(10000);
  await h.shot("projects");
  h.mark("projects buttons", buttons(await h.census("projects")));
  await h.drag(640, 400, 420, 460, { ms: 1000 });
  await h.sleep(1500);
  await h.shot("projects-dragged");
  await h.move(640, 400);
  await h.wheel(-250, 6, 150);
  await h.sleep(1500);
  await h.shot("projects-wheel-in");
  await h.click(640, 400);
  await h.sleep(3000);
  await h.shot("projects-card");
  h.mark("card url", h.page.url());
  h.mark("card buttons", buttons(await h.census("card")));
  await h.page.keyboard.press("Escape");
  await h.sleep(2500);
  await h.shot("card-escape");
  h.mark("url after escape", h.page.url());
  const home = await byText(h, /^(← )?Home$/, "proj2");
  if (home) {
    await h.click(...centre(home));
    await h.sleep(6000);
    await h.shot("projects-home");
    h.mark("url after home", h.page.url());
  }
  await h.goto("/nope/not-here");
  await h.sleep(6000);
  await h.shot("404");
  const c = await h.census("404");
  h.mark("404 buttons", buttons(c));
  const boop = c.find((i) => /Boop/.test(i.text + i.label));
  if (boop) {
    await h.click(...centre(boop));
    await h.sleep(2500);
    await h.shot("404-boop");
  }
  const take = (await h.census("404b")).find((i) => /Take me home/.test(i.text));
  if (take) {
    await h.click(...centre(take));
    await h.sleep(5000);
    await h.shot("404-home");
    h.mark("url", h.page.url());
  }
  h.mark("storage", await h.storage());
}

async function phone2(h) {
  await h.goto("/");
  await h.sleep(7000);
  for (let i = 0; i < 3; i++) {
    await h.tap(195, 1400 / 2);
    await h.sleep(110);
  }
  await h.sleep(1500);
  await h.shot("triple-tap-portrait");
  h.mark("after triple tap", buttons(await h.census("tt")));
  h.mark("focused", await h.page.evaluate(() => document.activeElement?.tagName + " " + (document.activeElement?.getAttribute("inputmode") ?? "")));
  await h.type("moon", 180);
  await h.sleep(2000);
  await h.shot("typed-moon");
  h.mark("storage typed", await h.storage());
  const m = (await h.census("typed")).find((i) => i.id === "moon");
  h.mark("moon box", m?.box);
  for (let n = 1; n <= 6 && !h.page.url().includes("/moon"); n++) {
    await h.tap(...centre(m));
    await h.sleep(1200);
    await h.shot("moon-tap" + n);
  }
  h.mark("url after taps", h.page.url());
  if (h.page.url().includes("/moon")) {
    await h.sleep(10000);
    await h.shot("phone-moon");
    h.mark("phone moon hud", (await h.census("pm")).filter((i) => i.label || i.text).map((i) => [(i.text || i.label).slice(0, 20), i.box]));
    await h.swipe(300, 400, 120, 400, 600);
    await h.sleep(800);
    await h.shot("phone-moon-swiped");
  }
  await h.page.goto(h.page.url().replace(/\/[^/]*$/, "/"));
  await h.sleep(6000);
  await h.shot("home-portrait");
  await h.page.setViewportSize({ width: 844, height: 390 });
  await h.sleep(5000);
  await h.shot("landscape");
  await h.page.setViewportSize({ width: 390, height: 844 });
  await h.sleep(6000);
  await h.shot("portrait-again");
  h.mark("layout", await h.page.evaluate(() => ({ iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, vv: visualViewport?.width })));
}

async function arcade(h) {
  await h.goto("/arcade");
  await h.sleep(10000);
  await h.shot("arcade");
  h.mark("hud", buttons(await h.census("a")));
  await lock(h);
  await pano(h, "arcade", 6);
  await h.hold("KeyW", 2500);
  await h.shot("walked");
  await h.census("near");
  await h.page.mouse.down();
  await h.sleep(100);
  await h.page.mouse.up();
  await h.sleep(3000);
  await h.shot("clicked-cabinet");
  h.mark("after click", { url: h.page.url(), b: buttons(await h.census("cab")) });
  await h.press("Space");
  await h.press("ArrowUp", 3);
  await h.sleep(2000);
  await h.shot("cabinet-keys");
  await h.page.keyboard.press("Escape");
  await h.sleep(2000);
  await h.shot("cabinet-escape");
  h.mark("after esc", buttons(await h.census("cab2")));
  for (const d of [60, 60, 60]) {
    await lock(h);
    await turn(h, d);
    await h.hold("KeyW", 1800);
    await h.page.mouse.down();
    await h.sleep(100);
    await h.page.mouse.up();
    await h.sleep(3000);
    await h.shot("cab-" + d + "-" + Math.round(h.t()));
    await h.page.keyboard.press("Escape");
    await h.sleep(1500);
  }
  const home = (await h.census("end")).find((i) => /Home/.test(i.text));
  await h.click(...centre(home));
  await h.sleep(6000);
  await h.shot("arcade-home");
  h.mark("url", h.page.url());
  h.mark("storage", await h.storage());
}

async function party(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.page.mouse.click(5, h.H - 10);
  await h.type("party", 150);
  await h.sleep(4000);
  await h.shot("typed-party");
  h.mark("after party", { b: buttons(await h.census("p")), t: text(await h.text(), 200) });
  await h.sleep(6000);
  await h.shot("party-10s");
}

export const sessions = [
  { name: "home-rest2", run: homeRest },
  { name: "phone2", device: "phone", run: phone2 },
  { name: "arcade", run: arcade },
  { name: "party-guess", run: party },
];
