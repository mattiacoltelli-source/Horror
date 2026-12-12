# Automatic warehouse escape

The warehouse sequence now owns forward **and** lateral travel. Five explicit button actions ask the player to duck, jump, move right, move left, and make the last jump. Swiping the action pad or steering the normal joystick cannot complete a cue. During the escape, both halves of the screen become a look surface: yaw is unrestricted, pitch uses the normal game limit, and looking never changes the travel vector. There is no forced camera glance, bank, recentering or FOV modulation. Normal movement controls return after completion or cancellation.

The slower revelation lasts 5.5 seconds, with room to inspect the walls and the sky beneath the walkway. A clean run lasts roughly 34–44 seconds depending on reaction time (the deterministic half-second reaction tests measured about 36.3–36.6 seconds across 15/30/60/120 Hz). Local retries, assistance after two misses, pause/background handling, weapon choice, the quiet aftermath, narrative and endings retain their existing roles. `?fuga=0` keeps the original passive bridge; `?ponte=0` disables the event.

## Art and animation

- The rolled steel beam has bevels, splice plates and hexagonal bolts. Its fall accelerates, settles with a small damped impact, and releases continuously into the void. Impact sound and dust are keyed to the actual fall time.
- Both dodge obstacles use fractured courses, rough aggregate color/normal maps and exposed bent reinforcement. They land before the relevant prompt, leaving time to identify the safe direction.
- Large floor slabs have separate floor skins and fracture materials. A second slab below the walkway gives a close reference for depth when looking down.
- The real openings in the walkway now extend through its underside. The previous uncut lower face no longer spans the jump gaps.
- Small instanced debris falls once and rises continuously when gravity changes. No wrapping trajectory teleports fragments back through the view. Dust remains anchored to impacts.
- Floating masonry panels retain their original front UVs; their thickness has proper side UVs and a fractured material. Existing warehouse baked lighting also lights the major moving pieces.
- The cinematic uses the detailed moving debris instead of the passive bridge's static simple fragments. At the end, fragments settle below the returning floor and wall panels rejoin their openings before the effect is hidden.

All maps are reused from the game. There are no added dynamic lights, render targets, physics dependencies, loading screens, or image assets. Low detail uses 16 debris instances and 20 dust points; mid uses 32 and 52. Later emergency quality reduction also cuts those counts. The old passive bridge retains its original geometry and lifecycle.

## Compact controls

The prompt uses an 82px face, a bronze outer frame and subdued inner keyline, dark clipped corners, a muted red accent and a thin timer. Visible directional labels are simply `DESTRA` and `SINISTRA`; accessible labels retain “Schiva a …”. At 360px the face is about 132px wide; at 320px it remains above 110px. Padding enlarges the effective touch surround. Reduced-motion mode also suppresses the button's pressed translation. The prompt stays low and right, leaving the central view open.

## Validation

`automatic-escape-validation.json` records this revision. Native touch/keyboard tests verify all five actions, automatic travel without movement input, full-turn/downward looking from either half of the screen, persistence across stages, blocked swipe/positional shortcuts, compact targets at 320px and 360px, pause, retries, assistance, control restoration, weapon selection and chapter cancellation. Staged 360×804 captures inspect forward, sideways, backward and downward views separately from native-input assertions. CPU checks verify fracture area/UV preservation, actual underside holes, physical dodge clearance, continuous trajectories, world-anchored dust and restoration.

The before/after art comparison pins production `2c9916a` and uses identical cameras in four authored states. These are inspection stills, not recorded gameplay. The previous release's full profile/ending/streaming/PWA evidence remains in `hybrid-collapse-validation.json`; it is historical evidence, not a claim that those tests were repeated here.

Tests use desktop Chromium/SwiftShader with portrait emulation. Renderer texture/program counts are allocation counts, not measured VRAM bytes. No physical Android FPS, thermal or speaker test was available. No Android fluidity or zero-stutter guarantee is inferred from software-browser measurements.
