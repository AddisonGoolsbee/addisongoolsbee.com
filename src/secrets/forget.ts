import { pocket } from "../pocket";
import { forgetKeys } from "./keys";
import { clearLooks, forgetGuests } from "./look";

export function forgetEverything() {
  forgetKeys();
  forgetGuests();
  clearLooks();
  pocket.reset();
}
