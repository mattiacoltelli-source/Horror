# Cinematic warehouse escape

The corridor owns movement and camera framing. The player only presses five compact buttons: duck, jump, right, left, jump. Touch drags and movement axes cannot steer the shot or complete a cue. The rig shows the steel release, slides under it, frames the jump gap and cosmic void, turns toward the failing roof joints, follows the two dashes and settles forward after the last leap. Normal controls return after success or cancellation. The signal dot and normal touch tutorial hide while the director owns the view.

## Pace and input

The architecture keeps its authored age and release marks, so fractures, dust, supports and impacts remain synchronized. Non-QTE stages play at 3.2 times that authored rate; the warning, revelation and landing use 2.2 times. Monotone cubic travel uses each full stage, carrying matching velocity across natural boundaries instead of arriving early and waiting. Action stages keep their small safe approach distance. Exact endpoint sampling carries unused frame time into the next stage. Slides stay crouched until clear of the beam; quartic jumps reach zero vertical velocity at takeoff and landing. The lateral dodge spans .76 authored seconds and retains the original obstacle clearance.

Button time is separate: each cue provides **3 seconds plus 0.2 seconds of grace**, unscaled by the sprint rate. Any correct tap within that window works; no precision timing is required. Pausing/backgrounding stops both gameplay and input. A miss now causes a terminal fall, replacing the former local rewind and assistance. With half-second responses the deterministic tests measure about 14.93–15.13 seconds at 15/30/60/120 Hz, versus about 36 seconds in the prior release. Waiting longer on the generous prompts extends the sequence. These are logic timings, not FPS measurements.

Camera targets are actual architecture and prepared effects. Quaternion interpolation limits sudden turns; smaller banking and a 5 mm running motion complement the slide/jumps. A stable 76-degree lens removes repeated cue/slide zooms; the observed unit-fixture peak angular speed falls from 3.00 to 2.02 rad/s. Reduced motion removes added roll, running bob and FOV modulation and uses gentler turns. The view moves off the walkway to reveal the void rather than centring only its floor texture, then reaches the roof before the next release.

## Falling ending and room restart

A missed cue starts a controlled 6.8-second fall: the player loses footing, leaves the walkway, sees the broken corridor recede overhead, then faces the cosmic panorama. The existing universe sphere follows the falling viewpoint vertically, preserving the exact same texture/orientation without another sky or scene. The far plane expands only for this shot; room fog eases away. Once distant, small warehouse props retire from rendering while the architectural silhouette remains.

The sequence calls the existing ending UI once with “Non c’è un fondo. La caduta continua.” and a **SCEGLI STANZA** button. That button reloads the existing room menu with the warehouse selected. Profile/query parameters and checkpoint data stay intact; the player can choose the warehouse or another room and enter normally. There is no automatic checkpoint rewind inside the fall. Other endings keep their existing text, finale numbering and RIPROVA behavior.

Cancellation/replay restores owned controls, FOV/far plane, fog, universe height, detail visibility, roof geometry and source poses. Cancellation after a room change does not overwrite that room’s fog object. Audio reuses the bounded collapse bed and existing space sound; all owned voices stop on success, ending or cancellation.

## Architecture, controls and preparation

The art remains the existing fractured roof, recessed concrete/steel joints, real floor gaps, rising slabs, instanced fragments and world-anchored dust. No new image, light, shadow map, physics engine, render target during play, or post-processing pass is introduced. Low detail retains the existing smaller debris/dust pools. The passive bridge (`?fuga=0`) and disabled bridge (`?ponte=0`) retain their original modes.

The bronze action face stays about 132×82px at 360px viewport width and above 110px wide at 320px. SVG/button/keyboard activation and accessible labels remain supported. The prompts stay low/right to leave the centre of each shot open.

Warehouse preparation now includes the full room and explicit hidden effect roots, after its actor preparation. The existing temporary 1×1 buffer warmup is reused; no resource preparation begins during the sprint or fall. Keeping explicit hidden roots matters because normal visible traversal skips their materials.

## Validation

- `node --experimental-vm-modules tools/check_hybrid_escape.cjs`: all five actions at four rates, generous windows, fatal miss, pause/cancel/restart, physical dodge clearance, closed concrete, floor gaps and deterministic architectural reconstruction.
- `node --experimental-vm-modules tools/check_escape_motion.cjs`: full-stage continuous travel, matching boundary velocity, beam/gap/joint clearance, early/late/grace actions and timestep partition invariance.
- `node --experimental-vm-modules tools/check_escape_director.cjs`: automatic void-to-roof framing, finite poses, bounded turns, reduced motion and final cosmic framing.
- `node --experimental-vm-modules tools/check_escape_ceiling.cjs` and `tools/check_warehouse_bridge.cjs`: persistent openings, shared source materials, preparation geometry, passive lifecycle and collision regressions.
- `ESCAPE_FULL=1 node tools/check_hybrid_escape_browser.cjs`: actual automatic-camera 360×804 captures, native five-button success, ignored drags/axes, a late 2.4-second response, pause, missed jump, cosmic fall, ending button, saved data, native room selection and warehouse replay. Also personalized low quality. Reduced motion runs the success route.
- `node tools/check_escape_prompt_browser.cjs`: compact touch targets, SVG/keyboard controls and all five missing-cue controller paths.
- `node tools/check_pwa_updates.cjs`: real service-worker update/recovery/offline behavior.

The roof inspection driver now advances authored architectural age for geometry comparisons; its explicit camera aims are separate from the cinematic driver’s actual rig captures. Current smoothing and preparation results are in `fluidity-validation.json`; prior cinematic results are in `cinematic-escape-validation.json` and `/workspace/artifacts/horror-escape-cinematic/`. Earlier validation files remain historical.

Tests use desktop Chromium/SwiftShader with portrait emulation, not an Android device. Renderer counts are actual observations, not exact VRAM. No physical-phone FPS, thermal, speaker playback or zero-stutter claim is made. The falling corridor is art-directed, not physics simulated.
