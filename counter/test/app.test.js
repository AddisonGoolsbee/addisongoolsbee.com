import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { COUNTERS, createApp } from "../app.js";
import { clientKey, createLimiter, DEFAULT_LIMITS } from "../limiter.js";
import { openStore } from "../store.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const SITE = "https://addisongoolsbee.com";
const roomy = {
  burst: { capacity: 1e6, perSecond: 1e6 },
  sustained: { capacity: 1e6, perSecond: 1e6 },
  global: { capacity: 1e6, perSecond: 1e6 },
  maxClients: 1000,
};

const cleanup = [];
after(() => Promise.all(cleanup.map((fn) => fn())));

function tempFile() {
  const dir = mkdtempSync(join(tmpdir(), "high-fives-"));
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "counters.json");
}

async function start(options) {
  const { server } = createApp({ counters: ["highfive"], ...options });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanup.push(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

function raw(base, path, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request(base + path, { method, headers }, (res) => {
      let text = "";
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, json: text ? JSON.parse(text) : null }));
    });
    req.on("error", reject);
    req.end(body);
  });
}

const hit = (base, headers = {}) => raw(base, "/hit/highfive", { method: "POST", headers: { origin: SITE, ...headers } });

describe("counter", () => {
  let file;
  let base;
  before(async () => {
    file = tempFile();
    const store = openStore(file);
    store.seed("highfive", 49233, { resetHits: true });
    base = await start({ store, limits: roomy });
  });

  test("get returns the seeded value with CORS for the site", async () => {
    const res = await raw(base, "/get/highfive", { headers: { origin: SITE } });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { value: 49233 });
    assert.equal(res.headers["access-control-allow-origin"], SITE);
    assert.equal(res.headers["cache-control"], "no-store");
    assert.equal(res.headers["set-cookie"], undefined);
  });

  test("hit increments and is on disk before it answers", async () => {
    const before = (await raw(base, "/get/highfive")).json.value;
    const res = await hit(base);
    assert.equal(res.status, 200);
    assert.equal(res.json.value, before + 1);
    const saved = JSON.parse(readFileSync(file, "utf8")).counters.highfive;
    assert.equal(saved.seed + saved.hits, before + 1);
  });

  test("parallel hits are all counted", async () => {
    const before = (await raw(base, "/get/highfive")).json.value;
    const results = await Promise.all(Array.from({ length: 100 }, () => hit(base)));
    assert.ok(results.every((r) => r.status === 200));
    assert.deepEqual(new Set(results.map((r) => r.json.value)).size, 100);
    assert.equal((await raw(base, "/get/highfive")).json.value, before + 100);
  });

  test("a hit can carry a batch of up to fifty high fives, and nothing else", async () => {
    const before = (await raw(base, "/get/highfive")).json.value;
    const res = await raw(base, "/hit/highfive?n=12", { method: "POST", headers: { origin: SITE } });
    assert.equal(res.status, 200);
    assert.equal(res.json.value, before + 12);
    for (const n of ["0", "51", "1.5", "-2", "", "lots", "1e1"]) {
      assert.equal((await raw(base, `/hit/highfive?n=${n}`, { method: "POST", headers: { origin: SITE } })).status, 400, n);
    }
    assert.equal((await raw(base, "/get/highfive")).json.value, before + 12);
  });

  test("the count survives a restart", async () => {
    const value = (await raw(base, "/get/highfive")).json.value;
    const again = await start({ store: openStore(file), limits: roomy });
    assert.equal((await raw(again, "/get/highfive")).json.value, value);
  });

  test("other origins can neither read nor hit", async () => {
    const read = await raw(base, "/get/highfive", { headers: { origin: "https://evil.example" } });
    assert.equal(read.headers["access-control-allow-origin"], undefined);
    assert.equal((await hit(base, { origin: "https://evil.example" })).status, 403);
    assert.equal((await raw(base, "/hit/highfive", { method: "POST" })).status, 403);
    assert.equal((await hit(base, { origin: "https://addisongoolsbee.com.evil.example" })).status, 403);
  });

  test("local dev origins are refused by default", async () => {
    for (const origin of ["http://localhost:4310", "http://127.0.0.1:5173", "null"]) {
      const res = await hit(base, { origin });
      assert.equal(res.status, 403);
      assert.equal(res.headers["access-control-allow-origin"], undefined);
    }
  });

  test("a caller can allow other origins, and then the site is refused", async () => {
    const store = openStore(tempFile());
    store.seed("highfive", 7, { resetHits: true });
    const dev = await start({ store, limits: roomy, allowOrigin: (origin) => origin === "http://localhost:3000" });
    const res = await hit(dev, { origin: "http://localhost:3000" });
    assert.equal(res.status, 200);
    assert.equal(res.headers["access-control-allow-origin"], "http://localhost:3000");
    assert.equal((await hit(dev)).status, 403);
  });

  test("preflight answers allowed origins only", async () => {
    const ok = await raw(base, "/hit/highfive", { method: "OPTIONS", headers: { origin: SITE } });
    assert.equal(ok.status, 204);
    assert.equal(ok.headers["access-control-allow-methods"], "POST");
    const no = await raw(base, "/hit/highfive", { method: "OPTIONS", headers: { origin: "https://evil.example" } });
    assert.equal(no.status, 403);
  });

  test("wrong methods, unknown counters and odd requests are refused", async () => {
    assert.equal((await raw(base, "/hit/highfive", { headers: { origin: SITE } })).status, 405);
    assert.equal((await raw(base, "/get/highfive", { method: "POST" })).status, 405);
    assert.equal((await raw(base, "/get/other")).status, 404);
    assert.equal((await raw(base, "/get/HighFive")).status, 404);
    assert.equal((await raw(base, "/")).status, 404);
    assert.equal((await raw(base, `/get/${"a".repeat(300)}`)).status, 414);
    const withBody = await raw(base, "/hit/highfive", { method: "POST", headers: { origin: SITE }, body: "x".repeat(10) });
    assert.equal(withBody.status, 413);
    const bigHeader = await raw(base, "/get/highfive", { headers: { "x-filler": "x".repeat(20_000) } });
    assert.equal(bigHeader.status, 431);
  });

  test("health", async () => {
    const res = await raw(base, "/health");
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true });
  });
});

