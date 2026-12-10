import type { PerspectiveCamera, Scene } from "three";
import { createHand, onHandUse } from "../engine/hand";
import { pocket } from ".";
import { loadChain, reducedMotion, setHands } from "./live";
import { buildModel } from "./ui/models";

export function carryPocket(scene: Scene, camera: PerspectiveCamera, o: { reach?: number } = {}) {
  const hand = createHand(scene, camera, { ...o, calm: reducedMotion() });
  let alive = true;
  const model = (id: string | null) => {
    const def = id ? pocket.item(id) : undefined;
    return def && !pocket.isUnlock(def.id) ? buildModel(def.model).root : null;
  };
  const sync = () => alive && hand.hold(model(pocket.held()));
  const offs = [
    pocket.on("hold", sync),
    pocket.on("give", ({ id }) => {
      const m = model(id);
      if (m) hand.lift(m);
    }),
    onHandUse((onTarget) => pocket.use(onTarget)),
  ];
  setHands((n) => n + 1);
  void loadChain().then(sync);
  return {
    update: hand.update,
    dispose() {
      alive = false;
      offs.forEach((off) => off());
      setHands((n) => n - 1);
      hand.dispose();
    },
  };
}
