# Cross-examination: Xenogorgon vs. Evolution Game

Two games by the same author, examined side by side with the focus on **evolution mechanics** and **side quests**.

**How to read this document.** It is a layered history, not a snapshot:

- **First pass — 12–13 Dec 2026** (§1–§8): written when Xenogorgon was a 27-file prototype. First-pass claims are kept, dated, and updated inline; the "what to bring across / what not to copy" analysis shows what was adopted.
- **Build log — 12 Dec** (§9) and **the lifecycle — 15 Dec** (§10): what was then adopted, with notes where the implementation has since moved.
- **Second pass — 17–19 Dec 2026** (§11): everything shipped after §10 — Monstrous Wings and the landing hands, the Site-501 story layer and playable prologue, the living residents, the Prime's three tongues, the SFX pass, the Gigantic Ultra and the recorded screams — plus the Jungle Campsite humans and livestream (19 Dec) — with the current verified status and the gaps that remain.

"Now" facts were verified on 19 Dec 2026 against code commit `d6ab222` plus the Jungle Campsite pass, the eight test suites, a production build and the floorplan map; anything not re-checked is labelled. The reference game's clone (`fihircio/evolution-game`, at `../evolution-game`) was last touched on 12 Dec and is analysed in [evolution-game-mechanics.md](evolution-game-mechanics.md). Xenogorgon's systems and its story live in [xenogorgon-mechanics.md](xenogorgon-mechanics.md) and the story bible [story-notes.md](story-notes.md); the repo's `README.md` (updated 19 Dec) is the current source for controls, test shortcuts and known limitations.

---

## 1. The two games at a glance

**Now (19 Dec 2026).** First-pass values are in the delta list below the table.

| | **Xenogorgon: Glacial Matriarch** (repo at `repo/`) | **Evolution Game / Morphia** (`fihircio/evolution-game`) |
|---|---|---|
| Stack | React 19 + Three.js, **browser only**, client-side | React + Canvas 2D, Express + WebSocket **server** |
| Size | 46 files / ~45.1k lines in the map; 36 TS/TSX (+ `index.css`, `voice-lines.json`) under `src/` | 13 TS/TSX sources under `src/`, ~5.4k lines |
| Round trip | client-only, no network | server-authoritative `WorldManager`, per-realm lobbies |
| Perspective | first / third person 3D, zoomable | top-down 2D |
| Evolution | 11 biomass upgrades in 3 lineages, **7 lifecycle forms (2-2-3) + 3 apex forms**; affinity-gated; **one lineage per run** | **11 forms in a 5-tier graph**, playstyle-shaped affinity, essence; no upgrades |
| Goals | **12 trials in 3 chains** paying biomass → ascension; optional **7-log archive** and **16-species bestiary** | dynamic biome / elite / growth quests, rebuilt from play state, repeatable |
| Story | **Site-501 / Project DODO**: 7 prologue cards around a playable lab breakout, 7 archive logs, an epilogue | none |
| Cross-run memory | best score, 16-species bestiary, archive 7/7, 9 biomes, ascensions, character design | **client-side mastery log** of unlocked forms, name/pigment; no server save |
| Art & audio | every model, texture and sound built in code; biome-reactive ambience, procedural SFX and **voice clips** for the professors, researchers and camp humans — 118 neural-TTS lines + 12 recorded scream layers (130 mp3s, ~1.7 MB) | creatures drawn in Canvas; **6 WebAudio SFX cues**, no music or ambience |
| World | 9 biomes across 3 layers (surface, cavern, sky), weather, nests, Site-501 and the Jungle Campsite (six humans + livestream) | flat 2D arena; 5 biomes as mechanics; no collision or terrain |

*First pass (12 Dec):* "Xenogorgon has the depth and the persistence but no goals; Evolution Game has the goals and the branching but no memory. Each one is holding the thing the other is missing."
*Now:* both have goals, and Xenogorgon has the memory, the story and an authored arc; Evolution Game is still the tighter, faster "one more run" loop with the more distinct form-to-form playstyles. The difference is less about missing pieces than about **what kind of game each is**: an authored single-player power fantasy versus a lightweight multiplayer arena.

**What the first-pass table said, and what changed**

- **27 files / ~27k lines** → 46 files / ~45.1k lines in the map (36 TS/TSX sources, ~47.8k raw lines including tests).
- **"11 upgrades + 3 evolved forms; forms stack into a loadout"** → still 11 upgrades and 3 apex forms, but the run now also picks **7 lifecycle forms (2-2-3)**, the apexes are **affinity-gated**, and only **one lineage** can reach an apex per run; progression still resets each run. See §2 and §10.
- **"Side quests: none whatsoever"** → 12 trials in 3 chains; see §4.
- **"Cross-run persistence: best score, bestiary, character design"** → add archive, biome discovery, ascension count, prologue-seen. Trials remain per-run by design.
- **Evolution Game "no audio at all"** → wrong: the clone has `src/client/soundFx.ts`, six WebAudio cues (mote, attack, dash, hit, evolve, quest complete), used from `App.tsx`. No music or ambience. Corrected here; it was already documented in `evolution-game-mechanics.md` §4.5.
- **Evolution Game "cross-run persistence: none — dying wipes everything"** → a client-side **mastery log** (`morphia_unlocked_forms`) records the forms you have reached and survives runs; name and pigment persist too. Death still resets the run, and there is no server save. Corrected.
- **"No README / docs outside the repo"** → on 17 Dec the repo gained a `README.md` and a `docs/` folder (images + mirrored documents). See §11.9–§11.10.

---

## 2. Evolution in Xenogorgon — a shop, three lineages, one form

**Now (17 Dec 2026).** The first-pass heading was "a shop with three apex forms". The costs and formulas below were real then and mostly still are; what changed is that the run commits to **one lineage**, each level is **affinity-gated**, and the lifecycle adds a second, **selection-based** layer of forms (2-2-3; §10). The store is still a flat shop; what it feeds is no longer a loadout.

**Where:** `src/game/evolution.ts` (~1,010 lines) — upgrades, affinity, lineage lock and computed stats; the chosen forms and their passives live in `src/game/lifecycle.ts` and are composed by the engine.

- **11 upgrades, flat.** No prerequisites and no tree: an upgrade can be bought once its lineage's affinity requirement is met and biomass is left. Cost is `baseCost + level × costStep`, `null` at the last level. Maxing all eleven costs **1,267 biomass** (unchanged). The three branch cores cost **16 / 28 / 40** — 84 each, **252 for all three** — and reaching tier 3 in one is what unlocks that lineage's apex.
- **Affinity gates every level after the first.** Each upgrade belongs to the lineage of its category (`thermal` / `mobility` / `brood`), and the *next* level asks for affinity before biomass can buy it: **level 2 → 10, level 3 → 24, level 4 → 40**; level 1 is biomass-only, so a fresh run can always start. Affinity comes from acting like the lineage: thermal **+1 per three damaging breath ticks**, acid **+2 direct / +1 splash**; mobility **+1 per 700 px** travelled and **+1 per leap**; brood **+3 per clutch laid**, **+2 per hatch**. `getUpgradeBlockReason` returns `maxed | biomass | affinity | lineage`; the character screen shows the bar and the engine floats the reason in-world. Tuning: `AFFINITY_REQUIREMENT_BY_LEVEL` in `evolution.ts`, `grantAffinityPath(...)` call sites in `engine.ts`.
- **One lineage per run.** At the **nymph** (the fourth rung) the run commits to thermal, mobility or brood. From then on the other two branch cores are **capped at level 2**, so their tier-3 apexes can never be bought; `canActivateForm` allows `base` plus the committed form only, and `commitLineage` keeps the first commitment. In a real run the commitment always arrives first — a tier-3 core costs 84 biomass while the nymph opens at 20 earned — but `isLineageLocked` also derives a lock from `activeForm` as a fallback if a branch hits tier 3 without a prior choice. The choice now costs something.
- **The three apex forms** (reached at tier 3 of the committed branch, mid-run; `playMetamorphosisPayoff` fires):

