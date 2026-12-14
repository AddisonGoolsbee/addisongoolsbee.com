import { pocket } from "../../pocket";
import { say } from "../../pocket/live";
import { ADDONS } from "./addons";
import { PARTY_EXTRAS } from "../../secrets/look";

export const NEWS = "something new has been added to party mode";
export const NEWS_DELAY = 2400;

pocket.on("discover", ({ id }) => {
  if (id in ADDONS || (PARTY_EXTRAS as readonly string[]).includes(id)) setTimeout(() => say(NEWS), NEWS_DELAY);
});
