# Xenogorgon: Glacial Matriarch

> **They came to bring back a dodo. Something older came out of the tank instead.**

A fully procedural 3D survival game: **every model, texture and sound is generated at runtime**. The only shipped audio assets are the professors' voices — 90 neural-TTS clips rendered from `src/game/voice-lines.json`, plus 12 recorded scream layers cut from the owner's own recording — all in `public/voices/`. Built with React 19, Three.js, Vite 8 and TypeScript.

You are the last egg of the Prime, the three-tongued thing that Site-501's Project DODO made when it tried to revive an extinct bird. Hatch, hunt, choose which of your mother's three tongues you keep, grow a brood, read what the lab wrote about you — and take the ruins back.

![Prologue card 1 — Project DODO](docs/images/prologue.jpg)

## The story in one breath

Deep in the jungle, a research station called **Site-501** ran **Project DODO**: bring back a bird that went extinct before history began, using one clean sample — **SCP-50109802** — pulled out of the Frozen Glacier, older than the ice itself. At 03:12 on the night of Trial 14, the sample did not become a dodo. Three tongues came out of the dark: one that burned, one that moved like wind, one that made more. It broke the tube from the inside, ate every professor in the room, and went out into the trees. Two days later, in a clearing at the edge of the ruins, a clutch hatched.

The prologue is **playable**: seven illustrated cards sandwich a short lab escape where you *are* the reaction — break the containment tube from the inside, chase down the four fleeing professors, and run out through the corridor into the jungle. After that, every run starts as the last egg she left behind.

| The playable breakout — "you are what came out of the tube" | The moment the tube shatters — *CONTAINMENT FAILED* |
|---|---|
| ![Breakout intro card over the lab](docs/images/breakout-intro.jpg) | ![CONTAINMENT FAILED — the four professors run while the objective becomes EAT THE PROFESSORS 0/4](docs/images/breakout-shatter.jpg) |

- Full narrative, character notes, script and archive texts → [`docs/story-notes.md`](docs/story-notes.md)
- Systems, numbers and tuning → [`docs/xenogorgon-mechanics.md`](docs/xenogorgon-mechanics.md)
- Design comparison with the reference game → [`docs/cross-examination.md`](docs/cross-examination.md)

## What's in the game

