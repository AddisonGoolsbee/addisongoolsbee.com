import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COUNTERS, createHandler } from "./app.js";
import { openStore } from "./store.js";

export const DEV_PATH = "/__counter";
export const DEV_SEED = 1000;
const DEV_DATA_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "data/dev.json");

export function counterDevServer({ dataFile = DEV_DATA_FILE } = {}) {
  return {
    name: "high-fives-dev-counter",
    apply: "serve",
    configureServer(server) {
      mkdirSync(dirname(dataFile), { recursive: true });
      const store = openStore(dataFile);
      for (const c of COUNTERS) if (!store.has(c)) store.seed(c, DEV_SEED, { resetHits: true });
      const handle = createHandler({
        store,
        counters: COUNTERS,
        allowOrigin: (origin, req) => origin === `http://${req.headers.host}`,
      });
      server.middlewares.use(DEV_PATH, handle);
    },
  };
}