describe("juggle counter", () => {
  let base;
  before(async () => {
    const store = openStore(tempFile());
    store.seed("highfive", 49233, { resetHits: true });
    store.seed("juggle", 0, { resetHits: true });
    base = await start({ store, counters: COUNTERS, limits: { ...roomy, burst: { capacity: 3, perSecond: 1e-9 } } });
  });

  test("the server serves highfive and juggle by default", () => {
    assert.deepEqual(COUNTERS, ["highfive", "juggle"]);
  });

  test("juggles count on their own counter", async () => {
    assert.deepEqual((await raw(base, "/get/juggle")).json, { value: 0 });
    const res = await raw(base, "/hit/juggle", { method: "POST", headers: { origin: SITE } });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { value: 1 });
    assert.deepEqual((await raw(base, "/get/highfive")).json, { value: 49233 });
  });

  test("one client's high fives and juggles share a rate limit", async () => {
    assert.equal((await hit(base)).status, 200);
    assert.equal((await raw(base, "/hit/juggle", { method: "POST", headers: { origin: SITE } })).status, 200);
    const refused = await raw(base, "/hit/juggle", { method: "POST", headers: { origin: SITE } });
    assert.equal(refused.status, 429);
    assert.deepEqual(refused.json, { error: "Too many high fives", value: 2 });
  });
});

