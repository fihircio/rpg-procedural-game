# Morphia (`fihircio/evolution-game`) — Mechanics Breakdown

**Subject:** <https://github.com/fihircio/evolution-game> · branch `main` · cloned to `D:\WORKS\2026\20261212_XENOGORGON\evolution-game`
**Commit analysed:** `d66f1f6` "feat: initialize Morphia client and build configuration" (2026-12-12 00:49 +0800), parent `b960188` "Initial commit" (00:46). Only two commits exist; the whole game is one commit (6,345 insertions).
**Method:** every tracked source file was read in full (21 files), then the authoritative server module was **executed** under Node 24.21 with type-stripping and fake WebSocket objects to empirically confirm thresholds, rewards and bugs (results marked *verified*). No part of this report comes from the README (there is none — it was deleted in the second commit) or from commit messages.

---

## 1. What the game is, and its stack

**Morphia** is a real-time, top-down, multiplayer "evolution arena". You spawn as an **Egg** inside a safe circular nursery, absorb glowing Essence motes, are forced through a **Chrysalis Cocoon**, hatch as a **Bio-Morph**, and then branch into one of four affinity paths (Ferocity / Agility / Vitality / Bioluminescence), each with a Tier-4 form and a Tier-5 "Apex" form. All 11 forms are visually and mechanically distinct. There is PvP everywhere outside the nursery, a boss in each of the four outer biomes, three parallel quest ladders, chat, a leaderboard and a minimap.

### Stack

| Layer | What is used | Evidence |
|---|---|---|
| Language | TypeScript, run directly (no compiled output; `noEmit: true`) | `tsconfig.json:24` |
| Client | React 19 + `react-dom` 19, Tailwind CSS v4 (via Vite plugin), `lucide-react` icons, custom **Canvas 2D** renderer | `package.json:23-25,16-18,21` |
| Server | Node + **Express 4** (HTTP + `/api/realms`) + **ws 8** (WebSocket) + **Vite in middleware mode** in dev | `server.ts:2-9,90-103` |
| Build | Vite 8 + esbuild + `tsx` for the dev server | `package.json:7-12,30,33,35` |
| Bundler shim | `vite.config.ts` also copies `src/assets` → `dist/src/assets` (the folder does not exist — dead hook) | `vite.config.ts:13-27` |
| Declared but **unused** | `@google/genai`, `motion`, `autoprefixer` — never imported anywhere | grep over all `.ts/.tsx`: zero hits |
| Game engine | **None.** No Phaser/Pixi/Three. Movement, collision, combat, camera, animation are hand-written | `src/server/WorldManager.ts`, `src/client/worldRenderer.ts` |
| Assets | **None.** Zero image/audio files in the repo; creatures are drawn with Canvas paths, sound is synthesised with WebAudio oscillators | `creatureRenderer.ts`, `soundFx.ts` |

### Entrypoints

- **Client:** `index.html:17` → `src/main.tsx` → `src/App.tsx` (WebSocket client, input, 60 fps render loop, HUD state).
- **Server:** `server.ts:14` `startServer()` → `new WorldManager()` → `worldManager.start()` (20 Hz tick) → WebSocket upgrade on path `/ws`.
- **Single process, single port** (`PORT` env, default `3000`); dev uses Vite middleware so one URL serves both app and socket.

### Folder shape / size

```
evolution-game/
├─ index.html, metadata.json, package.json, tsconfig.json, vite.config.ts, server.ts (97)
└─ src/
   ├─ shared/  gameConfig.ts (409)  gameTypes.ts (221)     ← all balance data + wire types
   ├─ server/  WorldManager.ts (1613)                       ← the entire simulation
   └─ client/  App.tsx (556)  GameHud.tsx (540)  EvolutionTreeModal.tsx (464)
               creatureRenderer.ts (668)  worldRenderer.ts (371)
               TitleLobby.tsx (206)  QuestTracker.tsx (122)  soundFx.ts (129)
               Minimap.tsx (103)  index.css (49)  main.tsx (5)
```

**Total tracked text: 5,707 lines; 5,520 of them TypeScript/TSX** (excluding `bun.lock` 621 lines).

| Area | LOC | Share |
|---|---:|---:|
| Server simulation (`WorldManager.ts`) | 1,613 | 29 % |
| Client rendering (`creatureRenderer`, `worldRenderer`, `Minimap`) | 1,142 | 21 % |
| Client React UI (`App`, `GameHud`, `EvolutionTreeModal`, `TitleLobby`, `QuestTracker`) | 1,888 | 34 % |
| Shared data & types (`gameConfig`, `gameTypes`) | 630 | 11 % |
| Server bootstrap + config/CSS/html | 235 | 4 % |
| Audio synthesis | 129 | 2 % |

### How to run

```bash
cd evolution-game
bun install && bun run dev        # dev script is `tsx server.ts`; open http://localhost:3000
# or: pnpm install && npx tsx server.ts
npm run build && NODE_ENV=production npm start   # vite build → dist, Express serves dist
```

Caveats, stated plainly:
- `npm start` is `node server.ts` (`package.json:9`). That only works on Node ≥ 22.6 (native type-stripping) because the code imports `./x.ts` specifiers and uses `import type`; on Node 20 it throws. The project is clearly meant to be run with **Bun** (`bun.lock` is committed, `tsx` is the dev runner).
- `package.json` pins `typescript: ^7.0.2` (resolves; 7.0.2 installed fine) and `vite: ^8.3.0`; `@types/ws`/`@types/express` sit in `dependencies` instead of `devDependencies`; the package is still named `react-example`.
- **Environment gotcha found while verifying (relevant if you clone onto this drive):** `D:` is **exFAT**, which cannot create symlinks, so pnpm's default linking dies with `ERR_PNPM_EISDIR … undici-types`. Install with `--config.node-linker=hoisted` (and approve the ignored `esbuild` build script if Vite complains). The global npm on this machine is also broken (`npm error MODULE_NOT_FOUND … path-scurry`), and `bun` is absent.
- **Verified by me:** installed deps this way, ran `node node_modules/tsx/dist/cli.mjs server.ts` on `PORT=3111`, and the server boots: `GET /` → 200 (Vite transforms `src/main.tsx`), `GET /api/realms` → `{"realms":[{"name":"main-realm","players":0}]}`, and a real WebSocket `join` works end-to-end (see §7). `node_modules/` (~379 MB, gitignored) was left in place so the clone is immediately runnable; delete it with `Remove-Item -Recurse -Force node_modules` if unwanted. Working tree is otherwise pristine (`git status` clean, HEAD `d66f1f6`).

### State kept

| Where | What | Lifetime |
|---|---|---|
| Server RAM, `WorldRealm` | `players`, `motes`, `critters`, `projectiles`, `effects`, `chatHistory` (≤30), `bossRespawns`, `tickCount` (`WorldManager.ts:118-126`) | Lost on process restart. **No database, no files, no accounts, no auth.** |
| Server RAM, `WorldManager` | `Map<realmName, WorldRealm>`; `main-realm` always exists; empty non-main realms are GC'd after 120 s idle (`WorldManager.ts:1607`) | same |
| Browser `localStorage` | `morphia_name`, `morphia_pigment` (`App.tsx:35-38`), `morphia_unlocked_forms` — a client-side "mastery log" array that is never cleared and never sent to the server (`App.tsx:54-65,255-266`) | survives reloads, cosmetic only |
| URL query | `?realm=<name>` invite links (`App.tsx:24-27`, `GameHud.tsx:91-97`) | — |

