# Sisyphus

Open [index.html](index.html) in a browser with WebGL 2. The entire game is inside the file. No installation or internet connection is needed to play.

On a phone or tablet, hold the device sideways. If the screen stays in portrait, the game rotates 90° clockwise. Hold the letters on either side of the wheat field to play. You can press several at once. On desktop, use the keyboard.

## Take a step

| Action | Left | Right |
| --- | --- | --- |
| Raise a knee, then release to plant | Q | P |
| Extend a planted leg through the toes | W | O |
| Hold to grip the rock, release to lower the hand | E | I |

Hold **Q** for about a third of a second. Release and let the left heel settle. Hold **E** to grip low, then press **W** to drive. Release both and repeat on the right with **P**, then **I + O**. A held leg gives one stroke. If you hold raise and extend together, the knee stays up until you release raise.

**At least one hand must grip for a leg drive to move the rock.** Either hand works with either leg. Each palm rides up with the turning stone and loses leverage as the arm straightens. Release the grip and let the hand drop before gripping again. At full reach, the high hand has to let go for the rock to roll farther.

Hold **E + I** for a stronger, straighter push. With both legs driving evenly, **E** alone steers the rock a little right and shifts your weight left. **I** does the reverse.

Plant both feet and settle to rest. On one foot, you have about a third of a second before the wobble builds. A level stance tips toward the raised knee after about three seconds, taking the stone with it. Plant the foot or grip low on the supporting side (**Q + I** or **P + E**). Gripping on the other side makes the tip worse.

The stone rolls back when gravity overcomes your footing. A folded knee high on the hill can give way even with one foot planted. Get your feet down early enough to brake the stone or it will roll over you. Switching windows pauses the simulation. Press a key or touch a control after returning.

## Build and check

With a recent Node.js release that supports TypeScript type stripping, run `npm ci`, then `npm run check`, `npm test` and `npm run build`. The build replaces the standalone HTML. For a loopback preview, `npm run serve` serves the game and its [social preview image](assets/sisyphus.jpg) on port 4173. The build uses the domain in `CNAME` for social links. The JPEG is only needed for link previews.

- [Simulation](src/sim.ts) runs at 120 fixed steps per second. The default 55.5 m playtest climb takes about 3 minutes with practiced steps. To restore the 175 m course, change the constructor default to `FULL_LENGTH` and rebuild. Both courses gradually steepen from 14 to 27 degrees. Leg leverage, [palm contacts](src/grip.ts), tipping and grip use a reduced physical model. Joint positions follow the resulting contact state. This approximates balance and rolling without a full rigid-body solver.
- [Figure](src/figure.ts) builds a textured relief mesh and a skeleton. [Landscape](src/land.ts) handles the rotating stone, path, banks, wheat and fixed outcrops. [View](src/view.ts) keeps the camera behind Sisyphus. After a [fall](src/fall.ts) or the [summit kick](src/summit.ts), the rolling stone fills the frame. The [fade](src/restart.ts) reveals him prone at the start, where he [pushes himself back up](src/recovery.ts).
- [Input](src/main.ts) handles simultaneous keys, touches and focus. The [mobile layout](src/game.css) rotates the scene and controls together. [Audio](src/audio.ts) synthesizes the sounds after the first press.
- [Tests](test/climb.test.ts) replay complete climbs and check balance, grip, slips, falls, held keys, resets, side reactions, timing and rest. Scripted timings are a calibration target. Individual players will vary.
- [Art direction](docs/aesthetic-direction.md), [decision log](docs/decisions.md), [original implementation plan](docs/implementation-plan.md), [art prompts](docs/art-prompts.md) and [nine-pose study](art/poses.png) preserve the design history.

The build includes the Three.js MIT license and the SIL Open Font License for Cinzel. Reference scans, photographs, studies and test controls stay out of the game.

For the optional browser smoke test, install a Playwright browser with `npx playwright install chromium` and run `npm run browser`. Pass `-- webkit` or `-- firefox` to select another installed engine. To try the ending directly, run `node build.mjs --summit` followed by `node serve.mjs --summit`. Open [the last push](http://127.0.0.1:4174/) and hold E + W briefly. Reload to try a different stance. The ordinary build still starts at the bottom.

To inspect individual frames locally, run `node build.mjs --preview`, open the resulting preview file, and call `show('summit', 3.5)` in its console. The standalone game excludes this harness.

After building the preview, run `node test/poses.mjs` to check hand contact and reach and regenerate the [in-game sprite sheet](art/in-game-poses.png). Run `node test/wheat.mjs` to compare both banks across five poses, check wind movement and track the light on the same patch of wheat as the player advances.

[Opening frame](docs/screenshots/opening.png) · [Full press](docs/screenshots/full-press.png) · [Wheat close-up](docs/screenshots/wheat.png) · [Summit reveal](docs/screenshots/summit.png)
