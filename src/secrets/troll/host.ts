import { GLOBAL_SALT, sha256 } from "../../utils/cryptography";
import { normalize } from "../spell";

export const TROLL = "01f3e158dce39751e6a2b8db70be2c56e6c8d899b2478a72d41165a0053077bc";
const APEX = ".addisongoolsbee.com";

export const trollLabel = (host: string) => (host.endsWith(APEX) ? host.slice(0, -APEX.length) : null);

export async function trollKey(host: string): Promise<string | null> {
  const label = trollLabel(host);
  if (!label) return null;
  const word = normalize(label);
  return (await sha256(word)) === TROLL ? GLOBAL_SALT + word : null;
}
