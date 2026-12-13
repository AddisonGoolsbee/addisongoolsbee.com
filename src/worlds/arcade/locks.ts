import { createSignal } from "solid-js";
import { pocket } from "../../pocket";
import { KEYS, keys, type Key } from "../../secrets/keys";
import type { ArcadeMeta } from "./types";

const SEEN = "arcade:unveiled";
const ALL_OPEN = import.meta.env.DEV && import.meta.env.VITE_ARCADE_OPEN === "1";

const word = (id: string): id is Key => (KEYS as readonly string[]).includes(id);

export const keyed = (meta: ArcadeMeta) => word(meta.id) || meta.key !== undefined;

function readSeen(): Set<string> | null {
  const raw = localStorage.getItem(SEEN);
  if (raw === null) return null;
  try {
    const ids: unknown = JSON.parse(raw);
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export function createLocks(metas: ArcadeMeta[]) {
  const [finds, setFinds] = createSignal(0);
  const off = pocket.on("change", () => setFinds((n) => n + 1));
  const open = (meta: ArcadeMeta) => {
    finds();
    if (ALL_OPEN) return true;
    return word(meta.id) ? keys().has(meta.id) : meta.key === undefined || pocket.found(meta.key);
  };
  const first = readSeen() ?? new Set(metas.filter((m) => keyed(m) && open(m)).map((m) => m.id));
  localStorage.setItem(SEEN, JSON.stringify([...first]));
  const [seen, setSeen] = createSignal<ReadonlySet<string>>(first);
  return {
    open,
    veiled: (meta: ArcadeMeta) => !ALL_OPEN && keyed(meta) && (!open(meta) || !seen().has(meta.id)),
    see(id: string) {
      if (seen().has(id)) return;
      const next = new Set([...seen(), id]);
      localStorage.setItem(SEEN, JSON.stringify([...next]));
      setSeen(next);
    },
    dispose: off,
  };
}
