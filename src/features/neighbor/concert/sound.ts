import { sfx, warm } from "../../../engine/sound";

export const clapHit = () => sfx("concert.clap");
export const clapMiss = () => sfx("concert.pat");
export const hisClap = () => sfx("concert.his-clap");

export function warmConcert() {
  for (const id of ["concert.clap", "concert.pat", "concert.his-clap"]) warm(id);
}
