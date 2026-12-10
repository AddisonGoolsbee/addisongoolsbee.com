import { pocket, type Defs } from "../../pocket";

export const WORLD = "arcade";

export const ITEM = {
  slug: "arcade-slug",
  cartridge: "arcade-cartridge",
  capsule: "arcade-capsule",
  chip: "arcade-chip",
  bootleg: "arcade-bootleg",
} as const;

export const UNLOCK = {
  credit: "arcade-credit",
  killScreen: "arcade-kill-screen",
  short: "arcade-short",
} as const;

export const PLACE = {
  claw: "arcade:claw",
  cabinet: "arcade:cabinet",
} as const;

export const CREDIT_DELAY = 700;
export const BOOT_DELAY = 900;

export const ARCADE_DEFS: Defs = {
  items: [
    { id: ITEM.slug, name: "Slug", blurb: "A washer filed down to pass for a coin. The coin return was hiding it, badly.", model: { shape: "disc", color: "#b9c0cf", accent: "#6b7385" } },
    { id: ITEM.cartridge, name: "Blank Cartridge", blurb: "Fell off the top of a cabinet. No label, and nothing rattles inside.", model: { shape: "box", color: "#5b6478", accent: "#ff4d6d" } },
    { id: ITEM.capsule, name: "Prize Capsule", blurb: "Won fair and square from a claw that cheats. Glued shut. Something small rattles in it.", model: { shape: "orb", color: "#ffcf3f", accent: "#ff6fae" } },
    { id: ITEM.chip, name: "Loose Chip", blurb: "Eight legs, one notch, and a label worn down to the word KILL.", model: { shape: "box", color: "#1f8a5a", accent: "#e8edff" } },
    { id: ITEM.bootleg, name: "Bootleg Cartridge", blurb: "A blank cartridge with a chip pushed in at a bad angle. It runs one level too far.", model: { shape: "box", color: "#5b6478", accent: "#7fe283" } },
  ],
  unlocks: [
    { id: UNLOCK.credit, name: "One More Go", blurb: "Fed a slug to the claw machine. It did not check.", model: { shape: "ring", color: "#b9c0cf" } },
    { id: UNLOCK.short, name: "Short Circuit", blurb: "Five gallons of water and a machine that runs on mains. It gave something back.", model: { shape: "shard", color: "#6fb8ff", accent: "#ffcf3f" } },
    { id: UNLOCK.killScreen, name: "Kill Screen", blurb: "Played a cabinet past its last level. The other half of the screen is garbage now.", model: { shape: "gem", color: "#7fe283", accent: "#ff4d6d" } },
  ],
  places: Object.values(PLACE).map((id) => ({ id, world: WORLD })),
  recipes: [
    { a: ITEM.capsule, b: "hammer", makes: ITEM.chip, keep: ["hammer"] },
    { a: ITEM.chip, b: ITEM.cartridge, makes: ITEM.bootleg },
    { a: ITEM.capsule, b: "token", hint: "The token's edge won't pry it. It wants something heavier." },
    { a: ITEM.capsule, b: ITEM.slug, hint: "The slug bends before the glue does." },
    { a: ITEM.cartridge, b: "lint", hint: "You blow the lint out. Still empty inside." },
    { a: ITEM.slug, b: "token", hint: "One has a hole and one is a fake. Together they are still not money." },
  ],
  uses: [
    { item: ITEM.slug, world: WORLD, place: PLACE.claw, unlock: UNLOCK.credit, delay: CREDIT_DELAY },
    { item: "token", world: WORLD, place: PLACE.claw, hint: "It drops straight through and out the return. This one wants a coin without a hole.", delay: CREDIT_DELAY },
    { item: ITEM.capsule, world: WORLD, place: PLACE.claw, hint: "The claw does not take returns." },
    { item: ITEM.cartridge, world: WORLD, place: PLACE.cabinet, hint: "It slides in and the screen stays blue. There is nothing on it." },
    { item: ITEM.bootleg, world: WORLD, place: PLACE.cabinet, unlock: UNLOCK.killScreen, keep: true, delay: BOOT_DELAY },
  ],
};

pocket.register(ARCADE_DEFS);
