import type { RealmConfig } from "../engine/realm";
import { HATCH_SHAFT } from "../engine/props/hatchShaft";
import { carryPocket } from "../pocket/hand";
import { houseNear, moved } from "../features/neighbor/live";
import { HOUSE_OPENING } from "../features/neighbor/door";

const OPENING = HATCH_SHAFT.radius + 0.05;
const NECK = 6;

export const REALM_CONFIG: RealmConfig = {
  places: [
    { id: "moon", load: () => Promise.all([import("./moon/engine"), import("./moon")]).then(([m]) => ({ build: m.buildMoon })) },
    { id: "vault", load: () => Promise.all([import("./vault/engine"), import("./vault")]).then(([m]) => ({ build: m.buildVault })) },
    { id: "galaxy", load: () => Promise.all([import("./galaxy/game"), import("./galaxy")]).then(([m]) => ({ build: m.buildGalaxy })) },
    { id: "station", load: () => Promise.all([import("./station/world"), import("./station")]).then(([m]) => ({ build: m.buildStation })) },
    { id: "neighbor", load: () => Promise.all([import("../features/neighbor/house"), import("./neighbor")]).then(([m]) => ({ build: m.buildHouse })) },
    { id: "hush", load: () => Promise.all([import("../features/neighbor/far"), import("./hush")]).then(([m]) => ({ build: m.buildFar })) },
  ],
  links: [
    { edge: "shaft", load: 30, unload: 36, openings: { moon: { offset: -NECK, radius: OPENING }, vault: { offset: 0, radius: OPENING } } },
    { edge: "moon-pad", load: 340, unload: 360, sky: true },
    { edge: "station-undock", load: 75, unload: 90, sky: true, clear: "station" },
    { edge: "pod", load: 24, unload: 185 },
    { edge: "neighbor-door", load: 22, unload: 28, openings: { moon: HOUSE_OPENING, neighbor: HOUSE_OPENING }, open: houseNear },
    { edge: "neighbor-move", load: 16, unload: 22, openings: { neighbor: HOUSE_OPENING, hush: HOUSE_OPENING }, open: moved },
  ],
  carry: carryPocket,
};
