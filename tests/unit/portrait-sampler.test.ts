import { describe, expect, it } from "vitest";
import { buildFacets, isAnimatedImage, type PixelData } from "../../src/features/portrait/sampler";

function image(width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]): PixelData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(paint(x, y), (y * width + x) * 4);
  }
  return { data, width, height };
}

function triangleArea(shape: Float32Array, i: number) {
  const s = shape.subarray(i * 8, i * 8 + 8);
  const tri = (a: number, b: number, c: number) =>
    Math.abs((s[2 * b] - s[2 * a]) * (s[2 * c + 1] - s[2 * a + 1]) - (s[2 * c] - s[2 * a]) * (s[2 * b + 1] - s[2 * a + 1])) / 2;
  return tri(0, 1, 2) + tri(0, 2, 3);
}

describe("buildFacets", () => {
  const flat = image(64, 48, () => [200, 120, 40, 255]);

  it("covers an opaque image with facets whose area adds up to the image", () => {
    const f = buildFacets(flat, { target: 200 });
    expect(f.count).toBeGreaterThan(0);
    expect(f.count).toBeLessThanOrEqual(200);
    expect(f.aspect).toBeCloseTo(48 / 64);
    let area = 0;
    for (let i = 0; i < f.count; i++) area += triangleArea(f.shape, i);
    expect(area).toBeGreaterThan(0.75 * 0.98);
    expect(area).toBeLessThan(0.75 * 1.06);
  });

  it("keeps every facet inside the image and orders them top to bottom", () => {
    const f = buildFacets(flat, { target: 200 });
    for (let i = 0; i < f.count; i++) {
      expect(f.home[2 * i]).toBeGreaterThanOrEqual(0);
      expect(f.home[2 * i]).toBeLessThanOrEqual(1);
      expect(f.home[2 * i + 1]).toBeLessThanOrEqual(f.aspect);
      expect(f.order[i]).toBeCloseTo(f.home[2 * i + 1] / f.aspect, 4);
    }
  });

  it("drops transparent areas", () => {
    const half = image(64, 64, (x) => (x < 32 ? [10, 200, 90, 255] : [0, 0, 0, 0]));
    const f = buildFacets(half, { target: 400 });
    for (let i = 0; i < f.count; i++) expect(f.home[2 * i]).toBeLessThan(0.52);
    for (let i = 0; i < f.count; i++) expect(f.color[3 * i + 1]).toBeGreaterThan(f.color[3 * i]);
  });

  it("spends more, smaller facets where the image has detail", () => {
    const busy = image(64, 64, (x, y) => (x < 32 ? [128, 128, 128, 255] : (x + y) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
    const f = buildFacets(busy, { target: 300 });
    let left = 0;
    let right = 0;
    for (let i = 0; i < f.count; i++) {
      if (f.home[2 * i] < 0.5) left++;
      else right++;
    }
    expect(right).toBeGreaterThan(left * 3);
  });

  it("is deterministic for the same pixels", () => {
    const a = buildFacets(flat, { target: 150, seed: 3 });
    const b = buildFacets(flat, { target: 150, seed: 3 });
    expect(Array.from(a.shape)).toEqual(Array.from(b.shape));
  });

  it("stops splitting at the target", () => {
    const noisy = image(128, 128, (x, y) => [(x * 37 + y * 11) % 256, (x * 7) % 256, (y * 13) % 256, 255]);
    expect(buildFacets(noisy, { target: 300 }).count).toBeLessThanOrEqual(300);
    expect(buildFacets(noisy, { target: 3000 }).count).toBeGreaterThan(1000);
  });
});

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));
const le32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];
const be32 = (n: number) => le32(n).reverse();

describe("isAnimatedImage", () => {
  it("reads the WebP animation flag", () => {
    const still = bytes("RIFF", le32(30), "WEBP", "VP8X", le32(10), [0x10, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const moving = bytes("RIFF", le32(30), "WEBP", "VP8X", le32(10), [0x12, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const simple = bytes("RIFF", le32(30), "WEBP", "VP8 ", le32(4), [0, 0, 0, 0]);
    expect(isAnimatedImage(still)).toBe(false);
    expect(isAnimatedImage(moving)).toBe(true);
    expect(isAnimatedImage(simple)).toBe(false);
  });

  it("finds an APNG acTL chunk before the image data", () => {
    const png = (chunk: string) => bytes([0x89], "PNG", [13, 10, 26, 10], be32(0), chunk, be32(0), be32(0), "IDAT");
    expect(isAnimatedImage(png("acTL"))).toBe(true);
    expect(isAnimatedImage(png("tEXt"))).toBe(false);
  });

  it("counts GIF frames", () => {
    const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 1, 0, 0];
    const head = bytes("GIF89a", [1, 0, 1, 0, 0, 0, 0]);
    const gif = (frames: number) => Uint8Array.from([...head, ...Array(frames).fill(frame).flat(), 0x3b]);
    expect(isAnimatedImage(gif(1))).toBe(false);
    expect(isAnimatedImage(gif(2))).toBe(true);
  });

  it("reads animated AVIF brands", () => {
    expect(isAnimatedImage(bytes(be32(20), "ftyp", "avis", be32(0), "avif"))).toBe(true);
    expect(isAnimatedImage(bytes(be32(20), "ftyp", "avif", be32(0), "mif1"))).toBe(false);
  });

  it("treats JPEG as still", () => {
    expect(isAnimatedImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false);
  });
});
