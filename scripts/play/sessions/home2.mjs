import { centre, text } from "./common.mjs";

const byText = async (h, t, label = "c") => (await h.census(label)).find((i) => i.text === t || i.label === t);

async function rest(h) {
  await h.goto("/");
  await h.sleep(6000);
  await h.page.mouse.click(5, h.H - 10);
  await h.type("bicycle man", 140);
  await h.sleep(3000);
  await h.shot("bicycle-man");
  h.mark("after bicycle man", text(await h.text()));
  await h.census("after-bicycle");
  await h.sleep(4000);
  await h.shot("bicycle-man-later");
  const past = await byText(h, "past versions of the site");
  if (past) {
    await h.click(...centre(past));
    await h.sleep(2500);
    await h.shot("past-click");
    h.mark("past click", text(await h.text(), 500));
    const cards = (await h.census("past")).filter((i) => /Version/.test(i.text));
    h.mark("version cards", cards.map((c) => [c.text.slice(0, 20), c.box, c.cursor]));
    const v01 = cards.find((c) => c.text.startsWith("Version 0.1"));
    if (v01) {
      await h.click(...centre(v01));
      await h.sleep(4000);
      await h.shot("v01");
      h.mark("v01 url", h.page.url());
      await h.census("v01");
      await h.sleep(15000);
      await h.shot("v01-later");
      await h.census("v01-later");
      await h.page.goBack();
      await h.sleep(4000);
      await h.shot("back-from-v01");
      h.mark("back url", h.page.url());
    }
  }
  const proj = await byText(h, "projects");
  await h.click(...centre(proj));
  await h.sleep(9000);
  await h.shot("projects");
  h.mark("projects url", h.page.url());
  const pc = await h.census("projects");
  h.mark("projects hud", pc.filter((i) => i.tag === "button" || i.tag === "a").map((i) => [i.text || i.label, i.box]));
  await h.drag(640, 400, 400, 450, { ms: 900 });
  await h.sleep(1500);
  await h.shot("projects-dragged");
  await h.wheel(-300, 5, 150);
  await h.sleep(1500);
  await h.shot("projects-zoomed");
  for (const [x, y] of [[640, 400], [560, 360], [720, 440]]) {
    await h.click(x, y);
    await h.sleep(2500);
    if (!h.page.url().endsWith("/projects")) break;
  }
  await h.shot("projects-card");
  h.mark("card url", h.page.url());
  h.mark("card text", text(await h.text(), 400));
  await h.census("card");
  await h.page.keyboard.press("Escape");
  await h.sleep(2000);
  await h.shot("card-escaped");
  await h.page.goBack();
  await h.sleep(4000);
  await h.shot("projects-back");
  h.mark("after back url", h.page.url());
  await h.goto("/this-is-not-a-page");
  await h.sleep(5000);
  await h.shot("404");
  h.mark("404", text(await h.text()));
  const nf = await h.census("404");
  h.mark("404 links", nf.filter((i) => i.tag === "button" || i.tag === "a").map((i) => [i.text || i.label, i.box]));
  h.mark("storage", await h.storage());
}

async function deep(h) {
  for (const p of ["/moon", "/vault", "/galaxy", "/station", "/arcade", "/lab", "/garden", "/projects", "/v0_1", "/v1_2"]) {
    await h.goto(p);
    await h.sleep(9000);
    await h.shot("deep" + p.replace("/", "-"));
    const c = await h.census("deep" + p.replace("/", "-"));
    h.mark("deep " + p, { url: h.page.url().split("4782")[1], hud: c.filter((i) => i.tag === "button" || i.tag === "a").map((i) => i.text || i.label).slice(0, 12) });
  }
}

export const sessions = [
  { name: "home-rest", run: rest },
  { name: "deep-links", run: deep },
];
