import { palette } from "../../palette";
import { pocket } from "../../pocket";
import { showMoves } from "../../secrets/look";
import { showSecretMessage } from "../../utils/handlers";

export const JUGGLE_LADDER = [25, 100, 400, 1000] as const;
export type JuggleRung = (typeof JUGGLE_LADDER)[number];

export const BALL_HANDLER = "ball-handler";
export const BALL_HANDLER_GIF = "/images/ball-handler.gif";
export const MASTER_JUGGLER = "master-juggler";

export const rungId = (n: JuggleRung) => `juggle-${n}`;

const RUNGS: Record<JuggleRung, { name: string; blurb: string; message: string; give: () => void }> = {
  25: {
    name: "Juggling Song",
    blurb: "Twenty five juggles wrote a song.",
    message: "You got a juggling song",
    // TODO(jukebox merge): register juggleSong from ./song in the jukebox SONGS and call addSong(juggleSong.id) here.
    give: () => {},
  },
  100: {
    name: "Ball Handler",
    blurb: "A hundred juggles and a new name.",
    message: "You got the Ball Handler",
    give: () => showMoves([{ channel: "persona", id: BALL_HANDLER, data: { name: "Ball Handler", portrait: BALL_HANDLER_GIF } }]),
  },
  400: {
    name: "Juggle Skins",
    blurb: "Four hundred juggles, and the balls can change.",
    message: "You got juggle skins",
    give: () => {},
  },
  1000: {
    name: "Master Juggler",
    blurb: "A thousand juggles. The plaque says so.",
    message: "You got the Master Juggler plaque",
    // TODO(trophy merge): register MASTER_JUGGLER in src/trophies/registry.ts and call awardTrophy(MASTER_JUGGLER) here.
    give: () => {},
  },
};

pocket.register({
  unlocks: JUGGLE_LADDER.map((n) => ({ id: rungId(n), name: RUNGS[n].name, blurb: RUNGS[n].blurb, model: { shape: "orb", color: palette.gold, accent: palette.paper } })),
});

export function reward(n: JuggleRung) {
  pocket.unlock(rungId(n));
  RUNGS[n].give();
  showSecretMessage(RUNGS[n].message, 4000);
}