| | |
|---|---|
| **Playable prologue** | 7 illustrated cards (3 before / 4 after) around a top-down lab breakout: crack and shatter the tube in 5 hits, catch four named fleeing professors (Dr. Halden, Dr. Osei, Dr. Park, Dr. Lindqvist — each with a last line), escape into the trees. ~30–60 s, skippable. The professors **speak in real neural-TTS voices** — murmurs at their benches while the tube holds, a four-voice scream when it bursts, panicked shouts while fleeing and a loud scream when caught and a louder dying scream when eaten — with 12 recorded screams (the owner's recording) layered over the capture, dragged-in and eaten beats — all captioned and panned by where they stand. |
| **Seven-stage lifecycle** | `egg → facehugger → cocoon → nymph → juvenile → matriarch → apex`. As a facehugger you latch onto a host's face; as a cocoon you gestate inside it and **choose a form**; later choices pick a lineage. Form choices are **2-2-3** — two facehugger builds, two cocoon builds, three lineage nymphs — and each lineage has its own apex form. |
| **A matriarch who endures** | **Bigger health pools** by stage — egg 80, facehugger 100, cocoon 130, nymph 170, juvenile 210, matriarch/apex 240 base, before growth upgrades — plus **out-of-combat regeneration**: after 2.5 s without a hit, and while fed, you heal **2.5% max HP/s + 2 HP/s** (shown as **↻ +X/s** beside Vitality), and **food heals ×1.6**. Built so a careful run lasts longer. |
| **Three lineages, 11 upgrades** | Thermal → **Pyre-Maw Ravager**, Mobility → **Stalker-Arachnid**, Brood → **Brood Matriarch**. Upgrades cost biomass, are gated by lineage affinity (10 / 24 / 40), and a run commits to **one lineage** — the other two apexes close. |
| **Twelve trials** | Three chains — exploration, hunt, evolution — paying biomass, ending in **ascension** (victory); after winning you may keep playing. |
| **Nine biomes, three layers** | Emerald Canopy, Sunlit Fernglade, Site-501 Ruins, Thermal Caldera, Frozen Glacier, High Canopy, Sky Ledges, Subterranean Cavern, Thermal Abyss — on the surface, in the cavern and across the sky decks. Sinkholes lead down; updrafts and wind spires lift you up. Weather follows the biome. |
| **A living Site-501** | A fixed lab in the ruins (shattered containment tube, `SCP-50109802` specimen tank, pedestal, outbuildings, five readable terminals) and a perimeter post near the clearing (two more terminals). A **Revenant Dodo** potters around the perimeter post from the start; coming near the lab wakes three dodos and three surviving **Site Researchers** — harmless residents with their own bestiary cards, wander/panic/chatter/cower behaviour, and a last line when caught. The three survivors have **real voices that carry through the ruins**: calm researchers mutter lab lines in their own neural-TTS voices every few seconds — panned to their side of you and muffled with distance, captioned with 🗣️ where they stand; when spooked they yell spoken panic lines — and die with a loud scream when eaten. |
| **13 bestiary creatures** | Eleven hostile kinds — including the **Gigantic Ultra** — plus the **Revenant Dodo** (*Project DODO's Only Success*) and the **Site Researcher** (*Surviving Lab Staff*) — each with lore, weakness, tactics and a drawn portrait; discovery and kill counts persist. |
| **The Prime** | The **Apex Dreadgorgon** — a colossal boss that spawns on a timer and fights with **three tongues**: an *ember* ground slam, a *brood* fan of violet bio-mortars and a telegraphed *wind* dash across the arena. Each has its own colour callout, ring and sound. |
| **The Gigantic Ultra** | The Prime's elder: a horned, club-armed ultra titan roughly 2.5× her linear size, with **health equal to 3 × your maximum health** the moment she wakes — plus the three tongues grown enormous: a wider ember slam (112 + radius, 42 damage, 0.86 s windup), a fan of **twelve** 24-damage brood mortars and a faster, longer wind dash (720 speed, 0.44 s, 78% damage). She wakes **12 s after the Prime is slain**, or on a **late timer (~2 min 40 s)** once no boss is standing (the Prime's respawn waits until she has had her turn) and never respawns; her fall drops **two Apex Cores** and pays **+1500 score / +120 Biomass**. She has her own bestiary card and her own 3D rig. |
| **Monstrous Wings** | A third forelimb type, selectable in the character editor: **Wing Glide** (hold Space while falling), **Wing Beat** (a fresh Space press in mid-air for height), and long **landing hands** that plant on the floor at rest and tuck back along the wing in flight. |
| **The archive** | Seven lab logs read with **J** at terminals in the world, saved between runs, listed in an **Archive** screen (read entries + locked hints). The last one names the Apex Dreadgorgon as the Prime — your mother. |
| **Procedural audio** | No audio files: biome- and weather-reactive wind, rain, insects, drips and growls; synthesised effects for claws, breath, acid, eggs, roars, wing beats — plus the residents' squawks, yelps, whimpers and the wind dash's charge and whoosh; and the professors' **voices**: 90 neural-TTS clips (breakout murmurs, screams, yells, capture cries and dying screams; lab mutterings, panic lines and death screams) plus **12 recorded scream layers** (the owner's own recording: a shriek, a dragged-in scream and a dying wail per professor, layered over the TTS words when they are caught, dragged in and eaten), played through the same pan/muffle/echo chain — capture/eaten screams play hot and close, recorded layers stay un-muffled, all voices pass through a soft limiter — plus a synth fallback if a clip is missing. |
| **Character editor** | Body, crest, palette, limbs — including the monstrous wings — and the 1st/3rd-person view. |
| **Persistence** | Best score, bestiary, appearance, discovered biomes, ascensions, archive logs and prologue-seen are kept in `localStorage`. |

