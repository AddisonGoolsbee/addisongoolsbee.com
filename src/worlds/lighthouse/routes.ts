import { Vector3 } from "three";

const DEG = Math.PI / 180;

export const LENS = new Vector3(0, 6, 0);
export const WELL = { x: 0.8, z: 17.6, r: 0.6, deep: 40, cut: 6, color: "#7fe6dc" };
export const COMET = { bearing: 225 * DEG, pitch: -6 * DEG, far: 80, cut: 40, gallery: 3.1, color: "#fff5dc" };
export const RAILS = { x: -1.55, y: -0.13, stop: 12.6, cut: 28.6, color: "#05070f" };

export const cometDir = (out = new Vector3()) => out.set(Math.sin(COMET.bearing) * Math.cos(COMET.pitch), Math.sin(COMET.pitch), Math.cos(COMET.bearing) * Math.cos(COMET.pitch));

export const RIDE_UP = 1.065;
export const BEACON = { cut: 17, fadeFrom: 10, radius: 0.7, side: 0.55, rise: 2.2, sway: 0.5, centre: 2, sweep: { length: 260, wide: 6, tilt: 1.35, turn: 9 } };
