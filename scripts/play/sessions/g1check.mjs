const WIDE = { viewport: { width: 2560, height: 1080 }, deviceScaleFactor: 1 };
const look = (h) =>
  h.page.evaluate(() => {
    const c = document.querySelector("[data-testid=planet-berry]");
    const r = c?.getBoundingClientRect();
    const a = document.querySelector("[data-testid=destination-berry]");
    return {
      keys: localStorage.getItem("keys"),
      planet: !!c,
      box: r && [r.x, r.y, r.width, r.height].map(Math.round),
      onScreen: !!r && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight,
      drawn: c ? c.width > 1 : null,
      link: !!a,
    };
  });
async function check(h, label, keys) {
  if (keys) await h.page.context().addInitScript((k) => localStorage.getItem("keys") === null && localStorage.setItem("keys", JSON.stringify({ v: 1, keys: k })), keys);
  await h.goto("/");
  await h.sleep(8000);
  const s = await look(h);
  h.mark(label, s);
  await h.shot(label);
  if (s.planet && s.box) {
    await h.click(s.box[0] + s.box[2] / 2, s.box[1] + s.box[3] / 2);
    await h.sleep(5000);
    h.mark(`${label}: one click on the berry ->`, h.page.url().replace(/^https?:\/\/[^/]+/, ""));
  }
}
export const sessions = [
  { name: "clean-1280", run: (h) => check(h, "clean", null) },
  { name: "clean-2560", device: WIDE, run: (h) => check(h, "clean", null) },
  { name: "clean-phone", device: "phone", run: (h) => check(h, "clean", null) },
  { name: "moon-only-1280", run: (h) => check(h, "moon key only", ["moon"]) },
  { name: "earned-1280", run: (h) => check(h, "arcade key held", ["arcade"]) },
];
