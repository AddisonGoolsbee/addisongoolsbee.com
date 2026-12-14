import { centre } from "./common.mjs";

const tid = async (h, id) => {
  const b = await h.page.getByTestId(id).first().boundingBox({ timeout: 4000 }).catch(() => null);
  return b && [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)];
};
const boxOf = async (h, id) => {
  const b = await h.page.getByTestId(id).first().boundingBox({ timeout: 4000 }).catch(() => null);
  return b && [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
};
const fired = (h) => h.page.evaluate(() => (window.__sfx?.fired ?? []).slice()).catch(() => null);
const plain = (h) =>
  h.page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("pocket") ?? "{}");
    const f = p.found ?? [];
    return { items: p.items ?? [], found: f.filter((x) => !x.startsWith("word:")), words: f.filter((x) => x.startsWith("word:")).length, keys: (document.documentElement.dataset.keys ?? "").split(" ").filter(Boolean).length };
  });
const blurbStart = async (h) => {
  await h.page.getByTestId("blurb").first().waitFor({ timeout: 60000 });
  await h.sleep(5000);
};
const typeHere = async (h, word) => {
  await h.page.mouse.click(5, h.H - 10);
  await h.sleep(400);
  await h.type(word, 140);
};
const hfButton = async (h) => {
  const b = await h.page.getByRole("button", { name: "Clap", exact: true }).first().boundingBox().catch(() => null);
  return b && [b.x + b.width / 2, b.y + b.height / 2];
};

async function chrome(h, place) {
  const r = await h.page.evaluate(() => {
    const out = { speakers: [], homes: [], pouch: null };
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot) walk(el.shadowRoot);
        const r = el.getBoundingClientRect();
        if (r.width < 2) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none") continue;
        const b = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
        if (el.dataset?.testid === "sound-toggle") out.speakers.push(b);
        if (el.dataset?.testid === "pocket-pouch") out.pouch = b;
        const t = (el.textContent ?? "").trim();
        if ((el.tagName === "A" || el.tagName === "BUTTON") && /^(←\s*)?home$/i.test(t)) out.homes.push({ b, t });
      }
    };
    walk(document);
    return out;
  });
  h.mark("chrome " + place, { url: new URL(h.page.url()).pathname, ...r });
  await h.shot("chrome-" + place.replace(/\W+/g, "-"));
  return r;
}

async function highFive(h) {
  await h.goto("/");
  await blurbStart(h);
  await chrome(h, "home");
  const at = await hfButton(h);
  h.mark("high five button", at);
  await h.move(...at, 6);
  await h.sound("before");
  await h.sleep(1500);
  for (let i = 1; i <= 12; i++) {
    await h.sound("high five " + i);
    await h.page.mouse.down();
    await h.sleep(60);
    await h.page.mouse.up();
    await h.sleep(i === 10 ? 2500 : 700);
    if (i >= 9 && i <= 11) await h.shot("hf-" + i);
    h.mark("cues after " + i, (await fired(h))?.filter((c) => !/^ui\./.test(c)).slice(-4));
  }
  await h.sound("after");
  await h.sleep(2000);
  h.mark("pocket", await plain(h));
}

async function shortcuts(h) {
  await h.goto("/");
  await blurbStart(h);
  await h.shot("start");
  const before = await plain(h);
  h.mark("pocket before", before);
  const keys = [
    ["undo", "Control+z"],
    ["undo again", "Control+z"],
    ["redo", "Control+y"],
    ["redo shift", "Control+Shift+z"],
    ["bold", "Control+b"],
    ["italic", "Control+i"],
    ["save", "Control+s"],
  ];
  for (const [name, k] of keys) {
    await h.page.keyboard.press(k);
    await h.sleep(1800);
    await h.shot(name.replace(/\s/g, "-"));
    const p = await plain(h);
    h.mark(name, { found: p.found.filter((x) => !before.found.includes(x)), items: p.items.filter((x) => !before.items.includes(x)), blurbLen: (await h.page.getByTestId("blurb").first().innerText().catch(() => "")).length });
  }
}

