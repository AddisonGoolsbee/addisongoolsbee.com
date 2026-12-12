import { sha256 } from "../utils/cryptography";
import { candidates } from "./spell";

export const NEAR: Record<string, string> = {
  "e82257f3abebcdfeb02417adfa381f6f5f00e623d232755db303a8ae9962ac22": "Nope. But you're close.",
  "e63cf34edf957fac6d94cda4bacf9c8af0a085d54bfb92572ff482a98920ce1d": "Say it like you mean it.",
};

export async function nearMiss(raw: string): Promise<string | null> {
  for (const c of candidates(raw)) if (c) {
    const reply = NEAR[await sha256(c)];
    if (reply) return reply;
  }
  return null;
}
