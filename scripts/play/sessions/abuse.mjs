import { centre, text, lock } from "./common.mjs";

const KEYS = "qwertyuiopasdfghjklzxcvbnm1234567890 ".split("");

async function homeAbuse(h) {
  await h.goto("/");
  await h.sleep(5000);
  await h.page.mouse.click(5, h.H - 10);
  for (let i = 0; i < 120; i++) await h.page.keyboard.press(KEYS[(i * 7 + 3) % KEYS.length], { delay: 15 });
  await h.press("Backspace", 10, 30);
  await h.sleep(1500);
  await h.shot("mashed");
  h.mark("after mash", text(await h.text(), 200));
  const moon = (await h.census("pre")).find((i) => i.id === "moon");
  await h.type("moon", 120);
  await h.sleep(800);
  await h.click(...centre(moon));
  for (let i = 0; i < 6; i++) {
    await h.page.mouse.click(400 + i * 60, 300);
    await h.sleep(60);
  }
  await h.page.setViewportSize({ width: 900, height: 700 });
  await h.sleep(1500);
  await h.page.setViewportSize({ width: 1280, height: 800 });
  await h.sleep(9000);
  await h.shot("moon-after-abuse");
  h.mark("url", h.page.url());
  const before = await h.storage();
  h.mark("pocket on moon", before?.pocket);
  const other = await h.page.context().newPage();
  await other.goto("about:blank");
  await other.bringToFront();
  await h.sleep(5000);
  await h.page.bringToFront();
  await other.close();
  await h.sleep(3000);
  await h.shot("tab-back");
  await lock(h);
  await h.hold("KeyW", 1500);
  await h.page.reload();
  await h.sleep(10000);
  await h.shot("reloaded-moon");
  h.mark("after reload", { url: h.page.url(), pocket: (await h.storage())?.pocket });
  await h.page.goBack();
  await h.sleep(6000);
  await h.shot("back");
  h.mark("after back", { url: h.page.url(), pocket: (await h.storage())?.pocket });
  await h.page.goForward();
  await h.sleep(9000);
  await h.shot("forward");
  h.mark("after forward", { url: h.page.url(), pocket: (await h.storage())?.pocket });
  await h.page.goBack();
  await h.sleep(6000);
  await h.shot("back2");
  h.mark("end", { url: h.page.url(), pocket: (await h.storage())?.pocket });
}

async function phoneHome(h) {
  await h.goto("/");
  await h.sleep(6000);
  for (let i = 0; i < 12; i++) {
    await h.swipe(195, 600, 195, 250, 300);
    await h.sleep(300);
  }
  await h.shot("swiped-up");
  await h.census("swiped");
  const hf = (await h.census("hf")).find((i) => i.text === "High five");
  if (hf) for (let i = 0; i < 12; i++) await h.tap(...centre(hf));
  await h.sleep(3000);
  await h.shot("tapped-hf");
  const ch = (await h.census("nav")).find((i) => i.text === "changelog");
  await h.tap(...centre(ch));
  await h.sleep(2500);
  await h.shot("phone-changelog");
  await h.swipe(195, 700, 195, 200, 400);
  await h.sleep(1000);
  await h.shot("phone-changelog-scrolled");
  h.mark("storage", await h.storage());
}

export const sessions = [
  { name: "abuse-home-moon", run: homeAbuse },
  { name: "phone-home", device: "phone", run: phoneHome },
];
