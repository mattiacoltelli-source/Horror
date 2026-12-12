# Warehouse collapse escape

The main warehouse route now turns its existing floor-abyss event into a short, controlled escape. A structural failure becomes a cosmic rupture after the first jump. Forward movement is assisted; the existing left joystick continuously steers within the surviving strip. Four cues ask the player to duck, jump, evade a fallen column section, and jump again. A player already on the safe side clears the lateral obstacle without a redundant button press. Touch swipes, a large button, and keyboard alternatives share the same state machine.

The 15 stages take roughly 27–33 seconds on a successful run, depending on cue responses. A missed action restarts locally in 0.9 seconds, preserving previous successes and the room's narrative/weapon flags. After two misses the cue clock runs at 72% speed. Pause/background stops participation, and leaving the chapter releases movement, FOV, controls, sound and HUD. The original quiet aftermath, weapons, gate, Agnese encounter, chapel, sigil ascent and ending retain their roles. The optional cellar/space route is unchanged. `?fuga=0` retains the passive bridge; `?ponte=0` disables it entirely.

## Geometry and composition

The existing floor mesh is partitioned once, preserving its UVs, colors and area. Two independently tagged, jagged break pieces descend out of the centre strip. Thick undersides follow the exact fracture profiles. The other floor wings and supported props use the existing descent/dissolve system. No runtime boolean fracture or physics simulation is added.

A rusty I-beam crosses the first duck path; a thick irregular column section occupies the left side of the dodge path. Two masonry panels have real wall openings and backing thickness. They rotate and rise to reveal the shared sky. Their positions avoid the existing murals. Small irregular debris uses one instanced geometry; dust uses a single bounded Points pass. A brief side glance reveals the separating wall; reduced-motion mode removes that glance, bank, shake and FOV modulation, while retaining free inspection during the revelation.

Low detail halves debris from 32 to 16, reduces dust from 52 to 20, and uses one opening instead of two. Later emergency quality reduction also cuts the instanced debris and dust counts. Hazard positions and reaction windows are identical. There are no new dynamic lights, render targets, image downloads, physics dependencies, or loading screens for this sequence. Existing preparation/caching warms its textures and shaders before control is handed over. Small geometry buffers are allocated by the renderer as those objects are first drawn; this does not establish a zero-stutter guarantee on Android.

The owned Web Audio scene reuses the existing noise buffer and adds filtered structural rumble, two low tones, and sparse impacts. A hard cap limits overlapping impact voices to four; cancellation ramps down and disconnects owned nodes. AudioContext suspension follows the existing pause system.

## Requested visual corrections

Original blood-wall messages are restored, including `QUI TI HANNO LEGATA/LEGATO`, `TI STAVANO ASPETTANDO`, personalized names/genders and the original Ukrainian passages. The generic version again uses its original supplied blood artwork. The improved papers/dialogue remain intact.

The selected tunnel arch now maps complete stone patches over its individual recessed courses instead of stretching facade pixels through the depth. Its opening and collision dimensions remain unchanged. The additional inner batch shares the original image/bump maps. The decorative ajar hospital door, its black vestibule, frame and wall opening have been removed; the tiled wall is continuous there. The closed service door and narrative doors remain.

## Validation and limits

`hybrid-collapse-validation.json` records actual results and resource counts. Evidence includes 360×804 staged before/after arch views, the restored ward wall, and ten staged sequence frames for mid and low/reduced-motion profiles. Native button/touch/keyboard handlers, proximity/gaze triggering, real joystick steering, local retries, pause/background handling, weapon selection and chapter cancellation were exercised separately from the staged capture clock.

CPU tests cover actual fracture area/UV preservation, raycast holes, stable ground, 15/30/60/120 Hz progression, cue input, retries, assistance and cancel. Browser checks cover streaming/retirement/revisit, personal endings and PWA updating. The audio check uses a real OfflineAudioContext; it is not a listening test.

All graphical tests use desktop Chromium/SwiftShader with portrait emulation. Resource counts are renderer allocation counts, not measured VRAM bytes. Software cadence samples are retained as diagnostic observations; contended runs cannot establish an Android FPS comparison. No physical Android, thermal or speaker test was available. Visual staging is explicitly distinguished from native gameplay input in the test report.

The final fixed-view low-detail comparison used the same actual DPR of 0.7: 85 draw calls in both versions, 138,030 → 138,433 visible triangles, and 10,633,424 → 10,743,356 bytes of room geometry attributes (about +107 KiB, excluding instancing buffers/driver overhead). Global resident texture allocations were 323 → 324 and prepared programs 122 → 132. During the tested escape itself, texture and program counts stayed constant: 329/132 on mid, 324/132 on low. Mid portrait captures reached 102 calls across the sampled stages; this is a sampled maximum, not a guarantee of the worst possible view.

The isolated 20-sample software comparison observed 8.63 → 8.76 FPS, p50 116.7 → 116.6 ms and p95 149.9 → 150.1 ms. That small difference is within run noise and establishes no practical speedup. It is not an Android performance result. Active capture cadence, recorded alongside other QA, is retained only for diagnosis.