describe("rate limits", () => {
  test("a masher gets a burst, then about twenty a second", async () => {
    let t = 0;
    const store = openStore(tempFile());
    store.seed("highfive", 0, { resetHits: true });
    const base = await start({ store, now: () => t });
    const results = [];
    for (let i = 0; i < 65; i++) results.push((await hit(base)).status);
    assert.equal(results.filter((s) => s === 200).length, 60);
    const limited = await hit(base);
    assert.equal(limited.status, 429);
    assert.equal(limited.json.value, 60);
    assert.ok(Number(limited.headers["retry-after"]) >= 1);
    t += 1000;
    let more = 0;
    for (let i = 0; i < 25; i++) if ((await hit(base)).status === 200) more++;
    assert.equal(more, 20);
  });

  test("a hand pressing twenty a second for twenty minutes, sent in batches of forty every two seconds, is never refused", async () => {
    let t = 0;
    const store = openStore(tempFile());
    store.seed("highfive", 0, { resetHits: true });
    const base = await start({ store, now: () => t });
    const refused = [];
    for (let pressed = 0; pressed < 24_000; pressed += 40) {
      t += 2000;
      const res = await raw(base, "/hit/highfive?n=40", { method: "POST", headers: { origin: SITE } });
      if (res.status !== 200) refused.push(pressed);
    }
    assert.deepEqual(refused, []);
    assert.equal(store.get("highfive"), 24_000);
  });

  test("one client gets 20,000 up front and 20,000 an hour", () => {
    let t = 0;
    const limiter = createLimiter(undefined, () => t);
    let counted = 0;
    for (let s = 0; s < 3600; s++, t += 1000) {
      for (let i = 0; i < 25; i++) if (limiter.take("1.2.3.4").ok) counted++;
    }
    assert.ok(counted <= 20_000 + 20_000 + 1, `counted ${counted}`);
    assert.ok(counted >= 39_000, `counted ${counted}`);
  });

  test("a batch costs its size, so big batches run out as fast as single presses", () => {
    let t = 0;
    const limiter = createLimiter(undefined, () => t);
    let counted = 0;
    for (let s = 0; s < 3600; s++, t += 1000) if (limiter.take("1.2.3.4", 50).ok) counted += 50;
    assert.ok(counted <= 20_000 + 20_000 + 50, `counted ${counted}`);
    assert.ok(counted >= 39_900, `counted ${counted}`);
  });

  test("all clients together are capped at 100,000 an hour", () => {
    let t = 0;
    const limiter = createLimiter(undefined, () => t);
    let counted = 0;
    for (let s = 0; s < 3600; s++, t += 1000) {
      for (let i = 0; i < 40; i++) if (limiter.take(`10.0.${s % 250}.${i}`, 5).ok) counted += 5;
    }
    assert.ok(counted <= 200_005, `counted ${counted}`);
    assert.ok(counted >= 199_000, `counted ${counted}`);
  });

  test("the client table stays bounded", () => {
    const limiter = createLimiter({ ...DEFAULT_LIMITS, maxClients: 100 });
    for (let i = 0; i < 1000; i++) limiter.take(`10.0.${i >> 8}.${i & 255}`);
    assert.equal(limiter.size, 100);
  });

  test("the client comes from the configured proxy header", async () => {
    const store = openStore(tempFile());
    store.seed("highfive", 0, { resetHits: true });
    const base = await start({ store, clientIpHeader: "x-real-ip", now: () => 0 });
    assert.equal((await hit(base)).status, 400);
    for (let i = 0; i < 60; i++) assert.equal((await hit(base, { "x-real-ip": "203.0.113.5" })).status, 200);
    assert.equal((await hit(base, { "x-real-ip": "203.0.113.5" })).status, 429);
    assert.equal((await hit(base, { "x-real-ip": "203.0.113.6" })).status, 200);
    assert.equal((await hit(base, { "x-real-ip": "2001:db8:1:2::1" })).status, 200);
    assert.equal((await hit(base, { "x-real-ip": "not an address" })).status, 400);
  });

  test("x-forwarded-for uses the last address, the one the proxy appended", async () => {
    const store = openStore(tempFile());
    store.seed("highfive", 0, { resetHits: true });
    const base = await start({ store, clientIpHeader: "x-forwarded-for", now: () => 0 });
    for (let i = 0; i < 60; i++) {
      const spoofed = `10.9.${i}.1, 198.51.100.${i}, 203.0.113.5`;
      assert.equal((await hit(base, { "x-forwarded-for": spoofed })).status, 200);
    }
    assert.equal((await hit(base, { "x-forwarded-for": "1.1.1.1, 203.0.113.5" })).status, 429);
    assert.equal((await hit(base, { "x-forwarded-for": "203.0.113.5, 203.0.113.6" })).status, 200);
    assert.equal((await hit(base, { "x-forwarded-for": "2001:db8:1:2::1" })).status, 200);
    assert.equal((await hit(base, { "x-forwarded-for": "203.0.113.7, garbage" })).status, 400);
    assert.equal((await hit(base, { "x-forwarded-for": "203.0.113.7, " })).status, 400);
  });

  test("a hit without the configured header is refused, not pooled with other visitors", async (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const store = openStore(tempFile());
    store.seed("highfive", 0, { resetHits: true });
    const base = await start({ store, clientIpHeader: "x-forwarded-for", limits: roomy });
    for (const headers of [{}, { "x-forwarded-for": "" }, { "x-forwarded-for": "  " }]) {
      const res = await hit(base, headers);
      assert.equal(res.status, 400);
      assert.deepEqual(res.json, { error: "Unknown client address" });
    }
    assert.equal(warn.mock.callCount(), 3);
    assert.match(warn.mock.calls[0].arguments[0], /without a x-forwarded-for header/);
    assert.equal((await raw(base, "/get/highfive")).json.value, 0);
  });

  test("addresses in one IPv6 /64 share a bucket", () => {
    assert.equal(clientKey("2001:db8:1:2::1"), clientKey("2001:0db8:0001:0002:ffff:ffff:ffff:ffff"));
    assert.notEqual(clientKey("2001:db8:1:2::1"), clientKey("2001:db8:1:3::1"));
    assert.equal(clientKey("::ffff:203.0.113.5"), "203.0.113.5");
    assert.equal(clientKey("::1"), "0:0:0:0::/64");
    assert.equal(clientKey("garbage"), null);
  });
});

