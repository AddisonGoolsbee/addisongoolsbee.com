const centre = (it) => [it.box[0] + it.box[2] / 2, it.box[1] + it.box[3] / 2];
const find = (items, pred) => items.find(pred);

async function clicks(h) {
  await h.goto("/");
  await h.sleep(6000);
  let items = await h.census();
  const name = find(items, (i) => i.id === "name");
  for (let n = 1; n <= 4; n++) {
    await h.click(...centre(name));
    await h.sleep(1500);
    await h.shot("name" + n);
    h.mark("after name click " + n, { text: (await h.text()).slice(0, 200) });
  }
  items = await h.census("after-name");
  h.mark("nav", items.filter((i) => i.tag === "button" || i.tag === "a").map((i) => i.text || i.label));
  const moon = find(items, (i) => i.id === "moon");
  await h.move(...centre(moon));
  await h.sleep(1200);
  await h.shot("moon-hover");
  await h.click(...centre(moon));
  await h.sleep(2000);
  await h.shot("moon-click-untyped");
  h.mark("url after moon click", h.page.url());
  const logo = find(items, (i) => i.label === "home");
  await h.move(...centre(logo));
  await h.sleep(1000);
  await h.shot("logo-hover");
  await h.click(...centre(logo));
  await h.sleep(1500);
  await h.shot("logo-click");
  items = await h.census("pre-changelog");
  const ch = find(items, (i) => i.text === "changelog");
  await h.click(...centre(ch));
  await h.sleep(2500);
  await h.shot("changelog");
  const chItems = await h.census("changelog");
  h.mark("changelog text", (await h.text()).slice(0, 800));
  await h.wheel(500, 4, 300);
  await h.sleep(800);
  await h.shot("changelog-scrolled");
  await h.page.keyboard.press("Escape");
  await h.sleep(1500);
  await h.shot("changelog-escaped");
  items = await h.census("post-changelog");
  const sec = find(items, (i) => i.text === "secrets");
  if (sec) {
    await h.click(...centre(sec));
    await h.sleep(2500);
    await h.shot("secrets");
    await h.census("secrets");
    h.mark("secrets text", await h.text());
    await h.wheel(600, 8, 200);
    await h.sleep(800);
    await h.shot("secrets-scrolled");
    await h.page.keyboard.press("Escape");
    await h.sleep(1200);
    await h.shot("secrets-escaped");
  } else h.mark("no secrets button visible");
  items = await h.census("pre-past");
  const past = find(items, (i) => i.text === "past versions of the site");
  await h.click(...centre(past));
  await h.sleep(2500);
  await h.shot("past");
  await h.census("past");
  h.mark("past text", (await h.text()).slice(0, 600));
  await h.page.keyboard.press("Escape");
  await h.sleep(1000);
  const eggs = find(await h.census("pre-eggs"), (i) => i.id === "easter-eggs");
  if (eggs) {
    await h.click(...centre(eggs));
    await h.sleep(2000);
    await h.shot("eggs");
    h.mark("eggs text", (await h.text()).slice(0, 300));
  }
  await h.page.setViewportSize({ width: 900, height: 700 });
  await h.sleep(1500);
  await h.shot("resize-900");
  await h.page.setViewportSize({ width: 1280, height: 800 });
  await h.sleep(1500);
  await h.shot("resize-back");
  await h.page.keyboard.down("Control");
  await h.page.keyboard.press("Equal");
  await h.page.keyboard.up("Control");
  await h.sleep(1200);
  await h.shot("ctrl-plus");
  h.mark("storage", await h.storage());
}

async function highfive(h) {
  await h.goto("/");
  await h.sleep(6000);
  const btn = (await h.census()).find((i) => i.text === "High five");
  const [x, y] = centre(btn);
  await h.move(x, y);
  for (let n = 1; n <= 300; n++) {
    await h.page.mouse.down();
    await h.sleep(45);
    await h.page.mouse.up();
    await h.sleep(110);
    if ([1, 10, 50, 100, 101, 150, 151, 200, 250, 251, 299, 300].includes(n)) {
      await h.sleep(600);
      await h.shot("hf" + n);
      h.mark("hf " + n, { text: (await h.text()).slice(0, 400) });
      const now = (await h.census("hf" + n)).find((i) => i.text === "High five");
      if (!now) h.mark("High five button gone at " + n);
      else if (Math.abs(centre(now)[0] - x) > 3 || Math.abs(centre(now)[1] - y) > 3) h.mark("button moved", now.box);
    }
  }
  await h.sleep(5000);
  await h.shot("after300");
  await h.census("after300");
  h.mark("storage", await h.storage());
  await h.page.reload();
  await h.sleep(6000);
  await h.shot("reloaded");
  h.mark("storage after reload", await h.storage());
}

async function moon(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.page.mouse.click(5, 790);
  await h.type("moon", 160);
  await h.sleep(2000);
  await h.shot("typed-moon");
  h.mark("after typing", (await h.text()).slice(0, 300));
  let items = await h.census("typed");
  const m = items.find((i) => i.id === "moon");
  for (let n = 1; n <= 7 && h.page.url().endsWith("/"); n++) {
    await h.click(...centre(m));
    await h.sleep(900);
    await h.shot("moonclick" + n);
  }
  h.mark("url", h.page.url());
  await h.sleep(9000);
  await h.shot("arrived");
  items = await h.census("moon-hud");
  h.mark("hud", items.filter((i) => i.tag === "button" || i.tag === "a" || i.role).map((i) => [i.text || i.label || i.id, i.box]));
  h.mark("fps", await h.fpsNow());
  await h.click(h.W / 2, h.H / 2);
  await h.sleep(800);
  h.mark("observed after click", await h.observed());
  await h.shot("after-canvas-click");
  for (let i = 0; i < 8; i++) {
    await h.look(160, 0, { ms: 500 });
    await h.sleep(500);
    await h.shot("look" + i);
  }
  h.mark("observed after look", await h.observed());
  await h.look(0, -200, { ms: 500 });
  await h.sleep(600);
  await h.shot("look-up");
  await h.look(0, 200, { ms: 500 });
  await h.hold("KeyW", 3000);
  await h.shot("walked");
  await h.press("Space");
  await h.sleep(300);
  await h.shot("jump-apex");
  await h.sleep(2500);
  await h.shot("jump-landed");
  await h.hold(["KeyW", "Space"], 2500);
  await h.sleep(2500);
  await h.shot("hold-jump-landed");
  await h.page.keyboard.press("Escape");
  await h.sleep(1000);
  await h.shot("escaped");
  items = await h.census("moon-escaped");
  h.mark("hud after escape", items.filter((i) => i.tag === "button" || i.tag === "a").map((i) => [i.text || i.label || i.id, i.box]));
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "home-clicks", run: clicks },
  { name: "highfive-300", run: highfive },
  { name: "moon-first", run: moon },
];
