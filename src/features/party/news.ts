import { pocket } from "../../pocket";
import { showSecretMessage } from "../../utils/message";
import { ADDONS } from "./addons";
import { PARTY_EXTRAS } from "../../secrets/look";

export const NEWS = "something new has been added to party mode";
export const NEWS_DELAY = 2400;

pocket.on("discover", ({ id }) => {
  if (id in ADDONS || (PARTY_EXTRAS as readonly string[]).includes(id)) setTimeout(() => showSecretMessage(NEWS, 4200), NEWS_DELAY);
});
