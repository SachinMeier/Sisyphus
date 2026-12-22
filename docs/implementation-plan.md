# Sisyphus · Implementation plan

**The first playable build is complete.** The [README](../README.md) describes how to play and which parts of this plan are approximations. The original design target follows.

**Prove one uphill step before building the mountain.** The first playable should let someone lift a foot, put it down, transfer weight, push, nearly lose the rock and recover. If a player can tell why the second attempt went better, extend that small piece of hill into the full game.

The [decision log](decisions.md) separates the agreed design from the engineering proposals below. The [art direction](aesthetic-direction.md) describes the framing, sound cues and shots.

## What ships

One self-contained HTML file for a desktop browser and a physical keyboard. Open the file locally and the first frame is playable. No backend, network request, sign-in, other page, settings panel, score, distance, map, timer or persistent record. The game always returns to the same opening pose.

**Proposed tools.** Write the simulation in TypeScript as a small library that runs without a screen. Use Three.js for the camera, rigged mesh and colored-pencil materials. A local build step packs a classic script, styles, mesh data, textures and sound into the HTML. Decode bundled data in memory. Keep editable art and the two supplied reference scans outside the output. Development can use a local server. Double-clicking the finished file with the network off is a release test.

A constrained body model gives direct control over what each key does. Solve the pelvis, torso, limbs, contact points and rolling sphere first. Fit the drawn body to that solution using a skeleton and joint limits. Reserve authored motion for getting up and the two cutscenes. Avoid building a full-body ragdoll before the uphill step feels right.

## 1 · Define the contract for every key

Left and right mean Sisyphus’s own sides, matching the rear camera. Sample held keys every simulation step. Record transitions so a short tap between drawn frames still registers. Ignore automatic key repeats. Never hijack browser shortcuts.

| Left | Right | While held | On release |
| --- | --- | --- | --- |
| Q | P | Unload this foot. Lift the knee uphill and keep the sole nearly parallel to the slope. The supporting foot and palms must now carry the load. | Lower the foot at its current uphill reach. Begin bearing weight only when the sole meets the hill. |
| W | O | If grounded, extend through hip and knee, then lift the heel onto the ball of the foot. Stop at the joint limit. | Let the heel settle and the leg yield under load. Keep the planted contact anchored unless it slips or lifts. |
| E | I | Grip the rock at the current hand position. The palm rises as the rock rolls uphill. | Release immediately and let the hand drop toward its strongest position. |

**Raise wins on the same leg.** Q + W stays tucked. Release Q while holding W and the left foot lands flat before extension begins. Releasing W while Q stays down has no effect. Mirror this with P + O. A held extension has one finite stroke. It cannot pump the body uphill forever.

**One useful rehearsal.** Start with both soles down. Raise Q while the right leg carries the weight. Release Q and wait for the left sole to settle. Grip low with E and drive through W. Release both as the hand rises. Transfer weight onto the left leg before lifting P. Mirror the sequence with I and O. Try gripping with both hands for a straighter push.

**The counterexample from the brief.** Plant the left foot high with the knee still bent, then immediately lift the right foot. The left leg now has to support the entire load from a weak angle. The pelvis should drift and a warning should be visible. Putting the right foot back down or making a timely counterpush can save it. A broad, low stance should feel different from this one.

## 2 · Make rhythm emerge from contact

Use meters, seconds and kilograms internally. Advance at a fixed step, initially 1/120 second, and interpolate the drawing between steps. Keep the step rate, hill profile, body dimensions, force limits, friction and recovery timing together in one tuning file. Test the same input recording at different drawing rates.

