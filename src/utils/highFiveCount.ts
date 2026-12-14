import { createSignal } from "solid-js";
import { counterUrl } from "./counter";

export const SEND_EVERY_MS = 2000;
export const MOST_PER_HIT = 30;

const [shared, setShared] = createSignal<number | "loading" | "failed">("loading");
const [owed, setOwed] = createSignal(0);
let key = "";
let waiting = 0;
let flying = 0;
let nextAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export const globalHighFives = () => {
  const n = shared();
  return typeof n === "number" ? n + owed() : n;
};

async function readCount(res: Response): Promise<number> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { value } = await res.json();
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Bad count ${JSON.stringify(value)}`);
  return value;
}

const hitUrl = (n: number) => `${counterUrl}/hit/${key}?n=${n}`;

export async function loadGlobalHighFives(name: string) {
  key = name;
  try {
    setShared(await readCount(await fetch(`${counterUrl}/get/${key}`)));
  } catch (err) {
    setShared("failed");
    console.error("Failed to fetch initial count:", err);
  }
}

export function addGlobalHighFive() {
  waiting++;
  setOwed(waiting + flying);
  send();
}

function send() {
  if (flying || !waiting || timer) return;
  const wait = nextAt - performance.now();
  if (wait > 0) {
    timer = setTimeout(() => {
      timer = undefined;
      send();
    }, wait);
    return;
  }
  flying = Math.min(waiting, MOST_PER_HIT);
  waiting -= flying;
  nextAt = performance.now() + SEND_EVERY_MS;
  void post(flying);
}

async function post(n: number) {
  try {
    const res = await fetch(hitUrl(n), { method: "POST" });
    if (res.status === 429) {
      waiting += n;
      nextAt = performance.now() + Math.max(SEND_EVERY_MS, Number(res.headers.get("Retry-After")) * 1000);
    } else setShared(await readCount(res));
  } catch (err) {
    console.error("Failed to increment count:", err);
  } finally {
    flying = 0;
    setOwed(waiting);
    send();
  }
}

if (typeof window !== "undefined") {
  addEventListener("pagehide", () => {
    if (!waiting) return;
    void fetch(hitUrl(Math.min(waiting, MOST_PER_HIT)), { method: "POST", keepalive: true });
    waiting = 0;
  });
}
