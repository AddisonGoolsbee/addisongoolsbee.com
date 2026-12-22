# The pocket and its secrets

Spoilers. This is the whole chain.

The pocket is a small low-poly pouch in the corner of every live page (bottom left on `/`, top right in the worlds, hidden on the frozen past versions). Tap it (or press I in a 3D world) to open a springy inventory of rotating 3D items. Opening it frees the mouse from the world; closing it gives the world back exactly what it had, relocking if the mouse was locked. Tapping an item puts it in your hand and closes the pouch, tapping it again puts it back, and Q or the held chip next to the pouch puts it away anywhere. In a 3D world the item in hand is drawn at arm's length in the lower right of the view; elsewhere it floats next to the pouch. Clicking (or tapping) the right thing in the world while holding the right item uses it. Finds never stop play: the found thing rises into your hand for a moment, a short sound plays, and its plain name shows briefly next to the pouch, without taking the mouse or the focus.

The story, never told outright: the pouch is bigger on the inside. Someone left a gap in the sky where a star should be. If you fold up enough space, light and time, you can unfold them in that gap and find out what the pocket was all along.

## Items and where they are found

Eight base items come from the worlds. Every one can be found again after it is used up, so no mistake ever locks the chain.

| Item | Name | Where | How |
|---|---|---|---|
| `lint` | Pocket Lint | Any page, the pouch itself | Grab the closed pouch and shake it hard (five quick reversals), or focus it and press Left and Right back and forth |
| `moon-dust` | Moon Dust | `/moon` | Scoop it from a small crater on the far side of the moon |
| `hammer` | Rock Hammer | `/vault`, archive | Lying on the floor between the first two version doors |
| `chart-left` | Star Chart, Left Half | `/vault`, archive | Taped to the side of the odometer pedestal |
| `token` | Holey Token | `/arcade` | Press the high score board after setting a best in any game |
| `feather` | Lab Feather | `/lab` | Catch the feather that keeps drifting down in the drop test |
| `watch` | Stopped Watch | `/station` | Take it from the dead wall clock |
| `chart-right` | Star Chart, Right Half | `/station` | Pull it out of the navigation console |

Made items:

| Item | Name | Made by |
|---|---|---|
| `ice` | Vending Machine Ice | Clicking the station vending machine with the Holey Token in hand |
| `comet` | Pocket Comet | Moon Dust + Vending Machine Ice |
| `drop-kit` | Feather and Hammer | Lab Feather + Rock Hammer |
| `chart` | Star Chart | Both halves of the star chart |
| `proof` | Proof of Gravity | Clicking open ground on the moon with Feather and Hammer in hand |
| `comet-tail` | Comet Tail | Clicking the projects sky with the Pocket Comet in hand |
| `running-watch` | Backwards Watch | Clicking at any version door in the vault archive with the Stopped Watch in hand |
| `bent-light` | Bent Light | Comet Tail + Proof of Gravity |
| `spacetime` | Folded Spacetime | Bent Light + Backwards Watch |
| `duster` | Star Duster | Pocket Lint + Lab Feather |

Unlocks (secrets that are not items):

| Unlock | Name | How |
|---|---|---|
| `polished-sky` | Polished Sky | Click the projects sky with the Star Duster in hand |
| `pocket-universe` | A Pocket Universe | Click at the missing star in the projects sky with Folded Spacetime in hand and the Star Chart in your pocket. The payoff |
| `all-the-way-down` | Pockets All the Way Down | Inside the pocket universe, click the little pouch orbiting the new star and fall into it |
| `home-collapse` | The Fallen Page | Pull the cord on the home page until the page falls down (`src/pocket/home.ts`) |
| `home-backstage` | Backstage | Turn the home page over by its curled corner (`src/pocket/home.ts`) |

That is 18 items and 5 unlocks: 23 discoveries. The pocket counts them as "07 found", and the total is never shown.

## Paired uses

Nothing combines inside the pocket. Two things that belong together are used together out in a world: hold one, carry the other, and click (or press E) in the place below. Either one can be the one in hand. Both are spent.

| Hold or carry | And | Where | Result |
|---|---|---|---|
| `ice` | `moon-dust` | `/moon` | `comet` |
| `feather` | `hammer` | `/lab` | `drop-kit` |
| `chart-left` | `chart-right` | `/station` | `chart` |
| `comet-tail` | `proof` | `/projects` | `bent-light` |
| `bent-light` | `running-watch` | `/vault`, a version door | `spacetime` |
| `lint` | `feather` | `/projects` | `duster` |

