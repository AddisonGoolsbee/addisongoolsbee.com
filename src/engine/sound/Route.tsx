import { useLocation } from "@solidjs/router";
import { createEffect, lazy, on, Show } from "solid-js";
import { unlocked } from "../audio/context";
import { sfx } from "./index";

const SoundToggle = lazy(() => import("./Toggle"));

export default function SoundRoute() {
  const location = useLocation();
  createEffect(on(() => location.pathname, () => sfx("route"), { defer: true }));
  return (
    <Show when={unlocked() && location.pathname === "/"}>
      <SoundToggle />
    </Show>
  );
}
