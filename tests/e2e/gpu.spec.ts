import { expect, test } from "../support/fixtures";

test("GPU runs draw on a hardware GPU @draw", async ({ page }) => {
  test.skip(!process.env.GPU, "GPU=1 only");
  await page.goto("about:blank");
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    return gl?.getParameter(gl.getExtension("WEBGL_debug_renderer_info")!.UNMASKED_RENDERER_WEBGL) as string;
  });
  console.log(`renderer: ${renderer}`);
  expect(renderer).not.toMatch(/SwiftShader|llvmpipe|Software/i);
});
