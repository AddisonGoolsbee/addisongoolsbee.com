import { centre } from "./common.mjs";

const box = (h, sel) =>
  h.page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  }, sel);

const layout = async (h) => ({
  blurb: await box(h, "[data-testid=blurb]"),
  name: await box(h, "[data-testid=name]"),
  moon: await box(h, "[data-testid=moon]"),
  portrait: await box(h, "[data-testid=particle-portrait]"),
  logo: await box(h, "a[aria-label=home]"),
  scroll: await h.page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight]),
});

async function blurb(h) {
  await h.goto("/");
  await h.sleep(7000);
  await h.shot("landed");
  h.mark("layout", await layout(h));
  await h.wheel(400, 4, 150);
  await h.sleep(1200);
  await h.shot("scrolled");
  h.mark("layout scrolled", await layout(h));
}

async function blurbPhone(h) {
  await h.goto("/");
  await h.sleep(7000);
  await h.shot("landed");
  h.mark("layout", await layout(h));
  await h.swipe(195, 650, 195, 250, 400);
  await h.sleep(1200);
  await h.shot("swiped");
  h.mark("layout swiped", await layout(h));
}

async function throwMoon(h, label, to) {
  const m = await box(h, "[data-testid=moon]");
  const [x0, y0] = [m[0] + m[2] / 2, m[1] + m[3] / 2];
  await h.move(x0, y0);
  await h.page.mouse.down();
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    await h.page.mouse.move(x0 + ((to[0] - x0) * i) / steps, y0 + ((to[1] - y0) * i) / steps);
    await h.sleep(16);
  }
  await h.page.mouse.up();
  for (let i = 0; i < 5; i++) {
    await h.sleep(800);
    await h.shot(`${label}-${i}`);
    h.mark(`${label} moon`, await box(h, "[data-testid=moon]"));
  }
}

async function moonThrow(h) {
  await h.goto("/");
  await h.sleep(7000);
  h.mark("layout", await layout(h));
  await throwMoon(h, "behind-card", [870, 420]);
  await throwMoon(h, "onto-portrait", [260, 430]);
  await throwMoon(h, "card-centre-slow", [800, 300]);
  await h.sleep(3000);
  await h.shot("rest");
  h.mark("rest moon", await box(h, "[data-testid=moon]"));
}

async function logoHover(h) {
  await h.goto("/");
  await h.sleep(7000);
  const l = await box(h, "a[aria-label=home]");
  const at = [l[0] + l[2] / 2, l[1] + l[3] / 2];
  for (let round = 1; round <= 2; round++) {
    await h.move(at[0], at[1]);
    for (let s = 0; s <= 14; s += 1) {
      if (s % 2 === 0) await h.shot(`hover${round}-${s}s`);
      await h.sleep(1000);
    }
    h.mark(`after hover ${round}`, await h.page.evaluate(() => ({ loose: document.querySelectorAll("[data-loose]").length, url: location.pathname, logo: !!document.querySelector("a[aria-label=home] img") })));
    await h.move(700, 760);
    for (let s = 0; s < 6; s++) {
      await h.sleep(1000);
      await h.shot(`after${round}-${s}s`);
    }
  }
  h.mark("storage", await h.storage());
}

async function moonCrack(h) {
  await h.goto("/");
  await h.sleep(7000);
  const m = await box(h, "[data-testid=moon]");
  const at = [m[0] + m[2] / 2, m[1] + m[3] / 2];
  await h.move(at[0], at[1]);
  await h.sleep(2500);
  await h.shot("moon-hover");
  h.mark("hover text near moon", await h.page.evaluate(([x, y]) => {
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      const t = (el.childElementCount === 0 ? el.textContent : "").trim();
      if (t && r.width > 0 && Math.abs(r.x + r.width / 2 - x) < 160 && Math.abs(r.y + r.height / 2 - y) < 120 && getComputedStyle(el).opacity !== "0") out.push(t.slice(0, 40));
    }
    return out;
  }, at));
  h.mark("title attrs", await h.page.evaluate(() => [...document.querySelectorAll("[title]")].map((e) => e.getAttribute("title"))));
  await h.page.mouse.click(5, h.H - 10);
  await h.type("moon", 140);
  await h.sleep(1500);
  for (let i = 1; i <= 5 && !h.page.url().includes("/moon"); i++) {
    const b = await box(h, "[data-testid=moon]");
    await h.click(b[0] + b[2] / 2, b[1] + b[3] / 2);
    await h.sleep(700);
    h.mark(`click ${i}`, await h.page.evaluate(() => ({ crack: document.querySelector("[data-testid=moon]")?.dataset.crack, url: location.pathname })));
    await h.shot(`crack-${i}`);
    await h.sleep(900);
  }
  await h.sleep(8000);
  await h.shot("after-clicks");
  h.mark("url", h.page.url());
}

