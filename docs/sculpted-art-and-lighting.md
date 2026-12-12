# Supplied architectural art and restrained lighting

The two supplied `hor.zip` archives contribute nine images. All profiles use the
same world modules; names and narrative branches do not select separate copies.
The existing paths, mirror events, seal interaction, ascent and endings remain.

| Image | Integration |
| --- | --- |
| Faceless gothic altar | 13.7 m carved facade, original image proportions, 0.62 m masonry backing, raised borders and shallow shaped centre/pilasters. Existing candle lighting reveals the figure. |
| Ritual seal | Exterior alpha cut out, 16 m floor placement unchanged. A shader selects the supplied red incisions and reveals them radially during the original ascent. |
| Mirror frame | Transparent exterior and opening; nine-slice carved rails around the original 1.7 × 2.4 m glass. A swept profile provides 0.126 m depth. The actual Reflector and its glass/event layers remain. |
| Rusted hospital door | Only two static ward service doors. Original 1:2 image ratio, one recessed window, solid leaf edges and vertical pulls. English labels removed. Tile-wall recesses corrected because the previous doors were buried behind them. Narrative doors are preserved. |
| Tormented souls | One strategic apse wall relief, shallow shaped stone, 0.28 m backing and subtle bump. No repeated wall wallpaper. |
| Ritual book | Curved illustrated spread, separate page stack, covers/binding and a stone lectern beside the aisle. Optional inspection only; no new dialogue or action. |
| Column face | Three curved reliefs at different heights, following the actual polygonal column surface. Edges blend into the existing stone map. Only the supplied closed-eye variant exists; unknown future variants are rejected. |
| Cursed glass | Thin solid pointed frame and alpha-cut panes, offset behind/to the side of the main statue. Selective, weak coloured emission; black disc and lead remain dark. A 52-second, 2.5% brightness variation is deliberately slight. |
| Gothic arch | Supplied jamb/capital/voussoir carving sampled on one existing solid tunnel frame. Its 1.4 × 2.08 m opening is unchanged. The tall pointed image does not fit the circular cosmic floor portal, which is preserved. |

## Resource preparation

`artifact-textures.js` shares decoded maps and readiness promises. New art jobs
join the existing room preparation barriers before texture upload and shader
compilation. Ordinary Three texture properties participate in the streaming
manager's GPU retirement. No new loading screen, renderer or dependency.

Sources were cleaned for exterior/interior alpha and unwanted English labels,
then technically resized/encoded as WebP. Small grayscale bump maps supplement
actual shallow geometry; these are approximate relief cues, not scanned normals.
The atlas inventory records source IDs, sizes, transfer bytes and SHA-256 hashes.
A conventional RGBA8 + full mip-chain estimate is labelled separately from actual
`renderer.info.memory` allocation counts. WebP transfer size is not GPU memory.

The full chapel's CPU geometry census is 75,983 triangles at the upper tier and
35,832 at low quality, compared with 72,757 / 32,918 before this work. The original
76,000 upper triangle limit is retained. The art mesh limit is explicitly raised
from 46 to 56 for the new structures; the result contains 54 mesh objects. A mesh
census is not a visible-frame draw-call measurement.

## Baked room lighting

Tunnel, cellar, ward, morgue, warehouse and tower receive small six-surface
irradiance atlases. These are computed once during preparation, in yielded CPU
slices, from their existing fixtures and selected static occluder boxes. Floor /
wall junction attenuation and occluder shadows are included in each fixture's
field. This is an approximate indirect-light bake, not an offline path-traced GI
or a full geometric shadow bake. Existing contact-shadow details are retained.
The chapel already has its all-candle light field and keeps it.

One RGBA sample stores four independent fixture contributions. The existing
lighting controller supplies four levels and the current room tint, so blackouts,
flicker, the warehouse red branch and preview translations remain consistent.
Geometry is not changed. Only room-local cloned materials are patched; shared
source materials, actors, narrative effects and other rooms remain independent.
The ward field is sampled before its bend deformation. The morgue's deforming
wall keeps its own geometry/colour event.

Each atlas uses 13,824 bytes at low, 24,576 at mid or 98,304 at high quality, without
mipmaps. No dynamic lights, shadow maps, render targets or draw calls are added by
this lighting. Runtime cost is one texture lookup and a short shader calculation
on affected opaque surfaces. CPU construction yields between slices; elapsed
preparation time includes waiting for other startup work and is not CPU bake time.

## Adaptive quality

Resolution reduction now requires sustained slow frames, ignores isolated long
stalls and excludes shader/room preparation, pause and loading from decisions.
After at least twelve seconds of stable headroom, resolution can recover in small
0.05 steps, capped at the user's initial preset/device ratio. Slowdown response
remains faster than recovery. The existing one-time emergency detail trim remains;
resolution recovery does not recreate already-trimmed geometry or undo art/events.
The separate space fall uses the same sampling policy with its existing 0.55
floor. No quality preference is overwritten in storage.

## Local Black Sun lensing

Only the existing background panorama close to the sphere's edge is sampled at
slightly bent coordinates. The black sphere, architecture and separate star /
nebula geometry remain intact. This is a restrained visual approximation, not
physical ray tracing. It adds no pass, geometry, texture or texture lookup. Low
quality / emergency trimming disables it. The final vision explicitly disables
the lens because it contains no Black Sun.

## Validation

Raw evidence is in `/workspace/artifacts/horror-graphic-upgrade/`, outside the
published site. Art comparisons use vertical 360 × 804 views, front/lateral/player
poses, the real materials and authored lighting. Poses and some clocks are staged.
Lighting A/B uses identical current assets and fixed fixture levels, with atlas
installation disabled only in the test response for the before capture.

Browser measurements use desktop Chromium/SwiftShader with fixed resolution for
comparisons. Frame cadence includes software rendering and desktop scheduling;
it is not an Android FPS result. GPU texture/geometry counters are allocation
counts, not measured VRAM bytes. Physical Android testing remains necessary to
assess thermal throttling, real GPU time, memory pressure and touch responsiveness.

The completed validation is recorded in `sculpted-art-validation.json`: 13 generic,
preset, alias and custom profiles, two actual Agnese combat callbacks, native
mirror events, both continuous passages, cached room revisits, checkpoints,
portal traversal, low/mid/reduced-motion ascent, local-lens pixel controls and
service-worker update/recovery all pass. The ascent starts after retirement of
unneeded startup resources, so a decreasing shader-program count cannot hide a
new first-use compilation. Legacy test fixtures now accept the already-shipped
prebaked space maps and compare the shared panorama without constructing the
lazy space controller.

Final fixed-resolution software samples show these visible draw counts:

| View | Before | Final |
| --- | ---: | ---: |
| Seal lateral | 19 | 28 |
| Nave/window | 27 | 37 |
| Mirror approach | 65 | 55 |
| Service door approach | 51 | 57 |
| Selected tunnel arch | 87 | 87 |

Across the separate lighting A/B, all six views retain the same draw calls and
triangle counts; the atlas adds one GPU texture per prepared room. Art adds
visible structures/material work: the nave/window software sample falls from
8.69 to 6.38 RAF FPS at the same fixed ratio. This is a measured regression in
that software test, not evidence of physical Android performance. The door
sample also contains a large p95 scheduling outlier. Raw FPS/frame intervals
are retained rather than presented as a guarantee of mobile fluidity. The low
geometry tier, small atlases and adaptive resolution remain important; physical
phone testing is still needed.
