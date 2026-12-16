import { useLocation } from "@solidjs/router";
import { createEffect, onCleanup } from "solid-js";
import { mittensOn } from "../live";

export default function MittenCursors() {
  const location = useLocation();
  createEffect(() => {
    if (!mittensOn() || /^\/v\d/.test(location.pathname)) return;
    let stop: (() => void) | undefined;
    let gone = false;
    void import("./cursors").then((m) => {
      if (!gone) stop = m.startMittenCursors();
    });
    onCleanup(() => {
      gone = true;
      stop?.();
    });
  });
  return null;
}