| Apex | Lineage | What tier 3 adds (on top of the branch's own bonuses) |
|---|---|---|
| **Pyre-Maw Ravager** | thermal | Instant wood destruction; **+75 breath range** (so 385 at tier 3 before Thermal Overdrive), **+0.40 thermal damage multiplier** and **+0.38 cone multiplier** (additive: ×1.94 damage, ×1.74 cone at tier 3), +8% scale, +14 slash bonus |
| **Stalker-Arachnid** | mobility | **Silent movement** (noise 0; enemies' sight ×0.75); **leap damage ×2.2** (base pounce 28 → 62) and **+0.6 s stun**; +12% move speed. Leap itself arrives at mobility tier 2 or with Glacier Leap |
| **Brood Matriarch** | brood | **Two drone eggs per lay**; brood damage **×1.35**, drones **×1.55**; **+30 HP**, **+0.25 reflect**; +10% scale. Acid spitters arrive at brood tier 2 or with Spitter Mutagens |

  *Correction to the first pass:* the old "damage ×1.40, cone +0.38 rad, range 235 → 310" mixed base, branch and apex bonuses. The precise values are in the table; the old 310 was tier 3 without the apex's +75.
- **Stats are still formulas, not per-form tables.** The apexes are formula-driven; what changed is that the **stage and chosen forms multiply on top**:
  - `maxHp = (stage hpBase (60–100) + bodyGrowth·15 + broodBranch·20 + (Brood Matriarch ? 30 : 0)) × ∏ form hp multipliers`
  - `moveSpeed multiplier = 1 + mobility·0.09 + (Stalker ? 0.12 : 0) − abdomenPosture·0.06`, then × the stage's `speedScale` and × the chosen forms' speed multipliers (base 275 walking / 210 breathing, ×1.38 sprint, glide, weather).
  - `reflect = spikedCarapace·0.35 + (broodBranch ≥ 2 ? 0.2 : 0) + (Brood Matriarch ? 0.25 : 0)`.
  - Brood: `chase 325 + broodSpeed·45 + mobility·22`; `dps = damage / max(0.32, 0.65 − broodDps·0.07)`; `hatch = max(1.5, 3.2 − broodCap·0.35 − broodBranch·0.2)`; `maxBrood = 5 + broodCap + broodBranch + form bonuses`.
- **The editor was already enormous and is still mostly cosmetic:** 7 feature toggles, 7 nested appearance configs (features, face, mid-body, torso, abdomen, tail, limbs), 7 body sections (plus an "All Parts" view), 35 sliders, 5 pigment presets, three forelimb structures, two hind gaits and 6 preview animations. Four options change combat or traversal: `bodyScale` (up to **+8.1** slash range), `abdomenPosture` (**∓2.1%** speed), `birthingSacEnabled` (lay cycle **1.2 s → 15.0 s**) and `forelimbType` — Monstrous Wings grant traversal (Wing Glide, §11.5) and change no matriarch stat. The body proportions also move the rear egg-laying socket and the camera; the rest (colours, crest, fins, sacs, spines, pads…) is self-expression.
- **Currency:** biomass from kills (**4–35**; dodo 16, researcher 20; apex core **+75**), melting props (**4–12**), trial rewards; uncapped and reset every run.
- **Fixed since the first pass:** `broodCap`'s "+1 max swarm" is no longer display-only. The ceiling is `5 + broodCap + broodBranch + form bonuses` (`MAX_BROOD_TOTAL = 5`), the HUD's `unlimitedBrood` is `false` and shows `Brood n / max`, and egg buttons refuse at capacity; the rules suite pins that explicit caps still validate.

---

## 3. Evolution in Evolution Game — a graph you steer by playing

**State: reference clone at `d66f1f6` (12 Dec), spot-checked on 17 Dec; this section is the first-pass analysis, with the reference's deeper numbers in [evolution-game-mechanics.md](evolution-game-mechanics.md).**

**Where:** `src/shared/gameConfig.ts` (`FORMS`, `PATH_META`, `BIOMES`) + `src/server/WorldManager.ts`.

- **11 forms, 5 tiers.** Auto base run `egg → cocoon → morph` (**100, 100** essence; the egg→cocoon step is forced and takes ~**6.7 s**). The morph then **chooses** one of four tier-4 forms (**200** essence), each of which has one apex (**420**). Total **820 essence**; every evolve zeroes the pool.
- **The four paths are shaped by what you actually do**, not by a menu: **Ferocity** (+4/melee hit, +3/hit taken, +14/kill), **Agility** (+1 per 260 px, +6/dash), **Vitality** (+4/shield cast or absorb, +2/unshielded hit), **Bioluminescence** (+2–8/ability cast, +5/affinity mote).
- **The branch gate** offers your top affinity always, plus any path at **≥ 14 points**, plus any path at **≥ 60 %** of your top score. All-zero affinity **forces Razor Stalker** — a quiet default so the player can never be stuck.
- **Stats are per-form literals**, not formulas: HP **90 → 460**, speed **55 → 345**, radius **19 → 40**; each form owns a primary and a secondary ability with cooldowns between **0.38 s and 7.0 s**. Apexes are the same tier-4 archetype with wider numbers.
- **Evolving is a reward moment:** the new form arrives healed to **≥ 80 %** of its larger health pool, and it arrives with a new ability kit.
- **Biomes feed the build:** five biomes each grant an affinity boost and a buff — marsh +25 % cooldown recovery, caldera +20 % attack, crystal +20 % damage resistance, spires +22 % speed, meadow a regen sanctuary. Six cosmetic `pigments` recolour the creature.
- **No upgrades, no XP, no levels, no shop, no prestige.** Progression is essence + form choice only. There is **no story**: no NPCs, no dialogue, no fiction beyond the names.
- **Audio:** six synthesised WebAudio cues (`soundFx.ts`: mote collect, attack, dash, hit, evolve, quest complete) with a mute toggle; no music or ambience. *(Corrected from the first pass's "no audio at all".)*
- **Cross-run memory:** only a client-side "mastery log" (`morphia_unlocked_forms`) of forms reached, plus name and pigment. The realm itself is in server RAM and is lost on restart. *(Corrected from the first pass's "none".)*
- ⚠️ The evolution modal's "Skill Power × 1.85" is **display-only** — nothing on the server matches it.

---

## 4. Side quests — now both games have a goal system (different shapes)

**Now (17 Dec 2026).** The first-pass heading was "one game has a system, the other has none". Xenogorgon has had **12 trials in 3 chains** since 12 Dec; the comparison is now about **shape**, not existence.

**Xenogorgon: 12 trials in 3 chains of 4.** `src/game/quests.ts` holds `QUEST_DEFS` as data; the engine owns the log and feeds it from events (`advanceQuests(metric, amount)`), not from a per-tick recompute. Only the first unfinished trial in a chain counts, so one event can never complete two steps of one chain.

| Chain | Trials (target → biomass) | Total |
|---|---|---|
| **Exploration** | 3 biomes → 25 · 3 more → 45 · enter the caverns → 35 · reach the sky → 50 | 155 |
| **Hunt** | 5 kills → 25 · 10 more → 45 · 3 elites → 60 · slay the Apex Dreadgorgon → 150 | 280 |
| **Evolution** | 2 upgrades → 30 · hatch 3 brood → 40 · 3 more upgrades → 60 · reach an apex → 120 | 250 |

- **Trial rewards are the evolution currency:** 685 biomass in total, a little over half of the **1,267** needed to max all 11 upgrades (and affinity gates, not biomass, are the real brake on the late tiers).
- **A win condition:** completing all twelve triggers a `'victory'` phase with the **Ascension** screen, the archive-aware epilogue and *Keep Playing*. The run no longer can only end in death.
- **It persists what is meta and resets what is run:** biome discovery and ascension count persist (`xenogorgon_biomes_v1`, `xenogorgon_ascensions_v1`), as do the archive and bestiary; **trial progress is per-run by design**, because the rewards are per-run biomass and a permanently completed trial log would leave a returning player with no goals.
- **HUD:** a collapsible **Trials** card (one row per chain, progress, `+N Bio`), a 9-pip biome strip, `Logs n/7` and the lineage affinity readout with the committed path marked. Completion toasts are keyed by `questBanner.seq`.
- **Around the trials:** a **12-species bestiary** (discovery at ≤ 440 units, kills and discovery persisted) and a **7-log archive** give two more optional collection loops; the archive's completion changes the epilogue's closing sentence.

**Evolution Game: a live, server-built quest system.** `WorldManager.buildPlayerQuests()` derives three quests from six flat player fields and **rebuilds them 20 times a second** for every player:

- **Biome** — "explore the target biome" 0/1 **+45** (random target, rerolls), plus "roam 3000 px" **+45** repeatable.
- **Elite** — any 2 kills **+35** → 1 elite **+65** → 2 elites **+95** → guardian **+150**, repeatable forever.
- **Growth** — 8 motes **+25** → hatch **+40** → reach tier 4 **+75** → 18 motes **+55** repeatable.
- Side rewards outside the tracker: **+35** per new biome, **+100** for all five, **+28** per elite, **+40/+75** for hatching / evolving.
- Completion adds essence, doubles the score and emits a banner ("+N ESS"). Quest essence **is** the evolution currency: about **755 one-shot essence** against **820 needed** — and three biome discoveries (105) already cover egg→cocoon (100), so **exploring outpaces fighting**.

**How the two compare now.** Both make the goal loop pay for evolution. Evolution Game's quests are **state-derived and repeatable**: they adapt (random biome target, endless elite ladder) and are rebuilt continuously, which is what gives its 2D arena its "one more run" pull. Xenogorgon's are a **fixed, finite script** — same twelve, same order, event-driven and tested, with a real ending — so they create a clear authored arc but not a replayable one; and they remain **less choice-driven than Evolution Game's**: no random targets, no repeatables, no alternate branches, and no narrative choice inside them (Xenogorgon's narrative is in the archive and prologue, not in the trials). Xenogorgon's trial design also has one soft spot: because every kill advances `kills`, the harmless residents count toward "Slay 5 creatures" (§11.3).

**Where Evolution Game is weak** (unchanged): definitions are **hard-coded** `if/else`, not data; `rewardEssence` is displayed but never read back; the quest list is **recomputed 20×/s** per player instead of being driven by events; and it all vanishes when the session ends.

---

## 5. What each one is doing better

**First-pass scorecard, updated.** Each line is a claim from 12 Dec with its status on 17 Dec.

| First-pass claim | Status now |
|---|---|
| **X** Evolution changes the body, not just a number | **Held and widened:** 7 lifecycle forms + 3 apexes + wings change the rig, the size, the traversal and (for apexes) the combat. But forms mostly re-stat/re-skin one kit — Evolution Game's forms each own a different ability kit. |
| **X** Formulas, not tables | **Held for the apexes**, with stage/form multipliers composed on top. The seven stage forms are deliberate small literal tables — a readable trade-off for seven designed choices rather than a big graph. |
| **X** A run has an end-state fantasy — apexes stack into a loadout | **Changed for the better:** one lineage per run, so the run ends as *your* apex; the 7-stage ladder and the ascension give the run a shape from egg to ending. |
| **X** Cross-run memory | **Held and widened:** bestiary 12, archive 7, 9 biomes, ascensions, best score, character design, prologue seen. |
| **X** Enormous, expressive character editor | **Held**; gained wings and a limbs section; still mostly cosmetic. |
| **E** Evolution is a decision with consequences — one path closes the others | **Adopted:** the nymph commitment closes the rival apexes. Evolution Game's gate is still more organic: it *derives* the offered path from play, whereas Xenogorgon asks you to pick a lineage and then rewards feeding it. |
| **E** The game notices how you play — affinity | **Adopted** as affinity gates (10/24/40) feeding the upgrade tree, plus a recommendation on the nymph cards. It gates purchases; it does not derive the form. |
| **E** The payoff moment exists | **Adopted:** full heal, 1.8 s invulnerability, 34-particle burst, roar + hatch, acoustic ripple, camera kick, `METAMORPHOSIS · <form>` callout. Evolution Game still pairs its moment with a whole new kit; Xenogorgon's is a bigger version of the same body. |
| **E** Goals during a run | **Adopted:** 12 trials. Evolution Game's stay dynamic and repeatable; Xenogorgon's are a fixed script. |
| **E** Biomes are mechanics, not scenery | **Still true for Evolution Game.** Xenogorgon's 9 biomes drive weather, hazards, layer access and trial targets, but grant no per-biome affinity buff. |
| **E** Quests and evolution are the same economy | **Adopted:** trial biomass pays for upgrades (685 of 1,267). |

**What the second pass added that the first-pass comparison never asked for:** an authored story layer with a **playable prologue**; a **living Site-501** of harmless, named residents; a boss with a **three-tongue identity**; **Monstrous Wings** with landing hands; and a deep **procedural audio** pass. None of these were borrowed from Evolution Game; see §11.

---

## 6. What to bring across — adopted, partly, or deliberately not

**Status as of 17 Dec 2026.** The table is kept as written on 12 Dec; the last column records what happened.

| # | Borrow | Where it landed | Status |
|---|---|---|---|
| 1 | **Quests as a real system, data-driven and event-driven** | `src/game/quests.ts` + the *Trials* card | **Adopted (12 Dec).** 12 trials in 3 chains, `QUEST_DEFS`; advanced from game events, not per tick |
| 2 | **An affinity layer over the three branches** | `src/game/evolution.ts` | **Adopted (12 Dec).** Gates at 10/24/40; earned by breath/acid, movement/leaps, laying/hatching |
| 3 | **Close a path when it is chosen** | `evolution.ts` `commitLineage` / `isLineageLocked` | **Adopted (15 Dec), earlier than first designed:** the lineage is committed at the nymph form choice; rival cores cap at tier 2 |
| 4 | **An evolve payoff** | `engine.ts` `playMetamorphosisPayoff` | **Adopted (12 Dec).** Full heal, 1.8 s invuln, burst, roar, ripple, kick, callout |
| 5 | **Quest rewards as the evolution currency** | `advanceQuest` → `grantBiomass` | **Adopted.** 685 biomass of trial rewards against the 1,267 tree |
| 6 | **Biome discovery strip** | 9 pips on the HUD, persisted `xenogorgon_biomes_v1` | **Adopted.** Cavern and sky count as their own biomes, so all nine are reachable |
| 7 | **A win condition** | `triggerVictory` → `'victory'` + **Ascension** screen + *Keep Playing* | **Adopted.** Completing all twelve ends the run in a win; the archive-aware epilogue is a second-pass addition |
| 8 | **Persist quest progress if it is meta** | — | **Deliberately not adopted.** Trials reset with the run because rewards are per-run biomass; biomes, ascensions, archive, bestiary and design persist instead |

**What was not copied, as recommended:**

- **Recomputing quests every tick** — Xenogorgon advances from events; the quests suite pins "one event never completes two quests of one chain".
- **Server authority** — still client-only, no network at all.
- **Displayed numbers that are not real** — the old `broodCap` lie is fixed. The new code adds one field to watch: `affinityBias` on the seven stage forms is declared (1.15–1.25) and checked positive by a test, but the engine never reads it; only `recommends` drives the choice card's badge. Do not promise "forms bias affinity" until it is wired.

---

## 7. Bugs worth fixing on both sides while the hood is open

**Xenogorgon side — first-pass findings, status on 17 Dec:**

| First-pass finding (12 Dec) | Status now |
|---|---|
| `renderer.ts` ~86 % dead; `renderGameScene` (2,534 lines) and `renderCharacterPreview` imported by nothing | **Fixed.** `renderer.ts` is 368 lines and draws only the minimap |
| `package.json` had **no test script** although `node:test` suites existed | **Fixed, then widened.** `npm test` runs `tsx` + `node --test`; the eight suites are audio, bestiary, evolution, rules, worldGen, quests, lifecycle, story (99 tests). The script listed only six until 17 Dec 00:09 — lifecycle and story were added that day |
| `broodCap` "+1 max swarm" was display-only; HUD `unlimitedBrood: true` | **Fixed.** Real cap `5 + broodCap + broodBranch + form bonuses`; HUD `unlimitedBrood: false`; egg buttons refuse at capacity; a rules test pins the cap |
| `@google/genai`, `express`, `dotenv`, `lucide-react`, `motion` imported by nothing | **Fixed.** Runtime dependencies are now react, react-dom, three, vite (+ build tooling); no server or AI packages |
| `metadata.json` still said "2.5D top-down" | **Fixed.** Now "A 3D first/third-person procedural jungle survival game…" |
| (new) `npm test` missed the two newest suites | **Fixed 17 Dec** — the script now lists all eight |

**Evolution Game side — first-pass notes, re-checked where stated; details and line references in `evolution-game-mechanics.md` §6:**

- `tick()` clears `effects` before the broadcast, so ability effects, damage numbers and manual-evolve rings never reach clients (confirmed in the reference analysis).
- Several UI/description numbers are fiction (skill power; "homing" spores that do not home).
- Quests are rebuilt 20×/s per player; `rewardEssence` is never read back.
- No auth; the realm lives in server RAM and restarts wipe it. The client mastery log is never validated server-side.
- **Correction to the first pass:** the clone's dependency list contains **no `@google/genai`**, and `express`, `ws`, `dotenv` and `lucide-react` are all referenced. The "dead Gemini scaffolding" note no longer applies; what remains is the no-auth/no-server-save observation.

---

## 8. One-paragraph verdict for the design

**First pass (12 Dec), kept:** "Xenogorgon already has the harder half — a procedural 3D world, a creature you can reshape, and a collection that survives death. What it lacks is the cheap half that Evolution Game proves works: a visible next goal, a build decision that costs you something, and a payoff moment when the build lands." The §6 list was adopted, and that part of the verdict is settled.

**Now (17 Dec).** The first-pass gap is closed, and the second pass went well past it: Xenogorgon now has goals, a committed build, a payoff, a story, a living Site-501, a readable boss and wings. The open questions are no longer "which mechanic is missing" but **product questions**: whether the run *feels* good (the wind dash and the whole boss fight are tuned by numbers and smoke tests, not long play), whether a keyboard-and-mouse-only game can reach the audience the story deserves, whether the linear story will carry a second run, and whether a 41-file / ~41k-line game (8 files over 1,000 lines) can keep taking passes at this pace. The next thing worth borrowing from Evolution Game is not a system — it is a habit: **short runs, forms that play differently, and an arena that is legible at a glance.** What still should not be copied: the server, the 20×/s quest recompute, and any number on screen that the code does not honour.

---

## 9. What was implemented (2026-12-12)

*Historical record. The whole of §6 (items 1–8) and §7 (Xenogorgon side) was in the code by 12 Dec. Verified then with `npm run typecheck` (clean), `npm test` (**49/49 pass**) and a production build. Notes marked "since" record where the implementation moved; the current test count is 99.*

### 9.1 Trials — the goal system (items 1, 5, 6, 7, 8)

- **New `src/game/quests.ts`** — twelve trials in three chains, data-driven (`QUEST_DEFS`), advanced one at a time per chain, each paying biomass: Exploration 25/45/35/50, Hunt 25/45/60/150, Evolution 30/40/60/120. Total **685 biomass** on top of normal drops, against **1,267** to max the tree.
- **Rewards are the evolution currency** (`grantBiomass`), so exploring and hunting literally pay for evolving.
- **Win condition:** completing all twelve ends the run in a new `'victory'` phase with an **Ascension** screen (`StatusModal`) and a *Keep Playing* button.
- **Biome strip:** nine pips on the HUD, fed by a persisted `xenogorgon_biomes_v1` list.
- **Persistence decision:** biome discovery and the ascension count persist (`xenogorgon_biomes_v1`, `xenogorgon_ascensions_v1`); **quest progress is per-run by design**.
- **HUD:** a *Trials* card (one row per chain: title, progress bar, `+N Bio`), a completion toast keyed by `questBanner.seq`, and the biome strip.
- **Still current on 17 Dec:** all of the above. The card gained `Logs n/7` and the lineage readout; the Ascension screen gained the archive-aware epilogue (§11.2).

### 9.2 Affinity and the closed lineage (items 2, 3)

- **`src/game/evolution.ts`** carries `affinity: { thermal, mobility, brood }` on the run state. Every upgrade belongs to the lineage of its category, and each level after the first needs affinity before biomass can buy it: **level 2 needs 10, level 3 needs 24, level 4 needs 40**.
- **How affinity is earned** (`engine.ts`): thermal from breath ticks that land (1 per 3) and acid hits (+2 direct / +1 splash); mobility from leaps and distance travelled (1 per 700 px); brood from laying (3) and hatching (2).
- **Every refusal explains itself:** `getUpgradeBlockReason` returns `maxed | biomass | affinity | lineage`; the character screen shows the requirement and a current/required bar, and the engine floats the reason in-world.
- **Since 15 Dec — the commitment moved earlier.** The first version said "reaching level 3 in a branch commits `activeForm`; `isLineageLocked` caps the other two branch cores at level 2". That is still what happens mechanically, but the **lineage is now committed at the nymph form choice** (selection-based evolution, §10), which closes the other two apexes; `commitLineage` keeps the first commitment. In practice the nymph choice always comes before tier 3.

### 9.3 The evolve payoff (item 4)

Unlocking an apex form triggers `playMetamorphosisPayoff`: **full heal**, 1.8 s of invulnerability, a camera kick, a 34-particle burst, a roar plus hatch sound, an acoustic ripple, and a `METAMORPHOSIS · <form>` callout. Previously the form simply swapped. **Still current on 17 Dec**; growing into a *life stage* reuses the grammar at a smaller scale (full heal, 1.4 s invulnerability, 26 particles, camera kick, `GREW · <stage>`).

### 9.4 Bugs fixed (§7, Xenogorgon side)

| Bug | Fix | Status 17 Dec |
|---|---|---|
| `renderer.ts` ~86 % dead | Deleted dead render code and helpers; the file is now **368 lines** and only draws the minimap | Fixed |
| No test command despite `node:test` suites | Added `npm test` (`tsx` loader + `node --test`) and `npm run typecheck` | Fixed; now 8 suites / 102 tests (the script listed 6 until 17 Dec 00:09) |
| `broodCap` "+1 max swarm" display-only | Swarm cap enforced through `computeBroodStats().maxBrood`; egg buttons refuse with *Swarm at capacity*; HUD shows `Brood n / max` | Fixed; verified in code and the rules suite |
| Six dependencies nothing imports | Removed `@google/genai`, `express`, `dotenv`, `lucide-react`, `motion`, `@types/express` | Fixed |
| `metadata.json` said "2.5D top-down" | Rewritten for the 3D first/third-person game | Fixed |

### 9.5 Tuning knobs (if the feel is wrong)

- Trial targets and rewards: `QUEST_DEFS` in `src/game/quests.ts`.
- Affinity gates: `AFFINITY_REQUIREMENT_BY_LEVEL` in `src/game/evolution.ts`; earn rates: `grantAffinityPath(...)` call sites in `src/game/engine.ts`.
- Evolve payoff length/strength: `playMetamorphosisPayoff` in `src/game/engine.ts`.
- **Added since:** lifecycle thresholds, hatch/cocoon/gestation timings and the 7 stage forms in `src/game/lifecycle.ts`; Wing Glide and wind-dash constants in `src/game/rules.ts`; the boss's attack timings and resident spawn/panic behaviour in `src/game/engine.ts`; the story, archive and epilogue in `src/game/story.ts`; all sound in `src/game/audio.ts`.

### 9.6 Not verified

The first pass had no browser, so the HUD layout and in-game feel were not seen running: the map's checks, the typechecker, the tests and a production build passed, but the *Trials* card position, the toast placement and the ascension screen deserved a human play-through. **On 17 Dec** the README records headless-Chrome smoke tests of the playable prologue, archive screens and Site-501 residents with no runtime errors — those were not re-run for this refresh, and the repo still has no automated browser/e2e suite. The *Trials* card, the form-choice modal, the archive, the boss fight and the whole feel layer still deserve a human play-through.

---

## 10. The lifecycle — an alien ladder under the lineage tree

**Now (17 Dec 2026).** The first-pass version of this section described the seven rungs and the biomass thresholds. Since 15 Dec the ladder also asks **which form** to wear at three rungs — the **2-2-3** choice — and the fourth rung (stage 4), the **nymph**, is where the run commits to a lineage.

**egg → facehugger → cocoon → nymph → juvenile → matriarch → apex**

- **Egg** — the first ~6 seconds of every run. Immobile, invulnerable, no abilities; the camera circles the clutch and `E`, Space or a click shaves 0.4 s off the hatch (never under 1.2 s).
- **Facehugger** — a blind, eight-limbed clamp with a faceplate ringed by eight closing clamps, a hooking tail and sticky under-setae. It can **clamp onto a living creature's face**: the host is held frozen while a **gestation** bar fills (4.5 s); it can also cling to bark and stone. If the host dies in the grip, the larva still pupates in the corpse.
- **Cocoon** — reached by **bursting out of a host** (the host dies, the run bursts out of it; **+12 biomass**, and the way to pupate without waiting for 20 biomass) **or** by earning 20 biomass and pupating where it stands. Immobile, shelled (**85 % damage reduction**; 92 % as Iron Chrysalis), 5 s timed, and it **lays a brood clutch** — laying arrives here and never leaves the ladder.
- **Nymph** — six legs, low chitin body, **acid glands** (acid spit arrives here; thermal breath waits for the juvenile).
- **Juvenile** — the full-ish body: thermal breath on top of acid, still too young to nest. Also the first body that can use Monstrous Wings' glide.
- **Matriarch** — the Xenogorgon: roar, leap, nest and the adult brood.
- **Apex** — only by taking the committed lineage's branch to tier 3, exactly as before.

**Growth is driven by biomass earned** (spending it on upgrades never slows growth): **20** → nymph, **60** → juvenile, **130** → matriarch; the apex step is the lineage's tier-3 commitment. Every growth is a moment: full heal, 1.4 s invulnerability, a 26-particle burst, a camera kick and `GREW · <stage>`.

**Selection-based evolution — 2-2-3 forms.** At three rungs the run pauses (the world holds while the choice is open) and asks which form to grow into. A form changes that stage's body, multiplies its stats and adds one passive; the effects accumulate for the rest of the run, and the adult body stays the Xenogorgon, so the choices multiply the kit rather than replace it.

| Rung (when the choice opens) | Forms | What each does |
|---|---|---|
| **Facehugger** (after **10 biomass** earned) | **Clasper** / **Skitter** | Clasper: +15 % HP, +10 % bite, −10 % speed; **1.5× latch hold**, **0.75× gestation**, +15 % latch reach, **clings unseen to cover**. Skitter: **+25 % speed**, +15 % bite, −15 % HP; **0.7× drain interval**, +10 % gestation, −20 % latch reach |
| **Cocoon** (on entering the cocoon) | **Brood Sac** / **Iron Chrysalis** | Brood Sac: **+2 swarm cap**, **2 eggs per clutch**, +5 % HP. Iron Chrysalis: **92 % cocoon armour**, **26-dmg burst shockwave** when the cocoon bursts, +15 % HP |
| **Nymph** (on entering the nymph — stage 4 — **commits the lineage**) | **Pyre Nymph** / **Stalker Nymph** / **Brood Nymph** | Pyre: faster/stronger acid (cooldown ×0.75, damage ×1.15), commits **thermal**. Stalker: **+12 % speed**, +10 % bite, commits **mobility**. Brood: **+1 swarm cap**, +8 % HP, commits **brood** |
| **Apex** (committed branch at tier 3) | **Pyre-Maw Ravager** / **Stalker-Arachnid** / **Brood Matriarch** | The combat apexes from §2 — still reached through the 11-upgrade shop, now closed to the other two lineages |

- **The recommendation is drawn from play:** each form carries a `recommends` path and the choice card badges the one matching the player's highest affinity (the subtitle on the nymph choice names the path and warns that the other two lineages will lock). The **`affinityBias`** field on the forms is declared and tested for positivity, but the engine does not apply it — forms do **not** currently speed up affinity earning. Treat it as data waiting for a use.
- **The design point worth keeping:** the lifecycle and the lineage tree answer different questions — *what body am I in?* versus *what am I becoming?* — and the 2-2-3 forms add a third: *what kind of body at this rung?* The nymph choice fuses the two, which is why the commitment lands there: **choosing what you are is choosing what you will be.** The form stat tables are the one place §2's "formulas, not tables" gives ground; with seven designed forms that is a legible trade.

---

## 11. The second pass: story, living world, wings, the Prime — and the Jungle Campsite (15–19 Dec 2026)

Everything below shipped after the lifecycle work in §10 (15 Dec), and none of it came from Evolution Game. That is the point: after the first pass closed the borrowed gaps, the project spent three days building the things the comparison never asked for — a story, a cold open, a lived-in Site-501, a boss with an identity, a new body plan and a sound pass.

**Timeline (commits, local time):**

| Date | Commit | What shipped |
|---|---|---|
| 15 Dec 22:05 | `037e087` | **Monstrous Wings and Wing Glide** — third forelimb type; lower/faster/slower-falling glide; wing beat; HUD readout |
| 15 Dec 23:03 | `0c0a1dc` | Wing rest pose, **first-person wing redesign**, dt fallback |
| 16 Dec 01:50 | `0dcc680` | **Site-501 story layer**: prologue, 7 archive logs, lab landmarks and perimeter post, title tagline, bestiary rewording |
| 16 Dec 02:04–02:20 | `59f2a48`, `56a34b8`, `7c69d57` | Prologue polish: seven cards using all six motifs, focus trap, small-screen layout, terminal lamps |
| 16 Dec 12:10 | `7a9eea8` | **Playable breakout** + **wing landing hands** |
| 16 Dec 12:26 | `172ce0a` | Landing hands **plant on slopes without float** |
| 16 Dec 12:50–13:02 | `9b9be6c`, `f7493f3` | Breakout gameplay, visual, interaction and accessibility passes |
| 16 Dec 19:50 | `ed76e2f` | **Living Site-501** (Revenant Dodo, Site Researcher) + **the Prime's three-tongue tells** |
| 17 Dec 00:08 | `b5e592b` | Resident voices + wind-dash SFX; telegraph/feel pass; tests then 99; map refreshed |
| 17 Dec | `1cf57b5` | `README.md`, `docs/`, screenshots and the eight-suite test script added; this refresh |
| 17 Dec 01:20–01:55 | `7e5e72a` | **Professor voices, pass 1**: formant-babble synth (`playProfessorVoice`), Site-501 lab mutterings (`updateLabVoices`, panned/muffled/captioned), breakout murmurs/shatter screams/fleeing yells/caught cries with captions, glass/tongue/gulp/escape SFX; `rules` test for pan/fade → 100 tests |
| 17 Dec 17:45–18:20 | `163375f` | **Professor voices, pass 2 — real speech**: 77 neural-TTS clips in `public/voices/` (~1 MB) rendered from `src/game/voice-lines.json` by `scripts/generate-voices.py`; 4 professor voices (Christopher/Andrew/Brian/Oliver) + 3 survivor voices (Guy/Steffan/William); `playVoiceClip` fetch/decode cache + pan/muffle/echo with synth fallback; breakout and Site-501 now speak real lines (captions kept, `· shout` tag dropped); voice-manifest/clip test → **101 tests** |
| 17 Dec 22:55–23:45 | (Ultra & vitality pass) | **Gigantic Ultra and a stronger Xenogorgon**: base health up (egg 80 → facehugger 100 → cocoon 130 → nymph 170 → juvenile 210 → matriarch/apex 240) + out-of-combat regeneration (2.5 s delay, maxHp×2.5% + 2 HP/s, HUD ↻ +X/s) + food heals ×1.6; new `ultra` boss with HP = 3× the player's max at spawn, ~2.5× the Prime's size (~8.9 m rig), enlarged three tongues (ember 0.86 s / 112 + radius / 42 dmg; 12 brood mortars × 24; wind 720 speed × 0.44 s at 0.78× dmg), wakes 12 s after the Prime or on the ~160 s late timer (Prime respawn held while owed), two Apex Cores + +1500 score / +120 biomass, own bestiary card (13 entries) and minimap marker; debug `?ultra=1` / `?hurt=1`; tests → **102** |
| 17 Dec 18:30–18:55 | (loud-scream pass) | **Professor voices, pass 3 — louder capture/eaten screams**: an `eaten` dying scream per professor ("AAAH—!", "NOOO—!", "AAARGH—!", "AAAH—!") + a re-cast `caught` cry; per-survivor death screams for the run (`die_*`); generation bends rate/pitch/volume harder; playback hot and near-dry (breakout: capture gain 2.1 @ 0.04, eaten gain 2.35 @ 0.03 over the gulp, shatter chorus 1.5; run: survivor death gain 2.2 @ 0.05); **90 clips, ~1.2 MB**; headless run caught and ate a professor (`park_caught` → `park_eaten`); manifest test covers them → **101 tests** |
| 19 Dec 12:00–13:10 | (Jungle Campsite pass) | **Jungle campers, livestreamers and adventure hunters**: a deterministic campsite a short walk out (two tents, campfire, camera tripod, crates, a clearing of ferns only within 215 units) and six wake-on-approach humans — two **campers** (potter, chatter, bolt < 200, cower < 72), two **livestreamers** (go live when they see the matriarch: `LIVE · JUNGLE CAM` HUD card with viewers, chat, 2 CAMS → 1 CAM, “● REC”, **1K / 5K / 15K** milestones, alert leak 0.55/camera/s, SIGNAL LOST, STREAM ENDED, and **STREAM ENDED · CLIP OUT** +12 alert after a 1K+ peak), two **adventure hunters** (hunt normal game and ignore the matriarch until they see the weird creature: 0.85 s freeze, “That’s… not on any animal show.”, +15 alert, both turn hostile, 14-damage rifle darts at 560 speed with a 0.55 s AIMING tell and 1.65 s cadence); all six eatable/huntable (70/110/150 score, 16/22/26 bio) with 28 new TTS lines (118 TTS + 12 recorded = **130 clips**, ~1.7 MB), 5 new SFX (camera beep, stream chime, chat blip, stream end, rifle crack), `campModels3d.ts` rigs + tent/campfire/tripod, 3 bestiary cards (**16 entries**), `?camp=1`, tests **102 → 105**; README, docs and the map refreshed |
| 17 Dec 23:45–00:15 | (recorded-scream pass) | **Recorded professor screams**: the owner's 10.4 s recording cut into 8 takes → 3 types × 4 professors (shriek / scream / dying; 12 `rec_*` clips, rubberband-pitched per professor, EQ + RMS-compressed + soft-limited to peak ≈ −0.3 dBFS / RMS −12.5…−13.5 dB, 48 kHz mono 64 kbps, 134 KB); breakout layers them over the TTS words and gulp (capture: TTS `caught` 1.9 + shriek 1.9; +0.16 s: scream 1.8; chomp: TTS `eaten` 2.0 + dying 2.3); new `bright` open low-pass and soft voice limiter (−3 dBFS, 20:1); 45 voice clips preloaded; tests stay 102 (audio manifest pins the 12 recorded ids) |

### 11.1 The playable prologue — a new kind of content

**What it is.** On first visit the game offers a three-step sequence (`App.tsx`, `xenogorgon_prologue_seen_v1`): **3 illustrated cards → the playable breakout → 4 closing cards**. The cards are code-drawn SVG scenes across six motifs (`site`, `dodo`, `trial`, `tongues`, `breach`, `clutch`) — Project DODO's mandate, the sample that did not become a dodo, the glass bulging, the three tongues, the breach, the clutch in the clearing — with keyboard navigation, focus trapping, reduced-motion support and a skip. The sequence is replayable from the title's **Prologue** button and skippable.

**The breakout** (`PrologueBreakout.tsx`, a self-contained Canvas 2D vignette in a 1,200 × 680 lab, not the 3D engine) is a short top-down hunt in three beats, with WASD/arrows to move and Space/click to attack, an objective card, a Skip button and Esc:

1. **Break the tube** — you are inside Trial 14's containment tube. Five hits at 20 integrity each shatter the glass (cracks, shards, a flash, `CONTAINMENT FAILED`).
2. **Eat the professors 0/4** — Dr. Halden, Dr. Osei, Dr. Park and Dr. Lindqvist flee around the lab; each has a last line (Halden: *"It does not read as a seed…"*; Osei: *"The dodo was never the mission."*; Park: *"Tube 3 is gone from the inside."*; Lindqvist: *"Subject is in the trees."*), a toast on being caught, and a grazing contact that auto-bites after a short cooldown.
3. **Get out** — with all four eaten, run for the corridor gap at the right edge; the screen washes green and reads `INTO THE TREES · YOU ARE OUT`, then the four closing cards run and hand back to the game.

The README estimates **~30–60 s**; it is keyboard-only and letterboxes on portrait phones. It is a deliberate genre shift (2D top-down) and it is the first thing in either game that is **authored narrative made playable**.

**How it relates to the comparison.** Neither game had this at the first pass: Evolution Game has no fiction at all, and Xenogorgon had a one-line premise. It is not a borrow, and it changes what the comparison measures: the first pass asked which game's *systems* were deeper; the prologue reframes the run as a story you are already inside — you are the last egg of the Prime, the boss is your mother, and the three tongues you will choose between are the ones that came out of the tank. It also gives the player the power fantasy **once before the run begins**, which is a different job from the evolve payoff (which re-earns it mid-run). The prologue's images are the ones the README uses as its opening (kept in `docs/images/`).

**Honest limits.** The prologue is **linear**: seven cards, one breakout, no choices, no branches; the professors' last lines are flavour, not decisions. It is skippable and separate from the run (not integrated into a new-run flow after the first visit), and its breakout is a one-off mini-game — none of its mechanics (tube integrity, professor AI, auto-bite) are tested; `story.test.ts` covers the panel data and the `pre`/`post` split, not the screens.

### 11.2 The story layer and the archive — narrative in a survival roguelike

**What shipped.** `src/game/story.ts` (230 lines) holds the whole fiction as data: the 7 prologue panels, **7 archive logs**, and `ascensionEpilogue(read)`.

- **Site-501 / Project DODO / SCP-50109802.** The lab came to revive the dodo from a sample older than the ice; at 03:12 on Trial 14 the sample built "a body of its own in ninety seconds" with three tongues — "One burns. One moves. One breeds." — and left through the trees. Two days later, a clutch in the clearing; the player is the last egg the Prime left behind.
- **Seven logs, read in the world with J.** Five sit on terminals at Site-501 (*Project DODO — Mandate*, *SCP-50109802 — Recovery*, *Trial 14 — The Reaction*, *Containment Breach — 03:12*, *Apex — The Prime*); two sit at the perimeter post (*Field Note — The Clearing*, *Recovery Order — Site-501*). They are placed exactly once per seed (pinned by three worldgen tests) and read at the terminal with **J**, which opens the reading pane and saves progress (`xenogorgon_archive_v1`). The title's **Archive** button opens the full 7-entry screen with read entries and sealed hints.
- **The world carries the story too:** the lab is a fixed landmark in the Site-501 Ruins — the shattered tube, the `SCP-50109802` tank, the pedestal, five readable terminals, outbuildings, crates, barricades — and the perimeter post stands a short walk from the clearing. The title carries the tagline *"They came to bring back a dodo. Something older came out of the tank instead — and her last egg is loose in the jungle. Hunt, grow a brood, and take the ruins back."*
- **Bestiary rewords:** the Expedition Tracker is now a **Site-501 Recovery Squad** operative, the boss is **Apex Dreadgorgon / "The Prime — Colossal Apex"** ("What came out of Tube 3… the mother of the clutch in the clearing, and she is still looking for her last egg"), and the two new entries (§11.3) carry the Site-501 story directly.
- **The ending remembers what you read:** the Ascension screen shows `ascensionEpilogue(archiveRead)` — one paragraph if all seven logs are read ("You have read every page Site-501 ever wrote about you… the three tongues are one"), another if not ("…along with whatever Site-501 never got to write down").
- **The fiction is structurally load-bearing, not decoration.** The three lineages are the three tongues (thermal = burn, mobility = wind, brood = more); the boss's three attacks (§11.4) are the same three; the Hunt chain's last trial is *Dreadgorgon Slain* (+150); the archive's last entry reveals the Prime is still looking for her last egg — the player. The first pass's "evolution mechanics" axis has been given a narrative spine.

**Honest limits.** The story is **linear and delivered almost entirely as text** — cards and terminal logs, no dialogue, no choices, no cutscenes inside the run. The archive is optional and changes only the epilogue's closing sentence. It is a strong lore layer for a roguelike, not yet a branching narrative; a second run replays the same seven cards and seven logs.

### 11.3 The living Site-501 — a third kind of encounter

**What shipped.** Two new harmless kinds, bestiary **10 → 12** at that pass (`bestiary.ts` now carries 16 entries, after the Ultra and the camp pass), models, spawns, bestiary lore and a full behaviour and voice set:

| | **Revenant Dodo** | **Site Researcher** |
|---|---|---|
| Who | *Project DODO's Only Success* | *Surviving Lab Staff* |
| Bestiary / threat | 11th entry; threat **None** | 12th entry; threat **Harmless** |
| Where | One potters around the **perimeter post** from the start of every run; three more are in the **Site-501 yard** | Three, at the Site-501 terminals, spawned the first time the matriarch comes within 1,150 units |
| Calm | Potters near home at ~44 speed, pausing to peck and wander | Keeps to the terminals at ~38 speed |
| Spooked | Waddles off at ~172 speed from 165 units; **BAWK!** / **BAWK BAWK!** / **…kweh.** / **BAWK?**; squawk and flutter | Bolts at ~162 speed from 200 units, chattering at random — *"Get back in the tube—"*, *"Halden? Is that you?"*, *"I was in the east wing, I heard nothing—"*, *"No no no, not again—"*, *"The dodo was never the mission!"* |
| Cornered | — | Within 78 units: freezes, shields their head and **whimpers**; the chatter continues on its cooldown |
| If eaten | **+16 biomass / 60 pts**, `…dodo.`, gulp | **+20 biomass / 90 pts**, `…I was in the east wing…`, gulp |
| Bestiary tactics | *"It waddles off in a panic… It is the whole reason Site-501 exists — do with it what a matriarch does."* | *"They freeze and shield their head once you are close… Corner one for a little biomass — and the last lab gossip they have left."* |

- Residents **stay put for the whole run** (they are exempt from the distance despawn) so the living Site-501 survives a cave trip. The site spawn fires once per run; the perimeter dodo is placed at run start.
- **Why it works as enemy design.** It is a third encounter class — hostile, ambient hostile, and **harmless, named, reactive** — and it does what a lone hostile roster cannot: it gives Site-501 interiority (a lab that still has people and a bird in it), gives the bestiary a non-combat register, gives the audio a non-monster palette (squawks, flutters, yelps, whimpers, gulps), and hands the player a moral beat that the mechanics do not force: you can simply walk past. Evolution Game's fauna are all targets (grazers through guardians, respawning on death); none of them have a last line.
- **Honest limits.** There is **no consequence to sparing or eating them**: no trial, no reputation, no epilogue variant, no reaction from the Prime or the archive. Worse, the incentive bends the other way — every kill advances the Hunt chain's `kills` trials (including dodos and researchers), and their biomass (16 / 20) is higher than most hostile creatures (stalker 4, spitter 6, cave stalker 8, brute 10). The story calls the dodo the whole reason Site-501 exists; the systems say eat it. That tension is a hook waiting to be used.

### 11.4 The Prime's three tongues — a boss with an identity

**What shipped.** The Apex Dreadgorgon now fights as **the Prime**, with three distinct attacks, each with a range band, a visual tell, an audio tell and a callout. She spawns on a timer (85 s, then every 115 s) only while the player is on the surface and exposed: not inside a nest, with no sheltered or high-vantage nest, and not up in the sky or canopy.

| Tongue | Band | Tell | What it does | Recovery | Sound |
|---|---|---|---|---|---|
| 🔥 **Ember** — the ground slam | Close, < 120 | Orange callout `🔥 EMBER TONGUE`, 0.72 s windup; the slam lands where you stood when it began | Slam at the marked spot: 88 + player radius, full slam damage, 420 knockback, ending in an orange ring | 1.2 s | telegraph cue |
| 🌀 **Brood** — the mortar fan | Mid, 120–460 (alternates) | Violet callout `🌀 BROOD TONGUE`, 0.65 s windup | **Eight** violet bio-mortars in a 360° fan, 260 speed, 18 damage each, 1.7 s life | 1.6 s | telegraph cue |
| 🌪 **Wind** — the dash | Mid, 120–460 (alternates) | Teal callout `🌪 WIND TONGUE`, **0.62 s gather**, 14 wind streaks marking the lane, a ring at the reach, streaming trail | **0.40 s dash at 620 speed (~248 units)**, 65 % of slam damage, 380 knockback | 1.35 s on a miss / 1.5 s on a hit | rising charge hiss → ripping whoosh with a doppler body |

- **The cycle:** close range always wakes the ember tongue; mid range alternates, starting with the wind dash and then the brood fan. The wind tongue was the last added and was retuned around named constants so it reads before it hits and leaves her open afterwards — the README calls it out as the attack most likely to want another pass by feel.
- **The tells are redundant by design:** colour (orange / violet / teal), a text callout with an emoji and a distinct sound for all three; the wind tongue additionally draws its lane of streaks and the ring where the dash will reach, and the ember slam lands with an orange ring at the mark. A player who only reads colour, only reads text or only listens can all learn the fight.
- **It is the fiction made mechanical.** The story's three tongues — "One that burned. One that moved like wind. One that made more." — are the Prime's three attacks, the player's three lineages and the three lineages' apexes. The bestiary's tactics text teaches the fight ("Read her three tongues…"), the archive's Trial 14 entry is the boss's design doc, and the prologue card that introduces the tongues is the tutorial.
- **Honest limits.** The wind dash's *feel* is the least verified thing in the game: the unit test pins readability constants (windup 0.55–0.9 s, ~248 reach, damage under a slam, recovery ≥ 1 s), not dodgeability; the balance is tuned by numbers and smoke tests, not long play.

### 11.5 Wings and the landing hands — the body plan becomes a mechanic

**What shipped.**

- **Monstrous Wings** — a third forelimb structure in the editor (`raptorial_2finger`, `legacy` classic claws, `monstrous_wings`), replacing the claw forelimbs with bat-like arms and tattered membranes. It is a **traversal** choice, not a stat choice: no matriarch stat moves when the forelimbs change (a test pins that), and the default is still raptorial.
- **Wing Glide** — hold Space while falling (once you are past 8 units of height, versus 35 for the base canopy glide): gentler fall (150 vs 190), slower sink (capped at 40 vs 85), and faster forward motion (×1.55 vs ×1.28). It is strictly better than the base glide on every axis, and the rules suite pins that comparison.
- **Wing Beat** — a fresh Space press in mid-air drives the wings down for a burst of height (impulse 85, 1.6 s cooldown), with a flap animation, particles, a `WING BEAT` callout, a ripple and a synthesised beat.
- **First-person wings** were redesigned (23:03 commit): a dark spar, finger spars, hooks, two nails and a big curved wrist claw framing the lower corners of the view, with tattered membranes; third-person shows the full wings furled over the flanks at rest and extended in glide.
- **Landing hands** — the wings end in long two-segment forelimbs (0.90 m + 0.84 m) with two-finger raptorial claws. At rest they **plant on the floor and brace the body** (palm around 0.37 m up, 0.62 m forward, 0.86 m outboard); while gliding or beating they **fold back along the leading edge**; the two poses blend over wing spread 0.34–0.6 and are solved with a baked two-bone IK, with the target lifted mid-swing so the claws clear the ground. The floor is taken in body-local space, so the planted hands **follow the terrain's pitch on slopes** instead of floating (fixed 16 Dec).
- **Only the adult body**: the engine gates wings on the `matriarch` life body, which the juvenile and matriarch rungs share — a facehugger, cocoon or nymph cannot glide. The HUD swaps *Canopy Glide* for *Wing Glide* and adds the wing-beat prompt when applicable.

**How it relates to the comparison.** Evolution Game's character expression is six cosmetic pigments; the first pass praised Xenogorgon's editor as "self-expression, even if mostly cosmetic". The wings move one editor option across the line from look to **traversal**, paid for with a bespoke rig (third-person wings, hands, IK, first-person view, landing and tuck poses). It deepens the "evolution changes the body" claim and the second-pass theme: the body is the game. **Honest limits:** the wings carry **no cost, unlock, trial or upgrade** — they are a free editor choice from the first run, more customization than evolution reward; the tests pin constants, not the rig or the IK; and the hands were iterated visually (captures in `docs/images/wing-landing-hands.jpg` and `wing-hand-close.jpg`), which is exactly the kind of polish that is easy to regress without a visual test.

### 11.6 The sound pass — voices for a world that now has residents

**What shipped.** Seven new synthesised effects (audio files were only added later — the professor TTS clips): **dodo squawk** (two nasal sawtooth notes, "baw-KAW"), **dodo flutter** (soft band-pass puffs), **researcher yelp** (a wobbly, formant-filtered triangle sweep), **cornered whimper** (low triangle with tremolo), **resident gulp** (a small sine 185→62 Hz swallow), **wind-tongue charge** (an airy band-pass hiss rising 320→1750 Hz over 0.58 s) and **wind-dash whoosh** (a 2200→300 Hz noise rip plus a falling 520→120 Hz doppler body). They join the earlier procedural set (wing beat, claws, breath, acid, eggs, roars, ambience).

**Why it matters.** The residents' voices are the first non-monster sounds in the game, and the wind-tongue charge is a *tell*: the Prime's attacks are now announced on redundant channels — colour, a text callout and a distinct sound for all three, with a marked lane for the wind dash and an impact ring where the ember lands. The audio is a system, not a cue sheet: the ambient bed follows biome, weather, layer and phase, ducks when a modal is open and silences on game over — five tests pin that mix. Evolution Game's six cues have no ambience at all; both games are file-free, but only one of them uses sound to tell you what is about to happen.

**Honest limits.** `audio.test.ts` covers the **ambient mix profile** and (since pass 2) the **voice-line manifest / clip set**: none of the synth SFX, no engine-level audio behaviour and no playback synthesis is tested, and loudness/mix balance was not measured by ear. Audio is still the least-tested subsystem per line of code.

**The professor-voice passes (after this refresh's first pass).** The owner then asked for the professors' voices to be hearable in the lab — and, after hearing pass 1, asked to replace the gibberish synth with real speech (TTS) so the doctors' lines could actually be understood and edited. **Pass 1 (`7e5e72a`)** added `SoundEngine.playProfessorVoice` (sawtooth → two moving formant band-passes, vowel hops, vibrato; distance muffle + hall echo + pan), the Site-501 lab voice layer, the breakout murmurs / four-voice shatter screams / fleeing yells / caught cries with DOM caption bubbles, and supporting glass/tongue/gulp/escape SFX. **Pass 2 (neural TTS, 17 Dec evening)** replaced the babble as the primary voice: 77 pre-rendered Microsoft Edge neural-TTS clips in `public/voices/` (~1 MB) are rendered from `src/game/voice-lines.json` by `scripts/generate-voices.py` — four professor voices (Halden Christopher, Osei Andrew, Park Brian, Lindqvist Oliver) and three survivor voices (Guy / Steffan / William) for 10 lab mutterings and 6 panic lines, plus each professor's murmurs, yells, scream and caught cry. `playVoiceClip(id, { pan, distance, gain, fallback })` preloads raw bytes, decodes and caches buffers, and plays through the same muffle/echo/pan chain; the synth babble remains only as a fallback if a clip is missing. Captions show the JSON `text` while the voice speaks `say`; the breakout keeps its `breakout-speech` bubbles (with the `· shout` tag dropped) and the run keeps the 🗣️ lab captions. Editing a line is now: change `voice-lines.json` → `python scripts/generate-voices.py --force` → refresh; a test fails if a line's clip is missing or stale. Verified in headless trusted-input runs: the breakout fetched 29 professor clips and played murmured/shatter-scream clips (`halden_scream`, `osei_scream`, `park_scream`, `lindqvist_scream` etc. — decode+play path, not fallback), Site-501 fetched 48 researcher clips and played `lab_*` clips, an in-page decode check read the mp3s cleanly, and the console stayed clean. Pass 3 then raised the clip set to 90 and added the loud capture/eaten screams described below. Limits: the clip audio was not judged by ear in headless; `playVoiceClip`/decode/scheduling have no unit tests (only the manifest + clip set, and the pan/fade maths); TTS quality depends on the Edge voices and is not acted — timbre variety comes from voice choice, rate/pitch/volume bends per line kind, and the synthesis settings; **Pass 3 (loud screams, 17 Dec evening).** After playing the breakout the owner asked for the professors to scream really loud when captured and eaten. Each professor gained an `eaten` dying scream and a re-cast `caught` cry (Halden `AAH—!` → `AAAH—!`, Osei `GET OFF—!` → `NOOO—!`, Park `WAIT—!` → `AAARGH—!`, Lindqvist `NO—!` → `AAAH—!`), three survivor death screams (`die_*`) were added for the run, generation bends rate/pitch/volume harder for screams, and playback is hot and near-dry: breakout capture gain 2.1 (distance 0.04), eaten gain 2.35 (distance 0.03) right on top of the gulp, survivor death gain 2.2 (0.05), shatter chorus gain 1.5. That makes **90 clips (~1.2 MB)**. Verified in headless: the breakout fetched all 33 professor clips and, after a real catch, played `park_caught` then `park_eaten` (plus a murmur, the four shatter screams and fleeing yells); Site-501 fetched 57 researcher clips; new clips decoded cleanly (`halden_eaten` 1.87 s, `die_1_0` 2.33 s); console clean. Limits: the clip audio was not judged by ear in headless; `playVoiceClip`/decode/scheduling have no unit tests (only the manifest + clip set, and the pan/fade maths); TTS quality depends on the Edge voices and is not acted — timbre variety comes from voice choice, rate/pitch/volume bends per line kind, and the synthesis settings; opening the repo now ships ~1.2 MB of mp3 assets, so "every sound is procedural" holds for everything except the 90 voice clips; and the generation script needs `pip install edge-tts` + network (only when lines change).

**The Gigantic Ultra and vitality pass (17 Dec, late evening).** After the voices, the owner asked to make the Xenogorgon stronger — "we keep dying after some time … so I can play longer, or maybe its healing capability is faster" — and to add "a new giant boss enemy with health that is 3× us", appearing "after the Prime is slain, or on a late timer". **Vitality:** `hpBase` rose across the ladder (egg 80, facehugger 100, cocoon 130, nymph 170, juvenile 210, matriarch/apex 240; `maxHpBonus` unchanged, form chain still multiplies); a new pure `stepOutOfCombatRegen` heals `maxHp × 2.5% + 2` HP/s once 2.5 s have passed without a hit and hunger > 5, capped at maxHp, surfaced as a **↻ +X/s** chip beside Vitality; and food/carcass `hpRestore` is multiplied by 1.6 (`FOOD_HEAL_MULT`). **The Ultra:** a new `ultra` enemy kind — a horned, club-armed obsidian/magenta titan with its own `buildUltraRig` (~8.9 m long, ~5.3 m tall, ~2.5× the Prime linearly, with three hanging tongues in ember/brood/wind colours), a 13th bestiary entry and portrait, a rose minimap marker and a `GIGANTIC ULTRA` boss bar. Her HP is snapshotted at spawn as **3× the matriarch's current max HP** (720 at 240 HP), radius 82, speed 84, damage 42, armour 0.55, `aggroState: 'combat'`; she shares the Prime's three-tongue machine with enlarged literals (ember 0.86 s / 112 + radius / 560 knockback / 1.05 s recover; 12 brood mortars at 24 damage, speed 245, life 1.9 s, 1.45 s recover; wind 720 speed × 0.44 s = ~317 units at 78 % damage, +20 padding, 520 knockback, 1.2 s / 1.3 s recover). **Spawn:** one per run; she wakes 12 s after the Prime is slain or on the 160 s late timer, only when no boss is alive and the player is exposed — while the Prime has fallen and the Ultra is owed, the Prime's 115 s respawn is held (`ultraOwed`), so the two never share the field; killing her pays +1500 score, +120 biomass, two Apex Cores and an `eliteKills` tick, not `bossKills`. Debug hooks `?ultra=1` (spawn straight ahead) and `?hurt=1` (drop to 45% HP) were added. Verified in headless Chrome: `GIGANTIC ULTRA 720/720` on the bar at a 240-HP matriarch (exactly 3×); after `?hurt=1`, HP 108/240 with no chip, then **↻ +8.0/s** (240 × 0.025 + 2) and HP climbing 108 → 152; her wind dash connected for 33 (42 × 0.78); the bestiary listed the Ultra card (`2 / 13 Fauna Catalogued`); her rig rendered (screenshot in README); console clean throughout. Limits: she was not fought to the death or judged by ear/feel in headless; the 3×-HP snapshot, regen rates and food multiplier are first-pass numbers; the facehugger latch-burst still one-shots her (the existing exploit); and her tuning literals live in `engine.ts` rather than `rules.ts`.

**The recorded-scream pass (17 Dec, late).** The owner then sent a 10.4 s recording of their own voice screaming (`Recording.m4a`, eight takes) and asked to cut it into a few types, fit its waveform to the game's audio level and layer it into the prologue when the professors are about to be eaten. `scripts/process-screams.py` splits the recording at the pauses into one long wail (2.7 s), three mid screams (0.8–1.2 s) and four short shrieks (0.44–0.62 s), casts one take per type per professor via rubberband pitch (Halden ×0.86 → Osei ×0.95 → Park ×1.04 → Lindqvist ×1.08, with per-professor trims), and shapes every clip with voice-band EQ (95 Hz–11.5 kHz, +1.5 dB @260 Hz, +3.5 dB @3.2 kHz), a 12 ms RMS compressor (−20 dB, 3.5:1) and a soft peak limiter to **peak ≈ −0.3 dBFS / RMS −12.5…−13.5 dB** — the TTS clips sit at −18…−28 dB RMS, so the raw screams cut through — encoded as 48 kHz mono 64 kbps MP3: 12 clips committed (`rec_<prof>_<shriek|scream|dying>.mp3`, 134 KB), the raw recording not. In the breakout: capture plays the TTS `caught` word (1.9) + `rec_<prof>_shriek` (1.9, bright); a game-time `screamQueue` fires `rec_<prof>_scream` at +0.16 s (1.8, bright) so the dragged-in scream runs into the chomp; the eaten block plays the TTS `eaten` word (2.0) + `rec_<prof>_dying` (2.3, bright) with the gulp. Recorded layers bypass the heavy close-up muffle via a new `VoiceClipOptions.bright` (low-pass 9.5 kHz − dist×3 kHz instead of 2.6 kHz − dist×1.7 kHz), and all `playVoiceClip` voices now pass through a soft voice limiter (DynamicsCompressor −3 dBFS, knee 4, ratio 20, attack 2 ms, release 120 ms) so stacked layers add up loudly without hard clipping. Captions remain on the TTS words; the recorded layers have none. Verified in headless Chrome: a catch played `rec_lindqvist_shriek` + `lindqvist_caught`, then `rec_lindqvist_scream`, then `lindqvist_eaten` + `rec_lindqvist_dying`; 45 voice clips were fetched (33 TTS + 12 recorded) and decoded; console clean. Limits: the audio was not judged by ear in headless; all 12 clips come from one voice (pitch and take differences, not four performers); the loudness targets, pitch ratios and limiter are first-pass; the raw recording is a personal file kept outside the repo; and the bright path / limiter / layering have no unit tests.

**The Jungle Campsite pass (19 Dec).** The camp added five synthesised sounds — the two-beep camera REC, a rising three-note stream-start chime, a soft chat blip, a falling two-note stream-end tone and a rifle crack (band-passed noise + low sine thump) — and **28 new TTS human lines** (livestreamer Aria 9, camper Eric 9, adventure hunter Roger 10; `idle` flat, `alert` +10 %/+5 Hz/+12 %, `hype` +18 %/+7 Hz/+18 %, `caught` on the existing caught bend) rendered by the same `scripts/generate-voices.py` into `public/voices/` (118 TTS clips + 12 recorded = **130**, ~1.7 MB). In the engine (`playHumanLine`) they are panned and muffled by the same `computeVoicePan` / `computeVoiceDistance` helpers as the lab lines, captioned at the speaker with a staggered height and an icon, and gated by one shared `campHumanVoiceCooldown` (2.4 s idle / 1.8 s otherwise) so six people do not talk over each other; the first discovery line zeroes it. The manifest test now pins the 28 human clips (three speakers, non-empty groups, unique ids, safe index wrapping) alongside the professors, researchers and recorded screams. Only captions + fetched clips were verified for the human voices — they were not judged by ear, and like the TTS lines before them their mix is set by gain calculation (human lines 0.95–1.2, caught 1.3, over the gulp).

### 11.7 The Jungle Campsite — the world watches back

**What the owner asked for.** "add some human that are camping that we can eat and also hunt for them. Some of them might have cameras to record it online to other people. and some of them are jungle adventure hunting for different type of animal, but not us. until they found a weird creature that was never shown on animal TV shows."

**What shipped.** The deterministic **Jungle Campsite** (`getCampLocation`, canopy/fernglade, 700–920 units out) — two canvas tents, a campfire, a broadcast camera on a tripod, two supply crates and an open clearing (only ferns within 215 units) — plus **six humans who wake the first time the matriarch comes within 940 units**:

| | **Jungle Camper** (×2) | **Livestream Camper** (×2) | **Adventure Hunter** (×2) |
|---|---|---|---|
| Who | Weekend campers; harmless, easy biomass | Livestreamers; harmless but loud — the camera is the threat | Armed hunters who came for deer and boar — "different kinds of animal, but not us" |
| Before you're seen | Potters and chats by the fire ("Pass the beans, would you?"); bolts at 168 inside 200 units, cowers inside 72 | Potters and chats ("Chat, we are live from the Emerald Canopy!"); goes live the moment she sees you | Hunts normal game and ignores you: "Tracks are fresh…", "Nothing but dodos…", "I'm telling you, it's a big cat." |
| When you're found | "What is that—?!" / "Help—!" | "Chat— chat, are you seeing this?!"; films while backing away at 152; "Clip it! Somebody clip it!" | 0.85 s freeze — **"That's… not on any animal show."** — both turn hostile (+15 alert) and open fire: "Open fire—!" |
| What it costs you | — | Alert leaks every second on camera; 1K / 5K / 15K viewers go viral (+10 / +16 / +25 alert; 15K calls in the recovery squad) | 14 damage per rifle dart, 0.55 s AIMING tell, ~1.65 s cadence, kites at 185 units, stops beyond 540 |
| If you eat it | +70 score / +16 bio; "…should've stayed in the tent." | +110 / +22; "…and that's the clip."; the stream loses a camera | +150 / +26; "…not on any animal show." |

The **livestream** is a real HUD system (`hud-livestream`): LIVE · JUNGLE CAM with a title, 2 CAMS → 1 CAM, 👁 viewers, chat ticks and "● REC"; `LIVESTREAM_START_VIEWERS = 240`, then +95 and 5 % of the audience per camera per second (both cameras cross 1K in ~4 s, one in ~7 s); 1K = "CHAT IS LOSING IT", 5K = "CLIP GOES VIRAL", 15K = "THE EXPEDITION IS WATCHING" (and the recovery squad is called). Kill the camera crew and it drops to 1 CAM then **STREAM ENDED · PEAK N**; a feed that loses the matriarch goes **SIGNAL LOST** and ends after 2.5 s; if the peak passed 1,000, the end is **STREAM ENDED · CLIP OUT** with **+12 alert** and "THE CLIP IS ALREADY OUT". All six can be hunted and eaten, have 28 new neural-TTS clips (Aria / Eric / Roger × idle / alert / hype / caught), captions, a gulp + epitaph on death, drawn bestiary cards (16 entries) and 3D rigs/props in `campModels3d.ts`.

**Why it works.** It gives the second pass's living world a second speed: Site-501's residents are witnesses who hide; the campers are witnesses who *broadcast*. The request's joke — a weird creature that was never shown on animal TV shows — became the hunters' line and the bestiary's framing, and the game gives it mechanical weight: being seen is a clock (viewers and alert), and the clock has a lever (eat the camera-holders before 1K). It also turns the player's own actions into content: eat a vlogger and "…and that's the clip."; cut the feed after 1K and the clip outlives her.

**Honest limits.** First-pass tuning from headless readings, not hand play (a two-camera stream is over in ~15–25 s; the hunters never actually shoot animals); the humans are TTS + captions with no recorded screams; the camp is one fixed site per seed, with no dialogue, quest or archive entry, and no consequence for killing the campers beyond score/biomass/alert; the clearing shows as an empty patch on the minimap. See mechanics §13 items 17–18 and §11.10 below.

### 11.8 What this changes about the comparison

- **The first-pass thesis is spent.** Both games have goals; Xenogorgon has the memory, the story and the authored arc; Evolution Game remains the tighter, faster, more repeatable form-switching arena. The project no longer needs Evolution Game as a blueprint — the second pass generated its own direction.
- **What is still worth borrowing from Evolution Game:** (1) **forms that play differently** — every Evolution Game form owns a primary and a secondary ability, while Xenogorgon's forms mostly multiply or reskin one kit; (2) **shorter, more repeatable goal loops** — the dynamic/random/repeatable quest ladder gives its arena its pull, where Xenogorgon's twelve trials are a fixed script; (3) **a small state surface** — the reference's whole game is ~5.4k lines, while Xenogorgon's engine, models and camp cast alone are now ~9.9k, ~11.4k and ~0.7k lines.
- **What the camp adds that neither game had:** Evolution Game's fauna are all targets and Xenogorgon's earlier residents were harmless witnesses; the campsite makes the world *watch back*. The livestream turns being seen into a clock the player can read (viewers, chat, milestones) and a lever they can pull (eat the camera crew before 1K), and the adventure hunters give the premise an on-screen beat ("That's… not on any animal show.") before they become a normal hostile. Neither game has an audience system.
- **What still should not be copied:** the server, the 20×/s quest recompute, display-only numbers, and a run loop that remembers almost nothing.

### 11.9 Verified status (19 Dec 2026)

*Everything in this subsection was checked for this refresh; commands run from `repo/`.*

| Check | Command | Result |
|---|---|---|
| Typecheck | `node node_modules/typescript/bin/tsc --noEmit` | clean, exit 0 |
| Tests | `npm test`, and explicitly `node --import ./node_modules/tsx/dist/loader.mjs --test src/game/audio.test.ts src/game/bestiary.test.ts src/game/evolution.test.ts src/game/rules.test.ts src/game/worldGen.test.ts src/game/quests.test.ts src/game/lifecycle.test.ts src/game/story.test.ts` | **105/105 pass**, 0 fail, 0 skipped, ~1.2 s. Per suite: audio 6, bestiary 3, evolution 20, rules 19, worldGen 15, quests 9, lifecycle 27, story 6 |
| Production build | `node node_modules/vite/bin/vite.js build` | **✓ built** (1.17 s); 46 modules; `dist/index.html` 1.69 kB, CSS 63.82 kB (gzip 12.16 kB), JS 1,627.26 kB (gzip 439.26 kB). The CLI exits **1** because this reporter turns its two warnings — Vite's `__dirname` config-loader notice (`vite.config.ts`) and the > 500 kB chunk warning — into an error; the bundle is written and valid |
| Floorplan map | `repo/floorplan/` (served at `http://127.0.0.1:4378/`; `architecture.json`, `graph.json`, `recent-work.json`) | **46 files, 32 nodes, 46/46 file descriptions**, 6 flows (added "The Jungle Campsite, from campfire to clip out"), an 8-stop tour, 107 links; **104 recent-work change items across 15 tasks**; map counts ~45.1k lines. One open medium health note: "8 files are very large" (models3d and engine largest) |
| Repo state | `git status`, `git log -1` | Code at **`d6ab222`** (18 Dec, recorded screams) + the Jungle Campsite pass (next commit); `README.md` (~30 kB), `docs/` (text + `images/`, now including `camp-cast.jpg`, `camp-livestream.jpg`, `camp-stream-ended.jpg`, `camp-clip-out.jpg` and three human bestiary cards), `public/voices/` (130 mp3s: 118 TTS + 12 recorded, ~1.7 MB), new `src/game/campModels3d.ts`, `?camp=1`; `index.html` refreshed (3D description, favicon, theme colour) and `vite.config.ts` gained `base: './'` for static hosting; the README links `docs/story-notes.md`, `docs/xenogorgon-mechanics.md`, `docs/cross-examination.md` and `docs/evolution-game-mechanics.md` (authored in workspace `docs/` and mirrored under `repo/docs/`). `package.json` lists all eight suites in `npm test` |
| Browser smoke | README records headless-Chrome checks of the prologue, archive screens, Site-501 residents, the professor voices, the recorded scream layering (shriek → dragged-in scream → dying wail), the Ultra spawn/boss bar/bestiary/move set and the regeneration chip. **Re-run 19 Dec for the camp pass**: `?camp=1` spawned all six humans, the vloggers went live (`LIVE · JUNGLE CAM`, 2 CAMS, 240 → 1,030+ viewers, ticking chat), the hunters found the creature ("That's… not on any animal show.", alert 16%) and landed 14-damage shots (HP 240 → 226 → 212) with the AIMING tell; killing four camp humans took the stream LIVE → 1 CAM → **STREAM ENDED · PEAK 316 / FEED CUT — NO ONE SAW IT** (Slain 4, score 360, 76 bio, alert 39%); running out of sight after a bigger audience produced **SIGNAL LOST → STREAM ENDED · CLIP OUT · PEAK 2,830** + "THE CLIP IS ALREADY OUT" (alert 46%); the bestiary read 4 / 16 and showed all three human cards; 28 human voice clips were fetched; console clean. No browser harness lives in the repo |

**What the 105 tests pin:** the pure systems — survival maths, nest/terrain/zoom rules, the Wing Glide comparison and wing-flap constants, the wind dash's readability band, the lab-voice pan/fade helpers, evolution costs/affinity/lineage lock/apex forms, the seven-stage ladder and its seven forms, worldgen determinism and Site-501/perimeter/camp landmark placement (all seven logs exactly once; camp location in canopy/fernglade clear of the other landmarks; two tents, a campfire, a tripod and crates), the camp and livestream tuning (distance nesting, panic/corner radii, hunter ranges and shot cadence, milestone alerts, two cameras reaching 1K faster than one), the 12 trials and their 685 total, bestiary unlock/kill with the 16-entry catalogue (Ultra and the three camp humans included) and the two resident entries, the story data and epilogue variants, the ambient audio mix, the voice-line manifest/clip set (118 TTS incl. 28 human clips, the 12 recorded scream ids and their files), and the vitality pass (out-of-combat regeneration, food ×1.6, Ultra 3× health and spawn timings).

**What they do not cover:** any React component (including the new livestream card and human bestiary portraits); the prologue cards or breakout gameplay; the archive or form-choice screens; resident AI; the camp human AI, livestream state machine or hunter shooting; the boss and Ultra attack loops or their spawn scheduler; the regeneration loop in-engine (only its pure step); the recorded-scream layering, the bright close-up path and the voice limiter; SFX synthesis (including the camera/stream/rifle sounds); the wing rig or landing-hand IK; any browser end-to-end flow. UI and feel are checked by hand or ad-hoc headless smoke renders (README).

### 11.10 Honest gaps, and what to watch

1. **No touch controls.** Movement is WASD/arrows, look is mouse/pointer-lock, and the breakout is keyboard-only; the HUD's ability buttons are clickable but nothing moves the matriarch on a touchscreen. The README says so plainly ("desktop browser with WebGL"; portrait phones letterbox). This is the single biggest reach limit.
2. **Balance is tuned by numbers and smoke tests, not long hand-playtests.** The wind dash is the clearest case: 0.62 s gather, ~248-unit reach, 65 % slam damage, 1.35 s miss recovery — pinned by a unit test for *readability*, retuned twice, but never given a long feel pass. The README says it "may want another pass by feel". The Gigantic Ultra, the bigger health pools, the regeneration rate and the ×1.6 food heal are likewise first-pass numbers set from calculation and HUD readings in headless runs — they were added specifically because the owner kept dying, so the failure mode to watch is the game turning too easy; `hpBase` / `HEALTH_REGEN_*` / `FOOD_HEAL_MULT` / the `isUltra` literals are the knobs.
3. **No browser e2e suite.** The tests are pure `node:test` modules; there is no Playwright/Cypress harness and zero component tests. Every UI flow shipped after §10 — the seven cards, the breakout, the archive, the form-choice modal, the resident behaviour, the three-tongue tells, the recorded scream layering, the Ultra spawn/boss bar/move set, the regeneration chip, and now the camp humans, livestream card and hunter fight — rests on hand/headless smoke checks.
4. **One field is declared but not wired.** `affinityBias` on the seven stage forms says 1.15–1.25 and is checked positive by a test, but the engine never reads it; only `recommends` drives the badge. Forms do not actually bias affinity earning. Either wire it or remove it before promising it.
5. **The residents have no consequence; the campers have a loud one.** Killing dodos/researchers pays 16/20 biomass (more than most hostiles) and advances the Hunt "Slay N creatures" trials; sparing them changes nothing — no quest, no reputation, no epilogue. The camp, by contrast, has a real consequence system: the livestream's viewers and alert, the hunters' call-in, and the clip that outlives the feed. But the campers themselves still just pay score/biomass/alert — no quest, no archive entry, no epilogue line — and there is no "spare the camp" path. The lore's "the dodo was never the mission" vs. the systems' "eat the dodo" is a live design tension.
6. **The story is linear.** Seven cards, seven logs, one epilogue with a two-variant closing sentence; no dialogue, no branches, no choices. The archive is optional and changes only that sentence. A second run replays the same narrative.
7. **Runs have no save/resume.** Persisted: best score, bestiary, appearance, biomes, ascensions, archive, prologue-seen. Not persisted: a run in progress — closing or refreshing mid-run loses it. Reasonable for a short roguelike; worth deciding deliberately.
8. **Code weight is the second-pass tax.** 46 files / ~45.1k lines vs. Evolution Game's ~5.4k; `engine.ts` is ~9.9k lines, `models3d.ts` ~11.4k and the new `campModels3d.ts` ~0.7k; the map's own health check flags "8 files > 1,000 lines" as a medium issue. The tests protect the pure modules, not the giant files or the components.
9. **Docs and onboarding are only just in place.** README and `docs/` landed on 17 Dec; the documents are authored in the workspace `docs/` folder and mirrored into `repo/docs/`, and the README links all four write-ups (including `evolution-game-mechanics.md`). Controls are dense — the README's controls table is long, with separate prologue and breakout schemes — and there is no dedicated controls/help screen in the app; the HUD prompts and the README carry the bindings.
10. **Audio coverage is thin.** Five tests pin the ambient mix, one the voice pan/fade helpers and one the voice-line manifest/clip set (118 TTS clips incl. the 28 human clips, plus the 12 recorded scream ids); SFX synthesis (including the five camp sounds), `playVoiceClip` decode/playback, the `bright` path, the voice limiter, the scream-layer queue, the lab-voice scheduler, the camp-voice scheduler and the breakout audio have no unit tests, and mix/loudness was not measured by ear — the scream levels (TTS gains 1.9–2.3 plus the recorded layers at 1.8–2.3 through the limiter) and the human-line gains (0.95–1.3) were set by calculation and headless playback, not by listening. The voice clips were verified in headless runs (fetched, decoded, played, layered; captions matched).
11. **The Gigantic Ultra is first-pass balance, and the latch exploit now applies to her too.** She was never fought to death in a playtest: her 3× health snapshot, 0.86 s / 112-radius ember, twelve 24-damage mortars, 720-speed dash, +1500/+120 reward and the timing (12 s after the Prime / ~160 s late timer) are set from numbers and checked against the engine state in headless runs. Two known edges: a facehugger can latch-burst her for 999+ damage (same exploit as the Prime, §13 item 1), and her tuning literals live in `engine.ts` rather than `rules.ts`. The regen rate (≈8–12 HP/s at 240–400 max HP after 2.5 s) is the main lever if survival now feels trivial.
12. **The recorded screams are one voice pitched four ways.** All 12 `rec_*` clips come from a single 10.4 s recording of the owner; Halden/Osei/Park/Lindqvist differ by rubberband pitch (±8–14 %) and take/trim choice, not four performers — with several professors screaming at once the shared source is audible under the TTS words. The raw recording is a personal file kept outside the repo (re-cut or swap it with `scripts/process-screams.py --source <path>`); the loudness targets (−12.5…−13.5 dB RMS), pitch ratios and limiter settings are first-pass, and the clips were not judged by ear.
13. **The camp is first-pass, and the stream is fast.** Both cameras live cross 1K viewers in ~4 s and 15K in ~17 s, while the stream leaks 0.55 alert per camera per second; the 15K milestone also hands the recovery squad a free call-in. The hunters never actually shoot animals (hunting is a patrol, a pose and lines), the humans have no leash and are exempt from the distance cull, so a filming vlogger will follow you until she loses sight and the adventure hunters can be led away from camp. The clearing (only ferns within 215 units) reads as an empty patch on the minimap. The balance was set from numbers and headless readings — not hand-played — and every knob is in `rules.ts` (`CAMP_*`, `CAMPER_*`, `VLOGGER_*`, `ADVENTURER_*`, `LIVESTREAM_*`), with spawn offsets in `engine.ts` and rewards in `damageEnemy`.
14. **The human voices are three TTS voices and they are chatty.** Each kind shares one neural voice (Aria / Eric / Roger) across all its lines; the speakers are separated by voice and pitch bend, not by one voice per person. One shared cooldown keeps a single line at a time, but with six humans within chattering range an idle line can still overlap the discovery line or a milestone hype line, and several quick kills can stack captions and epitaphs (a staggered caption height reduces but does not remove overlap). Humans get TTS `caught` lines + captions; only the professors get the recorded scream layers.

**What "done" would look like for the next pass:** a hand-played balance pass on the Prime (especially the wind dash), the Gigantic Ultra (her 3× HP and enlarged tongues), the 2-2-3 choices and now the Jungle Campsite (is a two-camera stream the right length? is 14 damage × 2 hunters fair? does the 15K call-in arrive at the right moment?); a listen-through of the recorded scream layers, the human lines and the voice limiter mix; a decision on the dodo/researcher/camper consequences and on wiring `affinityBias`; one form that genuinely plays differently (a new primary or movement verb, not a stat line); a touch or gamepad input path or an explicit "desktop only" stance; and either a small browser smoke suite or a visual checklist that covers the prologue, breakout, archive, form-choice screens, camp and livestream.

---

*End of the second pass. First pass 12–13 Dec 2026; build log 12 Dec; lifecycle 15 Dec; second pass 17 Dec 2026; Jungle Campsite 19 Dec 2026.*
