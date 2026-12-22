# Sisyphus · Decision log

**Design session of December 21, 2026.** “Confirmed” records the brief and the answers given during planning. “Proposed” identifies choices to test. An open entry still needs a decision. When a choice changes, append a dated entry referencing the earlier ID so the reason survives.

## Confirmed in the brief

| ID | Decision | What this means for the game |
| --- | --- | --- |
| D01 | A static browser game on a single page. Keep the project local. | Open at the foot of the mountain, ready to play. No server dependency, menus or additional pages. |
| D02 | No scores, progress indicators, minimap or player-facing metrics of any kind. | The hill, the moving rock and the body communicate everything. The two planted tablets carry the instructions. |
| D03 | Use Q/P to raise the left/right leg, W/O to extend it and E/I to extend the corresponding arm. | A lifted leg bears no weight. Release to plant flat. Drive through the leg, finish on the toes. Released arms fold gradually while the palms stay on the rock. |
| D04 | Legs supply most of the drive. Forces act off center. | A left leg drive pushes the body a little right. A right arm push sends the rock barely left and loads the body in the opposite direction. Good rhythm uses leverage. |
| D05 | Balance depends on weight transfer, posture and contact. | A high, bent supporting leg is risky. A small slip costs a foot or two. A fall loses the whole climb. The physics should remain continuous even when the pose is awkward. |
| D06 | Rear full-body view, heels low, rock meeting the top of the frame. | No sky until the crest. Keep both hands and the working feet readable. Show dirt, grass and loose rocks to the sides. |
| D07 | Rugged muscular Sisyphus, gray-streaked dark curls, battered white tunic and waist cord. | The arms, neck and legs must show the load. Keep the boulder roughly spherical and visibly rough. |
| D08 | Hades is seated on obsidian, crowned with jewels, with Cerberus at his right foot. | His small kick sends the stone screen left and reveals him against black starless sky. Follow the rock all the way down. Sisyphus throws himself after it, rolls, rises and starts over. |

## Confirmed in conversation

| ID | Decision | Design consequence |
| --- | --- | --- |
| D09 | A practiced, uninterrupted climb takes **8–10 minutes**. | Calibrate against clean human runs. Rest, the summit sequence and ordinary falls are outside that target. |
| D10 | A balanced stance can rest indefinitely. An unsafe stance can still slip when all keys are released. | Verify a sustainable stance throughout the hill. A key release alone cannot cancel momentum. |
| D11 | Use a hand-drawn look with 3D movement and pencil shading. | Study the [underworld spread](references/daulaires-underworld.png) for form and the [color drawing](references/colored-pencil.png) for richer layered pigment. Keep marks attached to moving surfaces. |
| D12 | During an ordinary fall, keep the camera on Sisyphus as the rock escapes. | The complete mountain descent is reserved for reaching Hades. |
| D13 | Sound consists only of exertion, stone, dirt, cloth and wind. | No soundtrack, spoken instruction, synthetic failure cue or musical help with rhythm. |
| D14 | The hill gradually steepens the whole way. | Increase the grade continuously. Preserve the possibility of resting through good posture even at the hardest point. |
| D15 | Show a wobble and allow one deliberate correction. | Make the direction of danger legible before the slip or fall. Tune the interval with players. |
| D16 | Raise overrides extension on the same leg. | Hold both to stay tucked. Release raise to plant. A still-held extension can drive only once the sole is down. |

## Proposed for the first prototype

| ID | Proposal | How to decide |
| --- | --- | --- |
| P01 | Use TypeScript, Three.js, a constrained body model and a rolling sphere. Bundle everything into one offline HTML file. | Keep this approach if the step feels physical, the hands stay credible and the file opens offline. |
| P02 | Begin with a half-second recovery window, fixed simulation steps and a camera that follows without rolling with the body. | Watch unfamiliar players respond to a wobble. Adjust the warning pose first if they lean the wrong way. |
| P03 | After an ordinary fall, cut from a hand in the dirt back to the same hand at the base. | Check that the player understands the loss and can get back to playing quickly. |
| P04 | Use the palette, one-shoulder tunic cut and summit shot timing in the art direction. | Review stills and a moving pencil test before producing the full hill. |

## Superseded proposal

**O01 · Camus Easter egg.** The brief asks for Albert Camus’s face on Hades. The tentative carved book was retired when the user supplied portraits. See D19 below.

## December 21, 2026 · Art review and first build

| ID | Decision | Resolution |
| --- | --- | --- |
| D17 | The sides of the path are golden winter wheat with no green. The stones are dark rock. | Supersedes the vegetation in D06. Use dark basalt tablets, pale lettering and gold key pairs. |
| D18 | Lift the knee forward with a relaxed calf and nearly level sole. Drive straight up the path. Each movement needs a midpoint. | [Nine-pose study](../art/poses.png). Arms pass through a 90-degree bend in a military press. Heel rise belongs to the final phase of the grounded drive. |
| D19 | The user supplied [two](references/camus-0.png) [portraits](references/camus-1.png) of Camus for Hades. | Resolves O01. Draw the face, cigarette and raised collar with the same rough pencil texture as the overcoat. Darken skin and hands. |
| D20 | Seat him carelessly with gaunt wrists over the armrests, a hanging leather whip and a military boot. Remove the dog for now. | Supersedes the Cerberus detail in D08. A [boot close-up](../art/boot.png) marks the nudge. |
| D21 | Black obsidian throne, black metal crown with red gems, gray and black coat. No purple. | [Final Hades artwork](../art/hades.png). Maintain just enough edge light to read against the void. |
| D22 | Keep the stronger handmade hatching of the overcoat throughout Sisyphus’s poses. | [Playable figure](../art/hero.png). The renderer skins the illustrated body around independent arm and leg joints. |

