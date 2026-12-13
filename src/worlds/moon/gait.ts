import type { CharacterController, World } from "../../engine/physics3d";

export const GAIT = { jump: 7.35, fall: 1.6 };

export function heavyFall(world: World, character: CharacterController) {
  return world.onStep(() => {
    if (character.mode !== "walk") return;
    const falling = !character.grounded && !character.launched && character.body.velocity.dot(character.up) < 0;
    character.body.gravityScale = falling ? GAIT.fall : 1;
  });
}
