import type { EvolutionState } from './evolution';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type BiomeId = 'canopy' | 'fernglade' | 'ruins' | 'caldera' | 'glacier';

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
  | 'ice_patch';

export type PickupKind = 'berry' | 'tuber' | 'fruit' | 'nutrient' | 'apex_core';

export type EnemyKind = 'stalker' | 'brute' | 'spitter' | 'vine' | 'hunter' | 'boss';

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
  | 'barrage';

export interface NestState {
  x: number;
  y: number;
  active: boolean;
  foodBank: number;
  maxFood: number;
  radius: number;
}

export interface BossEntityRef {
  name: string;
  hp: number;
  maxHp: number;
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
  squashX: number;
  squashY: number;
  hurtShake: number;
  isLeaping: boolean;
  leapTimer: number;
  leapCooldown: number;
  inNest: boolean;
  inAltar: boolean;
  inAcid: boolean;
}

export interface BroodEgg {
  id: number;
  x: number;
  y: number;
  radius: number;
  age: number;
  hatchTime: number;
  pulsePhase: number;
  variant?: 'skirmisher' | 'spitter';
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
  variant: 'skirmisher' | 'spitter';
  spitCooldown: number;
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
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  kind: 'spore' | 'thorn' | 'dart' | 'net' | 'mortar' | 'hatchling_acid';
  fromEnemy: boolean;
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
  source?: 'claw' | 'thermal' | 'brood' | 'reflect' | 'pounce' | 'heal' | 'alert';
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

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  ghostHp: number;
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
  eggCount: number;
  maxBrood: number;
  biomass: number;
  evolution: EvolutionState;
  bestiaryCount: number;
  bestiaryTotal: number;
  kills: number;
  elapsedSec: number;
  seed: number;
  slashReadyRatio: number;
  eggReady: boolean;
  eggCooldownRatio: number;
  leapReady: boolean;
  leapCooldownRatio: number;
  alertLevel: number;
  nest: NestState | null;
  boss: BossEntityRef | null;
  starving: boolean;
  muted: boolean;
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
}
