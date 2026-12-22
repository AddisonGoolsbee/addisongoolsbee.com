import type { Track } from "./notes";

export interface Recording {
  id: string;
  title: string;
  seconds: number;
  db: number;
  start?: true;
  find?: string;
  prize?: true;
}

export const RECORDINGS: readonly Recording[] = [
  { id: "clair-de-lune", title: "Clair de Lune", seconds: 303.07, db: -10, start: true },
  { id: "moonlight-sonata", title: "Moonlight Sonata", seconds: 331.55, db: 0, prize: true },
  { id: "nocturne-op9-2", title: "Nocturne Op. 9 No. 2", seconds: 269.35, db: -12.3, find: "home-collapse" },
  { id: "gymnopedie-1", title: "Gymnopédie No. 1", seconds: 181.44, db: -6.5, find: "moon-over-the-horizon" },
  { id: "prelude-in-c", title: "Prelude in C", seconds: 145.14, db: 0.5, find: "token" },
  { id: "raindrop-prelude", title: "Raindrop Prelude", seconds: 292.79, db: -13.8, find: "garden-roof" },
];

export const recordingUrl = (id: string) => `/sounds/jukebox/${id}.mp3`;
export const CREDITS_URL = "/sounds/jukebox/credits.html";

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
