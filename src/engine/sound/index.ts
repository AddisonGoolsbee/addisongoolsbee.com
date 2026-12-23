import { muted, setMuted, siteAudio } from "../audio/context";
import { decoded } from "./decoded";
import { RECORDINGS } from "./recordings";

export { muted, setMuted };

export interface CueOptions {
  speed?: number;
  value?: number;
  kind?: string;
  other?: string;
  gain?: number;
  rate?: number;
  stretch?: number;
}

export type Build = (ctx: AudioContext, out: AudioNode, at: number) => number;

export interface Layer {
  cue(id: string, o: CueOptions): void;
  play(id: string, build: Build, level?: number): void;
  sample(url: string, o: CueOptions): void;
}

let layer: Layer | null = null;
const early: ((l: Layer) => void)[] = [];

const run = (fn: (l: Layer) => void) => {
  if (layer) fn(layer);
  else if (siteAudio() && early.length < 8) early.push(fn);
};

export const sfx = (id: string, o: CueOptions = {}) => run((l) => l.cue(id, o));

export const play = (id: string, build: Build, level = 0) => run((l) => l.play(id, build, level));

export const sample = (url: string, o: CueOptions = {}) => run((l) => l.sample(url, o));

export function warm(id: string) {
  const rec = RECORDINGS[id];
  if (!rec) throw new Error(`No recording ${id}`);
  void decoded(rec.url);
}

const DETENT = Math.log(1.1);
let detent = 0;
let zoomed = 1;

export function zoomCue(value: number, push: number) {
  const i = Math.round(Math.log(value) / DETENT);
  if (i !== detent) sfx("zoom.detent", { value: -i });
  else if (value === zoomed && push) sfx("zoom.limit", { value: push });
  detent = i;
  zoomed = value;
}

export function bindLayer(l: Layer) {
  layer = l;
  for (const fn of early.splice(0)) fn(l);
}

declare global {
  interface Window {
    __sfx?: { fired: string[]; state(): AudioContextState | null };
  }
}

export const probe = import.meta.env.DEV ? { fired: [] as string[], state: () => siteAudio()?.state ?? null } : null;
if (probe) window.__sfx = probe;
