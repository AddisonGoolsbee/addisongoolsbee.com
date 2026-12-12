import { Vector3 } from "three";

export const JUNCTION = Math.PI / 3;
export const SPUR = 24;
export const HEADLAMP = { cut: 30, r: 0.8, low: 1.4, color: "#ffe9b8" };
export const SIGHT = { dir: new Vector3(-0.35, 0.1, -1).normalize(), far: 640, aim: 0.025 };
export const LAMP_AT = new Vector3(0, 0.62, 1.48);