Holding one half where it belongs without the other gives that place's own hint if it has one (ice on the moon sublimates, the feather on the moon has nothing to race).

## Uses (held items)

Nothing is used on its own. A use fires when you click with the item in hand while the conditions hold: clicking any target counts for a rule with a place (the world reports the place only while you aim at it or stand at it), and clicking open ground or sky counts for a rule without one, so a world rule never steals a click meant for something else. The result lands a moment later, so the world can play an animation first.

| Held | Where | With | Result | Delay |
|---|---|---|---|---|
| `token` | place `station:vending` | | `ice`, token used | 900 ms |
| `drop-kit` | world `moon` | | `proof`, kit used | 2200 ms |
| `comet` | world `projects` | | `comet-tail`, comet used | 2600 ms |
| `watch` | place `vault:version-door` | | `running-watch`, watch used | 1200 ms |
| `duster` | world `projects` | | unlock `polished-sky`, duster used | 2000 ms |
| `spacetime` | place `projects:missing-star` | `chart` | unlock `pocket-universe`, spacetime used | 1500 ms |

Hint uses (nothing is used up):

| Held | Where | Says |
|---|---|---|
| `drop-kit` | world `lab` | The hammer wins. Air again. |
| `feather` | world `moon` | It drifts down, and nothing races it. |
| `ice` | world `moon` | It sublimates a little. Nervous. |
| `comet` | world `vault` | Too much ceiling. |
| `spacetime` | world `projects` | It shivers. Whatever is missing is up here somewhere. |

The pocket draws the world-level effects itself, so they work without any world code: the comet streaks across the screen in `/projects`, the feather and hammer fall side by side and land together on `/moon`, the duster sweeps sparkles across `/projects`, and the spacetime unfolds into a white-gold flash.

## The full chain

```
shake pouch ─────────────── lint ─┬─ + feather ── duster ── held in /projects ── Polished Sky
                                   └─ (hints: wrong dust)
/arcade best + board ── token ── held at /station vending ── ice ─┐
/moon far crater ─────────────────────────────── moon-dust ───────┴─ comet ── held in /projects ── comet-tail ─┐
/lab drop test ── feather ─┐                                                                                   │
/vault archive floor ── hammer ─┴─ drop-kit ── held on /moon ── proof ─────────────────────────────────────────┴─ bent-light ─┐
/station clock ── watch ── held at a /vault version door ── running-watch ─────────────────────────────────────────────────────┴─ spacetime ─┐
/vault pedestal ── chart-left ─┐                                                                                                              │
/station console ── chart-right ┴─ chart (kept in the pocket) ─────────────────────────────────────────────────────────────────────────────────┤
                                                                                                         held at the missing star in /projects ┘
                                                                                                                  │
                                                                                                         A Pocket Universe ── click the little pouch ── Pockets All the Way Down
```

In order, a player who finds everything walks it like this:

1. Shake the pouch on any page; Pocket Lint pops out. This teaches that the pouch is a thing you can play with.
2. In the arcade, set a best in any game, then press the high score board. It coughs up a Holey Token.
3. On the moon, scoop Moon Dust from the far side crater.
4. In the vault, once the door is open, pick up the Rock Hammer and the left half of a star chart in the archive.
5. In the lab, catch the Lab Feather.
6. On the station, take the Stopped Watch and the right half of the star chart.
7. Hold the token and click the station vending machine: it only takes coins with holes, and it is out of everything but ice.
8. Hold the Ice on the moon with the Moon Dust in your pocket and click: a comet is a dirty snowball.
9. In the lab, hold the Feather with the Hammer in your pocket (or the other way round) and click: they tie together for a fair race. Let go of them anywhere on the moon (click with them in hand). With no air they fall together, and you get Proof of Gravity. Doing it in the lab only proves that air cheats.
10. Let the Pocket Comet go in the projects sky ("it wants a big dark sky"). It streaks through the commits and leaves a Comet Tail.
11. Use the Stopped Watch at a version door in the vault: those doors lead back in time, and the watch starts again, backwards.
12. In the projects sky, use the Comet Tail with Proof of Gravity carried: gravity bends light. At a vault version door, use Bent Light with the Backwards Watch carried: space, light and time fold into Folded Spacetime.
13. On the station, where the right half is, use one chart half with the other carried. The whole chart shows one spot circled twice, with nothing in it.
14. Go back to the projects sky with the chart in your pocket, find the gap the chart shows, and click with Folded Spacetime in hand while you look at it.
15. Payoff: the gap flashes, the page falls into the pouch, and you are inside A Pocket Universe. A new star ignites and every item you found orbits it as a little planet. You can spin the view, grab a planet and throw it (it springs back into orbit), and click one to read its name. The pouch is in orbit too; click it and you fall in again, into a smaller universe with a new star colour ("Pockets All the Way Down"), as many levels as you like. Afterwards the pouch on every page is stitched in gold with a tiny star orbiting it, and the pocket has a button to go back inside.

