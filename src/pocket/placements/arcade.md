# Pocket placements: /arcade

The Holey Token, plus the room's own chain in `src/worlds/arcade/pocket.ts`. Every arcade secret is listed here.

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

## Room chain (built)

All ids, recipes and uses live in `src/worlds/arcade/pocket.ts`. Nothing in the room explains any of it.

- **Slug** (`arcade-slug`): grip the Juggle cabinet's coin return flap and flick it open and shut. It clinks while something is inside, and a glint shows when it is open. Four flicks within 3 s drop the slug into the room (`room/rocking.ts`). A jug spilling into that cabinet also drops it.
- **One More Go** (`arcade-credit`): hold the slug near the claw machine's front. The pocket spends it and the claw gets a credit (`room/claw.ts`). The Holey Token gets a hint instead and is kept.
- **Short Circuit** (`arcade-short`): spill a water jug next to a cabinet or the claw machine. That machine shorts out, glitches, and the claw gets a free credit (`room/jugs.ts`). The easy one is the open jug on the stool beside the claw, which falls when you walk into it.
- **Prize Capsule** (`arcade-capsule`): with a credit, steer the claw with the dial (x) and the lever (z, rate control), then press the red button. The gold and pink capsule sits among the duds near the back of the glass. A loose grip slips, so it has to be centered. The capsule drops into the tray and can be taken from there.
- **Blank Cartridge** (`arcade-cartridge`): it sits on top of the Jugs cabinet, out of reach. Grip a side panel and rock the cabinet in time with its swing until the cartridge slides off. Rocking also knocks over the row of three jugs beside it. Jugs can be lifted with a click, thrown with another and dropped with E. The cartridge can also be taken from the top with your feet 0.35 m up.
- **Loose Chip** (`arcade-chip`): capsule + Rock Hammer (`hammer`, from the site chain). The hammer is kept.
- **Bootleg Cartridge** (`arcade-bootleg`): chip + blank cartridge.
- **Kill Screen** (`arcade-kill-screen`): hold the bootleg while aiming at a cabinet. Every cabinet's right half fills with garbage for 9 s. The bootleg is kept.
- **Hint only:** capsule + token, capsule + slug, cartridge + lint, slug + token, capsule at the claw, blank cartridge at a cabinet.

Places: `arcade:claw` (feet within 1.4 m of the claw's front) and `arcade:cabinet` (a game cabinet under the crosshair).

## Rules

- Do not use the existing hidden coin at `room/scene.ts:112-117`; it is a separate thing.
- Keep the pouch's spot clear: top right, 80 px from the top (68 px on phones).
- Games are unchanged.
- Loose things and the tray capsule join the interact list only while reachable, so the hidden button list never names a secret early.

## Test

Set `localStorage["arcade:juggle:best"] = "5"` before loading `/arcade`, focus the board station (arrow keys), and press Enter. Then check that the `pocket` element's `data-items` contains `token`.