There is **no save game**. A disconnect/reload starts a fresh Egg; death starts a fresh Egg.

---

## 2. EVOLUTION MECHANICS (the core)

### 2.1 The one and only source of truth

Everything about evolution is hard-coded in two places:

1. `FORMS: Record<EvolutionFormId, FormDefinition>` — **`src/shared/gameConfig.ts:152-362`** (11 entries, 20 fields each).
2. The branching rule + stage transitions in **`src/server/WorldManager.ts:1082-1153`** (`getAvailableEvolutions`, `applyEvolution`) and the auto-transitions in `tick()` (`WorldManager.ts:1287-1298`).

There is **no data file, no JSON table, no spreadsheet, no admin config**. To rebalance, you edit the TS literal.

### 2.2 Every stage/form and what unlocks it

| # | Form id | Name | Tier | Path | Radius | Max HP | Speed | `essenceToNext` | Unlock condition (as implemented) | Source |
|---|---|---|---|---|---|---|---|---:|---|---|
| 1 | `egg` | Vital Egg | 1 | base | 19 | 90 | 135 | **100** | initial form; **auto**-evolves the moment `essence ≥ 100` | `gameConfig.ts:153-171`, `WorldManager.ts:1296-1298` |
| 2 | `cocoon` | Chrysalis Cocoon | 2 | base | 23 | 170 | **55** | **100** | reached automatically; **auto**-evolves after ~6.7 s of passive essence | `gameConfig.ts:172-190`, `WorldManager.ts:1287-1293` |
| 3 | `morph` | Bio-Morph | 3 | base | 24 | 155 | 250 | **200** | player presses `evolve` after reaching 200 essence; **then** the affinity gate decides which Tier-4 forms are offered | `gameConfig.ts:191-209`, `WorldManager.ts:1086-1112` |
| 4 | `stalker` | Razor Stalker | 4 | ferocity | 29 | 225 | 270 | **420** | `canEvolveTo ⊇ stalker` at the morph gate | `gameConfig.ts:210-228` |
| 5 | `galewing` | Gale Wing | 4 | agility | 27 | 195 | 315 | **420** | same gate, agility path | `gameConfig.ts:229-247` |
| 6 | `geoshell` | Geo-Shell | 4 | vitality | 32 | 300 | 220 | **420** | same gate, vitality path | `gameConfig.ts:248-266` |
| 7 | `sporeweaver` | Spore Weaver | 4 | biolum | 28 | 215 | 255 | **420** | same gate, biolum path | `gameConfig.ts:267-285` |
| 8 | `ravager` | Crimson Ravager | 5 | ferocity | 36 | 340 | 285 | **9999** | 420 essence on `stalker`; `nextForms: ['ravager']` (single option) | `gameConfig.ts:286-304` |
| 9 | `tempest` | Tempest Sovereign | 5 | agility | 33 | 280 | **345** | **9999** | 420 essence on `galewing` | `gameConfig.ts:305-323` |
| 10 | `behemoth` | Monolith Behemoth | 5 | vitality | **40** | **460** | 225 | **9999** | 420 essence on `geoshell` | `gameConfig.ts:324-342` |
| 11 | `leviathan` | Astral Leviathan | 5 | biolum | 35 | 315 | 270 | **9999** | 420 essence on `sporeweaver` | `gameConfig.ts:343-361` |

`9999` in all five Apex forms is a sentinel meaning "terminal" — the gate `if (p.essence < def.essenceToNext) return []` (`WorldManager.ts:1084`) simply never passes, and `nextForms: []` anyway. *Verified:* a 9999-essence Ravager returns `[]`.

**Essence cost of the whole chain: 100 + 100 + 200 + 420 = 820 Essence** — but the two base stages are paid automatically, and essence is **zeroed on every evolution** (`WorldManager.ts:1124`), so nothing carries over.

### 2.3 Stage-by-stage flow (what actually happens)

**Egg (100 Essence).** Essence comes from touching motes (each worth 9–15, `WorldManager.ts:209`) — 7–11 motes — or from quest rewards (§3). Evolution is **not** player-triggered: `if (p.form === 'egg' && p.essence >= formDef.essenceToNext) this.applyEvolution(p,'cocoon')` (`WorldManager.ts:1296-1298`). Primary ability "Warmth Pulse" is a 0.65 s mote magnet (radius 210 px, 260 px/s pull, `WorldManager.ts:411,1305-1308`) and grants +2 Bioluminescence per cast; secondary "Shell Harden" gives a 1.8 s shield (−68 % damage) and +4 Vitality. Egg speed is 135 px/s, HP 90.

**Cocoon (100 Essence, ~6.7 s).** Purely passive: `p.essence += 15 * dt` (`WorldManager.ts:1289`) ⇒ 100/15 = 6.67 s; *verified* 134 ticks × 50 ms = **6.70 s**. Speed collapses to **55 px/s** (slowest state in the game) while HP rises 90→170. Primary "Silk Surge" adds +8 essence per cast (1.8 s CD) and pulls motes; secondary "Chrysalis Guard" = 2.5 s shield. Hatching into `morph` is automatic (`WorldManager.ts:1291`) — the player has no agency here.

**Morph (200 Essence) — the actual decision point.** After 200 Essence the client shows "Evolution Ready — Choose Your Form" (`GameHud.tsx:354-391`); pressing the button (or keys 1–4) sends `{type:'evolve'}`. The server recomputes the allowed set every tick (`getAvailableEvolutions`, `WorldManager.ts:1082-1115`) and rejects anything not in it (`WorldManager.ts:1076-1077`).

**Tier 4 → Tier 5 (420 Essence).** `def.nextForms` is the whole gate (`WorldManager.ts:1114`) — no affinity requirement, one button, cost exactly 420. *Verified:* 419 Essence ⇒ `[]`, 420 ⇒ `['ravager']`.

**Apex.** Terminal. HUD prints "Apex Reached" (`GameHud.tsx:73,143`); Essence keeps accumulating invisibly.

### 2.4 The affinity system (the "branch tree" gate)

Four counters `{ferocity, agility, vitality, biolum}`, all 0 at spawn, all reset on respawn (`WorldManager.ts:289,341`). **They are read in exactly one place in the whole game**: the morph→Tier-4 branch. (They are also displayed in the HUD affinity strip, which is only rendered for egg/cocoon/morph — `GameHud.tsx:394`.)

**Every way to gain affinity (exact deltas):**