1. **Read the slope.** Represent the climb by distance along the path, sideways displacement and height above the local surface. Derive the uphill tangent, cross-slope axis and surface normal at each contact. Start with a continuously increasing slope angle along the playable length. Integrate the path from that angle so the drawn ground and gravity agree. The summit staging area begins beyond the playable crest.
2. **Place the feet.** Hold planted soles at world points. A raised foot moves uphill within anatomical reach, with no support. On release, find ground beneath its current reach. Start with a flat sole, then pivot around the toes late in extension. A loaded left leg drives uphill and a little right. Mirror the right. Cap sideways grip by available traction.
3. **Solve the body.** Track pelvis and torso position, lean and velocity. Estimate the center of mass from the trunk and limb segments. Use the grounded feet, joint angles, lever arms and available muscle force to work out the load each leg can carry. A high, deeply bent leg can offer less useful support. Both feet in the air remove leg drive entirely.
4. **Couple the palms and stone.** Store each held wrist and its orientation in the rotating stone’s frame. Only a grounded leg working through a grip can add uphill motion. Let the load fall as each palm rises. Resolve the sideways component from the contact position and apply the opposite reaction to the body. A right-hand grip steers the rock left during a drive. A low grip on the supporting side helps balance on one foot.
5. **Roll under load.** Use a spherical collision surface with shallow visual chips. Resolve gravity down the slope, ground reaction, rolling resistance and friction. Update angular motion from contact torques and enforce rolling where grip permits. Let the stone slip where grip fails. A seam on the rock should turn through one revolution in roughly one circumference of travel during straight, clean rolling.
6. **Show the result.** Solve knees and elbows toward the contact points, constrain reach, then place shoulder blades, wrists, toes, tunic and head. A missed reach releases contact instead of stretching a limb. Feed foot loads, actual slip, angular speed and breathing into the drawing and sound. No hidden rhythm score or timed speed boost.

### A rest that still obeys the hill

When all six keys are up, allow the elbows and heels to settle. Check that the body and stone are nearly still, the feet have enough grip, and a stable stance can balance gravity and torque. If so, hold the settled contacts at zero velocity while breathing continues. Recheck on input or a change of support. A moving stone or an unsafe lean must finish resolving before rest is possible. Releasing all keys in danger is never an instant brake.

Calibrate the steepest playable section first for this constraint. A player must be able to reach a sustainable two-footed brace even there. If the final slope demands more holding force than the posture permits, lower the maximum angle or increase passive bracing capacity. Preserve the need for leg work to advance.

### Balance and consequences

Use the position and outward speed of the center of mass relative to the loaded soles, plus the overturning effect of the stone at the hands. Estimate how far the body will tip during a corrective step. Compare the required recovery effort with available grip, joint leverage and arm reach. A narrow toe contact is less stable than a flat sole. Tune from recorded successes and failures.

| State | Enter when | Resolve by |
| --- | --- | --- |
| Steady | The stance can carry the current load. | Continue the stroke or settle into rest. |
| Wobble | The predicted weight shift threatens the viable stance. | Show the hip and shoulder cue immediately. Start with about half a second for one deliberate correction and adjust by playtest. Return to steady after a clear recovery. |
| Slip | The player misses the correction but still has reachable support. | Let a sole skid about 0.3–0.6 m downhill, disturb dirt and catch the load. Allow corrective input throughout. |
| Fall | Support is lost beyond recovery and the hands can no longer contain the stone. | Release the stone, take over the camera and run the ordinary fall sequence. |

Use separate thresholds for entering and clearing a wobble so the cue does not chatter. A worsening wobble can become a fall. A small slip should usually spare the run. No dice rolls, accumulating strikes or input-combo checks.

## 3 · Build the hill and the return

**Calibrate distance after measuring speed.** On a short test track, record practiced, clean travel at several grades. For each stretch divide its length by the measured speed at that grade, then add the times. Scale the total length toward nine minutes. Confirm eight to ten minutes over several complete, practiced climbs, excluding rest and cutscenes. Change hill length before disturbing a good stride. Keep the grade increasing smoothly throughout.

Use a broad continuous hillside with shallow banks, golden winter wheat, stones and distinctive outcrops on either side. Small decorations do not trip the player. Let sideways errors matter through balance and the ability to reach the rock. Avoid invisible side walls, automatic recentering forces and surprise obstacles. Follow lateral movement with the camera. Give each outcrop a persistent location so it reappears in reverse on the way down.

