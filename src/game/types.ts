import type { AffinityPath, AffinityState, EvolutionState } from './evolution';
import type { LifeStage } from './lifecycle';
import type { QuestView } from './quests';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';

export type ViewMode = 'first' | 'third';

export type WorldLayer = 'surface' | 'cavern';

export type BiomeId =
  | 'canopy'
  | 'fernglade'
  | 'ruins'
  | 'caldera'
  | 'glacier'
  | 'high_canopy'
  | 'sky_ledges'
  | 'cavern'
  | 'thermal_abyss';

export type WeatherKind = 'clear' | 'acid_rain' | 'dense_fog';

export type PropKind =
  | 'tree'
  | 'fern'
  | 'boulder'
  | 'crate'
  | 'barricade'
  | 'outpost'
  | 'altar'
  | 'acid_pool'
  | 'ice_patch'
  | 'stalagmite'
  | 'crystal_cluster'
  | 'geothermal_vent'
  | 'fungal_cluster'
  | 'cave_pillar'
  | 'sky_overhang'
  | 'updraft_vent'
  | 'wind_spire'
  | 'lab_tube'
  | 'lab_tank'
  | 'lab_console'
  | 'tent'
  | 'campfire'
  | 'camera_tripod';

export type PickupKind =
  | 'berry'
  | 'tuber'
  | 'fruit'
  | 'nutrient'
  | 'apex_core'
  | 'wood'
  | 'grub'
  | 'crystal_shard'
  | 'root_bulb'
  | 'sky_berry'
  | 'nesting_pod';

export type EnemyKind =
  | 'stalker'
  | 'brute'
  | 'spitter'
  | 'vine'
  | 'hunter'
  | 'boss'
  | 'cave_stalker'
  | 'crystal_beetle'
  | 'sky_skimmer'
  | 'crag_raptor'
  | 'dodo'
  | 'researcher'
  | 'ultra'
  | 'camper'
  | 'vlogger'
  | 'adventurer';

export interface CaveEntrance {
  id: number;
  name: string;
  surfaceX: number;
  surfaceY: number;
  cavernX: number;
  cavernY: number;
  angle: number;
  radius: number;
}

export type EnemyAggroState = 'idle' | 'patrol' | 'combat' | 'returning';

export type EnemyAIState =
  | 'patrol'
  | 'approach'
  | 'orbit'
  | 'kite'
  | 'windup'
  | 'lunge'
  | 'recover'
  | 'ko'
  | 'charge'
  | 'barrage'
  // Jungle-camp humans: vlogger filming, adventurer hunting game, adventurer aiming a shot.
  | 'film'
  | 'hunt'
  | 'aim';

export type EvolvedForm = 'base' | 'pyre_maw' | 'stalker_arachnid' | 'brood_matriarch';

export type NestSuitability = 'defense' | 'stealth' | 'open';

export interface NestFeature {
  x: number;
  y: number;
  radius: number;
}

export interface NestWall {
  x: number;
  y: number;
  radius: number;
  kind: 'rock' | 'wood';
}

export interface PlayerNest {
  x: number;
  y: number;
  radius: number;
  suitability: NestSuitability;
  hatchMultiplier: number;
  reinforcementLevel: number;
  entranceAngle: number;
  mound: NestFeature;
  larder: NestFeature & { foodBank: number; maxFood: number };
  vent: NestFeature;
  walls: NestWall[];
  canopyAlpha: number;
  playerInside: boolean;
  scentAlertOutside: number;
  layer?: WorldLayer;
  sheltered?: boolean;
  highVantage?: boolean;
  altZ2D?: number;
}

export interface NestPreview {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  valid: boolean;
  suitability: NestSuitability;
  label: string;
  detail: string;
  nearbyRocks: number;
  nearbyTrees: number;
  sheltered?: boolean;
  highVantage?: boolean;
  altZ2D?: number;
}

export interface AcousticRipple {
  id: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  loudness: number; // 0..100
  life: number;
  maxLife: number;
  color: string;
  isRoar?: boolean;
  dirAngle?: number;
  altZ2D?: number;
}

export interface NestState {
  x: number;
  y: number;
  active: boolean;
  suitability: NestSuitability;
  foodBank: number;
  maxFood: number;
  radius: number;
  reinforcementLevel: number;
  layer?: WorldLayer;
  sheltered?: boolean;
  highVantage?: boolean;
  altZ2D?: number;
}