| Path | Source | Δ | Where |
|---|---|---|---|
| Ferocity | each player/critter hit by a melee arc or quake | **+4 per hit** | `WorldManager.ts:669` |
| Ferocity | damaging a player (any source) | +3 | `:815` |
| Ferocity | damaging a critter | +2 | `:873` |
| Ferocity | killing a player | +14 | `:854` |
| Agility | every **260 px** travelled (velocity·dt, so knockback/dashes count) | +1, **+2 in Sky Spires** | `:1250-1255` |
| Agility | casting Gale Wing / Tempest primary | +3 | `:445,451` |
| Agility | Morph dash / Gale Wing dash | +6 | `:502,531` |
| Vitality | egg/cocoon secondary (Shell Harden / Chrysalis Guard) | +4 | `:494` |
| Vitality | Geo-Shell secondary (Prism Aegis) | +6 | `:548` |
| Vitality | a hit absorbed by any shield | +4 | `:792` |
| Vitality | taking an unshielded hit | +2 | `:807` |
| Biolum | egg/cocoon primary | +2 | `:412` |
| Biolum | Spore Weaver primary / secondary | +4 / +6 | `:477,573` |
| Biolum | Leviathan primary / secondary | +5 / +8 | `:483,600` |
| any | picking up an affinity mote (not an Essence mote) | **+5 of that mote's path** (and its 14–22 Essence too) | `:1311-1315` |
| any | (Crimson Ravager frenzy) | — no affinity effect | — |

**The gate (exact code, `WorldManager.ts:1086-1112`):**

```ts
if (p.form === 'morph') {
  const paths = ['ferocity','agility','vitality','biolum'];
  topPath = argmax(affinity)                      // ties → earliest in that array
  for (path of paths)
    if (path === topPath || val >= 14 || (topVal > 0 && val >= topVal * 0.6))
       unlock(formOf(path));
}
```

So the rule a player experiences is:
- your **highest** affinity is always offered (even if it is 0 → you are forced into **Razor Stalker**);
- any affinity worth **≥ 14 points** is independently offered;
- any affinity worth **≥ 60 % of your top** is offered.

*Verified* (all at 200 essence): all-zero → `['stalker']`; ferocity 20 + biolum 15 → `['stalker','sporeweaver']`; only biolum = 14 → `['sporeweaver']`; ferocity 100 / agility 60 / vitality 59 → `['stalker','galewing','geoshell']`.

Practical cost of a branch in actions: 14 Ferocity ≈ 4 melee hits (4 each) or 5 critter taps (2 each); 14 Agility ≈ 3 640 px of walking, or 3 dashes (6 each); 14 Vitality ≈ 4 shields cast (4 each) or 7 unshielded hits; 14 Biolum ≈ 3–7 primary casts. Affinity motes give 5 at a time, so 3 of them trivially open a path. **After the morph gate, affinity has no effect on anything.**

### 2.5 Is there an upgrade tree / stat formula driven by upgrades?

**No.** This is the most important negative finding, stated plainly:

- There is **no upgrade tree, no skill nodes, no talent points, no purchasable upgrades, no shop, no currency spend, no XP/levels, no prestige** (grep for `prestige|upgrade|level|xp|achievement|inventory` returns nothing functional — only the word "upgrade" inside `httpServer.on('upgrade')`).
- Stats **never** depend on anything you accumulate. `maxHp`, `radius`, `speed` are literal constants per form; `score`, `kills`, `essence` and `affinities` have zero effect on them.
- The only "upgrade tree" in the product is the **11-form evolution graph itself**, and the only "node effects" are the hard-coded form packages below. `FORMS[].nextForms` + the affinity gate is the tree structure; the modal (`EvolutionTreeModal.tsx`) is a *visualiser* for it, not a spend interface.

**Effective stat formulas (all of them, with modifiers):**

| Quantity | Formula | Where |
|---|---|---|
| Max HP | `FORMS[form].maxHp` (constant, no modifiers) | `gameConfig.ts:158-350` |
| Move speed | `FORMS[form].speed × (biome==='spires' ? 1.22 : 1) × (frenzy ? 1.28 : 1) × (slow ? 0.65 : 1)`; then velocity is smoothed `v = 0.72v + 0.28·desired` per tick | `WorldManager.ts:1227-1241` |
| Attack damage | `round(baseAbilityDamage × (biome==='caldera' ? 1.2 : 1) × (frenzy ? 1.25 : 1))` | `:747-752` |
| Damage taken | `round(raw × (biome==='crystal' ? 0.8 : 1) × (shieldTimer>0 ? 0.32 : 1))`, floor 1 | `:786-810` |
| Ability cooldown | `FORMS[form].primary/secondaryCooldown × (biome==='marsh' ? 0.8 : 1)` | `:392-401` |
| HP regeneration | sanctuary **+10 HP/s**; meadow (outside sanctuary) **+2.5 HP/s**; each mote **+3 HP** | `:1281-1285, 1316-1318` |
| Healing on evolution | `hp = clamp(newMaxHp × max(0.7, oldHpRatio), ≥ 0.8 × newMaxHp)` ⇒ **every evolution heals you to at least 80 %** | `:1126` |

*Verified:* morph→stalker at 1 HP ends at **180/225 = exactly 80 %**; at 20/225 → 272/340 = 80 %. Caldera melee 26 → **31**; caldera+frenzy → **38**; crystal target 26 → **21**; crystal+shield → **7**. Marsh cooldown 2.0 s → **1.6 s**.

There is also a **display-only** fake multiplier: the Evolution Tree modal prints "Skill Power ×1.85 / ×1.40 / ×1.00 / ×0.45" by tier (`EvolutionTreeModal.tsx:143-144`). No server code applies any tier-based damage multiplier — real damage comes only from the per-ability literals below. Treat that number in the UI as decoration.

### 2.6 Per-form ability magnitudes (the real "node effects")

Every ability's numbers are inline literals in `executePrimaryAbility` / `executeSecondaryAbility` (`WorldManager.ts:406-607`). Damage listed is the **base** before caldera/frenzy multipliers.

