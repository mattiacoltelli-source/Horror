# Horror Visual Director

Character inspection for Suor Agnese (same portrait projection and real room
lights; no public debug hooks or additional downloads):

```sh
node tools/visual-qa/agnese.cjs --details
node tools/visual-qa/agnese.cjs --feet
node tools/visual-qa/agnese.cjs --anatomy --root /path/to/other/checkout
```

`--details` captures anatomy, gaze/blink, approach and the jumpscare. `--feet`
uses a downward player view to compare planted steps. The default records
anatomy and the combat route. Supports `--out`, `--profile` and `--reduced`.
The character manifest records the asset SHA256 as well as the source commit.
Read [the character revision](../../docs/agnese-character-direction.md) for
observations, successive reviews, budgets and limits.

Latest room comparison: [art consistency review](reviews/room-art-consistency.md)
— reference environment, evidence IDs, conservative corrections and repeatable checks.

Permanent, local visual inspection tool for **NON GIRARTI**. No public game source,
gameplay, graphics, quality controller, cache or dependencies are changed.

## Repeat a review

From the repository root:

```sh
node tools/visual-qa/run.cjs --mode all --gameplay-quality low
```

Requires Node, Playwright (existing installation), Chromium, Python + Pillow and
FFmpeg already available in the Codex environment. `CHROMIUM_PATH` overrides the
browser path. A temporary localhost server starts and stops automatically.
No backend, paid service or external analysis API is used.

This command uses the existing **low** game setting only for the native gameplay
tour on software WebGL. Art/cinematic inspection stays at **high**. Use
`--gameplay-quality mid` (the CLI default) or `high` on a capable computer. The
normal adaptive controller is preserved. Software recording can be very slow;
the walker checks actual movement rather than failing merely because 90 seconds
have elapsed.

Results are in `tools/visual-qa/output/<timestamp>/index.html`. The HTML embeds
contact sheets; keep the directory together for full resolution stills and videos.
Open it on a phone locally, or zip the directory for transfer. Outputs are ignored
by Git and never copied by the public Pages/PWA workflow. Do not commit the media.

```sh
node tools/visual-qa/run.cjs --mode art --only morgue
node tools/visual-qa/run.cjs --mode cinematic --only melt
node tools/visual-qa/run.cjs --mode gameplay --profile yana
node --test tools/visual-qa/test.cjs
```

`--only smoke,bend` can select several cinematic effects.
`--shot art-tunnel-arco --mode art --only tunnel` selects one reproducible still.

`--out <new-directory>` chooses an output directory; an existing manifest is never
overwritten. `--max-frames 700` is a hard budget (absolute maximum 800). `--reduced`
respects reduced motion. `--base <localhost-url>` uses an existing server; `--root`
serves another checkout. Only currently enabled effects are used; experimental
URL flags are not enabled. Default profile is generic (`base=1`); `--profile mati`
etc selects the existing shared personalized version, without duplicating code.

## What is and is not being recorded

**Art:** five overlapping horizon views + floor/ceiling mosaics per space, plus
portrait details. Mosaics are labeled individual views, not a seamless panorama.
Debug poses permit systematic inspection, including adjoining secret rooms.
The crowd fixture uses the existing hall enable/light/distance functions; shrine
fixture uses the existing key/door interaction. These are inspection fixtures,
not evidence of an uninterrupted playthrough.

**Cinematic:** explicit, versioned timings sample slow effects sparsely and brief
apparitions densely. Original debug hooks stage entry poses and fixed simulation
steps. Every frame stores its actual effect states; check these before claiming
that the intended phase was captured. Some hooks (space fall, scare, epilogue)
start an existing sequence directly. MP4s labeled `sampled-sequence` are assembled
by FFmpeg from these frames at their simulated times; they are not continuous
gameplay videos. Continuous Playwright WebM footage is also retained.

**Gameplay:** native keyboard/pointer input only, normal game clock and adaptive
resolution. Debug data is read-only navigation telemetry. No teleports, flags or
clock overrides. Normal exploration produces waypoint stills; the continuous
video retains the movement between them. Stills pause walking at the endpoint.
Event waits follow the actual effect state rather than a fixed wall-clock sleep. A blocked route is reported as incomplete, never silently
replaced with staged footage. Phone layout is 360×804; it is desktop software
WebGL, not Android hardware. The prescribed route observes effects deliberately;
it does not represent every possible player's behavior.

