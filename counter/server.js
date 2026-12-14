import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COUNTERS, createApp } from "./app.js";
import { openStore, takeLock } from "./store.js";

const here = dirname(fileURLToPath(import.meta.url));
const dataFile = resolve(here, process.env.DATA_FILE ?? "data/counters.json");
const counters = (process.env.COUNTERS ?? COUNTERS.join(",")).split(",").map((c) => c.trim()).filter(Boolean);
const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8000);
const clientIpHeader = process.env.CLIENT_IP_HEADER?.toLowerCase() || undefined;

mkdirSync(dirname(dataFile), { recursive: true });
const releaseLock = takeLock(dataFile);
const store = openStore(dataFile);
const unseeded = counters.filter((c) => !store.has(c));
if (unseeded.length) {
  releaseLock();
  console.error(`Not seeded: ${unseeded.join(", ")}. Run node seed.js <counter> first.`);
  process.exit(1);
}

const { server } = createApp({ store, counters, clientIpHeader });
server.listen(port, host, () => {
  console.log(`high-fives on http://${host}:${server.address().port} counters=${counters.join(",")} data=${dataFile}`);
});

function stop() {
  server.close(() => {
    releaseLock();
    process.exit(0);
  });
  server.closeIdleConnections();
  setTimeout(() => {
    releaseLock();
    process.exit(0);
  }, 3000).unref();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
