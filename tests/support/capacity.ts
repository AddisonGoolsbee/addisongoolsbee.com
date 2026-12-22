import { cpus } from "node:os";

const times = () =>
  cpus().reduce(
    (sum, { times: t }) => ({ idle: sum.idle + t.idle, all: sum.all + t.user + t.nice + t.sys + t.idle + t.irq }),
    { idle: 0, all: 0 },
  );

// Cores idle right now, from a quarter second sample. The Clouds are shared with Bazel builds, and
// the load average still counts a build, or the test run before this one, for a minute after it ends.
export function freeCores() {
  const a = times();
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
  const b = times();
  return (cpus().length * (b.idle - a.idle)) / (b.all - a.all);
}

export const fit = (n: number, least: number, most: number) => Math.max(least, Math.min(most, Math.floor(n)));