| Form | Primary | Constants | Secondary | Constants |
|---|---|---|---|---|
| Egg | Warmth Pulse (2.0 s) | mote magnet 0.65 s, radius 210, pull 260 px/s; +2 biolum | Shell Harden (4.5 s) | shield 1.8 s (−68 % dmg); +4 vitality |
| Cocoon | Silk Surge (1.8 s) | same magnet; **+8 essence** per cast; +2 biolum | Chrysalis Guard (4.5 s) | shield 2.5 s; reflects **10** dmg to attackers <120 px; +4 vitality |
| Morph | Essence Lash (0.42 s) | melee: range **68**, arc 0.65π (≈±58°), dmg **26**, knockback 220 | Adrenaline Dash (2.2 s) | dash 640 px/s for 0.22 s; +6 agility |
| Razor Stalker | Rending Cleave (0.40 s) | range **88**, arc 0.78π, dmg **38**, kb 250 | Bloodlust Leap (3.2 s) | dash 720, 0.24 s; melee range 92 / dmg **32** / kb 260; **heals 20** if it hits |
| Gale Wing | Sonic Gust (0.44 s) | projectile `gust`: speed 640, dmg **30**, r 14, life 0.85 s, non-piercing; +3 agility | Phase Glide (1.9 s) | dash **820** px/s, 0.32 s; +6 agility |
| Geo-Shell | Quake Bash (0.58 s) | melee range **78**, arc 0.9π, dmg **36**, kb **460** + quake ring 82 px | Prism Aegis (5.0 s) | shield 3.0 s, **heal 28**, +6 vitality |
| Spore Weaver | Venom Orb (0.60 s) | projectile `venom`: 480 px/s, dmg **30**, r 13; on player hit applies **2.0 s slow** (×0.65 speed); +4 biolum | Siphon Pulse (4.0 s) | ring r **175**: 26 dmg to players, 28 to critters; **heal 16 + 10 per target hit**; +6 biolum |
| Crimson Ravager | Cataclysm Slash (0.38 s) | melee range **102**, arc 0.85π, dmg **50**, kb 290 **plus** `crimson_wave` projectile: 560 px/s, dmg 34, r 16, life 0.65 s, **piercing** | Apex Frenzy (5.5 s) | dash 760; **frenzy 4.0 s** (+25 % dmg, +28 % speed, +8 HP lifesteal per melee hit); melee range 108 / dmg **36** / kb 300 |
| Tempest Sovereign | Storm Volley (0.44 s) | **3** bolts at −0.2 / 0 / +0.2 rad, 690 px/s, dmg **23** each, r 12; +3 agility | Cyclone Blink (2.5 s) | **teleport 240 px** + quake r 115, dmg **28**, kb 460 |
| Monolith Behemoth | Tectonic Smash (0.62 s) | radial quake r **118**, dmg **48**, kb 520 | Bastion Dome (7.0 s) | shield 4.0 s, heal **48**, **heals allies 32 within 180 px** |
| Astral Leviathan | Astral Lance (0.52 s) | projectile 620 px/s, dmg **42**, r 15; on hit spawns **3** `mini_spore` backwards (380 px/s, dmg 16, r 9); +5 biolum | Metamorphosis Nova (5.0 s) | heal **40** + **8** `mini_spore` radially (520 px/s, dmg 26, r 11); +8 biolum |

Timers/status that matter: `shieldTimer` (all shields, −68 % damage), `frenzyTimer` (Ravager only), `slowTimer` (venom), `attackAnimTimer` (0.25–0.30 s render lunge), `dashAnimTimer` (0.22–0.32 s of position-driven dash that ignores input and velocity), `pullTimer` (egg/cocoon magnet). Cooldown tick-down: `WorldManager.ts:1218-1225`.

### 2.7 Metamorphosis and visual changes

`drawPlayerCreature` dispatches on form (`creatureRenderer.ts:67-101`); every form is a hand-drawn Canvas composition, and the Tier-5 forms **reuse the Tier-4 drawing routine with `isApex = true`**, which adds geometry rather than a new sprite:

| Form | Visual construction (`creatureRenderer.ts`) |
|---|---|
| Egg | breathing ellipse (`sin(time*3.5)`), radial gradient shell, 3 speckles, **cracks appear at essenceRatio > 0.35 and a second crack at > 0.7** (`:121-175`) |
| Cocoon | pulsing body, orbiting silk ellipse rotated by `time*1.4`, 5 wrap bands, **inner core glow scaled by essence progress** (`:177-229`) |
| Morph | 3 wagging cilia tendrils, teardrop body, nucleus glow, two eyes (`:245-278`) |
| Stalker → Ravager | twin scythe forelimbs that swing with attack animation, dorsal spine plates; Apex adds **ember horns + tail spine** and recolours to `#fb7185` (`:280-351`) |
| Gale Wing → Tempest | beating wings (`sin(time*22)`), tail streamers; **Apex = second wing pair**, brighter palette (`:353-409`) |
| Geo-Shell → Behemoth | hexagonal carapace, faceted quartz inner plate, brow horn; **Apex = 4 orbiting crystal shards** (`:411-494`) |
| Spore Weaver → Leviathan | bell-cap body, 4 tails, 2 orbiting motes; **Apex = 6 tails, 4 motes, constellation spots** (`:496-552`) |

Overlays independent of form: dash speed trail, frenzy pulsing ring, shield bubble (`r+10`), plus a soft ground shadow. Body size on screen *is* `FORMS[form].radius` (19 px egg → 40 px Behemoth). The evolution event itself pushes a `hatch` (morph) or `evolve` (all others) effect with `radius = newRadius × 2.5` — **but see §6.1: for player-triggered evolutions this effect is silently discarded before the client ever sees it**; only the automatic egg→cocoon→morph transitions produce a visible ring.

### 2.8 Timers, cooldowns, resets

| Timer | Value | Where |
|---|---|---|
| Server tick | **50 ms (20 Hz)**, `dt = min(0.1, elapsed)` | `WorldManager.ts:1599-1611` |
| Cocoon forced duration | **6.70 s** (100 essence / 15 per s) | `:1289-1291` |
| Ability cooldowns | 0.38 s–7.0 s per form (table §2.6), ×0.8 in Biolume Marsh | `gameConfig.ts:164-357` |
| Status durations | shield 1.8/2.5/3.0/4.0 s; frenzy 4.0 s; slow 2.0 s; dash 0.22–0.32 s; magnet 0.65 s | §2.6 |
| Boss respawn | **40 s** after a Guardian dies (`respawnAt = now + 40000`) | `:944` |
| Normal/elite critter respawn | instant replacement in the same biome on death | `:947` |
| Realm GC | non-`main-realm` realms with 0 players for **120 s** are deleted | `:1607` |
| Mote world regeneration | 1 mote per 3 ticks (≈6.7/s) while below **180** motes | `:1196` |

**Prestige / reset: none.** The only reset is death → "Hatch Again": `respawnPlayer` zeroes form, HP, Essence, score, kills, affinities, discovered biomes and all quest state, re-randomises the target biome (`WorldManager.ts:319-359`, *verified*). Score is not banked anywhere — it exists only in the live leaderboard.

---

## 3. SIDE QUESTS

### 3.1 Architecture: hard-coded, derived, push-rewarded

- **Not data-driven.** There is no quest JSON, table, database or script file. The three ladders are `if/else` chains inside `buildPlayerQuests()` — **`src/server/WorldManager.ts:967-1071`** — and the progress/reward logic lives inline in `tick()`, `damageCritter()` and `applyEvolution()`.
- **State is six flat fields on the player object** (`WorldManager.ts:64-71`): `discoveredBiomes: Set<BiomeId>`, `targetBiome: BiomeId|null`, `outerTravelDist: number`, `eliteStep`, `eliteProgress`, `growthStep`, `growthProgress`.
- **Quests are a projection, not objects.** `QuestProgress` (`gameTypes.ts:27-35`) is rebuilt from those fields **on every world broadcast, i.e. 20×/second per player** (`WorldManager.ts:1506`), and shipped inside `PlayerSnapshot.quests`. A quest "exists" only as a row of `{id,title,category,progress,target,rewardEssence}` for the HUD.
- **Rewards are push, not claim.** `grantQuestEssence(p, amount, label)` (`WorldManager.ts:952-965`) immediately adds `essence += amount`, `score += amount*2`, and emits a `quest` world effect; the client plays a chime and shows a 3.5 s banner (`App.tsx:201-211`, `QuestTracker.tsx:33-40`). **The `rewardEssence` field in the payload is never read back by any code** — it exists purely to render the "+N ESS" label.
- **Completion detection** is inline in the 20 Hz tick (movement/motes/biome) or in `damageCritter` (kills) or `applyEvolution` (evolution steps). No event bus, no per-quest state-machine class, no timers.
- **UI**: `QuestTracker.tsx` (122 LOC) — collapsible panel, 5-biome discovery strip, the 3 current quests with bars, category icons/colours, last-reward banner. No quest log screen, no accept/abandon, no markers on the map, no NPCs, no dialogue.

