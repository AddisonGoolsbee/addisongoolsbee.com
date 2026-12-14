import { test as site } from "../support/fixtures";
import { add } from "./drive";
import { cold } from "./r4ears";

site.use({ access: "none" });

const focus = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return { tag: a?.tagName, testid: a?.dataset?.testid ?? "", inButton: !!a?.closest?.("button"), locked: !!document.pointerLockElement };
  });

site("r4 E after arriving from home, then after a click on the ground", async ({ page }, info) => {
  site.setTimeout(300_000);
  const { hand } = await cold(page, info);
  await hand.turn(0, -1.0);
  await page.waitForTimeout(400);
  console.log("E1 focus", JSON.stringify(await focus(page)), "hover", JSON.stringify((await hand.state()).hover), "flag", (await hand.state()).flag);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(1200);
  console.log("E1 flag after", (await hand.state()).flag);
  await hand.snap("e1");
  await hand.tap();
  await page.waitForTimeout(1200);
  console.log("TAP flag after", (await hand.state()).flag, "focus", JSON.stringify(await focus(page)));
  await hand.snap("tap-planted");
  const lit = await hand.sweepFor(/^flag$/, [-0.9, -0.6, -0.3]);
  console.log("FLAG lit", lit);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(1200);
  console.log("E2 flag after (E on the flag)", (await hand.state()).flag);
  if ((await hand.state()).flag !== "held") {
    await hand.tap();
    await page.waitForTimeout(1200);
    console.log("TAP2 flag after", (await hand.state()).flag);
  }
  await hand.turn(0.8, 0);
  await page.waitForTimeout(400);
  console.log("E3 focus", JSON.stringify(await focus(page)), "hover", JSON.stringify((await hand.state()).hover));
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(1200);
  console.log("E3 flag after", (await hand.state()).flag);
  await hand.snap("e3");
});

site("r4 E plant and E pick up, six times in different spots", async ({ page }, info) => {
  site.setTimeout(300_000);
  const { hand } = await cold(page, info);
  const rows: string[] = [];
  for (let k = 0; k < 6; k++) {
    const now = (await hand.errors(add(await hand.vec("pos"), await hand.vec("look")))).pitch;
    await hand.turn(0, -1.0 - now);
    await page.waitForTimeout(300);
    const s0 = await hand.state();
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(900);
    const s1 = await hand.state();
    let back = "";
    if (s1.flag === "planted") {
      await page.waitForTimeout(300);
      const hv = (await hand.state()).hover;
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(900);
      back = `hover=${hv} then ${(await hand.state()).flag}`;
    }
    rows.push(`${k}: before ${s0.flag} hover=${s0.hover} grounded=${s0.grounded} -> ${s1.flag} ${back}`);
    await hand.snap(`cycle-${k}`);
    await hand.turn(0.7, 1.0);
    await hand.stick(0.9);
    await page.waitForTimeout(1200);
    await hand.stick(0);
    await page.waitForTimeout(600);
  }
  console.log("CYCLES\n" + rows.join("\n"));
});

site("r4 jump airtime on flat ground", async ({ page }, info) => {
  site.setTimeout(240_000);
  const { hand } = await cold(page, info);
  for (let k = 0; k < 3; k++) {
    await page.waitForTimeout(800);
    const base = await hand.lift();
    const t0 = Date.now();
    await hand.jump(160);
    let left = 0;
    let top = 0;
    while (Date.now() - t0 < 6000) {
      const s = await hand.state();
      const lift = await hand.lift();
      top = Math.max(top, lift);
      if (s.grounded === "false" && !left) left = Date.now() - t0;
      if (left && s.grounded === "true") break;
      await page.waitForTimeout(20);
    }
    console.log("JUMP", k, "airborne ms", Date.now() - t0 - left, "apex m", (top - base).toFixed(2), "toast", JSON.stringify(await page.getByText(/went \d+ m/).last().innerText({ timeout: 800 }).catch(() => "")));
  }
});
