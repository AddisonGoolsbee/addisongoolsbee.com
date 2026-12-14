import { GLOBAL_SALT } from "../utils/cryptography";
import { currentDecoderSecret } from "../utils/state";
import { pocket } from "../pocket";
import { toggleMoves, showMoves } from "./look";
import { his } from "./his";

export interface Waiting {
  hash: string;
  id: string;
  needs: string[];
  chain?: true;
  onUnlock: () => void;
}

const portrait = (id: string, file: string) => () => toggleMoves([{ channel: "persona", id, data: { portrait: his(file)! } }]);

export const APPLE = ["b0b9c5ded1293b32d4a5abaf65e842825339c2364bec2bb826b8a78caf6c5416", "06a1ebaa1f593cc7e074695797fa44eca45eed2de90b617b9b2630c4ebfcf3b4", "2fdf31b3028fa65214f776c59305c3226ea8ca3a3e33c2cd858dd6f97ac6c6f2", "e64188e4f771fff312384c63be59295bd3bc7abc58c5c6dfcafc006bd6a442d6"];

pocket.register({ unlocks: [{ id: "apple-emote", name: "Every H", blurb: "Every h you could fit.", model: { shape: "orb", color: "#ff4d6d", accent: "#fff1c9" } }] });

const apple = (n: number) => () => {
  const said = (currentDecoderSecret() ?? "").slice(GLOBAL_SALT.length);
  const last = !APPLE.slice(n + 1).some((_, i) => his(`apple-${n + i + 2}`));
  if (last) pocket.unlock("apple-emote");
  showMoves([{ channel: "persona", id: "apple", data: { portrait: his(`apple-${n + 1}`)!, blurb: last ? `Howdy! "${said}"` : `Howdy! "${said}" You can do more h's.` } }]);
};

export const WAITING: Waiting[] = [
  {
    hash: "b77d23e190d294d4bbe8776c12e0fc086081ea2557565ffca17278c18bf9b2b5",
    id: "belly",
    needs: ["belly"],
    onUnlock: portrait("belly", "belly"),
  },
  ...APPLE.map((hash, n): Waiting => ({ hash, id: `apple-${n + 1}`, needs: [`apple-${n + 1}`], chain: true, onUnlock: apple(n) })),
];

export const ready = () => WAITING.filter((w) => w.needs.every((n) => his(n)));