### 3.2 Every quest, exactly

Three categories, each a single ladder of steps; you always have exactly one active quest per category (3 shown at a time). `rewardEssence` equals the grant in all cases.

**Category `biome` (exploration)**

| id | Title | Objective / trigger | Target | Reward | Granted at |
|---|---|---|---|---:|---|
| `biome-<biome>` | "Explore *<Biome name>*" | enter the biome named in `targetBiome` | 1 (0/1) | **+45** | `WorldManager.ts:1267-1271` |
| `biome-roam` | "Roam Outer Biomes" | travel distance **inside outer biomes** while `targetBiome === null` | **3000 px** | **+45** (repeatable) | `:1272-1278` |
| — *(unlisted)* | Discovered *<biome>* | first time entering any biome | 1 | **+35** | `:1258-1260` |
| — *(unlisted)* | All Biomes Explored | `discoveredBiomes.size === 5` | 5 | **+100** | `:1261-1264` |

`targetBiome` is initialised to a **random one of the four outer biomes** (`:306`) and re-rolled after each success to `OUTER_BIOMES.filter(b => !discovered)[0]`, or `null` once all four are discovered (`:1269-1270`) — from then on the biome slot is permanently the 3000 px roam quest. *Verified:* initial `biome-marsh`; entering marsh grants **35 + 45 = 80 Essence in one tick** and retargets to `biome-caldera`.

**Category `elite` (combat ladder)** — advanced only in `damageCritter` (`WorldManager.ts:912-940`)

| Step | id | Title | Progress source | Target | Reward | Advance condition |
|---|---|---|---|---|---:|---|
| 0 | `elite-0` | "Defeat Wild Critters" | **any** critter death (grazer/beetle/golemite/jelly/guardian alike) | 2 | **+35** | progress ≥ 2 → step 1 |
| 1 | `elite-1` | "Defeat an Elite Critter" | kills where `isElite` **or** `isBoss` | 1 | **+65** | progress ≥ 1 → step 2 |
| 2 | `elite-2` | "Defeat 2 Elite Critters" | same | 2 | **+95** | progress ≥ 2 → step 3 |
| 3+ | `elite-boss` | "Slay a Biome Guardian" | kills where `isBoss` (real Guardians: 4 seeded, 40 s respawn) | 1 | **+150, repeatable forever** (progress resets, step stays 3) | — |
| — *(unlisted)* | "Elite Defeated" | every `isElite` kill (Guardians are *not* elite) | — | **+28** each | `:908-910` |

*Verified* full walk: 2 normal kills → step 1; 3 elite kills → steps 2, 3; each Guardian then grants +150 and re-arms.

**Category `growth` (evolution ladder)**

| Step | id | Title | Progress source | Target | Reward | Advance condition |
|---|---|---|---|---|---:|---|
| 0 | `growth-0` | "Gather Essence Motes" | count of mote absorptions | **8** | **+25** | `:1320-1326` |
| 1 | `growth-1` | "Hatch into Bio-Morph" | `FORMS[form].tier ≥ 3` | 1 | **+40** | on evolve to tier ≥ 3 (`:1144-1147`) |
| 2 | `growth-2` | "Reach Tier 2 Evolution" | `FORMS[form].tier ≥ 4` | 1 | **+75** | on evolve to tier ≥ 4 (`:1148-1152`) |
| 3+ | `growth-loop` | "Absorb Wild Motes" | 18 mote absorptions | 18 | **+55, repeatable forever** | `:1327-1333` |

The step jump after `growth-0` is computed from your **current** form: `step = tier ≥ 4 ? 3 : tier ≥ 3 ? 2 : 1` (`:1324`). Consequence: finish the 8-mote quest *after* you are already a Morph and you skip step 1 entirely, forfeiting the +40 (*verified*: `growthStep` 0 → 2).

### 3.3 Quest ↔ evolution coupling (the real balance lever)

Quest essence **is** the same Essence currency that pays evolution — therefore quests directly drive metamorphosis. Maximum one-shot quest Essence available per life:

| Source | Essence |
|---|---:|
| 4 outer-biome discoveries (4 × 35) | 140 |
| All-5-biomes bonus | 100 |
| 4 biome expeditions (4 × 45) | 180 |
| Elite ladder (35 + 65 + 95) | 195 |
| Growth ladder (25 + 40 + 75) | 140 |
| **One-shot total** | **755** *(715 if the +40 is skipped)* |
| + repeatable: Guardian 150 each, roam 45/3000 px, growth-loop 55/18 motes, elite bonus 28 each | unbounded |

Against **820 Essence** to reach Apex, this means the entire evolution chain can be nearly paid for by exploration and killing a handful of critters. Concretely: **three biome discoveries (105) already exceed the Egg→Cocoon requirement (100)**, and the two cocoon stages are free, so a completely passive run that just walks into three new biomes will auto-evolve to Morph without eating a single mote. Quest reward essence also counts toward the 200/420 gates, which is why the effective grind is far shorter than the mote numbers in §2.2 suggest. This is the single most consequential design coupling in the game.

### 3.4 Where completion is *shown*

`QuestProgress` travels in every snapshot; the tracker renders progress bars, and a `quest`-kind effect with `label`/`value`/`targetId` triggers `soundFx.playQuestComplete()` + a banner on the client (`App.tsx:201-211`). The effect banner is the only "quest completed" feedback; there is no log, no history, no notification for the two unlisted discovery rewards except the same banner.

### 3.5 Absent side-activity systems (checked, not assumed)

Grep over the entire codebase: **no achievements, no daily/weekly challenges, no collectibles, no NPC tasks, no bounty board, no timed events, no party/co-op quests, no quest inventory, no reward claiming UI, no persistence of quest state.** `QuestProgress.category` is a closed union of exactly `'biome' | 'elite' | 'growth'` (`gameTypes.ts:30`). Everything resets on death and on server restart.

---

## 4. Surrounding systems

### 4.1 World / map / biome progression

| Constant | Value | Where |
|---|---|---|
| World | **4800 × 4800** units, origin top-left, centre `(2400,2400)` | `gameConfig.ts:3-4` |
| Verdant Meadow (safe hub) | radius **860** around centre | `:5` |
| Nursery Sanctuary (inner safe ring) | radius **380** | `:6` |
| Spawn point | 60–300 px from centre, random angle | `WorldManager.ts:267-268` |