| Site-501 lab props | A researcher and a dodo at the ruins | Wing landing hands |
|---|---|---|
| ![Shattered tube, SCP-50109802 tank and readable terminal](docs/images/lab-props.jpg) | ![Residents at Site-501](docs/images/residents.jpg) | ![Rest pose with the landing hands planted](docs/images/wing-landing-hands.jpg) |

| The Prime's wind tongue (telegraph) | Revenant Dodo card | Site Researcher card |
|---|---|---|
| ![Wind Tongue callout, lane ring and wind streaks](docs/images/wind-tongue.jpg) | ![Revenant Dodo bestiary card](docs/images/bestiary-dodo.jpg) | ![Site Researcher bestiary card](docs/images/bestiary-researcher.jpg) |

| The Gigantic Ultra | Gigantic Ultra bestiary card |
|---|---|
| ![The horned Gigantic Ultra cresting the ridge, boss bar reading GIGANTIC ULTRA 720/720](docs/images/ultra.jpg) | ![Gigantic Ultra bestiary card — The Ultra — Colossal Apex](docs/images/bestiary-ultra.jpg) |

## Play it

**Requirements:** Node 20.19+ (or 22+) and a modern desktop browser with WebGL.

```bash
npm install          # install dependencies
npm run dev          # start the dev server → http://localhost:3000
```

Then open **http://localhost:3000**. On first visit the prologue offers itself; the title has **Prologue** and **Archive** buttons after that.

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server on port 3000 (`--host=0.0.0.0`) |
| `npm test` | Runs the eight `node:test` suites in `src/game/*.test.ts` (102 tests) |
| `npm run typecheck` / `npm run lint` | `tsc --noEmit` |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves the production build |
| `npm run clean` | Removes `dist/` |

> If `npm`/`npx` misbehave on your machine, the same commands work directly through Node: `node node_modules/vite/bin/vite.js --port=3000 --host=127.0.0.1`, `node node_modules/typescript/bin/tsc --noEmit`, and `node --import ./node_modules/tsx/dist/loader.mjs --test src/game/*.test.ts` (list the eight files explicitly — the shell glob is not expanded on Windows).

### Controls

| Input | Action |
|---|---|
| **WASD** / arrows | Move |
| **Mouse** (click to lock) | Look / aim |
| **Shift** | Sprint / climb |
| **Space** | Jump; in mid-air with Monstrous Wings: **Wing Beat**; hold while falling: **Wing Glide**; on the egg: hatch faster |
| **Q** (or Shift + Space while sprinting, once unlocked) | Glacier Leap |
| **LMB** | Claw Slash |
| **RMB** or **T** | Thermal Breath |
| **X** | Acid Spit (from the nymph stage) |
| **R** | Acoustic Roar |
| **E** | Facehugger: latch / release · later stages: lay a brood egg |
| **F** | Lay a flying drone egg |
| **B** | Nest build / scout mode (Enter confirms placement) |
| **N** / **H** | Deposit to larder / reinforce the nest |
| **J** | Read the lab terminal you are standing at |
| **G** | Bestiary |
| **Tab** / **C** | Character & evolution screen |
| **V** | Toggle 1st / 3rd person |
| **P** / **M** / **Esc** | Pause · mute · close / cancel |
| **Prologue cards** | ← → / Space / Enter to move, **Esc** to skip |
| **Breakout** | WASD / arrows move · Space / click attack · Skip (Esc) |

### Test shortcuts (URL parameters)

Handy for jumping straight to a feature (combine with `&`):

| URL | Effect |
|---|---|
| `?prologue=1` | Play the prologue again (3 cards → breakout → 4 cards) |
| `?autostart=1` | Skip the title and start a run immediately |
| `?stage=matriarch` | Start at a life stage: `facehugger`, `nymph`, `juvenile`, `matriarch` |
| `?form=<formId>` | Pick a stage form (e.g. `pyre_nymph`) |
| `?choice=facehugger\|cocoon\|nymph` | Open a form-choice screen |
| `?wings=1` | Set the forelimb to Monstrous Wings |
| `?site=1` / `?site=perimeter` | Teleport to Site-501 / the perimeter post |
| `?boss=1` | Spawn the Apex Dreadgorgon immediately |
| `?ultra=1` | Spawn the **Gigantic Ultra** immediately, straight ahead — with 3× your current maximum health |
| `?hurt=1` | Drop the player to 45% health so you can watch the out-of-combat regeneration (↻ +X/s) kick in after 2.5 s |
| `?trials=12` | Mark the first N trials complete — with `?autostart=1`, `12` shows the ascension screen |
| `?affinity=40` | Grant lineage affinity (unlocks gated upgrades) |
| `?biomass=200` | Grant biomass |
| `?weather=acid_rain\|dense_fog` | Force weather |

