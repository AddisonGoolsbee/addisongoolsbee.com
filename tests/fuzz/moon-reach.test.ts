// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { forget } from "./kit/capture";
import { SEEDS } from "./kit/driver";
import { failed, tour } from "./kit/reach";
import { awayFromMoonlet, moon, nearMoon, openMoon } from "./places/moon";
import { MOON_THINGS } from "./places/moon-things";

const deep = SEEDS > 0;

const fresh = () => {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  return openMoon(0);
};

const run = (only: (id: string) => boolean) => {
  const p = fresh();
  const r = tour(moon, p, MOON_THINGS, only, { hop: awayFromMoonlet(p), sprint: false, near: deep ? undefined : nearMoon(p) });
  console.log("moon reach", r.frames, "frames", JSON.stringify(r.violation), JSON.stringify(failed(r.results)));
  p.dispose();
  return r;
};

const LINE = /^line-/;
const FINDS = /^(stage-door|top-billing|price-tag|corner-\d)$/;

describe("moon reach", () => {
  it("the mound, the lamp post, the flag, the two padlocks and the hatch wheel are reachable and do what they say", () => {
    const r = run((id) => !/^(rock|jug)-/.test(id) && !LINE.test(id) && !FINDS.test(id));
    expect(r.undeclared).toEqual([]);
    expect(r.violation).toBeNull();
    expect(failed(r.results)).toEqual([]);
    expect(r.results.map((x) => x.id).sort()).toEqual(["dust", "flag", "lock:moon-hatch", "lock:moon-pad", "mast", "wheel"]);
  });
});

describe("moon reach, fly line", () => {
  it("the fly line foot carries you up to the loft and the top carries you back down", () => {
    const r = run((id) => (deep ? LINE.test(id) : id === "line-foot"));
    expect(r.violation).toBeNull();
    expect(failed(r.results)).toEqual([]);
    expect(r.results.map((x) => x.id)).toEqual(deep ? ["line-foot", "line-top"] : ["line-foot"]);
  });
});
