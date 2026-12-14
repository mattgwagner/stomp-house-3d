# Stomp House 3D

A 3D remake of Chapter 1 of [Stomp House](https://github.com/mattgwagner/stomp-house), the two-player co-op spooky platformer. Pick a hero, jump on baddies, bonk boxes, hide from the fog face in the Hallways, and stomp the Landlord's hat in the Attic. Play alone or with a friend on one keyboard.

Live: https://stomp-house-3d.mattgwagner.workers.dev

## Run it

- `npm start` serves it on http://localhost:4873. It has to be served: the page loads ES modules, so opening the file directly doesn't work.
- `npm run check` runs the three gates (see Tests). Node only; the browser gate borrows Playwright from a sibling checkout and uses `/usr/bin/chromium` with SwiftShader (`CHROMIUM` overrides the path).
- Deploy: `npx -y wrangler@4 deploy`, then compare `public/core.js` and `public/game.js` with the live copies.

## Controls

| | Player 1 | Player 2 |
|---|---|---|
| Move | `W` `A` `S` `D` | arrow keys |
| Jump | `Space` | `Enter` (or right `Shift`) |
| Throw light | `F` | `/` |

Playing alone, either set works. Gamepads work too (stick or d-pad, A to jump, X to throw). `Esc` or `P` pauses. Hide by walking into a closet; walk out or jump to leave it.

## The rooms

1. **The Front Yard**: pits, hedges, `?` boxes, pumpkins and bats, up to the front door.
2. **The Hallways**: numbered doors along both walls. When the lights flicker, a fog face rushes down the hall: get into a closet. Tinker the robot frog watches from his booth.
3. **The Basement**: dark. Heroes carry a small light; a lantern (from the purple boxes) lights much more and lets you throw glowballs.
4. **The Attic**: the Landlord. He floats out of reach and drops dust bunnies, then swoops down low: jump on his hat. Three stomps (or glowballs, one point each) and the exit opens.

Each hero has three hearts. A lantern takes one hit for you. A pit costs a heart and puts you back where you last stood. With two players, someone out of hearts floats in a bubble until they press jump to pop out; alone, you start again at the last lamp post. Lamp posts are checkpoints and top your hearts back up.

## How it's built

Three files in `public/`, plus a vendored three.js. No image or audio files: textures are drawn on canvases and sound is a WebAudio synth.

- `core.js`: the rules, with no DOM. Room layouts (each room is a list of boxes plus baddies, candy, closets and a main route), the physics (axis-separated box collision, one-way ledges, coyote time and a jump buffer), stomping, hearts, the fog face, the Landlord, and the shared camera window. Units are tiles; `x` runs across a room, `z` runs forward, `y` is up. Randomness comes from a seeded generator, so a seed replays exactly.
- `game.js`: three.js models built from primitives to match the 2D drawings, the rooms on screen, blob shadows under everything that moves, the follow camera, the HUD and screens, keyboard and gamepad input, saves and sound.
- `index.html`: markup and CSS. Sizes are in `rem` and the root font size follows the window.
- `three.min.js`: three.js 0.186.1, minified. MIT, licence in `three.LICENSE`.

### The camera and the shared window

The camera sits above and behind the players, aims at the middle of everyone still playing, and pulls back as they spread out. Nobody can walk more than `SPAN` (13 tiles) ahead of or behind their friend. A jump that took off inside that window always finishes, so the window never drops anyone into a pit; a jump from the edge goes straight up.

### Stomping in 3D

Every hero, baddie and item casts a round shadow straight down onto whatever is under it, so you can see where you'll land. A stomp counts when you're falling, your feet were at or above the baddie's top a moment ago (with 0.4 of slack), and you're within the two radii plus 0.25 sideways. Touching a baddie hurts only inside a smaller radius.

### Input

Key presses are latched until the next simulation step (`HIT` in `game.js`), so a tap between two 120 Hz steps still jumps.

## Tests

- `node e2e/core.mjs` (no browser, under a second): pits are narrower than a running jump, every box can be walked under and bonked, crates can be jumped onto, candy is in reach, a closet is never far away in the Hallways; walking, jumping and a one-tick tap; stomps, hits, the lantern, bats; bubbles, pits, checkpoints; `?`, lantern and brick boxes and glowballs; hiding from the fog face; the shared window; the Landlord; determinism.
- `node e2e/bot.mjs` (no browser, a couple of seconds): the real gate. A sim-stepped runner follows each room's route, jumping at pits, walls and steps it sees ahead, and must finish every room with one player and with two (player 2 standing still for the first 6 s, so the window has to hold player 1). Baddies can't hurt it, but pits and the fog face can, so it must clear every pit and hide whenever the lights flicker (also checked with a slow walker on three seeds). In the Attic it has to beat the Landlord by jumping on him when he swoops, then walk out.
- `node e2e/play.mjs` (a couple of minutes on SwiftShader): clicks and keys through the whole chapter with two players at 1920×1080 (title, hero picker, doors, walking and tapping jump on both halves of the keyboard, a stomp, hiding in closets while the fog face goes by, the lantern and a glowball, the Landlord, the win screen, the save, pause, a bubble), then the start at 1366×768. Fails on any console error or any control outside the window. Screenshots go to `shots/`.

## Licence

MIT. See `LICENSE`.
