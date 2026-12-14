import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGlobalCount, MOST_PER_HIT, SEND_EVERY_MS } from "../../src/utils/globalCount";

type Reply = { status: number; value?: unknown; retryAfter?: number } | "unreachable";

let replies: Reply[];
let total: number;
let posts: number[];

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
  replies = [];
  total = 1000;
  posts = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method !== "POST") return json(200, { value: total });
      const n = Number(new URL(url, "http://x").searchParams.get("n"));
      posts.push(n);
      const r = replies.shift();
      if (r === "unreachable") throw new TypeError("Failed to fetch");
      if (r && r.status !== 200) return json(r.status, { value: total }, r.retryAfter ? { "Retry-After": String(r.retryAfter) } : {});
      total += n;
      return json(200, { value: r?.value ?? total });
    }),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const errors = { load: "load", hit: "hit" };
const settle = () => vi.advanceTimersByTimeAsync(0);

describe("global count", () => {
  it("adds a press in the same tick and settles on the counter's answer", async () => {
    const c = createGlobalCount("highfive", errors);
    expect(c.shown()).toBe("loading");
    await c.load();
    c.add();
    expect(c.shown()).toBe(1001);
    await settle();
    expect(posts).toEqual([1]);
    expect(c.shown()).toBe(1001);
  });

  it("sends presses in batches every two seconds and never goes backwards", async () => {
    const c = createGlobalCount("highfive", errors);
    await c.load();
    const seen: number[] = [];
    for (let i = 0; i < 60; i++) {
      c.add();
      seen.push(c.shown() as number);
      await vi.advanceTimersByTimeAsync(50);
    }
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS * 2);
    seen.push(c.shown() as number);
    expect(posts.reduce((a, b) => a + b, 0)).toBe(60);
    expect(posts.length).toBeLessThanOrEqual(3);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.at(-1)).toBe(1060);
  });

  it("keeps up with twenty presses a second without a backlog", async () => {
    const c = createGlobalCount("highfive", errors);
    await c.load();
    for (let i = 0; i < 20 * 60; i++) {
      c.add();
      await vi.advanceTimersByTimeAsync(50);
    }
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
    expect(Math.max(...posts)).toBeLessThanOrEqual(MOST_PER_HIT);
    expect(posts.reduce((a, b) => a + b, 0)).toBe(1200);
    expect(posts.length).toBeLessThanOrEqual(32);
  });

  it("takes in everyone else's high fives from the answer", async () => {
    const c = createGlobalCount("highfive", errors);
    await c.load();
    replies.push({ status: 200, value: 1050 });
    c.add();
    await settle();
    c.add();
    expect(c.shown()).toBe(1051);
  });

  it("holds a press the counter asked to wait, and sends it again after Retry-After", async () => {
    const c = createGlobalCount("highfive", errors);
    await c.load();
    replies.push({ status: 429, retryAfter: 3 });
    c.add();
    await settle();
    expect(c.shown()).toBe(1001);
    await vi.advanceTimersByTimeAsync(2900);
    expect(posts).toEqual([1]);
    await vi.advanceTimersByTimeAsync(200);
    expect(posts).toEqual([1, 1]);
    expect(c.shown()).toBe(1001);
  });

  it("takes back only presses the counter refused or never got", async () => {
    const c = createGlobalCount("highfive", errors);
    await c.load();
    replies.push({ status: 403 });
    c.add();
    expect(c.shown()).toBe(1001);
    await settle();
    expect(c.shown()).toBe(1000);
    replies.push("unreachable");
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
    c.add();
    await vi.advanceTimersByTimeAsync(0);
    expect(c.shown()).toBe(1000);
  });

  it("shows nothing when the first read fails until a press gets an answer", async () => {
    const c = createGlobalCount("highfive", errors);
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await c.load();
    expect(c.shown()).toBe("failed");
    c.add();
    await settle();
    expect(c.shown()).toBe(1001);
  });

  it("keeps the higher of a late first read and a press answer", async () => {
    const c = createGlobalCount("highfive", errors);
    c.add();
    expect(c.shown()).toBe("loading");
    await settle();
    expect(c.shown()).toBe(1001);
    total = 990;
    await c.load();
    expect(c.shown()).toBe(1001);
  });
});
