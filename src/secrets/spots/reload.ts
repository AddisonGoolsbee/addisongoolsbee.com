import { his } from "../his";
import { apply, currentLooks, setLooks } from "../look";

export const VISITED = "visited";
export const ODDS = 1 / 12;
export const RELOADS = ["reload-1", "reload-2", "reload-3"];

export const pick = (visited: boolean, roll: number, files: string[]) => (visited && files.length && roll < ODDS ? files[Math.floor((roll / ODDS) * files.length)] : null);

export function rareReload() {
  const files = RELOADS.filter((f) => his(f));
  const visited = !!localStorage.getItem(VISITED);
  localStorage.setItem(VISITED, "1");
  const file = pick(visited, Math.random(), files);
  let next = apply(currentLooks(), [{ channel: "persona", id: "reload", data: {} }], false);
  if (file) next = apply(next, [{ channel: "persona", id: "reload", data: { portrait: his(file)! } }], true);
  if (next.persona.length !== currentLooks().persona.length || file) setLooks(next);
}
