import { buildFacets, isAnimatedImage, type FacetSet } from "./sampler";

const SAMPLE_WIDTH = 480;

export async function loadFacets(src: string, target: number): Promise<FacetSet | null> {
  let blob: Blob;
  try {
    const res = await fetch(src, { mode: "cors" });
    if (!res.ok) return null;
    blob = await res.blob();
  } catch {
    return null;
  }
  if (isAnimatedImage(new Uint8Array(await blob.arrayBuffer()))) return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return null;
  }
  const width = Math.min(SAMPLE_WIDTH, bitmap.width);
  const height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, width, height);
  return buildFacets(pixels, { target });
}
