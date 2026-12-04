# First visual review — NON GIRARTI

Source reviewed: `8791fdbd9322b89bf9f191b6ad4129fe6fb74d2c`.
Overall artistic judgment: **74/100**. Full structured findings, ratings and
image hashes: [first-review.json](first-review.json).

The strongest identity is the contrast between brickwork, burned memories and
cosmic emptiness. Smoke (84), mirror layers (84) and ward deformation (85) are
particularly effective. Exposed character faces and very clean cosmic highlights
are less convincing than distant silhouettes. No aesthetic corrections were made.

## Coverage actually acquired

- Art: 126 stills across 10 spaces, including floors, ceilings, horizon mosaics
  and important props/murals. The adjoining burned bedroom interior is a debug
  inspection; a normal player only looks in from the doorway.
- Cinematic: all 21 enabled catalog events; 25 separately rated visual elements.
  Actual states validate rising/formed/dissolved smoke, mirror imprint and four
  look-away returns, natural bust rotation, TV interference, corridor bend,
  wall melt, bridge restoration, sister dash and alternate ending phases.
- Gameplay: a complete native keyboard/pointer route through the planet outing,
  main rooms, right morgue door, warehouse and final encounter to ending 1.
  No teleports or simulation-clock overrides. The alternate ending is staged
  separately, not claimed as a second native playthrough.
- Final combined report: **591 selected stills, 41 sheets, 21 sampled MP4 clips,
  seven continuous silent WebM recordings**. Of 260 native stills, 144 useful
  views remain; the full native video is retained. Later targeted acquisitions
  explicitly supersede 120 earlier semantic IDs; source runs are preserved.
- Selected full-size originals and all group sheets were opened. Native video
  frames at 1485–1502.5 seconds were decoded and inspected; the final rounded
  rectangular shadow is visible at 1496.5–1497.0. This is not a claim that every
  frame of every video was watched.

## First interventions to consider

1. Darken the chalky metal of the weapons (V01).
2. Make the final shadow contour less rectangular (V02), confirmed in native video.
3. Restrain the brightest cosmic whites and clean blue plasma (V03).
4. Weather the straight edges of the tower murals (V04).
5. Vary existing large surface stains without adding objects (V05).
6. Break the portal's regular radial spokes (V06).
7. Refine local melt timing while preserving its successful final design (V07).
8. Break the crowd fog's horizontal bands (V08).
9. Blend the crypt fracture into the gravel (V09).
10. Irregularize the few rectangular abyss fragments at unchanged vertex count (V12).

Every finding has frame IDs, positions, event times, difficulty and a prospective
performance estimate in the JSON/HTML. H01 is explicitly a code hypothesis about
weapon placement, not an observed floating-object defect. Estimates need device
validation; they are not measured performance gains.

## Tests and verification

- Eight Node unit tests pass; Python files compile.
- Capture acceptance passes: all catalog spaces/events, real phase coverage,
  native ending, finite camera data and valid portrait video streams.
- Playwright report check passes at 360 px: bounded layout, embedded sheets,
  original-image loading, evidence navigation and no JavaScript/HTTP errors.
- Existing `check_scene_preparation.cjs` and `check_cosmic_dialogue.cjs` pass.
- Actual comparison of `3f69536a0b27f4cb9448345f779c6b8797f733d2` versus the source
  above: one identical planned tunnel-arch shot, comparable camera/state/buffer.
  Mean absolute RGB difference 0.83447/255, RMS 1.64986/255. Pixel differences are
  not an artistic verdict; real-time flames and rendering are not bit-identical.
- Public game sources, assets, shaders, controls, quality system, SW and deployment
  workflow are unchanged. The existing public copy whitelist excludes `tools/`;
  generated outputs are ignored. No PWA cache version bump is appropriate.

Initial acquisition problems were fixed in the tool: missing Playwright FFmpeg
registry, duplicate shot ID, pending transitions, translated portal-preview room,
already-formed smoke and a native walker timeout on slow software rendering.
Targeted reruns verified the missing phases. The native final still was captured
early in the CSS fade; a separate opaque end-card shot documents the actual card,
and the driver now waits for that fade. These are capture issues, not asserted
game defects. Final chosen acquisitions have no recorded JS/HTTP errors.

## Practical limits

Chromium/SwiftShader is **not an Android benchmark**. Native playback used the
existing low setting and unchanged adaptive resolution; art/cinematic views used
high quality with browser-only inspection controls. The native software recording
took about 25 minutes and is silent. Staged MP4s reconstruct sampled simulation
times; staged WebMs contain held frames. Neither certifies real-device pacing,
audio sync or animation smoothness.

Scores concern visual design and observed temporal poses. Real Android display,
OLED shadow detail, touch controls, thermal performance, audio and installed-PWA
behavior still need a phone. The generic profile was reviewed; all personalized
profiles share the untouched runtime but were not each visually replayed. Reduced
motion is supported by the driver, without a second full reduced-motion tour.

Repeat with:

```sh
node tools/visual-qa/run.cjs --mode all --gameplay-quality low
```

The generated HTML embeds sheets and cited originals and is responsive offline.
Keep its output directory for uncited originals and video. Media is deliberately
not committed. Future runs receive no automatic art scores; inspect the new
images before writing a new review. Historical review hashes reject other images.
