import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { pocket } from "../../src/pocket";
import "../../src/pocket/chain";
import "../../src/secrets/extras";
import { EGG_AND_LINT } from "../../src/secrets/places";
import { LOOSE_LOGO, unlockLogo } from "../../src/features/logo/finds";
import { TWO_MOONS, twoMoons } from "../../src/secrets/spots/twoMoons";
import { PARTY_EXTRAS } from "../../src/secrets/look";

const src = (p: string) => readFileSync(resolve(__dirname, "../../src", p), "utf8");

describe("ways into the party", () => {
  it("pocket lint and the easter egg together point at the word", () => {
    pocket.give("lint");
    pocket.give("easter-egg");
    expect(pocket.combine("lint", "easter-egg")).toEqual({ kind: "hint", text: EGG_AND_LINT });
  });

  it("winding the logo loose adds the loose logo to the party", () => {
    unlockLogo(1);
    expect(pocket.found(LOOSE_LOGO)).toBe(true);
  });

  it("three laps of the station's moon bring the satellite", () => {
    expect(src("worlds/station/world.ts")).toMatch(/const SATELLITE_LAPS = 3;/);
    expect(src("worlds/station/world.ts")).toMatch(/orbitWalk > Math\.PI \* 2 \* SATELLITE_LAPS && !pocket\.found\(SATELLITE\)\) pocket\.unlock\(SATELLITE\)/);
  });

  it("a moon thrown in another window brings two moons", async () => {
    const stop = twoMoons();
    const other = new BroadcastChannel("addisongoolsbee:moon");
    other.postMessage("thrown");
    await vi.waitFor(() => expect(pocket.found(TWO_MOONS)).toBe(true));
    other.close();
    stop();
  });

  it("every party extra is still the four these triggers cover", () => {
    expect([...PARTY_EXTRAS]).toEqual(["disco-name", "two-moons", "loose-logo", "satellite"]);
  });
});
