# Progressive warehouse ceiling collapse

The automatic escape now fractures the warehouse roof itself. This is shared by the base game and all personalized profiles. Automatic travel, unrestricted yaw/normal pitch range, five QTE actions, reaction windows, assistance and local checkpoints are unchanged. `?fuga=0` and `?ponte=0` retain their existing noncinematic room geometry.

## Architecture and staging

Release/delay values below are authored architectural seconds. The current cinematic sprint plays non-QTE stages faster while keeping the same structural timeline; see `hybrid-collapse-escape.md`. These values are not current wall-clock durations.

`buildRoom` optionally separates its ceiling face from the stone pillar batch. Only the cinematic warehouse requests this option. That continuous face is replaced by a 30 cm thick concrete roof with six authored, irregular openings. Matching slabs initially fill every opening exactly: the total underside area remains 432 m², without gaps or overlapping caps. Fracture spokes have asymmetric kinks; chipped middle-depth edges, world-scale UVs and vertex shading expose concrete thickness as pieces separate.

| Bay, metres from warehouse entrance | Release | Relation to gameplay |
| --- | --- | --- |
| 9.15 | Escape age 4.1 s | Concrete loosens over the original steel beam before the duck cue. Slabs descend behind the faster steel release. |
| 12.0 | `approach-gap` +0.8 s | First large upper aperture accompanies the first floor gap. |
| 16.0 | `impossible-run` +0.2 s | Left haunch/steel joint releases from a recognizable roof support; original impact remains at +1.55 s. |
| 18.75 | `approach-left` +0.2 s | Matching failure above the right hazard, with the original impact/QTE timing. |
| 21.7 | `last-run` +0.65 s | Larger late roof failure before the final jump. |
| 24.7 | `last-run` +3.85 s | Further failure ahead makes the universe visible above the landing, rather than leaving an intact ceiling in front. |

Stress cracks precede separation by roughly 1.65 s. Their inner branches move with the corresponding concrete, while perimeter damage remains on the surviving lip. Small instanced chips now start at the actual roof edges before each failure. Existing dust is reused for falling powder and impact bursts. Existing owned collapse audio adds bounded strain/tear cues at the same structural timestamps; existing hazard impacts retain their timing. Small positional vibration respects reduced motion, and the camera never turns or recentres automatically.

The first steel span has attached side wings. The source beam and both joints are present before the cinematic is triggered; their reset restores those installed poses. The released beam continues descending beyond the view instead of disappearing near the walkway. The later hazards are shallow concrete/steel bearing nodes recessed into the roof, with their long axes along the corridor. Their chamfered concrete bodies share the actual ceiling material. Small welded seats and bolts belong to the existing girder batch and bend with its wall anchors. Only about 3 cm of each installed node extends below the 6.5 m soffit, avoiding the former appearance of upright column stumps suspended under the roof. Reinforcement ends sit inside the installed ceiling. On the existing bay-release event each node drops and tips into its upright landing pose. The 1.35 s fall, mark +1.55 s impact, settled centre at .75 m and opposite-lane player clearance are preserved. Four side girders bend from wall anchors using four angle uniforms in one prepared opaque mesh. The source lamp within the third bay is attached to its own falling support. Trajectories are controlled rather than simulated: pieces fall into the open floor wings/void, and their transformed bounds remain within the side walls while above the floor. Retained cornices and cross strips remain connected to the room perimeter.

## One continuous universe

No sky is generated, copied or added. Roof openings expose the very same `abisso-cielo-condiviso` sphere already below the walkway, using the existing shared panorama texture object also used by the tunnel portal and chapel. Above, below and lateral views therefore see one world orientation and one renderable sky. Roof openness keeps that existing sphere visible after the floor returns, so upper apertures remain real and visible after completion. Leaving/resetting the room clears the roof reveal.

## Preparation, restoration and cost

Each bay has three chunks at normal quality and two at low quality (18/12 total). All intact caps share one indexed draw; their matching prepared meshes take over only when they move. Index changes happen at separation/reset, with no alpha fade or transparent ceiling. Exposed bars use one instanced draw (30/18). Dust and small debris reuse the existing bounded systems and trim with the existing low-detail controller. No new image, audio file, dynamic light, shadow map, physics engine, persistent render target or package is introduced.

