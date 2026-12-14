import { createEffect, createRoot } from "solid-js";
import { decryptWithPassword } from "../../utils/cryptography";
import { currentDecoderSecret } from "../../utils/state";
import { currentLooks, hideMoves, look, showMoves, toggleMoves, type FilterId, type Move, type PropId } from "../look";
import { SEALED_BY_WORD } from "../sealed";
import { pocket } from "../../pocket";

export const CAST = ["chad", "mad", "glad", "grad", "plad", "dad", "sad", "troll", "rad", "quad"] as const;
export type CastId = (typeof CAST)[number];

const PROPS: Record<CastId, PropId[]> = {
  chad: [],
  mad: ["brows"],
  glad: ["sparkles"],
  grad: ["cap"],
  plad: [],
  dad: [],
  sad: ["cloud"],
  troll: ["brows"],
  rad: ["shades"],
  quad: [],
};

const FILTERS: Partial<Record<CastId, FilterId[]>> = { quad: ["quad"] };

export const MAD_HAT = "mad-hat";
export const MET_TROLL = "met-troll";
export const MOON_RESTAURANT = "moon-restaurant";

pocket.register({ unlocks: [{ id: MOON_RESTAURANT, name: "A Table for Two", blurb: "Great food. No atmosphere.", model: { shape: "disc", color: "#fff1c9", accent: "#ff4d6d" } }] });

const open = (id: string) => decryptWithPassword(SEALED_BY_WORD[id], currentDecoderSecret()!);

export async function persona(id: CastId) {
  const data = JSON.parse(await open(`persona-${id}`)) as { name: string; blurb: string };
  if (id === "mad") sessionStorage.setItem(MAD_HAT, (JSON.parse(await open("persona-mad-hat")) as { blurb: string }).blurb);
  if (id === "dad") pocket.unlock(MOON_RESTAURANT);
  if (id === "troll") localStorage.setItem(MET_TROLL, (JSON.parse(await open("troll-site")) as { graffiti: string }).graffiti);
  toggleMoves([{ channel: "persona", id, data }, ...PROPS[id].map((p): Move => ({ channel: "props", id: p })), ...(FILTERS[id] ?? []).map((f): Move => ({ channel: "filter", id: f }))]);
}

let watching = false;
export function watchMad() {
  if (watching) return;
  watching = true;
  createRoot(() =>
    createEffect(() => {
      const stack = currentLooks().persona;
      const mad = stack.some((e) => e.id === "mad");
      const hat = look().props.includes("hat");
      const reacting = stack.some((e) => e.id === MAD_HAT);
      const blurb = sessionStorage.getItem(MAD_HAT);
      if (mad && hat && !reacting && blurb) showMoves([{ channel: "persona", id: MAD_HAT, data: { blurb } }]);
      if (reacting && (!mad || !hat)) hideMoves([{ channel: "persona", id: MAD_HAT, data: {} }]);
    }),
  );
}
