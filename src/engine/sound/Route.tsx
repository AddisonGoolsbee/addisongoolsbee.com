import { useLocation } from "@solidjs/router";
import { createEffect, on } from "solid-js";
import { sfx } from "./index";

export default function SoundRoute() {
  const location = useLocation();
  createEffect(on(() => location.pathname, () => sfx("route"), { defer: true }));
  return null;
}
