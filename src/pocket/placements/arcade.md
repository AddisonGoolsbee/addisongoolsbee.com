# Pocket placements: /arcade

One find.

```ts
import { pocket } from "../../pocket";
```

## Holey Token (required)

- **Item:** `token`.
- **Where:** the high score board station. Pressing it today only focuses it and shows the high score table (`index.tsx:87` returns early for `board`).
- **Trigger:** pressing the board after the player has a best in any game. Replace the early return:
  ```ts
  if (station.kind === "board") {
    if (Object.values(bests()).some((b) => b > 0)) {
      room?.coin();
      pocket.give("token");
    }
    return;
  }
  ```
  With no best yet, the press stays silent, so the token stays a discovery.
- **`room.coin()`** (new, in `room/scene.ts`): pop a small gold ring with a hole out of the bottom of the board. Make it 0.12 m wide, colour `#ffcf3f`. It arcs up, spins and drops into the dark below the island, over 700 ms. Play a quick coin chime from `room/sfx.ts`.
- If the pocket already has a token, `give` returns false. The coin animation can still play, which is harmless and a little funny.
- The board's caption and high score table (`index.tsx:254`) do not change. Do not add text that hints at the token.

## Rules

- Do not use the existing hidden coin at `room/scene.ts:112-117`; it is a separate thing.
- Keep the pouch's spot clear: top right, 80 px from the top (68 px on phones).
- Games are unchanged.

## Test

Set `localStorage["arcade:juggle:best"] = "5"` before loading `/arcade`, focus the board station (arrow keys), and press Enter. Then check that the `pocket` element's `data-items` contains `token`.
