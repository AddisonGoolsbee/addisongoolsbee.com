// @vitest-environment jsdom
import { describe, vi } from "vitest";
import { SEEDS, type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { fuzzes } from "./kit/suite";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";
import { createDesk } from "../../src/worlds/desk/world";
import { createInside } from "../../src/worlds/inside/world";
import { createLab } from "../../src/worlds/lab/scene";
import { createLost } from "../../src/worlds/lost/world";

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

type Lab = { probe: { fold: { stand(x: number, y: number, z: number, cell: string): void; cell(): string } } };
type Lost = { probe: { stand(x: number, z: number): void; facePoint(x: number, y: number, z: number): void } };

const fold = (cell: string, at: [number, number, number]): PlaceSpec => ({
  ...route("lab", createLab),
  id: `fold-${cell}`,
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    const p = routeProbe("lab", (o) => createLab(o as never) as never);
    for (let i = 0; i < 3; i++) p.tick(1 / 60, false);
    const f = (p.place as unknown as Lab).probe.fold;
    f.stand(...at, cell);
    p.tick(1 / 60, false);
    if (f.cell() !== cell) throw new Error(`fold spawn landed in ${f.cell()}, not ${cell}`);
    return p;
  },
});

const DOOR = { x: 4.5, z: 16 };
const hyperbolic: PlaceSpec = {
  ...route("lost", createLost),
  id: "hyperbolic",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    const p = routeProbe("lost", (o) => createLost(o as never) as never);
    for (let i = 0; i < 600 && !(window as unknown as { __hyper?: unknown }).__hyper; i++) p.tick(1 / 60, false);
    const l = (p.place as unknown as Lost).probe;
    l.stand(DOOR.x, DOOR.z - 1.6);
    l.facePoint(DOOR.x, 1.4, DOOR.z + 6);
    p.key("KeyW", true);
    for (let i = 0; i < 200 && p.root.dataset.hyper !== "in"; i++) p.tick(1 / 60, false);
    p.key("KeyW", false);
    if (p.root.dataset.hyper !== "in") throw new Error(`walking through the lost and found door left hyper=${p.root.dataset.hyper}`);
    return p;
  },
};

describe("hidden rooms fuzz from their own spawns", () => {
  fuzzes(fold("foyer", [-2, 0, 1]), 9101);
  if (SEEDS) fuzzes(fold("hall", [-25.5, 0, -5.4]), 9111);
  fuzzes(hyperbolic, 9121);
});

describe("route rooms fuzz", () => {
  fuzzes(route("desk", createDesk), 4101);
  fuzzes(route("inside", createInside), 6121);
  fuzzes(route("lab", createLab), 391);
  fuzzes(route("lost", createLost), 4101);
});