export interface BossEntityRef {
  name: string;
  hp: number;
  maxHp: number;
}

/** The jungle campers' livestream of the matriarch: a live audience, chat and cameras. */
export interface LiveStreamView {
  status: 'live' | 'lost' | 'ended';
  /** Current viewers watching the stream (0 once it has fully ended). */
  viewers: number;
  /** Highest viewer count the stream reached. */
  peak: number;
  /** How many vloggers are currently filming the matriarch (0 when lost/ended). */
  cameras: number;
  /** Stream title, e.g. "SOMETHING WEIRD IN THE JUNGLE". */
  title: string;
  /** Latest chat lines, oldest first (the HUD shows the last few). */
  chat: string[];
  /** True when the clip is out: enough people watched before the feed died. */
  clipOut: boolean;
}

export interface WorldProp {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  destructible: boolean;
  solid: boolean;
  rotation: number;
  variant: number;
  hitFlash: number;
  swayPhase: number;
  shakeTimer?: number;
  burningTimer?: number;
  burnTickTimer?: number;
  isStump?: boolean;
  charred?: boolean;
  fallProgress?: number;
  fallAngle?: number;
  acidMelt?: number;
  layer?: WorldLayer;
  echoHighlightTimer?: number;
  altZ2D?: number;
  /** For lab_console props: which archive entry this terminal holds. */
  logId?: string;
}

export interface PickupItem {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  radius: number;
  hungerRestore: number;
  hpRestore: number;
  scoreValue: number;
  bobPhase: number;
  ttl: number; // -1 for permanent world forage, >0 for dropped nutrients
  biomassValue?: number;
  woodValue?: number;
  layer?: WorldLayer;
  echoHighlightTimer?: number;
  altZ2D?: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  bodyAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  ghostHp: number; // delayed trailing damage bar
  hunger: number;
  maxHunger: number;
  thermal: number;
  maxThermal: number;
  gaitPhase: number;
  tailPhase: number;
  hitFlash: number;
  invulnTimer: number;
  slashCooldown: number;
  slashTimer: number; // > 0 while active/animating
  slashDir: number; // +1 or -1 alternating claws
  slashAngle: number;
  isBreathing: boolean;
  breathTickTimer: number;
  eggCooldown: number;
  roarCooldown: number;
  squashX: number;
  squashY: number;
  hurtShake: number;
  isLeaping: boolean;
  leapTimer: number;
  leapCooldown: number;
  inNest: boolean;
  inAltar: boolean;
  inAcid: boolean;
  netSlowTimer: number;
  elev: number;
  velZ: number;
  pitch: number;
  onGround: boolean;
  isSprinting: boolean;
  isClimbing: boolean;
  eggLayTimer: number;
  eggLayDuration: number;
  eggLayMode: 'standard' | 'drone' | null;
  eggLaySpawned: boolean;
  acidSpitCooldown: number;
  acidSpitTimer: number;
  altZ2D?: number;
  isGliding?: boolean;
  inUpdraft?: boolean;
  inOverhang?: boolean;
  skyZone?: 'surface' | 'high_canopy' | 'sky_ledges';
  sacTransferStage?: 'idle' | 'transferring' | 'birthing';
  sacTransferProgress?: number;
  sacTransferMode?: 'standard' | 'drone' | null;
}

export interface BroodEgg {
  id: number;
  x: number;
  y: number;
  radius: number;
  age: number;
  hatchTime: number;
  pulsePhase: number;
  variant?: 'skirmisher' | 'spitter' | 'drone';
  layer?: WorldLayer;
  altZ2D?: number;
  fromBirthingSac?: boolean;
}

