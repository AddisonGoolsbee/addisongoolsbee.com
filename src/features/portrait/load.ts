import { buildFacets, isAnimatedImage, type FacetSet } from "./sampler";

const SAMPLE_WIDTH = 480;

export interface Layer {
  pixels: ImageData;
  left: number;
  top: number;
}

export type Dress = (width: number, height: number) => Promise<Layer | null>;

function join(face: FacetSet, layer: FacetSet, at: Layer, width: number, height: number): FacetSet {
  const k = at.pixels.width / width;
  const n = face.count + layer.count;
  const home = new Float32Array(n * 2);
  const order = new Float32Array(n);
  home.set(face.home);
  order.set(face.order);
  for (let i = 0; i < layer.count; i++) {
    const j = face.count + i;
    home[2 * j] = at.left / width + layer.home[2 * i] * k;
    home[2 * j + 1] = at.top / width + layer.home[2 * i + 1] * k;
    order[j] = Math.min(1, Math.max(0, (at.top + layer.order[i] * at.pixels.height) / height));
  }
  const shape = new Float32Array(n * 8);
  shape.set(face.shape);
  shape.set(layer.shape.map((v) => v * k), face.count * 8);
  const color = new Float32Array(n * 3);
  color.set(face.color);
  color.set(layer.color, face.count * 3);
  return { count: n, aspect: face.aspect, home, shape, color, order };
}

export async function loadFacets(src: string, target: number, dress?: Dress): Promise<FacetSet | null> {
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
  const face = buildFacets(ctx.getImageData(0, 0, width, height), { target });
  const layer = await dress?.(width, height);
  if (!layer) return face;
  const share = (layer.pixels.width * layer.pixels.height) / (width * height);
  return join(face, buildFacets(layer.pixels, { target: Math.ceil(target * share) }), layer, width, height);
}
