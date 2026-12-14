import { pocket } from ".";
import { snapshot } from "./live";

export interface Found {
  id: string;
  name: string;
  blurb: string;
  kind: "secret" | "keepsake";
}

export function foundList(): Found[] {
  const s = snapshot();
  const out: Found[] = [];
  for (const id of s.found) {
    const def = pocket.item(id);
    if (!def) continue;
    if (pocket.isUnlock(id)) out.push({ id, name: def.name, blurb: def.blurb, kind: "secret" });
    else if (!pocket.usable(id)) out.push({ id, name: def.name, blurb: def.blurb, kind: "keepsake" });
  }
  return out;
}
