import type { Track } from "./notes";

export interface Recording {
  id: string;
  title: string;
  seconds: number;
  db: number;
}

export const RECORDINGS: readonly Recording[] = [
  { id: "moonlight-sonata", title: "Moonlight Sonata", seconds: 331.55, db: -1.1 },
  { id: "nocturne-op9-2", title: "Nocturne Op. 9 No. 2", seconds: 269.35, db: -13.4 },
  { id: "gymnopedie-1", title: "Gymnopédie No. 1", seconds: 181.44, db: -7.6 },
  { id: "prelude-in-c", title: "Prelude in C", seconds: 145.14, db: -0.6 },
  { id: "raindrop-prelude", title: "Raindrop Prelude", seconds: 292.79, db: -15.4 },
];

export const recordingUrl = (id: string) => `/sounds/jukebox/${id}.mp3`;

export const recording =
  ({ id, seconds, db }: Recording): Track =>
  async (out) => {
    const ctx = out.context as AudioContext;
    const el = new Audio(recordingUrl(id));
    const src = ctx.createMediaElementSource(el);
    const gain = ctx.createGain();
    gain.gain.value = 10 ** (db / 20);
    src.connect(gain).connect(out);
    let ended = false;
    el.addEventListener("ended", () => (ended = true));
    const hide = () => {
      if (document.hidden) el.pause();
      else if (!ended) void el.play();
    };
    document.addEventListener("visibilitychange", hide);
    const stop = () => {
      document.removeEventListener("visibilitychange", hide);
      el.pause();
      el.removeAttribute("src");
      el.load();
      src.disconnect();
      gain.disconnect();
    };
    try {
      await el.play();
    } catch (e) {
      stop();
      throw e;
    }
    return { left: () => (ended ? 0 : seconds - el.currentTime), stop };
  };
