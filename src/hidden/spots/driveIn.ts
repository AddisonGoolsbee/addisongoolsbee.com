import type { Spot } from "../catalog";

export const driveIn: Spot[] = [
  {
    id: "drivein-marquee",
    world: "drive-in",
    name: "On top of the marquee",
    seen: "Anywhere in the lot: the blank marquee by the back corner, its bulbs lit, 6 m up",
    route: "Counterweight. Stand on the lift plate at the lot edge and drop the water jugs lying beside it into the bucket hanging over the drop. Four full jugs outweigh you and the plate rides up level with the marquee; load them without riding and the plate goes up alone",
    find: { name: "Missing Letter", blurb: "The marquee never had a title. This is the only letter it ever got.", model: { shape: "box", color: "#ffcf3f", accent: "#2a2f4a" } },
  },
  {
    id: "drivein-hut",
    world: "drive-in",
    name: "Inside the ticket hut",
    seen: "The hut in the back right corner: a lamp lit behind its window and a door that does not open",
    route: "Crawl. The vent hole low in the hut's side wall, facing the lot edge, is too low to walk through; crouch and crawl in",
    find: { name: "Admit One", blurb: "A ticket for a show that has not started yet. The hut has the best seat in the house.", model: { shape: "disc", color: "#ff4d6d", accent: "#fff5dc" } },
  },
  {
    id: "drivein-tower",
    world: "drive-in",
    name: "On the searchlight tower",
    seen: "The right side of the lot: a searchlight on a pole sweeping the sky, its deck 4.6 m up",
    route: "Stack crates. Nothing near the pole is high enough to jump from. Carry the film crates over, stack one on another beside the pole with a third as a step, and jump to the deck from the top",
    find: { name: "Beam End", blurb: "The far end of a searchlight beam. It was further away than it looked.", model: { shape: "shard", color: "#fff5dc", accent: "#5fd6e8" } },
  },
];
