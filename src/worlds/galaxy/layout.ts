import type { Vector3 } from "three";
import { vec } from "./kit/place";

export const MOON = { center: vec(0, -150, 130), radius: 36 };

export const WICK = { center: vec(0, 0, 0), radius: 6 };

export const SPRIG = { center: vec(29, 7, -5), radius: 4.4 };
export const PEBBLES = { center: vec(44, 9, -2) };
export const PUFFBALL = { center: vec(74, 16, 10), radius: 5 };
export const ORRERY = { center: vec(86, 30, -20) };

export const CUBE = { center: vec(-32, 9, -3), half: 3.2 };
export const HOOP = { center: vec(-58, 16, 12), radius: 2 };
export const RUSK = { center: vec(-84, 22, 0), radius: 4.5 };
export const GUST = { center: vec(-104, 34, 18), radius: 5 };

export const INKWELL = { center: vec(6, 9, -38), radius: 4.5 };
export const LODESTONE = { center: vec(24, 16, -64), radius: 4.5 };
export const TICK = { center: vec(-6, 24, -88), radius: 5 };

export const LOCKET = { center: vec(-8, -34, -10), radius: 5 };
export const LOCKET_HOLE = WICK.center.clone().sub(LOCKET.center).normalize();
export const EWER = { center: vec(20, -52, 10), radius: 5 };
export const TIDE = { center: vec(-30, -60, 22), radius: 4 };
export const HUSH = { center: vec(0, -84, -14), radius: 7 };

export const MOTE = { center: vec(22, 26, -16), radius: 1.6 };
export const LULL = { center: vec(-14, 30, 22), radius: 2.2 };

export const DIVOT = { center: vec(46, 36, 20), radius: 3 };
export const YONDER = { center: vec(-60, 50, 36), radius: 2.2 };
export const CRUMBLE = { center: vec(-40, 30, -60), radius: 5, core: 1.8 };
export const SPOKE = { center: vec(60, -30, -40), radius: 7 };
export const DIAL = { center: vec(-70, -10, 40), radius: 6 };
export const SQUALL = { center: vec(70, 50, -60), radius: 7 };

export const BERRY = { center: vec(-150, 0, -150), radius: 14 };
export const RING = { center: vec(150, 40, -150), radius: 16 };

export const GATES = { sprig: 0, hoop: 2, inkwell: 5, locket: 8 };

export const TITLE = "the shoal";

export interface Backdrop {
  id: string;
  center: Vector3;
  radius: number;
  tint: string;
  shape: "ball" | "cube" | "ring";
}

export const SHOAL: Backdrop[] = [
  { id: "wick", ...WICK, tint: "lagoon", shape: "ball" },
  { id: "sprig", ...SPRIG, tint: "seafoam", shape: "ball" },
  { id: "pebbles", center: PEBBLES.center, radius: 1.7, tint: "paper-dim", shape: "ball" },
  { id: "puffball", ...PUFFBALL, tint: "plum", shape: "ball" },
  { id: "orrery", center: ORRERY.center, radius: 2, tint: "berry", shape: "ball" },
  { id: "cube", center: CUBE.center, radius: CUBE.half, tint: "paper", shape: "cube" },
  { id: "hoop", center: HOOP.center, radius: 9, tint: "paper-dim", shape: "ring" },
  { id: "rusk", ...RUSK, tint: "#f6a91c", shape: "ball" },
  { id: "gust", ...GUST, tint: "seafoam", shape: "ball" },
  { id: "inkwell", ...INKWELL, tint: "dusk", shape: "ball" },
  { id: "lodestone", ...LODESTONE, tint: "dusk", shape: "ball" },
  { id: "tick", ...TICK, tint: "night", shape: "ball" },
  { id: "locket", ...LOCKET, tint: "portal", shape: "ball" },
  { id: "ewer", ...EWER, tint: "moon", shape: "ball" },
  { id: "tide", ...TIDE, tint: "plum", shape: "ball" },
  { id: "hush", ...HUSH, tint: "night", shape: "ball" },
  { id: "divot", ...DIVOT, tint: "go", shape: "ball" },
  { id: "yonder", ...YONDER, tint: "cream", shape: "ball" },
  { id: "crumble", center: CRUMBLE.center, radius: CRUMBLE.radius, tint: "paper-dim", shape: "ball" },
  { id: "spoke", ...SPOKE, tint: "moon", shape: "ball" },
  { id: "dial", ...DIAL, tint: "go", shape: "ball" },
  { id: "squall", ...SQUALL, tint: "paper", shape: "ball" },
];