Biomes are **quadrants**, not shapes: `getBiomeAt` returns `meadow` inside r≤860, else by the sign of `dx=x−2400, dy=y−2400` — `marsh` (dx<0,dy<0, NW), `caldera` (dx≥0,dy<0, NE), `crystal` (dx<0,dy≥0, SW), `spires` (dx≥0,dy≥0, SE) (`gameConfig.ts:394-405`). Each has a palette and one mechanical buff:

| Biome | Buff (label / actual) | Where |
|---|---|---|
| Verdant Meadow | "Sanctuary & HP Regen" → +10 HP/s inside the 380 r sanctuary, +2.5 HP/s elsewhere in meadow | `:88`, `WorldManager.ts:1281-1285` |
| Biolume Marsh | "+25 % Cooldown Recovery" → cooldowns ×0.8 | `:98`, `:392` |
| Volcanic Caldera | "+20 % Attack Damage" → ×1.2 | `:108`, `:749` |
| Crystal Caverns | "+20 % Damage Resistance" → incoming ×0.8 | `:118`, `:787-789` |
| Sunlit Sky Spires | "+22 % Movement Speed" → ×1.22 (and +2 agility per 260 px instead of +1) | `:128`, `:1229,1254` |

There is **no collision, no terrain, no obstacles, no portals, no map screen**. The 240 "landmarks" are purely cosmetic and deterministic (LCG seed 1337, `worldRenderer.ts:35-57`), drawn as glows/crystals/wind rings. Progression through the world is only "which quadrant am I in" + the quest's target biome. The world is **not** persisted or generated per realm: every realm seeds the same 180 motes + 53 critters (`WorldManager.ts:133-158`).

### 4.2 Combat and encounters

Wild critters: 5 kinds, seeded count fixed per realm.

| Kind | Biome | HP | Radius | Behaviour | Source |
|---|---|---:|---:|---|---|
| `grazer` | meadow ×10, spires ×7 | 70 | 18 | passive; flees from attackers (`speed = −150`) and **never attacks** | `:225-234,1371,1375` |
| `beetle` | caldera ×8 | 105 | 21 | **aggressive**, auto-aggros non-egg players within 190 px | `:230,1354-1364` |
| `golemite` | crystal ×8 | 140 | 24 | neutral, retaliates when hit | `:228` |
| `jelly` | marsh ×8 | 95 | 20 | neutral, retaliates | `:232` |
| `guardian` (boss) | 1 per outer biome | **520** | **46** | aggro radius 280, chases at 145 px/s, hits for **26** every 1.1 s; respawns 40 s after death; broadcast on kill | `:226-227,1371-1377,942-944` |

Elites: **2 per outer biome** (8 total), `hp × 2.2`, `radius × 1.38`, same AI (`:236-237`); every elite/boss/normal critter killed is instantly replaced in its biome (`:947`), so the world population is constant (41 normal + 8 elite + 4 guardians = **53**).

Drops/rewards for a kill: motes `4 / 8 / 14` (normal/elite/boss) of value `16 / 22 / 32`, half of them the biome's affinity kind (`:886-905`); score `45 / 120 / 350` (`:907`); the killer's Ferocity +2 per hit. Player kills: score `120 + 40 × victimTier`, Ferocity +14, and the victim drops `min(14, 5 + 2×tier)` essence motes worth 18 each (`:838-855`).

PvP rules (`canPvP`, `:771-780`) — worth quoting because it is subtle:
- a target that is an **egg or cocoon inside the sanctuary** cannot be hit;
- if **both** attacker and target are inside the sanctuary, no PvP;
- **otherwise anything goes**, including friendly fire — there are no teams, despite the Behemoth ally-heal and the "Team Up" chat macro. An Apex standing in the nursery can be attacked by someone outside it (*verified*: `canPvP` = `true` for apex-in-sanctuary vs attacker outside).
- Wild critters bypass the check entirely (they damage with `attacker = null`, `:1377`); eggs are only safe in practice because guardians/beetles skip egg/cocoon targets (`:1357`) and eggs cannot damage critters to gain aggro.

Damage/score asymmetry worth noting: player damage scores `round(finalDamage × 0.4)` (after biome reduction) while critter damage scores `round(rawDamage × 0.25)` (before multipliers) (`:816` vs `:872`).

### 4.3 Resources and economy

Single currency: **Essence**. Sources: mote pickups (9–15 plain, 14–22 affinity motes, which also give +5 affinity), quest grants, cocoon passive (15/s), cocoon primary (+8/cast), death drops. Sinks: **evolution only** — 100/100/200/420 thresholds; nothing else consumes it. No shop, no crafting, no inventory, no items, no trading, no currency persistence.

Mote economy: 180 seeded at boot, uniformly spread over the 5 biomes; in a biome with an affinity buff, **45 %** of motes are that affinity, otherwise **12 %** are a random affinity, the rest plain Essence (`WorldManager.ts:198-207`); regen 1 per 3 ticks while below 180 (`:1196`); mote radius 7 (plain) / 9 (affinity) / 11 (value > 20) (`:217`).

Secondary, non-spendable numbers: **Score** (leaderboard only: motes 1:1, damage, kills, quests ×2, evolution `tier × 60`, player kill `120+40×tier`) and **Kills** (respawn summary).

### 4.4 UI screens

| Screen | File | Contents |
|---|---|---|
| Title / lobby | `TitleLobby.tsx` (206) | name (≤18 chars), 6 shell pigments, realm code, live realm list from `GET /api/realms`, lifecycle/path primer, controls hint |
| In-game HUD | `GameHud.tsx` (540) | vitals panel (HP bar, Essence/"Metamorphosis" bar, "Apex Reached"), current biome + active buff label, quest tracker, leaderboard top-6, realm invite copy, mute, help popover, chat + "Team Up"/"Duel" macros, affinity strip (egg/cocoon/morph only), Primary/Secondary ability buttons with cooldown sweeps, evolution-ready choice cards, minimap, death overlay |
| Evolution Tree | `EvolutionTreeModal.tsx` (464) | SVG tree of all 11 nodes with 4 branch rows, per-node canvas previews (greyed when locked), node cards with HP/SPD ratios, inspector with stat multipliers (vs Bio-Morph), ability list with cooldowns, unlock hint, live affinity readout, "Evolve into …" button |
| Quest tracker | `QuestTracker.tsx` (122) | 5-biome strip + 3 progress bars + reward banner |
| Minimap | `Minimap.tsx` (103) | 148 px quadrant map; red dots = other players, violet = elites, amber diamonds = guardians, white = self, coordinates |
| Overlays | `worldRenderer.ts` | floating damage/heal numbers, quest text popups, slashes, rings, nameplates, HP bars, form tags |

Every form is previewable in the tree because the same `drawPlayerCreature` function renders into small canvases (`EvolutionTreeModal.tsx:23-95`).

### 4.5 Audio

