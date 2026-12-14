import { sfx } from "../../engine/sound";

export const sounds = {
  reveal: () => sfx("pocket.find"),
  pick: () => sfx("pocket.pick"),
  open: () => sfx("pocket.open"),
  whoosh: () => sfx("pocket.whoosh"),
};
