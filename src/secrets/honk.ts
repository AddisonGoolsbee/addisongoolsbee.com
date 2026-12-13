export const HONK = "/sounds/kumquat.mp3";
export const HONK_RATE = 0.2;

let sound: HTMLAudioElement | undefined;

export function honk() {
  sound ??= Object.assign(new Audio(HONK), { preservesPitch: false, volume: 0.7 });
  sound.playbackRate = HONK_RATE;
  sound.currentTime = 0;
  sound.play().catch((err) => console.error("Failed to play sound:", err));
}
