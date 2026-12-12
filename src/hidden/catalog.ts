import type { ModelSpec } from "../pocket/types";
import { driveIn } from "./spots/driveIn";
import { galaxy } from "./spots/galaxy";
import { lab } from "./spots/lab";
import { lighthouse } from "./spots/lighthouse";
import { ringline } from "./spots/ringline";
import { station } from "./spots/station";

export interface Spot {
  id: string;
  world: string;
  name: string;
  seen: string;
  route: string;
  find: { name: string; blurb: string; model: ModelSpec };
}

export const SPOTS: Spot[] = [
  {
    id: "desk-monitor",
    world: "desk",
    name: "On top of the giant's monitor",
    seen: "Anywhere on the desk: the monitor's top edge, 38 m up",
    route: "Low gravity jump chain. Drag the gravity slider down to about 1, jump from the monitor foot behind the panel onto the neck, from the neck to a sticky note on the back of the monitor, and from the note over the top edge",
    find: { name: "Dead Pixel", blurb: "One square of the giant's screen that never lit. It was up here the whole time, keeping the dust company.", model: { shape: "box", color: "#121838", accent: "#ff4d6d" } },
  },
  {
    id: "desk-drawer",
    world: "desk",
    name: "Inside the half open drawer under the desk",
    seen: "The front edge of the desk near the keyboard: the drawer front shows when you lean over",
    route: "Leap of faith. Walk off the front edge in front of the keyboard and drop between the edge and the drawer front, then walk in under the desk. The coin stack along the drawer front climbs back out",
    find: { name: "Spare Key", blurb: "A key cap from the giant's keyboard. The letter has worn off. It was probably E.", model: { shape: "box", color: "#e8edff", accent: "#303f6f" } },
  },
  {
    id: "lost-void",
    world: "lost",
    name: "Standing past the end of the universe",
    seen: "The edge sign at the end of the floor: something glints out in the dark",
    route: "A floor nobody drew. Clear glass runs off the end to the right of the sign and doglegs back left. Straight out from the sign there is nothing, and an unseen pane stops a running jump at the ledge; throw something out there to see where the glass is",
    find: { name: "Slightly Further", blurb: "A pebble from just past the end. It is exactly as far as you were not supposed to go.", model: { shape: "shard", color: "#e8edff", accent: "#a26bff" } },
  },
  {
    id: "lost-den",
    world: "lost",
    name: "Inside the pile of unclaimed crates",
    seen: "The back right corner: a heap of crates nobody came back for, with light inside",
    route: "A wall that was never solid. One crate face in the pile is just a picture of a crate; walk into it",
    find: { name: "Claim Ticket 0", blurb: "Ticket number zero. Whatever it claims was the first thing ever lost.", model: { shape: "box", color: "#fff5dc", accent: "#ffcf3f" } },
  },
  {
    id: "inside-jar",
    world: "inside",
    name: "Inside the glass jar in the neck",
    seen: "The neck of the jug: a glass jar stuck to its wall with its mouth facing the middle",
    route: "Fall across the middle. The jar's glass shoulders are too steep to stand on and a jump beside it carries you across to the far wall; stand on the far side of the neck, exactly opposite, and jump straight up so you fall through the weightless middle into its mouth",
    find: { name: "Message in a Jar", blurb: "Somebody inside a bottle sent a message out. It reads: you are also in a bottle.", model: { shape: "orb", color: "#a8f0dd", accent: "#fff5dc" } },
  },
  {
    id: "inside-cork",
    world: "inside",
    name: "On the cork floating near the middle",
    seen: "From the water: a cork hangs high over the bubble stream, upside down",
    route: "Ride a bubble. Stand on a bubble as it rises from the water and step off onto the cork as the bubble passes it, before the bubble pops",
    find: { name: "Cork Crumb", blurb: "A crumb of cork. It floats in water, in air, and in this, whatever this is.", model: { shape: "gem", color: "#d9a35b", accent: "#fff1c9" } },
  },
  ...driveIn,
  ...ringline,
  ...lighthouse,
  ...station,
  ...galaxy,
  ...lab,
];

export const SPOT: Record<string, Spot> = Object.fromEntries(SPOTS.map((s) => [s.id, s]));