The additional steel deformation shader, every fragment geometry and all hidden caps are included explicitly in existing scene preparation. A disposable 1×1 unlit offscreen pass additionally uploads vertex/index/instance buffers in small batches; framebuffer, viewport and scissor state are restored before yielding. It creates no rendering pass or target during gameplay. The roof joins the warehouse's existing baked-light field. Texture ownership stays with the room asset manager. CPU pose data and index buffers are reused; debris/audio cue records are preallocated rather than recreated every frame.

Roof poses derive from the existing cinematic age and stage marks. A checkpoint rewind reconstructs matching caps, cracks, bars and supporting fixtures without accumulated motion. A full reset restores the whole roof, source lamp and steel supports. Successful completion deliberately keeps the damage; chunks settle outside the view and the upper sky remains available until room leave/replay. This avoids healing the roof immediately after the player has watched it fall.

## Evidence and limits

`tools/check_escape_ceiling.cjs` checks real rendered closure/openings, area preservation, concrete thickness/material reuse, finite geometry, side-wall clearance over the fall trajectories, deterministic checkpoint reconstruction, reset and fixture attachment. `check_hybrid_escape.cjs` retains five explicit actions and reaction timing at 15/30/60/120 Hz, physical dodge clearance, retries/assistance/pause and floor-gap geometry. `check_warehouse_bridge.cjs` checks the original passive bridge lifecycle, reduced motion and collision behavior.

`check_escape_roof_browser.cjs` captures actual 360×804 player-height views before/after against production `c75e454`: intact roof, cracks, separation, falling beam, revelation in four directions, both hazards, final jump, landing, persistent damage and replay. It uses native QTE button taps with a held simulation clock; these are inspection stills, not a recorded gameplay run. Browser checks compare the exact panorama texture identities with both portal and chapel, real ray openings, shader/texture allocation counts and absence of asset requests during play.

The full native touch/keyboard regression suite additionally checks both halves of the screen for free looking, complete turns/downward looking, compact touch targets, automatic dodges, pause/background handling, missed QTEs and assistance, normal joystick restoration, weapon choice and chapter cancellation.

Detailed results are recorded in `warehouse-ceiling-validation.json`; screenshots and release verification are under `/workspace/artifacts/horror-escape-roof/`. Desktop Chromium uses SwiftShader here. Frame intervals and JavaScript update samples are measured software observations, not physical Android FPS or GPU frame times. Texture counts are allocation counts, not measured VRAM bytes. Physical-phone thermal behavior and speaker playback are untested. The destruction adds rendering work; adaptive quality and batching bound it, but these tests do not establish unchanged frame pacing on Android.

Recorded medium-quality comparisons: initial upward view **16→22 draws**, separation **18→29**, forward beam fall **91→104**, upward revelation **17→26**, and landing upward **19→23**. Existing resident texture allocations remain **333→333**. Prepared program count is **134→142**, with no new programs during the run. The roof module's geometry attribute/index arrays occupy **716,820 bytes** (measured typed-array storage; excludes other escape art, instance matrices and driver overhead, and is not exact VRAM). This includes both the resting batch and prepared moving fragments; it is not the number of triangles drawn in every frame.

For the 32-frame software samples, initial upward median intervals were approximately **100→116.6 ms**, and revelation **100→133.3 ms**. Corresponding JavaScript art-update means were approximately **0.117→0.418 ms** and **0.011→0.055 ms** in the recorded comparison. These observations show an added cost; physical Android performance is unverified. The focused real-WebGL tests also instrumented buffer allocation and detected **zero first-use roof buffer allocations after preparation**. Legacy warehouse props may still obtain their existing GPU allocations when first viewed; this change prepares the new roof and escape resources specifically.

## Recessed bearing-node revision

The joint revision compares against `73877c2`, preserving the first falling beam and the gameplay state machine. `ROOF_BASELINE` and `ROOF_OUT` let the browser checker select an explicit baseline and evidence folder. New 360×804 captures include an installed-node inspection from player height, the actual revelation view before release, and the rotating node during release. The CPU suite verifies installed bounds, shared concrete material and geometry, continuous movement and rotation, unchanged impact age and settled dodge clearance, exact checkpoint reconstruction and complete source reset.

Results and limitations are in `warehouse-joints-validation.json`, with captures and release verification under `/workspace/artifacts/horror-escape-joints/`. Both nodes retain their two original material draws; seats are merged into the existing four-mask steel mesh. No new texture, dynamic light, shader or render pass is introduced. There are no geometry allocations in the fall animation. This is a staged, controlled collapse, not a physical simulation.
