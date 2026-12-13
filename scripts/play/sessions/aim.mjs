import { inflateSync } from "node:zlib";
import { turn, pitch } from "./common.mjs";

export function decodePng(buf) {
  let p = 8;
  let w = 0;
  let hgt = 0;
  let ct = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString("ascii", p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0);
      hgt = data.readUInt32BE(4);
      ct = data[9];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(hgt * stride);
  for (let y = 0; y < hgt; y++) {
    const f = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - b);
        const pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + x] = v & 255;
    }
  }
  return { w, h: hgt, bpp, px: out };
}

export const COLOURS = {
  lid: (r, g, b) => b > 90 && b > r * 1.8 && b > g * 1.5 && r < 90,
  teal: (r, g, b) => g > 150 && b > 150 && r < 110 && Math.abs(g - b) < 60,
  gold: (r, g, b) => r > 190 && g > 140 && b < 110 && r > b * 2,
  ink: (r, g, b) => r < 70 && g < 75 && b < 95,
};

export async function blob(h, pred, { step = 4, top = 60, bottom = 0, right = 100 } = {}) {
  const img = decodePng(await h.page.screenshot());
  let n = 0;
  let sx = 0;
  let sy = 0;
  for (let y = top; y < img.h - bottom; y += step)
    for (let x = 0; x < img.w - right; x += step) {
      const i = (y * img.w + x) * img.bpp;
      if (pred(img.px[i], img.px[i + 1], img.px[i + 2])) {
        n++;
        sx += x;
        sy += y;
      }
    }
  if (n < 3) return null;
  return { x: sx / n, y: sy / n, n: n * step * step, w: img.w, h: img.h };
}

const FOCAL = (h) => h.H / 2 / Math.tan((35 * Math.PI) / 180);

export async function aim(h, pred, { tries = 4, tol = 12, vertical = true, region = {} } = {}) {
  let b = null;
  for (let i = 0; i < tries; i++) {
    b = await blob(h, pred, region);
    if (!b) return null;
    const dx = b.x - h.W / 2;
    const dy = b.y - h.H / 2;
    if (Math.abs(dx) < tol && (!vertical || Math.abs(dy) < tol)) break;
    const f = FOCAL(h);
    await turn(h, (Math.atan(dx / f) * 180) / Math.PI, 300);
    if (vertical) await pitch(h, (-Math.atan(dy / f) * 180) / Math.PI, 300);
    await h.sleep(400);
  }
  return b;
}

export async function approach(h, pred, { maxMs = 30000, until = (b) => b.n > 60000, label = "approach", region = {}, stride = 1200 } = {}) {
  const t0 = Date.now();
  let b = null;
  while (Date.now() - t0 < maxMs) {
    b = await aim(h, pred, { tries: 2, vertical: false, tol: 30, region });
    h.mark(label, b && { x: Math.round(b.x), y: Math.round(b.y), n: b.n });
    if (!b) return null;
    if (until(b)) return b;
    await h.hold("KeyW", stride);
  }
  return b;
}
