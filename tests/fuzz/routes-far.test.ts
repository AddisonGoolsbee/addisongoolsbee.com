// @vitest-environment jsdom
import { describe, vi } from "vitest";
import { type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { fuzzes } from "./kit/suite";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";
import { createDriveIn } from "../../src/worlds/drive-in/world";
import { createLighthouse } from "../../src/worlds/lighthouse/world";
import { createRingline } from "../../src/worlds/ringline/world";

vi.mock("three", async () => (await import("./kit/three")).mocked());

const route = (id: string, mount: (o: never) => unknown, frames = 200): PlaceSpec => ({
  id,
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return routeProbe(id, (o) => mount(o as never) as never);
  },
  inside: insideRoute,
  frames,
});

type DriveIn = { probe: { stand(x: number, y: number, z: number): void } };
type Illusions = { area(): string; toWorld(x: number, y: number, z: number): [number, number, number] };

const backlot: PlaceSpec = {
  ...route("drive-in", createDriveIn),
  id: "illusions",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    const p = routeProbe("drive-in", (o) => createDriveIn(o as never) as never);
    const w = window as unknown as { __illusions?: Illusions };
    for (let i = 0; i < 600 && !w.__illusions; i++) p.tick(1 / 60, false);
    const il = w.__illusions;
    if (!il) throw new Error("the drive-in never mounted the illusions backlot");
    (p.place as unknown as DriveIn).probe.stand(...il.toWorld(-2.6, 0.05, -3.3));
    for (let i = 0; i < 10; i++) p.tick(1 / 60, false);
    if (!il.area()) throw new Error("the backlot spawn is not inside any illusions area");
    return p;
  },
};

describe("far routes fuzz", () => {
  fuzzes(backlot, 9131);
  fuzzes(route("lighthouse", createLighthouse), 10161);
  fuzzes(route("ringline", createRingline), 8141);
  fuzzes(route("drive-in", createDriveIn), 8131);
});
