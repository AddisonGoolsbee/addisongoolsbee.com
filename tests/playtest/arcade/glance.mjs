export async function play(page, { shot }) {
  await page.waitForTimeout(1500);
  await shot("legend");
  await page.keyboard.press("Space");
  await page.waitForTimeout(5000);
  await shot("playing");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1500);
  await shot("paused");
  return {};
}
