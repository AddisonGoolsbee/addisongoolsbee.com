import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  activity,
  commitUrl,
  dateLabel,
  decode,
  featured,
  highlights,
  importance,
  listOrder,
  matches,
  pictureUrl,
  quotable,
  yearsActive,
  type RawData,
  type RawRepo,
} from "../../src/worlds/projects/data";

const DAY = 86400;
const T0 = Date.UTC(2021, 2, 1) / 1000;

const repo = (over: Partial<RawRepo>): RawRepo => ({
  name: "demo",
  description: "A demo",
  language: "TypeScript",
  homepage: "",
  url: "https://github.com/x/demo",
  stars: 2,
  created: "2021-03-01",
  pushed: "2021-04-01",
  base: T0,
  dt: [0, DAY, 2 * DAY],
  files: [3, 40, 1],
  lang: [0, 1, -1],
  subjects: ["Start", "Huge refactor", "Tidy"],
  hashes: ["aaaaaaa", "bbbbbbb", "ccccccc"],
  ...over,
});

const raw: RawData = {
  login: "someone",
  generated: "2026-12-09",
  languages: ["TypeScript", "CSS"],
  repos: [
    repo({}),
    repo({ name: "late", language: "", base: T0 + DAY / 2, dt: [0, 400 * DAY], files: [1, 2], lang: [1, 1], subjects: ["a", "b"], hashes: ["1234567", "89abcde"] }),
  ],
};

