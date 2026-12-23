import { createPocket, type Pocket } from "./core";
import { STORE_KEY } from "./store";

export const pocket = createPocket(window.localStorage);

window.addEventListener("storage", (e) => {
  if (e.key === STORE_KEY || e.key === null) pocket.reload(window.localStorage.getItem(STORE_KEY));
});

declare global {
  interface Window {
    __pocket?: Pocket;
  }
}

if (import.meta.env.DEV) window.__pocket = pocket;

export type { Pocket };
export type * from "./types";
