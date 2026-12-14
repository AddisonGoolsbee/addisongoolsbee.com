import { pocket } from "../pocket";
import { reset } from "../utils/handlers";
import { forgetKeys } from "./keys";
import { forgetGuests } from "./look";
import { setWholePage } from "./wholePage";

const KEEP = /:muted$/;

export function wipeEverything() {
  forgetKeys();
  forgetGuests();
  setWholePage(false);
  pocket.reset();
  for (const k of Object.keys(localStorage)) if (!KEEP.test(k)) localStorage.removeItem(k);
  sessionStorage.clear();
  document.cookie = "cookie=; path=/; max-age=0";
  indexedDB.deleteDatabase("cookie jar");
  void caches?.delete("cookie jar");
  window.name = "";
  const state = { ...history.state };
  delete state.cookie;
  delete state.rails;
  history.replaceState(state, "");
  reset();
}
