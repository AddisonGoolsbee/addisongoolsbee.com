// @vitest-environment jsdom
import { describe } from "vitest";
import { buildGalaxy } from "../../src/worlds/galaxy/game";
import { buildStation } from "../../src/worlds/station/world";
import { buildVault } from "../../src/worlds/vault/engine";
import { type PlaceSpec } from "./kit/driver";
import { headlessRealm, realmProbe } from "./kit/realm";
import { fuzzes } from "./kit/suite";
import { grantAll } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";

type Builds = Parameters<typeof headlessRealm>[0]["builds"];
type Id = Parameters<typeof headlessRealm>[0]["first"];

const place = (id: Id, build: Builds[Id], extra: Partial<PlaceSpec> = {}): PlaceSpec => ({
  id,
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return realmProbe(headlessRealm({ builds: { [id]: build } as Builds, first: id }));
  },
  inside: insideRealm,
  frames: 300,
  ...extra,
});

describe("realm places fuzz", () => {
  fuzzes(place("vault", buildVault), 501);
  fuzzes(place("galaxy", buildGalaxy, { limits: { rise: 8, fall: 12 } }), 601);
  fuzzes(place("station", buildStation), 701);
});