async function crack(h) {
  await h.goto("/");
  await blurbStart(h);
  await typeHere(h, "moon");
  await h.sleep(1500);
  for (let i = 1; i <= 6 && !h.page.url().includes("/moon"); i++) {
    const t0 = Date.now();
    const m = await tid(h, "moon");
    await h.click(...m, { steps: 4 });
    await h.sleep(500);
    h.mark("click " + i, await h.page.evaluate(() => ({ crack: document.querySelector("[data-testid=moon]")?.dataset.crack ?? null, url: location.pathname })));
    await h.shot("crack-" + i);
    await h.sleep(Math.max(0, 4000 - (Date.now() - t0)));
  }
  await h.sleep(6000);
  h.mark("url", new URL(h.page.url()).pathname);
  if (h.page.url().includes("/moon")) {
    await h.page.getByTestId("moon-world").waitFor({ timeout: 60000 }).catch(() => null);
    await h.sleep(4000);
    await chrome(h, "moon");
  }
}

async function party(h) {
  await h.goto("/");
  await blurbStart(h);
  h.mark("fps home", await h.fpsNow(4000));
  await typeHere(h, "party");
  await h.sleep(3000);
  await h.shot("party-3s");
  for (const s of [5, 15, 30]) h.mark("fps party " + s, await h.fpsNow(5000));
  await h.shot("party-late");
  await chrome(h, "party");
  const hf = await hfButton(h);
  if (hf) {
    await h.move(...hf, 5);
    for (let i = 0; i < 6; i++) {
      await h.page.mouse.down();
      await h.sleep(50);
      await h.page.mouse.up();
      await h.sleep(250);
    }
    h.mark("fps party after high fives", await h.fpsNow(4000));
  }
  await h.move(640, 400, 10);
  h.mark("fps party mouse still", await h.fpsNow(4000));
}

async function recursion(h) {
  await h.goto("/");
  await blurbStart(h);
  const at = [1, 50, 99, 100];
  let n = 1;
  for (; n <= 100; n++) {
    const ch = (await h.census()).find((i) => i.text === "changelog");
    if (!ch) {
      h.mark("no changelog nav at", n);
      await h.shot("lost-nav-" + n);
      return;
    }
    await h.click(...centre(ch), { steps: 3 });
    await h.sleep(1200);
    const card = await tid(h, "changelog-card-active");
    if (!card) {
      h.mark("no active card at", n);
      await h.shot("lost-card-" + n);
      return;
    }
    await h.click(...card, { steps: 3 });
    await h.sleep(n > 95 ? 3500 : 1600);
    if (at.includes(n)) {
      await h.shot("depth-" + n);
      h.mark("depth " + n, { url: new URL(h.page.url()).pathname, fps: await h.fpsNow(1500) });
    }
  }
  await h.sleep(4000);
  await h.shot("depth-100-settled");
  const sx = () => h.page.evaluate(() => ({ x: scrollX, w: document.documentElement.scrollWidth, vw: innerWidth }));
  h.mark("before sideways", await sx());
  await h.move(640, 420, 5);
  for (const [label, dx, dy, shift] of [
    ["wheel right", 120, 0, false],
    ["wheel left", -120, 0, false],
    ["shift wheel", 0, 120, true],
    ["wheel down", 0, 120, false],
  ]) {
    if (shift) await h.page.keyboard.down("Shift");
    for (let i = 0; i < 12; i++) {
      await h.page.mouse.wheel(dx, dy);
      await h.sleep(80);
    }
    if (shift) await h.page.keyboard.up("Shift");
    await h.sleep(800);
    await h.shot(label.replace(/\s/g, "-"));
    h.mark(label, { scroll: await sx(), fps: await h.fpsNow(1500) });
  }
  await h.page.mouse.move(900, 420);
  await h.page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await h.page.mouse.move(900 - i * 40, 420);
    await h.sleep(30);
  }
  await h.page.mouse.up();
  await h.sleep(800);
  await h.shot("drag-left");
  h.mark("drag left", { scroll: await sx(), fps: await h.fpsNow(1500) });
}

const scrollerOf = (h) =>
  h.page.evaluate(() => {
    const bottom = document.querySelector("[data-testid=page-bottom]");
    let el = bottom?.parentElement ?? document.querySelector("[data-testid=blurb]");
    while (el && el !== document.body) {
      const cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 4) break;
      el = el.parentElement;
    }
    if (!el || el === document.body) return null;
    const r = el.getBoundingClientRect();
    return { top: el.scrollTop, h: el.scrollHeight, ch: el.clientHeight, left: el.scrollLeft, w: el.scrollWidth, cw: el.clientWidth, bar: getComputedStyle(el).scrollbarWidth, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
  });
