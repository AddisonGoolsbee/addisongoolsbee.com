import type { Target } from "../../../src/engine/interact";
import { pocket } from "../../../src/pocket";
import { lockItem, lockOpen, syncKeys } from "../../../src/pocket/locks";
import type { Probe } from "./driver";
import type { walker } from "./nav";

type Walker = ReturnType<typeof walker>;

export const lockTarget = (p: Probe, lock: string) => p.targets!().find((t) => t.id === `lock:${lock}`) as Target | undefined;

export function holdKey(lock: string) {
  syncKeys();
  pocket.hold(lockItem(lock));
  return pocket.held() === lockItem(lock);
}

export function unlockByHand(p: Probe, w: Walker, lock: string, by: "click" | "key" = "click") {
  const t = lockTarget(p, lock);
  if (!t || !holdKey(lock)) return false;
  const pressed = by === "click" ? w.click(t) : w.use(t);
  return pressed && w.wait(2.5, () => lockOpen(lock));
}
