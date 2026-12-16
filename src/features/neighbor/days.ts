export const DAYS_KEY = "clap-days";
export const MONTH = 30;
const KEEP = 40;

export interface ClapDays {
  v: 1;
  since: string;
  days: Record<string, number>;
}

export interface Day {
  key: string;
  date: number;
  claps: number | null;
}

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const KEY = /^\d{4}-\d{2}-\d{2}$/;

export function parseDays(raw: string | null): ClapDays | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const { v, since, days } = data as Record<string, unknown>;
  if (v !== 1 || typeof since !== "string" || !KEY.test(since) || !days || typeof days !== "object") return null;
  const clean: Record<string, number> = {};
  for (const [k, n] of Object.entries(days as Record<string, unknown>)) if (KEY.test(k) && Number.isSafeInteger(n) && (n as number) > 0) clean[k] = n as number;
  return { v: 1, since, days: clean };
}

export function logClaps(n: number, now = new Date(), store: Store = localStorage) {
  if (n <= 0) return;
  const today = dayKey(now);
  const saved = parseDays(store.getItem(DAYS_KEY)) ?? { v: 1, since: today, days: {} };
  saved.days[today] = (saved.days[today] ?? 0) + n;
  const keys = Object.keys(saved.days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete saved.days[k];
  store.setItem(DAYS_KEY, JSON.stringify(saved));
}

export function lastMonth(saved: ClapDays | null, now = new Date()): Day[] {
  const out: Day[] = [];
  for (let i = MONTH - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = dayKey(d);
    out.push({ key, date: d.getDate(), claps: saved && key >= saved.since ? (saved.days[key] ?? 0) : null });
  }
  return out;
}

export const quietDays = (month: Day[]) => month.filter((d) => d.claps === 0).length;

export const readMonth = (now = new Date(), store: Store = localStorage) => lastMonth(parseDays(store.getItem(DAYS_KEY)), now);
