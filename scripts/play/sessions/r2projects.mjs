import { centre } from "./common.mjs";

const state = (h) =>
  h.page.evaluate(() => {
    const c = document.querySelector("[data-testid=projects-canvas]");
    const d = c?.dataset ?? {};
    return { pose: d.pose, depth: d.depth, hovered: d.hovered, out: d.out, url: location.pathname };
  });

async function step(h, label, fn) {
  await fn();
  await h.sleep(1200);
  await h.shot(label);
  h.mark(label, await state(h));
}

async function drag(h, dx, dy, n = 1, ms = 500) {
  for (let i = 0; i < n; i++) {
    await h.drag(640 - dx / 2, 420 - dy / 2, 640 + dx / 2, 420 + dy / 2, { steps: 20, ms });
    await h.sleep(250);
  }
}

async function projects(h) {
  await h.goto("/");
  await h.sleep(6000);
  const p = (await h.census("home")).find((i) => i.text === "projects");
  await h.click(...centre(p));
  await h.page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 60000 }).catch(() => {});
  await h.sleep(3000);
  await h.shot("arrived");
  h.mark("arrived", await state(h));
  h.mark("text", (await h.text()).slice(0, 800));
  await h.census("arrived");

  await step(h, "north-pole", () => drag(h, 0, 500, 5));
  await h.census("north");
  await step(h, "north-centre-click", () => h.click(640, 420));
  await h.census("north-panel");
  h.mark("panel text", (await h.text()).slice(0, 1200));
  await step(h, "north-escape", () => h.page.keyboard.press("Escape"));
  await step(h, "south-pole", () => drag(h, 0, -500, 10));
  await h.census("south");
  await step(h, "south-centre-click", () => h.click(640, 420));
  await h.census("south-panel");
  h.mark("panel text", (await h.text()).slice(0, 1200));
  await step(h, "south-escape", () => h.page.keyboard.press("Escape"));
  await step(h, "reset-r", () => h.press("KeyR"));

  const inputs = (await h.census("search")).filter((i) => i.tag === "input" || /search/i.test(i.label + i.text + i.id));
  h.mark("search controls", inputs);
  if (inputs[0]) {
    await h.click(...centre(inputs[0]));
    await h.type("beeps", 140);
    await step(h, "search-beeps", () => h.sleep(800));
    h.mark("search result text", (await h.text()).slice(0, 1200));
    await h.press("Backspace", 5, 80);
    await h.type("matrix", 140);
    await step(h, "search-matrix", () => h.sleep(800));
    h.mark("search result text", (await h.text()).slice(0, 1200));
    await h.page.keyboard.press("Escape");
  } else {
    await h.page.mouse.click(30, 760);
    await h.type("beeps", 140);
    await step(h, "typed-beeps", () => h.sleep(800));
  }

  await step(h, "zoom-in-max", () => h.wheel(-240, 20, 120));
  await h.census("zoomed-in");
  await step(h, "zoom-in-click", () => h.click(640, 420));
  await step(h, "zoom-in-escape", () => h.page.keyboard.press("Escape"));
  await step(h, "zoom-out-max", () => h.wheel(240, 30, 120));
  await h.census("zoomed-out");
  await step(h, "zoom-out-click-centre", () => h.click(640, 420));
  await step(h, "zoom-out-click-empty", () => h.click(120, 700));
  await step(h, "fast-spin", () => drag(h, 900, 0, 4, 150));
  await step(h, "dblclick-centre", async () => {
    await h.move(640, 420);
    await h.page.mouse.dblclick(640, 420);
  });
  await step(h, "escape", () => h.page.keyboard.press("Escape"));
  await step(h, "hold-centre-3s", async () => {
    await h.move(640, 420);
    await h.page.mouse.down();
    await h.sleep(3000);
    await h.page.mouse.up();
  });
  await step(h, "escape2", () => h.page.keyboard.press("Escape"));
  await step(h, "right-click", () => h.page.mouse.click(640, 420, { button: "right" }));
  for (const k of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Enter", "Tab"]) await step(h, "key-" + k, () => h.press(k, 3, 150));
  await step(h, "escape3", () => h.page.keyboard.press("Escape"));
  const all = await h.census("final");
  h.mark("final census", all.map((i) => ({ text: i.text, label: i.label, id: i.id, box: i.box })).slice(0, 60));
  for (const c of all.filter((i) => i.box[1] > 60 && i.box[1] < 760 && !/projects-canvas/.test(i.id)).slice(0, 6)) {
    await step(h, "click-" + (c.text || c.label || c.id).slice(0, 20).replace(/\W+/g, "_"), () => h.click(...centre(c)));
    await h.page.keyboard.press("Escape");
    await h.sleep(800);
  }
  await step(h, "corners-hover", async () => {
    for (const [x, y] of [[5, 5], [1275, 5], [1275, 795], [5, 795]]) {
      await h.move(x, y);
      await h.sleep(1500);
    }
  });
  h.mark("storage", await h.storage());
}

export const sessions = [{ name: "projects-blind", run: projects }];

