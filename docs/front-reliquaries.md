# Front chapel bays and supplied reliquaries

The four images from `zip.zip` are integrated in shared world modules, so the base game and every personalized profile use the same additions. No narrative, route, required interaction or ending has been added or replaced.

- **Chained angel / procession:** two distinct 20 m tall stained-glass windows at z −811.5, on the left and right walls respectively. The previous rear pair remains at z −859. Each pane has a matching opening through the masonry, interrupted horizontal courses and the existing 55 cm stone reveal. Muted selective glass emission reuses the established shader and keeps the black eclipse and lead tracery dark. Existing roses, low reliefs and cosmic sky remain clear.
- **Sealed confessional:** 3.6 m tall, approximately 1.94 m wide, on the left wall at z −808.6. Carved surfaces vary in depth; the supplied alpha outline carries solid side returns around the gables and individual pinnacles. The main body projects about half a metre. A padded collision leaves the central aisle and adjacent artwork unobstructed. Two steady candles on lateral iron brackets use the existing instancing and candle bounce field; no extra dynamic light.
- **Votive niche:** 1.22 m tall and 0.83 m wide, on the right tunnel wall at z −16.5. The fresco sits behind the projecting stone rim and wax-covered sill. Total modeled depth including the embedded back is 16 cm. Its bounds fit between the ribs, below the vault, clear of the pipe runs, blood writing, gate and sidefold doorway. It belongs to the tunnel root, receives its existing baked lighting and retires with its GPU resources.

## Rendering and preparation

`tools/prepare_front_reliquaries.py` cleans only alpha, crops, resizes and compresses the supplied artwork. The largest connected silhouette is retained, together with a small antialias boundary; detached alpha debris is discarded. The exact source hashes, crop boxes, dimensions and shipped hashes are recorded in `front-reliquary-assets.json`. All four texture corners have zero alpha. Rendering uses an opaque alpha test, not blended transparency.

The four WebP files total **639,372 bytes**. Estimated RGBA8 allocation with a complete mip chain is **9,352,533 bytes** across both rooms: about **6.88 MiB** for the three chapel maps and **2.04 MiB** for the tunnel map. These are storage-format estimates, not measured GPU memory; actual residency, internal format and driver allocations differ. WebP reduces download size, not decoded GPU size.

Each confessional/niche is a single merged mesh. Artwork and side-return UVs share one texture. Matte Lambert materials and actual surface normals avoid a redundant albedo-derived bump map and Standard material fragment cost. This refinement followed an initial visual/performance iteration using two Standard meshes per object. Fine carved shading and occlusion come from the supplied image; large-scale depth comes from geometry. No new postprocessing, render target, dynamic light, shadow map, dependency or per-frame animation was introduced.

Chapel resources participate in its existing `ready` barrier, preparation and GPU retirement. The niche is created under `tunnelG` before baked-light installation and is included in startup readiness. `artifactTexture` provides shared decoding and normal loading-manager tracking. The silhouette generator retains all four window profiles when the earlier angel preparation script is rerun. PWA cache hashes/lists are regenerated with `tools/bump.sh`.

## Validation

Run:

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_front_reliquaries_browser.cjs
RELIC_QUALITY=low RELIC_PROFILE=yana RELIC_ONLY_AFTER=1 RELIC_STREAMING=1 node tools/check_front_reliquaries_browser.cjs
node tools/check_pwa_updates.cjs
```

Comparative baseline is production merge `fda56da`. Browser evidence is recorded at 360×804 in `/workspace/artifacts/horror-front-reliquaries/`, with frontal, oblique, elevated inspection and player-height poses distinguished. The before stage serves unchanged baseline JavaScript, and both stages fix the same quality and pixel ratio. Static high/low geometry counts and collision/opening checks are measured by the real Three.js CPU geometry suite. Exact browser counts and frame interval observations are copied into `front-reliquaries-validation.json`.

The browser suite uses the normal `ASCENDI` interaction to verify the realm transition and completed ending, checking for new asset requests, textures or shader programs during the sequence. A separate low-quality Yana run checks shared personalized integration. A native cellar transition tests tunnel texture retirement, followed by a debug residency restore to verify reuse of the same decoded map without a new download; this restore is an asset lifecycle test, not a new gameplay passage.

Desktop Chromium uses SwiftShader here. Frame intervals are observations of that software renderer, with no claim about physical Android FPS, GPU frame time or exact VRAM. A same-scene alternating confessional visibility diagnostic helps distinguish added rendering cost from whole-run variability. Physical-phone frame pacing, thermal throttling and touch ergonomics remain unmeasured.

Measured results: complete high-quality CPU chapel geometry rises from **76,577 to 80,583 triangles** (+4,006), and from **56 to 61 meshes**. Low-quality geometry rises from **36,426 to 38,600 triangles**. These totals count all instances and are not the triangles/draws visible in a frame. At medium quality, the altar view remains at **31 draw calls**; the front-left window player view changes **14→16**, front-right **16→18**, confessional front **10→11**, and niche front **25→26**. Resident renderer texture counts at the altar change **37→40**, and at the tunnel niche **106→107**. These are object counts, not bytes.

Software-renderer frame intervals at the close oblique confessional view were **66.7 ms median before** and **100 ms after**; the initial two-Standard-mesh iteration measured **166.7 ms**. An alternating visibility test in the final scene measured **83.3 ms hidden / 100 ms visible**. Thus a rendering cost remains: these checks do not establish unchanged frame pacing on phones. The low personalized run and native ending passed, and the tunnel niche texture received a disposal event on room retirement and was reused without downloading again. PWA update, failed-install recovery, offline reload and preservation of personalized URLs/local storage passed in the existing real-service-worker fixture.
