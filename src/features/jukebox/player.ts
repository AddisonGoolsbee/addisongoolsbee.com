import { createSignal } from "solid-js";
import { unlockAudio } from "../../engine/audio/context";
import type { Playing } from "./notes";
import { song } from "./songs";

const CHECK_MS = 200;

interface Current {
  id: string;
  out: GainNode;
  playing?: Playing;
  timer?: ReturnType<typeof setInterval>;
}

const [now, setNow] = createSignal<string | null>(null);
export const nowPlaying = now;
let current: Current | null = null;

export async function playSong(id: string) {
  stopSong();
  const s = song(id);
  const ctx = unlockAudio();
  const out = ctx.createGain();
  out.gain.value = 10 ** ((s.db ?? 0) / 20);
  out.connect(ctx.ui);
  const mine: Current = { id, out };
  current = mine;
  setNow(id);
  const track = await s.load();
  if (current !== mine) return;
  const playing = await track(out);
  if (current !== mine) return void playing.stop();
  mine.playing = playing;
  mine.timer = setInterval(() => playing.left() <= 0 && current === mine && stopSong(), CHECK_MS);
}

export function stopSong() {
  const c = current;
  if (!c) return;
  current = null;
  setNow(null);
  clearInterval(c.timer);
  c.playing?.stop();
  c.out.gain.setTargetAtTime(0, c.out.context.currentTime, 0.04);
  setTimeout(() => c.out.disconnect(), 300);
}
