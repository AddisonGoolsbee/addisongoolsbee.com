// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { EDGES } from "../../src/engine/portals";
import { crossing, EDGE_ENDS, edgeOpen, forgetKeys, grant, hasKey, KEYS_STORE, parseKeys } from "../../src/secrets/keys";

beforeEach(() => forgetKeys());

describe("keys", () => {
  it("know every edge's two ends exactly as portals.ts does", () => {
    expect(Object.keys(EDGE_ENDS).sort()).toEqual(Object.keys(EDGES).sort());
    for (const [id, e] of Object.entries(EDGES)) expect(EDGE_ENDS[id as keyof typeof EDGES], id).toEqual({ from: e.from, to: e.to });
  });

  it("open an edge only with the key of the place across it", () => {
    expect(crossing("shaft", "moon")).toBe("vault");
    expect(crossing("shaft", "vault")).toBe("moon");
    expect(crossing("card", "galaxy")).toBeUndefined();
    expect(edgeOpen("shaft", "moon")).toBe(false);
    grant("vault");
    expect(edgeOpen("shaft", "moon")).toBe(true);
    expect(edgeOpen("shaft", "vault")).toBe(false);
    expect(edgeOpen("card", "galaxy")).toBe(true);
  });

  it("persist, report only fresh grants, and forget", () => {
    expect(grant("moon", "lab")).toEqual(["moon", "lab"]);
    expect(grant("moon")).toEqual([]);
    expect(parseKeys(localStorage.getItem(KEYS_STORE))).toEqual(["moon", "lab"]);
    expect(document.documentElement.dataset.keys).toBe("moon lab");
    forgetKeys();
    expect(hasKey("moon")).toBe(false);
    expect(localStorage.getItem(KEYS_STORE)).toBeNull();
  });

  it("ignore junk in storage", () => {
    expect(parseKeys("nope")).toEqual([]);
    expect(parseKeys(JSON.stringify({ v: 1, keys: ["moon", "nope", 3, "moon"] }))).toEqual(["moon"]);
  });
});