async function navOrder(h) {
  await h.goto("/");
  await h.sleep(7000);
  const top = (await h.census("nav")).filter((i) => i.box[1] < 70 && i.box[3] < 80).sort((a, b) => a.box[0] - b.box[0]);
  h.mark("nav", top.map((i) => ({ text: i.text, label: i.label, x: i.box[0] })));
  await h.shot("nav");
}

async function crackPace(h, gap) {
  await h.goto("/");
  await h.sleep(7000);
  await h.page.mouse.click(5, h.H - 10);
  await h.type("moon", 140);
  await h.sleep(1500);
  h.mark("after word", await h.page.evaluate(() => document.querySelector("[data-testid=moon]")?.dataset.crack));
  for (let i = 1; i <= 6 && !h.page.url().includes("/moon"); i++) {
    const b = await box(h, "[data-testid=moon]");
    await h.click(b[0] + b[2] / 2, b[1] + b[3] / 2);
    h.mark(`click ${i} at ${gap} ms`, await h.page.evaluate(() => ({ crack: document.querySelector("[data-testid=moon]")?.dataset.crack, url: location.pathname })));
    await h.sleep(gap);
  }
  await h.sleep(6000);
  await h.shot("end");
  h.mark("url", h.page.url());
}

async function versions(h) {
  for (const v of ["/v0_1", "/v0_2"]) {
    await h.goto(v);
    await h.sleep(6000);
    await h.shot("cold" + v.replace("/", "-"));
    const c = await h.census("v" + v.slice(1));
    const back = c.filter((i) => /back|←|arrow|home|return/i.test(i.text + i.label + i.id) || i.href === "/");
    h.mark("back candidates " + v, back.map((b) => ({ text: b.text, label: b.label, href: b.href, box: b.box })));
    if (back[0]) {
      await h.click(...centre(back[0]));
      await h.sleep(5000);
      await h.shot("after-back" + v.replace("/", "-"));
      h.mark("url after back " + v, h.page.url());
    }
  }
  await h.goto("/");
  await h.sleep(6000);
  const ch = (await h.census("home")).find((i) => i.text === "changelog");
  await h.click(...centre(ch));
  await h.sleep(2000);
  await h.shot("changelog");
  const links = (await h.census("changelog")).filter((i) => /0\.[12]|v0/.test(i.text + i.href));
  h.mark("version links", links.map((l) => ({ text: l.text, href: l.href })));
  const v1 = links.find((l) => /0\.1/.test(l.text + l.href));
  if (v1) {
    await h.click(...centre(v1));
    await h.sleep(6000);
    await h.shot("via-changelog-0.1");
    const back = (await h.census("v01b")).filter((i) => /back|←|arrow|home|return/i.test(i.text + i.label + i.id) || i.href === "/");
    h.mark("back candidates via changelog", back.map((b) => ({ text: b.text, label: b.label, href: b.href, box: b.box })));
    if (back[0]) {
      await h.click(...centre(back[0]));
      await h.sleep(5000);
      await h.shot("back-from-0.1");
      h.mark("url", h.page.url());
    }
  }
}

async function projectsHome(h) {
  await h.goto("/");
  await h.sleep(7000);
  const p = (await h.census("home")).find((i) => i.text === "projects");
  await h.click(...centre(p));
  await h.sleep(9000);
  await h.shot("projects");
  const c = await h.census("projects");
  const home = c.find((i) => /^(← )?home$/i.test(i.text.trim()) || /^home$/i.test(i.label));
  h.mark("home control", home && { text: home.text, label: home.label, box: home.box });
  if (!home) return;
  await h.click(...centre(home));
  const shots = [];
  for (let i = 0; i < 24; i++) {
    shots.push(await h.shot(`out-${String(i).padStart(2, "0")}`));
    await h.sleep(120);
  }
  await h.sleep(3000);
  await h.shot("home-after");
  h.mark("url", h.page.url());
}

export const sessions = [
  { name: "blurb-1280", run: blurb },
  { name: "blurb-1920", device: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }, run: blurb },
  { name: "blurb-2560", device: { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 }, run: blurb },
  { name: "blurb-390", device: "phone", run: blurbPhone },
  { name: "moon-throw", run: moonThrow },
  { name: "logo-hover", run: logoHover },
  { name: "moon-crack", run: moonCrack },
  { name: "nav-order", run: navOrder },
  { name: "crack-400", run: (h) => crackPace(h, 400) },
  { name: "crack-1200", run: (h) => crackPace(h, 1200) },
  { name: "versions", run: versions },
  { name: "projects-home", frameEvery: 250, run: projectsHome },
];
