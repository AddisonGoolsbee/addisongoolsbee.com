export const LETTERS = {
  complaint: "neighbor-noise-complaint",
  cease: "neighbor-cease-and-desist",
  invite: "neighbor-invitation",
  thanks: "neighbor-thank-you-note",
} as const;

export type Letter = keyof typeof LETTERS;
export type Mail = Letter | "postcard";

export const MITTENS = "quiet-power-mittens";
export const POSTCARD = "neighbor-postcard";

export const RUNGS: Record<Exclude<Mail, "thanks">, number> = { complaint: 102_400, cease: 409_600, postcard: 1_638_400, invite: 6_553_600 };

export const letterOf = (id: string | null): Letter | null => (Object.keys(LETTERS) as Letter[]).find((l) => LETTERS[l] === id) ?? null;
