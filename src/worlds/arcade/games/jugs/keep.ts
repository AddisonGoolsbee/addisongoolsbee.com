import type { Kind } from "./physics";
import type { Placard } from "./placard";
import type { Forecast, Upcoming } from "./queue";
import type { ScoreLine } from "./score";

export interface KeptJug {
  kind: Kind;
  gilded: boolean;
  capped: boolean;
  fill: number;
  x: number;
  y: number;
  angle: number;
}

export interface Draft {
  v: 1;
  piece: number;
  queue: Upcoming[];
  forecast: Forecast;
  placed: number;
  jugs: KeptJug[];
}

export interface Masterpiece {
  v: 1;
  score: number;
  piece: number;
  year: number;
  placard: Placard;
  lines: ScoreLine[];
  heightCm: number;
  jugs: KeptJug[];
  image: string;
}

const DRAFT = "arcade:jugs:draft";
const MASTERPIECE = "arcade:jugs:masterpiece";

function read<T extends { v: 1 }>(storage: Storage, key: string): T | undefined {
  const raw = storage.getItem(key);
  if (!raw) return undefined;
  const data = JSON.parse(raw) as T;
  return data.v === 1 ? data : undefined;
}

export const readDraft = (storage: Storage) => read<Draft>(storage, DRAFT);
export const writeDraft = (storage: Storage, draft: Draft) => storage.setItem(DRAFT, JSON.stringify(draft));
export const clearDraft = (storage: Storage) => storage.removeItem(DRAFT);

export const readMasterpiece = (storage: Storage) => read<Masterpiece>(storage, MASTERPIECE);

export const beatsMasterpiece = (storage: Storage, score: number, best: number) =>
  score > 0 && score >= best && score > (readMasterpiece(storage)?.score ?? 0);

export const writeMasterpiece = (storage: Storage, piece: Masterpiece) => storage.setItem(MASTERPIECE, JSON.stringify(piece));
