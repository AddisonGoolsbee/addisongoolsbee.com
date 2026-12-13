import { pocket } from "../../pocket";
import { say } from "../../pocket/live";
import { ADDONS } from "./addons";

export const NEWS = "something new has been added to party mode";
export const NEWS_DELAY = 2400;

pocket.on("discover", ({ id }) => {
  if (id in ADDONS) setTimeout(() => say(NEWS), NEWS_DELAY);
});