### Changing the professors' lines

All of the professors' speech comes from one file: **`src/game/voice-lines.json`**.

1. Edit the line's `text` (the caption) and/or `say` (the words the voice speaks) in `voice-lines.json`. Casting lives at the top of each professor/researcher entry: the Edge TTS `voice`, plus `rate` / `pitch` / `volume` bends (yells and screams get extra bite in `scripts/generate-voices.py`).
2. Re-render the clips:

   ```bash
   pip install edge-tts          # once; needs internet while generating
   python scripts/generate-voices.py --force        # or: --only halden   /   --list
   ```

   This rewrites the 90 TTS clips in `public/voices/` (~1.2 MB). `npm test` includes a check that every line in the JSON has its clip and that no stale clips remain. Capture and eaten moments layer the TTS words with the recorded screams described below (TTS `caught` 1.9 + shriek 1.9, TTS `eaten` 2.0 + dying 2.3, over the gulp; survivor death screams in the run stay TTS at gain 2.2).
3. Refresh the page — captions and audio both read from the JSON, so they stay in sync.

The voices are Microsoft Edge neural voices (free, via `edge-tts`); the generated clips are committed, so **players never need Python or a network**. Four professor voices: **Halden** `en-US-ChristopherNeural`, **Osei** `en-US-AndrewNeural`, **Park** `en-US-BrianNeural`, **Lindqvist** `en-GB-OliverNeural`; three survivor voices for the lab: `en-US-GuyNeural`, `en-US-SteffanNeural`, `en-AU-WilliamMultilingualNeural`. If a clip is ever missing or undecodable, the game falls back to its old synthesised formant-babble voice rather than going silent.

### Recorded screams (the owner's recording)

The capture → dragged-in → eaten beats also layer **raw screams from the owner's own recording** (`Recording.m4a`, 10.4 s of one voice doing eight screams — *not* committed to the repo; only the processed clips are). `scripts/process-screams.py` cuts it at the natural pauses and renders **12 clips: 4 professors × 3 types**, `public/voices/rec_<prof>_<shriek|scream|dying>.mp3`:

| Type | Length | Used when | Layer |
|---|---|---|---|
| **shriek** | 0.5–0.7 s | the tongue latches on (**captured**) | `rec_<prof>_shriek` plays with the TTS `caught` word (TTS gain 1.9, shriek 1.9, bright) |
| **scream** | 0.9–1.3 s | **dragged toward the maw** — "about to get eaten" | queued +0.16 s after the capture (`rec_<prof>_scream`, gain 1.8, bright), ringing on into the chomp |
| **dying** | 2.2–2.8 s | the **chomp** | `rec_<prof>_dying` (gain 2.3, bright) lands with the TTS `eaten` word (2.0) and the gulp |

How the recording is shaped to the game's voice spec:

