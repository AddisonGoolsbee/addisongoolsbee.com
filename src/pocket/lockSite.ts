import { Vector3, type Object3D } from "three";
import type { Target } from "../engine/interact";
import { handInsert, handOffer, handRefuse } from "../engine/hand";
import { createPadlock, PADLOCK } from "../engine/props/padlock";
import { sfx } from "../engine/sound";
import { attempt, carriesKey, fits, lockDef, lockItem, lockOpen } from "./locks";
import { nudge } from "./live";
import { pocket } from ".";

export const LOCK_REACH = 3.2;
export const LOCK_WAKE = 4.5;

export interface LockSiteOptions {
  id: string;
  parent: Object3D;
  at?: [number, number, number];
  turn?: [number, number, number];
  size?: number;
  register(t: Target): () => void;
  eye(): Vector3;
  hovered(): string | null | undefined;
  live?(): boolean;
  onOpen?(): void;
  onRattle?(): void;
  calm?: boolean;
}

export interface LockSite {
  readonly target: string;
  readonly padlock: ReturnType<typeof createPadlock>;
  open(): boolean;
  frame(dt: number): void;
  use(): void;
  dispose(): void;
}

export function createLockSite(o: LockSiteOptions): LockSite {
  const def = lockDef(o.id)!;
  const padlock = createPadlock(def.shape, { calm: o.calm, plug: "gold" });
  padlock.group.position.set(...(o.at ?? [0, 0, 0]));
  padlock.group.rotation.set(...(o.turn ?? [0, 0, 0]));
  padlock.group.scale.setScalar(o.size ?? 0.35);
  o.parent.add(padlock.group);
  if (lockOpen(o.id)) padlock.setOpen();
  const id = `lock:${o.id}`;
  const where = () => padlock.hit.getWorldPosition(new Vector3()).toArray();
  if (import.meta.env.DEV) ((window as unknown as { __lockAt: Record<string, () => number[]> }).__lockAt ??= {})[o.id] = where;
  const socket = new Vector3();
  let opened = -1;
  let nudged = false;

  const use = () => {
    const r = attempt(o.id);
    if (r === "done") return;
    if (r === "open") {
      handInsert(padlock.socketAt(socket));
      padlock.open();
      sfx("locked.open");
      opened = 0;
      return;
    }
    if (r === "wrong") {
      padlock.refuse();
      handRefuse();
      sfx("locked.clunk");
      o.onRattle?.();
      return;
    }
    padlock.rattle();
    sfx("locked.rattle");
    o.onRattle?.();
    if (carriesKey(o.id)) nudge(lockItem(o.id));
  };

  const off = o.register({ id, object: padlock.hit, assist: 0.35, enabled: () => !lockOpen(o.id) && !padlock.opening && (o.live?.() ?? true), act: use });

  return {
    target: id,
    padlock,
    open: () => lockOpen(o.id) && opened < 0,
    use,
    frame(dt) {
      if (opened >= 0) {
        opened += dt;
        if (opened >= PADLOCK.open * 0.7) {
          opened = -1;
          o.onOpen?.();
        }
      }
      if (lockOpen(o.id) && !padlock.opening && !padlock.gone) padlock.setOpen();
      const eye = o.eye();
      padlock.socketAt(socket);
      const far = eye.distanceTo(socket);
      const live = o.live?.() ?? true;
      const right = live && fits(o.id) && far < LOCK_WAKE;
      const aimed = o.hovered() === id;
      if (right && aimed) handOffer(socket);
      padlock.update(dt, { wake: right ? (aimed ? 1 : 0.55 + 0.45 * Math.max(0, 1 - far / LOCK_WAKE)) : 0, eye });
      const close = live && !lockOpen(o.id) && carriesKey(o.id) && !pocket.held() && far < LOCK_REACH;
      if (close && !nudged) nudge(lockItem(o.id));
      nudged = close || (nudged && far < LOCK_WAKE);
    },
    dispose() {
      off();
      const at = (window as unknown as { __lockAt?: Record<string, () => number[]> }).__lockAt;
      if (at?.[o.id] === where) delete at[o.id];
      padlock.dispose();
    },
  };
}
