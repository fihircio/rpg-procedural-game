# Xenogorgon: Glacial Matriarch — Story Notes

**The Site-501 incident, the Prime, and her last egg**

*Story bible and canon reference for the game. Compiled 17 Dec 2026 from the shipped code; the Jungle Campsite cast (§4.4, §9.7) was added 19 Dec 2026. The primary source is `repo/src/game/story.ts`; the other files are listed in §10.*

> **How to read this document.** Quoted text and blockquotes are copied **verbatim** from the game (panels, logs, toasts, callouts, bestiary names and lore). Anything marked **[suggested canon]** is connective tissue proposed by this document — it is not in the game yet, and is yours to accept or reject. §11 is reading and tone, not script. File references are to `repo/src/...`.

---

## 1. Title, hook and logline

- **Title:** *Xenogorgon: Glacial Matriarch*
- **Title-screen kicker:** `SITE-501 · PROJECT DODO — CONTAINMENT FAILED`
- **Title-screen hook (verbatim):** "They came to bring back a dodo. Something older came out of the tank instead — and her last egg is loose in the jungle. Hunt, grow a brood, and take the ruins back."
- **README's one-line hook (verbatim):** "They came to bring back a dodo. Something older came out of the tank instead."
- **One-line pitch:** The lab tried to revive a dodo; it revived a mother; you are her last egg.
- **README's one-breath version (verbatim):** "You are the last egg of the Prime, the three-tongued thing that Site-501's Project DODO made when it tried to revive an extinct bird. Hatch, hunt, choose which of your mother's three tongues you keep, grow a brood, read what the lab wrote about you — and take the ruins back." Its closing line: "The dodo was never the mission."
- **Opening of the prologue (card 1, verbatim):**
  > They came to bring back a bird that went extinct before history began.
  >
  > All they needed was one clean sample: SCP-50109802 — recovered from the glacier, older than the ice itself.

### What the names mean

| Name | What it is | Where it is said |
|---|---|---|
| **Xenogorgon** | The game's name for the creature the last egg grows into — the adult matriarch body ("The full Xenogorgon"; the default evolved form name is just "Xenogorgon"). Site-501's logs never use the word: to the lab she is SCP-50109802, "the subject", "the Prime", "the Apex Dreadgorgon". It is the name on the player's side of the glass. | `lifecycle.ts`; `evolution.ts` `getEvolvedFormName`; title |
| **Glacial Matriarch** | The last egg's title — the prologue's closing kicker, and the name the epilogue gives her once the Prime is gone: "Her last egg is the Glacial Matriarch". "Glacial" reaches back to the specimen's origin in the Frozen Glacier; "Matriarch" to the mother, the nest and the brood. | Prologue card 7; `ascensionEpilogue`; title screen |
| **Site-501** | The lab and research station in the Overgrown Ruins; the biome is displayed as "Site-501 Ruins". Enclosed after the breach. | Archive 1–7; `worldGen.ts`; `rules.ts` |
| **Project DODO** | Site-501's programme to bring back the dodo — "Not a lookalike — the bird itself". Suspended after the breach. | Archive 2; README |
| **SCP-50109802** | The specimen: one clean sample recovered from an ice core, forty metres down, at the head of the Frozen Glacier. "The sample is registered as SCP-50109802." It is what they found; the Prime is what came out. | Archive 2–3; cards 1–2; lab stencil |
| **the Prime** | What came out of the tube — "a prime titan of an ancient prehistoric strain, older than the dodo she was supposed to become"; the mother of the clutch; the boss. "The logs call her the Prime." | Archive 7; bestiary; card 4 |
| **Apex Dreadgorgon** | The lab's name for her: "The lab calls her the Apex Dreadgorgon." Classification "The Prime — Colossal Apex"; threat tier "CATASTROPHIC". The boss. | Bestiary; archive 7; boss alert |
| **Trial 14** | The lab trial at 03:12 in which SCP-50109802 was put to the dodo scaffold — the reaction, the three tongues and the breach. Distinct from the player's twelve **Trials** (§13). | Cards 2–3; archive 4; breakout HUD |