Inspection contexts choose existing **high** quality and intercept its module
only inside that browser to stop adaptive sampling. This is disclosed in the
manifest and does not change files or the public game. Gameplay retains the selected existing
quality (`mid` by default) and its normal adaptive controller. Stills use device scale 1.5;
the actual drawing-buffer size is recorded. Upscaling a lower-resolution canvas
is never described as extra detail. No lighting/exposure/color enhancement is
applied. Playwright videos are **silent**: these cannot assess sound quality.

While debug inspection is held, the browser-only driver requests one render per
shot instead of rendering identical views continuously. The existing space-fall
clock is held too and advanced with the same fixed steps. This makes software
WebGL acquisition practical; no on-disk main-loop change is made. Inspection
WebMs contain holds between requested frames and are not animation-timing
benchmarks. Use the explicitly sampled clips and native-input gameplay video.

## Artistic review

The tool does **not** invent automatic art scores. After actually opening the
sheets and relevant originals, create a review JSON with `overall`, `summary`,
`reviewStatus`, `reviewedFrames`, `ratings`, `environments`, `effects`, `findings`,
`top10`, and `limitations`. See the first review stored alongside this README.
Historical reviews are bound to their source commit and evidence-image hashes.
Do not apply old ratings to a new run without opening and reviewing its images.
Each observed finding needs valid evidence IDs; code hypotheses use
`basis: "code-hypothesis"`. Unseen or missed effects must receive `score: null`.

```sh
python3 tools/visual-qa/media.py tools/visual-qa/output/RUN \
  --review tools/visual-qa/reviews/first-review.json --no-clips
```

Review only actual images, at original exposure. Near-black surfaces may be a
creative choice; confirm smartphone display behavior before recommending changes.
Small default Pillow label fonts in contact sheets are metadata; originals and
HTML provide readable IDs, pose, time and state on a phone.

## Compare commits

```sh
node tools/visual-qa/compare.cjs --base COMMIT_A --candidate COMMIT_B \
  --mode art --only morgue
```

Uses two detached temporary worktrees and the **same current catalog/driver**.
It does not checkout/reset the user's working tree or run package install.
Profiles, seeds, projection, actual camera, resolution and effect states must
match; otherwise frames are labeled non-comparable. Seeds do not make asset-load
ordering, GPU rasterization, real-time timers or procedural rendering perfectly
deterministic. RGB MAE and RMS measure pixel changes, **not artistic quality**.
Enhanced difference panels are diagnostic only. Review originals side by side.
Old commits without the required debug hooks may fail and are reported honestly.

Compare existing acquisitions without launching browsers:

```sh
python3 tools/visual-qa/compare.py OUTPUT_A OUTPUT_B --out OUTPUT_COMPARISON
```

## Tests and limits

Unit tests validate catalog IDs/poses, frame budget, evidence references, HTML
escaping, comparison safeguards, native-input isolation and cache separation.
The actual browser acquisition is the integration test: inspect `manifest.json`
for incomplete tours, HTTP/JS errors, actual effect states and ending completion.
Desktop recordings do not establish Android FPS, thermal behavior, OLED black
crush, touch comfort, haptics, audio or installed-PWA behavior. Those remain real
device checks. No unrequested aesthetic fixes are applied by this tool.

## Acceptance and targeted retries

```sh
node tools/visual-qa/check-capture.cjs OUTPUT
node tools/visual-qa/check-report.cjs OUTPUT
```

The capture check requires every catalog environment/effect, actual effect phase
coverage, all four mirror look-away returns, natural bust rotation, a completed
native route, and valid portrait video streams. A scene name alone does not
prove that its effect appeared. Keep failed attempts clearly separate.

To combine a good art run, a cinematic run, a native run and targeted retries:

```sh
node tools/visual-qa/combine.cjs COMBINED ART_RUN CINEMATIC_RUN GAMEPLAY_RUN RETRY
python3 tools/visual-qa/media.py COMBINED --review REVIEW.json
```

Later runs replace the same semantic still ID. The combined manifest records
source plans, driver hashes and superseded IDs; source runs are never changed.
Image hashes prevent attaching a stale artistic review to different evidence.
The HTML embeds contact sheets and cited original frames, so its main findings
remain readable offline as a single file. Keep the whole directory for every
uncited original and video.

For a real visual review, open every final contact sheet and selected originals
at native resolution, then inspect representative frames from the native video.
Do not claim to have watched a video when only sheets were observed. Rate the
visual design separately from recording stutter, and mark unseen elements N/V.
No suggested aesthetic intervention is applied by these commands.

## Torcia, affreschi e accenti nella cappella

Confronto mirato su 21 pose verticali, con qualità fissata ed esposizione originale:

```sh
node tools/visual-qa/selected-art.cjs --quality mid --out /tmp/selected-art
```

