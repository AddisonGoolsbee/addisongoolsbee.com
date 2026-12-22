// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { catalog } from "../../src/worlds/arcade/catalog";
import { createRoom } from "../../src/worlds/arcade/room/scene";
import { layout } from "../../src/worlds/arcade/room/stations";
import type { ArcadeMeta, ArcadeMount } from "../../src/worlds/arcade/types";
import { KEYS } from "../../src/secrets/keys";
import { OPEN } from "../../src/worlds/arcade/rewards";
import { forget } from "./kit/capture";
import { heard } from "./kit/canvas";
import { pressAll } from "./kit/locks";
import { bindLayer } from "../../src/engine/sound";
import type { Target } from "../../src/engine/interact";
import { type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { fuzzes } from "./kit/suite";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";
import { holdKey } from "./kit/keys";
import { pocket } from "../../src/pocket";
import { lockOpen, syncKeys } from "../../src/pocket/locks";

vi.mock("three", async () => (await import("./kit/three")).mocked());

const registered = vi.hoisted(() => [] as Target[]);
vi.mock("../../src/engine/interact", async (original) => {
  const m = await original<typeof import("../../src/engine/interact")>();
  return {
    ...m,
    createInteract: (...a: Parameters<typeof m.createInteract>) => {
      const i = m.createInteract(...a);
      const register = i.register;
      i.register = (t) => {
        registered.push(t);
        const off = register(t);
        return () => {
          off();
          registered.splice(registered.indexOf(t), 1);
        };
      };
      return i;
    },
  };
});

const metas = import.meta.glob<ArcadeMeta>("../../src/worlds/arcade/games/*/meta.ts", { eager: true, import: "default" });
const mounts = import.meta.glob<ArcadeMount>("../../src/worlds/arcade/games/*/game.ts", { import: "default" });
const framed = new Set(Object.values(metas).filter((m) => m.frame !== undefined).map((m) => m.id));
const games = catalog(metas, mounts, framed);
const stations = layout(games, (id) => (KEYS as readonly string[]).includes(id));
const none = Object.fromEntries(games.map((g) => [g.meta.id, null]));

const room = (veiled: Set<string>) =>
  routeProbe("arcade", (o) =>
    createRoom({
      root: o.root as HTMLElement,
      canvas: o.canvas as HTMLCanvasElement,
      handoff: (route, h) => (o.handoff as (route: string, h: unknown) => void)(route, h),
      stations,
      facing: 0,
      inside: -1,
      calm: false,
      scores: none,
      dates: none,
      showcases: {},
      veiled,
      attract: new Set(),
      arrival: null,
      onActivate: () => {},
      onUnveil: () => {},
      onReset: () => {},
      onClaw: () => {},
      onTries: () => {},
      rendered: () => {},
    }),
  );

const arcade: PlaceSpec = {
  id: "arcade",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return room(new Set());
  },
  inside: insideRoute,
  frames: 300,
};

describe("arcade room fuzz", () => {
  fuzzes(arcade, 9141);
});

describe("arcade locked cabinets answer when you have no key", () => {
  it("every sheeted cabinet, pressed, does something you can see or hear and opens nothing", () => {
    localStorage.clear();
    sessionStorage.clear();
    forget();
    const hidden = new Set(stations.flatMap((st) => (st.kind === "game" && !OPEN.includes(st.game.meta.id) ? [st.game.meta.id] : [])));
    const sheets = new Set(stations.flatMap((st, i) => (st.kind === "game" && hidden.has(st.game.meta.id) ? [`locked:${i}`] : [])));
    const cues: string[] = [];
    bindLayer({ cue: (id) => void (cues.push(id), heard.starts++), play() {}, sample() {} });
    registered.length = 0;
    const p = room(hidden);
    const rows = pressAll({ ...p, targets: () => registered } as unknown as Parameters<typeof pressAll>[0], (t) => sheets.has(t.id), { force: true });
    p.dispose();
    expect(rows).toHaveLength(sheets.size);
    expect(rows.filter((r) => !r.changes.includes("sound")).map((r) => r.id)).toEqual([]);
    expect(cues.filter((c) => c === "locked.sputter")).toHaveLength(sheets.size);
    expect(rows.flatMap((r) => r.changes).filter((k) => k.startsWith("status:mode") || k === "pocket")).toEqual([]);
  });
});

const LOCKS = ["arcade-freight", "arcade-launch"];
const HANDS = { empty: "with the key only in the pocket", wrong: "with the wrong thing in hand", right: "with the right key in hand" } as const;

function lockedRoom(keys: boolean) {
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  if (keys) grantAll();
  syncKeys();
  pocket.give("lint");
  const cues: string[] = [];
  bindLayer({ cue: (id) => void (cues.push(id), heard.starts++), play() {}, sample() {} });
  registered.length = 0;
  return { p: room(new Set()), cues };
}

describe("arcade padlocks open only for the key in your hand", () => {
  for (const hand of Object.keys(HANDS) as (keyof typeof HANDS)[])
    it(`every padlock, used ${HANDS[hand]}, ${hand === "right" ? "opens" : "stays shut and shows it"}`, () => {
      const { p } = lockedRoom(true);
      const ids = LOCKS.map((id) => `lock:${id}`);
      const rows = pressAll({ ...p, targets: () => registered } as unknown as Parameters<typeof pressAll>[0], (t) => ids.includes(t.id), {
        force: true,
        near: (t) => (hand === "right" ? holdKey(t.id.slice(5)) : pocket.hold(hand === "wrong" ? "lint" : null)),
      });
      p.dispose();
      expect(rows.map((r) => r.id).sort()).toEqual([...ids].sort());
      expect(LOCKS.map((id) => lockOpen(id))).toEqual(LOCKS.map(() => hand === "right"));
      if (hand !== "right") expect(rows.filter((r) => !r.changes.length).map((r) => r.id)).toEqual([]);
    });

  for (const keys of [false, true])
    it(`the LAUNCH door, pressed ${keys ? "with its padlock still shut, rattles the padlock" : "with no galaxy key, clunks"} and goes nowhere`, () => {
      const { p, cues } = lockedRoom(keys);
      const rows = pressAll({ ...p, targets: () => registered } as unknown as Parameters<typeof pressAll>[0], (t) => t.id === "door", { force: true });
      p.dispose();
      expect(rows.map((r) => r.id)).toEqual(["door"]);
      expect(cues).toContain(keys ? "locked.rattle" : "locked.clunk");
      expect(rows[0].changes.filter((k) => k.startsWith("handoff") || k.startsWith("status:mode"))).toEqual([]);
    });
});
