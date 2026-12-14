import { describe, vi } from "vitest";
import { catalog } from "../../src/worlds/arcade/catalog";
import { createRoom } from "../../src/worlds/arcade/room/scene";
import { layout } from "../../src/worlds/arcade/room/stations";
import type { ArcadeMeta, ArcadeMount } from "../../src/worlds/arcade/types";
import { KEYS } from "../../src/secrets/keys";
import { type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { fuzzes } from "./kit/suite";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";

vi.mock("three", async () => (await import("./kit/three")).mocked());

const metas = import.meta.glob<ArcadeMeta>("../../src/worlds/arcade/games/*/meta.ts", { eager: true, import: "default" });
const mounts = import.meta.glob<ArcadeMount>("../../src/worlds/arcade/games/*/game.ts", { import: "default" });
const framed = new Set(Object.values(metas).filter((m) => m.frame !== undefined).map((m) => m.id));
const games = catalog(metas, mounts, framed);
const stations = layout(games, (id) => (KEYS as readonly string[]).includes(id));
const none = Object.fromEntries(games.map((g) => [g.meta.id, null]));

const arcade: PlaceSpec = {
  id: "arcade",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return routeProbe("arcade", (o) =>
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
        veiled: new Set(),
        attract: new Set(),
        arrival: null,
        onActivate: () => {},
        onUnveil: () => {},
        onReset: () => {},
        onClaw: () => {},
        rendered: () => {},
      }),
    );
  },
  inside: insideRoute,
  frames: 300,
};

describe("arcade room fuzz", () => {
  fuzzes(arcade, 9141);
});
