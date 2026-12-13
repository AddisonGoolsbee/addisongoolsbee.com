import { sfx } from "../../engine/sound";

export const sounds = {
  reveal: () => sfx("pocket.find"),
  combine: () => sfx("pocket.combine"),
  nope: () => sfx("pocket.nope"),
  pick: () => sfx("pocket.pick"),
  open: () => sfx("pocket.open"),
  whoosh: () => sfx("pocket.whoosh"),
};