describe("server and seed scripts", () => {
  test("the server refuses to start unseeded, and seeding refuses while it runs", async () => {
    const file = tempFile();
    const env = { ...process.env, DATA_FILE: file, PORT: "0" };
    const unseeded = spawnSync(process.execPath, ["server.js"], { cwd: root, env, encoding: "utf8" });
    assert.equal(unseeded.status, 1);
    assert.match(unseeded.stderr, /Not seeded: highfive, juggle/);

    const seeded = spawnSync(process.execPath, ["seed.js", "highfive", "49233", "--reset-hits"], { cwd: root, env, encoding: "utf8" });
    assert.equal(seeded.status, 0, seeded.stderr);
    assert.match(seeded.stdout, /seed 49233 \+ hits 0 = 49233/);
    const half = spawnSync(process.execPath, ["server.js"], { cwd: root, env, encoding: "utf8" });
    assert.equal(half.status, 1);
    assert.match(half.stderr, /Not seeded: juggle\./);
    const juggles = spawnSync(process.execPath, ["seed.js", "juggle", "0", "--reset-hits"], { cwd: root, env, encoding: "utf8" });
    assert.equal(juggles.status, 0, juggles.stderr);

    const server = spawn(process.execPath, ["server.js"], { cwd: root, env });
    const ready = await new Promise((resolve, reject) => {
      server.stdout.on("data", (chunk) => resolve(String(chunk)));
      server.on("exit", (code) => reject(new Error(`server exited ${code}`)));
    });
    assert.match(ready, /high-fives on http:\/\/127\.0\.0\.1:\d+/);
    assert.ok(existsSync(`${file}.lock`));

    const blocked = spawnSync(process.execPath, ["seed.js", "highfive", "1"], { cwd: root, env, encoding: "utf8" });
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, new RegExp(`in use by pid ${server.pid}`));

    server.kill("SIGTERM");
    assert.equal(await new Promise((resolve) => server.on("exit", resolve)), 0);
    assert.ok(!existsSync(`${file}.lock`));

    const resync = spawnSync(process.execPath, ["seed.js", "highfive", "49300"], { cwd: root, env, encoding: "utf8" });
    assert.equal(resync.status, 0, resync.stderr);
    assert.match(resync.stdout, /seed 49300 \+ hits 0 = 49300/);
  });

  test("a stale lock whose pid now belongs to another program does not block", () => {
    const file = tempFile();
    const other = spawn("sleep", ["30"]);
    try {
      writeFileSync(`${file}.lock`, String(other.pid));
      const env = { ...process.env, DATA_FILE: file };
      const seeded = spawnSync(process.execPath, ["seed.js", "highfive", "5"], { cwd: root, env, encoding: "utf8" });
      assert.equal(seeded.status, 0, seeded.stderr);
    } finally {
      other.kill();
    }
  });
});
