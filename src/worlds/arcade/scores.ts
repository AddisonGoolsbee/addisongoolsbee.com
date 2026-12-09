export const bestKey = (id: string) => `arcade:${id}:best`;

export function storedBest(storage: Storage, id: string) {
  const value = storage.getItem(bestKey(id));
  return value === null ? null : Number(value);
}

export const readBest = (storage: Storage, id: string) => storedBest(storage, id) ?? 0;

export function recordBest(storage: Storage, id: string, score: number) {
  const prior = storedBest(storage, id);
  if (prior !== null && score <= prior) return false;
  storage.setItem(bestKey(id), String(score));
  return true;
}

export const formatRecord = (best: number, unit: string | undefined) =>
  unit ? `${best.toLocaleString("en-US")} ${unit}` : best.toLocaleString("en-US");