describe("decode", () => {
  const data = decode(raw);

  it("expands delta-encoded times and per-commit languages", () => {
    const [demo] = data.repos;
    expect(demo.commits.map((c) => c.time)).toEqual([T0, T0 + DAY, T0 + 3 * DAY]);
    expect(demo.commits.map((c) => c.language)).toEqual(["TypeScript", "CSS", ""]);
    expect(demo.first).toBe(T0);
    expect(demo.last).toBe(T0 + 3 * DAY);
    expect(demo.files).toBe(44);
  });

  it("links each commit to GitHub", () => {
    const demo = data.repos[0];
    expect(commitUrl(demo, demo.commits[1])).toBe("https://github.com/x/demo/commit/bbbbbbb");
  });

  it("takes the dominant commit language when the repo has none", () => {
    expect(data.repos[1].language).toBe("CSS");
  });

  it("merges every commit into one time-ordered list", () => {
    const times = data.commits.map((c) => c.time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(data.commits).toHaveLength(5);
    expect(data.commits[1].repo).toBe(1);
  });

  it("ends the timeline at the end of the generated day", () => {
    expect(new Date(data.generated * 1000).toISOString()).toBe("2026-12-09T23:59:59.000Z");
  });

  it("tells the story from meaningful commits and never features git noise", () => {
    const r = decode({
      ...raw,
      repos: [
        repo({
          dt: [0, DAY, DAY, DAY, DAY, DAY, DAY, DAY],
          files: [3, 900, 40, 2, 50, 7, 1, 1],
          lang: [0, 0, 0, 0, 0, 0, 0, 0],
          subjects: [
            "first commit",
            "WIP: interrupted by session limit",
            "Add the packet dissector",
            "Render the sky shell",
            "Update error handling",
            "Parse DNS records with name compression",
            "Merge branch 'feat/le-fields'",
            "Fix typo",
          ],
          hashes: ["a1", "b2", "c3", "d4", "e5", "f6", "g7", "h8"],
        }),
      ],
    }).repos[0];
    expect(highlights(r).map((h) => [h.label, h.commit.subject])).toEqual([
      ["Started", "Add the packet dissector"],
      ["Then", "Render the sky shell"],
      ["Then", "Parse DNS records with name compression"],
    ]);
  });

  it("features nothing when every commit is noise", () => {
    const r = decode({
      ...raw,
      repos: [
        repo({
          dt: [0, DAY, DAY],
          files: [1, 1, 1],
          lang: [0, 0, 0],
          subjects: ["Initial commit", "Refactor code", "Updates"],
          hashes: ["a1", "b2", "c3"],
        }),
      ],
    }).repos[0];
    expect(highlights(r)).toEqual([]);
  });

  it("rejects merges, WIP, vague subjects and secret hints", () => {
    for (const s of [
      "Merge branch 'feat/le-fields'",
      "WIP: interrupted by session limit",
      "Merge changes",
      "Refactor code",
      "Fix formatting",
      "Improve error handling",
      "Add missing files",
      "None of this works aaaah",
      "Revert refactoring :(",
      "Write readme",
      "Change IP address",
      "Updates",
      "fix",
      "wip",
      "Add kumquat hint and refactor",
    ])
      expect(quotable(s), s).toBe(false);
    for (const s of ["Improve website as food", "Cut page weight from 24 MB to 1.5 MB", "Implement sandwich mode", "Count repeat votes towards daily limit"])
      expect(quotable(s), s).toBe(true);
  });

  it("finds projects by any year they were worked on", () => {
    expect(matches(data.repos[1], "2022")).toBe(true);
    expect(matches(data.repos[1], "2024")).toBe(false);
  });

  it("bins activity across the active span", () => {
    const bins = activity(data.repos[1], 10);
    expect(bins).toHaveLength(10);
    expect(bins[0]).toBe(1);
    expect(bins[9]).toBe(1);
    expect(bins.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it("formats years active", () => {
    expect(yearsActive(data.repos[0])).toBe("2021");
    expect(yearsActive(data.repos[1])).toBe("2021–2022");
  });

  it("orders the list by latest commit and filters it by the search", () => {
    expect(listOrder(data.repos, "").map((r) => r.name)).toEqual(["late", "demo"]);
    expect(listOrder(data.repos, "late").map((r) => r.name)).toEqual(["late"]);
  });

  it("starts visitors on substantial projects that have a real picture and skips the one they are on", () => {
    const pic = (name: string, kind?: "site" | "code") => [{ file: `${name}-1`, w: 1280, h: 800, alt: name, ...(kind ? { kind } : {}) }];
    const big = decode({
      ...raw,
      repos: [
        repo({ name: "starter", description: "", dt: [0], files: [20], lang: [0], subjects: ["init"], hashes: ["1111111"], images: pic("starter") }),
        repo({ name: "here", homepage: "https://here.example", images: pic("here", "site") }),
        repo({ name: "shown", homepage: "https://shown.example", images: pic("shown", "site") }),
        repo({ name: "coded", homepage: "https://coded.example", images: pic("coded", "code") }),
        repo({ name: "plain" }),
      ],
    });
    expect(featured(big.repos, 3, "here").map((r) => r.name)).toEqual(["shown", "starter"]);
  });

  it("points pictures at their thumbnail, large and sphere tile files", () => {
    const pic = { file: "demo-1", w: 1600, h: 900, alt: "Demo" };
    expect(pictureUrl(pic, "thumb")).toBe("/project-media/demo-1-t.webp");
    expect(pictureUrl(pic, "large")).toBe("/project-media/demo-1.webp");
    expect(pictureUrl(pic, "tile")).toBe("/project-media/demo-1-tile.webp");
    expect(pictureUrl(pic, "tile2x")).toBe("/project-media/demo-1-tile2x.webp");
    expect(data.repos[0].images).toEqual([]);
  });

  it("links a folded project's commits to the repo each one came from", () => {
    const r = decode({
      ...raw,
      repos: [repo({ also: [{ name: "demo-backend", url: "https://github.com/x/demo-backend", fork: false, commits: 1 }], parts: [0, 1, 0] })],
    }).repos[0];
    expect(r.commits.map((c) => commitUrl(r, c))).toEqual([
      "https://github.com/x/demo/commit/aaaaaaa",
      "https://github.com/x/demo-backend/commit/bbbbbbb",
      "https://github.com/x/demo/commit/ccccccc",
    ]);
  });

  it("weighs a project by commits, active days, stars, a live site and owning it", () => {
    const one = (over: Partial<RawRepo>) => decode({ ...raw, repos: [repo(over)] }).repos[0];
    const base = importance(one({}));
    expect(base).toBeCloseTo(1.2 * Math.log2(4) + 1.2 * Math.log2(4) + 1.5 * Math.log2(3) + 1, 6);
    expect(importance(one({ homepage: "https://demo.example" })) - base).toBeCloseTo(2, 6);
    expect(base - importance(one({ fork: true }))).toBeCloseTo(1, 6);
    expect(importance(one({ dt: [0, 60, 60], stars: 2 }))).toBeLessThan(base);
  });

  it("dates a one-year project by its month and a longer one by its years", () => {
    expect(dateLabel(data.repos[0])).toBe("Mar 2021");
    expect(dateLabel(data.repos[1])).toBe("2021–2022");
  });

  it("matches search on name, description and language", () => {
    expect(matches(data.repos[0], "")).toBe(true);
    expect(matches(data.repos[0], "  DEM ")).toBe(true);
    expect(matches(data.repos[0], "typescript")).toBe(true);
    expect(matches(data.repos[0], "rust")).toBe(false);
  });
});

describe("committed projects data", () => {
  const file = readFileSync(resolve(__dirname, "../../src/worlds/projects/data/projects.json"), "utf8");
  const data = JSON.parse(file) as RawData;

  it("stays small", () => {
    expect(gzipSync(file).length).toBeLessThan(300 * 1024);
  });

  it("features no merge, WIP or duplicate commit in any project's story", () => {
    for (const r of decode(data).repos) {
      const story = highlights(r).map((h) => h.commit.subject);
      expect(story.filter((t) => /^merge\b|\bwip\b/i.test(t)), r.name).toEqual([]);
      expect(new Set(story).size, r.name).toBe(story.length);
    }
  });

  it("holds no email addresses", () => {
    expect(file).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });

  it("keeps every per-commit array aligned and non-empty", () => {
    expect(data.repos.length).toBeGreaterThan(10);
    for (const r of data.repos) {
      const n = r.dt.length;
      expect(n).toBeGreaterThan(0);
      expect([r.files.length, r.lang.length, r.subjects.length, r.hashes.length]).toEqual([n, n, n, n]);
      expect(r.hashes.every((h) => /^[0-9a-f]{7}$/.test(h))).toBe(true);
      expect(r.dt.slice(1).every((d) => d >= 0)).toBe(true);
      expect(r.lang.every((l) => l >= -1 && l < data.languages.length)).toBe(true);
      expect(r.subjects.every((s) => s.length <= 72)).toBe(true);
    }
  });

  it("leaves out the repos Addison asked to drop and folds split repos into one project", () => {
    const names = data.repos.map((r) => r.name);
    for (const gone of ["pixelpit", "second-of-fame", "two-second-fame", "edx-game-development-course", "computer-from-scratch", "wiry", "herdr-app", "rankyale-backend"])
      expect(names, gone).not.toContain(gone);
    expect(names).toContain("addisongoolsbee");
    const herdr = data.repos.find((r) => r.name === "herdr-mods")!;
    expect(herdr.also?.map((p) => p.name)).toEqual(["herdr-app", "herdr-core"]);
    expect(herdr.parts).toHaveLength(herdr.dt.length);
  });

  it("ships the two sphere tiles for every cover", () => {
    const media = resolve(__dirname, "../../public");
    for (const r of data.repos) {
      const pic = r.images?.[0];
      if (!pic) continue;
      expect(existsSync(media + pictureUrl(pic, "tile")), r.name).toBe(true);
      expect(existsSync(media + pictureUrl(pic, "tile2x")), r.name).toBe(true);
    }
  });

  it("ships every picture it lists, in both sizes", () => {
    const media = resolve(__dirname, "../../public");
    const pics = data.repos.flatMap((r) => r.images ?? []);
    expect(pics.length).toBeGreaterThan(5);
    for (const pic of pics) {
      expect(pic.alt.length).toBeGreaterThan(3);
      expect(existsSync(media + pictureUrl(pic, "thumb"))).toBe(true);
      expect(existsSync(media + pictureUrl(pic, "large"))).toBe(true);
    }
  });

  it("drops starter boilerplate descriptions", () => {
    expect(data.repos.some((r) => /starter application/i.test(r.description))).toBe(false);
  });
});
