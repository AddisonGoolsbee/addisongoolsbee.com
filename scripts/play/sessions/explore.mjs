async function explore(h, path) {
  await h.goto(path);
  await h.sleep(7000);
  h.mark("fps idle", await h.fpsNow());
  await h.shot("landed");
  const items = await h.census("census-top");
  h.mark("census", items.length);
  h.mark("text", await h.text());
  for (const it of items.slice(0, 40)) {
    const [x, y, w, hh] = it.box;
    if (y > h.H || y + hh < 0) continue;
    await h.move(x + w / 2, y + hh / 2);
    await h.sleep(700);
  }
  for (let i = 0; i < 6; i++) {
    await h.wheel(400, 1);
    await h.sleep(900);
    await h.shot("scroll" + i);
  }
  await h.census("census-scrolled");
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "home-desktop", run: (h) => explore(h, "/") },
  { name: "home-phone", device: "phone", run: (h) => explore(h, "/") },
];
