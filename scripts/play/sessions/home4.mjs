const centre = (it) => [it.box[0] + it.box[2] / 2, it.box[1] + it.box[3] / 2];
const byId = async (h, id, label = id) => (await h.census(label)).find((i) => i.id === id);
const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

function stackWarnings() {
  const seen = [];
  const warn = console.warn;
  console.warn = (...args) => {
    seen.push({ text: String(args[0]).slice(0, 200), stack: new Error().stack });
    warn.apply(console, args);
  };
  Object.defineProperty(window, "__warned", { value: () => seen });
}

async function persona(h) {
  return h.page.evaluate(() => document.querySelector("[data-testid=name]")?.textContent?.trim());
}

async function toSandwich(h, phone) {
  const name = await byId(h, "name", "pre");
  if (phone) await h.tap(...centre(name));
  else await h.click(...centre(name));
  await h.sleep(1500);
  h.mark("persona", await persona(h));
}

async function typeMoon(h, phone) {
  if (!phone) await h.click(5, h.H - 10);
  await h.type("moon", 160);
  await h.sleep(1500);
}

async function underMoon(h) {
  return h.page.evaluate(() => {
    const m = document.querySelector("canvas[data-testid=moon]").getBoundingClientRect();
    const x = m.left + m.width / 2;
    const y = m.top + m.height / 2;
    const top = document.elementFromPoint(x, y);
    const card = document.querySelector("[data-testid=blurb]").getBoundingClientRect();
    return {
      moon: [x | 0, y | 0],
      card: [card.left | 0, card.top | 0, card.right | 0, card.bottom | 0],
      cardHasMoon: x > card.left && x < card.right && y > card.top && y < card.bottom,
      top: top && `${top.tagName.toLowerCase()}${top.dataset.testid ? "#" + top.dataset.testid : ""}.${String(top.className).slice(0, 40)}`,
      inCard: !!top?.closest("[data-testid=blurb]"),
    };
  });
}

async function moonTaps(h, phone) {
  h.mark("under moon", await underMoon(h));
  await h.shot("typed-moon");
  const m = await byId(h, "moon", "moon");
  let n = 0;
  while (n < 8 && !h.page.url().includes("/moon")) {
    n++;
    if (phone) await h.tap(...centre(m));
    else await h.click(...centre(m), { steps: 2 });
    const crack = await h.page.evaluate(() => document.querySelector("canvas[data-testid=moon]")?.dataset.crack).catch(() => "gone");
    h.mark("tap " + n, { crack, url: h.page.url() });
    await h.sleep(700);
  }
  await h.sleep(4000);
  h.mark("moon taps", { n, url: h.page.url() });
  await h.shot("after-taps");
}

const moonRun = (phone, sandwich) => async (h) => {
  await h.goto("/");
  await h.sleep(6000);
  if (sandwich) await toSandwich(h, phone);
  await typeMoon(h, phone);
  await moonTaps(h, phone);
};

const rotations = (sandwich) => async (h) => {
  await h.goto("/");
  await h.sleep(6000);
  if (sandwich) await toSandwich(h, true);
  await typeMoon(h, true);
  const bad = [];
  for (let i = 1; i <= 20; i++) {
    await h.page.setViewportSize(LANDSCAPE);
    await h.sleep(2500);
    if (i <= 2 || i % 5 === 0) await h.shot(`r${i}-land`);
    await h.page.setViewportSize(PORTRAIT);
    await h.sleep(2500);
    const dom = await h.page.evaluate(() => {
      const c = document.querySelector("[data-testid=blurb]")?.getBoundingClientRect();
      return { w: innerWidth, h: innerHeight, sky: document.querySelector(".sky")?.getBoundingClientRect().height, card: c && [c.left | 0, c.top | 0, c.right | 0, c.bottom | 0] };
    });
    const p = await h.shot(`r${i}-back`);
    if (dom.w !== 390 || dom.h !== 844 || !dom.card || dom.card[2] > 390) bad.push({ i, dom });
    h.mark("back " + i, { dom, p: p.split("/").at(-1) });
  }
  h.mark("rotations wrong in the DOM", bad);
};

async function sizeProbe(h) {
  return h.page.evaluate(() => {
    const wide = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.right > 396 && r.width > 0) wide.push(`${el.tagName.toLowerCase()}${el.dataset.testid ? "#" + el.dataset.testid : ""} ${getComputedStyle(el).position} ${r.left | 0},${r.top | 0} ${r.width | 0}x${r.height | 0} .${String(el.className).slice(0, 50)}`);
    }
    return { w: innerWidth, h: innerHeight, vv: visualViewport && [visualViewport.width | 0, visualViewport.height | 0, +visualViewport.scale.toFixed(2)], sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, wide: wide.slice(0, 12) };
  });
}

const probe = (page) => async (h) => {
  if (page) {
    await h.goto("/");
    await h.sleep(6000);
    if (page === "sandwich") await toSandwich(h, true);
    await typeMoon(h, true);
  } else await h.page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;background:#246;color:#fff;font:20px sans-serif">plain page</body>');
  const stuck = [];
  for (let i = 1; i <= 20; i++) {
    await h.page.setViewportSize(LANDSCAPE);
    await h.sleep(2500);
    await h.page.setViewportSize(PORTRAIT);
    let first = null;
    let ok = null;
    for (let k = 0; k < 40; k++) {
      await h.sleep(250);
      const s = await sizeProbe(h);
      if (s.w === 390) {
        ok = k * 250;
        break;
      }
      first ??= s;
    }
    h.mark(`back ${i}`, { settledMs: ok, first });
    if (ok === null || first) {
      stuck.push(i);
      await h.shot(`r${i}-stuck`);
    }
  }
  h.mark("rotations not at 390 at the first look", stuck);
};