const present = (h) =>
  h.page.evaluate(() =>
    ["page-blink", "page-bottom", "page-deep", "page-wide", "page-machine", "machine", "machine-note", "machine-switch", "secrets-extras", "secrets-found", "secrets-last"].map((id) => {
      const el = document.querySelector(`[data-testid=${id}]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const vis = r.width > 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(el).visibility !== "hidden";
      return { id, vis, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], len: (el.textContent ?? "").trim().length };
    }).filter(Boolean),
  );
const jar = (h) =>
  h.page.evaluate(() => {
    const names = document.cookie.split(";").map((c) => c.trim().split("=")[0]).filter(Boolean);
    return { cookies: names.length, pct20: names.some((n) => n.includes("%20")), local: Object.keys(localStorage).length, session: Object.keys(sessionStorage).length };
  });

async function secretsPage(h) {
  await h.goto("/");
  await blurbStart(h);
  h.mark("jar at start", await jar(h));
  const nav = await h.page.getByRole("button", { name: "secrets" }).first().boundingBox().catch(() => null);
  h.mark("secrets nav", nav && [Math.round(nav.x), Math.round(nav.y), Math.round(nav.width), Math.round(nav.height)]);
  await h.move(nav.x + nav.width / 2, nav.y + nav.height / 2, 8);
  await h.sleep(600);
  h.mark("cursor on secrets nav", await h.page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [nav.x + nav.width / 2, nav.y + nav.height / 2]));
  await h.click(nav.x + nav.width / 2, nav.y + nav.height / 2, { steps: 2 });
  await h.sleep(2500);
  await h.shot("secrets-open");
  h.mark("present open", await present(h));
  h.mark("scroller open", await scrollerOf(h));
  const b = (await boxOf(h, "blurb")) ?? [100, 200, 500, 400];
  await h.move(b[0] + b[2] / 2, b[1] + b[3] / 2, 6);
  for (let round = 1; round <= 8; round++) {
    for (let i = 0; i < 8; i++) {
      await h.page.mouse.wheel(0, 120);
      await h.sleep(70);
    }
    await h.sleep(500);
    const s = await scrollerOf(h);
    const p = await present(h);
    h.mark("scroll " + round * 8, { s, bottom: p.find((x) => x.id === "page-bottom") });
    if (round % 2 === 0) await h.shot("scrolled-" + round * 8);
    if (p.find((x) => x.id === "page-bottom" && x.vis)) break;
  }
  await h.shot("at-bottom");
  const word = await h.page.evaluate(() => {
    const t = (document.querySelector("[data-testid=page-bottom]")?.textContent ?? "").match(/[A-Za-z]{3,}/g) ?? [];
    return t.sort((a, b) => b.length - a.length)[0] ?? "";
  });
  h.mark("bottom shows a word", { letters: word.length });
  if (word) {
    await h.page.mouse.click(5, h.H - 10);
    await h.sleep(400);
    await h.page.keyboard.type(word.toLowerCase(), { delay: 140 });
    await h.sleep(3000);
    await h.shot("typed-bottom-word");
    h.mark("present after bottom word", await present(h));
    h.mark("scroller after bottom word", await scrollerOf(h));
    h.mark("jar after bottom word", await jar(h));
  }
  const b2 = (await boxOf(h, "blurb")) ?? b;
  await h.move(b2[0] + b2[2] / 2, b2[1] + b2[3] / 2, 6);
  for (let round = 1; round <= 6; round++) {
    for (let i = 0; i < 8; i++) {
      await h.page.mouse.wheel(120, 0);
      await h.sleep(70);
    }
    await h.sleep(500);
    h.mark("sideways " + round * 8, { s: await scrollerOf(h), machine: (await present(h)).find((x) => x.id === "page-machine") });
    await h.shot("sideways-" + round * 8);
    if ((await present(h)).find((x) => x.id === "page-machine" && x.vis)) break;
  }
  await h.page.keyboard.down("Shift");
  for (let i = 0; i < 16; i++) {
    await h.page.mouse.wheel(0, 120);
    await h.sleep(70);
  }
  await h.page.keyboard.up("Shift");
  await h.sleep(600);
  await h.shot("shift-wheel");
  h.mark("after shift wheel", { s: await scrollerOf(h), present: await present(h) });
  const pm = await tid(h, "page-machine");
  h.mark("page-machine", pm);
  if (pm && pm[0] > 0 && pm[0] < h.W) {
    await h.click(...pm, { steps: 5 });
    await h.sleep(3000);
    await h.shot("machine-opened");
    h.mark("present after machine", await present(h));
    h.mark("pages", h.page.context().pages().map((p) => new URL(p.url()).pathname));
    const sw = await tid(h, "machine-switch");
    if (sw) {
      for (let i = 1; i <= 5; i++) {
        await h.sound("machine switch " + i);
        await h.click(...sw, { steps: 3 });
        await h.sleep(1500);
        await h.shot("switch-" + i);
        h.mark("switch " + i, { present: (await present(h)).filter((x) => /machine/.test(x.id)), pocket: await plain(h) });
      }
    }
  }
  h.mark("jar at end", await jar(h));
  h.mark("pocket at end", await plain(h));
}

async function phoneTriple(h) {
  await h.goto("/");
  await blurbStart(h);
  await h.shot("phone-start");
  const p = await boxOf(h, "particle-portrait");
  h.mark("portrait", p);
  const at = p ? [p[0] + p[2] / 2, p[1] + p[3] / 2] : [195, 600];
  if (p && (p[1] > h.H - 40 || p[1] + p[3] < 40)) {
    await h.swipe(195, 700, 195, 300, 500);
    await h.sleep(800);
  }
  const q = await boxOf(h, "particle-portrait");
  const pt = q ? [q[0] + q[2] / 2, q[1] + q[3] / 2] : at;
  h.mark("portrait now", q);
  for (const gap of [120, 400]) {
    for (let i = 0; i < 3; i++) {
      await h.tap(...pt);
      await h.sleep(gap);
    }
    await h.sleep(1200);
    await h.shot("triple-" + gap);
    const st = await h.page.evaluate(() => {
      const a = document.activeElement;
      return { tag: a?.tagName, type: a?.getAttribute("type"), mode: a?.getAttribute("inputmode"), vv: Math.round(visualViewport?.height ?? 0) };
    });
    h.mark("after triple tap " + gap, st);
    if (st.tag === "INPUT" || st.tag === "TEXTAREA") {
      await h.type("moon", 160);
      await h.page.keyboard.press("Enter");
      await h.sleep(2500);
      await h.shot("typed-moon-in-field");
      h.mark("pocket after moon", await plain(h));
      h.mark("moon box", await boxOf(h, "moon"));
      break;
    }
  }
}

async function places(h) {
  await h.goto("/");
  await blurbStart(h);
  await chrome(h, "home");
  const proj = (await h.census()).find((i) => i.text === "projects");
  await h.click(...centre(proj), { steps: 4 });
  await h.sleep(8000);
  await chrome(h, "projects");
  let home = (await h.census()).find((i) => /home/i.test(i.text) || /home/i.test(i.label));
  h.mark("projects way home", home && { text: home.text, label: home.label, box: home.box });
  if (home) {
    await h.click(...centre(home), { steps: 4 });
    await h.sleep(7000);
  }
  h.mark("after projects home", new URL(h.page.url()).pathname);
  const ch = (await h.census()).find((i) => i.text === "changelog");
  if (ch) {
    await h.click(...centre(ch), { steps: 4 });
    await h.sleep(1800);
    await chrome(h, "changelog");
    const links = (await h.census("changelog")).filter((i) => i.tag === "a" && /\/v\d/.test(i.href));
    h.mark("past version links", links.map((l) => l.href));
    for (const l of links.slice(0, 4)) {
      const now = (await h.census()).find((i) => i.href === l.href);
      if (!now) {
        const c2 = (await h.census()).find((i) => i.text === "changelog");
        if (c2) {
          await h.click(...centre(c2), { steps: 3 });
          await h.sleep(1500);
        }
      }
      const tgt = (await h.census()).find((i) => i.href === l.href);
      if (!tgt) continue;
      await h.click(...centre(tgt), { steps: 4 });
      await h.sleep(6000);
      await chrome(h, "past " + l.href);
      const back = (await h.census()).find((i) => /home|back|←/i.test(i.text) || /home|back/i.test(i.label));
      h.mark("past way back " + l.href, back && { text: back.text.slice(0, 20), label: back.label, href: back.href });
      if (back) {
        await h.click(...centre(back), { steps: 4 });
        await h.sleep(6000);
      } else await h.page.goBack();
      await h.sleep(1000);
      h.mark("after past " + l.href, new URL(h.page.url()).pathname);
    }
  }
  await h.page.goto(new URL("/nope-not-a-page", h.page.url()).href);
  await h.sleep(5000);
  await chrome(h, "404");
}

export const sessions = [
  { name: "highfive10", audio: true, run: highFive },
  { name: "shortcuts", run: shortcuts },
  { name: "crack4s", run: crack },
  { name: "party", run: party },
  { name: "recursion100", run: recursion },
  { name: "secrets-page", audio: true, run: secretsPage },
  { name: "phone-triple", device: "phone", run: phoneTriple },
  { name: "places", run: places },
];
