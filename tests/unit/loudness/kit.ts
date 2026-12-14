import type { CueOptions } from "../../../src/engine/sound";

export type Category = "tick" | "typing" | "feedback" | "impact" | "event" | "music" | "ambience";

export interface Entry {
  id: string;
  category: Category;
  seconds?: number;
  fire: () => void | (() => void);
  alone?: () => void | (() => void);
}

export const cue = (sfx: (id: string, o?: CueOptions) => void, id: string, category: Category, o: CueOptions = {}, seconds?: number): Entry => ({
  id,
  category,
  seconds,
  fire: () => sfx(id, o),
});
