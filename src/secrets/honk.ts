import { sample } from "../engine/sound";

export const HONK = "/sounds/kumquat.mp3";
export const HONK_RATE = 0.2;

export const honk = () => sample(HONK, { rate: HONK_RATE, gain: 0.7 });
