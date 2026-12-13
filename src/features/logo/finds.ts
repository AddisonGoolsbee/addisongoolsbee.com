import { pocket } from "../../pocket";
import { palette } from "../../palette";

export const LOGO_FINDS = { one: "wound-up", five: "five-points" } as const;

pocket.register({
  unlocks: [
    { id: LOGO_FINDS.one, name: "Wound Up", blurb: "Kept a hand on the star until it spun loose.", model: { shape: "gem", color: palette.gold, accent: palette.starlight } },
    { id: LOGO_FINDS.five, name: "Five Points", blurb: "Wound it up again and it came apart at every point.", model: { shape: "shard", color: palette.starlight, accent: palette.gold } },
  ],
});

export const LOOSE_LOGO = "loose-logo";

export function unlockLogo(count: number) {
  pocket.unlock(count === 1 ? LOGO_FINDS.one : LOGO_FINDS.five);
  pocket.unlock(LOOSE_LOGO);
}