`--root CHECKOUT` permette di acquisire lo stesso percorso su un'altra revisione;
`--shot` seleziona ID separati da virgola, conservando il percorso di preparazione.
`--profile mati` verifica una personalizzazione. Il report riporta draw call,
triangoli e conteggi delle risorse; non misura gli FPS Android.
[Implementazione e verifiche](../../docs/selected-art-polish.md).

## Cappella impossibile

Ambiente disponibile in tutte le versioni; questa acquisizione usa `base=1`.
Nel gioco la cappella è ora la [destinazione dopo Agnese](../../docs/chapel-afterlife.md).
Questo tour usa ancora l'accesso reversibile di ispezione per confrontare le
immagini; non rappresenta una porta percorribile dal reparto. Il nuovo test
`tools/check_chapel_epilogue_browser.cjs` percorre il collegamento effettivo.
Il [passaggio dal simbolo](../../docs/chapel-ascent.md) viene verificato da
`tools/check_chapel_ascent_browser.cjs`, con ascesa, pausa, visione cosmica e finale.
Il [Sole Nero](../../docs/black-sun.md) ha una prova dedicata in
`tools/check_black_sun_browser.cjs`, con quattro viste della versione essenziale e candele stabili. Il
benchmark misura tre viste fisse; non ci sono più onde o eventi periodici.

```sh
node tools/visual-qa/chapel.cjs --out tools/visual-qa/output/chapel-review
```

Acquisizione mirata di 57 fotogrammi del vero controller della deviazione:
porta del reparto, navata, cielo, colonne, altare, statua, rosoni, acqua,
bassorilievi, nicchie, sigillo, porta umana, ritorno e nuovo dettaglio della
cantina. Include quattro istanti delle candele sempre accese e controlla la
sospensione/ripresa dello stato del reparto. Non sostituisce il tour completo
del gioco né una prova FPS Android. `--quality low` seleziona la qualità e
`--shot chapel-altar,chapel-rose-right` limita i fotogrammi salvati.
La documentazione del primo prototipo resta in `docs/impossible-chapel-prototype.md`.

Revisione monumentale: [architettura, asset, qualità e limiti](../../docs/chapel-monumental.md).
Per confrontare il costo del rendering con tre pose fisse:

```sh
node tools/visual-qa/chapel-benchmark.cjs --root /path/to/checkout --quality low --out /tmp/chapel.json
node tools/check_chapel_monumental_browser.cjs
```

Il benchmark misura Chromium desktop: non rappresenta FPS Android. La prova del
capitolo acquisisce anche il bassorilievo della cantina e verifica la stabilità delle candele.
La [revisione artistica curata](reviews/chapel-monumental.json) è legata al commit
e agli hash delle immagini osservate: non può assegnare voti alle acquisizioni
future senza una nuova osservazione. Report, video e confronti generati restano
fuori da Git, dal sito pubblico e dalla cache PWA.

Per la rifinitura successiva della cappella vedere le
[sei modifiche e relative verifiche](../../docs/chapel-six-refinements.md) e la
[revisione visiva con hash delle nuove immagini](reviews/chapel-six-refinements.json).
Le versioni delle recensioni rimangono separate: non riutilizzare i voti di una
recensione precedente per immagini generate da un altro commit.

Candele sempre accese: [modifica e verifiche](../../docs/chapel-steady-candles.md).
I quattro istanti del tour ora verificano la persistenza delle fiamme, senza
attivare lo spegnimento automatico rimosso.

Luce ricevuta da pavimento e basamenti a tutte le candele:
[implementazione e verifiche](../../docs/chapel-candle-bounce.md).
`--no-torch` esclude la torcia nell'acquisizione; quattro pose aggiuntive osservano
candele isolate, basamenti, gruppi posteriori e candele rialzate sull'altare.
`node tools/check_chapel_candle_light_browser.cjs` verifica i pixel illuminati
nei 29 gruppi attuali con fiamme, cera, aloni e luci vere nascosti.

L'aggiornamento [acqua discreta, rosoni e candele rialzate](../../docs/chapel-subtle-water-high-candles.md)
aggiunge sei pose e porta il controllo della luce a 24 gruppi. Le vecchie
acquisizioni e recensioni restano legate alle rispettive versioni.

La [correzione delle candele presso le opere](../../docs/chapel-candles-clear-art.md)
rimuove le mensole davanti alle immagini: piccole staffe laterali, candele sul
basamento della colonna e gruppi bassi a terra. Il controllo CPU verifica anche
che cera, staffe e anelli della colonna lascino libere le sculture.
