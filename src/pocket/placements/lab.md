# Pocket placements: /lab

One find. One hint use happens here, and the pocket already handles it: holding Feather and Hammer in the lab says "The hammer wins. Air again."

The lab is a physics proving ground with air. The moon has none. That contrast is the clue for the feather and hammer race, so the lab must have air: things fall with drag.

```ts
import { pocket } from "../../pocket";
```

## Lab Feather (required)

- **Item:** `feather`.
- **Where:** a drop test.
  - Somewhere in the lab (your layout), a tall clear tube or a marked drop zone repeatedly releases a small cream feather with a teal tip. Use about 0.25 m, colour `#fffdf6` with tip `#2fc6b3`.
  - It drifts down slowly with air drag, swinging side to side.
  - Next to it, a heavy steel ball drops in the same cycle and lands long before the feather.
  - The cycle repeats every 5 to 6 s.
- **Body:** make the feather a `physics3d` `Body` with `item: "feather"` (the engine's `BodyOptions.item`, `src/engine/physics3d/body.ts` on `feature/engine`), high linear damping so it drifts.
- **Trigger:** catching the feather in mid-air. When the engine's `Grabber` picks up a body that has an `item`, hand it to the pocket and remove the body:
  ```ts
  if (body.item && pocket.give(body.item)) world.remove(body);
  ```
  This one rule works for every item body in the lab and the station, so new item bodies need no extra wiring.
  While `pocket.has("feather")`, the tube drops only the ball.
- If you already have one, the feather lands and lies there. Picking it up again does nothing new, and you can show "Your pocket already has one." in whatever toast the lab uses.

## Optional

If the lab has a vacuum chamber, put the feather and ball in it on a second cycle: they fall together. It foreshadows the moon without saying so. Keep it wordless.

## Rules

- Keep the pouch's spot clear: top right, 80 px from the top (68 px on phones), 14 px from the right.
- The pocket's route is `lab`. Nothing else is needed for the hint.

## Test

Trigger one catch through your test hooks and check that the `pocket` element's `data-items` contains `feather`.