- **Cuts:** 8 takes — one long wail (0.22–2.90 s), three mid screams (3.15–4.06, 4.21–5.45, 6.39–7.20 s) and four short shrieks (5.65–6.27, 8.47–8.91, 9.29–9.81, 9.92–10.41 s) — each with a little pre-roll/tail and clean fades.
- **Cast:** every professor gets their own take and a rubberband pitch ratio (formants move too, so it reads as a different person): Halden ×0.86 (deepest), Osei ×0.95, Park ×1.04, Lindqvist ×1.08. The three mid takes are spread across the four (Lindqvist reuses Osei's take, pitched up and trimmed) and the long wail is trimmed differently per professor.
- **Waveform → "game threshold":** 95 Hz high-pass, +1.5 dB body at 260 Hz, +3.5 dB presence at 3.2 kHz, 11.5 kHz low-pass, a 12 ms RMS compressor at −20 dB / 3.5:1 and a soft peak limiter — every clip lands at **peak ≈ −0.3 dBFS** and **RMS −12.5…−13.5 dB** (the TTS clips sit at −18…−28 dB RMS, so the raw screams cut through), 48 kHz mono MP3 at 64 kbps, with a 4 ms edge fade.
- **In the mix:** recorded layers use the new `bright: true` option, which keeps the voice low-pass open (~9.5 kHz instead of ~2.6 kHz) so a close scream stays piercing, and **all voices pass through a new soft limiter** (threshold −3 dBFS, 20:1) so the stacked layers (TTS word + shriek + dragged-in scream, then dying wail + word + gulp) add up loud without hard clipping. TTS words still carry the captions; the recorded layers have none.

To swap in a new recording or change the take ↔ professor mapping, edit `TAKES` / `PROFESSORS` in `scripts/process-screams.py` and run (needs `numpy`, and `ffmpeg` on PATH with `libmp3lame` + `rubberband`):

```bash
python scripts/process-screams.py --source "path/to/Recording.m4a"
python scripts/process-screams.py --source "path/to/Recording.m4a" --list      # preview the cuts
python scripts/process-screams.py --source "path/to/Recording.m4a" --only park # one professor
```

## Project layout

```
src/
  App.tsx                 top-level state: which screen/modal is open, the 3-step prologue flow, URL shortcuts
  components/             screens — TitleOverlay, StatusModal, GameHud, BestiaryModal, ArchiveModal,
                          Prologue, PrologueBreakout, EvolutionModal, EvolutionChoiceModal
  game/
    engine.ts             the game loop and every system (player, combat, AI, brood, nests, layers, boss, archive…)
    lifecycle.ts          7-stage ladder, forms, thresholds, latching/gestation/cocoon/egg rules
    evolution.ts          11 upgrades, costs, affinity gates, lineages, forelimb types, computed stats
    quests.ts             12 trials, rewards, ascension
    rules.ts              shared tuning constants and maths (survival, regen, food healing, combat, camera, wings, wind dash, Ultra, biome names)
    story.ts              prologue panels, 7 archive logs, epilogues
    bestiary.ts           13 creature entries + discovery/kill tracking
    worldGen.ts           biomes, chunks, props, Site-501 & perimeter landmarks, cave entrances, sky decks
    models3d.ts           every 3D model built from primitives at load time
    audio.ts              procedural WebAudio: ambience + every sound effect + voice-clip playback
    voiceLines.ts         typed cast + line helpers for the professors' voice clips
    voice-lines.json      the professors' lines, voices and captions (edit here)
    renderer.ts           minimap
    *.test.ts             8 node:test suites (102 tests)
  components/…            see above
scripts/generate-voices.py  rebuilds the 90 TTS clips in public/voices/ from voice-lines.json (edge-tts)
scripts/process-screams.py  cuts/pitches/shapes the owner's recording into the 12 rec_*.mp3 scream layers
public/voices/            102 voice clips (~1.3 MB): 90 neural-TTS lines + 12 recorded scream layers
docs/                     mechanics reference, story notes, design comparison, images
floorplan/                generated architecture map (by the floorplan skill; not tracked by git)
```

## Docs

- **[Story notes](docs/story-notes.md)** — the story bible: timeline, cast, the three tongues, the prologue script, the playable breakout beat sheet, all seven archive logs verbatim, epilogues, bestiary ties, open threads, continuity notes.
- **[Mechanics reference](docs/xenogorgon-mechanics.md)** — current systems and numbers: lifecycle, upgrades & affinity, combat, the Prime's three tongues, the living world, biomes & layers, trials, archive, audio, persistence, debug shortcuts, test coverage, file map, and a short "what changed since the first audit" history.
- **[Cross-examination](docs/cross-examination.md)** — the design comparison with the reference game *Morphia* (`fihircio/evolution-game`): what was borrowed, what was deliberately not, and what shipped across the passes (trials, affinity, selection-based evolution, the alien lifecycle, the wings, the story layer, the living Site-501, the Prime's three tongues).
- **[Reference game write-up](docs/evolution-game-mechanics.md)** — the mechanics breakdown of *Morphia* that the cross-examination draws on.
- **Architecture map** — `floorplan/index.html`, generated by the `floorplan` skill (self-ignored by git; run its `open.mjs` script to view at `http://127.0.0.1:4378`). 41 files, 31 parts, 41/41 described.

## Status & known limitations

- **Verified** (17 Dec 2026): typecheck clean, **102/102 tests pass**, production build OK; the playable prologue, archive screens and Site-501 residents were smoke-tested in headless Chrome with no runtime errors. The professor voices were verified through their captions in headless runs (breakout murmurs and shatter screams; lab mutterings at Site-501) with a clean console, and the neural-TTS clips themselves were verified too: the breakout fetched and decoded all 33 professor clips and played real clips through murmurs, the four shatter screams, fleeing yells, a capture scream and a dying scream (not the fallback), Site-501 fetched 57 researcher clips and played a lab line, and in-page decode checks confirmed the scream clips decode cleanly (e.g. halden_eaten 1.87 s, die_1_0 2.33 s). The Gigantic Ultra and the vitality pass were verified in headless Chrome too: `?ultra=1` put **GIGANTIC ULTRA 720/720** in the boss bar (exactly 3× the matriarch's 240 max HP), her bestiary card appeared in the list ("Gigantic Ultra — The Ultra — Colossal Apex", 2 / 13 Fauna Catalogued), her wind dash landed for 33 damage, and after `?hurt=1` the **↻ +8.0/s** chip appeared and HP climbed 108 → 152; console clean. The recorded scream layers were verified in a headless catch as well: Lindqvist's capture played `rec_lindqvist_shriek` over the TTS `caught` word, the dragged-in `rec_lindqvist_scream` followed, and the chomp played `rec_lindqvist_dying` with the TTS `eaten` word; 45 voice clips were fetched (33 TTS + 12 recorded), the clips decoded cleanly and the console stayed clean.
- All models, textures and sound effects are procedural and generated at load time — no sprites, models, textures, music or SFX files ship with the game. The exception is the professors' voices: 102 mp3 clips (~1.3 MB) in `public/voices/` — 90 neural-TTS clips rendered from `src/game/voice-lines.json` by `scripts/generate-voices.py`, plus 12 recorded scream layers cut from the owner's own recording by `scripts/process-screams.py` (the raw recording itself is not shipped). The UI loads three fonts from Google Fonts.
- **Keyboard + mouse only** — there are no touch controls; the playable breakout is keyboard-only and letterboxes on portrait phones.
- Balance is tuned by numbers and smoke tests, not by long hand-playtests; the Prime's wind dash in particular was retuned for readability (0.62 s gather, ~248-unit reach, 65% slam damage, 1.35 s miss recovery) and may want another pass by feel. The new vitality numbers (hpBase, regeneration, food ×1.6) and the Gigantic Ultra's 3× health and enlarged attacks are first-pass tuning set from the numbers and HUD readings in headless runs, not long playtests — adjust `ULTRA_*` / `HEALTH_REGEN_*` / `FOOD_HEAL_MULT` in `rules.ts` or `hpBase` in `lifecycle.ts` if the balance feels off.
- Tests cover the pure systems (`rules`, `evolution`, `lifecycle`, `worldGen`, `quests`, `bestiary`, `story`, ambient audio mix). There is no browser e2e suite in the repo — UI flows are checked by hand or with ad-hoc headless renders.
- Floorplan map data and the `docs/` preview captures are development artefacts; `docs/` text is mirrored in this repo, the large PNG captures are not.

## Credits & design lineage

Story, code and procedural art: built for this project. The design of the evolution and quest systems was cross-examined against **[Morphia](https://github.com/fihircio/evolution-game)** (`fihircio/evolution-game`) — see [`docs/cross-examination.md`](docs/cross-examination.md) for what was borrowed, what was changed and what was left out.

*Xenogorgon: Glacial Matriarch — Site-501, Project DODO. The dodo was never the mission.*
