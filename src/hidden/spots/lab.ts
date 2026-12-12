import type { Spot } from "../catalog";

export const lab: Spot[] = [
  {
    id: "lab-seesaw",
    world: "lab",
    name: "On the top shelf by the seesaw",
    seen: "Anywhere in the lab: a bare shelf high on the wall above the seesaw, too high to jump to",
    route: "Seesaw catapult. Stand on the low end of the seesaw and drop or throw something heavy, like the steel ball, onto the raised end. It flips and flings you up onto the shelf. Jumping on the raised end yourself does nothing",
    find: { name: "Counterweight", blurb: "A small brass weight. Heavier than it looks, which is how you got up here.", model: { shape: "box", color: "#ffcf3f", accent: "#8d5b2e" } },
  },
  {
    id: "lab-hatch",
    world: "lab",
    name: "In the crawlspace under the glass floor",
    seen: "Through the glass pane in the lab floor: something sits in a little room underneath",
    route: "Wedge a door open. Drop off the bay lip onto the ledge below. Stepping on the gold plate slides the door open, but it slams shut the moment you step off, faster than you can run or jump through. Bring a crate or jug down, leave it in the doorway, then step on and off the plate. The door stops on it and you crawl through",
    find: { name: "Doorstop", blurb: "A rubber wedge, chewed at one end. Somebody else needed it once too.", model: { shape: "shard", color: "#ff8a5c", accent: "#5a3b2e" } },
  },
];