Cross-world thinking: dust from the moon only becomes a comet with ice from the station; a feather from the lab and a hammer from the vault only tie on the moon; the watch from the station only starts at the vault's doors to the past; the chart halves come from the vault and the station and only mean something in the projects sky; the token from the arcade only works in the station's vending machine.

## API for worlds

```ts
import { pocket } from "../../pocket";

pocket.give("moon-dust");            // true if it went into the pocket, false if already there
pocket.has("token");
pocket.take("token");
pocket.held();                       // id of the item in the player's hand, or null
pocket.found("pocket-universe");     // has this ever been discovered
pocket.at("station:vending", true);  // the player is at a place; call with false on leaving
pocket.use(true);                    // a click with the held item: true if a use fired (pass true when the click hit a target)
const hand = carryPocket(scene, camera); // from "../../pocket/hand": held item at arm's length; hand.update(dt) each frame, hand.dispose()
const off = pocket.onUse("token", (ctx) => playCoinAnimation(ctx.rule.delay));
const off2 = pocket.on("discover", ({ id }) => {});
pocket.emit("station:power", { on: true });
pocket.register({ items, places, uses });
```

- The pocket sets the current world from the route (`/moon` is world `moon`), and clears every place when the route changes. A registered place only counts in its own world. Calling `pocket.at` every frame is fine; it only acts on changes.
- Worlds on `createInteract` get click uses for free once they call `carryPocket`: the engine hand hook sees every click and tap before the target does. A world mechanism that is itself the act (the vault tube, walking all the way round the station moon) calls `pocket.use(true)` itself.
- `onUse` fires the moment a use fires, before its delay; the result arrives after the delay. Use the delay for the world's animation.
- Unsubscribe every `on` and `onUse` in the world's dispose.
- Items registered by a world need a model: a key from `src/pocket/ui/models.ts` or `{ shape: "gem" | "orb" | "box" | "shard" | "ring" | "disc", color, accent? }`.
- Worlds built on `src/engine/physics3d` can tag a collectible body with `item: "<id>"`; when the `Grabber` grabs it, call `pocket.give(body.item)` and remove the body on success.
- Keep the pouch's square clear: 64 px at top right, 80 px from the top (68 px on phones), 14 px from the right edge.
- `pouchCorner()` from `src/pocket/live.ts` returns the screen rectangle the pouch corner takes up right now (pouch plus the held item chip, after any zoom), or nothing while the pocket is not on the page. Read it instead of copying the pocket's spacing.
- Tests can read the pocket's state from the `pocket` test id (shadow root host): `data-items`, `data-held`, `data-count`, `data-world`, `data-open` and `data-hands` (how many worlds draw a hand right now).

## The jukebox

At a hundred high fives (`jukeboxUnlocked()` in `src/secrets/spots/highfives.ts`) the white speaker beside the pouch turns into a small gramophone. Tapping it opens a panel with the one mute and every song found so far. It starts with three original songs. Every other song on the site joins it the first time it is heard with the sound on: the gnome's tune, party mode, the henge chime on the moon, the station's tape deck and the four Backbeat songs. The old Jukebox secret at the end of the name chain now adds its two songs here instead of playing them in the pocket. A new song shines on the gramophone with a soft ding and stays marked new until the panel is next closed.

A new song is one line in `SONGS` (`src/features/jukebox/songs.ts`): an id, a title and a lazy `load` that returns a `Track` (`(out) => Promise<{ left(), stop() }>`, `noteTrack(notes)` for a note list). Call `heard(id)` where the place plays it. A song that comes with a find instead takes `find: "<pocket id>"`. A song held for a secret that doesn't exist yet takes `prize: true`: it stays out of every new jukebox until the flag becomes a `find`.

The pouch itself stays out of sight until the first find or unlock lands, then pops in.
