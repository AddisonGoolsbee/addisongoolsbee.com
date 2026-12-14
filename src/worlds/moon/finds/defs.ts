import { pocket, type Defs } from "../../../pocket";
import { palette } from "../../../palette";

export const WORLD = "moon";

export const FIND = {
  key: "moon-key",
  door: "moon-stage-door",
  star: "moon-top-billing",
  tag: "moon-price-tag",
  throw: "moon-over-the-horizon",
  orbit: "moon-orbit-tag",
  mast: "moon-full-mast",
  claim: "moon-claimed",
  marquee: "moon-marquee",
} as const;

export const DOOR_PLACE = "moon:stage-door";

export const MOON_DEFS: Defs = {
  items: [
    { id: FIND.key, name: "Brass Key", blurb: "Small, warm, and much too nice for a jug.", model: { shape: "shard", color: palette.gold, accent: palette["gold-deep"] } },
    { id: FIND.star, name: "Top Billing", blurb: "A gold star off a dressing room mirror, 320 metres up. Somebody expected you.", model: { shape: "gem", color: palette.gold, accent: palette.cream } },
    { id: FIND.tag, name: "Price Tag", blurb: "Stapled to the back of the sign. Marked down twice.", model: { shape: "disc", color: palette.moonlit, accent: palette.berry } },
  ],
  unlocks: [
    { id: FIND.door, name: "Stage Door", blurb: "Open from the moon side now. It sticks a little.", model: { shape: "box", color: palette.plum, accent: palette.gold } },
    { id: FIND.throw, name: "Over the Horizon", blurb: "A rock went somewhere you could not see it land.", model: { shape: "orb", color: palette.moon, accent: palette.dusk } },
    { id: FIND.orbit, name: "Tag", blurb: "Touched the little moon that goes round. It noticed.", model: { shape: "orb", color: palette.gold, accent: palette.cream } },
    { id: FIND.claim, name: "Claimed", blurb: "Your flag, on a moon that goes round a moon.", model: { shape: "disc", color: palette.gold, accent: palette.turquoise } },
    { id: FIND.marquee, name: "Marquee", blurb: "All four corner bulbs on the back of the sign, lit by hand.", model: { shape: "gem", color: palette.gold, accent: palette.moonlit } },
    { id: FIND.mast, name: "Full Mast", blurb: "Your flag, up where the lamp can see everything.", model: { shape: "ring", color: palette.turquoise, accent: palette.moonlit } },
  ],
  places: [{ id: DOOR_PLACE, world: WORLD }],
  uses: [{ item: FIND.key, world: WORLD, place: DOOR_PLACE, unlock: FIND.door, delay: 900 }],
};

pocket.register(MOON_DEFS);
