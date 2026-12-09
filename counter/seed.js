import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openStore, takeLock } from "./store.js";

const ABACUS_GET = "https://abacus.jasoncameron.dev/get/addisongoolsbee.com/";

const args = process.argv.slice(2);
const resetHits = args.includes("--reset-hits");
const [counter, given] = args.filter((a) => !a.startsWith("--"));
if (!counter || !/^[a-z0-9-]{1,32}$/.test(counter) || (given !== undefined && !/^\d+$/.test(given))) {
  console.error("Usage: node seed.js <counter> [value] [--reset-hits]");
  console.error("Without a value, reads the counter's current value from abacus.");
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const dataFile = resolve(here, process.env.DATA_FILE ?? "data/counters.json");
mkdirSync(dirname(dataFile), { recursive: true });
const releaseLock = takeLock(dataFile);
try {
  let value = given === undefined ? undefined : Number(given);
  if (value === undefined) {
    const res = await fetch(ABACUS_GET + counter);
    if (!res.ok) throw new Error(`abacus answered ${res.status}`);
    value = (await res.json()).value;
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`abacus sent ${JSON.stringify(value)}`);
    console.log(`abacus ${counter} = ${value} at ${new Date().toISOString()}`);
  }
  const store = openStore(dataFile);
  const record = store.seed(counter, value, { resetHits });
  console.log(`${counter}: seed ${record.seed} + hits ${record.hits} = ${record.seed + record.hits}`);
} finally {
  releaseLock();
}