**Build choices.** P01 is implemented as a local TypeScript and Three.js build. For P02 the recovery window depends on momentum and remaining support. P03 uses a brief fade from the grounded figure to the same posture at the foot of the hill. P04 now follows D17–D22. The first two timed replays took 8m26s and 9m25s. Human timing and difficulty still need playtesting.

## December 22, 2026 · Climbing view

| ID | Decision | Resolution |
| --- | --- | --- |
| D23 | A heel lifting or a shoulder dipping must leave the wheat in place. | Frame the longest stride once. Keep the climb camera centered on the path. [Check both banks](../test/wheat.mjs) at equal distance and wind time. |
| D24 | Keep the rounded shoulder caps and distinct forearm muscles of the revised [drawing](../art/poses.png). | Refines D18 and D22. Measure the press from the shoulder. In the [rendered poses](../art/in-game-poses.png), the fingertips rise about 15% of body height above the curls at full extension. |
| D25 | All five fingers stay together on each open hand as the stone turns. | The thumb follows the wrist through the entire movement. Sample the rotating stone under each palm and fingertip and shade the contact on the stone. [Full press](screenshots/full-press.png) |
| D26 | Blend the upright wheat into the straw on the ground. | Refines D17. Stagger shorter plants beside the path, feather the roots between stalks and overlap the painted ground at its repeat. [Wheat close-up](screenshots/wheat.png) |
| D27 | Remove the sharp outline from the rolling boulder. | Let the pencil texture meet the background at the edge of the stone. [Full press](screenshots/full-press.png) |
| D28 | Set both instruction stones into the dirt. | Bury the lowest edge, shade the soil where each stone touches it and scatter chips against the corners. [Opening view](screenshots/opening.png) |
| D29 | Label the last control “E/I – Extend Arms”. | Matches the wording of the leg controls and clarifies D03. [Right tablet](screenshots/opening.png) |

## December 22, 2026 · Summit

| ID | Decision | Resolution |
| --- | --- | --- |
| D30 | Keep the two kicks in a continuous shot. | Supersedes the close-up in D20 and the descent in D08. The jackboot dislodges the rock from the lower right. The palms take the impulse and foot support changes the reaction. Keep all six controls active through the [two-second reveal](screenshots/summit.png). |
| D31 | Use a single flight so Sisyphus’s posture reads throughout the descent. | Replaces the voluntary tumble in D08. The second kick sends him over the waiting rock. He lands prone, pauses and pushes up through his knees. [Timing and balance tests](../test/climb.test.ts) |

## December 22, 2026 · Balance and rollback

| ID | Decision | Resolution |
| --- | --- | --- |
| D32 | Give a step a short grace period, then build a wobble and tip toward the lifted knee. | Refines D04, D05 and D15. A press above the loaded sole counters its off-center push. A neutral one-foot hold lasts about three seconds. The stone follows the fall, with [four drawings](../art/fall.png) replacing the rotated stance. |
| D33 | Roll the stone downhill whenever the stance cannot support it. | Refines D10 and replaces P02's fixed recovery window. Slope, leverage, sole contact and slipping determine acceleration. A new plant must brake the stone before it overtakes the player. [Recovery and run-over tests](../test/climb.test.ts) |
| D34 | Let the approaching rock cover the whole frame before fading to black. | Supersedes D30 and D31. Keep the camera behind Sisyphus. A single kick from Hades sends the stone left before it rolls back across the frame. Every loss fades in on the same [prone recovery](../src/recovery.ts) at the start. |

## December 22, 2026 · Hands on the stone

| ID | Decision | Resolution |
| --- | --- | --- |
| D35 | Give the fingers a slight curl through the whole press. | Refines D25. The straight fingers looked flat beside the forearms. Model the bend in each finger, fit the wrists to the stone and let the knuckles catch the light. [One arm extended](screenshots/hands.png) |
| D36 | Carry the forearm's color and pencil marks across the wrist. | Refines D35. Fine marks in the separate hand drawing disappeared at game size. Use the [figure's](../art/hero.png) hatching over the curved hands, soften the extra lighting and blend into the original wrist shading. [Resting grip](screenshots/resting-grip.png) |

## December 22, 2026 · Light on the wheat

| ID | Decision | Resolution |
| --- | --- | --- |
| D37 | Keep the light on each patch of wheat steady through a stride. | Refines D23 and D26. Anchor the light to the hill and soften the moving rock shadow at the dirt’s edge. Wind still moves the heads. [Track one patch through a climb](../test/bank-light.ts) and [compare the banks across poses](../test/wheat.mjs). |

## December 22, 2026 · Grip and leg drive

| ID | Decision | Resolution |
| --- | --- | --- |
| D38 | Label E/I “Grip Rock” and hold each palm on one patch of stone. | Replaces the arm controls in D03 and D29 and the press in D18 and D24. The [wrist and fingers](../src/grip.ts) roll with the stone until release. The elbow opens to follow the wrist. Let go to lower that hand. |
| D39 | Only a planted leg driving through a grip adds uphill motion. | Refines D04 and D32. Lower hands have more leverage. A one-handed push steers the stone inward from that palm and loads the body in the opposite direction. [Drive and balance tests](../test/climb.test.ts) cover both sides. |

## How to continue this log

For each subsequent decision, add the date, a new ID, what changed, why, and which prior entry it replaces if any. Link the playtest, sketch or user answer that settled it. Update the affected design or implementation section in the same change.