export interface Hatchling {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  gaitPhase: number;
  attackCooldown: number;
  biteAnim: number;
  hitFlash: number;
  life: number;
  maxLife: number;
  variant: 'skirmisher' | 'spitter' | 'drone';
  spitCooldown: number;
  matured: boolean;
  matureAge: number;
  soundTargetX: number | null;
  soundTargetY: number | null;
  soundTargetTimer: number;
  elev?: number;
  wingPhase?: number;
  flightRoll?: number;
  layer?: WorldLayer;
  altZ2D?: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  armor: number; // 0..1 damage reduction, melted by thermal breath
  speed: number;
  damage: number;
  aggroState: EnemyAggroState;
  homeX: number;
  homeY: number;
  patrolTargetX: number;
  patrolTargetY: number;
  territoryRadius: number;
  aggroSightRadius: number;
  leashTimer: number;
  disengageCooldown: number;
  aiState: EnemyAIState;
  stateTimer: number;
  orbitDir: number;
  gaitPhase: number;
  hitFlash: number;
  burnTimer: number;
  burnTickTimer: number;
  hasToken: boolean;
  koTimer: number;
  koDuration: number;
  telegraphX: number;
  telegraphY: number;
  stunTimer: number;
  spotlightAngle?: number;
  campTimer?: number;
  acidTimer?: number;
  acidTickTimer?: number;
  layer?: WorldLayer;
  echoHighlightTimer?: number;
  alertedByNoiseTimer?: number;
  altZ2D?: number;
  homeAltZ?: number;
  /** Site residents: last frame's panic / cornered state, for one-shot vocal cues. */
  residentPanic?: boolean;
  residentCowering?: boolean;
  /** Jungle-camp humans: calm potter / spooked / vlogger filming / adventurer on the hunt, discovering, fighting. */
  humanMode?: 'calm' | 'spook' | 'film' | 'hunt' | 'discover' | 'combat';
  /** True while a vlogger is actively filming the matriarch for the livestream. */
  humanRecording?: boolean;
  /** Shared / per-human cadence timers for chatter, shots and state beats. */
  humanChatTimer?: number;
  humanShotTimer?: number;
  humanStateTimer?: number;
  /** Adventurer only: has seen the weird creature and turned hostile. */
  humanDiscovered?: boolean;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  gravity?: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  kind: 'spore' | 'thorn' | 'dart' | 'net' | 'mortar' | 'hatchling_acid' | 'player_acid';
  fromEnemy: boolean;
  /** Who to blame when this projectile hits the player (e.g. "Gigantic Ultra"). */
  sourceName?: string;
  layer?: WorldLayer;
  altZ2D?: number;
}

export interface ScorchDecal {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  kind: 'thermal' | 'acid';
  layer?: WorldLayer;
  altZ2D?: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
  flip: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
  icon?: string;
  source?:
    | 'claw'
    | 'thermal'
    | 'acid'
    | 'brood'
    | 'reflect'
    | 'pounce'
    | 'heal'
    | 'latch'
    | 'alert';
  elev?: number;
}

export interface ProjectedFloatText {
  id: number;
  xPct: number;
  yPct: number;
  text: string;
  color: string;
  alpha: number;
  scale: number;
  icon?: string;
}

export interface AcousticCue {
  id: number;
  angleOffsetRad: number; // 0 = ahead, +PI/2 = right, -PI/2 = left, ±PI = behind
  intensity: number; // 0..1
  kind: 'roar' | 'combat' | 'tree' | 'step';
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'circle' | 'spark' | 'splinter' | 'leaf' | 'ring';
  rot: number;
  vrot: number;
}

export interface WeatherParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'drop' | 'splash' | 'fog';
}

export interface WorldChunk {
  key: string;
  cx: number;
  cy: number;
  props: WorldProp[];
  pickups: PickupItem[];
  patches: GroundPatch[];
}

export interface GroundPatch {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  color: string;
  alpha: number;
}

export interface LifeChoiceOption {
  id: string;
  name: string;
  blurb: string;
  /** Short human-readable effect lines for the card. */
  stats: string[];
  recommended: boolean;
}

