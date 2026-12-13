import type { Spot } from "../catalog";

export const galaxy: Spot[] = [
  {
    id: "galaxy-chimney",
    world: "galaxy",
    name: "On top of the stone pair on Spoke",
    seen: "Riding the cars round Spoke: two tall slabs stand on the far pole with a narrow gap between them",
    route: "Wall kick chimney. Jump into the gap and kick from one slab to the other, back and forth, until you clear the top, then drift onto a slab. A high jump and a spin fall short",
    find: { name: "Chimney Soot", blurb: "A pinch of soot from a chimney with no fire. Something used to go up it the same way you did.", model: { shape: "shard", color: "#2b2f45", accent: "#f6a91c" } },
  },
  {
    id: "galaxy-lid",
    world: "galaxy",
    name: "Inside the stump under the cracked glass on Dial",
    seen: "From the arrival side of Dial: a squat stump capped with cracked glass, something glowing under it",
    route: "Ground pound through a cracked lid. Walking, jumping and falling onto the glass do nothing; a ground pound on it breaks it and drops you in. It mends once you leave",
    find: { name: "Pressed Flower", blurb: "Flattened under glass for safekeeping, then flattened again when you came in.", model: { shape: "disc", color: "#ff6f91", accent: "#ffcf3f" } },
  },
  {
    id: "galaxy-slab",
    world: "galaxy",
    name: "Standing on the underside of the gold slab on Dial",
    seen: "From Dial's arrival side: a gold slab on a post with something stuck to its underside",
    route: "Walk over the edge. Get on top of the slab first; it holds whoever stands on it, so walking off the rim swings you round onto its underside. Jumping at the underside from the ground only bumps your head",
    find: { name: "Upside Coin", blurb: "Heads on both sides, but which side is up depends on where you stand.", model: { shape: "disc", color: "#ffcf3f", accent: "#8d5b2e" } },
  },
];
