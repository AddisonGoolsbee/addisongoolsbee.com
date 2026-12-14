import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { dirname } from "node:path";

export function openStore(file) {
  const data = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { counters: {} };

  function save() {
    const tmp = `${file}.tmp`;
    const fd = openSync(tmp, "w");
    try {
      writeSync(fd, JSON.stringify(data, null, 2) + "\n");
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmp, file);
    const dir = openSync(dirname(file), "r");
    try {
      fsyncSync(dir);
    } finally {
      closeSync(dir);
    }
  }

  return {
    has(key) {
      return Object.hasOwn(data.counters, key);
    },
    get(key) {
      const counter = data.counters[key];
      return counter.seed + counter.hits;
    },
    hit(key, fives = 1) {
      const counter = data.counters[key];
      counter.hits += fives;
      try {
        save();
      } catch (err) {
        counter.hits -= fives;
        throw err;
      }
      return counter.seed + counter.hits;
    },
    seed(key, value, { resetHits }) {
      const counter = data.counters[key] ?? { seed: 0, hits: 0 };
      counter.seed = value;
      counter.seededAt = new Date().toISOString();
      if (resetHits) counter.hits = 0;
      data.counters[key] = counter;
      save();
      return counter;
    },
  };
}

function pidAlive(pid) {
  try {
    return /(server|seed)\.js/.test(readFileSync(`/proc/${pid}/cmdline`, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return false;
    throw err;
  }
}

export function runningPid(file) {
  const lock = `${file}.lock`;
  if (!existsSync(lock)) return null;
  const pid = Number(readFileSync(lock, "utf8"));
  return pidAlive(pid) ? pid : null;
}

export function takeLock(file) {
  const pid = runningPid(file);
  if (pid && pid !== process.pid) throw new Error(`${file} is in use by pid ${pid}`);
  const lock = `${file}.lock`;
  writeFileSync(lock, String(process.pid));
  return () => {
    if (existsSync(lock) && Number(readFileSync(lock, "utf8")) === process.pid) unlinkSync(lock);
  };
}
