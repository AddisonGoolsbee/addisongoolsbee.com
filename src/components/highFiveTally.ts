import { createSignal } from "solid-js";

export type Shown = number | "loading" | "failed";

export function createTally() {
  let server: number | null = null;
  let failed = false;
  let sent = 0;
  let settled = 0;
  const flying = new Set<number>();
  const [shown, setShown] = createSignal<Shown>("loading");

  const show = () => {
    if (server === null) return setShown(failed ? "failed" : "loading");
    let ahead = 0;
    for (const k of flying) if (k > settled) ahead++;
    setShown(server + ahead);
  };

  return {
    shown,
    read(value: number) {
      server = Math.max(server ?? 0, value);
      show();
    },
    readFailed() {
      failed = true;
      show();
    },
    press() {
      const k = ++sent;
      flying.add(k);
      show();
      return {
        answer(value: number) {
          flying.delete(k);
          settled = Math.max(settled, k);
          server = Math.max(server ?? 0, value);
          show();
        },
        refused() {
          flying.delete(k);
          show();
        },
      };
    },
  };
}
