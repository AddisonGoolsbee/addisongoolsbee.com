export const centre = (it) => [it.box[0] + it.box[2] / 2, it.box[1] + it.box[3] / 2];
export const DEG = 1 / (0.0022 * (180 / Math.PI));

export async function toMoon(h, { phone = false } = {}) {
  await h.goto("/");
  await h.sleep(6000);
  if (phone) {
    const name = (await h.census("pre")).find((i) => i.id === "name");
    for (let i = 0; i < 3; i++) {
      await h.tap(...centre(name));
      await h.sleep(120);
    }
    await h.sleep(800);
    await h.shot("triple-tap");
  } else await h.page.mouse.click(5, h.H - 10);
  await h.type("moon", 160);
  await h.sleep(1500);
  await h.shot("typed-moon");
  const m = (await h.census("typed")).find((i) => i.id === "moon");
  let n = 0;
  while (n < 8 && !h.page.url().includes("/moon")) {
    n++;
    if (phone) await h.tap(...centre(m));
    else await h.click(...centre(m));
    await h.sleep(900);
  }
  h.mark("moon clicks to leave", n);
  await h.sleep(10000);
  await h.shot("arrived");
}

export async function lock(h) {
  await h.recentre();
  await h.page.mouse.down();
  await h.sleep(80);
  await h.page.mouse.up();
  await h.sleep(700);
  const o = await h.observed();
  h.mark("locked", o?.locked);
  return o?.locked;
}

export async function turn(h, deg, ms = 500) {
  await h.look(deg * DEG, 0, { ms, steps: Math.max(6, Math.round(Math.abs(deg) / 6)) });
}

export async function pitch(h, deg, ms = 400) {
  await h.look(0, -deg * DEG, { ms, steps: Math.max(6, Math.round(Math.abs(deg) / 6)) });
}

export async function pano(h, label, n = 8) {
  for (let i = 0; i < n; i++) {
    await h.sleep(500);
    await h.shot(`${label}-${Math.round((i * 360) / n)}`);
    await turn(h, 360 / n);
  }
}

export async function where(h, label) {
  const s = await h.page.evaluate(() => {
    const raw = localStorage.getItem("moon:v1");
    if (!raw) return null;
    const v = JSON.parse(raw);
    const p = v.prints?.at(-1);
    return { prints: v.prints?.length, last: p?.slice(0, 3), r: p ? Math.hypot(p[0], p[1], p[2]).toFixed(2) : null, keys: Object.keys(v) };
  }).catch(() => null);
  h.mark("where " + label, s);
  return s;
}

export function text(t, n = 300) {
  return t.replace(/✋\s*\|?\s*/g, "").replace(/\n+/g, " | ").slice(0, n);
}
