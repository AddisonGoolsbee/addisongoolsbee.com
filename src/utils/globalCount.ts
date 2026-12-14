import { createSignal } from "solid-js";
import { counterUrl } from "./counter";

export const SEND_EVERY_MS = 2000;
export const MOST_PER_HIT = 50;

export type Shown = number | "loading" | "failed";

async function readCount(res: Response): Promise<number> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { value } = await res.json();
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Bad count ${JSON.stringify(value)}`);
  return value;
}

export interface CountErrors {
  load: string;
  hit: string;
}

export function createGlobalCount(key: string, errors: CountErrors) {
  let server: number | null = null;
  let failed = false;
  let waiting = 0;
  let flying = 0;
  let nextAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const [shown, setShown] = createSignal<Shown>("loading");
  const hitUrl = (n: number) => `${counterUrl}/hit/${key}?n=${n}`;

  const show = () => setShown(server === null ? (failed ? "failed" : "loading") : server + waiting + flying);
  const heard = (value: number) => {
    server = Math.max(server ?? 0, value);
  };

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
      } else heard(await readCount(res));
    } catch (err) {
      console.error(errors.hit, err);
    } finally {
      flying = 0;
      show();
      send();
    }
  }

  if (typeof window !== "undefined") {
    addEventListener("pagehide", () => {
      while (waiting > 0) {
        const n = Math.min(waiting, MOST_PER_HIT);
        waiting -= n;
        void fetch(hitUrl(n), { method: "POST", keepalive: true });
      }
    });
  }

  return {
    shown,
    async load() {
      try {
        heard(await readCount(await fetch(`${counterUrl}/get/${key}`)));
      } catch (err) {
        failed = true;
        console.error(errors.load, err);
      }
      show();
    },
    add() {
      waiting++;
      show();
      send();
    },
  };
}

const counts = new Map<string, ReturnType<typeof createGlobalCount>>();
export function globalCount(key: string, errors: CountErrors) {
  let c = counts.get(key);
  if (!c) counts.set(key, (c = createGlobalCount(key, errors)));
  return c;
}