| Transition | Direction and handoff |
| --- | --- |
| Open → climb | Start in the settled pose between the two tablets. The first relevant key works immediately and attempts to enable audio. A silent browser remains playable. |
| Climb → ordinary fall | Once the loss is irreversible, keep the camera on Sisyphus. The boulder rolls past and continues downhill out of shot. Compress the remaining return with a cut on his hand in the dirt. Reset at the base. |
| Climb → summit | Trigger once when the stone clears the crest under control. A loose rock crossing alone cannot earn the reveal. Hades nudges it screen left. Hold for the obsidian throne, black crown and red gems. |
| Summit → second kick → landing | Carry the shove through the palms into the balance model. Keep control through the two-second reveal, then follow Sisyphus in a single flight to a prone landing. Return to the opening stance as he pushes himself up. |
| Either return → climb | Restore contacts, stone transform, camera, resting pose and tablets. Clear old forces, dust and sounds. Require previously held keys to come up before counting them again. No new screen. |

Freeze the simulation, cutscene clock and sound on lost focus or a hidden tab. Clear the held-key set and discard elapsed background time. On return, hold the existing picture until a fresh game key resumes play. During a cinematic, resume the shot on focus and keep movement input disabled until the handoff.

## 4 · Build in playable stages

| Stage | Deliverable | Test before moving on |
| --- | --- | --- |
| A · First step | A short plain slope, marked sphere, jointed mannequin, rear camera and all six keys. Local test view can show force arrows and foot loads. | Lift, plant and drive on both sides. Hold a single key to its limit. Verify opposite lateral reactions and a stronger leg drive. Check actual multi-key combinations on a laptop keyboard. |
| B · A recoverable mistake | Adjustable grade, weight transfer, passive rest, wobble, slip, fall and a fast return to the tablets. | Reproduce the high-foot example. Save it with a deliberate correction, then miss it. Rest near the base and crest with no drift. Confirm that releasing keys mid-fall cannot rescue it. |
| C · A finished stretch | One short section with the final body proportions, pencil rendering, tablet lettering, visible contact cues and synchronized sound. Rough out the throne reveal in the same camera. | Review the four frames in the art direction. With sound muted, a new player can tell which leg is bearing weight. With eyes on the hands, the stone still reads as heavy. |
| D · The entire cycle | Gradually steepening full hill, both directed returns, Hades, Cerberus, repeated play and sound transitions. | Time clean ascents. Force falls near the bottom, middle and crest. Watch the full summit loop twice. Confirm the boot nudges the rock left and the original shot returns without a jump. |
| E · Offline delivery | Single local HTML, bundled assets and licenses, all developer views stripped out. | Open from disk offline in Safari, Chrome and Firefox. Resize, switch tabs, hold keys through resets and repeat climbs. Verify no network requests, missing assets, stuck input, visible counters or cumulative slowdown. |

### Repeatable checks

- Replay identical key transitions at 30, 60 and 120 drawn frames per second. Compare positions, rotation, contacts and state transitions within a small numeric tolerance.
- Mirror left and right inputs on symmetric ground. Forward travel should match and lateral displacement should reverse. Test both orders of raise plus extend and both release orders.
- Run settled braces for ten simulated minutes at low, middle and maximum grade. Confirm no creeping, repeated sound triggers or false warnings. Test a moving, poorly supported release separately.
- Compare a coordinated sequence to a scrambled one with the same key-down durations. Inspect where force is wasted. A synchronized stroke should earn distance by working against the ground.
- Have a new player approach the two tablets with no verbal instructions. Watch for a first intentional step, an understood mistake and a successful recovery. Ask which foot slipped. Tune the pose and feedback before adding words.
- Use local development controls to jump to difficult grades and cinematic handoffs. Remove these controls and all measurement displays from the delivered build.

### Implementation references

[MDN on local file origins](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy) explains the reason for embedding the assets. [Keyboard event codes](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code) describe physical key positions. Start with the labeled QWERTY layout and check the actual letters against the tablets on other layouts. [Page visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) and [audio autoplay](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay) inform focus and sound handling. The proposed rendering tests use [skinned meshes](https://threejs.org/docs/pages/SkinnedMesh.html) and [shader materials](https://threejs.org/docs/pages/ShaderMaterial.html).
