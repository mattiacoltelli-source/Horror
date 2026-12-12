# Gradual room assets

Previously `enter()` built every chapter, combat, the optional space scene and
final chapel before revealing the tunnel. Rooms were hidden but their decoded
assets and warmed GPU textures remained allocated. `story.js` also evaluated
several room getters in object literals even when only one destination was needed.

## Loading window

`js/asset-manager.js` now owns lazy room factories, cached static model sources,
loading barriers, speculative jobs and GPU retirement. Main's `ROOM_WINDOW`
keeps explicit dependencies:

- Start: tunnel and crowd hall only.
- Tunnel exploration past z=-18: load/prepare cellar, its optional space view,
  ward and adjoining morgue. The medical pair is one open sight line.
- Morgue past z=-505: load the warehouse and its combat dependencies.
- Warehouse reveal: prepare tower, combat and final chapel before exploration.
- Tower: retain tower/combat and chapel; after death retain chapel and its ascent.

The existing fades remain the preparation fallback when a player reaches a
chapter before its look-ahead job finishes. No new loading screen, progress UI,
engine or dependency was added. A direct chapter/checkpoint entry constructs its
own dependencies. Chapel entry no longer constructs the hospital ward.

The existing seven-second overlap after cellar→ward and warehouse→tower remains.
Visible preceding rooms cannot be retired. The ward→morgue threshold remains open.
The optional cellar space route can prepare the alternate tower during the fall.
All generic, preset, alias and custom profiles share this implementation.

## Ownership and revisits

Retired roots release textures, geometry buffers, material programs and instancing
buffers which have no live/shared owner. Shared resources used by another retained
room, camera props or persistent effects are protected. Disposal is sliced into
at most twelve resource operations or about two milliseconds between yields; an
intervening room change, visible preview, request or preparation invalidates the
retirement plan. This is a cooperative budget, not a hard GPU-driver time limit.

Preparation has a lease over allocations. Disposed textures invalidate the warm-up
cache even when `texture.version` is unchanged. Restored rooms rewarm their resources
before reveal. Concurrent entry joins a speculative job already in progress.

CPU scene/controller objects and decoded image/model caches are intentionally
retained. Controller-owned render targets (such as mirrors and procedural
fallbacks) stay with their controllers; ordinary baked data textures can retire
and be uploaded again from their cached buffers. This avoids reparsing and network requests on
revisit; it is **GPU retirement, not complete CPU scene destruction**. The counters
in `assets.stats().released` count disposal operations, not exact GPU bytes.

Authored paintings, personal blood glyphs, weathering and rat placements moved to
`world/room-details.js` without changing their composition. Checkpoint note state
exists before the cellar's paper mesh is constructed. Static tunnel props now
share parsed geometry/textures, with separate animated lamp materials.

## Diagnostics and verification

With `?debug=1`:

- `__g.assets.stats()` exposes requests, preparation leases, room creation and
  residency, cache entries and cumulative disposal operations.
- `await __g.prepareRoom('chapel')` explicitly prepares the optional inspection
  fixture; reading `__g.chapel` itself never creates a room.

Relevant executable checks:

```sh
node tools/check_asset_manager.cjs
node tools/check_room_details.cjs
node tools/check_scene_preparation.cjs
node tools/check_story_preparation.cjs
node --experimental-vm-modules tools/check_narrative_state.cjs
node --experimental-vm-modules tools/check_chapel.cjs
node --experimental-vm-modules tools/check_horror_perf.cjs
node tools/check_room_streaming_browser.cjs
node tools/check_chapel_versions_browser.cjs
node tools/bench_room_streaming_browser.cjs
```

The details check compares the moved authored content against shipped commit
`2174373` for six profiles. The browser check covers staged room thresholds,
look-ahead triggers, resource retirement, re-entry without downloads, notes and
sigil→ascent→ending. The separate narrative browser suite exercises checkpoint
menus/restoration, pause, ward bending, the crypt branch and alternate ending.

Portrait screenshots, raw allocation counters and browser outputs are archived in
`/workspace/artifacts/horror-room-streaming`. These are desktop Chromium SwiftShader
checks. GPU object counts are not memory-byte estimates. Controlled RAF throughput
from the benchmark must not be presented as physical Android FPS or as evidence
that cold model decoding never stalls a phone. An actual phone remains necessary
for device FPS, thermal behavior and audio assessment.

## Controlled startup comparison

At 360×800, fixed low quality / pixel ratio 0.8, sequential Chromium SwiftShader
runs with 120 static-view RAF samples each:

| Measure | Shipped `2174373` | Streamed |
| --- | ---: | ---: |
| Asset requests before exploration | 204 | 67 |
| Allocated textures | 121 | 82 |
| Allocated geometries | 78 | 70 |
| Static-view RAF FPS | 8.09 | 8.51 |
| RAF p95 frame interval | 216.7 ms | 216.7 ms |

This supports reduced startup work and allocations. The software renderer's low
throughput and scheduling variance do not establish an Android FPS gain. The
separate flow screenshots cover each retained/retired room and the cosmic ending.
A rigged tunnel camera was explicitly checked after fixing its cloned bone
bindings; static prop caching preserves it as well as independently lit lamps.
