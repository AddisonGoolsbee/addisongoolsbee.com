import type { Store } from "./save";

export const PROPS_KEY = "garden:props:v1";

export interface Props {
  jugs: number[][];
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function loadProps(store: Store): Props | null {
  const text = store.getItem(PROPS_KEY);
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Props;
    if (!Array.isArray(raw.jugs) || !raw.jugs.every((j) => Array.isArray(j) && j.length === 8 && j.every(finite))) return null;
    return { jugs: raw.jugs };
  } catch {
    return null;
  }
}

export const storeProps = (store: Store, p: Props) => store.setItem(PROPS_KEY, JSON.stringify(p));
