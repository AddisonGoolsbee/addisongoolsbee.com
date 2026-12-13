# Engine

Shared code for every world: one 3D rigid body core, one matter-js stage for the home page, one look controller, one interaction layer and one low-poly style kit. Import only what a world needs; each folder is plain TypeScript with no side effects on import, and nothing here is pulled into the entry chunk. `/lab` (`src/worlds/lab`) uses all of it and is the place to feel a change before porting it.

## physics3d

`World` steps at a fixed 1/60 s with 2 substeps and 8 solver iterations, keeps an accumulator (at most 4 steps a frame) and interpolates drawn poses by `world.alpha`. Same inputs give the same result bit for bit.

- Bodies: `world.add({ shape, kind, position, quaternion, velocity, mass, friction, restitution, gravityScale, group, mask, grabbable, item, name, touch, query })` returns a `Body`. `kind` is `dynamic` (default), `static` or `kinematic`. Without `mass`, mass comes from volume at density 500. `touch: "loose"` makes a body collide only with loose dynamic bodies (not held, not static, not terrain); `query: false` hides it from `raycast` and `clearance`.
- Moving things: a door, lid, platform or anything else under script control is a `kinematic` body moved only by velocity. Each step call `body.drive(position, quaternion, h)` from `world.onStep`; it sets the velocity and spin that arrive at that pose by the end of the step, so whatever is in the way is pushed and nothing is ever teleported. `teleport` is for placing a body before play, never for motion.
- Shapes: `sphere(r)`, `capsule(r, totalLength)`, `box(x, y, z)` (full sizes), `convex(points)` and `convexObject(group, maxPoints)` (builds a hull from a mesh group and recentres its children), and terrain with `world.addMesh(TriMesh.fromGeometry(geometry, matrix))` or `TriMesh.heightfield(fn, { size, segments })`.
- Drawing: `world.bind(body, object3d)` then `world.sync()` once a frame writes interpolated poses into the scene.
- Queries and events: `world.raycast(origin, dir, max, filter)`, `world.clearance(point, radius, filter, out)` (the nearest point at least `radius` from every body and mesh, for keeping a camera out of things), `world.contacts(body)`, `world.onImpact(fn)` (fresh contacts above 0.8 m/s, for sound), `world.onStep(fn)` (before each fixed step), `world.onStepEnd(fn)` (after its solve), `world.ignorePair(a, b)`, `world.clear()`.
- Gravity: `new World({ gravity: [...] })` takes a list of fields that add up. `uniform(g, box3?, falloff)` is plain gravity, optionally limited to a region. `planet(center, radius, strength, range, name)` pulls toward a point with inverse square strength that fades out at `range`. `spin(origin, axis, omega, box3?, falloff)` is the centrifugal pull inside something spinning about `axis`, ω²r straight away from the axis, for walking on the inside of a drum. `gravityAt`, `dominantField` and `solveLaunch(fields, from, to, seconds)` (the launch velocity that lands on `to`, integrated exactly like the world) cover galaxy style walking and launch pads.
- Character: `new CharacterController(world, { position })` is a floating capsule. Each frame set `controller.input = { x, z, run, jump, crouch }`, `controller.yaw` and `controller.pitch`, then read `controller.eye(alpha)` and `controller.view(pitch)` for the camera. It walks, runs, jumps with coyote time and a jump buffer, climbs 0.38 m steps and slopes up to 50 degrees, rides moving platforms (taking a kinematic platform's velocity at its own centre, so it stays put on a turntable or a carriage going round a curve, and a loose body's at the contact, so a rolling pebble underfoot doesn't fling it), and turns its up vector to follow local gravity. A jump is one push at `jump` m/s whether Space is tapped or held, and a jump press lets go of any grip (see interact), so its height is `jump² / 2g`: 1.4 m and 1.1 s in the air at 9.8 m/s², 3.2 m and 2.5 s at the moon's 4.2. The capsule floats above the step height, so `controller.legs` (a `touch: "loose"` capsule from the feet up) kicks and is stopped by loose bodies below it, so a jug lying or standing is pushed over or shoved and never walked through. Walking into a loose body never sends it faster than `CHARACTER.shove` × 8 kg / (8 kg + mass) along your motion (2.4 m/s for nothing, 1.9 m/s for a 2 kg rock), so a bump only nudges and a throw always clearly beats it. `place(camera, ...)` keeps the camera `CHARACTER.head` (12 cm) clear of every body and mesh, kinematic doors and loose objects included, and backs it off along the view so anything straight ahead is at least `CHARACTER.standoff` (40 cm) away, so a wall you walk into never fills the view as flat colour; a wall behind you leaves the camera where it is. Anything visible that should stop the head needs a collider. Its camera options are `{ fov, reduced, zoom }`; leave `fov` out for the engine default. Pass `shadow: parent` in the controller options for a soft round shadow on whatever is under you, placed every `place()`, so looking down shows where you stand; it is off by default. `controller.launch(velocity, seconds)` flings it along an arc; `teleport(feet, up)` moves it.
- Grab and throw: `new Grabber(world, controller.body)` (the owner is required) with `grab(body, point, eye)`, `aim(eye, dir)` every frame, `place()`, `release()` and `throw(dir, up)`. `grab` refuses anything farther than the one engine reach. A held thing hangs by its middle in the same hand as the pocket's (see hand), at arm's length: 0.6 m plus its own radius along the aim, so a big jug sits out of the way of the view and offset low and right in the same proportions as `HAND`, wherever on it you grabbed, on a soft spring (4.2 Hz, damping 0.55, 900 N cap) so everything feels the same and heavy things lag; it keeps the way up it had when grabbed and turns with your heading, so a jug only pours if it was tipped. A flat thing (its thinnest side under a quarter of the next, like a clipboard, a card or a plate) is held up to read instead: 45 cm out and a little low, square to your gaze as you look up and down, its long side up and the face you grabbed it by towards you. Walking more than half a metre past reach from it lets go. `place()` lowers it straight down at 1.2 m/s onto whatever is under the hand and lets go once it rests, and returns false with nothing below. A throw leaves at 13 m/s × 8 kg / (8 kg + mass), as if the arm itself weighed 8 kg: a ball goes at 12.7 m/s, a 2 kg rock at 10.4 m/s, a 4 kg rock at 8.7 m/s and a full 19 kg jug at 3.9 m/s. `body.item` is the pocket item id.
- Tuning lives in `CHARACTER`, `GRAB`, `SOLVER` and `SLEEP`; read them, do not fork them.

## physics2d

One matter-js world for the home page, loaded lazily and shared by every feature on it.

- `const stage = await acquireStage("planets")` loads matter-js on first use and starts the single loop (paused when the tab is hidden); `releaseStage("planets")` removes everything that owner added and stops the loop when the last owner leaves.
- `stage.add(body, { owner, layer, collides, gravityScale })` registers a matter body and returns a handle; `stage.remove(handle)` or `stage.removeOwner(owner)` takes it out. Layers are `wall`, `card`, `piece`, `planet`, `cord`, `particle`, `button`, `moon` and `prop` (the backstage props, which live in the set's own plane and collide only with walls and each other); by default a body collides with all of them.
- `stage.element(el, { owner, layer, shape, static, padding, chamfer, body })` turns a DOM element into a body sized from its untransformed rect; call `measure()` after layout changes and `write()` each frame to move the element.
- `stage.particles(capacity, opts)` is a light particle field that collides with and pushes stage bodies (any body whose mask includes `particle`). Particles that come to rest fall asleep and become solid for the rest, so they pile; a pile wakes when its support moves, goes away or gravity turns. `field.spawn(i, x, y, vx, vy, ghost)` with `ghost` passes through bodies until the particle is falling and clear, so confetti can leave a button and launches can come up from under the floor.
- Units are px and seconds: `stage.velocity(body, vx, vy)` and `stage.setGravity(x, y)` take px/s and px/s². `stage.onCollide(owner, fn)` reports hits with speed, normal and point, `stage.onStep(fn)` runs before every fixed step, `stage.onFrame((alpha, dt) => busy)` runs after the steps of a frame, and `stage.bounds(w, h)` sets the walls.
- One loop drives everything, with or without matter loaded: `onTick(fn)` runs every frame for things that animate before any physics exists (the cord, the planets' spin), and returning `true` from a tick or frame keeps the loop running; `wakeStage()` restarts it after input. `joinStage(fn)` registers a passive member: `fn(stage)` runs whenever a stage exists and its returned cleanup runs when the stage goes, so static page furniture and the planets are in the world without loading matter themselves. Import the loop from `physics2d/loop` and the constants from `physics2d/layers` to keep the stage code out of eager chunks.

## look

`new Look({ mode, yaw, pitch, pitchRange, yawRange, sensitivity })` is look-spec.md revision 3. Movement turns 1:1 at 0.0022 rad/px with no smoothing; `look.zoom` divides the rate, for mouse and touch alike, and pitch clamps to 89 degrees. `new Controls()` maps WASD, arrows, Shift, Space and C into `controls.read(controller.input)`; Ctrl is never bound. A key tapped and let go between two reads still counts once: `read()` sees it, and `controls.moving` stays true for it until the next `read()`, so anything that polls `moving` never misses a quick tap. `bindLook(canvas, look, { controls, claim })` takes pointer lock on the first click or movement key, never turns the view while the mouse is free (before the first lock and after Esc the cursor only aims), swallows refused relocks, drops held keys on blur and whenever the lock is lost (Esc), and ignores typing. While the binding is paused no pointer or finger turns the view, and a second finger (a pinch) never turns it either. It returns `{ locked, suspend(on), dispose() }`; `suspend(true)` frees the mouse while a game, dialog or text field needs it. `createTouchControls(root, controls)` adds a stick for touches that start on the left half and a jump button drawn as an arrow (labelled Jump for screen readers); pass its `claim` to `bindLook` so the rest looks. The stick is 28% of the width between 80 and 112 px and rests near the left edge, so on a 320 px phone it stays out of the middle. The touch controls fade out while a binding inside the same root is paused and back in when it resumes; `show(false)` hides them for an intro and `show(true)` fades them in. A touch that starts on something interact can reach (`takeTouch(wants)` registers the test; interact does it) is never the stick, so a dial or wheel that fills the screen is gripped wherever you touch it. Touch turns `LOOK.touchSpan` (1.6 rad, about 90 degrees) per screen width, so a 390 px phone turns about 0.0041 rad/px, twice the mouse. A click or movement key that a suspended or borrowed binding refuses is remembered: when the pause lifts while that gesture still counts as user activation (`navigator.userActivation.isActive`), the lock is taken then, so a click that ends an intro also captures the mouse. `look.paused` is true while the binding is suspended or borrowed. `look.locking` is true from a lock request until its promise settles; while it is, and in the moment after Chrome grants the lock but before `pointerlockchange`, the moves Chrome sends at the corner never aim the cursor or a grip, and a movement over 400 px is dropped. A free cursor follows a flick of any size. Arriving captured: a binding that is disposed while it holds the lock parks the lock on one hidden carrier element (`look/carry`), because Chrome moves a held lock between elements of one document without a gesture; once the router has written the new URL, the lock stays parked if that URL is a world route and is let go otherwise (home, a page, the same route). The next lockable binding takes a parked lock at once, or as soon as its pause lifts, and an orbit binding lets it go, so a crossing through any edge arrives captured with the crosshair up and a cold load by URL starts free. A page with no world (home, backstage, the 404) calls `carryLock(route)` inside the click that enters a space; it takes the lock on the carrier while that click is still a user activation. `createCrosshair(parent)` is the plus at the centre. In dev, `window.__look.move(dx, dy)` drives the look for tests. Orbit mode (`mode: "orbit"`) turns only while dragging and coasts on a little inertia; call `look.update(dt)` for it.

## interact

Nothing is explained and nothing is done for you. `createInteract({ root, surface, camera, look, intercept })` aims through the crosshair while locked and through the cursor or finger otherwise. Mouse, touch and keyboard share one reach, `REACH` from `engine/reach` (2.5 m from the eye to the point hit), and the `Grabber` uses it too. Beyond reach nothing hovers and clicks do nothing. Anything solid in the scene between the eye and a target hides it: every visible, opaque mesh blocks, while glass (transparent materials), effects that do not write depth, lines, points, sprites and whatever the camera carries (the hand) do not. Hidden meshes (`visible = false` on them or a parent) are never hit at all, even inside a target, so a jug's hidden blob cannot catch the aim; a pick proxy should use a material with `visible: false` instead. The hovered target shows its plain `label`, if it has one, under the aim point; there are no key prompts.

`register({ id, object, label?, act?, grip?, enabled?, thin? })` returns an unregister function. `label` may be a function and is read every frame. A disabled target still blocks what is behind it. Lines, points and sprites never hover or block unless their target sets `thin: true`, and then they hit within 5 cm.

- `act()` runs on a left click released over the same target it was pressed on (press, look away, release does nothing), on a tap, or on E or Enter while the pointer is locked (not while typing or in a dialog). Keep it for trivial things like picking up a small item. A grip still starts on the press. A click released off the target it was pressed on still goes to the hand and `intercept`, so a throw is never lost to an aim that drifted between press and release; only the plain `act` needs the same target.
- `grip` is the main model. Pressing on the target grabs that point, freezes the look and moves a hand with the real mouse (or finger) motion until release. `motion: { kind: "turn", axis, center }` is for dials, wheels, valves and doors: `move(radians)` gets the angle swept around `axis` through `center`, measured where the pointer ray meets the plane of the grabbed point, so the handle follows the hand 1:1 at any viewing angle down to about 9 degrees from edge on. Closer to edge on (a scroll wheel seen from behind) it rolls the near surface with the drag instead: the turn is the drag, measured in the plane facing you at the grabbed point, over the radius, the same wherever on the tread you grabbed. Between about 1 and 9 degrees the two blend smoothly, so a drag never jumps between them. With `arm` set (metres, a minimum lever arm) the turn instead follows the hand's motion along the rim at the grab point, over at least that lever, and only pulls the handle under the hand once the hand is clear of the hub and close to the handle, so a straight drag turns it the same way every time however near the hub it was grabbed. `motion: { kind: "slide", axis }` is for levers on rails, drawers, switches and pushing things in: `move(metres)` gets the travel along `axis`. Both are signed. Return the amount the mechanism actually took, so the hand stays on the handle at a stop. With the pointer locked the drag moves a virtual cursor that starts on the grabbed point, so a locked drag turns a wheel as far as the same free drag; at a stop the virtual cursor is pulled back onto the handle, so dragging back turns it at once with nothing to unwind. `start(point)` and `end()` are optional. Walking out of reach lets go. A locked mouse movement over 400 px in one event is ignored, as in the look, so tests that drag a grip with Playwright must keep the mouse free.
- On touch, the aim point is the centre of the screen, drawn as the crosshair with the name under it, and moves to the finger while one is down; when it lifts, the aim goes back to the centre, so anything that follows the aim (a held thing) stays put between taps. A tap acts on what it hit and a drag that starts on a grip target works the grip; that finger never reaches the stick, even on the left half, and a touch the stick took (`onStick(pointerId)` from `engine/look`) never reaches interact. A jump press (Space or the touch button, `onJump(fn)` from `engine/look`) lets go of a grip, and the jump happens as usual. Whenever a touch grip ends, by the finger lifting or the world calling `release()`, the aim goes back to the centre. While `look.paused` (a dialog, the pocket, an intro) nothing hovers, the crosshair and name are hidden, a grip lets go and clicks do nothing.
- `intercept(source)` sees every click, tap or key act first, for throwing what the `Grabber` holds. `source` is `"key"` for E, Enter and the keyboard button; return `true` without throwing for it, since E also drops in the worlds.
- `update()` once a frame after the camera moves. `hovered` (with `point`, where the aim hits it), `gripping`, `act(source)` and `release()` are there for worlds and tests. Keyboards get one button, in the "Things you can reach" group, and only while a named act target is under the crosshair: it carries that name, shows with a gold ring when focused, and Enter on it aims again and acts only if the same target is still there, so it does exactly what a click would and never reaches past the crosshair. While the pointer is locked the first Tab goes to that button; the next Tab, or any Tab with nothing named under the crosshair, moves on through the page as usual.

## hand

`createHand(scene, camera, { reach, calm })` carries one thing at arm's length: it parents a grip to the camera (adding the camera to the scene if it has none), and `hold(object | null)` puts an object in it, sized to about 4.5 cm at 16 cm in front of the eye, low and to the right, where it never meets a wall. `lift(object)` raises a just-found thing into the middle of the view for a moment and puts it away, hiding what the hand carries meanwhile. Call `update(dt)` once a frame before drawing; `dispose()` frees everything it was given. `onHandUse(fn)` lets whatever the hand carries take a click or tap first: `createInteract` calls `fn(onTarget)` before any target or `intercept`, and a `true` return swallows the click. `src/pocket/hand.ts` `carryPocket(scene, camera)` wires the pocket's held item and finds to it.

There is one hand. While a `Grabber` holds a body, `holdProp` marks the objects bound to it (`world.objectsOf(body)`) as in hand: the pocket item is hidden, `handUse` passes clicks on to the world (which throws the prop through `intercept`), and `inHand(object)` is true, so interact neither picks the prop nor lets it hide what it is held in front of. The Grabber lets go on `release`, `throw`, `place`, walking away and `world.clear()` (`world.onClear(fn)`), so the hand never stays busy after a world leaves.

While a dialog owns the mouse, `borrowLook()` suspends every live `bindLook` binding (keys ignored, held keys dropped, pointer lock released) and returns a function that hands control back, relocking the bindings that were locked when it was borrowed; call it with `false` to hand control back without relocking, as the pocket does when it closes because you pressed a link or button. `looking()` is true while a first person binding is live. The pocket uses both.

## style

`toon(tint)`, `faceted(geometry)`, `paint(geometry, tint, jitter)`, `rock(radius, seed)`, `withOutline(mesh)`, `moonlight(scene)`, `stars(count, radius)`, `createRenderer(canvas)` (DPR capped at 2), `fit(renderer, camera, el, fov?)` for resizes (it sets the camera's fov from the view rule below), and `disposeTree(root)` plus `disposeShared()` on teardown. Colours come from `src/palette.ts` by name.

## view

`engine/view` is the one field of view rule. `viewFov(aspect)` shows 80 degrees across on a wide screen and never more than 75 degrees tall; `widenFov(fov, aspect)` keeps a given vertical fov but widens it until at least 55 degrees show across, up to 95 tall, so a portrait phone (aspect about 0.55) still sees enough of the world. `VIEW` holds the numbers. `CharacterController.place` and `fit` both use it: leave the fov out for `viewFov`, or pass one and it is widened on narrow screens, so a world never needs its own portrait fix.

## audio

One `AudioContext` for the whole site (`audio/context`), opened on the first pointer, key or touch anywhere and never closed. It has three gains: `ui` (site sounds), `world` and `master`, then a gentle limiter. A world's `ctx.destination` is the `world` gain, so everything a world plays goes through the one mute without code changes. `acquireAudio()` returns a release function; when the last user releases, the world gain is faded and replaced, which cuts anything a world left playing. `acquireAudio({ activation: true })` (and the same option on `createWorldAudio`) unlocks at once if the page still has a live user activation; party uses it. `holdAudio()` fades the `world` gain to silence until the returned function is called (site sounds keep playing); `audioHeld()` reads it. Hiding the tab fades `master` and suspends the context. `muted()` and `setMuted(m)` are the one persisted mute (`sound:muted`); code that must keep its own `AudioContext` connects through `followMute(ctx)` so the mute still reaches it. `createWorldAudio()` wraps this for one world: `ctx` is the shared context, `hold(reason, on)` keeps one hold per reason (pause, mute) and `dispose()` drops the holds and releases the context; a world fades its own gain, stops its looping sources and disconnects when it leaves. The jug prop, the moon, the vault, the station and /lab play through it.

## sound

`engine/sound` is the site's sound effects. `sfx(id, { speed, value, kind })` plays a named cue from `cues.ts`; `play(id, (ctx, out, at) => endTime)` plays a custom synth graph built into `out`; `sample(url, { gain, rate })` plays a decoded file (rate changes pitch with it, no time stretching). All three do nothing before the first gesture or while muted, and go through one scheduler (`scheduler.ts`): at most 10 voices, a minimum gap and a per cue cap, and a higher `priority` cue steals the oldest quieter voice. Every cue is built from six synthesized voices (`voices.ts`: pluck, bell, knock, glide, tick, air) tuned to C major pentatonic (`scale.ts`), with a little pitch and timing jitter. The entry only has `loader.ts`, which listens for the first gesture; `site.ts` loads at idle and on that gesture wires the delegated listeners (hover and press on buttons and links, `data-sfx="<cue>"` to pick a cue, `data-sfx="off"` to opt out), the signal watchers (changelog, secrets, party, pocket, travel, recursion, portrait burst), the projects attributes and the reset event. `Toggle.tsx` is the speaker button on the home page. In DEV, `window.__sfx.fired` lists every cue that played.

## props/jug

`createJug(world, scene, { position, quaternion, fill, capped, tint, item, name })` adds a 5 gallon water jug standing with its base centre at `position`. It is one physics3d body (a 10 sided hull, the cap included when capped) whose mass, centre of mass and inertia follow the fill: 0.8 kg empty, 19 kg full. The water inside stays level with local gravity, point gravity included, and sloshes on a damped spring whose reaction force and free surface torque act on the body, so a knocked jug wobbles. Sloshing keeps a jug awake for at most `JUG.settle` (20 s) after the jug itself last moved, so a tower that stands untouched sleeps at once instead of its water and contacts rocking each other forever. Uncapped, it pours from the mouth by Torricelli's law in glugs, droplets fall under local gravity and pool on static ground, and the fill drops. A puddle from a jug that is standing when its water lands is kept beside it, the jug at its edge, never in its middle. Full (`fill: 1`) is level with the shoulder, so a full jug still has a bubble that moves when it tips; capped, it never pours. Below 0.6 m/s² the water becomes a wobbling blob that hits the walls, pushes the jug and can leave through an open mouth. It clunks on impacts, sloshes and glugs through a quiet voice on the shared engine audio (see audio), so it waits for a user gesture and goes quiet while a world holds the audio; `setJugMuted(m)` mutes it.

The handle has `body`, `object`, `fill` (read and write, 0 to 1), `capped` (read and write), `tipped`, `spilling`, `blob`, `on("tipped" | "spilled" | "empty", fn)` (returns an unsubscribe) and `dispose()`. Grab it with the `Grabber` like any body; register `object` with `createInteract` yourself, as `/lab` does. `item` goes on the body for the pocket. Geometry, materials, the droplet pool (`SPILL.drops`) and puddles (`SPILL.puddles`) are shared per world and freed with the last jug. Tuning lives in `JUG` and `SPILL`.

`onSoak(world, scene, sink)` lets a world drink spilled water before it pools: `sink(point, volume, body)` gets every droplet, overflow and blob that hits static ground, with the body it hit, and returns true to take it, so nothing pools there. It returns a remover. The garden uses it to wet soil cells and let its pond take what falls in.

## rig

`createRig({ root, canvas, gravity, feet, up, forward, yaw, pitch, fov, far, reduced, character, carry, intercept })` wires one first person world from the pieces above: renderer, scene, camera, `World`, `CharacterController`, `Grabber`, `Look` with `bindLook` and touch controls, `createInteract` (a click with a held body throws it, E sets it down), the shared audio and one frame loop that pauses with the tab. `rig.use({ step(dt), frame(dt) })` adds per frame work before the physics step and after the camera moves; `rig.grab(body, object)` grabs at the aimed point; `rig.own(fn)` registers cleanup; `rig.start()` and `rig.dispose()` begin and end everything. Pass `carry: carryPocket` for the pocket hand. `rig.probe` has the test helpers (`look`, `press`, `stand`, `facePoint`, `feet`, `screen`, `colors`). `rig/synth` `createSynth(rig.audio)` gives quiet `tone`, `noise` and looping `drone` voices on the shared context.

## Porting guide

Line numbers are from v1.3 at 77ebe7e. The home page rows below are done: collapse, cord, planets, moon, portrait, confetti and the page furniture all live in the one stage. Port one row at a time and keep each world's own tests green; where a row says keep, the engine has no better answer.

### Moon (`src/worlds/moon`)

| Replace | With |
|---|---|
| `walker.ts` `PHYSICS`, `stepWalker`, `sphereTop`, `pushOutOfPillar`, `pushOutOfSphere`, and `engine.ts` `probe` | `CharacterController` in a `World` whose gravity is `planet(...)` for the moon; set `input` and `yaw`, read `eye`/`view`. Steps, snap, coyote time and jump buffer are built in. |
| `terrain.ts` `rawHeight`/`surfaceRadius` as a collider | `TriMesh.fromGeometry(terrainGeometry, mesh.matrixWorld)`; keep `rawHeight` for building the mesh. |
| `body.ts` `stepBody`, `integrateRotation`, `kick`, `collideBodies`, and the rock loops in `engine.ts:575–611` | One `world.add` per rock with `convexObject(rockGroup, 48)`; `body.applyImpulse` for kicks; the O(n²) loop goes away. |
| Boulders, hatch lid and towers in `probe` | Static or kinematic bodies; the controller stands on them through its ground ray. |
| `moonlet.ts` `stepMoonlet` | A `kinematic` body moved each step; the controller rides it. |
| Launch arcs in `engine.ts` | `solveLaunch(world.fields, from, to, seconds)` then `controller.launch(v, seconds)`. |
| `input.ts` `createInput` look half and `edgeTurn` | `new Look({ ... })` plus `bindLook(canvas, look, { claim })`, with `claim` keeping the left 45% for the stick. Keep the WASD and stick half. |
| `aim.ts` `aimAt`, `engine.ts` `aimRay`/`findTarget`/`act`, prompt chip in `index.tsx:249–262` and the touch button at `:308–315` | `createInteract` with one `register` per target. Keep `groundHit` for flag planting. |
| `scene/look.ts` `ink`, `scene/props.ts` `withHull`, `faceted`, `jitter`, `shade`, `rockGeometry`, `scene/sky.ts` `stars` | `withOutline`, `faceted`, `paint`, `rock`, `stars`. Keep the custom baked toon shader if the look must match today's frames exactly; otherwise `toon` plus `moonlight`. |
| Renderer and resize at `engine.ts:94` and `:792–802`, `world.ts` `disposeScene` | `createRenderer`, `fit`, `disposeTree` + `disposeShared`. |

### Arcade room (`src/worlds/arcade/room`, `index.tsx`)

| Replace | With |
|---|---|
| `room/look.ts` `edgePush`/`clampYaw`/`clampPitch`, `scene.ts` `turn`, `update` edge code, `onMove`/`onUp`/`onCancel` | `Look` with `yawRange`/`pitchRange` and `bindLook`. Keep the station stepping on A/D. |
| `scene.ts` `stationAt`/`hover`, the hover caption and focusable station buttons in `index.tsx` | `createInteract` with one target per cabinet; its button list replaces the hand-written one. |
| `props.ts` `lowPoly`, MeshLambert cabinets, lights at `scene.ts:61–64`, resize at `:327`, traverse dispose at `:507–530` | `faceted` + `toon`, `moonlight`, `createRenderer`/`fit`, `disposeTree`. |
| `room/spring.ts`, `stations.ts` flick | Keep; they are camera and UI springs, not bodies. |

### Jugs (`src/worlds/arcade/games/jugs`)

Canvas 2D with its own matter-js world inside the arcade, not on the home page. Leave `physics.ts` as is: physics2d is the home page stage, and moving the game into it would make arcade bodies collide with page pieces. Any 3D jug is `createJug` from `props/jug`.

### Juggle (`src/worlds/arcade/games/juggle`)

Analytic arcs and a 2D rhythm loop. Keep. Nothing to port.

### Forage (`src/worlds/arcade/games/forage`)

| Replace | With |
|---|---|
| `field.ts` `pickAt`/`nearest`, the `fg-prompt` chip in `hud.tsx` | `createInteract`, one target per mushroom, `item` from the mushroom name as in `/lab`. |
| MeshLambert flat materials, hardcoded hex colours, lights at `field.ts:71–73` and `inspect.ts:91–96`, both renderers and their resize and dispose | `toon` with palette names, `moonlight`, `createRenderer`/`fit`, `disposeTree`. |
| `field.ts` `move`/`collide`/`climbHeight` | Keep for now. The top down click to walk game does not need a rigid body core; port only if forage gains throwing or physical props, then use `CharacterController` and static bodies for trees and rocks. |
| `inspect.ts` `drag` | `Look` in orbit mode with `bindLook`. |

### Projects (`src/worlds/projects`)

| Replace | With |
|---|---|
| `world.ts` `turn`, `edge`, `mouseLook`, pointer, wheel and key handlers, `rig.ts` `look`/`fling`/`stepRig` | `Look` in orbit mode with `bindLook`; keep `rig.ts` `zoom`/`flyTo` for the camera dolly. |
| `world.ts` `targetAt`/`updateHover` | Keep. Its screen space label picking is built for a dense star field; `createInteract` is for a few solid objects. Use `createInteract` only for the shell objects if they gain acts. |
| Shaders and renderer | Keep the shaders; `createRenderer`/`fit` for the renderer and resize. |

### Vault (`src/worlds/vault`)

Only the movement, camera and render plumbing is in scope; leave every lock and puzzle path as it is.

| Replace | With |
|---|---|
| `walk.ts` `walkable`/`slide`, `engine.ts` `walkUpdate`, jump and `fallUpdate` | `CharacterController` with static `box` walls from the walk map; keep the scripted fall as a `controller.teleport` plus tween if it must stay scripted. |
| Drag to look at `engine.ts:601–605`, `input.ts` `Input` look half | `Look` + `bindLook`, which adds mouse movement and edge turning the vault lacks today. |
| `engine.ts` `pickTarget`/`pickAt`/`interact`, prompt chip and touch button in `index.tsx:119–143` | `createInteract`. |
| Resize at `engine.ts:873` (drops the DPR cap) and `geo.ts` `disposeTree` | `fit` (keeps the cap) and `disposeTree`. Keep the baked lighting `Builder`. |

### Home: page pieces, card and cord (`src/features/collapse`)

| Replace | With |
|---|---|
| `physics.ts` `createCollapse` engine, categories at `:13–16` and masks, `tick` with its own rAF and `Engine.update` | `await acquireStage("collapse")`, `stage.add(body, { owner: "collapse", layer: "piece" })`; layers replace the categories, the stage loop replaces `tick`. |
| `buildWalls`, `onResize` | `stage.bounds(width, height)`. |
| `buildMoon`, card bodies, `draw` + `pieces.ts` `transformAt` | `stage.element(el, { owner: "collapse", layer, shape: "circle" })` (or `"rect"`), then `write()` per frame from `stage.onFrame`. |
| `setGravity`, `onKey`, `onTilt` gravity steering | `stage.setGravity(x, y)` in px/s². |
| `collisionStart` sparks and thud at `:383` | `stage.onCollide("collapse", fn)`, which gives speed and point. |
| `teardown` | `releaseStage("collapse")`. |
| `rope.ts` `Rope`, `Cord.tsx` `tick` | Keep the Verlet rope, but drive it from `stage.onFrame` and anchor its end to a `cord` layer body so the card and pieces hit it. |

### Home: planets (`src/features/space`)

| Replace | With |
|---|---|
| `loop.ts` shared rAF | `stage.onFrame` once the planets live on the stage. |
| `Toy` `grab`/`hold`/`release`/`poke`/`step` and `interaction.ts` hit testing | `stage.element(planetEl, { owner: "planets", layer: "planet", shape: "circle", gravityScale: 0 })`, a spring back home in `onFrame`, and a matter mouse constraint for grab; page pieces then bounce off planets. Keep the jelly stretch and raw WebGL2 rendering. |

### Home: portrait particles (`src/features/portrait`)

| Replace | With |
|---|---|
| `simulation.ts` `PortraitSim` integration in `step`, `setLedge` | `stage.particles(capacity, opts)` on the `particle` layer, with the blurb as a static `stage.element`, so particles pile on the blurb and on fallen page pieces. Keep `fling`, `gust`, `puff` and the piles' look as calls into the field. |
| `controller.ts` `frame` rAF and `measure` | `stage.onFrame` and `ElementBody.measure()`. |

### Home: High five button and card

The button has no physics; `fling` goes through the portrait bus, so it ports with the portrait. Give the button a static `stage.element` on the `button` layer so pieces land on it. The card is the collapse card above.
