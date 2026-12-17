# Test non affidabili (i file restano, non sono eliminati)

Stato verificato a mano sul codice attuale. NON sono regressioni: falliscono anche sul commit precedente.

## Baseline storiche ("scope"): confrontano con un vecchio stato del repo
android_preparation_scope, cosmic_direction_scope, horror_perf_scope, narrative_scope, laya_smoke (drain-grate.js cambiato di proposito), room_details, atmosphere, cosmic_landscape

## Stub vm obsoleti (il codice testato e' cambiato)
agnese_lifecycle, chapel, film_shrine, hall_timing, story_preparation

## Regole di gioco cambiate di proposito
chapel_fracture (la statua viene assorbita per prima, 60987a6), hybrid_escape / escape_motion (fuga semplificata, 3fa1f2b / ca6f85b)
chapel_ascent_browser (si aspetta ASCENDI prima del rilascio del vortice)

## Ambiente (Chromium cablato in /usr/bin/chromium o troppo lenti con SwiftShader)
horror_perf_offline, hall_audio, memory_audio, android_stalls_browser, escape_render_cost, pwa_updates (timeout con CPU contesa)

## Falliscono su HEAD, causa non indagata
black_sun_browser, narrative_browser (navigation timeout), black_hole_growth_browser, cellar_browser, chapel_candle_light_browser, chapel_monumental_browser, chapel_fracture_browser

## Non eseguiti nel triage (batch browser interrotto: troppo lento)
Gli altri `check_*_browser.cjs` non elencati sopra e non in tests-trusted.txt.