**"The cold thing they thawed."** The specimen is the cold thing: "Recovered from an ice core at the head of the Frozen Glacier, forty metres down." "It is dormant, and it is warm." "older than the ice itself". The mother carries that cold with her — "Plates like basalt, a cold in the air that isn't weather" — while her nest is the one warm place in the story: "something warm began to move", and the egg left behind is "warm, alive". **The mother is what they thawed; the Glacial Matriarch is her last egg, and the title passes to her.** [suggested canon: the "Glacial" title is the daughter inheriting the mother's cold origin, not a separate glacier event.]

---

## 2. The story in brief

*The mother's story is the prologue — cards 1–3, the playable breakout, cards 4–7. The daughter's story is the run.*

1. **The mandate.** Deep in the jungle, Site-501 runs Project DODO: "Bring back the dodo. Not a lookalike — the bird itself." All they need is one clean sample, SCP-50109802, recovered from the Frozen Glacier, older than the dodo it is meant to rebuild. The board asks why the dodo. Dr. Halden's answer: "because nobody will mourn a bird they never met. Species come back quietly or not at all."
2. **Trial 14, 03:12.** The tank clouds. In the projection ring, "the dodo they were promised never appeared." The glass bulges from the inside; the lights go amber. The sample takes the dodo scaffold and does not stop there — "It built a body of its own in ninety seconds."
3. **The three tongues.** One that burned. One that moved like wind. One that made more. "It was not the dodo. It was older than the dodo. It was the mother." The lab calls her the Apex Dreadgorgon; the logs call her the Prime. "The Apex Dreadgorgon is not a thing we made. She is what came out of the tube — the Prime."
4. **The breach.** "It broke the tube." It eats every professor in the room and goes out through the research station and into the trees. The recovery team finds "Dr. Halden's glasses, his notes, and nothing else. No one in the west wing answered." "Subject is not in the building. Subject is not in the perimeter. Subject is in the trees."
5. **Two days later.** In a clearing at the edge of the ruins, under the ferns, a clutch. The nest is empty; there were eggs in it; one is left — "warm, alive, and it does not want to be found." "You are the last egg she left behind." A field terminal is left on and the perimeter post left standing, so whoever reads it knows what the egg came from. The order comes down: Site-501 is enclosed, Project DODO is suspended, the Expedition is on standby — "If the egg hatches, we will find it." "The dodo was never the mission. The dodo was the excuse."
6. **The run.** You are the last egg. Hatch, hunt, grow through seven stages; choose builds; at the nymph, choose which of your mother's three tongues you keep; grow into a matriarch, take an apex form, build a nest and a brood. Read the seven logs. The Expedition's trackers are out. The Prime still walks the ruins, "still looking for her last egg." A short walk out, someone has pitched a camp: campers, livestreamers with cameras, and two adventure hunters who came for "different kinds of animal, but not us" — and find the one creature that has never been on any animal show.
7. **Ascension.** Complete the twelve Trials; the Prime is gone; "Her last egg is the Glacial Matriarch"; the jungle has taken the building back. Read all seven logs first and the ending adds: "the three tongues are one." The run can continue after the victory screen.

---

## 3. Canon timeline

**Time in the game.** Only five things are timed or measured: **Trial 14 at 03:12**; the body "built ... in ninety seconds"; **two days** of tracking / **"TWO DAYS LATER"**; the specimen's **forty metres** depth and its age ("twice the age of the oldest known fossil"); and the run's own **"Day N"** counter. There is no year, month, weekday or founding date. Any ordering beyond the panel/archive sequence is marked below. The **playable breakout is the mother's origin** — "you are what came out of the tube" — while every run starts as her last egg.

1. **Site-501 founded; Project DODO's mandate.** [suggested canon: the game dates neither the station's founding nor the start of the project, and does not say who built the lab among the older ruins; it has a board, a budget, containment level 2, and enough history to reach a "Trial 14".] The mandate (archive 2): "Bring back the dodo. Not a lookalike — the bird itself. Extinct before recorded history, and we have a sample that predates it." ... "The board asked why the dodo. Dr. Halden said: because nobody will mourn a bird they never met. Species come back quietly or not at all." ... "Budget approved. Containment level 2. The sample is registered as SCP-50109802."
2. **Before Trial 14 — SCP-50109802 is recovered.** [suggested canon: recovery precedes the mandate — the mandate already refers to "a sample that predates it", and the archive's reading order puts Recovery after Mandate.] "Recovered from an ice core at the head of the Frozen Glacier, forty metres down. The core was dated at twice the age of the oldest known fossil." "The tissue is not avian. It is not anything we have a name for. It is dormant, and it is warm." "Dr. Halden's note: 'It does not read as a seed. It reads as a mother.'"
3. **Trial 14, 03:12 — the reaction.** Card 2: "The tank clouded. The room went quiet." "In the projection ring, the dodo they were promised never appeared." Card 3: "Once. Twice. The lights in the room went amber." "Something in the sample was not going to wait for the protocol." Archive 4: "The sample took the dodo scaffold and did not stop there. It built a body of its own in ninety seconds." "It has three tongues. One burns. One moves. One breeds. We don't have a protocol for any of them." "Halden wanted to keep going. The board said hold. The board should have said run." [suggested canon: the exact interleaving inside 03:12 (ninety-second body build → three tongues → the board's "hold" → the tube going from the inside); the logs and cards order it this way but give no further clock times. "Trial 14" implies Trials 1–13; the game never describes them.]
4. **03:12 — the breach.** "Handshake lost at 03:12. Tube 3 is gone from the inside." Card 5: "It broke the tube." "It ate every professor in the room — then it went out through the research station and into the trees." The playable breakout dramatizes this from the creature's side: five hits shatter the tube; the four professors in the chamber — Dr. Halden, Dr. Osei, Dr. Park, Dr. Lindqvist — flee, are caught and eaten; the exit opens "INTO THE TREES". Banner: "CONTAINMENT FAILED" / "SUBJECT UNCONTAINED — THEY ARE RUNNING"; escape: "INTO THE TREES" / "YOU ARE OUT".
5. **After the breach — the recovery.** "The recovery team found Dr. Halden's glasses, his notes, and nothing else. No one in the west wing answered." The recovery order: "Site-501 is enclosed. Project DODO is suspended. Everything that ever had a name in this building is now 'the subject'." "The Expedition is on standby. If the subject returns to the ruins, the Expedition will not be gentle. If the egg hatches, we will find it." "The dodo was never the mission. The dodo was the excuse."
6. **The tracking — two days.** "We tracked her for two days before the trail went cold at a clearing south-east of the ruins." "The nest is empty. There were eggs in it. One is left — warm, alive, and it does not want to be found." "I am leaving this terminal on and the perimeter post standing. If the egg hatches, I want whoever reads this to know what it came from." [suggested canon: the Field Note is written by a member of the tracking party after the mother moved on; the "we" is never identified. See §12.]
7. **TWO DAYS LATER — the clutch in the clearing.** Card 6: "At the edge of the ruins, under the ferns, something warm began to move." "You are the last egg she left behind." Card 7: "The jungle is yours to take. Find Site-501 in the ruins." "Read what they wrote. And when the Apex Dreadgorgon comes — remember where you came from." The run opens on the egg in the clearing at the centre of the seeded world; the perimeter post is a short walk out, and Site-501 is fixed in the ruins ring.
8. **The run — the last egg grows.** The seven-stage ladder below, the three lineages, the twelve Trials, the living Site-501, the Expedition trackers, and the Prime. The archive's last log is a present-day note: "We saw her at the ruin's edge today. Bigger than the report. Plates like basalt, a cold in the air that isn't weather." "She did not attack. She looked through us the way a mother looks for something she lost." "And somewhere in the ruins, she's still looking for her last egg."
9. **The Trials and ascension.** See §8. Completing all twelve Trials ends the run on the "Ascension" screen. The Hunt trial "Dreadgorgon Slain" is "Slay the Apex Dreadgorgon."; the Evolution trial "Ascension" is "Reach an apex form — Pyre-Maw, Stalker-Arachnid or Brood Matriarch." [suggested canon: the player's twelve Trials are the daughter's answer to her mother's Trial 14 — the game names both "Trials" and never says so.]
10. **The epilogue.** "The Prime is gone. Her last egg is the Glacial Matriarch, and the jungle has taken the building back..." (both variants in §8). "the three tongues are one" appears only with the full archive. "Keep Playing" walks back into the run.

### The run's seven stages (verbatim stage blurbs)

`LIFE_STAGE_ORDER`: **egg → facehugger → cocoon → nymph → juvenile → matriarch → apex**. Growth is driven by biomass earned (20 → nymph, 60 → juvenile, 130 → matriarch); the apex step is the committed lineage's tier-3 form. Forms are 2-2-3: two facehugger builds, two cocoons, three lineage nymphs, three apexes.

| Stage | Blurb (`lifecycle.ts`) | Form choice |
|---|---|---|
| **Egg** | "A warm clutch in the clearing. Nothing to do but hatch." | — |
| **Facehugger** | "A blind, spider-limbed larva with a clamping mouth and sticky under-setae. It hugs a living face, and pupates inside the host it held." | Clasper / Skitter (once the larva has earned a little biomass) |
| **Cocoon** | "Pupating — inside a host if it can hold one, otherwise on the ground. Shelled, immobile, and now able to lay a brood clutch." | Brood Sac / Iron Chrysalis |
| **Nymph** | "Six legs, a hard little head, and acid glands that have just come in." | **Pyre Nymph / Stalker Nymph / Brood Nymph — the lineage commitment** |
| **Juvenile** | "Old enough to breathe fire, too young to build a nest." | — |
| **Matriarch** | "The full Xenogorgon: acid, roar, leap, a nest and a brood of her own." | — |
| **Apex** | "A lineage committed and its form taken. The end of the lifecycle." | **Apex form of the committed lineage** |

### The twelve Trials (the run's goal system)

*The HUD's **Trials** card shows one active trial per chain — Exploration, Hunt, Evolution — and each completed trial pays biomass; completing all twelve ends the run in Ascension (§8). The names are also story beats: the last Hunt trial is the mother; the last Evolution trial is "Ascension". The capital-T **Trials** are the player's; the lab's is **Trial 14**.*

| Chain | Trial | What it asks (verbatim description) |
|---|---|---|
| Exploration | First Steps | "Discover 3 biomes." |
| Exploration | Wide Wanderer | "Discover 3 more biomes." |
| Exploration | Into the Dark | "Descend into the caverns through a sinkhole." |
| Exploration | Above the Canopy | "Climb to the high canopy or the sky ledges." |
| Hunt | First Blood | "Slay 5 creatures." |
| Hunt | Seasoned Hunter | "Slay 10 more creatures." |
| Hunt | Trophy Hunter | "Slay 3 elite creatures — brutes, hunters, crystal beetles or crag raptors." |
| Hunt | Dreadgorgon Slain | "Slay the Apex Dreadgorgon." |
| Evolution | First Mutation | "Buy 2 evolution upgrades." |
| Evolution | Brood Mother | "Hatch 3 brood allies." |
| Evolution | Deep Mutation | "Buy 3 more evolution upgrades." |
| Evolution | Ascension | "Reach an apex form — Pyre-Maw, Stalker-Arachnid or Brood Matriarch." |

---

## 4. Cast

**The player has two roles, and they are two different people in the story.** In the **playable breakout** you are "the reaction" — the three-tongued thing that came out of Tube 3, who becomes the Prime. In the **run** you are her last egg, who grows into the matriarch and, at ascension, the Glacial Matriarch. The breakout's three tongues are the mother's; the run's three lineages are which of those tongues her daughter keeps. The README puts it plainly: the playable prologue is "a short lab escape where you *are* the reaction"; "After that, every run starts as the last egg she left behind."

### 4.1 The principals

| Cast | Role | What we know | Where |
|---|---|---|---|
| **The Prime — "Apex Dreadgorgon"** | The mother; what came out of Tube 3; the boss; the Hunt trial's target. | Classification "The Prime — Colossal Apex"; habitat "Site-501 Ruins · Glacial Basins"; threat "CATASTROPHIC". "What came out of Tube 3. The lab calls her the Apex Dreadgorgon; the logs call her the Prime — a prime titan of an ancient prehistoric strain, older than the dodo she was supposed to become. She is the mother of the clutch in the clearing, and she is still looking for her last egg." "She is what came out of the tube — the Prime." "She looked through us the way a mother looks for something she lost." | Bestiary `boss`; archive 7; card 4; boss alert; §5 |
| **The Gigantic Ultra** | The Prime's elder; an optional end-of-run titan, not in the prologue or the archive; not one of the twelve Trials' targets. | Classification "The Ultra — Colossal Apex"; habitat "Anywhere the hunt has run too long"; threat "ULTRA". "The Prime was the trial's first child; the Ultra is what the reaction becomes when it is allowed to grow. An obsidian-plated colossus crowned with a forest of horns, her chest split by magenta heat, she wakes only once the hunt has dragged on — or once her elder sister is put down. Her vitality is exactly three times the matriarch's at the moment she rises." Wakes 12 s after the Prime is slain, or on a late timer (~160 s) when no boss stands; never respawns; drops two Apex Cores; pays +1500 score / +120 biomass. [New canon, added 17 Dec — she is a second titan, not the Prime and not the mother.] | Bestiary `ultra`; engine; §5 |
| **The player — in the breakout** | "the reaction"; the mother before she is the Prime. | "TRIAL 14 — you are what came out of the tube." "One clean sample. One dodo that never came back. Now there is a dark mass in the glass with three tongues — and four professors on the wrong side of the ring. Break out before they find the door." You attack with three tongues. | `PrologueBreakout.tsx`; README; §6.2 |
| **The player — in the run** | The last egg; the matriarch; at ascension, "the Glacial Matriarch". | "You are the last egg she left behind." "her last egg is loose in the jungle. Hunt, grow a brood, and take the ruins back." "Her last egg is the Glacial Matriarch, and the three tongues are one." The seven-stage ladder; the three lineages; the apex forms. | Cards 6–7; title; `lifecycle.ts`; `evolution.ts`; epilogue |
| **Site Researchers** | Surviving lab staff; harmless residents and witnesses; "the last lab gossip they have left". | Classification "Surviving Lab Staff"; habitat "Site-501 Ruins · Perimeter Post"; threat "Harmless". "A professor who was out of the chamber at 03:12 — or one who came back to look. The lab coat is still white; the hands are not steady. They hide by the terminals, whispering readings into a dead recorder, and will not raise a hand against you." Three spawn at Site-501. "Something is still alive at Site-501". | Bestiary `researcher`; engine; §9.4 |
| **The Expedition — "Expedition Tracker"** | The lab's armed response; still on standby; the enemy tracker. | Recovery Order: "The Expedition is on standby. If the subject returns to the ruins, the Expedition will not be gentle. If the egg hatches, we will find it." Bestiary: "Expedition Tracker", classification "Site-501 Recovery Squad", habitat "Site-501 Ruins · High Threat Sectors", threat "Severe". "Armored Site-501 recovery operatives sent out when high alert or scorched trails are detected — the lab’s answer to whatever got out." Patrol alert: "Hunter Patrol Nearby!". | Archive 6; bestiary `hunter`; engine |
| **Jungle Campers** | Weekend campers; harmless residents; easy biomass. | Classification "Weekend Camper"; habitat "Jungle Campsites · Canopy & Fernglade"; threat "Harmless". "Tourists under canvas a short walk from the clearing: a tent, a fire, a cooler of beans and absolutely no idea what lives past the treeline. They came to get away from it all; they got away from it more thoroughly than they planned." | Bestiary `camper`; engine; §9.7 |
| **Livestream Campers** | Jungle livestreamers; harmless but loud; the camera is the threat. | Classification "Jungle Livestreamer"; habitat "Jungle Campsites · Canopy & Fernglade"; threat "Harmless · Extremely Online". "Camera, phone on a gimbal, a ring light and four bars of signal in the middle of the jungle. To them the matriarch is not a monster: she is the clip that finally breaks their channel." | Bestiary `vlogger`; engine; livestream HUD; §9.7 |
| **Adventure Hunters** | Armed hunters who came for deer and boar; ignore the matriarch until they find "the weird creature", then call it in and open fire. | Classification "Jungle Adventure Hunter"; habitat "Jungle Campsites · Canopy & Fernglade"; threat "Armed · Hostile once spotted". "Came out here to hunt deer, boar and anything else with a tag — 'different kinds of animal, not us'. Then they found a thing that has never been on any animal TV show, and the hunt stopped being about deer." | Bestiary `adventurer`; engine; §9.7 |
| **The Revenant Dodo** | "Project DODO's Only Success" — the dodo that actually came back; round, plump, harmless, unimpressed. | Classification "Project DODO's Only Success"; habitat "Site-501 Ruins · Perimeter Post"; threat "None". "Round, plump and utterly unimpressed: the one thing the lab actually brought back. It has no idea it is a miracle. It knows where the berries are, and it would like to get back to them." "It is the whole reason Site-501 exists — do with it what a matriarch does." | Bestiary `dodo`; engine; §9.5 |
| **The dodo (the extinct bird)** | The mission's stated object; the projection ring's missing image; the excuse. | "They came to bring back a bird that went extinct before history began." "In the projection ring, the dodo they were promised never appeared." "Bring back the dodo. Not a lookalike — the bird itself. Extinct before recorded history, and we have a sample that predates it." "The sample took the dodo scaffold and did not stop there." "The dodo was never the mission. The dodo was the excuse." | Cards 1–2; archive 2, 4, 6 |
| **The three tongues** | The mother's three weapons; the shape of the daughter's three lineages; the run's central choice. | "One that burned. One that moved like wind. One that made more." "It has three tongues. One burns. One moves. One breeds. We don't have a protocol for any of them." The boss callouts; "the three tongues are one." | §5 |

### 4.2 The four professors, line by line

*Breakout toast chrome is `Dr. Name — caught` above the quote in curly quotes (`“…”`); the quotes below are verbatim. **Each breakout quote is a fragment of an archive log** — a design joke the game never points out: you eat the people, then read what they wrote. The archive names only Halden; the other attributions are attached by the breakout.*

| Professor | Breakout toast quote | Archive echo | Accent / tells | What we know |
|---|---|---|---|---|
| **Dr. Halden** | “It does not read as a seed…” | Archive 3: "Dr. Halden's note: 'It does not read as a seed. It reads as a mother.'" | Amber `#fbbf24`; glasses; white coat, grey hair | The lead — the only professor the archive names by name (mandate, specimen, trial, breach). "Dr. Halden said: because nobody will mourn a bird they never met." "Halden wanted to keep going. The board said hold." "The recovery team found Dr. Halden's glasses, his notes, and nothing else." Survivor chatter addresses him: "Halden? Is that you?" |
| **Dr. Osei** | “The dodo was never the mission.” | Archive 6: "The dodo was never the mission. The dodo was the excuse." | Teal `#67e8f9`; dark hair, no glasses | One of the four in the chamber. [suggested canon: the voice behind the Recovery Order / the dodo line — the archive does not name its author.] The line also appears in survivor chatter: "The dodo was never the mission!" |
| **Dr. Park** | “Tube 3 is gone from the inside.” | Archive 5: "Handshake lost at 03:12. Tube 3 is gone from the inside." | Violet `#a78bfa`; dark hair, no glasses | One of the four in the chamber. [suggested canon: the breach-terminal voice.] |
| **Dr. Lindqvist** | “Subject is in the trees.” | Archive 5: "Subject is not in the building. Subject is not in the perimeter. Subject is in the trees." | Ember-orange `#fb923c`; brown hair, no glasses | One of the four in the chamber. [suggested canon: the breach-terminal voice.] Note the spelling: **Lindqvist**, with a v. |

**Who survived?** "It ate every professor in the room" scopes to the chamber — the four named above, in the west wing ("Site-501 · west wing, night"; "No one in the west wing answered"). The **Site Researchers** are the rest of the staff: "A professor who was out of the chamber at 03:12 — or one who came back to look." Their chatter confirms it: "I was in the east wing, I heard nothing—", and the kill flavour line is "…I was in the east wing…".

### 4.3 Unseen voices

- **The board.** "The board asked why the dodo." It approved the budget, then "said hold" at the reaction. "The board should have said run." Who sits on it is never stated. [suggested canon: a Project DODO oversight board; the Expedition answers to it.]
- **The Field Note author.** "We tracked her for two days... I am leaving this terminal on and the perimeter post standing." Unnamed; the "we" is a tracking party. [suggested canon: a surviving researcher or sympathizer — see §12.]
- **The recovery team / tracking party.** The "we" of archive 5 and 7 and the Field Note; unnamed.
- **"The subject."** The official de-naming of everything in the building: "Everything that ever had a name in this building is now 'the subject'." See §11.

### 4.4 The Jungle Campsite humans — the one thing that has never been on TV

The lab came to bring back a bird. The campers came for a weekend. Two tents, a campfire, a tripod camera and a cooler of beans, pitched a short walk out in the canopy/fernglade (§9.7). They are the story's **audience**: not scientists, not the Expedition — people who look at the matriarch and see either a horror, a clip, or the trophy of a lifetime.

- **The campers** are the ordinary ones: "Did you hear that?" · "Pass the beans, would you?" · "I'm not going out there." · "The tent's leaking again." When the matriarch comes near: "What is that—?!" / "Something's in the trees—!" / "Get back to the tent—!"; caught: "No—!" / "Help—!"; the kill flavour is **"…should've stayed in the tent."**
- **The livestreamers** are the ones with cameras: they came for content and find it — "Chat, we are live from the Emerald Canopy!" · "Okay chat, today we're looking for… anything that moves." The moment they see the matriarch the stream goes live: "Chat— chat, are you seeing this?!" · "What… what IS that thing?!" and while the audience climbs: "Clip it! Somebody clip it!" · "Chat is losing it— look at the size of it!" · "We're going viral, chat— don't stop filming!" Caught: "Chat— I'm gonna—" / "Oh my god—!"; kill flavour **"…and that's the clip."** The stream's viewers are the Expedition's early-warning system: every second on camera leaks alert, and 1K / 5K / 15K viewers mean "CHAT IS LOSING IT" / "CLIP GOES VIRAL" / "THE EXPEDITION IS WATCHING".
- **The adventure hunters** did not come for monsters: "Tracks are fresh. Something big came through here." · "Nothing but dodos. Keep moving." · "I'm telling you, it's a big cat." — "different kinds of animal, but not us." Then they find the one creature that has never been on any animal TV show: **"That's… not on any animal show."** · "Forget the boar. Look at THAT." · "It's looking right at us. Call it in—!"; the hunt turns, both hunters turn hostile (+15 alert), and they shout "Open fire—!" / "Don't let it reach the trees—!"; caught: "No—!" / "Get it off—!"; kill flavour **"…not on any animal show."**
- **Hook to the rest of the story:** the camp is the world's mirror for the player. The lab named her "the subject"; the campers call her "that thing"; the vloggers call her "the clip"; the hunters call her "not on any animal show". The Expedition is the only force that already has a word for her ("the subject") — and the livestream is how the rest of the world starts to get one. Nothing at the camp knows about Site-501, Project DODO or the Prime; the campers are simply the first outsiders to meet the Glacial Matriarch, and every one of their lines is written to be **plausibly what a real person would say on camera**. [New canon, added 19 Dec.]
- **What is canon vs. gameplay:** the camp, the lines, the bestiary entries, the stream titles and the chat are canon; the viewers/chat are the game's fictional audience inside the stream overlay, not a real network feature. The camp is a normal procedural landmark, not in the archive or prologue; §12 keeps open what the Expedition does with the footage.

---

## 5. The three tongues

The three tongues are the story's central image, and the game runs them through four layers: **the mother's body, the player's build, the boss fight, and the ending.** The mother has all three — and in the breakout you play her with all three. The last egg inherits them and must choose which of her mother's tongues she keeps. Read all seven logs before ascending and "the three tongues are one."

**The key texts (verbatim).**
- Card 4 — "Three tongues came out of the dark." "One that burned. One that moved like wind. One that made more." "It was not the dodo. It was older than the dodo. It was the mother."
- Archive 4 — "It has three tongues. One burns. One moves. One breeds. We don't have a protocol for any of them."
- Bestiary tactics — "Read her three tongues: an 🔥 ember slam rings the ground under you, a 🌀 brood fan looses eight violet mortars, and a 🌪 wind dash crosses the arena in a teal blur — sidestep it and punish the recovery. Pounce with Glacier Leap during those beats and let the brood draw fire."
- Full-archive epilogue — "...and the three tongues are one."
- README — "choose which of your mother's three tongues you keep". (The in-game choice screen itself says **"Commit to a lineage"**; see below.)

**The mapping.** The three tongues are the three lineages. The colour coding runs from the prologue art and breakout through the three-dot motif (`#fb923c` / `#67e8f9` / `#a78bfa`), the affinity meters (`AFFINITY_PATH_COLORS` in `EvolutionModal.tsx`), and the boss callouts.

| Tongue | Prologue line / archive line | Colour | Player lineage | Nymph form (commits) | Apex form | What it does | The Prime's attack |
|---|---|---|---|---|---|---|---|
| **Ember** | "One that burned." / "One burns." | Ember orange `#fb923c` | Thermal — "Pyre-Maw Lineage" | **Pyre Nymph** | **Pyre-Maw Ravager** | Burns: thermal breath/acid, wider fire cone, scorch; thermal affinity comes from burning things | **🔥 EMBER TONGUE** — a close-range ember slam that rings the ground under you |
| **Wind** | "One that moved like wind." / "One moves." | Teal `#67e8f9` | Mobility — "Stalker-Arachnid Lineage" | **Stalker Nymph** | **Stalker-Arachnid** | Moves: speed, silent steps, Glacier Leap, lethal pounce; mobility affinity comes from moving and leaping | **🌪 WIND TONGUE** — a telegraphed wind dash across the arena |
| **Brood** | "One that made more." / "One breeds." | Violet `#a78bfa` | Brood — "Brood Matriarch Lineage" | **Brood Nymph** | **Brood Matriarch** | Makes more: eggs, hatchlings, drones, double clutches, larger swarm; brood affinity comes from laying and hatching | **🌀 BROOD TONGUE** — a fan of eight violet bio-mortars |

### The commitment — "which tongue do you keep"

- **Where:** the **Nymph**, stage 4 of 7 — the moment the larva breaks out of the cocoon. The screen is titled **"Commit to a lineage"**; the subtitle is "Your play leans Thermal." / "Your play leans Mobility." / "Your play leans Brood." plus "This locks the other two lineages for the rest of the run." The options are **Pyre Nymph**, **Stalker Nymph** and **Brood Nymph**; each blurb names the commitment — e.g. "Commits the run to the thermal lineage; acid comes faster and bites harder." The option that matches your play carries a **"◆ RECOMMENDED"** badge ("your play leans this way"). The README's shorthand is the story key: "choose which of your mother's three tongues you keep."
- **What it closes:** the first commitment wins. The other two lineages' apex-tier upgrades close for the run; trying one flashes "Lineage closed — one apex per run". The committed branch can reach tier 3; when it does, its **apex form** unlocks ("METAMORPHOSIS · <form>"; "APEX: <form>!"), the run enters the **Apex** stage, and the Evolution trial **"Ascension"** ("Reach an apex form — Pyre-Maw, Stalker-Arachnid or Brood Matriarch.") is marked.
- **Before the commitment** the two earlier choices already lean: Clasper (brood), Skitter (mobility) at the facehugger; Brood Sac (brood), Iron Chrysalis (thermal) at the cocoon. The commitment is the point where the choice actually closes.
- **The ending:** the full-archive epilogue says "the three tongues are one." The partial epilogue does not. [Reading: the mother held all three; the daughter keeps one; the complete ending says the one is also all of them, or that the mother's three are finally reconciled in her last egg. The game leaves the mechanism poetic.]

### The Prime's three attacks (in play)

The boss is "The Prime — Colossal Apex": "CATASTROPHIC", habitat "Site-501 Ruins · Glacial Basins". She announces each attack with a floating callout, an acoustic ripple and a sound; each has its own colour tell. The bestiary's read: "an 🔥 ember slam rings the ground under you, a 🌀 brood fan looses eight violet mortars, and a 🌪 wind dash crosses the arena in a teal blur — sidestep it and punish the recovery."

| Attack | Callout | Range & windup | Colour / tell | Effect | Recovery & counter |
|---|---|---|---|---|---|
| **Ember tongue** | `🔥 EMBER TONGUE` | Close (< 120); 0.72 s windup | Orange `#fb923c`; a ring on the ground **under the player** | 88-unit ground slam (plus player radius); damage on the slam, camera kick | 1.2 s recovery; side-step the ring, then punish. Bestiary: "an 🔥 ember slam rings the ground under you" |
| **Brood tongue** | `🌀 BROOD TONGUE` | Mid (120–460); alternates with the wind dash; 0.65 s windup | Violet `#a78bfa`; ripple at the boss | Eight violet bio-mortars in an even ring around her, offset toward the player; 260 px/s; 18 damage each | 1.6 s recovery; weave through the gaps. Bestiary: "a 🌀 brood fan looses eight violet mortars" (the bestiary calls it a fan; the code fires eight in a ring) |
| **Wind tongue** | `🌪 WIND TONGUE` | Mid (120–460); the other half of the mid-range alternation; 0.62 s windup | Teal `#67e8f9`; wind streaks along the lane, a ring at the far end showing the reach | Dash at 620 px/s for 0.4 s (≈ 248 units); 65% of slam damage; 380 knockback | 1.35 s miss recovery, 1.5 s if it hits; side-step the lane and punish the recovery. Bestiary: "a 🌪 wind dash crosses the arena in a teal blur — sidestep it and punish the recovery" |

- **Encounter frame:** the alert is "APEX DREADGORGON NEARBY!"; she spawns on a timer (85 s into a run, then every 115 s, and not while you are in a nest, sheltered, on high vantage or in the sky). "The lab calls her the Apex Dreadgorgon; the logs call her the Prime." The Hunt trial "Dreadgorgon Slain" is "Slay the Apex Dreadgorgon."; on death she yields an "Apex Mutation Core (+75 Biomass)" (bestiary weakness line).
- **The design point:** all three attacks are the tongues the daughter had to choose between. The mother uses all three; the last egg keeps one.

**The Gigantic Ultra (new, 17 Dec — the optional final boss).** The Ultra is the Prime's elder and the answer to "what if the reaction were allowed to keep growing": a horned colossus with magenta chest heat and a vitality exactly three times the matriarch's when she wakes. She is **not** the Prime (the Prime is the mother; the Ultra is a second titan, new canon that appears in neither the prologue nor the archive) and she is **not** one of the twelve Trials' targets. She wakes **12 s after the Prime is slain**, or on a **late timer (~160 s into a run)** once no boss is standing — never while the Prime is alive, at most once per run, and the Prime's respawn waits until she has had her turn. Her three tongues are the Prime's grown enormous: an ember slam with 0.86 s windup and 112 + player-radius reach for 42 damage and 560 knockback (1.05 s recovery); **twelve** brood mortars at 24 damage each (245 speed, 11 radius, 1.9 s life, 1.45 s recovery); and a wind dash at 720 speed for 0.44 s (≈317 units) at 78% of her slam damage, 20 padding and 520 knockback (1.2 s miss / 1.3 s hit recovery). Her fall drops **two Apex Cores** and pays **+1500 score, +120 biomass**; bestiary "Gigantic Ultra — The Ultra — Colossal Apex", threat "ULTRA". [Design note: this is the requested "gigantic ultra … massive HP" boss; her HP is snapshotted at spawn as **3× the player's current max HP**, so she scales with the run, and her boss bar shows "GIGANTIC ULTRA".]

### Where "three tongues" appears

| Place | What it does |
|---|---|
| **Prologue** | Card 4 — "Three tongues came out of the dark." plus "One that burned..." and "It was not the dodo... It was the mother." Card 3's trial art hides three coloured glints under the glass (code comment: "the three lineages, glinting under the glass": orange, teal, violet). |
| **Breakout** | Intro: "a dark mass in the glass with three tongues — and four professors on the wrong side of the ring." The player attacks with three tongues: three coloured trails (ember, teal, violet; `LINEAGE` / `TONGUE_SIDE` in `PrologueBreakout.tsx`). The HUD's three dots are the same three colours. |
| **Archive** | Trial 14 — "It has three tongues. One burns. One moves. One breeds. We don't have a protocol for any of them." |
| **Boss** | Callouts `🔥 EMBER TONGUE` / `🌀 BROOD TONGUE` / `🌪 WIND TONGUE`; colour-coded telegraphs and rings; three attacks. |
| **Bestiary** | Apex Dreadgorgon lore ("older than the dodo she was supposed to become") and tactics ("Read her three tongues..."). |
| **Ending** | Full-archive epilogue: "and the three tongues are one." |
| **README** | "choose which of your mother's three tongues you keep." |

---

## 6. The prologue script

**Flow.** Seven cards are split around the playable breakout: **cards 1–3 → "Break out" → playable breakout → cards 4–7 → "Begin"**. On a first visit the prologue offers itself before the title screen; after that it is reopened from the title's **Prologue** button or `?prologue=1`. The pre cards' last button reads **"Break out"** (`finishLabel="Break out"`); the post cards' reads **"Begin"**. Esc/Skip on a card skips the rest of the prologue; Skip/Esc in the breakout goes on to cards 4–7. Once the prologue is closed or finished, `xenogorgon_prologue_seen_v1` is set to `"1"`. The prologue ends on the title screen; **Play** starts the run as the egg.

**Card navigation:** ← / → move, Space / Enter advance, Esc skips; progress dots jump to any card; each card shows a figure line "Fig. NN — <caption>". Reduced-motion is respected.

### 6.1 The seven cards (verbatim)

*Order, phase, kicker, title and lines are verbatim from `PROLOGUE_PANELS`. Art motifs and captions are the `Prologue.tsx` presentation layer; captions are the "Fig. NN — …" line. Card 3's id (`reaction`) has no caption entry, so its caption falls back to "Site-501".*

| # | id | Phase | Kicker | Title | Art motif | Fig. caption |
|---|---|---|---|---|---|---|
| 1 | `site` | pre | SITE-501 · DEEP JUNGLE | Project DODO | `site` — a low lab in the trees, one lit window, a fence line | Site-501 · west wing, night |
| 2 | `dodo` | pre | TRIAL 14 · 03:12 | The sample did not become a dodo. | `dodo` — a projected bird silhouette, a bubbling tank, a sample vial | Trial 14 · specimen tank |
| 3 | `reaction` | pre | THE REACTION | The glass bulged from the inside. | `trial` — containment tank, a dark shape, crack lines starting | Site-501 *(fallback; no caption entry)* |
| 4 | `tongues` | post | THE REACTION | Three tongues came out of the dark. | `tongues` — dark mass in the tank, three tongues reaching out | The reaction · three lineages |
| 5 | `breach` | post | CONTAINMENT FAILED | It broke the tube. | `breach` — shattered glass fanning outward, red alarm wash | Tube 03 · catastrophic failure |
| 6 | `clutch` | post | TWO DAYS LATER | A clutch in the clearing. | `clutch` — a nest in ferns in a clearing, warm glow, ruins at the edge | The clearing · two days later |
| 7 | `begin` | post | GLACIAL MATRIARCH | Survive. Grow. Brood. | `clutch` (reused) | The clearing · the last egg |

**Card 1 · `site` · pre — kicker: "SITE-501 · DEEP JUNGLE"; title: "Project DODO"**
> They came to bring back a bird that went extinct before history began.
>
> All they needed was one clean sample: SCP-50109802 — recovered from the glacier, older than the ice itself.

**Card 2 · `dodo` · pre — kicker: "TRIAL 14 · 03:12"; title: "The sample did not become a dodo."**
> The tank clouded. The room went quiet.
>
> In the projection ring, the dodo they were promised never appeared.

**Card 3 · `reaction` · pre — kicker: "THE REACTION"; title: "The glass bulged from the inside."**
> Once. Twice. The lights in the room went amber.
>
> Something in the sample was not going to wait for the protocol.

**Card 4 · `tongues` · post — kicker: "THE REACTION"; title: "Three tongues came out of the dark."**
> One that burned. One that moved like wind. One that made more.
>
> It was not the dodo. It was older than the dodo. It was the mother.

**Card 5 · `breach` · post — kicker: "CONTAINMENT FAILED"; title: "It broke the tube."**
> It ate every professor in the room — then it went out through the research station and into the trees.

**Card 6 · `clutch` · post — kicker: "TWO DAYS LATER"; title: "A clutch in the clearing."**
> At the edge of the ruins, under the ferns, something warm began to move.
>
> You are the last egg she left behind.

**Card 7 · `begin` · post — kicker: "GLACIAL MATRIARCH"; title: "Survive. Grow. Brood."**
> The jungle is yours to take. Find Site-501 in the ruins.
>
> Read what they wrote. And when the Apex Dreadgorgon comes — remember where you came from.

### 6.2 Playable breakout beat sheet

**What it is.** A top-down 2D lab-escape vignette (a 1200×680 arena) between cards 3 and 4. You are the reaction — "you are what came out of the tube" — breaking out of the chamber on the night of Trial 14. It has no fail state, no player health, and carries no state into the run; it is a playable flashback (`README`: "a short lab escape where you *are* the reaction"; "~30–60 s, skippable"). **Length:** about 30–60 seconds; skippable at any moment.

**Intro card (verbatim; shown before the lab).** Kicker: "SITE-501 · TRIAL 14". Heading: **"TRIAL 14 — you are what came out of the tube."** Body: "One clean sample. One dodo that never came back. Now there is a dark mass in the glass with three tongues — and four professors on the wrong side of the ring. Break out before they find the door." Objective: **BREAK THE TUBE** · "Space / click — 5 hits". Buttons: **"Break out →"**; "or press Enter / Space". Skip button with "Esc" is always available.

**The room (flavour from the drawing code).** A tiled lab floor; a hazard ring around the tube; ghost floor stencils **"TRIAL 14"** and letter-spaced **"CONTAINMENT LEVEL 2"**; a raised glass **control room** on the top-left with four monitors, a **"TUBE 03"** readout and **"CONTAINMENT CONTROL"**; a wall-mounted **specimen tank** holding the sample (pale glow, bubbles, amber spark) with the label **"SCP-50109802"**; benches with monitors and keyboards; a central island **"SAMPLE PREP"** with a centrifuge and sample tray; a **"DATA"** rack. The exit is the right-hand door: hazard stripes, a slice of jungle beyond, a red laser **"EXIT — LOCKED"** until the fourth professor is caught, then the sign changes to **"INTO THE TREES →"** with a green glow. The four professors carry name tags and panic "!" marks; the player has a crosshair reticle.

**Objective 1 — "BREAK THE TUBE".** Attack the tube from the inside: **five hits** (Space / click). The HUD shows "Glass integrity" at 100% and five pips; each hit costs 20% and adds cracks, shards, flash and shake. At 0% the tube shatters: banner **"CONTAINMENT FAILED"** / **"SUBJECT UNCONTAINED — THEY ARE RUNNING"**; the professors panic; the objective becomes **"EAT THE PROFESSORS 0/4"**.

**Objective 2 — "EAT THE PROFESSORS 0/4".** Catch all four. The HUD lists **Dr. Halden · Dr. Osei · Dr. Park · Dr. Lindqvist** with pips and strikes each name through as it is eaten. Each catch raises a toast in the form **`Dr. Name — caught`** above that professor's quote (below); the rest scatter for a moment when a colleague is eaten. The professors only flee and cower (they freeze in fear, then bolt) — they never fight back; there is no way to lose. At **4/4** the HUD shows **"EAT THE PROFESSORS 4/4"** and the **"INTO THE TREES →"** hint, and the exit unlocks.

| Professor | Toast line (verbatim) | Accent |
|---|---|---|
| Dr. Halden | “It does not read as a seed…” | amber `#fbbf24` |
| Dr. Osei | “The dodo was never the mission.” | teal `#67e8f9` |
| Dr. Park | “Tube 3 is gone from the inside.” | violet `#a78bfa` |
| Dr. Lindqvist | “Subject is in the trees.” | ember-orange `#fb923c` |

*The toast chrome adds the curly quotes; the quote text is verbatim. See §4.2 for how each line echoes an archive log.*

**Objective 3 — "GET OUT".** Run through the right-hand exit door. Crossing the threshold triggers the escape banner **"INTO THE TREES"** / **"YOU ARE OUT"**, a green wash over the screen, and the breakout ends on cards 4–7. Skipping at any point also goes to cards 4–7.

**Controls.** **WASD / arrows** — move; **Space / click** — attack (and Enter / Space / click dismisses the intro); **Esc** or the Skip button — skip. The bottom hint bar reads: "WASD / arrows — move · Space / click — attack · Skip — skip".

**The player's three tongues.** In the breakout the player is the three-tongued creature: the whip attack and its trails are drawn in three colours (ember, teal, violet) and the creature has three tongues. This is the mother before the lineages; in the run, the nymph choice is "which of your mother's three tongues you keep".

**Voices in the lab (neural-TTS voice pass).** The four professors speak in real neural-TTS voice clips — Microsoft Edge neural voices rendered to `public/voices/*.mp3` from `src/game/voice-lines.json` (no actor recordings, no browser TTS needed) — with caption bubbles beside the speaker: **Dr. Halden** `en-US-ChristopherNeural`, **Dr. Osei** `en-US-AndrewNeural`, **Dr. Park** `en-US-BrianNeural`, **Dr. Lindqvist** `en-GB-OliverNeural`. Before the tube breaks they mutter at their benches (Halden: "It's reading warm—", "Keep the tube sealed—", "Trial fourteen… again?"; Osei: "The scaffold is holding—", "Steady, steady—"; Park: "Gauge is climbing—", "That's not the dodo—"; Lindqvist: "I don't like this—", "Halden, it's moving—"). When the glass shatters all four scream together (Halden "NO—!", Osei "GET BACK—!", Park "NO NO—!", Lindqvist "HELP—!"); while fleeing they yell at whoever comes close (Halden: "No, no, no—", "Get back—!", "Osei, the door—!"; Osei: "Get away—!", "Don't touch that—!", "Halden—!"; Park: "Stay back!", "It's loose—!", "Not the tube—!"; Lindqvist: "Run—!", "It's behind us—!", "Help—!"), and a caught professor gives a loud scream, followed by a louder dying scream as the tongue finishes them (each professor has a "caught" and an "eaten" scream: Halden "AAH—!" → "AAAH—!", Osei "GET OFF—!" → "NOOO—!", Park "WAIT—!" → "AAARGH—!", Lindqvist "NO—!" → "AAAH—!"). In the run, the three survivors speak with their own voices (Guy / Steffan / William) while calm near Site-501 — "Halden? Halden, answer me—", "The gauge is still climbing—", "I was in the east wing. I heard nothing—", "The tank is still warm. Why is it still warm?", "The sample is still… reading. It shouldn't be reading." — and shout panic lines when spooked ("Get back in the tube—", "It was never supposed to hold!", "No no no, not again—" …), so you can follow the voices to who is left. When eaten in the run, a survivor dies with a loud scream ("AAAH—!", "NOOO—!", "AAARGH—!") on top of the gulp. Captions show the display text; the voice speaks the `say` text from `voice-lines.json` — edit that file and re-run `python scripts/generate-voices.py` to change any line. **Recorded screams (17 Dec):** the capture → dragged-in → eaten beats also layer **12 real screams from the owner's own recording** — `rec_<prof>_shriek` / `_scream` / `_dying`, rubberband-pitched per professor and shaped to the game's voice loudness — over the TTS words and the gulp: a shriek as the tongue latches on, a dragged-in scream starting ~0.16 s later that runs into the chomp, and a long dying wail at the chomp. The TTS words stay captioned; the recorded layers have no captions. `scripts/process-screams.py` re-cuts and re-casts the recording; the raw `.m4a` is not committed.

---

## 7. The Site-501 archive

### 7.1 How reading works

- **Seven logs**, `ARCHIVE_ENTRIES`, each with an `id`, `order` (1–7), `title`, `source` and body paragraphs. The title/source list is fixed — see §7.2.
- **Reading:** stand at a lab terminal (`lab_console` prop; interaction radius ≈ 102 units) and the HUD prompt appears: **"READ LOG · {title}"** (it falls back to "Lab Terminal"). Press **J**. A newly read log floats **"ARCHIVE · {title}"**, plays the nest-claim cue, opens the archive screen at that log, and is saved immediately. Reading an already-read log changes nothing.
- **Persistence:** the read ids are stored in **`xenogorgon_archive_v1`**, loaded when the engine starts, and kept between runs. Order is always reading order (1–7), not discovery order.
- **Archive screen:** opened automatically when a terminal is read, or from the title's **"Archive N/7"** button (the HUD's Trials header also shows **"Logs N/7"**). Header: "SITE-501" / "Archive" / "{read} / {total} logs recovered · Press Esc to Close". Left pane: the seven logs in order. **Unread** rows show a lock and **"UNREAD LOG"** plus a location hint — **"a terminal at the perimeter post"** for the Field Note and Recovery Order, **"a terminal inside Site-501"** for the other five — with no title or body spoilers. **Read** rows show the title and source. Right pane: the selected log (`source`, `title`, body, footer "recovered from Site-501 · Log N of 7"). Empty state: "No logs recovered yet — find the perimeter post or Site-501 in the Overgrown Ruins." / "Stand at a lab terminal and press J to read it." Esc closes.
- **Terminal layout:** five logs are inside Site-501 proper; two are at the perimeter post near the clearing. Offsets below are from the lab's centre (the tube) / the perimeter post's centre, for the seeded world.

| Order | id | Title | Source | Physical terminal | Offsets |
|---|---|---|---|---|---|
| 1 | `clutch` | Field Note — The Clearing | SITE-501 · FIELD TERMINAL | Perimeter post (near the clearing) | (0, 0) at the post |
| 2 | `mandate` | Project DODO — Mandate | SITE-501 · TERMINAL 01 | Site-501, west of the tube | (−150, +80) |
| 3 | `specimen` | SCP-50109802 — Recovery | SITE-501 · TERMINAL 02 | Site-501, south-east of the tube | (+75, +150) |
| 4 | `trial` | Trial 14 — The Reaction | SITE-501 · TERMINAL 03 | Site-501, east of the tube | (+160, +40) |
| 5 | `breach` | Containment Breach — 03:12 | SITE-501 · TERMINAL 04 | Site-501, north-east of the tube | (+120, −110) |
| 6 | `recovery` | Recovery Order — Site-501 | SITE-501 · PERIMETER POST | Perimeter post, beside the field terminal | (+70, +45) at the post |
| 7 | `prime` | Apex — The Prime | SITE-501 · TERMINAL 05 | Site-501, north-west of the tube | (−100, −130) |

*Site-501 is fixed in the ruins ring 1,160–1,460 units from the clearing; the perimeter post is 560–620 units from it. See §9.4.*

**Reading order is not chronological.** It is framed present → past → present: (1) the clearing after the clutch; (2–5) the project's records; (6) the order that reframes the mission; (7) the Prime at the ruin's edge, "today". The first and last are anchored in the present ("today"; "I am leaving this terminal on") around the project's paper trail.

### 7.2 The seven logs (verbatim)

*Titles, sources and body paragraphs are copied exactly from `ARCHIVE_ENTRIES`. `order` and `id` are included for editing.*

**01 · Field Note — The Clearing** — `clutch` · order 1 · source: **SITE-501 · FIELD TERMINAL**
> We tracked her for two days before the trail went cold at a clearing south-east of the ruins.
>
> The nest is empty. There were eggs in it. One is left — warm, alive, and it does not want to be found.
>
> I am leaving this terminal on and the perimeter post standing. If the egg hatches, I want whoever reads this to know what it came from.

**02 · Project DODO — Mandate** — `mandate` · order 2 · source: **SITE-501 · TERMINAL 01**
> Bring back the dodo. Not a lookalike — the bird itself. Extinct before recorded history, and we have a sample that predates it.
>
> The board asked why the dodo. Dr. Halden said: because nobody will mourn a bird they never met. Species come back quietly or not at all.
>
> Budget approved. Containment level 2. The sample is registered as SCP-50109802.

**03 · SCP-50109802 — Recovery** — `specimen` · order 3 · source: **SITE-501 · TERMINAL 02**
> Recovered from an ice core at the head of the Frozen Glacier, forty metres down. The core was dated at twice the age of the oldest known fossil.
>
> The tissue is not avian. It is not anything we have a name for. It is dormant, and it is warm.
>
> Dr. Halden's note: 'It does not read as a seed. It reads as a mother.'

**04 · Trial 14 — The Reaction** — `trial` · order 4 · source: **SITE-501 · TERMINAL 03**
> The sample took the dodo scaffold and did not stop there. It built a body of its own in ninety seconds.
>
> It has three tongues. One burns. One moves. One breeds. We don't have a protocol for any of them.
>
> Halden wanted to keep going. The board said hold. The board should have said run.

**05 · Containment Breach — 03:12** — `breach` · order 5 · source: **SITE-501 · TERMINAL 04**
> Handshake lost at 03:12. Tube 3 is gone from the inside.
>
> The recovery team found Dr. Halden's glasses, his notes, and nothing else. No one in the west wing answered.
>
> Subject is not in the building. Subject is not in the perimeter. Subject is in the trees.

**06 · Recovery Order — Site-501** — `recovery` · order 6 · source: **SITE-501 · PERIMETER POST**
> Site-501 is enclosed. Project DODO is suspended. Everything that ever had a name in this building is now 'the subject'.
>
> The Expedition is on standby. If the subject returns to the ruins, the Expedition will not be gentle. If the egg hatches, we will find it.
>
> The dodo was never the mission. The dodo was the excuse.

**07 · Apex — The Prime** — `prime` · order 7 · source: **SITE-501 · TERMINAL 05**
> We saw her at the ruin's edge today. Bigger than the report. Plates like basalt, a cold in the air that isn't weather.
>
> She did not attack. She looked through us the way a mother looks for something she lost.
>
> The Apex Dreadgorgon is not a thing we made. She is what came out of the tube — the Prime. And somewhere in the ruins, she's still looking for her last egg.

**What the last log reveals.** Terminal 05 is the story's turn. The **Apex Dreadgorgon** — the boss the HUD warns you about — is not a lab construct: "not a thing we made". She is **what came out of the tube — the Prime**; she is the mother of the clutch in the clearing; and she is still looking for **her last egg**. Read against card 6 ("You are the last egg she left behind."), the last log turns the boss into your mother and the run into her search for you. It also supplies the name split the bestiary repeats: "The lab calls her the Apex Dreadgorgon; the logs call her the Prime." (The "Apex" in "Apex Dreadgorgon" is a threat designation, not the player's Apex life stage — see §13.) The log is the only one written after the clutch ("today"; "still looking"), closing the present-tense frame the Field Note opened.

---

## 8. Endings and epilogues

**Ascension (victory).** Completing **all twelve Trials** ends the run in the `victory` phase and shows the **"Ascension"** screen (`StatusModal`). The heading is "Ascension"; the subtitle reads "Every trial complete — {questsCompleted} quests done across {biomesDiscovered} biomes in {elapsedSec}s." The screen then shows the epilogue, "Archive {n}/7 logs recovered", the run stats, and the form chain ("Evolved: ..."). Buttons: **"Keep Playing"** (primary), "Restart", "New Seed", "Bestiary", "Evolution", "Title". **"Keep Playing" resumes the run** — ascension is a milestone, not a dead end. Every ascension increments a persisted counter (`xenogorgon_ascensions_v1`), though that count is not currently shown in the UI.

**The epilogue has two variants, chosen by archive completion.** Both are verbatim from `ascensionEpilogue` in `story.ts`:

*Partial archive (0–6 of 7 logs read):*
> The ruins are quiet now. The Prime is gone. Her last egg is the Glacial Matriarch, and the jungle has taken the building back — along with whatever Site-501 never got to write down.

*Full archive (all 7 of 7 logs read):*
> The ruins are quiet now. You have read every page Site-501 ever wrote about you — and the jungle has taken the building back. The Prime is gone. Her last egg is the Glacial Matriarch, and the three tongues are one.

**What the archive completion adds.** The full text is the complete ending: it adds "You have read every page Site-501 ever wrote about you", reorders the middle, and adds **"the three tongues are one."** The partial text ends by leaving the unwritten part to the jungle: "along with whatever Site-501 never got to write down." There is no other mechanical reward for completing the archive; the archive is a story-collectible, tracked as "Logs N/7" and "Archive N/7".

**When the variant is evaluated.** The epilogue is computed from the read list at the moment the victory screen is shown — i.e. when the 12th Trial completes. Because victory triggers once per run and "Keep Playing" simply resumes the run, reading the last logs *after* clicking "Keep Playing" will not re-open the Ascension screen for that run. The full epilogue is for a run that had already read all seven logs before the final trial completed. *(If you would rather the screen re-evaluate on later visits, that is a code change, not a text change.)*

**The other screens.** "Matriarch Fallen" (game over): "Defeated by {causeOfDeath} in {biomeName} as a {lifeStage}." — the run ends; the archive and prologue-seen persist. "Hunt Paused" (pause): "Take a breath beneath the canopy before resuming the hunt." The victory heading "Ascension" is also the title of the twelfth Trial ("Ascension" — "Reach an apex form — Pyre-Maw, Stalker-Arachnid or Brood Matriarch.").

**Across runs.** The archive (`xenogorgon_archive_v1`) and prologue-seen (`xenogorgon_prologue_seen_v1`) persist. The twelve Trials reset with each run; the ascension count persists.

---

## 9. Bestiary and world lore ties

*Sixteen entries in `bestiary.ts`: the eleven hostile kinds (the ten below plus the Gigantic Ultra), the three Jungle Campsite humans (Jungle Camper, Livestream Camper, Adventure Hunter), plus the Revenant Dodo and the Site Researcher. Discovery and kill counts persist (`xenogorgon_bestiary_v1`). Names, classifications, habitats and quoted lore/tactics are verbatim; curly apostrophes are kept where the source has them.*

### 9.1 The four story-critical entries

| Entry | Classification · Habitat · Threat | Lore (verbatim) | In play |
|---|---|---|---|
| **Apex Dreadgorgon** | "The Prime — Colossal Apex" · "Site-501 Ruins · Glacial Basins" · "CATASTROPHIC" | "What came out of Tube 3. The lab calls her the Apex Dreadgorgon; the logs call her the Prime — a prime titan of an ancient prehistoric strain, older than the dodo she was supposed to become. She is the mother of the clutch in the clearing, and she is still looking for her last egg." | The boss. Weakness: "Dorsal heat vents melt under concentrated Thermal Breath. Defeating it yields an Apex Mutation Core (+75 Biomass)." Tactics quoted in full in §5. Spawns on a timer ("APEX DREADGORGON NEARBY!"); the Hunt trial "Dreadgorgon Slain" targets her. |
| **Expedition Tracker** | "Site-501 Recovery Squad" · "Site-501 Ruins · High Threat Sectors" · "Severe" | "Armored Site-501 recovery operatives sent out when high alert or scorched trails are detected — the lab’s answer to whatever got out. They track prey with wide amber searchlights and fire long-range tranquilizer darts and capture nets." | The Recovery Order's threat made flesh: "If the subject returns to the ruins, the Expedition will not be gentle. If the egg hatches, we will find it." Patrols trigger at high alert ("Hunter Patrol Nearby!"). Weakness: "Vulnerable to Glacier Leap pounces and flanking brood swarms outside their searchlight cone." Tactics: "Do not linger inside the searchlight beam. Flank swiftly or leap over obstacles to crush their defensive line before nets are deployed." |
| **Revenant Dodo** | "Project DODO's Only Success" · "Site-501 Ruins · Perimeter Post" · "None" | "Round, plump and utterly unimpressed: the one thing the lab actually brought back. It has no idea it is a miracle. It knows where the berries are, and it would like to get back to them." | Harmless resident; one at the perimeter post from the start, three more at the lab yard. Weakness: "Nothing to defend with; it only runs, and it runs badly." Tactics: "It waddles off in a panic the moment you come near. It is the whole reason Site-501 exists — do with it what a matriarch does." See §9.5. |
| **Site Researcher** | "Surviving Lab Staff" · "Site-501 Ruins · Perimeter Post" · "Harmless" | "A professor who was out of the chamber at 03:12 — or one who came back to look. The lab coat is still white; the hands are not steady. They hide by the terminals, whispering readings into a dead recorder, and will not raise a hand against you." | Harmless resident; three spawn at the lab. Weakness: "Nothing to defend with. They cower when cornered and tire quickly." Tactics: "They freeze and shield their head once you are close, then bolt the moment you back off. Corner one for a little biomass — and the last lab gossip they have left." See §9.4. |

### 9.2 The other eleven entries (world fauna, camp humans & flora)

| Entry | Classification | Habitat | World hint |
|---|---|---|---|
| Canopy Stalker | Pack Flanker | Emerald Canopy · Sunlit Fernglade | "Lean, ridge-spined pack hunters that prowl beneath fern fronds"; they circle larger prey and chirr before a synchronized pounce. |
| Ironclad Brute | Armored Juggernaut | Overgrown Ruins · Thermal Caldera | "clad in scavenged expedition alloy and fused basalt plates"; "Their colossal mauls shatter ancient stonework" — the ruins have stonework older than the lab, and the Expedition's alloy is being scavenged by the wildlife. |
| Spore Weaver | Ranged Acid Kiter | Sunlit Fernglade · Overgrown Ruins | "Swollen bioluminescent beasts whose dorsal sacs ferment pressurized mycotoxins"; they retreat behind trees. |
| Snapthorn Vine | Ambush Flora | Deep Thickets · Emerald Canopy | "Carnivorous root-clusters anchored to rich jungle soil"; crimson buds swell before a fan of seed spines. |
| Blind Cave Stalker | Acoustic Ambush Hunter | Subterranean Cavern Chambers | "Eyeless, translucent-carapaced predators evolved inside lightless sinkhole networks"; they lock onto footsteps, sprints and heat. |
| Armored Crystal Beetle | Mineral Carapace Grazer | Subterranean Cavern · Thermal Abyss | Lumbering hexapods whose backs grow amethyst quartz spires; territorial within their home chamber. |
| Canopy Sky-Skimmer | Aerial Glider Predator | High Canopy · Sky Ledges | Membrane-winged predators riding thermal updrafts, making diving passes at intruders on high ledges. |
| Tempest Crag-Raptor | High-Altitude Apex Avian | Sky Ledges · Cliff Overhangs | "Slate-armored avian hunters nesting atop wind-scoured floating rock outcrops"; they hurl wind-darts across the sky bridges. |
| Jungle Camper | Weekend Camper | Jungle Campsites · Canopy & Fernglade | "Tourists under canvas a short walk from the clearing: a tent, a fire, a cooler of beans and absolutely no idea what lives past the treeline." They bolt when you come within 200 units and cower inside 72; kill flavour "…should've stayed in the tent." |
| Livestream Camper | Jungle Livestreamer | Jungle Campsites · Canopy & Fernglade | "Camera, phone on a gimbal, a ring light and four bars of signal in the middle of the jungle." The stream is the threat; kill flavour "…and that's the clip." |
| Adventure Hunter | Jungle Adventure Hunter | Jungle Campsites · Canopy & Fernglade | "Came out here to hunt deer, boar and anything else with a tag — 'different kinds of animal, not us'." "That's… not on any animal show."; kill flavour "…not on any animal show." |

### 9.3 The story biomes

*The map has nine biomes (display names in `rules.ts`). Four carry story weight. Only the names, habitats and props are canon; the "story read" is [suggested canon] unless quoted.*

| Biome (display name) | What the game gives us | Story read |
|---|---|---|
| **Site-501 Ruins** | The ruins ring (beyond ~1,050 units); Site-501 fixed at 1,160–1,460; prose name "Overgrown Ruins"; altars and ruined outposts; "ancient stonework" (Ironclad Brute); "the ruin's edge" (archive 7) where the Prime is seen; the Expedition's "High Threat Sectors"; the epilogue's "the jungle has taken the building back". | Site-501's present and future: a lab built among older stonework, in a place the jungle is already taking back. The Prime waits "at the ruin's edge"; the Expedition's trackers work the "High Threat Sectors"; both the last log and the epilogue play out here. [suggested canon: the ruins and their altars predate the lab — see §12.] |
| **Frozen Glacier** | The cold far side of the map (`worldY < −900`, low heat, plus far cold pockets); boss habitat "Glacial Basins"; "Recovered from an ice core at the head of the Frozen Glacier, forty metres down"; "older than the ice itself"; "dated at twice the age of the oldest known fossil"; the Prime's "cold in the air that isn't weather"; the "Glacier Leap / Pounce" upgrade; the title "Glacial Matriarch". | The source. The cold thing they thawed came from under this ice; the Prime still carries its cold, and the player's Glacier Leap and Glacial Matriarch title make the cold the lineage's inheritance. [suggested canon: the glacier is the mother's original resting place, and more may lie under it — §12.] |
| **Thermal Caldera** | The far hot side (beyond ~1,650, high heat); acid pools; adjacent to the "Thermal Abyss"; Ironclad Brute habitat; the thermal lineage and Pyre-Maw. | The ember tongue's natural home: fire, acid and heat are the Pyre-Maw lineage's grammar, and the caldera is where the map itself is hot. The Ironclad Brute's plates "overheat rapidly under sustained fire". [suggested canon: the caldera's vents feed the thermal line's heat; nothing in the text says so.] No narrative text ties the caldera to Site-501. |
| **Subterranean Cavern** | The dark layer beneath the surface, entered through sinkholes at 435–1,680 units; Blind Cave Stalker "Chambers"; Armored Crystal Beetle "Subterranean Cavern · Thermal Abyss"; the cave altars are "Thermal Vent · 2.4x Recharge"; the "Into the Dark" trial — "Descend into the caverns through a sinkhole." | The world under the world: lightless, with blind acoustic predators, reached through sinkholes that predate the lab's footprint. [suggested canon: the sinkholes and vents belong to the same old system as the ruins' altars; the cavern is the ember/thermal underbelly.] No story text ties the cavern to Site-501. |

**The other five biomes** — Emerald Canopy, Sunlit Fernglade, High Canopy, Sky Ledges, Thermal Abyss — are named and populated (§9.2) but carry no story text. The run's clearing is in the Emerald Canopy.

### 9.4 Site-501 on the ground — placement, props, residents

**Placement (`worldGen.ts`).** The run spawns in the clearing at the centre of the seeded world (Emerald Canopy within 620 units; a safe clearing). The **perimeter post** — "a small lab outpost a short walk from the clearing" — is placed 560–620 units out, clear of sinkholes. **Site-501** is searched deterministically in the ruins ring at 1,160 / 1,310 / 1,460 units out, always in the "ruins" biome and clear of sinkholes. The ruins biome begins beyond ~1,050 units. The Field Note's "a clearing south-east of the ruins" is prose; the procedural bearing is not fixed. The **Frozen Glacier** lies on the cold far side of the map (the `worldY < −900` band and far cold pockets); the **Thermal Caldera** lies far out on the hot side (beyond ~1,650); **sinkholes** open from the surface into the Subterranean Cavern at 435–1,680 units.

**Site-501 landmarks (offsets from the tube at the site's centre).**

| Prop | Offset | Notes |
|---|---|---|
| `lab_tube` | (0, 0) | The shattered containment tube — code comment: "the containment tube SCP-50109802 broke out of". Built with a jagged rim, a deep bite at the front-right, an impact star where the front-right blew out, cracks, frosted/clouded glass, scattered shards on the plinth and ground, and two shards still leaning on the plinth. |
| `lab_tank` | (0, −190) | The specimen vault: "the bulkhead and vault door SCP-50109802 was kept behind". A stencilled steel plate reads **`SCP-50109802`** over **`SPECIMEN VAULT  //  SITE-501`**; a porthole shows pale, cracked frost. (Comments/README call it the specimen tank; the world model is the vault. The breakout room's wall tank is its interior counterpart, labelled `SCP-50109802`.) |
| `lab_console` ×5 | see §7.1 | The five Site-501 terminals (mandate, specimen, trial, breach, prime). |
| `altar` | (0, +120) | "a containment pedestal" per the worldGen comment; mechanically it is an Altar — the HUD reads "Altar · 2x Thermal" (2.4× recharge as a "Thermal Vent" underground). Nothing in-game says who built it; see §12. |
| outposts, crates, barricades | (−250, −10), (230, 160); (−60, 190), (200, −40); (−200, 160), (170, 190) | The collapsed outbuildings/field camp around the lab. |

**Perimeter post (offsets from its centre).** `lab_console` (field note; 0, 0), `lab_console` (recovery order; +70, +45), `outpost` (−70, +20), `crate` (+40, −55), `barricade` (−30, +80). Plus the one Revenant Dodo pottering at (+120, +95) from the start of every run.

**Residents and alerts (`engine.ts`).**
- **One Revenant Dodo** is already at the perimeter post from the start: "One revenant dodo already pottering around the perimeter post near the clearing."
- **Coming near Site-501** (within 1,150 units on the surface) wakes **three dodos** (offsets 215,−165; −250,150; 70,250) and **three Site Researchers** (−150,120; 95,205; 195,55) — once per run — with the toast **"Something is still alive at Site-501"** (🐦, amber). Dodos/researchers are harmless wanderers: they potter, scatter when the matriarch comes close, chatter nervously, and researchers freeze and cower when cornered.
- **What the survivors say (verbatim):** "Get back in the tube—" · "It was never supposed to hold!" · "Halden? Is that you?" · "I was in the east wing, I heard nothing—" · "No no no, not again—" · "The dodo was never the mission!" They say these when spooked; the kill flavour is "…I was in the east wing…". The dodo's four lines are in §9.5.
- **The Expedition** sends a tracker patrol when alert is high: the toast **"Hunter Patrol Nearby!"** (🔦, amber). The Recovery Order's "we will find it" is this system.
- **The Prime** arrives on the timer: **"APEX DREADGORGON NEARBY!"** (☠️, orange).
- **Terminals' art:** every terminal is a `lab_console` with an angled teal screen. The shared screen texture reads "SITE-501", "FIELD TERMINAL / 04", "> UNREAD LOG", "SPECIMEN 50109802", "REVIVAL TRIAL: REACTIVE", "CONTAINMENT: BREACHED", "PRESS [J] TO READ". Per-log state lives in the HUD prompt and the archive, not on the screen. The lab's readouts/drawings also carry "TUBE 03" and "CONTAINMENT CONTROL" in the breakout.

### 9.5 The dodo's domestic details

The game's dodo is not a symbol on a pedestal; it is a chubby, unimpressed animal with opinions about fruit.

- **Classification:** "Project DODO's Only Success". **Habitat:** "Site-501 Ruins · Perimeter Post". **Threat:** "None".
- **Lore (verbatim):** "Round, plump and utterly unimpressed: the one thing the lab actually brought back. It has no idea it is a miracle. It knows where the berries are, and it would like to get back to them."
- **Tactics (verbatim):** "It waddles off in a panic the moment you come near. It is the whole reason Site-501 exists — do with it what a matriarch does."
- **Weakness (verbatim):** "Nothing to defend with; it only runs, and it runs badly."
- **Chatter (verbatim):** `BAWK!` · `BAWK BAWK!` · `…kweh.` · `BAWK?`
- **Kill flavour:** "…dodo." (amber; a resident-gulp sound plays, the same one a researcher gets).
- **Where:** one at the perimeter post from the start; three at the lab yard when the matriarch comes near. It is harmless and runs at a waddle; it never attacks.
- **"Revenant":** the dodo has come back from the dead. The name is the only explanation the game offers. *How* it came back is left open (see §12).
- The README calls the dodo "the **Revenant Dodo** (*Project DODO's Only Success*)" and lists it among the bestiary's sixteen. "The dodo was never the mission" is the last line of the recovery order — and the dodo is the one thing the project actually got.

### 9.6 "The dodo was never the mission / the dodo was the excuse"

This is the story's thesis sentence, and the game plants it four times: the **Recovery Order** ends on it; **Dr. Osei** says it in the breakout ("The dodo was never the mission."); a **panicking Site Researcher** shouts "The dodo was never the mission!"; and the **README** closes with it. The Revenant Dodo's bestiary entry answers it from the other side: the dodo is "Project DODO's Only Success", "the one thing the lab actually brought back", "the whole reason Site-501 exists".

Read against the mandate, it reframes the whole project. The mandate sells the dodo as the reason: "because nobody will mourn a bird they never met. Species come back quietly or not at all." The trial log admits the sample "took the dodo scaffold and did not stop there"; the recovery order says the dodo was "the excuse". So the mission was the thing older than the dodo — and the dodo was the sympathetic face that got the budget approved. **The game never says who knew.** Halden's note ("It reads as a mother.") suggests he suspected what the sample was; "The board said hold" suggests someone was cautious; "the dodo was the excuse" suggests someone used the dodo as cover. That gap is one of the most fertile open threads (§12). The irony the game lands instead of explaining: the excuse is the only thing that worked, and the "only success" is a bird that has no idea it is a miracle.

### 9.7 The Jungle Campsite on the ground — placement, props, humans, livestream

**Placement (`worldGen.ts`).** `getCampLocation` searches rings 700/780/860/920 for a canopy/fernglade point at least 320 outside the spawn-safe radius, 200 from every sinkhole, 270 from the perimeter post and 340 from Site-501 — a short walk out from the clearing, a little further than the perimeter post and well short of Site-501. It is deterministic per seed.

**Landmarks (offsets from the camp's centre).** Two canvas `tent`s at (−74, −54) and (76, −46); a `campfire` at (4, 16); a `camera_tripod` at (42, −10) (a small broadcast camera with a red REC LED); two supply `crate`s at (−38, 62) and (98, 42). The random prop pass places only ferns within 215 units of the camp, so the clearing stays readable.

**The six humans (offsets).** Two `camper`s at (−26, 36) and (56, 30); two `vlogger`s at (36, 0) and (−22, −34); two `adventurer`s at (−120, 26) and (128, −12). They wake when the player first comes within 940 units on the surface ("A campfire in the trees…"), once per run. All six are harmless until the hunters find you; all six can be hunted and eaten.

**The livestream.** HUD card **LIVE · JUNGLE CAM** with one of three titles — "SOMETHING WEIRD IN THE JUNGLE", "WE FOUND A CREATURE (NOT CLICKBAIT)", "LIVE: THE CANOPY HAS A NEW APEX" — 2 CAMS → 1 CAM, a 👁 viewer count, chat lines ("WTF IS THAT", "it has THREE tongues??", "SOMEONE CALL THE EXPEDITION", "mods pin this", …) and, at 4K+, viral chat ("IT IS TRENDING", "the Expedition is in chat"). The milestones are "CHAT IS LOSING IT · 1K WATCHING" (+10 alert), "CLIP GOES VIRAL · 5K WATCHING" (+16), "THE EXPEDITION IS WATCHING · 15K WATCHING" (+25 and the recovery squad is called). Titles, chat, viewer growth and alerts are mechanics in `rules.ts` / `engine.ts`; the lore read is: every phone in the canopy is a sensor for the Expedition, and the only way to stop the signal is to eat the people holding the cameras. Cut the feed after a big enough audience and "THE CLIP IS ALREADY OUT" (+12 alert) — the footage outlives the streamer: a thread §12 leaves open.

**What the camp is not:** it has no archive terminals, no ties to Project DODO, no dialogue tree, no quest. It is the living world's second set piece, alongside Site-501, and the first place where the matriarch is seen by people who have no idea what she is.

---

## 10. Where the story lives in the code

| File | What it holds |
|---|---|
| `repo/src/game/story.ts` | **The single source for the script:** `PROLOGUE_PANELS` (7 cards: `id`, `kicker`, `title`, `lines`, `art`, `phase`), `PROLOGUE_PRE_PANELS` / `PROLOGUE_POST_PANELS`, `ARCHIVE_ENTRIES` (7 logs: `id`, `order`, `title`, `source`, `body`), `ARCHIVE_TOTAL`, `sortedArchiveEntries`, `getArchiveEntry`, `readArchiveEntry`, `archiveCompletion`, `archiveComplete`, and the two `ascensionEpilogue` strings. |
| `repo/src/components/Prologue.tsx` | The seven-card cinematic: card order/art SVGs, motif descriptions, `PANEL_CAPTIONS`, pre/post phases, "Fig. NN — caption", keyboard (←/→/Space/Enter/Esc), Back/Next/`finishLabel`, progress dots, Skip. |
| `repo/src/components/PrologueBreakout.tsx` | The playable lab: intro card, `PROFESSOR_SPECS` (names, quotes, accents; Halden has glasses), objectives ("BREAK THE TUBE" / "EAT THE PROFESSORS {n}/4" / "GET OUT"), 5-hit tube shatter, professor flee/cower AI, toasts (`Dr. Name — caught`), banners ("CONTAINMENT FAILED", "INTO THE TREES"), "EXIT — LOCKED" → "INTO THE TREES →", controls, the lab-room drawing ("TRIAL 14", "CONTAINMENT LEVEL 2", "TUBE 03", "SCP-50109802", "SAMPLE PREP", "DATA"), and the player's three coloured tongues. |
| `repo/src/game/worldGen.ts` | Site-501, perimeter & Jungle Campsite placement (`getSiteLocation`: ruins ring 1,160–1,460; `getPerimeterLocation`: 560–620 from the clearing; `getCampLocation`: 700–920, canopy/fernglade), landmark offsets (incl. tents, campfire, camera tripod, crates and the camp clearing), terminal `logId`s, the `altar` "containment pedestal", biomes/sinkholes, altars and outbuildings. |
| `repo/src/game/engine.ts` | Archive reading (J → `readNearbyLog`; `xenogorgon_archive_v1`; "ARCHIVE · {title}"; loads at init; opens the archive modal), residents (`updateSiteResidents`: 3 dodos + 3 researchers; 1 perimeter dodo; "Something is still alive at Site-501"; `DODO_CHATTER`; `RESEARCHER_LINES`; kill flavours "…dodo." / "…I was in the east wing…"), **the Jungle Campsite humans & livestream** (`updateCampSpawn`/`updateCampHuman`/`updateCampSystem`/`updateLiveStream`: 2 campers, 2 vloggers, 2 adventure hunters; `CAMP_HUMAN_SPAWNS`; `LIVESTREAM_TITLES` / `LIVESTREAM_CHAT`; "A campfire in the trees…", "LIVE · JUNGLE CAM", "THE HUNT TURNS — THEY FOUND THE WEIRD CREATURE", "TARGET… CLIP GOES VIRAL", "STREAM ENDED · CLIP OUT", kill flavours "…should've stayed in the tent." / "…and that's the clip." / "…not on any animal show."), Expedition/Prime alerts ("Hunter Patrol Nearby!", "APEX DREADGORGON NEARBY!"), the boss's three tongues (callouts, colours, telegraphs, timers), lifecycle/lineage callouts ("GREW · {stage}", "HATCHED", "METAMORPHOSIS · {form}", "APEX: {form}!", "Lineage closed — one apex per run"), `triggerVictory` / `resumeAfterVictory`, ascension counter. |
| `repo/src/components/ArchiveModal.tsx` | The archive screen: seven logs in order, unread locks + location hints (`unreadLocationHint`: "a terminal at the perimeter post" / "a terminal inside Site-501"), reading pane, empty state, counts; opened at a terminal or from the title. |
| `repo/src/components/TitleOverlay.tsx` | Title kicker, "XENOGORGON / GLACIAL MATRIARCH" lockup, hook paragraph, "Prologue" / "Archive {n}/{total}" buttons, "J Read Log" hint. |
| `repo/src/components/StatusModal.tsx` | "Ascension" / "Matriarch Fallen" / "Hunt Paused" headings, subtitle, `ascensionEpilogue(archiveRead)`, "Archive {n}/7 logs recovered", "Keep Playing" (victory) / "Resume", stats, "Evolved:" chain. |
| `repo/src/components/GameHud.tsx` | "Trials" header (with "Logs {n}/{total}"), the `READ LOG · {title}` prompt, "Altar · 2x Thermal" / "Thermal Vent · 2.4x Recharge", biome strip, archive count, **the livestream card** (`hud-livestream`: LIVE / SIGNAL LOST / STREAM ENDED · CLIP OUT, title, cameras, 👁 viewers, chat, peak). Alerts such as "Hunter Patrol Nearby!" are engine floats, not HUD copy. |
| `repo/src/game/bestiary.ts` | 16 entries incl. the four story-critical, the Gigantic Ultra and the three camp humans: names, classifications, habitats, threat tiers, lore, weakness, tactics. `createInitialBestiaryProgress`, discovery/kill tracking, `xenogorgon_bestiary_v1`. |
| `repo/src/game/lifecycle.ts` / `evolution.ts` | Seven-stage ladder, stage blurbs, 2-2-3 stage forms (Clasper/Skitter, Brood Sac/Iron Chrysalis, Pyre/Stalker/Brood Nymph), "Commit to a lineage" choice text, the three lineages, affinity, apex form names (Pyre-Maw Ravager / Stalker-Arachnid / Brood Matriarch), "Lineage closed" logic, `AFFINITY_PATH_LABELS`. |
| `repo/src/game/quests.ts` | The twelve Trials and their titles/descriptions, including "Dreadgorgon Slain" and "Ascension"; victory on all twelve. |
| `repo/src/App.tsx` | The three-step prologue flow (`pre` → `breakout` → `post`), `xenogorgon_prologue_seen_v1`, archive modal wiring, URL debug shortcuts, title/status/archive modal state. |
| `repo/src/game/models3d.ts` | Lab prop stencils and textures: `SCP-50109802` / `SPECIMEN VAULT  //  SITE-501` plate, terminal screen art, the shattered tube (jagged rim, bite, impact star, shards, frosted glass), the specimen vault + frost porthole, and the dodo/researcher/boss rigs. |
| `repo/src/game/campModels3d.ts` | The camp cast & props: camper, livestreamer (phone + selfie stick + ring light + REC LED), adventure hunter (boonie hat, rifle, backpack); canvas tents (two variants), campfire, broadcast tripod. |
| `repo/src/game/rules.ts` | Biome display names ("Site-501 Ruins", "Frozen Glacier", "Thermal Caldera", "Subterranean Cavern", ...), the wind-dash tuning constants, and the camp/livestream tuning (`CAMP_*`, `CAMPER_*`, `VLOGGER_*`, `ADVENTURER_*`, `LIVESTREAM_*`). |
| `repo/README.md` | The owner's current front page: title, kicker, one-liners, the playable prologue ("a short lab escape where you *are* the reaction") and "every run starts as the last egg she left behind", "choose which of your mother's three tongues you keep", "~30–60 s, skippable", the closing "The dodo was never the mission." |
| `repo/docs/images/` | Screenshots referenced by the README: `prologue.jpg`, `breakout-intro.jpg`, `breakout-shatter.jpg`, `lab-props.jpg`, `residents.jpg`, `wind-tongue.jpg`, `bestiary-dodo.jpg`, `bestiary-researcher.jpg`, `wing-landing-hands.jpg`, `wing-hand-close.jpg`, `ultra.jpg`, `bestiary-ultra.jpg`, `camp-cast.jpg`, `camp-livestream.jpg`, `camp-stream-ended.jpg`, `camp-clip-out.jpg`, `bestiary-jungle-camper.jpg`, `bestiary-livestream-camper.jpg`, `bestiary-adventure-hunter.jpg`. |

**localStorage keys.**

| Key | Value | Written | Read / used for |
|---|---|---|---|
| `xenogorgon_archive_v1` | Read log ids, in reading order | On each new log read | Loaded at engine start; drives the archive screen, "Logs N/7" / "Archive N/7", and the full-vs-partial epilogue |
| `xenogorgon_prologue_seen_v1` | `"1"` | When the prologue is closed (Skip) or finished | If not `"1"` on load, the prologue offers itself before the title; reopening from the title does not clear it |
| `xenogorgon_ascensions_v1` | Number of ascensions | Incremented on each victory | Persists; the count is not currently surfaced in the UI |
| `xenogorgon_bestiary_v1`, `xenogorgon_biomes_v1`, `xenogorgon_best_score_v1`, `xenogorgon_appearance_v1` | Bestiary progress, discovered biomes, best score, character look | During play | Adjacent persistence; not narrative text, but the bestiary and biome strip frame the Trials and the "living Site-501" |

**Debug URLs** (combine with `&`; from `App.tsx` / README). Story-relevant ones. Player-state shortcuts below are applied at load — pair them with `?autostart=1` to have them take effect in a live run; `?prologue=1` is independent.

| URL | Effect |
|---|---|
| `?prologue=1` | Play the prologue again: 3 cards → breakout → 4 cards |
| `?site=1` (or `?site=site`) / `?site=perimeter` | Teleport to Site-501 / the perimeter post |
| `?camp=1` | Teleport to the **Jungle Campsite** (520 units back, facing the tents & fire) — the six humans wake on the next tick |
| `?boss=1` | Spawn the Apex Dreadgorgon immediately |
| `?autostart=1&stage=matriarch` | Skip the title; start a run at the Matriarch stage |
| `?trials=12` (with `?autostart=1`) | Mark all twelve Trials done at load — the Ascension screen appears immediately. *The epilogue still follows the archive read state, so with no logs read you get the partial text; read the logs first for the full one.* |
| `?stage=facehugger\|nymph\|juvenile\|matriarch` | Start at a given life stage |
| `?choice=facehugger\|cocoon\|nymph` | Open a form-choice screen |
| `?form=<formId>` (e.g. `pyre_nymph`), `?affinity=40`, `?biomass=200`, `?wings=1`, `?weather=acid_rain\|dense_fog` | Form pick, affinity, biomass, wings, weather |

> **Doc-link note.** `repo/README.md` links to `docs/story-notes.md`, `docs/xenogorgon-mechanics.md`, `docs/cross-examination.md` and `docs/evolution-game-mechanics.md` relative to the repo root; all four are mirrored under `repo/docs/`, alongside `repo/docs/images/`.

---

## 11. Themes and tone

*Reading, not script.*

- **The wrong extinction.** The lab reached past the dodo and got the mother. "It was not the dodo. It was older than the dodo." Extinction is treated as a door; what comes back through it is not the species you mourned. "Species come back quietly or not at all" — it did not come back quietly. The dodo was the excuse; the thing older than the dodo was the point.
- **"Nobody will mourn a bird they never met."** The mandate's PR logic is the game's moral setup. The game answers it by making the dodo real, loud and unimpressed — "BAWK!", "…kweh.", "…dodo." — and by handing the player the choice: "do with it what a matriarch does." You can mourn the dodo or eat it; the game does not tell you which is correct. The "only success" is the thing that was never the mission.
- **The lab's machine vs the mother's nest.** Containment level 2 vs a clutch. Tube 3 vs the clearing. "Handshake lost at 03:12." vs "something warm began to move." "Everything ... is now 'the subject'." vs "the mother." The lab's records are an archive; the mother's answer is a brood. The player's own systems are the nest's: eat, grow, lay, hatch, build a nest, take the ruins. And the player's twelve **Trials** mirror the lab's **Trial 14** — the daughter completes a trial system of her own. [the game never says this; the shared word is the resonant clue.]
- **The cold thing and the warm nest.** "It is dormant, and it is warm." "a cold in the air that isn't weather." "something warm began to move." The mother is a glacier thing looking for a warm clutch; the last egg is the warmth she left. "Glacial Matriarch" is the cold name for the one who makes more.
- **The Prime as a mother looking for her last egg; the player as the last egg.** She does not attack the recovery team: "She looked through us the way a mother looks for something she lost." In play her aggro is a search; the HUD warns you she is "NEARBY". The Hunt trial "Dreadgorgon Slain" asks the last egg to kill the mother; the epilogue answers: "The Prime is gone." / "Her last egg is the Glacial Matriarch, and the three tongues are one." "The Prime" (the first) and "her last egg" (the last) are the two ends of the lifecycle; the title passes from first to last. The only physical remainder of the Prime is an "Apex Mutation Core (+75 Biomass)" — the daughter's inheritance is her mother, as food and as name. [reading; the pickup's name and value are canon.]
- **Three tongues, one choice.** The mother has all three — "One that burned. One that moved like wind. One that made more." The last egg must keep one — "choose which of your mother's three tongues you keep." The complete ending says "the three tongues are one." The run is a question of which part of your mother you become; the full ending refuses to leave it as a loss.
- **The joke is the horror.** The lab's euphemism ("Handshake lost at 03:12."; "The recovery team found Dr. Halden's glasses, his notes, and nothing else."; "The board should have said run."; "Project DODO is suspended.") sits beside body horror (facehugger, latching, gestation, the cocoon, "It built a body of its own in ninety seconds") and slapstick ("BAWK!", "…kweh.", "It has no idea it is a miracle.", "…dodo."). The survivors' panic lines are both funny and awful: "Halden? Is that you?" · "It was never supposed to hold!" · "No no no, not again—" · "…I was in the east wing…". **Tone:** pulp creature-feature + deadpan institutional comedy + one sincere maternal ache. Play the archive straight, the prologue mythic, and let the dodo be the pressure valve.
- **Naming and de-naming.** "Everything that ever had a name in this building is now 'the subject'." The lab names the sample SCP-50109802 and the creature "Apex Dreadgorgon"; the logs call her "the Prime"; the player chooses her own names (Pyre-Maw Ravager, Stalker-Arachnid, Brood Matriarch) and at the end is named "the Glacial Matriarch". The archive's last line calls her "the mother". The title of the game gives the monster a name; the story is about who gets to name whom.

---

## 12. Open threads (ideas, not canon)

*None of this is canon. It is a menu of directions the existing text leaves open, with suggestions marked.*

- **How did the dodo come back?** The dodo "they were promised never appeared" in Trial 14's projection ring, and the "one clean sample" became the mother — yet the Revenant Dodo is "Project DODO's Only Success" and "the one thing the lab actually brought back", alive at the perimeter post and the lab. When, how, and from what? *Idea:* a later, quieter success after the breach, or a second sample the logs never mention. Until decided, keep it a mystery; do not let the answer undercut "the one clean sample".
- **The egg's siblings.** "The nest is empty. There were eggs in it. One is left." Where are the others — hatched, taken, scattered, eaten? *Idea:* a sibling matriarch or rival brood; or the Expedition took them and "we will find it" is about more than one egg.
- **The Field Note's author.** "We tracked her for two days... I am leaving this terminal on and the perimeter post standing." Unnamed, and the only human voice in the story that treats the egg as something to be told the truth. *Idea:* a surviving researcher — one of the Site Researchers, who were "out of the chamber at 03:12" — who becomes the perimeter post's friendly ghost; or a new name. A strong candidate for an eighth log or a perimeter scene.
- **Trials 1–13, and "not again".** "Halden wanted to keep going. The board said hold." "It was never supposed to hold!" "No no no, not again—". What happened in the earlier trials or containment scares? Who is the board, and what did it want? *Idea:* a prior incident, or an earlier sample; or the board's "hold" was about something other than safety.
- **Who keeps the lights on?** The terminals still glow and are readable days after the breach; the Field Note says "I am leaving this terminal on"; the vault's porthole is still frosted; the lab still has power and three dodos. Site-501 is "enclosed" and Project DODO is "suspended", yet its screens are on. *Idea:* a skeleton crew, an automated grid, or the Expedition using the lab as a forward post — and a reason for the player to meet someone at the terminals.
- **The Expedition after ascension.** "If the egg hatches, we will find it." The egg hatched; the matriarch rules the ruins. What does the Expedition do now — and does anyone in it refuse to call her "the subject"? *Idea:* a forward camp, a commander who has read Halden's notes, a truce, or a sequel antagonist. The "Hunter Patrol Nearby!" system is the thread's thin end.
- **Site-501's cover-up and the "mission".** "The board should have said run." "The dodo was never the mission." Who authorized the sample, who wanted the mother, and what was the mission the dodo was covering? *Idea:* a board transcript, a second site, or an off-site buyer. The recovery order's voice ("the Expedition will not be gentle") is a good model for the cover-up's tone: administrative, not sinister.
- **Halden's notes.** "The recovery team found Dr. Halden's glasses, his notes, and nothing else" — the notes are never reproduced. "It does not read as a seed. It reads as a mother." is the one line we have. *Idea:* a separate notebook collectible (without disturbing `ARCHIVE_TOTAL = 7`), or a late log that shows how much Halden knew and when. His glasses (he is the one professor the breakout draws with them) are a good physical relic.
- **The other two tongues.** The full archive ends "the three tongues are one"; the partial ends with "whatever Site-501 never got to write down." *Idea:* a post-ascension mode or New Game+ in which the matriarch reclaims the closed lineages — or the other two tongues as two rival matriarchs / a second clutch. Mechanically the other apexes are closed; the ending line is the hook.
- **The older ruins and the altars.** Altars recharge thermal ("Altar · 2x Thermal"); the ruins' "ancient stonework" predates the lab; Site-501's "containment pedestal" is an altar. Who built the altars, and why is a lab sitting among them? *Idea:* the ruins are older than Site-501 — perhaps the glacier's people, or an earlier station — and the lab was sited here because of what the pedestal was for.
- **The glacier's deeper core.** "forty metres down"; "twice the age of the oldest known fossil"; "older than the ice itself". *Idea:* another sample, or the mother's original resting place, under the Frozen Glacier / the "Glacial Basins". A natural sequel hook for the cold side of the map.
- **The Prime's return.** In play the boss respawns on a 115 s timer after the first spawn; the epilogue says "The Prime is gone." *Idea:* decide whether "gone" means dead for good (and whether the boss should stop spawning after ascension) or whether the Prime's repeated arrivals have an in-story reason — the clutch, or something under the ruins.
- **Who watches the clip?** The livestream is the first time anyone outside Site-501 sees the Glacial Matriarch: chat, titles, 15K viewers, "the Expedition is in chat" — and, if the feed dies after a 1K+ audience, "THE CLIP IS ALREADY OUT". *Idea:* the footage reaches the Expedition's board (or a news desk) — a reason the recovery squad knows her face, a sequel hook, or a cover-up thread. Nothing in the archive mentions the campers; the camp is a separate, living-world layer.
- **The campers who got away.** Six humans, one camp; the stream can be cut, the hunters can be eaten, and the campers can be chased off. *Idea:* a survivor who reaches the perimeter post or the ruins — the Field Note's "we" gains a witness, or the camp becomes a second site with its own terminals.
- **The dodo's fate after ascension.** The "only success" and the "last egg" are Project DODO's two living results. *Idea:* a small post-ascension scene or choice — the matriarch's brood and the last dodo; does the dodo survive the new matriarch, and does the new matriarch know what it is?

---

## 13. Continuity notes

*If you edit the story, keep these true.*

**Must hold**
- **Two players, one story:** in the breakout you are "the reaction" / the mother ("you are what came out of the tube"); in the run you are her last egg. Do not let "you are the last egg" leak into the breakout, or "what came out of the tube" leak into the run.
- **The Prime = the Apex Dreadgorgon = the mother = what came out of Tube 3.** "Apex Dreadgorgon" is the lab's name; "the Prime" is the logs' name. The player's title is **the Glacial Matriarch** (at ascension) — she is never "the Prime" or "the Apex Dreadgorgon".
- **"Xenogorgon"** is the game's name for the player's creature/lineage (the adult matriarch; default evolved form name). Site-501's logs never use it.
- **SCP-50109802 is the sample** — the thing recovered from the ice; not the dodo, and not the Prime's proper name. "SCP-50109802 is what they found; the Prime is what came out." ("SCP-50109802" is eight digits: 50109802.)
- **The three tongues = the three lineages = the three colours:** ember/orange `#fb923c` ↔ Thermal / Pyre-Maw; wind/teal `#67e8f9` ↔ Mobility / Stalker-Arachnid; brood/violet `#a78bfa` ↔ Brood / Brood Matriarch. The commitment is at the **Nymph** — stage 4 of 7 — where the in-game heading is **"Commit to a lineage"**; the README's "choose which of your mother's three tongues you keep" is the thematic gloss, not the button text.
- **The mother's attacks:** ember = close ground slam under the player; brood = eight violet mortars in a ring; wind = telegraphed teal dash. Callouts exactly `🔥 EMBER TONGUE`, `🌀 BROOD TONGUE`, `🌪 WIND TONGUE`.
- **Time:** 03:12 is the only clock time ("Trial 14 · 03:12"; "Handshake lost at 03:12."). "TWO DAYS LATER"; "ninety seconds"; "forty metres". No year, month or date. Do not add real-world dodo facts (Mauritius, the 17th century, etc.): this dodo went extinct "before history began" / "before recorded history", and the game's deep time is mythic.
- **The four professors:** Dr. Halden, Dr. Osei, Dr. Park, Dr. Lindqvist (**Lindqvist**, with a v). Halden is the lead; his glasses and notes are what the recovery team finds; his note is "It does not read as a seed. It reads as a mother." Each breakout quote is a fragment of an archive log; the archive names only Halden.
- **"It ate every professor in the room"** = the four in the chamber (the west wing); the **Site Researchers** are "out of the chamber at 03:12 — or one who came back to look" (survivors). Not every professor at Site-501 died.
- **The archive is exactly seven logs**, ids/orders/titles/sources as in §7; reading order is fixed 1–7; the last is "Apex — The Prime" (Terminal 05). `ARCHIVE_TOTAL = 7` and `order` 1..7 are asserted by tests.
- **The Revenant Dodo** is "Project DODO's Only Success", threat "None", alive and harmless. Its origin — how it came back — is unexplained in the current text; do not accidentally resolve it in passing.
- **The epilogues** are the two exact strings in §8; the full one adds "the three tongues are one". They are chosen by archive completion **at the moment of victory**. "The Prime is gone" is the ascension milestone even though the boss respawns on a timer in play.
- **"Ascension"** is both the victory screen's heading and the twelfth Trial's title. The post-victory button is **"Keep Playing"** (not "Continue"); the death screen is "Matriarch Fallen".
- **"Trial 14"** (the lab, 03:12) and the twelve **"Trials"** (the HUD / quest chains) are different things that share a word. Keep the context clear.
- **The camp humans are outsiders, not Site-501 staff.** Campers, livestreamers and adventure hunters have no knowledge of Project DODO, the Prime or the archive; they call the matriarch "that thing", "the clip" or "not on any animal show". They are not the Expedition, not professors, and their camp is not in the archive. The livestream's viewers/chat are the fictional audience; the only diegetic links to the lab are "the Expedition is in chat" / "SOMEONE CALL THE EXPEDITION" and the alert the stream leaks.
- **The "weird creature" beat:** the hunters' line is **"That's… not on any animal show."** (the animal-show phrasing is the joke), and their lore/tactics keep the "different kinds of animal, but not us" framing. They ignore the matriarch until they see it (or are hit), then both turn hostile after a 0.85 s beat.

**Names and overloads that trip readers**
- **"Apex"** is overloaded: (a) "Apex Dreadgorgon" = the boss's lab designation; (b) Apex = the seventh player life stage; (c) apex forms = "Pyre-Maw Ravager", "Stalker-Arachnid", "Brood Matriarch" (the short "Pyre-Maw" appears in the "Ascension" trial description); (d) "Apex Mutation Core" = the boss's drop; (e) "Ascension" = the apex-form trial. Do not conflate.
- **"Overgrown Ruins"** (prose, bestiary habitats, archive empty state, worldGen comments) vs **"Site-501 Ruins"** (HUD biome display). Same place. "Glacial Basins" and "Deep Thickets" are bestiary habitat names only, not map biomes.
- **"The camp"** = the **Jungle Campsite** (two tents, campfire, tripod camera, six humans), 700–920 units out in canopy/fernglade; not the clearing (spawn), not the perimeter post (lab outpost, 560–620), not Site-501. The `camera_tripod` is a prop; the vloggers carry phone gimbals. "Camp" / "campers" never means Site-501 staff.
- **"the Expedition"** (the force) vs **"Expedition Tracker"** (the enemy) vs **"Site-501 Recovery Squad"** (its classification) vs **"the recovery team"** (the post-breach search party). Related, not identical — the tracker is the Expedition's field arm.
- **The lab "tank"** is the **specimen vault** in the world: the stencilled plate reads `SCP-50109802` / `SPECIMEN VAULT  //  SITE-501`. **"Tube 3" / "TUBE 03"** is the containment tube at the site's centre. The breakout's wall tank is the interior counterpart of the vault.
- **The world is seeded:** the clearing at the centre; perimeter post 560–620 out; Site-501 fixed in the ruins ring 1,160–1,460 out. The Field Note's "south-east of the ruins" is prose, not a guaranteed bearing.
- **"Not a thing we made":** archive 7 says "The Apex Dreadgorgon is not a thing we made. She is what came out of the tube — the Prime." Prefer that to loose "made" phrasing (the README's "Project DODO made" is colloquial). The lab made the tube, the scaffold and the trial; the mother came out of the sample.

**Mysteries the game leaves open**
- How the Revenant Dodo was revived; who the board is; Trials 1–13; the Field Note's author; the egg's siblings; who powers the terminals; who built the altars; what the "mission" behind the dodo was. See §12.

**Behaviour notes**
- Reading an already-read log does not change the read list (it reopens the archive); archive completion counts only known ids. The archive screen is reachable from the title and from any terminal (not from the pause/status modal).
- The prologue's Skip/Esc on a card closes the whole prologue; Skip/Esc in the breakout moves on to cards 4–7. `xenogorgon_prologue_seen_v1` is set when the prologue is closed or finished.
- The breakout carries no state into the run; every run still starts as the egg. The prologue's "Find Site-501 in the ruins" is a nudge, not a tracked trial; reading the archive is optional for ascension and only changes the epilogue.
- URL shortcuts that change player state are applied at load; pair them with `?autostart=1` so they land in a live run (`?autostart=1&trials=12` is how you reach the Ascension screen straight away). `?trials=12` marks the Trials, not the archive, so the epilogue still depends on the logs.
- This file, the mechanics reference, the cross-examination and the reference-game write-up are mirrored into `repo/docs/` so the README links resolve from the repo root.

---

*Compiled from the code paths in §10 and checked against `story.ts`, `bestiary.ts`, `lifecycle.ts`, `evolution.ts`, `quests.ts`, `worldGen.ts`, `App.tsx`, `Prologue.tsx`, `PrologueBreakout.tsx`, `ArchiveModal.tsx`, `TitleOverlay.tsx`, `StatusModal.tsx`, `GameHud.tsx`, `campModels3d.ts`, `voice-lines.json`, `engine.ts` and `README.md` on 19 Dec 2026. Where the code and a comment disagree, the code's player-facing text wins.*