`soundFx.ts` (129 LOC) — a single `SoundEngine` class, **WebAudio oscillators only, zero audio files**: `playMoteCollect` (sine 460 Hz → ×1.45, 0.12 s; 580 Hz for affinity motes), `playAttack` (triangle 280→65 Hz, or sawtooth 180→65 when tier ≥ 4), `playDash` (sine 220→520 Hz), `playHit` (square 140→52 Hz), `playEvolve` (4-note triangle arpeggio; a different set for hatching), `playQuestComplete` (3-note sine arpeggio C-E-G). No music, no ambience, no spatialisation, no volume slider — only a mute toggle (`App.tsx:512-515`).

### 4.6 Save format / wire protocol

No save file. The wire protocol is plain JSON over one WebSocket at `/ws` (`server.ts:30-88`), typed in `src/shared/gameTypes.ts:190-221`:

- **Client → server (5):** `join{name,pigment,realm}`, `input{moveX,moveY,angle,seq}` (22 Hz; `seq` is never validated server-side), `ability{slot,angle}`, `evolve{targetForm}`, `chat{text}` (≤140 chars), `respawn{name,pigment}`.
- **Server → client (5):** `world:init{playerId,realm,worldSize,chatHistory}`, `world:state{…}` **full snapshot 20×/s** (all players incl. `quests`/`canEvolveTo`, motes and effects distance-culled per recipient, all critters & projectiles unculled, leaderboard top-6), `chat:message`, `player:eliminated{…}`, `error`.
- Everything is server-authoritative for abilities/evolution; position is integrated server-side from the client's direction vector; name/realm/pigment are sanitised (`WorldManager.ts:265-266,1580`).

### 4.7 Networking/performance shape (observations, not benchmarks)

20 Hz full-state broadcast to every player with no delta encoding and no interest management for critters/projectiles/players; motes/effects only clipped to a ±1350×±1050 box (`WorldManager.ts:1538-1545`). A new realm is created synchronously for **any** unknown realm name (seeding 53 critters + 180 motes) and only collected after 120 s idle — a trivial amplification vector. No player cap, no rate limiting, no auth. Client smooths with `renderX += (x−renderX)×0.28` and angle lerp, so it tolerates the 20 Hz state without timestamps.

---

## 5. Per-file inventory

| Path | LOC | Purpose | Mechanic it owns |
|---|---:|---|---|
| `src/server/WorldManager.ts` | 1613 | Whole authoritative simulation: realms, players, motes, critters, projectiles, effects, chat, broadcast | **Everything server-side**: evolution gate + application, abilities, damage formulas, quests, biome buffs, AI, boss respawn, PvP rules, score, leaderboard, 20 Hz loop |
| `src/shared/gameConfig.ts` | 409 | All balance constants: `FORMS` (11), `PIGMENTS` (6), `BIOMES` (5), `PATH_META` (4), world geometry helpers | Form stats/costs/ability descriptions, biome buffs & palettes, world/sanctuary radii, `getBiomeAt`, `isInSanctuary` |
| `src/shared/gameTypes.ts` | 221 | Wire + domain types | `EvolutionFormId`, `AffinityPath`, `BiomeId`, `PigmentId`, `PlayerSnapshot`, `QuestProgress`, `CritterSnapshot`, `ProjectileSnapshot`, `Server/ClientMessage` |
| `src/client/creatureRenderer.ts` | 668 | Canvas drawing of all 11 player forms + 5 critter kinds | Metamorphosis visuals, apex variants, shield/frenzy/dash overlays, HP bars, hatch crack progression |
| `src/client/worldRenderer.ts` | 371 | Full-frame world painting + effect animation | Biomes/meadow/sanctuary rendering, grid, 240 seeded landmarks, motes, critters, projectiles, player nameplates, damage/quest popups, camera space |
| `src/App.tsx` | 556 | React shell: WS connect/reconnect, message dispatch, input, 60 fps loop, HUD state | Client state, interpolation, input mapping (WASD/mouse/F/Space/1-4/T/Enter), `localStorage` mastery log, quest banner + audio cues |
| `src/client/GameHud.tsx` | 540 | HUD layout | Vitals/essence bars, biome+buff readout, evolution prompt, ability buttons, leaderboard, chat, death/respawn overlay, help |
| `src/client/EvolutionTreeModal.tsx` | 464 | Evolution tree visualiser/inspector, evolve action | Tree graph, node previews, stat multiplier display (incl. the fake Skill Power), duplicated affinity-gate preview, evolve button |
| `src/client/TitleLobby.tsx` | 206 | Title screen / join form | Name, 6 pigments, realm selection + `/api/realms` poll, path primer |
| `src/client/soundFx.ts` | 129 | WebAudio synth SFX | 6 synthesised cues, mute |
| `src/client/QuestTracker.tsx` | 122 | Quest/milestone panel | 5-biome strip, 3 derived quests with progress, reward banner |
| `src/client/Minimap.tsx` | 103 | 148 px minimap | Biome layout, guardians/elites, other players, self position |
| `server.ts` | 113 | HTTP + WS bootstrap | Routes `/ws`, `/api/realms`; joins realms; Vite middleware (dev) / static `dist` (prod); port 3000 |
| `src/index.css` | 49 | Tailwind entry + fonts + scrollbars | — |
| `index.html` | 21 | Shell + Google fonts | — |
| `vite.config.ts` | 44 | React + Tailwind plugins, `@` alias, dead asset-copy hook, HMR toggle via `DISABLE_HMR` | — |
| `package.json` | 39 | Scripts/deps (name still `react-example`) | — |
| `tsconfig.json` | 28 | Strict-ish TS, bundler resolution, `noEmit` | — |
| `metadata.json` | 6 | AI Studio app metadata; declares `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` (unused) | — |
| `.env.example` | 8 | `GEMINI_API_KEY`, `APP_URL` (both unused by code) | — |

*(`bun.lock` 621 lines, `.gitignore` 8 — no analysis value.)*

---

## 6. Broken, unfinished, duplicated

### 6.1 Ability visual effects are silently thrown away (high impact, verified)

`tick()` begins with `this.effects = [];` (**`WorldManager.ts:1193`**) and the snapshot is broadcast at the *end* of the same tick. But ability handlers push their effects from WebSocket message handlers, i.e. **between** ticks — so everything they push is wiped before it can ever be sent:

- `slash` (melee arcs, `:619-627`), `quake` (`:679-687`, `:460-468`, `:561-569`), `blink` (`:540`), `siphon` (`:574-581`), `warmth` (`:417-424`), and the `damage` numbers caused by direct melee/quake/siphon hits, plus `hatch`/`evolve` rings for **player-triggered** evolutions (`:1131-1138`).
- *Verified empirically:* after `handleAbility(primary)` the pending effect list is `['slash']`; the next `world:state` broadcast contains `[]`. Effects created *inside* the tick do survive — *verified*: a guardian hit inside the tick broadcasts `damage: 26`, and a biome discovery broadcasts `quest: "Discovered Biolume Marsh +35"`.

Net effect: melee/quake/siphon/blink attacks and the evolution burst are invisible except for the client-side attack lunge; only projectile hits, critter damage and quest popups animate. The fix is trivial (accumulate instead of reset), but as shipped a large part of the combat feedback is dead.

### 6.2 Growth quest can skip its own step and reward

