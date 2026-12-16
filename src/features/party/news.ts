import { pocket } from "../../pocket";
import { queueMessage } from "../../utils/message";
import { ADDONS } from "./addons";
import { PARTY_EXTRAS } from "../../secrets/look";

export const NEWS = "something new has been added to party mode";

pocket.on("discover", ({ id }) => {
  if (id in ADDONS || (PARTY_EXTRAS as readonly string[]).includes(id)) queueMessage(NEWS, 4200);
});
