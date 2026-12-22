# Ember pencil

A local alternative art set. Nothing in this folder is loaded by the current game. The master PNGs use straight alpha except for the opaque path. Preview backgrounds and the relative scale of the characters are for review only.

[Climb](previews/climb.png) · [Six stances](previews/poses-preview.png) · [Independent controls](previews/mixed-preview.png) · [Kick](previews/kick-preview.png) · [Rock contact](previews/contact-preview.png)

## Sisyphus

The [full sheet](sisyphus.png) contains 30 frames of 640 × 1216 pixels. Count from the upper left, with no gutters. In this rear view, screen left is his left. The right foot supports the three raised-knee poses. The leg layer also includes the opposite step.

| Index | Arm column | Leg row | Ground Y |
| --- | --- | --- | --- |
| 0 | Elbows down beside waist | Full toe extension | 1195 |
| 1 | Hands near the top of the head | Heels just lifted | 1163 |
| 2 | Elbows square, 90° | Feet flat | 1149 |
| 3 | Elbows open, about 135° | Low step, about 135° | 1149 |
| 4 | Maximum reach | High step, about 90° | 1149 |
| 5 | — | Deepest step, about 75° | 1149 |

Use the ground values to pin the supporting foot, or align the belt at (320, 664) when driving motion from a skeleton. The angles describe the intended inside angle at the joint. Foreshortening makes them approximate in the rear view. A 75° inside knee angle is 105° of flexion, near the upper end reported for stair ascent in [a study of step height and knee flexion](https://www.sciencedirect.com/science/article/pii/S0031940609000522). A 70° shin-to-foot angle implies about 20° of dorsiflexion. That is a pronounced ankle bend compared with [adult reference values](https://archive.cdc.gov/www_cdc_gov/ncbddd/jointrom/index_1704899060.html). The last illustration uses a lifted foot and a little outward knee travel.

For the six controls, select a row for the left limb and a column for the right limb in each independent sheet. Draw the lower frame first. Place the upper frame over it. The overlap at the belt is intentional.

| Sheet | Grid | Cell | Draw offset |
| --- | --- | --- | --- |
| [Independent legs](sprites/legs-independent.png) | 6 × 6 | 320 × 552 | 160, 664 |
| [Independent arms](sprites/arms-independent.png) | 5 × 5 | 640 × 680 | 0, 0 |
| [Paired legs and mirrored lifts](sprites/legs.png) | 3 × 3 | 640 × 552 | 0, 664 |
| [Paired arms](sprites/arms.png) | 5 × 1 | 640 × 680 | 0, 0 |

The independent sheets combine drawn halves. The opposite knee lifts are mirrored. The pose indices are independent of which combinations the simulation permits. Use the smaller sheets when the 7296-pixel full sheet exceeds a texture limit.

## Hades

The [five-frame strip](hades-kick.png) has 768 × 1152 cells in one row. His anatomical left boot starts on the viewer’s right. The other boot stays planted. Use the [seated master](hades.png), [hook](hades-hook.png), or [push](hades-kick-left.png) for a 1024 × 1536 still. The [close-up](boot.png) is a separate insert.

| Frame | Action | Toe guide in frame pixels |
| --- | --- | --- |
| 0 | Seated | — |
| 1 | Reach to the right side of the rock | 531, 1004 |
| 2 | Turn the toe inward and catch the lower-right edge | 322, 991 |
| 3 | Push left and a little up | 137, 976 |
| 4 | Follow through after release | 54, 786 |

The [frame map](atlas.json) includes suggested timings, screen-space direction and toe guides. Align the [rock](stone.png) on its lower-right contour, carry it with the toe through frame 3, then let it roll away independently. Frame 4 shows a higher foot after the rock has separated. The [path](path.png) is a perspective background, with the uphill direction toward the top of the image.

## Rebuild

Run `node pack.mjs` and `node verify.mjs` from this folder with the project’s installed Sharp dependency. The packer registers and combines the supplied drawings. Verification checks the frame edges, silhouettes, waist continuity and fixed portrait. The [prompt set](sources/prompts.md) records the built-in ImageGen generations. The game’s existing mesh and terrain renderer would need their own integration.
