export const bestKey = (id: string) => `arcade:${id}:best`;
export const bestDateKey = (id: string) => `arcade:${id}:best-at`;

export function storedBest(storage: Storage, id: string) {
  const value = storage.getItem(bestKey(id));
  return value === null ? null : Number(value);
}

export const readBest = (storage: Storage, id: string) => storedBest(storage, id) ?? 0;

export function storedBestDate(storage: Storage, id: string) {
  const value = storage.getItem(bestDateKey(id));
  return value === null ? null : new Date(Number(value));
}

export function recordBest(storage: Storage, id: string, score: number, now = Date.now()) {
  const prior = storedBest(storage, id);
  if (prior !== null && score <= prior) return false;
  storage.setItem(bestKey(id), String(score));
  storage.setItem(bestDateKey(id), String(now));
  return true;
}

export function clearBests(storage: Storage, ids: string[]) {
  for (const id of ids) {
    storage.removeItem(bestKey(id));
    storage.removeItem(bestDateKey(id));
  }
}

export const formatRecord = (best: number, unit: string | undefined) =>
  unit ? `${best.toLocaleString("en-US")} ${best === 1 && unit.endsWith("s") ? unit.slice(0, -1) : unit}` : best.toLocaleString("en-US");

export const formatDate = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
