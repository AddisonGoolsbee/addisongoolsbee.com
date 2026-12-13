import { pocket } from "../pocket";
import { forgetKeys } from "./keys";
import { clearLooks, forgetGuests } from "./look";

const KEEP = /:muted$/;

export function forgetEverything() {
  forgetKeys();
  forgetGuests();
  clearLooks();
  pocket.reset();
  for (const k of Object.keys(localStorage)) if (!KEEP.test(k)) localStorage.removeItem(k);
  sessionStorage.clear();
  document.cookie = "cookie=; path=/; max-age=0";
  indexedDB.deleteDatabase("cookie jar");
  void caches?.delete("cookie jar");
}