export interface LifeChoiceView {
  stage: LifeStage;
  title: string;
  subtitle: string;
  options: LifeChoiceOption[];
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  ghostHp: number;
  /** HP per second restored by out-of-combat regeneration right now (0 when not regenerating). */
  regenPerSec: number;
  hunger: number;
  maxHunger: number;
  thermal: number;
  maxThermal: number;
  score: number;
  bestScore: number;
  day: number;
  biomeName: string;
  biomeId: BiomeId;
  weatherKind: WeatherKind;
  weatherLabel: string;
  threatLevel: number;
  hatchlingCount: number;
  droneCount: number;
  eggCount: number;
  maxBrood: number;
  biomass: number;
  wood: number;
  evolution: EvolutionState;
  evolvedForm: EvolvedForm;
  bestiaryCount: number;
  bestiaryTotal: number;
  kills: number;
  elapsedSec: number;
  seed: number;
  slashReadyRatio: number;
  eggReady: boolean;
  droneEggReady: boolean;
  eggCooldownRatio: number;
  leapReady: boolean;
  leapCooldownRatio: number;
  roarReady: boolean;
  roarCooldownRatio: number;
  alertLevel: number;
  inNest: boolean;
  nestBuilt: boolean;
  nestBuildMode: boolean;
  nestSuitability: NestSuitability | null;
  nestReinforcement: number;
  inAltar: boolean;
  inAcid: boolean;
  larderFood: number;
  larderMaxFood: number;
  nest: NestState | null;
  boss: BossEntityRef | null;
  /** The campers' livestream, while one is live / fading out; null otherwise. */
  liveStream: LiveStreamView | null;
  starving: boolean;
  muted: boolean;
  viewMode: ViewMode;
  thirdPersonZoom: number;
  pointerLocked: boolean;
  isLayingEgg: boolean;
  unlimitedBrood: boolean;
  acidSpitReady: boolean;
  acidSpitCooldownRatio: number;
  layer: WorldLayer;
  shelteredNest: boolean;
  highVantageNest: boolean;
  nearbySinkholeName: string | null;
  nearbySinkholeDist: number | null;
  inTunnel: boolean;
  echoPulseActive: boolean;
  altitudeMeters: number;
  skyZone: 'surface' | 'high_canopy' | 'sky_ledges';
  inUpdraft: boolean;
  inOverhang: boolean;
  isGliding: boolean;
  /** True when the body has the monstrous wings (adult stages with the wing forelimb). */
  hasWings: boolean;
  /** True when a wing beat is off cooldown. */
  wingFlapReady: boolean;
  /** True while the player is off the ground (jumping, falling, gliding, updraft). */
  airborne: boolean;
  birthingSacEnabled: boolean;
  sacTransferStage: 'idle' | 'transferring' | 'birthing';
  sacTransferProgress: number;
  sacTransferMode: 'standard' | 'drone' | null;
  sacTransferElapsedSec: number;
  sacTransferDurationSec: number;
  /** One card per quest chain: the quest currently counting, or the finished chain's last one. */
  quests: QuestView[];
  questBanner: { seq: number; title: string; rewardBiomass: number } | null;
  questsCompleted: number;
  questsTotal: number;
  /** Biomes the player has ever reached; kept between runs. */
  biomesDiscovered: BiomeId[];
  biomeTotal: number;
  /** Affinity earned this run in each lineage, which gates the upgrades. */
  affinity: AffinityState;
  /** Where the matriarch is in her lifecycle this run. */
  lifeStage: LifeStage;
  stageName: string;
  /** Lifetime biomass earned this run, which is what drives growth. */
  stageProgress: number;
  /** Biomass earned needed for the next stage, or null when the lifecycle is finished. */
  stageNextAt: number | null;
  stageRatio: number;
  /** 0..1 hatch progress while the run is still an egg. */
  eggHatchRatio: number;
  /** True while the larva is clinging to cover or attached to a host. */
  latched: boolean;
  /** What pressing the latch key would grab right now, if anything. */
  latchPrompt: 'enemy' | 'prop' | null;
  /** What the larva is currently holding, if anything. */
  latchKind: 'enemy' | 'prop' | null;
  /** 0..1 of the gestation hold on a host before it pupates inside it. */
  gestationRatio: number;
  /** 0..1 of the pupation while in the cocoon stage. */
  cocoonRatio: number;
  /** The evolution choice the run is waiting on, if any. */
  lifeChoice: LifeChoiceView | null;
  /** The form picked for the current stage, e.g. "Clasper". */
  lifeForm: string | null;
  /** The lineage the run committed to at the nymph, if it has chosen yet. */
  lineage: AffinityPath | null;
  /** The archive terminal the player is standing at, if any. */
  nearbyLogId: string | null;
  nearbyLogTitle: string | null;
  /** Archive entries already read (persisted between runs). */
  archiveRead: string[];
  archiveTotal: number;
}

export interface RunSummary {
  score: number;
  bestScore: number;
  day: number;
  kills: number;
  elapsedSec: number;
  biomeName: string;
  hatchlingsHatched: number;
  causeOfDeath: string;
  outcome: 'death' | 'ascension';
  questsCompleted: number;
  biomesDiscovered: number;
  lifeStage: LifeStage;
  /** The forms the run evolved through, in order, for the summary screen. */
  formChain: string[];
}