async function tour(h) {
  await h.page.addInitScript(stackWarnings);
  await h.goto("/");
  await h.sleep(6000);
  await toSandwich(h, false);
  const logo = (await h.census("logo")).find((i) => i.label === "home");
  await h.click(...centre(logo));
  await h.sleep(1500);
  h.mark("persona after logo", await persona(h));
  let items = await h.census("pre-changelog");
  await h.click(...centre(items.find((i) => i.text === "changelog")));
  await h.sleep(2500);
  await h.shot("changelog");
  await h.wheel(500, 4, 300);
  await h.sleep(800);
  await h.page.keyboard.press("Escape");
  await h.sleep(1500);
  h.mark("warned after changelog", (await h.page.evaluate(() => window.__warned())).map((w) => w.text));
  items = await h.census("pre-secrets");
  await h.click(...centre(items.find((i) => i.text === "secrets")));
  await h.sleep(2500);
  await h.shot("secrets");
  h.mark("warned after secrets", (await h.page.evaluate(() => window.__warned())).map((w) => w.text));
  await h.wheel(600, 4, 200);
  await h.sleep(800);
  items = await h.census("in-secrets");
  await h.click(...centre(items.find((i) => i.text === "secrets")));
  await h.sleep(1500);
  const warned = await h.page.evaluate(() => window.__warned());
  h.mark("warnings", warned.length);
  for (const w of warned) h.mark("warn", w);
}

async function chevron(h) {
  const sizes = [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [414, 896],
    [430, 932],
  ];
  for (const [width, height] of sizes) {
    await h.page.setViewportSize({ width, height });
    await h.goto("/");
    await h.sleep(5000);
    const at = await h.page.evaluate(() => {
      const c = document.querySelector("[data-testid=blurb-more]")?.getBoundingClientRect();
      if (!c) return null;
      const hits = [];
      const walker = document.createTreeWalker(document.querySelector(".blurb-scroll"), NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const r = document.createRange();
        r.selectNodeContents(n);
        for (const b of r.getClientRects()) if (b.right > c.left && b.left < c.right && b.bottom > c.top && b.top < c.bottom) hits.push(n.textContent.trim().slice(0, 30));
      }
      return { chevron: [c.left | 0, c.top | 0, c.width | 0, c.height | 0], textUnder: hits };
    });
    h.mark(`chevron ${width}x${height}`, at);
    await h.shot(`chevron-${width}x${height}`);
  }
}

async function firstVisit(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.shot("landed");
  const items = await h.census("first");
  h.mark("first visit", items.map((i) => [i.tag, i.id || i.label || i.text, i.href, i.cursor, i.box]));
  h.mark("text", await h.text());
}

const party = (width, height) => async (h) => {
  await h.page.setViewportSize({ width, height });
  await h.goto("/");
  await h.sleep(6000);
  await h.click(6, height - 10);
  await h.type("party", 160);
  await h.sleep(3500);
  await h.shot("party");
  const at = await h.page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((e) => e.textContent.trim() === "past versions of the site");
    const r = b.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    const card = document.querySelector("[data-testid=blurb]");
    return { link: [x | 0, y | 0, r.width | 0, r.height | 0], top: top && `${top.tagName.toLowerCase()}.${String(top.className).slice(0, 60)}`, linkOnTop: top === b, cardTransform: getComputedStyle(card).transform, cardClass: card.className.slice(-40), opacity: getComputedStyle(card).opacity };
  });
  h.mark("past versions in party", at);
  await h.click(at.link[0], at.link[1]);
  await h.sleep(2000);
  await h.shot("clicked-past-versions");
  h.mark("changelog open", await h.page.evaluate(() => !!document.querySelector("[data-testid=changelog]")));
};

export const sessions = [
  { name: "b007-party-1440", run: party(1440, 900) },
  { name: "b007-party-1280", run: party(1280, 800) },
  { name: "b003-phone-sandwich", device: "phone", run: moonRun(true, true) },
  { name: "b003-phone-addison", device: "phone", run: moonRun(true, false) },
  { name: "b003-desk-sandwich", run: moonRun(false, true) },
  { name: "b003-desk-addison", run: moonRun(false, false) },
  { name: "b004-rot-sandwich", device: "phone", run: rotations(true) },
  { name: "b004-rot-addison", device: "phone", run: rotations(false) },
  { name: "b004-probe-plain", device: "phone", run: probe(null) },
  { name: "b004-probe-sandwich", device: "phone", run: probe("sandwich") },
  { name: "b004-probe-addison", device: "phone", run: probe("addison") },
  { name: "b001-tour", run: tour },
  { name: "b002-chevron", device: "phone", run: chevron },
  { name: "first-desk", run: firstVisit },
  { name: "first-phone", device: "phone", run: firstVisit },
];
