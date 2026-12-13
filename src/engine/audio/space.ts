export interface XYZ {
  x: number;
  y: number;
  z: number;
}

export interface Ear {
  pos: XYZ;
  right: XYZ;
}

export const NEAR = 2;
export const FAR = 45;
const SILENT = 0.003;

export function hear(ear: Ear, at: XYZ, near = NEAR, far = FAR) {
  const dx = at.x - ear.pos.x;
  const dy = at.y - ear.pos.y;
  const dz = at.z - ear.pos.z;
  const d = Math.hypot(dx, dy, dz);
  if (d >= far) return { gain: 0, pan: 0 };
  const r = Math.max(d, near);
  const gain = (near / r) * (1 - ((r - near) / (far - near)) ** 2);
  const side = d > 1e-6 ? (dx * ear.right.x + dy * ear.right.y + dz * ear.right.z) / d : 0;
  return { gain, pan: side * 0.8 * Math.min(1, d / near) };
}

export function place(ctx: BaseAudioContext, into: AudioNode, ear: Ear | null, at?: XYZ, near?: number, far?: number): AudioNode | null {
  if (!at || !ear) return into;
  const h = hear(ear, at, near, far);
  if (h.gain < SILENT) return null;
  const g = ctx.createGain();
  g.gain.value = h.gain;
  const p = ctx.createStereoPanner();
  p.pan.value = h.pan;
  g.connect(p).connect(into);
  return g;
}
