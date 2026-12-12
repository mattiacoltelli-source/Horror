# Chapel side-wall glazing

The original red stained glass has moved from behind the statue into a real bay in the left wall. The angel artwork supplied in `ang.zip` is installed in a matching bay on the right. Both sit at z −859, clear of the existing roses, niches and low reliefs. The altar/giant statue/Black Sun composition no longer has a window behind it.

Each panel has a fixed wall orientation and a 55cm-deep stone reveal sharing the chapel masonry material. The wall shell uses the same alpha-derived silhouette as the reveal; horizontal courses stop at its actual curved edge. The lead tracery stays in the supplied image. No duplicate printed frame, gray backdrop, billboard rotation, added dynamic light or alpha-blended layer is used. Original red-glass alpha holes remain open to the shared sky. The new angel panel uses lower selective emission to keep its pale panes from overpowering the chapel.

The new image is alpha-cleaned and resized without repainting the artwork: 465×1024 RGBA WebP, 209,800 bytes. Estimated RGBA8 plus mip storage is 2,539,520 bytes; this is not measured VRAM. The existing red-glass texture is reused. Both jobs join the existing chapel preparation barrier and normal room caching. Shared code applies to generic and personalized versions.

CPU validation covers real openings, adjacent solid masonry, clear horizontal courses, wall orientations, finite geometry, collision preservation and the existing ending lifecycle. Total high-detail authored geometry is 76,577 triangles versus 75,983 previously (+594, about 0.8%), with 56 mesh objects versus 54. The triangle guard is now 77,000; the 56-object guard stays unchanged.

The browser evidence contains matching before/after altar views and frontal, oblique and player-height views of both windows at 360×804. Generic/mid and personalized/low runs also activate the actual sigil, enter the cosmic realm and conclude the existing ending with no asset requests or new shader/texture allocation during the sequence. PWA lifecycle tests use the real worker/client in their small shell fixture.

Evidence is summarized in `chapel-side-windows-validation.json`; screenshots are retained under `/workspace/artifacts/horror-side-windows`. Elevated inspection views are labelled and kept distinct from player-height views. Tests use desktop Chromium/SwiftShader; no physical Android FPS, thermal or VRAM-byte measurement is claimed.