async function deeper(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.click(...centre((await h.census("home")).find((i) => i.text === "projects")));
  await h.page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 60000 }).catch(() => {});
  await h.sleep(3000);
  await h.shot("cold");
  for (let i = 0; i < 6; i++) {
    await step(h, `out-${i}`, () => h.wheel(240, 25, 100));
    await h.census(`out-${i}`);
    h.mark(`text ${i}`, (await h.text()).slice(0, 400));
    await step(h, `out-${i}-click`, () => h.click(640, 420));
    await step(h, `out-${i}-esc`, () => h.page.keyboard.press("Escape"));
    await step(h, `out-${i}-spin`, () => drag(h, 500, 200, 2, 300));
  }
  for (let i = 0; i < 4; i++) {
    await step(h, `in-${i}`, () => h.wheel(-240, 25, 100));
    await step(h, `in-${i}-click`, () => h.click(640, 420));
    await step(h, `in-${i}-esc`, () => h.page.keyboard.press("Escape"));
  }
  const all = await h.census("all-projects");
  const list = all.find((i) => /all projects/i.test(i.text));
  if (list) {
    await step(h, "all-projects", () => h.click(...centre(list)));
    h.mark("list text", (await h.text()).slice(0, 2500));
    const inputs = (await h.census("list")).filter((i) => i.tag === "input");
    if (inputs[0]) {
      await h.click(...centre(inputs[0]));
      await h.type("beeps", 140);
      await step(h, "list-search-beeps", () => h.sleep(800));
      h.mark("beeps result", (await h.text()).slice(0, 1500));
    }
  }
  h.mark("storage", await h.storage());
}

sessions.push({ name: "projects-deeper", run: deeper });

async function chain(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.click(...centre((await h.census("home")).find((i) => i.text === "projects")));
  await h.page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 60000 }).catch(() => {});
  await h.sleep(3000);
  const found = () => h.page.evaluate(() => JSON.parse(localStorage.getItem("pocket") ?? "{}").found ?? []);
  for (let round = 1; round <= 5; round++) {
    for (let i = 0; i < 8; i++) {
      const s = await state(h);
      const pitch = Number((s.pose ?? "0 0").split(" ")[1]);
      if (pitch > 1.45) break;
      await drag(h, 0, 500, 1);
    }
    await step(h, `r${round}-up`, () => h.sleep(500));
    await step(h, `r${round}-window`, () => h.click(640, 400));
    await h.sleep(4000);
    await step(h, `r${round}-outside`, () => h.sleep(500));
    h.mark(`r${round} after window`, { found: await found(), ...(await state(h)) });
    await step(h, `r${round}-zoom-out`, () => h.wheel(240, 14, 150));
    await h.sleep(5000);
    await step(h, `r${round}-landed`, () => h.sleep(500));
    h.mark(`r${round} landed`, { found: await found(), ...(await state(h)) });
  }
}

sessions.push({ name: "projects-chain", run: chain });

async function search(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.click(...centre((await h.census("home")).find((i) => i.text === "projects")));
  await h.page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 60000 }).catch(() => {});
  await h.sleep(3000);
  const all = (await h.census("top")).find((i) => /^all projects$/i.test(i.text));
  h.mark("all projects button", all && all.box);
  await step(h, "list", () => h.click(...centre(all)));
  const c = await h.census("list");
  const input = c.find((i) => i.tag === "input");
  h.mark("input", input && { label: input.label, box: input.box });
  h.mark("list text", (await h.text()).slice(0, 600));
  if (!input) return;
  for (const q of ["beeps", "matrix", "ice", "website"]) {
    await h.click(...centre(input));
    await h.page.keyboard.press("Control+A");
    await h.type(q, 120);
    await step(h, "search-" + q, () => h.sleep(600));
    h.mark("results " + q, (await h.text()).slice(0, 500));
  }
}

sessions.push({ name: "projects-search", run: search });

async function polar(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.click(...centre((await h.census("home")).find((i) => i.text === "projects")));
  await h.page.waitForFunction(() => document.querySelector("[data-testid=projects]")?.getAttribute("data-ready") === "true", null, { timeout: 60000 }).catch(() => {});
  await h.sleep(3000);
  for (const [label, dy] of [["north", 500], ["south", -500]]) {
    for (let i = 0; i < 10; i++) {
      const s = await state(h);
      const p = Number((s.pose ?? "0 0").split(" ")[1]);
      if (Math.abs(p) > 1.2) break;
      await drag(h, 0, dy, 1);
    }
    await step(h, `${label}-near-pole`, () => h.sleep(300));
    let hit = null;
    for (const [x, y] of [[640, 200], [640, 600], [400, 400], [880, 400], [500, 250], [780, 550], [640, 300], [640, 500]]) {
      await h.move(x, y);
      await h.sleep(500);
      const s = await state(h);
      if (s.hovered) {
        hit = { x, y, tile: s.hovered };
        break;
      }
    }
    h.mark(`${label} tile`, hit);
    if (hit) {
      await step(h, `${label}-open`, () => h.click(hit.x, hit.y));
      await h.sleep(1500);
      await h.shot(`${label}-panel`);
      h.mark(`${label} panel text`, (await h.text()).slice(0, 500));
      await step(h, `${label}-close`, () => h.page.keyboard.press("Escape"));
    }
  }
}

sessions.push({ name: "projects-polar", run: polar });
