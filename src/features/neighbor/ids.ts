export const LETTERS = {
  complaint: "neighbor-noise-complaint",
  cease: "neighbor-cease-and-desist",
} as const;

export type Letter = keyof typeof LETTERS;
export type Mail = Letter | "postcard";

export const MITTENS = "quiet-power-mittens";
export const POSTCARD = "neighbor-postcard";

export const RUNGS: Record<Mail, number> = { complaint: 102_400, cease: 409_600, postcard: 1_638_400 };

export const letterOf = (id: string | null): Letter | null => (id === LETTERS.complaint ? "complaint" : id === LETTERS.cease ? "cease" : null);