`WorldManager.ts:1324`: completing "Gather Essence Motes" while already a Morph sets `growthStep = 2`, so `growth-1` ("Hatch into Bio-Morph", +40) is never granted. *Verified:* step 0 → 2, banner shows the +25 only.

### 6.3 UI numbers that do not exist in the simulation

- "Skill Power ×1.85/1.40/1.00/0.45" (`EvolutionTreeModal.tsx:143-144`) — no server equivalent; real damage is per-ability literals × caldera × frenzy only.
- Astral Lance is described as "splitting into 3 **homing** spores" (`gameConfig.ts:353`) but the split spores are fired **backwards** with no homing (`WorldManager.ts:1421-1424`).
- "Chrysalis Guard … Reflective silk shield" reflects exactly **10** damage to attackers within 120 px (`:800-805`) — much weaker than it reads.
- Quest title "Reach **Tier 2** Evolution" actually requires form tier **4** ("Stage 4" in the HUD) — the code and the fiction disagree on what "tier" means.
- "Defeat Wild Critters" counts guardians too; "Elite Slayer"'s step accepts bosses as elites.

### 6.4 Duplicated logic that will drift

The morph affinity gate exists twice, with the same magic numbers `14` and `0.6`: `WorldManager.ts:1096-1110` (authority) and `EvolutionTreeModal.tsx:121-127` (preview). Nothing links them.

### 6.5 Balance/consistency oddities

- **Evolution is a free 80 % heal** (`:1126`) — at any HP, tiering up restores at least 80 % of the *larger* new pool. *Verified*.
- Sanctuary protection is asymmetric and leaky: it only shields eggs/cocoons *inside* the ring and pairs where *both* are inside; an Apex in the nursery is fair game from outside (`:771-780`, *verified*).
- Venom's slow is applied to players but **not** to critters (`:1417-1419`).
- `damageCritter` respawns a replacement immediately, so the repeatable "+28 per elite" and "+150 per guardian" rewards can be farmed indefinitely.
- Critter damage bypasses `canPvP` entirely (`attacker=null`), and critters deal damage without any biome resistance check on themselves (`:787` only runs for players).
- Apex forms use `essenceToNext: 9999` as a "terminal" sentinel instead of a flag; essence keeps accumulating invisibly at Apex.
- `slowTimer`/`frenzyTimer`/`shieldTimer` are form-agnostic on the receiving side: any player with a shield timer gets the 0.32 multiplier regardless of which form granted it.

### 6.6 Unfinished / scaffolding left in

- `@google/genai` dependency, `metadata.json` capability `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`, and `.env.example`'s `GEMINI_API_KEY`/`APP_URL` are **all vestigial AI Studio scaffolding** — no AI code exists anywhere (grep: zero imports).
- `motion`, `autoprefixer` unused; `@types/*` in runtime deps; package still named `react-example`.
- No `README` (deleted in commit 2), no tests, no CI, no ESLint/Prettier, no license, no Dockerfile, no asset folder (yet `vite.config.ts:13-27` copies it).
- `PATH_META[].formId` is defined but never read (`gameConfig.ts:366-390`) — dead field.
- Client "mastery log" (`morphia_unlocked_forms`) is never cleared and never validated server-side, so the tree can show all 11 forms unlocked while the server still refuses the evolution.
- Reconnect loop schedules a retry on every socket close, including the close performed during unmount (`App.tsx:279-285,504-510`) — a leaked timer / retry loop in dev; renaming requires a full reload because reconnects reuse the captured name/pigment.
- No persistence at all: restarts wipe every realm; "no save game" is a product-level gap, not an oversight in one file.

---

## 7. Verification log (what was actually executed)

Executed against the real `src/server/WorldManager.ts` under Node 24.21 (`--experimental-strip-types`), with fake `ws` objects capturing every broadcast:

| Check | Result |
|---|---|
| Egg at 100 essence, 1 tick | → `cocoon`, essence 0, HP **170** |
| Cocoon passive | → `morph` after **134 ticks = 6.70 s**, HP 155, score +300 (120 for reaching tier 2, 180 for tier 3; `tier × 60` each, `WorldManager.ts:1129`) |
| Morph gate, all affinities 0 | `['stalker']` |
| Morph gate, fer 20 / bio 15 | `['stalker','sporeweaver']` |
| Morph gate, only biolum 14 | `['sporeweaver']` |
| Morph gate, fer 100 / agi 60 / vit 59 | `['stalker','galewing','geoshell']` |
| Stalker gate at 419 vs 420 essence | `[]` vs `['ravager']` |
| Ravager (apex) at 9999 essence | `[]` |
| Evolve at 1 HP / at 20-of-225 HP | 180/225 and 272/340 — both exactly **80 %** |
| Damage 26 in caldera / +frenzy / crystal target / +shield | **31 / 38 / 21 / 7** |
| Marsh cooldown on 2.0 s primary | **1.6 s** |
| Essence mote vs Ferocity mote pickup | +11 essence, 0 affinity / +19 essence, **+5 ferocity** |
| Biome discovery grant | `quest` effect `"Discovered Biolume Marsh +35"`; entering the target biome adds +45 (80 total) |
| Elite ladder walk | 2 normal → step 1 (+35); 3 elites → steps 2,3 (+65,+95,+28 each); each guardian → +150 and re-arms |
| Growth-0 completed as Morph | `growthStep` 0 → **2** (the +40 step skipped) |
| Ability effect vs broadcast | pending `['slash']` → broadcast `[]` (VFX bug confirmed) |
| In-tick effects | guardian damage number `26` and quest effects **are** broadcast |
| Respawn | form `egg`, HP 90, essence/score/kills/affinities 0, discovered `['meadow']` |
| PvP gates | both-in-sanctuary `false`; egg-in-sanctuary `false`; apex-in-sanctuary vs outside attacker `true` |

**Live server probe** (real `tsx server.ts` + real `ws` client on port 3111, realm `probe-realm`):

| Check | Result |
|---|---|
| HTTP entrypoints | `GET /` 200 (Vite-transformed `main.tsx`), `GET /api/realms` → `{"realms":[{"name":"main-realm","players":0}]}` |
| `join` → `world:init` | `{playerId:"p_d0", realm:"probe-realm", worldSize:4800}` ✓ |
| Snapshot rate | **50 `world:state` messages in 2.5 s = 20 Hz**, matching `setInterval(…, 50)` |
| World population in a fresh realm | **53 critters** (41 normal + 8 elite + 4 guardians), exactly as computed; leaderboard 1 |
| Mote interest-culling | only **55 of 180** motes sent to a player at spawn (box ±1350 × ±1050) |
| Server authority | `{type:'evolve', targetForm:'behemoth'}` sent while an Egg → ignored, still `egg`, `canEvolveTo: []` |
| Ability side effects | casting Egg primary set `affinities.biolum = 2` and `primaryCooldown` counting down from `2.0` ✓ |
| Chat | own message echoed back plus the system "appeared as an Egg" line; `chatHistory` 1 on init |
| Snapshot `effects` | empty on ticks with no in-tick events — consistent with §6.1 |

Not verified: the browser-rendered game (no headless browser here); all client-rendering findings come from reading the full source.
