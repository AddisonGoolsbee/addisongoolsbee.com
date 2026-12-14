import { sample } from "../engine/sound";

export const HONK = "/sounds/kumquat.mp3";
export const HONK_RATE = 1.3;
export const HONK_STRETCH = 10;

export const honk = (gain = 0.37) => sample(HONK, { rate: HONK_RATE, stretch: HONK_STRETCH, gain });

export const skeinHonk = () => honk(0.23);

export const quack = () => sample(HONK, { gain: 0.36 });

export const call = (rate: number, near = 1) => sample(HONK, { rate, gain: 0.47 * near });
