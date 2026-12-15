import { GLOBAL_SALT, sha256 } from "../utils/cryptography";
import { secrets, type Secret } from "../utils/secrets";
import { setCurrentDecoderSecret } from "../utils/state";
import { grant } from "./keys";
import { pocket } from "../pocket";
import { WORD_UNLOCKS, wordUnlock } from "./words";
import { candidates } from "./spell";
import { showSecretMessage } from "../utils/handlers";

export { candidates, dvorak, normalize, t9 } from "./spell";

pocket.register({ unlocks: WORD_UNLOCKS });

export type Heard = { secret: Secret; word: string };

export async function hear(raw: string): Promise<Heard | null> {
  for (const word of candidates(raw)) {
    if (!word) continue;
    const hash = await sha256(word);
    const secret = secrets.find((s) => s.hash === hash);
    if (secret && (!secret.after || pocket.found(wordUnlock(secret.after)))) return { secret, word };
  }
  return null;
}

export function obey({ secret, word }: Heard) {
  if (secret.gate && !secret.gate()) return void showSecretMessage("Not yet.");
  if (secret.quiet) return secret.onUnlock();
  setCurrentDecoderSecret(GLOBAL_SALT + word);
  if (secret.keys?.length) grant(...secret.keys);
  if (secret.id) pocket.unlock(wordUnlock(secret.id));
  pocket.say(secret.hash);
  secret.onUnlock();
}

export async function speak(raw: string) {
  const heard = await hear(raw);
  if (heard) obey(heard);
  return !!heard;
}
