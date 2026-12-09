export const bestKey = (id: string) => `arcade:${id}:best`;

export const readBest = (storage: Storage, id: string) => Number(storage.getItem(bestKey(id)) ?? 0);

export function recordBest(storage: Storage, id: string, score: number) {
  if (score <= readBest(storage, id)) return false;
  storage.setItem(bestKey(id), String(score));
  return true;
}
