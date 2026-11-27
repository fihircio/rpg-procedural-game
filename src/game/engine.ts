import { SoundEngine } from './audio';
import { renderGameScene, renderMinimap } from './renderer';
import {
  calculateDayNumber,
  calculateThreatLevel,
  canLayBroodEgg,
  CHUNK_SIZE,
  clamp,
  DRONE_EGG_HUNGER_COST,
  EGG_HUNGER_COST,
  ENEMY_LEASH_SECONDS,
  evaluateNestSite,
  getBiomeDisplayName,
  getNestSuitabilityName,
  getWeatherModifiers,
  isTargetInCone,
  LEAP_AOE_RADIUS,
  LEAP_COOLDOWN,
  LEAP_DISTANCE,
  LEAP_DURATION,
  lerp,
  lerpAngle,
  MAX_CONCURRENT_ATTACKERS,
  NEST_BUILD_REACH,
  NEST_MAX_FOOD,
  NEST_REINFORCE_WOOD_COST,
  pickBiomeWeather,
  resolveCircleObstaclePush,
  ROAR_COOLDOWN,
  SLASH_ARC_RAD,
  SLASH_COOLDOWN,
  stepSurvivalResources,
  THERMAL_HALF_ANGLE,
} from './rules';
import {
  AcousticRipple,
  BroodEgg,
  Enemy,
  EnemyKind,
  EvolvedForm,
  FloatingText,
  GamePhase,
  Hatchling,
  HudSnapshot,
  NestPreview,
  NestWall,
  Particle,
  PlayerNest,
  PlayerState,
  Projectile,
  RunSummary,
  ScorchDecal,
  SlashEffect,
  WeatherKind,
  WeatherParticle,
  WorldChunk,
} from './types';
import {
  BESTIARY_ENTRIES,
  BestiaryEntry,
  BestiaryMap,
  countDiscoveredFauna,
  createInitialBestiaryProgress,
  getBestiaryEntry,
  recordFaunaEncounter,
  recordFaunaKill,
} from './bestiary';
import {
  CharacterAppearance,
  computeBroodStats,
  computeMatriarchStats,
  createDefaultAppearance,
  createInitialEvolutionState,
  EvolutionState,
  EvolutionUpgradeId,
  getEvolvedFormName,
  purchaseUpgrade,
  resolveEvolvedForm,
  sanitizeAppearance,
} from './evolution';
import { generateChunk, getBiomeAt } from './worldGen';

const PARTICLE_POOL_SIZE = 260;
const WEATHER_PARTICLE_POOL_SIZE = 110;
const FLOAT_TEXT_POOL_SIZE = 44;
const BEST_SCORE_STORAGE_KEY = 'xenogorgon_best_score_v1';
const BESTIARY_STORAGE_KEY = 'xenogorgon_bestiary_v1';
const APPEARANCE_STORAGE_KEY = 'xenogorgon_appearance_v1';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onPhaseChange: (phase: GamePhase, summary?: RunSummary) => void;
  onBestiaryChange?: (bestiary: BestiaryMap) => void;
  onBestiaryUnlock?: (entry: BestiaryEntry) => void;
  onEvolutionChange?: (evolution: EvolutionState, biomass: number) => void;
  onAppearanceChange?: (appearance: CharacterAppearance) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private callbacks: EngineCallbacks;
  public audio = new SoundEngine();

  private rafId: number | null = null;
  private paceTimeoutId: number | null = null;
  private lastTimestamp = 0;
  private resizeObserver: ResizeObserver | null = null;
  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;

  private phase: GamePhase = 'title';
  private seed = 482917;
  private nextEntityId = 1;
  private time = 0;
  private elapsedSec = 0;
  private score = 0;
  private bestScore = 0;
  private kills = 0;
  private hatchlingsHatched = 0;
  private lastDamageSource = 'Starvation';

  private hitstopTimer = 0;
  private trauma = 0;
  private cameraX = 0;
  private cameraY = 0;
  private cameraZoom = 1;
  private spawnTimer = 2.5;
  private ambientTimer = 0.25;
  private hudSyncTimer = 0;
  private stepRippleTimer = 0;
  private alertLevel = 0;
  private hunterSquadCooldown = 18;
  private bossSpawnTimer = 85;
  private acidHealTick = 0;
  private ventHealTick = 0;

  private chunks = new Map<string, WorldChunk>();
  private activeChunks: WorldChunk[] = [];
  private nest: PlayerNest | null = null;
  private nestPreview: NestPreview | null = null;
  private nestBuildMode = false;
  private acousticRipples: AcousticRipple[] = [];
  private enemies: Enemy[] = [];
  private eggs: BroodEgg[] = [];
  private hatchlings: Hatchling[] = [];
  private projectiles: Projectile[] = [];
  private scorchDecals: ScorchDecal[] = [];
  private slashEffects: SlashEffect[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;
  private weatherParticles: WeatherParticle[] = [];
  private weatherCursor = 0;
  private weatherKind: WeatherKind = 'clear';
  private activeWeatherVisual: WeatherKind = 'clear';
  private weatherIntensity = 0;
  private weatherTimer = 0;
  private weatherCooldown = 11;
  private weatherSpawnTimer = 0;
  private forcedWeather: WeatherKind | null = null;
  private floatingTexts: FloatingText[] = [];
  private floatTextCursor = 0;

  private player!: PlayerState;
  private bestiary: BestiaryMap = createInitialBestiaryProgress();
  private biomass = 0;
  private wood = 0;
  private evolution: EvolutionState = createInitialEvolutionState();
  private appearance: CharacterAppearance = createDefaultAppearance();
  private modalFrozen = false;

  // Unified input state
  private keysHeld = new Set<string>();
  private justPressed = new Set<string>();
  private mouseLeftHeld = false;
  private mouseLeftBuffered = 0;
  private mouseRightHeld = false;
  private pointerClientX = 0;
  private pointerClientY = 0;
  private hasPointerMoved = false;
  private aimWorldX = 140;
  private aimWorldY = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not acquire 2D context');
    this.ctx = context;
    this.callbacks = callbacks;

    this.bestScore = this.loadBestScore();
    this.bestiary = this.loadBestiary();
    this.appearance = this.loadAppearance();
    this.callbacks.onBestiaryChange?.(this.bestiary);
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.callbacks.onAppearanceChange?.(this.appearance);
    this.initPools();
    this.resetWorld(this.seed, 'title');
    this.attachEvents();
    this.updateCanvasSize();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
  }

  public setModalFrozen(frozen: boolean): void {
    this.modalFrozen = frozen;
    if (frozen) {
      this.clearInputState();
    }
    this.syncAmbient(0);
  }

  public getBestiary(): BestiaryMap {
    return this.bestiary;
  }

  public getEvolution(): EvolutionState {
    return this.evolution;
  }

  public getBiomass(): number {
    return this.biomass;
  }

  public getAppearance(): CharacterAppearance {
    return this.appearance;
  }

  public grantBiomass(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.biomass += Math.floor(amount);
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
  }

  public purchaseEvolutionUpgrade(id: EvolutionUpgradeId): boolean {
    const res = purchaseUpgrade(this.evolution, this.biomass, id);
    if (!res.purchased) return false;

    const prevForm = resolveEvolvedForm(this.evolution);
    const prevMaxHpBonus = computeMatriarchStats(this.evolution, this.appearance).maxHpBonus;
    this.evolution = res.nextState;
    this.biomass = res.nextBiomass;

    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    if (matStats.maxHpBonus > prevMaxHpBonus) {
      const nextMaxHp = 100 + matStats.maxHpBonus;
      const gained = Math.max(0, nextMaxHp - this.player.maxHp);
      this.player.maxHp = nextMaxHp;
      this.player.hp = clamp(this.player.hp + gained, 0, this.player.maxHp);
      this.player.ghostHp = Math.max(this.player.ghostHp, this.player.hp);
    }
    this.player.radius = 21 * matStats.radiusMultiplier;

    if (id === 'broodDps' || id === 'broodBranch') {
      const broodStats = computeBroodStats(this.evolution);
      for (const h of this.hatchlings) {
        const diff = Math.max(0, broodStats.maxHp - h.maxHp);
        h.maxHp = broodStats.maxHp;
        h.hp = clamp(h.hp + diff, 0, h.maxHp);
        h.radius = 11 + this.evolution.broodDps * 0.9;
      }
    }

    this.audio.unlock();
    this.audio.playHatch();
    const newForm = resolveEvolvedForm(this.evolution);
    if (newForm !== prevForm && newForm !== 'base') {
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 48,
        `APEX: ${getEvolvedFormName(newForm)}!`,
        '#fde047',
        1.3,
        '⚡'
      );
    } else {
      this.spawnFloatingText(this.player.x, this.player.y - 40, 'Evolved!', '#67e8f9', 1.15);
    }
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
    return true;
  }

  public setActiveEvolvedForm(form: EvolvedForm): void {
    if (
      (form === 'pyre_maw' && this.evolution.thermalBranch < 3) ||
      (form === 'stalker_arachnid' && this.evolution.mobilityBranch < 3) ||
      (form === 'brood_matriarch' && this.evolution.broodBranch < 3)
    ) {
      return;
    }
    this.evolution = { ...this.evolution, activeForm: form };
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    this.player.radius = 21 * matStats.radiusMultiplier;
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
  }

  public setAppearance(next: CharacterAppearance): void {
    this.appearance = sanitizeAppearance(next);
    this.saveAppearance(this.appearance);
    this.callbacks.onAppearanceChange?.(this.appearance);
  }

  public resetAppearance(): void {
    this.setAppearance(createDefaultAppearance());
  }

  public toggleNestBuildMode(): void {
    if (this.phase !== 'playing') return;
    this.nestBuildMode = !this.nestBuildMode;
    if (this.nestBuildMode) {
      this.player.isBreathing = false;
      this.updateNestPreview();
    } else {
      this.nestPreview = null;
    }
    this.emitHud();
  }

  public confirmNestPlacement(): boolean {
    if (this.phase !== 'playing') return false;
    this.updateNestPreview();
    const preview = this.nestPreview;
    if (!preview) return false;
    if (!preview.valid) {
      this.spawnFloatingText(preview.x, preview.y - 34, 'Blocked — Choose Clear Ground', '#f87171', 0.95);
      return false;
    }

    const prevFoodBank = this.nest ? this.nest.larder.foodBank : 0;
    const prevMaxFood = this.nest ? this.nest.larder.maxFood : NEST_MAX_FOOD;
    const prevReinforce = this.nest ? this.nest.reinforcementLevel : 0;
    const angleToPlayer = Math.atan2(this.player.y - preview.y, this.player.x - preview.x);
    const entranceAngle = Number.isFinite(angleToPlayer) ? angleToPlayer : Math.PI * 0.25;
    const walls: NestWall[] = [];

    if (preview.suitability === 'defense') {
      const wallCount = 18;
      for (let i = 0; i < wallCount; i++) {
        const a = (i / wallCount) * Math.PI * 2;
        let diff = Math.abs(a - entranceAngle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < 0.42) continue;
        walls.push({
          x: preview.x + Math.cos(a) * (preview.radius + 8),
          y: preview.y + Math.sin(a) * (preview.radius + 8),
          radius: 22,
          kind: 'rock',
        });
      }
    }

    // Re-apply wooden reinforcement stakes if relocating a reinforced nest
    if (prevReinforce > 0) {
      this.appendWoodReinforceWalls(walls, preview.x, preview.y, preview.radius, entranceAngle, prevReinforce);
    }

    this.nest = {
      x: preview.x,
      y: preview.y,
      radius: preview.radius,
      suitability: preview.suitability,
      hatchMultiplier: preview.suitability === 'open' ? 2.5 : 1.8,
      reinforcementLevel: prevReinforce,
      entranceAngle,
      mound: { x: preview.x - 42, y: preview.y - 28, radius: 28 },
      larder: {
        x: preview.x - 32,
        y: preview.y + 42,
        radius: 24,
        foodBank: Math.min(prevFoodBank, prevMaxFood),
        maxFood: prevMaxFood,
      },
      vent: { x: preview.x + 42, y: preview.y - 34, radius: 24 },
      walls,
      canopyAlpha: 0.9,
      playerInside: Math.hypot(this.player.x - preview.x, this.player.y - preview.y) <= preview.radius - 6,
      scentAlertOutside: 0,
    };

    this.nestBuildMode = false;
    this.nestPreview = null;
    this.audio.playNestClaim();
    this.emitAcousticRipple(preview.x, preview.y, 260, 58, 'rgba(94, 234, 212, 0.7)');
    this.spawnFloatingText(
      preview.x,
      preview.y - 36,
      `${getNestSuitabilityName(preview.suitability)} Nest Built!`,
      '#5eead4',
      1.18,
      '🪺'
    );
    this.emitHud();
    return true;
  }

  private appendWoodReinforceWalls(
    walls: NestWall[],
    cx: number,
    cy: number,
    radius: number,
    entranceAngle: number,
    level: number
  ): void {
    const stakeCount = 8 + level * 4;
    for (let i = 0; i < stakeCount; i++) {
      const a = (i / stakeCount) * Math.PI * 2 + 0.16;
      let diff = Math.abs(a - entranceAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < 0.44) continue;
      const wx = cx + Math.cos(a) * (radius + 6);
      const wy = cy + Math.sin(a) * (radius + 6);
      const overlaps = walls.some((w) => Math.hypot(w.x - wx, w.y - wy) < 20);
      if (!overlaps) {
        walls.push({ x: wx, y: wy, radius: 15, kind: 'wood' });
      }
    }
  }

  public reinforceNest(): boolean {
    if (this.phase !== 'playing') return false;
    const p = this.player;
    if (!this.nest) {
      this.spawnFloatingText(p.x, p.y - 34, 'Build a Nest First [B]', '#7dd3fc', 0.9);
      return false;
    }
    if (this.nest.reinforcementLevel >= 3) {
      this.spawnFloatingText(p.x, p.y - 34, 'Nest Max Reinforced', '#34d399', 0.9);
      return false;
    }
    if (this.wood < NEST_REINFORCE_WOOD_COST) {
      this.spawnFloatingText(
        p.x,
        p.y - 34,
        `Need ${NEST_REINFORCE_WOOD_COST} Wood (Chop Trees)`,
        '#fde68a',
        0.9
      );
      return false;
    }

    this.wood -= NEST_REINFORCE_WOOD_COST;
    this.nest.reinforcementLevel += 1;
    this.nest.larder.maxFood += 50;
    this.appendWoodReinforceWalls(
      this.nest.walls,
      this.nest.x,
      this.nest.y,
      this.nest.radius,
      this.nest.entranceAngle,
      this.nest.reinforcementLevel
    );
    this.audio.playNestClaim();
    this.emitAcousticRipple(this.nest.x, this.nest.y, 240, 64, 'rgba(253, 230, 138, 0.65)');
    this.spawnFloatingText(
      this.nest.x,
      this.nest.y - 36,
      `Nest Reinforced Lv.${this.nest.reinforcementLevel}!`,
      '#fde68a',
      1.12
    );
    this.emitHud();
    return true;
  }

  public depositToLarder(): boolean {
    if (this.phase !== 'playing') return false;
    const p = this.player;
    if (!this.nest) {
      this.spawnFloatingText(p.x, p.y - 34, 'Build a Nest First [B]', '#7dd3fc', 0.9);
      return false;
    }
    const larder = this.nest.larder;
    if (!this.nest.playerInside) {
      this.spawnFloatingText(p.x, p.y - 34, 'Enter Nest First', '#7dd3fc', 0.9);
      return false;
    }
    if (p.hunger <= 30) {
      this.spawnFloatingText(p.x, p.y - 34, 'Too Hungry to Store', '#fbbf24', 0.9);
      return false;
    }
    if (larder.foodBank >= larder.maxFood) {
      this.spawnFloatingText(p.x, p.y - 34, 'Larder Full', '#34d399', 0.9);
      return false;
    }
    const deposit = Math.min(25, Math.floor(p.hunger - 20), larder.maxFood - larder.foodBank);
    if (deposit <= 0) return false;
    p.hunger -= deposit;
    larder.foodBank += deposit;
    this.audio.playNestClaim();
    this.spawnFloatingText(
      larder.x,
      larder.y - 24,
      `+${deposit} Stored`,
      '#6ee7b7',
      1.05,
      '🍖',
      'heal'
    );
    this.emitHud();
    return true;
  }

  public triggerRoar(): void {
    if (this.phase !== 'playing') return;
    this.performRoar();
  }

  public triggerLeap(): void {
    if (this.phase !== 'playing') return;
    this.tryPerformLeap();
  }

  public layDroneEgg(): void {
    if (this.phase !== 'playing') return;
    this.tryLayBroodEgg('drone');
  }

  private loadAppearance(): CharacterAppearance {
    try {
      const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
      if (!raw) return createDefaultAppearance();
      return sanitizeAppearance(JSON.parse(raw));
    } catch {
      return createDefaultAppearance();
    }
  }

  private saveAppearance(app: CharacterAppearance): void {
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(app));
    } catch {
      // ignore storage failure
    }
  }

  private loadBestiary(): BestiaryMap {
    const base = createInitialBestiaryProgress();
    try {
      const raw = localStorage.getItem(BESTIARY_STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<BestiaryMap>;
      for (const entry of BESTIARY_ENTRIES) {
        const item = parsed[entry.kind];
        if (item && typeof item.discovered === 'boolean') {
          base[entry.kind] = {
            discovered: item.discovered,
            kills: typeof item.kills === 'number' ? item.kills : 0,
            firstSeenAt: typeof item.firstSeenAt === 'number' ? item.firstSeenAt : null,
          };
        }
      }
      return base;
    } catch {
      return base;
    }
  }

  private saveBestiary(map: BestiaryMap): void {
    try {
      localStorage.setItem(BESTIARY_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore storage failure
    }
  }

  private loadBestScore(): number {
    try {
      const raw = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(val: number): void {
    try {
      localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.floor(val)));
    } catch {
      // ignore storage failure
    }
  }

  private initPools(): void {
    this.particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 3,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 1,
      gravity: 0,
      kind: 'circle',
      rot: 0,
      vrot: 0,
    }));

    this.weatherParticles = Array.from({ length: WEATHER_PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      alpha: 0.5,
      life: 0,
      maxLife: 1,
      kind: 'drop',
    }));

    this.floatingTexts = Array.from({ length: FLOAT_TEXT_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: -28,
      text: '',
      color: '#ffffff',
      life: 0,
      maxLife: 0.8,
      scale: 1,
    }));
  }

  public setForcedWeather(weather: WeatherKind | null): void {
    this.forcedWeather = weather;
    if (weather && weather !== 'clear') {
      this.weatherKind = weather;
      this.activeWeatherVisual = weather;
      this.weatherTimer = 999;
      this.weatherIntensity = 0.85;
      this.emitHud();
    }
  }

  public resetWorld(newSeed: number, targetPhase: GamePhase): void {
    this.seed = newSeed;
    this.nextEntityId = 1;
    this.elapsedSec = 0;
    this.score = 0;
    this.biomass = 0;
    this.wood = 0;
    this.evolution = createInitialEvolutionState();
    this.kills = 0;
    this.hatchlingsHatched = 0;
    this.lastDamageSource = 'Jungle Predators';
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.spawnTimer = 3.2;
    this.alertLevel = 0;
    this.hunterSquadCooldown = 18;
    this.bossSpawnTimer = 85;
    this.cameraZoom = 1;
    this.chunks.clear();
    this.activeChunks = [];
    this.nest = null;
    this.nestPreview = null;
    this.nestBuildMode = false;
    this.acousticRipples = [];
    this.enemies = [];
    this.eggs = [];
    this.hatchlings = [];
    this.projectiles = [];
    this.scorchDecals = [];
    this.slashEffects = [];

    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    for (let i = 0; i < this.weatherParticles.length; i++) this.weatherParticles[i].active = false;
    for (let i = 0; i < this.floatingTexts.length; i++) this.floatingTexts[i].active = false;

    if (this.forcedWeather && this.forcedWeather !== 'clear') {
      this.weatherKind = this.forcedWeather;
      this.activeWeatherVisual = this.forcedWeather;
      this.weatherIntensity = 0.85;
      this.weatherTimer = 999;
      this.weatherCooldown = 0;
    } else {
      this.weatherKind = 'clear';
      this.activeWeatherVisual = 'clear';
      this.weatherIntensity = 0;
      this.weatherTimer = 0;
      this.weatherCooldown = 10 + Math.random() * 6;
    }
    this.weatherSpawnTimer = 0;

    this.player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      bodyAngle: 0,
      radius: 21,
      hp: 100,
      maxHp: 100,
      ghostHp: 100,
      hunger: 100,
      maxHunger: 100,
      thermal: 100,
      maxThermal: 100,
      gaitPhase: 0,
      tailPhase: 0,
      hitFlash: 0,
      invulnTimer: 0,
      slashCooldown: 0,
      slashTimer: 0,
      slashDir: 1,
      slashAngle: 0,
      isBreathing: false,
      breathTickTimer: 0,
      eggCooldown: 0,
      roarCooldown: 0,
      squashX: 1,
      squashY: 1,
      hurtShake: 0,
      isLeaping: false,
      leapTimer: 0,
      leapCooldown: 0,
      inNest: false,
      inAltar: false,
      inAcid: false,
      netSlowTimer: 0,
    };

    this.cameraX = 0;
    this.cameraY = 0;
    this.aimWorldX = 140;
    this.aimWorldY = 0;

    this.ensureChunksAround(0, 0);
    // Spawn 2 early scouts patrolling local camps outside spawn ring (no global tracking)
    this.spawnEnemyAtRing(480, 'stalker');
    this.spawnEnemyAtRing(560, 'stalker');

    this.setPhase(targetPhase);
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
  }

  public startNewGame(withNewSeed = false): void {
    this.audio.unlock();
    const nextSeed = withNewSeed ? Math.floor(100000 + Math.random() * 899999) : this.seed;
    this.clearInputState();
    this.resetWorld(nextSeed, 'playing');
  }

  public randomizeSeedOnTitle(): number {
    const nextSeed = Math.floor(100000 + Math.random() * 899999);
    this.resetWorld(nextSeed, this.phase === 'title' ? 'title' : 'playing');
    return nextSeed;
  }

  public setPhase(phase: GamePhase, summary?: RunSummary): void {
    this.phase = phase;
    if (typeof document !== 'undefined') {
      document.body.dataset.state = phase;
    }
    if (phase !== 'playing') {
      this.clearInputState();
    }
    this.callbacks.onPhaseChange(phase, summary);
    this.syncAmbient(0);
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.clearInputState();
      this.setPhase('playing');
    }
  }

  public returnToTitle(): void {
    this.resetWorld(this.seed, 'title');
  }

  public toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.emitHud();
    return muted;
  }

  public getSeed(): number {
    return this.seed;
  }

  public startLoop(): void {
    if (this.rafId !== null || this.paceTimeoutId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const frameStart = performance.now();
      const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);
      if (this.phase === 'paused' || this.modalFrozen) {
        this.rafId = null;
        this.paceTimeoutId = window.setTimeout(() => {
          this.paceTimeoutId = null;
          this.rafId = requestAnimationFrame(tick);
        }, 120);
        return;
      }
      this.update(dt);
      this.render();
      const frameMs = performance.now() - frameStart;
      if (frameMs > 4) {
        this.rafId = null;
        this.paceTimeoutId = window.setTimeout(() => {
          this.paceTimeoutId = null;
          this.rafId = requestAnimationFrame(tick);
        }, 48);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.paceTimeoutId !== null) {
      clearTimeout(this.paceTimeoutId);
      this.paceTimeoutId = null;
    }
    this.detachEvents();
    this.resizeObserver?.disconnect();
    this.audio.dispose();
  }

  private syncAmbient(dt: number): void {
    const biomeId = getBiomeAt(this.player.x, this.player.y, this.seed);
    this.audio.updateAmbient(dt, {
      biomeId,
      weatherKind: this.activeWeatherVisual,
      weatherIntensity: this.weatherIntensity,
      phase: this.phase,
      modalFrozen: this.modalFrozen,
    });
  }

  public clearInputState(): void {
    this.keysHeld.clear();
    this.justPressed.clear();
    this.mouseLeftHeld = false;
    this.mouseRightHeld = false;
    this.mouseLeftBuffered = 0;
    if (this.player) {
      this.player.isBreathing = false;
    }
  }

  private updateCanvasSize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = w;
    this.viewH = h;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const zoom = Math.max(0.8, this.cameraZoom || 1);
    const effW = this.viewW / zoom;
    const effH = this.viewH / zoom;
    return {
      x: this.cameraX - effW * 0.5 + sx / zoom,
      y: this.cameraY - effH * 0.5 + sy / zoom,
    };
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      // Avoid scrolling or triggering focused buttons unexpectedly
      if (this.phase === 'playing') {
        e.preventDefault();
      }
    }

    if (this.modalFrozen) return;
    this.audio.unlock();

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startNewGame(false);
      }
      return;
    }

    if (code === 'Escape' && this.phase === 'playing' && this.nestBuildMode) {
      e.preventDefault();
      this.nestBuildMode = false;
      this.nestPreview = null;
      this.emitHud();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        e.preventDefault();
        this.togglePause();
        return;
      }
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    // R on paused/gameover restarts; R during active gameplay triggers Xenogorgon Roar!
    if (code === 'KeyR' && (this.phase === 'paused' || this.phase === 'gameover')) {
      e.preventDefault();
      this.startNewGame(false);
      return;
    }
    if (code === 'KeyR' && e.shiftKey && this.phase === 'playing') {
      e.preventDefault();
      this.startNewGame(false);
      return;
    }

    if (this.phase !== 'playing') return;

    if (!this.keysHeld.has(code)) {
      this.justPressed.add(code);
    }
    this.keysHeld.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent) => {
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this.hasPointerMoved = true;
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.aimWorldX = world.x;
    this.aimWorldY = world.y;
  };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    this.pointerClientX = e.clientX;
    this.pointerClientY = e.clientY;
    this.hasPointerMoved = true;
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.aimWorldX = world.x;
    this.aimWorldY = world.y;

    if (this.phase !== 'playing') return;

    if (this.nestBuildMode) {
      if (e.button === 0) {
        this.confirmNestPlacement();
      } else if (e.button === 2) {
        this.nestBuildMode = false;
        this.nestPreview = null;
        this.emitHud();
      }
      return;
    }

    if (e.button === 0) {
      this.mouseLeftHeld = true;
      this.mouseLeftBuffered = 0.12;
    } else if (e.button === 2) {
      this.mouseRightHeld = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 0) this.mouseLeftHeld = false;
    if (e.button === 2) this.mouseRightHeld = false;
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onWindowBlur = () => {
    this.clearInputState();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.clearInputState();
    }
  };

  private attachEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);

    this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
    this.resizeObserver.observe(this.canvas);
  }

  private detachEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }

  private ensureChunksAround(wx: number, wy: number): void {
    const pcx = Math.floor(wx / CHUNK_SIZE);
    const pcy = Math.floor(wy / CHUNK_SIZE);
    const active: WorldChunk[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = pcx + dx;
        const cy = pcy + dy;
        const key = `${cx},${cy}`;
        let chunk = this.chunks.get(key);
        if (!chunk) {
          chunk = generateChunk(cx, cy, this.seed, () => this.nextEntityId++);
          this.chunks.set(key, chunk);
        }
        active.push(chunk);
      }
    }
    this.activeChunks = active;
  }

  private update(dt: number): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    if (this.phase === 'title') {
      // Gentle living jungle camera drift around the resting Matriarch
      this.cameraX = Math.sin(this.time * 0.22) * 55 - 40;
      this.cameraY = Math.cos(this.time * 0.17) * 32;
      this.player.tailPhase += dt * 2.4;
      this.player.angle = Math.sin(this.time * 0.6) * 0.25 - 0.15;
      this.player.bodyAngle = lerpAngle(this.player.bodyAngle, this.player.angle, dt * 2);
      this.spawnAmbientLeaf(dt);
      this.updateParticles(dt);
      this.syncAmbient(dt);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      // Keep floating particles/shake fading cleanly on gameover
      if (this.phase === 'gameover') {
        this.updateParticles(dt);
        this.updateFloatingTexts(dt);
      }
      this.justPressed.clear();
      return;
    }

    // Real-dt visual feedback updates (continue during hitstop)
    this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
    this.player.ghostHp = lerp(this.player.ghostHp, this.player.hp, Math.min(1, dt * 3.5));
    this.player.squashX = lerp(this.player.squashX, 1, Math.min(1, dt * 12));
    this.player.squashY = lerp(this.player.squashY, 1, Math.min(1, dt * 12));

    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        if (prop.hitFlash > 0) prop.hitFlash = Math.max(0, prop.hitFlash - dt);
      }
    }
    for (const en of this.enemies) {
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.justPressed.clear();
      return;
    }

    this.elapsedSec += dt;
    this.updateAcousticRipples(dt);
    this.updateProps(dt);
    this.updateNest(dt);
    this.updatePlayer(dt);
    this.ensureChunksAround(this.player.x, this.player.y);
    this.updateEggsAndHatchlings(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateScorchDecals(dt);
    this.updateSlashEffects(dt);
    this.updatePickups(dt);
    this.updateWeather(dt);
    this.syncAmbient(dt);
    this.spawnAmbientLeaf(dt);
    this.manageEnemySpawning(dt);

    // Smooth camera follow & Nest focus zoom
    const targetCamX = this.player.x + Math.cos(this.player.angle) * 32;
    const targetCamY = this.player.y + Math.sin(this.player.angle) * 32;
    this.cameraX = lerp(this.cameraX, targetCamX, Math.min(1, dt * 8));
    this.cameraY = lerp(this.cameraY, targetCamY, Math.min(1, dt * 8));
    const targetZoom = this.nest?.playerInside ? 1.12 : 1.0;
    this.cameraZoom = lerp(this.cameraZoom, targetZoom, Math.min(1, dt * 4.5));

    if (this.hasPointerMoved) {
      const w = this.screenToWorld(this.pointerClientX, this.pointerClientY);
      this.aimWorldX = w.x;
      this.aimWorldY = w.y;
    }

    // Check Game Over
    if (this.player.hp <= 0) {
      this.triggerGameOver();
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.14) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }

    this.justPressed.clear();
  }

  private emitAcousticRipple(
    x: number,
    y: number,
    maxRadius: number,
    loudness: number,
    color: string,
    isRoar = false,
    dirAngle?: number
  ): void {
    if (this.acousticRipples.length >= 28) {
      this.acousticRipples.shift();
    }
    this.acousticRipples.push({
      id: this.nextEntityId++,
      x,
      y,
      radius: 8,
      maxRadius,
      loudness,
      life: isRoar ? 0.85 : 0.65,
      maxLife: isRoar ? 0.85 : 0.65,
      color,
      isRoar,
      dirAngle,
    });
  }

  private updateAcousticRipples(dt: number): void {
    for (let i = this.acousticRipples.length - 1; i >= 0; i--) {
      const rp = this.acousticRipples[i];
      rp.life -= dt;
      if (rp.life <= 0) {
        this.acousticRipples.splice(i, 1);
        continue;
      }
      const prog = 1 - rp.life / rp.maxLife;
      rp.radius = 8 + (rp.maxRadius - 8) * prog;
    }
  }

  private updateNestPreview(): void {
    const p = this.player;
    let tx = p.x + Math.cos(p.angle) * 115;
    let ty = p.y + Math.sin(p.angle) * 115;
    if (this.hasPointerMoved) {
      const dx = this.aimWorldX - p.x;
      const dy = this.aimWorldY - p.y;
      const d = Math.hypot(dx, dy);
      if (d > NEST_BUILD_REACH && d > 0.001) {
        tx = p.x + (dx / d) * NEST_BUILD_REACH;
        ty = p.y + (dy / d) * NEST_BUILD_REACH;
      } else {
        tx = this.aimWorldX;
        ty = this.aimWorldY;
      }
    }
    const props = this.activeChunks.flatMap((c) => c.props);
    this.nestPreview = evaluateNestSite(tx, ty, props, true);
  }

  private updateProps(dt: number): void {
    for (const chunk of this.activeChunks) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (prop.shakeTimer && prop.shakeTimer > 0) {
          prop.shakeTimer = Math.max(0, prop.shakeTimer - dt);
        }
        if (prop.kind === 'tree' && !prop.isStump && prop.burningTimer && prop.burningTimer > 0) {
          prop.burningTimer = Math.max(0, prop.burningTimer - dt);
          prop.burnTickTimer = (prop.burnTickTimer ?? 0.35) - dt;

          if (Math.random() < dt * 10) {
            const a = Math.random() * Math.PI * 2;
            const rr = prop.radius * (0.4 + Math.random() * 0.9);
            this.spawnParticle({
              x: prop.x + Math.cos(a) * rr,
              y: prop.y + Math.sin(a) * rr,
              z: 18 + Math.random() * 22,
              vx: (Math.random() - 0.5) * 28,
              vy: -18 - Math.random() * 24,
              vz: 36,
              size: 4 + Math.random() * 4,
              color: Math.random() < 0.45 ? '#fb923c' : '#fde047',
              alpha: 0.85,
              maxLife: 0.42,
              gravity: -20,
              kind: 'circle',
            });
          }

          if (prop.burnTickTimer <= 0) {
            prop.burnTickTimer = 0.5;
            for (const en of this.enemies) {
              if (en.aiState === 'ko') continue;
              if (Math.hypot(en.x - prop.x, en.y - prop.y) <= prop.radius + 75 + en.radius) {
                const ka = Math.atan2(en.y - prop.y, en.x - prop.x);
                this.damageEnemy(en, 8, ka, 25, true, 'thermal');
              }
            }
            this.damageProp(chunk, i, 8, true);
          }
        }
      }
    }
  }

  private updateNest(dt: number): void {
    if (this.nestBuildMode) {
      this.updateNestPreview();
    } else {
      this.nestPreview = null;
    }

    const p = this.player;
    const n = this.nest;
    if (!n) {
      p.inNest = false;
      return;
    }

    const dist = Math.hypot(p.x - n.x, p.y - n.y);
    const inside = dist <= n.radius - 6;
    n.playerInside = inside;
    p.inNest = inside;
    n.scentAlertOutside = Math.max(0, n.scentAlertOutside - dt);

    // Stealth nest canopy fades cleanly when inside
    const targetAlpha = inside ? 0.14 : 0.9;
    n.canopyAlpha = lerp(n.canopyAlpha, targetAlpha, Math.min(1, dt * 6));

    if (inside) {
      this.alertLevel = Math.max(0, this.alertLevel - dt * 2.5);
      const nearVent = Math.hypot(p.x - n.vent.x, p.y - n.vent.y) <= n.vent.radius + 45;
      const ventBonus = nearVent ? 38 : 20;
      p.thermal = clamp(p.thermal + ventBonus * dt, 0, p.maxThermal);
      if (nearVent && p.hp < p.maxHp) {
        this.ventHealTick += dt;
        if (this.ventHealTick >= 0.5) {
          this.ventHealTick = 0;
          p.hp = clamp(p.hp + 2, 0, p.maxHp);
        }
      }
    } else if (p.hunger < p.maxHunger * 0.15 && n.larder.foodBank >= 1) {
      const drawn = Math.min(25, n.larder.foodBank);
      n.larder.foodBank -= drawn;
      p.hunger = clamp(p.hunger + drawn, 0, p.maxHunger);
      this.audio.playEat();
      this.spawnFloatingText(
        p.x,
        p.y - 36,
        `+${Math.round(drawn)} Larder Ration`,
        '#6ee7b7',
        1.05,
        '🍖',
        'heal'
      );
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.slashCooldown = Math.max(0, p.slashCooldown - dt);
    p.slashTimer = Math.max(0, p.slashTimer - dt);
    p.eggCooldown = Math.max(0, p.eggCooldown - dt);
    p.roarCooldown = Math.max(0, p.roarCooldown - dt);
    p.leapCooldown = Math.max(0, p.leapCooldown - dt);
    p.netSlowTimer = Math.max(0, p.netSlowTimer - dt);
    this.mouseLeftBuffered = Math.max(0, this.mouseLeftBuffered - dt);

    // Check landmark zones around player (Ancient Altar & Acid Pool)
    p.inAltar = false;
    p.inAcid = false;
    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        if (prop.kind === 'altar' && Math.hypot(p.x - prop.x, p.y - prop.y) <= prop.radius + 78) {
          p.inAltar = true;
        } else if (
          prop.kind === 'acid_pool' &&
          Math.hypot(p.x - prop.x, p.y - prop.y) <= prop.radius + 10
        ) {
          p.inAcid = true;
        }
      }
    }

    if (p.inAcid && p.hp < p.maxHp) {
      this.acidHealTick += dt;
      if (this.acidHealTick >= 0.45) {
        this.acidHealTick = 0;
        p.hp = clamp(p.hp + 2.5, 0, p.maxHp);
      }
    }

    // Active Glacier Leap movement
    if (p.isLeaping) {
      p.leapTimer -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.gaitPhase += dt * 12;
      if (p.leapTimer <= 0) {
        p.isLeaping = false;
        this.finishGlacierLeap(matStats);
      }
      return;
    }

    // Movement input
    let ix = 0;
    let iy = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) iy -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) iy += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) ix -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) ix += 1;

    const isMoving = ix !== 0 || iy !== 0;
    if (isMoving) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }

    const weatherMods = getWeatherModifiers(this.activeWeatherVisual, this.weatherIntensity);
    const baseSpeed = (p.isBreathing ? 215 : 275) * matStats.moveSpeedMultiplier;
    const netFactor = p.netSlowTimer > 0 ? 0.52 : 1.0;
    const moveSpeed = baseSpeed * weatherMods.moveSpeedMultiplier * netFactor;
    p.vx = lerp(p.vx, ix * moveSpeed, Math.min(1, dt * 14));
    p.vy = lerp(p.vy, iy * moveSpeed, Math.min(1, dt * 14));

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Obstacle & Sanctuary ridge wall collision resolution
    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        if (!prop.solid) continue;
        const res = resolveCircleObstaclePush(p.x, p.y, p.radius, prop.x, prop.y, prop.radius);
        if (res.collided) {
          p.x = res.x;
          p.y = res.y;
        }
      }
    }
    if (this.nest) {
      for (const w of this.nest.walls) {
        const res = resolveCircleObstaclePush(p.x, p.y, p.radius, w.x, w.y, w.radius);
        if (res.collided) {
          p.x = res.x;
          p.y = res.y;
        }
      }
    }

    const speed = Math.hypot(p.vx, p.vy);
    p.gaitPhase += (speed * dt) / 14;
    p.tailPhase += dt * (2.6 + speed * 0.018);

    // Emit subtle footstep acoustic ripples unless Stalker-Arachnid silent movement is unlocked
    if (speed > 80 && !matStats.silentMovement) {
      this.stepRippleTimer -= dt;
      if (this.stepRippleTimer <= 0) {
        this.stepRippleTimer = 0.42;
        this.emitAcousticRipple(p.x, p.y, 125 * matStats.noiseMultiplier, 32, 'rgba(148, 163, 184, 0.55)');
      }
    }

    // Smooth body turn & head aim
    if (isMoving) {
      const moveAngle = Math.atan2(iy, ix);
      p.bodyAngle = lerpAngle(p.bodyAngle, moveAngle, Math.min(1, dt * 10));
      if (!this.hasPointerMoved) {
        this.aimWorldX = p.x + Math.cos(moveAngle) * 140;
        this.aimWorldY = p.y + Math.sin(moveAngle) * 140;
      }
    }
    const aimAngle = Math.atan2(this.aimWorldY - p.y, this.aimWorldX - p.x);
    p.angle = lerpAngle(p.angle, aimAngle, Math.min(1, dt * 18));

    // Thermal Breath intent (suppressed while placing nest)
    const wantBreath =
      !this.nestBuildMode &&
      (this.mouseRightHeld || this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'));
    const canStartBreath = p.thermal > 8;
    p.isBreathing = wantBreath && (p.isBreathing ? p.thermal > 0.5 : canStartBreath);

    // Survival metabolism step
    const prevHp = p.hp;
    const surv = stepSurvivalResources({
      hp: p.hp,
      maxHp: p.maxHp,
      hunger: p.hunger,
      maxHunger: p.maxHunger,
      thermal: p.thermal,
      maxThermal: p.maxThermal,
      isMoving: speed > 25,
      isBreathing: p.isBreathing,
      dt,
    });
    p.hp = surv.hp;
    p.hunger = surv.hunger;
    p.thermal = surv.thermal;
    p.isBreathing = surv.isBreathing;
    if (!p.isBreathing && p.inAltar) {
      p.thermal = clamp(p.thermal + 22 * dt, 0, p.maxThermal);
    }
    if (surv.starving && p.hp < prevHp) {
      this.lastDamageSource = 'Starvation';
    }

    // B = Toggle Nest Scouting Preview / Confirm Placement; Enter confirms when active
    if (this.justPressed.has('KeyB')) {
      if (this.nestBuildMode) {
        this.confirmNestPlacement();
      } else {
        this.toggleNestBuildMode();
      }
    } else if (this.justPressed.has('Enter') && this.nestBuildMode) {
      this.confirmNestPlacement();
    }

    // Glacier Leap (Q, or Space while moving & Leap ready)
    if (this.justPressed.has('KeyQ')) {
      this.tryPerformLeap();
    } else if (
      this.justPressed.has('Space') &&
      matStats.leapUnlocked &&
      p.leapCooldown <= 0 &&
      isMoving
    ) {
      this.tryPerformLeap();
    } else if (this.justPressed.has('Space') && !this.nestBuildMode) {
      this.mouseLeftBuffered = 0.12;
    }

    // Claw / Bite Melee Slash (Left click or Space)
    if (!this.nestBuildMode && (this.mouseLeftBuffered > 0 || this.mouseLeftHeld) && p.slashCooldown <= 0) {
      this.mouseLeftBuffered = 0;
      this.performMeleeSlash();
    }

    // Thermal Breath cone damage & scorch trail
    if (p.isBreathing) {
      this.audio.playThermalPulse(this.time);
      this.emitThermalParticles(dt);
      p.breathTickTimer += dt;
      if (p.breathTickTimer >= 0.11) {
        p.breathTickTimer = 0;
        this.applyThermalBreathTick();
      }
      if (this.nest && Math.hypot(p.x - this.nest.x, p.y - this.nest.y) < this.nest.radius + 95) {
        this.nest.scentAlertOutside = 10;
      }
    }

    // E = Standard Brood Egg, F = Eyeless Acoustic Drone Egg
    if (this.justPressed.has('KeyE')) {
      this.tryLayBroodEgg('standard');
    } else if (this.justPressed.has('KeyF')) {
      this.tryLayBroodEgg('drone');
    }

    // R = Xenogorgon Acoustic Roar
    if (this.justPressed.has('KeyR')) {
      this.performRoar();
    }

    // N = Deposit food to Nest Larder, H = Reinforce Nest with Wood
    if (this.justPressed.has('KeyN')) {
      this.depositToLarder();
    }
    if (this.justPressed.has('KeyH')) {
      this.reinforceNest();
    }
  }

  private tryPerformLeap(): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    if (!matStats.leapUnlocked || p.leapCooldown > 0 || p.isLeaping) return;

    p.isLeaping = true;
    p.leapTimer = LEAP_DURATION;
    p.leapCooldown = LEAP_COOLDOWN;
    p.invulnTimer = Math.max(p.invulnTimer, LEAP_DURATION + 0.12);
    const leapAngle = p.angle;
    const spd = LEAP_DISTANCE / LEAP_DURATION;
    p.vx = Math.cos(leapAngle) * spd;
    p.vy = Math.sin(leapAngle) * spd;
    p.bodyAngle = leapAngle;
    p.squashX = 1.24;
    p.squashY = 0.82;
    this.audio.playLeap();
  }

  private finishGlacierLeap(matStats: ReturnType<typeof computeMatriarchStats>): void {
    const p = this.player;
    p.vx *= 0.3;
    p.vy *= 0.3;
    p.squashX = 0.86;
    p.squashY = 1.2;
    this.audio.playPounceLand();
    this.trauma = Math.min(1, this.trauma + 0.38);
    this.emitAcousticRipple(p.x, p.y, 340, 82, 'rgba(103, 232, 249, 0.85)');

    this.spawnParticle({
      x: p.x,
      y: p.y,
      z: 2,
      vx: 0,
      vy: 0,
      vz: 0,
      size: LEAP_AOE_RADIUS * 0.85,
      color: '#67e8f9',
      alpha: 0.9,
      maxLife: 0.35,
      gravity: 0,
      kind: 'ring',
    });

    const pounceDmg = Math.round(28 * matStats.leapDamageMultiplier);
    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (Math.hypot(en.x - p.x, en.y - p.y) <= LEAP_AOE_RADIUS + en.radius) {
        en.stunTimer = Math.max(en.stunTimer, matStats.leapStunSec);
        const ka = Math.atan2(en.y - p.y, en.x - p.x);
        this.damageEnemy(en, pounceDmg, ka, 280, false, 'pounce');
      }
    }
  }

  private performRoar(): void {
    const p = this.player;
    if (p.roarCooldown > 0) return;
    p.roarCooldown = ROAR_COOLDOWN;
    p.squashX = 1.18;
    p.squashY = 0.86;
    this.trauma = Math.min(1, this.trauma + 0.22);
    this.audio.playRoar();

    this.emitAcousticRipple(p.x, p.y, 560, 100, '#38bdf8', true, p.angle);
    this.spawnFloatingText(p.x, p.y - 42, 'ROAR!', '#38bdf8', 1.25, '🔊', 'alert');

    const summonX = p.x + Math.cos(p.angle) * 230;
    const summonY = p.y + Math.sin(p.angle) * 230;

    // Summon all nearby Eyeless Acoustic Drones to swarm the roared direction
    for (const h of this.hatchlings) {
      if (h.variant !== 'drone') continue;
      if (Math.hypot(h.x - p.x, h.y - p.y) <= 680) {
        h.soundTargetX = summonX;
        h.soundTargetY = summonY;
        h.soundTargetTimer = 5.5;
      }
    }

    // Startle nearby enemies in roar cone
    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (isTargetInCone(p.x, p.y, p.angle, 210, 0.72, en.x, en.y, en.radius)) {
        en.stunTimer = Math.max(en.stunTimer, 0.65);
        en.vx += Math.cos(p.angle) * 140;
        en.vy += Math.sin(p.angle) * 140;
      }
    }
    this.emitHud();
  }

  private performMeleeSlash(): void {
    const p = this.player;
    p.slashCooldown = SLASH_COOLDOWN;
    p.slashTimer = 0.18;
    p.slashDir = p.slashDir === 1 ? -1 : 1;
    p.slashAngle = p.angle;
    p.squashX = 1.15;
    p.squashY = 0.88;

    // Slight forward lunge
    p.vx += Math.cos(p.angle) * 140;
    p.vy += Math.sin(p.angle) * 140;

    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const slashRange = matStats.slashRangeTotal;

    this.slashEffects.push({
      x: p.x + Math.cos(p.angle) * 24,
      y: p.y + Math.sin(p.angle) * 24,
      angle: p.angle,
      radius: slashRange,
      life: 0.16,
      maxLife: 0.16,
      flip: p.slashDir,
    });

    this.audio.playSlash();
    if (!matStats.silentMovement) {
      this.emitAcousticRipple(p.x, p.y, 240 * matStats.noiseMultiplier, 68, 'rgba(103, 232, 249, 0.6)');
    }

    let hitAny = false;
    let heavyHit = false;

    // Check enemies in melee arc
    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (
        isTargetInCone(
          p.x,
          p.y,
          p.angle,
          slashRange,
          SLASH_ARC_RAD * 0.5,
          en.x,
          en.y,
          en.radius
        )
      ) {
        const dmg = Math.round((32 + matStats.slashDamageBonus) * (1 - en.armor * 0.55));
        this.damageEnemy(en, dmg, p.angle, 320, false, 'claw');
        hitAny = true;
        if (en.hp <= 0) heavyHit = true;
      }
    }

    // Check destructible props in melee arc
    for (const chunk of this.activeChunks) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (!prop.destructible) continue;
        if (
          isTargetInCone(
            p.x,
            p.y,
            p.angle,
            slashRange,
            SLASH_ARC_RAD * 0.5,
            prop.x,
            prop.y,
            prop.radius
          )
        ) {
          const woodDmg = matStats.instantWoodDestruction
            ? prop.hp + 10
            : 24 + Math.round(matStats.slashDamageBonus * 0.5);
          this.damageProp(chunk, i, woodDmg);
          hitAny = true;
        }
      }
    }

    if (hitAny) {
      this.hitstopTimer = heavyHit ? 0.065 : 0.036;
      this.trauma = Math.min(1, this.trauma + (heavyHit ? 0.45 : 0.24));
    }
  }

  private emitThermalParticles(dt: number): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const halfAngle = THERMAL_HALF_ANGLE * matStats.thermalConeMultiplier;
    const count = Math.min(2, Math.max(1, Math.round(dt * 65)));
    const ox = p.x + Math.cos(p.angle) * 28;
    const oy = p.y + Math.sin(p.angle) * 28;
    for (let i = 0; i < count; i++) {
      const a = p.angle + (Math.random() * 2 - 1) * halfAngle * 0.9;
      const spd = 290 + Math.random() * 210;
      const isAcid = Math.random() < 0.38;
      this.spawnParticle({
        x: ox,
        y: oy,
        z: 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 15 + Math.random() * 25,
        size: 4 + Math.random() * 5,
        color: isAcid ? '#a3e635' : Math.random() < 0.5 ? '#fb923c' : '#fde047',
        alpha: 0.9,
        maxLife: 0.34 + Math.random() * 0.18,
        gravity: 30,
        kind: 'circle',
      });
    }
  }

  private applyThermalBreathTick(): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const range = matStats.thermalRangeTotal;
    const halfAngle = THERMAL_HALF_ANGLE * matStats.thermalConeMultiplier;
    const ox = p.x + Math.cos(p.angle) * 20;
    const oy = p.y + Math.sin(p.angle) * 20;

    if (Math.random() < 0.35) {
      this.emitAcousticRipple(ox, oy, 220, 52, 'rgba(251, 146, 60, 0.55)');
    }

    // Leave glowing scorch/acid puddle along cone
    if (this.scorchDecals.length < 40 && Math.random() < Math.max(0.55, matStats.puddleChance)) {
      const dist = 95 + Math.random() * (range * 0.55);
      const a = p.angle + (Math.random() - 0.5) * halfAngle;
      this.scorchDecals.push({
        id: this.nextEntityId++,
        x: ox + Math.cos(a) * dist,
        y: oy + Math.sin(a) * dist,
        radius: 26 + Math.random() * 14 + (p.inAcid ? 8 : 0),
        life: 3.4,
        maxLife: 3.4,
        tickTimer: 0.15,
        kind: p.inAcid ? 'acid' : 'thermal',
      });
    }

    const thermalTickDmg = Math.round(9 * matStats.thermalDamageMultiplier * (p.inAcid ? 1.25 : 1));
    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (isTargetInCone(ox, oy, p.angle, range, halfAngle, en.x, en.y, en.radius)) {
        en.armor = Math.max(0, en.armor - 0.12);
        en.burnTimer = 2.6;
        this.damageEnemy(en, thermalTickDmg, p.angle, 65, true, 'thermal');
      }
    }

    for (const chunk of this.activeChunks) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (!prop.destructible) continue;
        if (isTargetInCone(ox, oy, p.angle, range, halfAngle, prop.x, prop.y, prop.radius)) {
          if (prop.kind === 'tree' && !prop.isStump) {
            prop.burningTimer = 5.0;
            if (prop.burnTickTimer === undefined || prop.burnTickTimer <= 0) {
              prop.burnTickTimer = 0.35;
            }
          }
          const woodDmg = matStats.instantWoodDestruction ? prop.hp + 10 : 9;
          this.damageProp(chunk, i, woodDmg, true);
        }
      }
    }
  }

  private tryLayBroodEgg(mode: 'standard' | 'drone'): void {
    const p = this.player;
    const broodStats = computeBroodStats(this.evolution);
    const cost = mode === 'drone' ? DRONE_EGG_HUNGER_COST : EGG_HUNGER_COST;
    if (
      !canLayBroodEgg(
        p.hunger,
        this.eggs.length,
        this.hatchlings.length,
        p.eggCooldown,
        broodStats.maxBrood,
        cost
      )
    ) {
      if (this.eggs.length + this.hatchlings.length >= broodStats.maxBrood) {
        this.spawnFloatingText(p.x, p.y - 34, 'Brood Full', '#7dd3fc', 0.9);
      } else if (p.hunger < cost + 4) {
        this.spawnFloatingText(p.x, p.y - 34, 'Need Hunger', '#fbbf24', 0.9);
      }
      return;
    }

    p.hunger = clamp(p.hunger - cost, 0, p.maxHunger);
    p.eggCooldown = 0.65;
    p.squashX = 0.86;
    p.squashY = 1.18;

    const eggCountToLay = mode === 'drone' && broodStats.doubleDroneEggs ? 2 : 1;
    for (let k = 0; k < eggCountToLay; k++) {
      if (k > 0 && this.eggs.length + this.hatchlings.length >= broodStats.maxBrood) break;
      const spread = k === 0 ? 0 : 26;
      const ex = p.x - Math.cos(p.bodyAngle) * 28 + Math.cos(p.bodyAngle + 1.57) * spread;
      const ey = p.y - Math.sin(p.bodyAngle) * 28 + Math.sin(p.bodyAngle + 1.57) * spread;
      const variant: BroodEgg['variant'] =
        mode === 'drone'
          ? 'drone'
          : broodStats.hasSpitters && Math.random() < 0.45
            ? 'spitter'
            : 'skirmisher';

      this.eggs.push({
        id: this.nextEntityId++,
        x: ex,
        y: ey,
        radius: 13,
        age: 0,
        hatchTime: broodStats.eggHatchTime,
        pulsePhase: Math.random() * Math.PI * 2,
        variant,
      });

      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 65;
        this.spawnParticle({
          x: ex,
          y: ey,
          z: 6,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 40,
          size: 3.5,
          color: variant === 'drone' ? '#cffafe' : '#67e8f9',
          alpha: 0.9,
          maxLife: 0.4,
          gravity: 110,
          kind: 'circle',
        });
      }
    }

    this.audio.playEggLay();
    this.emitHud();
  }

  private updateEggsAndHatchlings(dt: number): void {
    const broodStats = computeBroodStats(this.evolution);
    const n = this.nest;

    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const egg = this.eggs[i];
      const inNest = n ? Math.hypot(egg.x - n.x, egg.y - n.y) <= n.radius : false;
      egg.age += dt * (inNest && n ? n.hatchMultiplier : 1.0);
      if (egg.age >= egg.hatchTime) {
        this.eggs.splice(i, 1);
        this.hatchlingsHatched += 1;
        const variant: Hatchling['variant'] = egg.variant ?? 'skirmisher';
        this.hatchlings.push({
          id: this.nextEntityId++,
          x: egg.x,
          y: egg.y,
          vx: 0,
          vy: 0,
          angle: Math.random() * Math.PI * 2,
          radius: 11 + this.evolution.broodDps * 0.9,
          hp: broodStats.maxHp,
          maxHp: broodStats.maxHp,
          gaitPhase: 0,
          attackCooldown: 0,
          biteAnim: 0,
          hitFlash: 0,
          life: broodStats.lifeSec,
          maxLife: broodStats.lifeSec,
          variant,
          spitCooldown: 0,
          matured: variant !== 'drone',
          matureAge: 0,
          soundTargetX: null,
          soundTargetY: null,
          soundTargetTimer: 0,
        });
        this.audio.playHatch();
        this.spawnFloatingText(
          egg.x,
          egg.y - 22,
          variant === 'drone' ? 'Drone Hatched!' : variant === 'spitter' ? 'Spitter Hatched!' : 'Hatched!',
          variant === 'drone' ? '#cffafe' : '#67e8f9',
          1.0
        );
        this.spawnParticle({
          x: egg.x,
          y: egg.y,
          z: 2,
          vx: 0,
          vy: 0,
          vz: 0,
          size: 26,
          color: '#67e8f9',
          alpha: 0.9,
          maxLife: 0.35,
          gravity: 0,
          kind: 'ring',
        });
        for (let k = 0; k < 12; k++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 70 + Math.random() * 110;
          this.spawnParticle({
            x: egg.x,
            y: egg.y,
            z: 8,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            vz: 80 + Math.random() * 60,
            size: 4,
            color: k % 2 === 0 ? '#a5f3fc' : '#a3e635',
            alpha: 1,
            maxLife: 0.45,
            gravity: 210,
            kind: 'splinter',
          });
        }
        this.emitHud();
      }
    }

    // Update Hatchlings & Eyeless Acoustic Drones AI
    for (let i = this.hatchlings.length - 1; i >= 0; i--) {
      const h = this.hatchlings[i];
      h.life -= dt;
      h.attackCooldown = Math.max(0, h.attackCooldown - dt);
      h.spitCooldown = Math.max(0, h.spitCooldown - dt);
      h.hitFlash = Math.max(0, h.hitFlash - dt);
      h.soundTargetTimer = Math.max(0, h.soundTargetTimer - dt);

      // Heal inside Player Nest
      if (n && Math.hypot(h.x - n.x, h.y - n.y) <= n.radius) {
        h.hp = clamp(h.hp + 8 * dt, 0, h.maxHp);
      }

      // Eyeless Drone maturation after 4.0s
      if (h.variant === 'drone' && !h.matured) {
        h.matureAge += dt;
        if (h.matureAge >= 4.0) {
          h.matured = true;
          h.maxHp = Math.round(h.maxHp * 1.25);
          h.hp = h.maxHp;
          this.spawnFloatingText(h.x, h.y - 20, 'Drone Matured!', '#a5f3fc', 0.95);
        }
      }

      if (h.hp <= 0 || h.life <= 0) {
        this.hatchlings.splice(i, 1);
        this.emitHud();
        continue;
      }

      let tx = this.player.x + Math.cos(h.id * 1.9 + this.time) * 58;
      let ty = this.player.y + Math.sin(h.id * 1.9 + this.time) * 58;
      let speed = broodStats.followSpeed;
      let targetEnemy: Enemy | null = null;

      if (h.variant === 'drone') {
        // Eyeless Acoustic Hunter Drone: hunts purely by AcousticRipples & close-range vibrations
        if (h.matured) {
          let bestRipple: AcousticRipple | null = null;
          let bestLoudness = 0;
          for (const rp of this.acousticRipples) {
            const dRp = Math.hypot(rp.x - h.x, rp.y - h.y);
            if (dRp <= 540 && (rp.isRoar ? rp.loudness + 40 : rp.loudness) > bestLoudness) {
              bestLoudness = rp.isRoar ? rp.loudness + 40 : rp.loudness;
              bestRipple = rp;
            }
          }
          if (bestRipple && bestRipple.isRoar && bestRipple.dirAngle !== undefined) {
            h.soundTargetX = bestRipple.x + Math.cos(bestRipple.dirAngle) * 210;
            h.soundTargetY = bestRipple.y + Math.sin(bestRipple.dirAngle) * 210;
            h.soundTargetTimer = 4.5;
          } else if (bestRipple && h.soundTargetTimer <= 0.5) {
            h.soundTargetX = bestRipple.x;
            h.soundTargetY = bestRipple.y;
            h.soundTargetTimer = 2.6;
          }

          // Close-range acoustic vibration detection of active enemies near sound target or drone
          let bestD2 = 190 * 190;
          for (const en of this.enemies) {
            if (en.aiState === 'ko') continue;
            const d2 = (en.x - h.x) ** 2 + (en.y - h.y) ** 2;
            if (d2 < bestD2) {
              bestD2 = d2;
              targetEnemy = en;
            }
          }

          if (targetEnemy) {
            tx = targetEnemy.x;
            ty = targetEnemy.y;
            speed = broodStats.chaseSpeed * 1.12;
          } else if (h.soundTargetTimer > 0 && h.soundTargetX !== null && h.soundTargetY !== null) {
            tx = h.soundTargetX;
            ty = h.soundTargetY;
            speed = broodStats.chaseSpeed * 1.05;
          }
        }
      } else {
        // Standard Skirmisher & Mini Spitter AI
        let bestDist = 420 * 420;
        for (const en of this.enemies) {
          if (en.aiState === 'ko') continue;
          const d2 = (en.x - h.x) ** 2 + (en.y - h.y) ** 2;
          if (d2 < bestDist) {
            bestDist = d2;
            targetEnemy = en;
          }
        }
        if (targetEnemy) {
          tx = targetEnemy.x;
          ty = targetEnemy.y;
          speed = broodStats.chaseSpeed;
        }
      }

      const dx = tx - h.x;
      const dy = ty - h.y;
      const d = Math.hypot(dx, dy);

      // Spitter ranged projectile
      if (h.variant === 'spitter' && targetEnemy && d <= 260 && d >= 95 && h.spitCooldown <= 0) {
        h.spitCooldown = 1.25;
        const shotA = Math.atan2(targetEnemy.y - h.y, targetEnemy.x - h.x);
        this.projectiles.push({
          id: this.nextEntityId++,
          x: h.x + Math.cos(shotA) * 10,
          y: h.y + Math.sin(shotA) * 10,
          vx: Math.cos(shotA) * 350,
          vy: Math.sin(shotA) * 350,
          radius: 5.5,
          damage: Math.round(broodStats.damage * 0.85),
          life: 1.1,
          maxLife: 1.1,
          kind: 'hatchling_acid',
          fromEnemy: false,
        });
      }

      if (d > (h.variant === 'spitter' && targetEnemy ? 140 : 14)) {
        h.vx = lerp(h.vx, (dx / d) * speed, Math.min(1, dt * 10));
        h.vy = lerp(h.vy, (dy / d) * speed, Math.min(1, dt * 10));
        h.angle = lerpAngle(h.angle, Math.atan2(dy, dx), Math.min(1, dt * 14));
      } else {
        h.vx *= 0.85;
        h.vy *= 0.85;
      }

      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.gaitPhase += (Math.hypot(h.vx, h.vy) * dt) / 9;

      // Collide hatchlings/drones with nest perimeter walls (can traverse burrow mouth freely)
      if (n) {
        for (const w of n.walls) {
          const res = resolveCircleObstaclePush(h.x, h.y, h.radius, w.x, w.y, w.radius);
          if (res.collided) {
            h.x = res.x;
            h.y = res.y;
          }
        }
      }

      // Bite attack on target enemy
      const biteDmg = h.variant === 'drone' ? broodStats.droneDamage : broodStats.damage;
      if (targetEnemy && d <= h.radius + targetEnemy.radius + 14 && h.attackCooldown <= 0) {
        h.attackCooldown = broodStats.attackCooldown;
        const biteAngle = Math.atan2(targetEnemy.y - h.y, targetEnemy.x - h.x);
        this.damageEnemy(targetEnemy, biteDmg, biteAngle, 95, true, 'brood');
        this.spawnParticle({
          x: (h.x + targetEnemy.x) * 0.5,
          y: (h.y + targetEnemy.y) * 0.5,
          z: 8,
          vx: 0,
          vy: 0,
          vz: 0,
          size: 16,
          color: h.variant === 'drone' ? '#cffafe' : '#67e8f9',
          alpha: 0.9,
          maxLife: 0.2,
          gravity: 0,
          kind: 'ring',
        });
      }
    }
  }

  private damageProp(chunk: WorldChunk, propIndex: number, dmg: number, fromThermal = false): void {
    const prop = chunk.props[propIndex];
    if (!prop.destructible || prop.isStump) return;

    prop.hp -= dmg;
    prop.hitFlash = 0.09;

    if (prop.kind === 'tree') {
      prop.shakeTimer = 0.25;
      if (!fromThermal) {
        this.audio.playSplinter();
      }
      this.emitAcousticRipple(
        prop.x,
        prop.y,
        340,
        84,
        fromThermal ? 'rgba(251, 146, 60, 0.65)' : 'rgba(134, 239, 172, 0.68)'
      );

      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 90;
        this.spawnParticle({
          x: prop.x + (Math.random() - 0.5) * prop.radius,
          y: prop.y + (Math.random() - 0.5) * prop.radius,
          z: 24 + Math.random() * 14,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 20 + Math.random() * 30,
          size: 4 + Math.random() * 2.5,
          color: fromThermal ? (i % 2 === 0 ? '#fb923c' : '#fde047') : i % 2 === 0 ? '#4ade80' : '#86efac',
          alpha: 0.9,
          maxLife: 0.75,
          gravity: 55,
          kind: 'leaf',
        });
      }

      // Chopping living trees occasionally shakes loose bonus fruit or grubs
      if (!fromThermal && prop.hp > 0 && Math.random() < 0.22) {
        const dropA = Math.random() * Math.PI * 2;
        const dropD = prop.radius + 16;
        const isGrub = Math.random() < 0.55;
        chunk.pickups.push({
          id: this.nextEntityId++,
          kind: isGrub ? 'grub' : 'fruit',
          x: prop.x + Math.cos(dropA) * dropD,
          y: prop.y + Math.sin(dropA) * dropD,
          radius: 11,
          hungerRestore: isGrub ? 18 : 26,
          hpRestore: isGrub ? 8 : 12,
          scoreValue: 18,
          biomassValue: isGrub ? 6 : 9,
          bobPhase: Math.random() * Math.PI * 2,
          ttl: 45,
        });
      }

      if (prop.hp <= 0) {
        prop.hp = 0;
        prop.isStump = true;
        prop.solid = false;
        prop.destructible = false;
        prop.burningTimer = 0;
        prop.charred = fromThermal;

        this.score += 20;
        this.biomass += 4;
        this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
        this.emitAcousticRipple(
          prop.x,
          prop.y,
          410,
          92,
          fromThermal ? 'rgba(249, 115, 22, 0.72)' : 'rgba(134, 239, 172, 0.78)'
        );
        this.spawnFloatingText(
          prop.x,
          prop.y - 24,
          fromThermal ? 'Charred Stump' : '+2 Wood!',
          fromThermal ? '#fb923c' : '#fde68a',
          1.0
        );

        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 75 + Math.random() * 130;
          this.spawnParticle({
            x: prop.x,
            y: prop.y,
            z: 16,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            vz: 80 + Math.random() * 70,
            size: 4.5 + Math.random() * 3.5,
            color: fromThermal ? '#fb923c' : i % 2 === 0 ? '#92400e' : '#4ade80',
            alpha: 1,
            maxLife: 0.6,
            gravity: 210,
            kind: i % 2 === 0 ? 'splinter' : 'leaf',
          });
        }

        if (!fromThermal) {
          for (let w = 0; w < 2; w++) {
            const wa = Math.random() * Math.PI * 2;
            const wd = prop.radius + 10 + w * 14;
            chunk.pickups.push({
              id: this.nextEntityId++,
              kind: 'wood',
              x: prop.x + Math.cos(wa) * wd,
              y: prop.y + Math.sin(wa) * wd,
              radius: 12,
              hungerRestore: 0,
              hpRestore: 0,
              scoreValue: 12,
              woodValue: 1,
              bobPhase: Math.random() * Math.PI * 2,
              ttl: -1,
            });
          }
          if (Math.random() < 0.5) {
            const fa = Math.random() * Math.PI * 2;
            const isGrub = Math.random() < 0.5;
            chunk.pickups.push({
              id: this.nextEntityId++,
              kind: isGrub ? 'grub' : 'fruit',
              x: prop.x + Math.cos(fa) * (prop.radius + 16),
              y: prop.y + Math.sin(fa) * (prop.radius + 16),
              radius: 12,
              hungerRestore: isGrub ? 20 : 28,
              hpRestore: isGrub ? 10 : 12,
              scoreValue: 22,
              biomassValue: isGrub ? 7 : 10,
              bobPhase: Math.random() * Math.PI * 2,
              ttl: 45,
            });
          }
        }
        this.emitHud();
      }
      return;
    }

    this.audio.playSplinter();
    this.emitAcousticRipple(prop.x, prop.y, 280, 74, 'rgba(251, 191, 36, 0.58)');

    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 120;
      this.spawnParticle({
        x: prop.x,
        y: prop.y,
        z: 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 70 + Math.random() * 70,
        size: 4 + Math.random() * 3,
        color: i % 2 === 0 ? '#b45309' : '#d97706',
        alpha: 1,
        maxLife: 0.45,
        gravity: 240,
        kind: 'splinter',
      });
    }

    if (prop.hp <= 0) {
      chunk.props.splice(propIndex, 1);
      const isOutpost = prop.kind === 'outpost';
      const pts = isOutpost ? 45 : 15;
      const bio = isOutpost ? 8 : 3;
      this.score += pts;
      this.biomass += bio;
      this.alertLevel = clamp(this.alertLevel + (isOutpost ? 16 : 4), 0, 100);
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      this.spawnFloatingText(prop.x, prop.y - 16, `+${pts} · +${bio} Bio`, '#fbbf24', 0.95);
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 150;
        this.spawnParticle({
          x: prop.x,
          y: prop.y,
          z: 12,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 90 + Math.random() * 90,
          size: 5 + Math.random() * 4,
          color: i % 3 === 0 ? '#fde68a' : '#92400e',
          alpha: 1,
          maxLife: 0.55,
          gravity: 260,
          kind: 'splinter',
        });
      }
      if (isOutpost || Math.random() < 0.65) {
        chunk.pickups.push({
          id: this.nextEntityId++,
          kind: isOutpost ? 'fruit' : 'berry',
          x: prop.x,
          y: prop.y,
          radius: 13,
          hungerRestore: isOutpost ? 28 : 18,
          hpRestore: isOutpost ? 14 : 8,
          scoreValue: isOutpost ? 30 : 15,
          biomassValue: isOutpost ? 10 : 4,
          bobPhase: Math.random() * Math.PI * 2,
          ttl: -1,
        });
      }
      this.emitHud();
    }
  }

  private damageEnemy(
    en: Enemy,
    dmg: number,
    hitAngle: number,
    knockback: number,
    quiet: boolean,
    source: FloatingText['source'] = 'claw'
  ): void {
    if (en.aiState === 'ko') return;
    en.hp -= dmg;
    en.hitFlash = 0.08;
    en.vx += Math.cos(hitAngle) * knockback;
    en.vy += Math.sin(hitAngle) * knockback;
    en.aggroState = 'combat';
    en.leashTimer = 0;
    en.disengageCooldown = 0;

    const icon =
      source === 'thermal'
        ? '🔥'
        : source === 'brood'
          ? '🦷'
          : source === 'pounce'
            ? '💥'
            : source === 'reflect'
              ? '🛡️'
              : '⚔️';
    const color =
      source === 'thermal'
        ? '#fb923c'
        : source === 'brood'
          ? '#67e8f9'
          : source === 'pounce'
            ? '#38bdf8'
            : source === 'reflect'
              ? '#c084fc'
              : '#fef08a';

    this.spawnFloatingText(
      en.x + (Math.random() - 0.5) * 18,
      en.y - en.radius - 8,
      `-${dmg}`,
      color,
      dmg >= 25 ? 1.18 : 0.96,
      icon,
      source
    );

    for (let i = 0; i < (quiet ? 4 : 9); i++) {
      const a = hitAngle + (Math.random() - 0.5) * 1.4;
      const spd = 90 + Math.random() * 160;
      this.spawnParticle({
        x: en.x,
        y: en.y,
        z: 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 40 + Math.random() * 60,
        size: 3.5,
        color: i % 2 === 0 ? '#fef08a' : '#f87171',
        alpha: 1,
        maxLife: 0.35,
        gravity: 160,
        kind: 'spark',
      });
    }

    if (!quiet) {
      this.audio.playHit(en.hp <= 0);
    }

    if (en.hp <= 0) {
      en.aiState = 'ko';
      en.hasToken = false;
      en.koDuration = en.kind === 'boss' ? 0.75 : 0.36;
      en.koTimer = en.koDuration;
      this.kills += 1;
      this.alertLevel = clamp(this.alertLevel + (en.kind === 'hunter' ? 14 : 6), 0, 100);
      this.bestiary = recordFaunaKill(this.bestiary, en.kind, this.elapsedSec);
      this.saveBestiary(this.bestiary);
      this.callbacks.onBestiaryChange?.(this.bestiary);
      const pts =
        en.kind === 'boss'
          ? 400
          : en.kind === 'hunter'
            ? 140
            : en.kind === 'brute'
              ? 120
              : en.kind === 'spitter'
                ? 75
                : 50;
      const killBio =
        en.kind === 'boss'
          ? 35
          : en.kind === 'hunter'
            ? 14
            : en.kind === 'brute'
              ? 10
              : en.kind === 'spitter'
                ? 6
                : 4;
      this.score += pts;
      this.biomass += killBio;
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBestScore(this.bestScore);
      }
      this.spawnFloatingText(en.x, en.y - 26, `+${pts} · +${killBio} Bio`, '#34d399', 1.15);

      const pcx = Math.floor(en.x / CHUNK_SIZE);
      const pcy = Math.floor(en.y / CHUNK_SIZE);
      const ch = this.chunks.get(`${pcx},${pcy}`) || this.activeChunks[0];
      if (ch) {
        if (en.kind === 'boss') {
          ch.pickups.push({
            id: this.nextEntityId++,
            kind: 'apex_core',
            x: en.x,
            y: en.y,
            radius: 17,
            hungerRestore: 45,
            hpRestore: 35,
            scoreValue: 150,
            biomassValue: 75,
            bobPhase: 0,
            ttl: 60,
          });
        } else {
          ch.pickups.push({
            id: this.nextEntityId++,
            kind: 'nutrient',
            x: en.x,
            y: en.y,
            radius: 13,
            hungerRestore: en.kind === 'brute' ? 32 : 20,
            hpRestore: en.kind === 'brute' ? 16 : 9,
            scoreValue: 25,
            biomassValue: en.kind === 'brute' || en.kind === 'hunter' ? 18 : 10,
            bobPhase: Math.random() * Math.PI * 2,
            ttl: 30,
          });
        }
      }
      this.emitHud();
    }
  }

  private tryUnlockBestiary(kind: Enemy['kind']): void {
    const res = recordFaunaEncounter(this.bestiary, kind, this.elapsedSec);
    if (res.newlyUnlocked) {
      this.bestiary = res.nextProgress;
      this.saveBestiary(this.bestiary);
      this.callbacks.onBestiaryChange?.(this.bestiary);
      this.callbacks.onBestiaryUnlock?.(getBestiaryEntry(kind));
      this.emitHud();
    }
  }

  private damagePlayer(
    amount: number,
    sourceName: string,
    knockAngle: number,
    knockForce: number,
    attacker?: Enemy
  ): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.phase !== 'playing') return;
    p.hp = clamp(p.hp - amount, 0, p.maxHp);
    p.invulnTimer = 0.45;
    p.hitFlash = 0.12;
    p.vx += Math.cos(knockAngle) * knockForce;
    p.vy += Math.sin(knockAngle) * knockForce;
    p.squashX = 0.84;
    p.squashY = 1.2;
    this.trauma = Math.min(1, this.trauma + 0.52);
    this.hitstopTimer = 0.045;
    this.lastDamageSource = sourceName;
    this.audio.playPlayerHurt();
    this.spawnFloatingText(p.x, p.y - 30, `-${Math.round(amount)}`, '#f87171', 1.15);

    // Spiked Carapace melee reflection
    if (attacker && attacker.aiState !== 'ko') {
      const matStats = computeMatriarchStats(this.evolution, this.appearance);
      if (matStats.reflectRatio > 0) {
        const refl = Math.max(4, Math.round(amount * matStats.reflectRatio));
        this.audio.playReflect();
        this.damageEnemy(attacker, refl, knockAngle + Math.PI, 160, true, 'reflect');
      }
    }

    this.emitHud();
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const n = this.nest;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const inStealthNest = Boolean(n?.playerInside && n.suitability === 'stealth');
    const inDefenseNest = Boolean(n?.playerInside && n.suitability === 'defense');

    let activeAttackers = 0;
    for (const en of this.enemies) {
      if (en.hasToken && en.aiState !== 'ko') activeAttackers++;
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];

      if (en.aiState === 'ko') {
        en.koTimer -= dt;
        en.x += en.vx * dt;
        en.y += en.vy * dt;
        en.vx *= 0.88;
        en.vy *= 0.88;
        if (en.koTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      const distToPlayer = Math.hypot(p.x - en.x, p.y - en.y);
      if (en.kind !== 'boss' && distToPlayer > 1450) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (distToPlayer <= 440 && !this.bestiary[en.kind].discovered) {
        this.tryUnlockBestiary(en.kind);
      }

      en.disengageCooldown = Math.max(0, en.disengageCooldown - dt);

      // Burn DoT from Thermal Breath / Burning Trees
      if (en.burnTimer > 0) {
        en.burnTimer -= dt;
        en.burnTickTimer -= dt;
        if (en.burnTickTimer <= 0) {
          en.burnTickTimer = 0.45;
          this.damageEnemy(en, 6, en.angle + Math.PI, 15, true, 'thermal');
          if (en.hp <= 0) continue;
        }
      }

      // Frost Stun from Glacier Leap / Roar
      if (en.stunTimer > 0) {
        en.stunTimer -= dt;
        en.vx *= 0.84;
        en.vy *= 0.84;
        en.x += en.vx * dt;
        en.y += en.vy * dt;
        continue;
      }

      // Check ground modifiers under enemy (ice_patch slides, acid_pool slows)
      let onIce = false;
      let inAcid = false;
      for (const chunk of this.activeChunks) {
        for (const prop of chunk.props) {
          if (prop.kind === 'ice_patch' && Math.hypot(en.x - prop.x, en.y - prop.y) <= prop.radius) {
            onIce = true;
          } else if (
            prop.kind === 'acid_pool' &&
            Math.hypot(en.x - prop.x, en.y - prop.y) <= prop.radius
          ) {
            inAcid = true;
          }
        }
      }
      const speedMod = inAcid ? 0.55 : 1.0;

      // Encounter-Only AI: IDLE / PATROL around spawn camp until player enters sight/hearing radius or attacks
      if (en.aggroState === 'idle' || en.aggroState === 'patrol') {
        en.hasToken = false;
        en.stateTimer -= dt;

        if (en.kind === 'vine') {
          en.vx = 0;
          en.vy = 0;
        } else if (en.aggroState === 'idle') {
          en.vx *= 0.84;
          en.vy *= 0.84;
          if (en.kind === 'hunter') {
            en.spotlightAngle = en.angle + Math.sin(this.time * 1.4 + en.id) * 0.55;
          }
          if (en.stateTimer <= 0) {
            const pa = Math.random() * Math.PI * 2;
            const pd = 75 + Math.random() * 90;
            en.patrolTargetX = en.homeX + Math.cos(pa) * pd;
            en.patrolTargetY = en.homeY + Math.sin(pa) * pd;
            en.aggroState = 'patrol';
            en.stateTimer = 2.4 + Math.random() * 1.8;
          }
        } else {
          const pdx = en.patrolTargetX - en.x;
          const pdy = en.patrolTargetY - en.y;
          const pd = Math.hypot(pdx, pdy);
          if (pd < 22 || en.stateTimer <= 0) {
            en.aggroState = 'idle';
            en.stateTimer = 1.0 + Math.random() * 1.5;
          } else {
            const pa = Math.atan2(pdy, pdx);
            en.angle = lerpAngle(en.angle, pa, Math.min(1, dt * 5));
            en.vx = lerp(en.vx, Math.cos(pa) * en.speed * 0.48 * speedMod, Math.min(1, dt * 6));
            en.vy = lerp(en.vy, Math.sin(pa) * en.speed * 0.48 * speedMod, Math.min(1, dt * 6));
            if (en.kind === 'hunter') {
              en.spotlightAngle = lerpAngle(
                en.spotlightAngle ?? pa,
                pa + Math.sin(this.time * 1.8 + en.id) * 0.4,
                Math.min(1, dt * 5)
              );
            }
          }
        }

        en.x += en.vx * dt;
        en.y += en.vy * dt;
        en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 12;
        this.pushEnemyOutOfObstacles(en);

        // Encounter Aggro Check (Sight / Hunter Spotlight / Loud Acoustic Ripple)
        if (en.disengageCooldown <= 0) {
          let sightRadius = en.aggroSightRadius * (matStats.silentMovement ? 0.75 : 1.0);
          if (inStealthNest) sightRadius *= 0.32;
          if (inDefenseNest && (n?.scentAlertOutside ?? 0) <= 0) sightRadius *= 0.55;

          let spotted = distToPlayer <= sightRadius;
          if (!spotted && en.kind === 'hunter' && !inStealthNest) {
            spotted = isTargetInCone(
              en.x,
              en.y,
              en.spotlightAngle ?? en.angle,
              en.aggroSightRadius + 85,
              0.42,
              p.x,
              p.y,
              p.radius
            );
          }
          if (!spotted && en.kind !== 'vine' && !inStealthNest) {
            for (const rp of this.acousticRipples) {
              if (rp.loudness >= 58 && Math.hypot(rp.x - en.x, rp.y - en.y) <= rp.maxRadius * 0.82) {
                spotted = true;
                break;
              }
            }
          }

          if (spotted) {
            en.aggroState = 'combat';
            en.leashTimer = 0;
            en.aiState = en.kind === 'spitter' || en.kind === 'hunter' ? 'kite' : en.kind === 'vine' ? 'patrol' : 'approach';
            en.stateTimer = 0.45;
          }
        }
        continue;
      }

      // RETURNING TO CAMP: after 3s outside territory leash
      if (en.aggroState === 'returning') {
        en.hasToken = false;
        const hdx = en.homeX - en.x;
        const hdy = en.homeY - en.y;
        const hd = Math.hypot(hdx, hdy);
        if (hd <= 56) {
          en.aggroState = 'patrol';
          en.stateTimer = 1.4;
          en.patrolTargetX = en.homeX + (Math.random() - 0.5) * 140;
          en.patrolTargetY = en.homeY + (Math.random() - 0.5) * 140;
        } else {
          const ha = Math.atan2(hdy, hdx);
          en.angle = lerpAngle(en.angle, ha, Math.min(1, dt * 6));
          en.vx = lerp(en.vx, Math.cos(ha) * en.speed * 1.12 * speedMod, Math.min(1, dt * 7));
          en.vy = lerp(en.vy, Math.sin(ha) * en.speed * 1.12 * speedMod, Math.min(1, dt * 7));
          en.x += en.vx * dt;
          en.y += en.vy * dt;
          en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 12;
          this.pushEnemyOutOfObstacles(en);
        }
        continue;
      }

      // COMBAT STATE: Check 3-second territory leash distance
      const distPlayerFromCamp = Math.hypot(p.x - en.homeX, p.y - en.homeY);
      const hiddenInNest = (inStealthNest || inDefenseNest) && (n?.scentAlertOutside ?? 0) <= 0;
      if (distPlayerFromCamp > en.territoryRadius || hiddenInNest) {
        en.leashTimer += dt;
        if (en.leashTimer >= ENEMY_LEASH_SECONDS) {
          en.aggroState = 'returning';
          en.hasToken = false;
          en.leashTimer = 0;
          en.disengageCooldown = 1.5;
          en.aiState = en.kind === 'spitter' || en.kind === 'hunter' ? 'kite' : 'approach';
          this.spawnFloatingText(en.x, en.y - en.radius - 10, 'Disengaged', '#94a3b8', 0.85);
          continue;
        }
      } else {
        en.leashTimer = Math.max(0, en.leashTimer - dt * 1.5);
      }

      const angleToPlayer = Math.atan2(p.y - en.y, p.x - en.x);
      en.stateTimer -= dt;

      if (en.kind === 'vine') {
        if (en.aiState === 'patrol') {
          if (distToPlayer < 195 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.55;
            en.hasToken = true;
            activeAttackers++;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 2.2;
            en.hasToken = false;
            this.emitAcousticRipple(en.x, en.y, 200, 52, 'rgba(244, 63, 94, 0.5)');
            for (let t = 0; t < 4; t++) {
              const a = angleToPlayer + (t - 1.5) * 0.42;
              this.projectiles.push({
                id: this.nextEntityId++,
                x: en.x,
                y: en.y,
                vx: Math.cos(a) * 260,
                vy: Math.sin(a) * 260,
                radius: 6,
                damage: 11,
                life: 1.6,
                maxLife: 1.6,
                kind: 'thorn',
                fromEnemy: true,
              });
            }
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'patrol';
        }
        continue;
      }

      if (en.kind === 'stalker') {
        if (en.aiState === 'approach' || en.aiState === 'orbit') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 8));
          let desiredVx = 0;
          let desiredVy = 0;
          if (distToPlayer > 175) {
            desiredVx = Math.cos(angleToPlayer) * en.speed * speedMod;
            desiredVy = Math.sin(angleToPlayer) * en.speed * speedMod;
            en.aiState = 'approach';
          } else {
            en.aiState = 'orbit';
            const tang = angleToPlayer + (Math.PI * 0.48) * en.orbitDir;
            desiredVx = Math.cos(tang) * en.speed * 0.92 * speedMod;
            desiredVy = Math.sin(tang) * en.speed * 0.92 * speedMod;
            if (en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
              en.aiState = 'windup';
              en.stateTimer = 0.38;
              en.hasToken = true;
              activeAttackers++;
              en.telegraphX = en.x + Math.cos(angleToPlayer) * 195;
              en.telegraphY = en.y + Math.sin(angleToPlayer) * 195;
              this.audio.playTelegraph();
            }
          }
          const lerpAmt = onIce ? dt * 2.2 : dt * 8;
          en.vx = lerp(en.vx, desiredVx, Math.min(1, lerpAmt));
          en.vy = lerp(en.vy, desiredVy, Math.min(1, lerpAmt));
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'lunge';
            en.stateTimer = 0.28;
            const lungeA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            en.angle = lungeA;
            en.vx = Math.cos(lungeA) * 520;
            en.vy = Math.sin(lungeA) * 520;
            this.emitAcousticRipple(en.x, en.y, 190, 58, 'rgba(251, 191, 36, 0.5)');
          }
        } else if (en.aiState === 'lunge') {
          if (distToPlayer <= p.radius + en.radius + 6) {
            this.damagePlayer(en.damage, 'Jungle Stalker', en.angle, 220, en);
            en.aiState = 'recover';
            en.stateTimer = 0.9;
            en.hasToken = false;
          } else if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 0.8;
            en.hasToken = false;
          }
        } else if (en.aiState === 'recover') {
          en.vx *= 0.88;
          en.vy *= 0.88;
          if (en.stateTimer <= 0) {
            en.aiState = 'orbit';
            en.stateTimer = 1.1 + Math.random() * 0.9;
          }
        }
      } else if (en.kind === 'brute') {
        if (en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 4.5));
          const lerpAmt = onIce ? dt * 1.8 : dt * 5;
          en.vx = lerp(en.vx, Math.cos(angleToPlayer) * en.speed * speedMod, Math.min(1, lerpAmt));
          en.vy = lerp(en.vy, Math.sin(angleToPlayer) * en.speed * speedMod, Math.min(1, lerpAmt));
          if (distToPlayer < 88 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.65;
            en.hasToken = true;
            activeAttackers++;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.82;
          en.vy *= 0.82;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.3;
            en.hasToken = false;
            this.trauma = Math.min(1, this.trauma + 0.25);
            this.emitAcousticRipple(en.telegraphX, en.telegraphY, 320, 80, 'rgba(248, 113, 113, 0.6)');
            this.spawnParticle({
              x: en.telegraphX,
              y: en.telegraphY,
              z: 2,
              vx: 0,
              vy: 0,
              vz: 0,
              size: 56,
              color: '#f87171',
              alpha: 0.85,
              maxLife: 0.3,
              gravity: 0,
              kind: 'ring',
            });
            if (Math.hypot(p.x - en.telegraphX, p.y - en.telegraphY) <= 62 + p.radius) {
              this.damagePlayer(en.damage, 'Ironclad Brute', angleToPlayer, 360, en);
            }
          }
        } else if (en.aiState === 'recover') {
          en.vx *= 0.85;
          en.vy *= 0.85;
          if (en.stateTimer <= 0) {
            en.aiState = 'approach';
            en.stateTimer = 0.8;
          }
        }
      } else if (en.kind === 'spitter') {
        if (en.aiState === 'kite') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 7));
          let moveAngle = angleToPlayer;
          let moveMult = 0.4;
          if (distToPlayer < 190) {
            moveAngle = angleToPlayer + Math.PI;
            moveMult = 1.05;
          } else if (distToPlayer > 330) {
            moveAngle = angleToPlayer;
            moveMult = 0.9;
          } else {
            moveAngle = angleToPlayer + (Math.PI * 0.5) * en.orbitDir;
            moveMult = 0.7;
          }
          const lerpAmt = onIce ? dt * 2 : dt * 6;
          en.vx = lerp(en.vx, Math.cos(moveAngle) * en.speed * moveMult * speedMod, Math.min(1, lerpAmt));
          en.vy = lerp(en.vy, Math.sin(moveAngle) * en.speed * moveMult * speedMod, Math.min(1, lerpAmt));

          if (distToPlayer < 410 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.55;
            en.hasToken = true;
            activeAttackers++;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.5;
            en.hasToken = false;
            const shotA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            this.projectiles.push({
              id: this.nextEntityId++,
              x: en.x + Math.cos(shotA) * 16,
              y: en.y + Math.sin(shotA) * 16,
              vx: Math.cos(shotA) * 320,
              vy: Math.sin(shotA) * 320,
              radius: 7,
              damage: en.damage,
              life: 1.5,
              maxLife: 1.5,
              kind: 'spore',
              fromEnemy: true,
            });
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'kite';
          en.stateTimer = 1.2;
        }
      } else if (en.kind === 'hunter') {
        // Expedition Tracker: sweeps spotlight, fires tranquilizer darts and capture nets
        en.spotlightAngle = lerpAngle(en.spotlightAngle ?? en.angle, angleToPlayer + Math.sin(this.time * 2.1 + en.id) * 0.25, Math.min(1, dt * 6));
        if (en.aiState === 'kite' || en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 8));
          let moveAngle = angleToPlayer;
          let moveMult = 0.65;
          if (distToPlayer < 210) {
            moveAngle = angleToPlayer + Math.PI;
            moveMult = 0.95;
          } else if (distToPlayer > 360) {
            moveAngle = angleToPlayer;
            moveMult = 1.0;
          } else {
            moveAngle = angleToPlayer + (Math.PI * 0.5) * en.orbitDir;
          }
          en.vx = lerp(en.vx, Math.cos(moveAngle) * en.speed * moveMult * speedMod, Math.min(1, dt * 6));
          en.vy = lerp(en.vy, Math.sin(moveAngle) * en.speed * moveMult * speedMod, Math.min(1, dt * 6));
          if (distToPlayer < 450 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.45;
            en.hasToken = true;
            activeAttackers++;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.82;
          en.vy *= 0.82;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.6;
            en.hasToken = false;
            const shotA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            const useNet = Math.random() < 0.38;
            this.emitAcousticRipple(en.x, en.y, 260, 72, 'rgba(251, 191, 36, 0.6)');
            this.projectiles.push({
              id: this.nextEntityId++,
              x: en.x + Math.cos(shotA) * 18,
              y: en.y + Math.sin(shotA) * 18,
              vx: Math.cos(shotA) * (useNet ? 290 : 390),
              vy: Math.sin(shotA) * (useNet ? 290 : 390),
              radius: useNet ? 11 : 5,
              damage: useNet ? 8 : en.damage,
              life: 1.5,
              maxLife: 1.5,
              kind: useNet ? 'net' : 'dart',
              fromEnemy: true,
            });
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'kite';
          en.stateTimer = 1.1;
        }
      } else if (en.kind === 'boss') {
        // Apex Dreadgorgon Boss: Heavy slam + radial mortar barrage
        if (en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 4));
          en.vx = lerp(en.vx, Math.cos(angleToPlayer) * en.speed * speedMod, Math.min(1, dt * 4.5));
          en.vy = lerp(en.vy, Math.sin(angleToPlayer) * en.speed * speedMod, Math.min(1, dt * 4.5));
          if (distToPlayer < 120 && en.stateTimer <= 0) {
            en.aiState = 'windup';
            en.stateTimer = 0.72;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
          } else if (distToPlayer >= 120 && distToPlayer < 460 && en.stateTimer <= 0) {
            en.aiState = 'barrage';
            en.stateTimer = 0.65;
            en.telegraphX = en.x;
            en.telegraphY = en.y;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.2;
            this.trauma = Math.min(1, this.trauma + 0.45);
            this.emitAcousticRipple(en.telegraphX, en.telegraphY, 420, 92, 'rgba(249, 115, 22, 0.7)');
            this.spawnParticle({
              x: en.telegraphX,
              y: en.telegraphY,
              z: 4,
              vx: 0,
              vy: 0,
              vz: 0,
              size: 88,
              color: '#f97316',
              alpha: 0.9,
              maxLife: 0.35,
              gravity: 0,
              kind: 'ring',
            });
            if (Math.hypot(p.x - en.telegraphX, p.y - en.telegraphY) <= 88 + p.radius) {
              this.damagePlayer(en.damage, 'Apex Dreadgorgon', angleToPlayer, 420, en);
            }
          }
        } else if (en.aiState === 'barrage') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.6;
            this.emitAcousticRipple(en.x, en.y, 400, 90, 'rgba(249, 115, 22, 0.65)');
            for (let m = 0; m < 8; m++) {
              const a = (m / 8) * Math.PI * 2 + angleToPlayer;
              this.projectiles.push({
                id: this.nextEntityId++,
                x: en.x + Math.cos(a) * 28,
                y: en.y + Math.sin(a) * 28,
                vx: Math.cos(a) * 260,
                vy: Math.sin(a) * 260,
                radius: 9,
                damage: 18,
                life: 1.7,
                maxLife: 1.7,
                kind: 'mortar',
                fromEnemy: true,
              });
            }
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'approach';
          en.stateTimer = 1.1;
        }
      }

      en.x += en.vx * dt;
      en.y += en.vy * dt;
      en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 12;
      this.pushEnemyOutOfObstacles(en);
    }
  }

  private pushEnemyOutOfObstacles(en: Enemy): void {
    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        if (!prop.solid) continue;
        const res = resolveCircleObstaclePush(en.x, en.y, en.radius, prop.x, prop.y, prop.radius);
        if (res.collided) {
          en.x = res.x;
          en.y = res.y;
        }
      }
    }

    const n = this.nest;
    if (!n) return;
    for (const w of n.walls) {
      const res = resolveCircleObstaclePush(en.x, en.y, en.radius, w.x, w.y, w.radius);
      if (res.collided) {
        en.x = res.x;
        en.y = res.y;
      }
    }
    if (n.suitability === 'defense') {
      // Unpathable ledge across rocky ridge entrance blocks ground enemies
      const gateX = n.x + Math.cos(n.entranceAngle) * (n.radius + 14);
      const gateY = n.y + Math.sin(n.entranceAngle) * (n.radius + 14);
      const gateRes = resolveCircleObstaclePush(en.x, en.y, en.radius, gateX, gateY, 42);
      if (gateRes.collided) {
        en.x = gateRes.x;
        en.y = gateRes.y;
      }
      const minDist = n.radius + en.radius + 4;
      const dx = en.x - n.x;
      const dy = en.y - n.y;
      const d = Math.hypot(dx, dy);
      if (d < minDist) {
        const nx = d > 0.001 ? dx / d : Math.cos(n.entranceAngle);
        const ny = d > 0.001 ? dy / d : Math.sin(n.entranceAngle);
        en.x = n.x + nx * minDist;
        en.y = n.y + ny * minDist;
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!pr.fromEnemy) {
        // Player brood spitter projectile hitting enemies
        let hitEnemy = false;
        for (const en of this.enemies) {
          if (en.aiState === 'ko') continue;
          if (Math.hypot(pr.x - en.x, pr.y - en.y) <= pr.radius + en.radius) {
            this.damageEnemy(en, pr.damage, Math.atan2(pr.vy, pr.vx), 60, true, 'brood');
            hitEnemy = true;
            break;
          }
        }
        if (hitEnemy) {
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (Math.hypot(pr.x - p.x, pr.y - p.y) <= pr.radius + p.radius) {
        const srcName =
          pr.kind === 'mortar'
            ? 'Apex Dreadgorgon'
            : pr.kind === 'dart' || pr.kind === 'net'
              ? 'Expedition Tracker'
              : pr.kind === 'spore'
                ? 'Spore Spitter'
                : 'Hazard Vine';
        this.damagePlayer(pr.damage, srcName, Math.atan2(pr.vy, pr.vx), 140);
        if (pr.kind === 'net') {
          p.netSlowTimer = 1.8;
          this.spawnFloatingText(p.x, p.y - 44, 'Netted!', '#fbbf24', 1.0);
        }
        if (pr.kind === 'spore') {
          this.scorchDecals.push({
            id: this.nextEntityId++,
            x: pr.x,
            y: pr.y,
            radius: 26,
            life: 2.5,
            maxLife: 2.5,
            tickTimer: 0.25,
            kind: 'acid',
          });
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // Blocked by solid trees/boulders
      let hitSolid = false;
      for (const chunk of this.activeChunks) {
        for (const prop of chunk.props) {
          if (prop.solid && Math.hypot(pr.x - prop.x, pr.y - prop.y) <= prop.radius + pr.radius) {
            hitSolid = true;
            break;
          }
        }
        if (hitSolid) break;
      }
      if (hitSolid) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateScorchDecals(dt: number): void {
    for (let i = this.scorchDecals.length - 1; i >= 0; i--) {
      const d = this.scorchDecals[i];
      d.life -= dt;
      d.tickTimer -= dt;
      if (d.life <= 0) {
        this.scorchDecals.splice(i, 1);
        continue;
      }
      if (d.tickTimer <= 0) {
        d.tickTimer = 0.4;
        if (d.kind === 'thermal' || d.kind === 'acid') {
          for (const en of this.enemies) {
            if (en.aiState === 'ko') continue;
            if (Math.hypot(en.x - d.x, en.y - d.y) <= d.radius + en.radius * 0.6) {
              this.damageEnemy(en, 4, en.angle + Math.PI, 10, true, 'thermal');
            }
          }
        }
      }
    }
  }

  private updateSlashEffects(dt: number): void {
    for (let i = this.slashEffects.length - 1; i >= 0; i--) {
      this.slashEffects[i].life -= dt;
      if (this.slashEffects[i].life <= 0) {
        this.slashEffects.splice(i, 1);
      }
    }
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (const chunk of this.activeChunks) {
      for (let i = chunk.pickups.length - 1; i >= 0; i--) {
        const pk = chunk.pickups[i];
        if (pk.ttl > 0) {
          pk.ttl -= dt;
          if (pk.ttl <= 0) {
            chunk.pickups.splice(i, 1);
            continue;
          }
        }
        const d = Math.hypot(p.x - pk.x, p.y - pk.y);
        if (d < 68 && d > 1) {
          pk.x += ((p.x - pk.x) / d) * 140 * dt;
          pk.y += ((p.y - pk.y) / d) * 140 * dt;
        }
        if (d <= p.radius + pk.radius + 8) {
          if (pk.kind === 'wood') {
            const woodGain = pk.woodValue ?? 1;
            this.wood += woodGain;
            this.score += pk.scoreValue;
            if (this.score > this.bestScore) {
              this.bestScore = this.score;
              this.saveBestScore(this.bestScore);
            }
            this.audio.playEat();
            this.spawnFloatingText(pk.x, pk.y - 16, `+${woodGain} Wood`, '#fde68a', 0.95);
          } else {
            const bioGain =
              pk.biomassValue ??
              (pk.kind === 'apex_core'
                ? 75
                : pk.kind === 'nutrient'
                  ? 10
                  : pk.kind === 'fruit'
                    ? 9
                    : pk.kind === 'grub'
                      ? 7
                      : pk.kind === 'tuber'
                        ? 6
                        : 4);
            p.hunger = clamp(p.hunger + pk.hungerRestore, 0, p.maxHunger);
            p.hp = clamp(p.hp + pk.hpRestore, 0, p.maxHp);
            this.score += pk.scoreValue;
            this.biomass += bioGain;
            this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
            if (this.score > this.bestScore) {
              this.bestScore = this.score;
              this.saveBestScore(this.bestScore);
            }
            this.audio.playEat();
            this.spawnFloatingText(
              pk.x,
              pk.y - 16,
              pk.kind === 'apex_core'
                ? `APEX CORE +${bioGain} Bio!`
                : `+${pk.hungerRestore} Food · +${bioGain} Bio`,
              pk.kind === 'apex_core' ? '#fde047' : '#4ade80',
              pk.kind === 'apex_core' ? 1.25 : 0.95
            );
          }
          for (let k = 0; k < 7; k++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 45 + Math.random() * 75;
            this.spawnParticle({
              x: pk.x,
              y: pk.y,
              z: 6,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd,
              vz: 45,
              size: 3.5,
              color:
                pk.kind === 'wood'
                  ? '#fde68a'
                  : pk.kind === 'fruit' || pk.kind === 'apex_core'
                    ? '#fbbf24'
                    : '#4ade80',
              alpha: 1,
              maxLife: 0.35,
              gravity: 130,
              kind: 'circle',
            });
          }
          chunk.pickups.splice(i, 1);
          this.emitHud();
        }
      }
    }
  }

  private manageEnemySpawning(dt: number): void {
    this.hunterSquadCooldown = Math.max(0, this.hunterSquadCooldown - dt);
    this.bossSpawnTimer -= dt;

    const inNest = Boolean(this.nest?.playerInside);

    // Escalating Hunter Patrols on high Alert Level (patrol around their landing zone)
    if (this.alertLevel >= 75 && this.hunterSquadCooldown <= 0 && !inNest) {
      this.alertLevel = 30;
      this.hunterSquadCooldown = 28;
      this.spawnEnemyAtRing(440, 'hunter');
      this.spawnEnemyAtRing(470, 'hunter');
      this.spawnEnemyAtRing(420, 'stalker');
      this.spawnFloatingText(this.player.x, this.player.y - 52, 'Hunter Patrol Nearby!', '#fbbf24', 1.15, '🔦', 'alert');
    }

    // Periodic Apex Dreadgorgon Boss Territory Spawn
    const hasBoss = this.enemies.some((e) => e.kind === 'boss' && e.aiState !== 'ko');
    if (this.bossSpawnTimer <= 0 && !hasBoss && !inNest) {
      this.bossSpawnTimer = 115;
      this.audio.playBossAlert();
      this.spawnEnemyAtRing(480, 'boss');
      this.spawnFloatingText(this.player.x, this.player.y - 56, 'APEX DREADGORGON NEARBY!', '#f97316', 1.3, '☠️', 'alert');
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const dist = Math.hypot(this.player.x, this.player.y);
    const threat = calculateThreatLevel(this.elapsedSec, dist, this.kills);
    const maxEnemies = Math.min(18, 4 + threat * 2);
    this.spawnTimer = Math.max(1.4, 4.2 - threat * 0.25);

    if (this.enemies.length >= maxEnemies) return;

    const r = Math.random();
    let kind: EnemyKind = 'stalker';
    if (threat >= 3 && r > 0.72) kind = 'brute';
    else if (threat >= 2 && r > 0.45) kind = 'spitter';
    else if (threat >= 2 && r > 0.35) kind = 'vine';

    this.spawnEnemyAtRing(400 + Math.random() * 210, kind);
  }

  private spawnEnemyAtRing(ringRadius: number, kind: EnemyKind): void {
    const a = Math.random() * Math.PI * 2;
    let x = this.player.x + Math.cos(a) * ringRadius;
    let y = this.player.y + Math.sin(a) * ringRadius;
    if (this.nest) {
      const dN = Math.hypot(x - this.nest.x, y - this.nest.y);
      if (dN < this.nest.radius + 95) {
        x = this.nest.x + Math.cos(a) * (this.nest.radius + 125);
        y = this.nest.y + Math.sin(a) * (this.nest.radius + 125);
      }
    }

    const threat = calculateThreatLevel(
      this.elapsedSec,
      Math.hypot(this.player.x, this.player.y),
      this.kills
    );
    const scale = 1 + (threat - 1) * 0.08;

    let hp = 48 * scale;
    let speed = 195 + Math.min(55, threat * 5);
    let damage = 12;
    let radius = 16;
    let armor = 0;
    let aiState: Enemy['aiState'] = 'approach';

    if (kind === 'brute') {
      hp = 115 * scale;
      speed = 115 + Math.min(30, threat * 3);
      damage = 22;
      radius = 24;
      armor = 0.45;
    } else if (kind === 'spitter') {
      hp = 44 * scale;
      speed = 148;
      damage = 14;
      radius = 16;
      aiState = 'kite';
    } else if (kind === 'hunter') {
      hp = 68 * scale;
      speed = 175;
      damage = 15;
      radius = 17;
      armor = 0.15;
      aiState = 'kite';
    } else if (kind === 'boss') {
      hp = 440 + threat * 45;
      speed = 128;
      damage = 28;
      radius = 38;
      armor = 0.4;
      aiState = 'approach';
    } else if (kind === 'vine') {
      hp = 54 * scale;
      speed = 0;
      damage = 11;
      radius = 20;
      aiState = 'patrol';
    }

    const patrolA = Math.random() * Math.PI * 2;
    const patrolD = 75 + Math.random() * 85;
    const patrolAngle = Math.random() * Math.PI * 2;

    this.enemies.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: patrolAngle,
      radius,
      hp: Math.round(hp),
      maxHp: Math.round(hp),
      armor,
      speed,
      damage,
      aggroState: Math.random() < 0.35 ? 'idle' : 'patrol',
      homeX: x,
      homeY: y,
      patrolTargetX: x + Math.cos(patrolA) * patrolD,
      patrolTargetY: y + Math.sin(patrolA) * patrolD,
      territoryRadius: kind === 'boss' ? 580 : 450,
      aggroSightRadius: kind === 'boss' ? 320 : kind === 'hunter' ? 280 : kind === 'spitter' ? 255 : 220,
      leashTimer: 0,
      disengageCooldown: 0,
      aiState,
      stateTimer: 1.0 + Math.random() * 1.4,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      gaitPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      hasToken: false,
      koTimer: 0,
      koDuration: 0.36,
      telegraphX: x,
      telegraphY: y,
      stunTimer: 0,
      spotlightAngle: patrolAngle,
    });
  }

  private spawnAmbientLeaf(dt: number): void {
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 0.22;
    const x = this.cameraX + (Math.random() - 0.5) * this.viewW;
    const y = this.cameraY + (Math.random() - 0.5) * this.viewH;
    this.spawnParticle({
      x,
      y,
      z: 35,
      vx: 18 + Math.random() * 20,
      vy: 14 + Math.random() * 14,
      vz: -8,
      size: 3.5,
      color: Math.random() < 0.3 ? '#a7f3d0' : '#4ade80',
      alpha: 0.45,
      maxLife: 2.2,
      gravity: 0,
      kind: 'leaf',
    });
  }

  private spawnParticle(opts: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    size: number;
    color: string;
    alpha: number;
    maxLife: number;
    gravity: number;
    kind: Particle['kind'];
  }): void {
    const pt = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    pt.active = true;
    pt.x = opts.x;
    pt.y = opts.y;
    pt.z = opts.z;
    pt.vx = opts.vx;
    pt.vy = opts.vy;
    pt.vz = opts.vz;
    pt.size = opts.size;
    pt.color = opts.color;
    pt.alpha = opts.alpha;
    pt.life = opts.maxLife;
    pt.maxLife = opts.maxLife;
    pt.gravity = opts.gravity;
    pt.kind = opts.kind;
    pt.rot = Math.random() * Math.PI * 2;
    pt.vrot = (Math.random() - 0.5) * 9;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vz -= pt.gravity * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.rot += pt.vrot * dt;
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
    icon?: string,
    source?: FloatingText['source']
  ): void {
    const ft = this.floatingTexts[this.floatTextCursor];
    this.floatTextCursor = (this.floatTextCursor + 1) % this.floatingTexts.length;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vx = (Math.random() - 0.5) * 24;
    ft.vy = -34;
    ft.text = text;
    ft.color = color;
    ft.life = 0.85;
    ft.maxLife = 0.85;
    ft.scale = scale;
    ft.icon = icon;
    ft.source = source;
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
      ft.vx *= 0.94;
    }
  }

  private updateWeather(dt: number): void {
    if (this.forcedWeather && this.forcedWeather !== 'clear') {
      this.weatherKind = this.forcedWeather;
      this.activeWeatherVisual = this.forcedWeather;
      this.weatherIntensity = Math.min(1, this.weatherIntensity + dt * 1.4);
    } else if (this.weatherKind === 'clear') {
      this.weatherIntensity = Math.max(0, this.weatherIntensity - dt * 0.45);
      if (this.weatherIntensity <= 0.01) {
        this.activeWeatherVisual = 'clear';
      }
      this.weatherCooldown -= dt;
      if (this.weatherCooldown <= 0) {
        const biome = getBiomeAt(this.player.x, this.player.y, this.seed);
        this.weatherKind = pickBiomeWeather(biome, Math.random());
        this.activeWeatherVisual = this.weatherKind;
        this.weatherTimer = 11 + Math.random() * 6;
        this.emitHud();
      }
    } else {
      this.weatherIntensity = Math.min(1, this.weatherIntensity + dt * 0.65);
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherKind = 'clear';
        this.weatherCooldown = 18 + Math.random() * 10;
        this.emitHud();
      }
    }

    // Update existing weather particles
    for (let i = 0; i < this.weatherParticles.length; i++) {
      const wp = this.weatherParticles[i];
      if (!wp.active) continue;
      wp.life -= dt;
      if (wp.life <= 0) {
        if (wp.kind === 'drop') {
          // Turn finished raindrop into a tiny ground splash
          wp.kind = 'splash';
          wp.vx = 0;
          wp.vy = 0;
          wp.size = 7 + Math.random() * 5;
          wp.maxLife = 0.22;
          wp.life = 0.22;
          wp.alpha = 0.55;
        } else {
          wp.active = false;
        }
        continue;
      }
      wp.x += wp.vx * dt;
      wp.y += wp.vy * dt;
    }

    if (this.activeWeatherVisual === 'clear' || this.weatherIntensity <= 0.05) return;

    this.weatherSpawnTimer -= dt;
    if (this.activeWeatherVisual === 'acid_rain') {
      while (this.weatherSpawnTimer <= 0) {
        this.weatherSpawnTimer += 0.028;
        const wp = this.weatherParticles[this.weatherCursor];
        this.weatherCursor = (this.weatherCursor + 1) % this.weatherParticles.length;
        wp.active = true;
        wp.kind = 'drop';
        wp.x = Math.random() * (this.viewW + 140) - 40;
        wp.y = Math.random() * this.viewH * 0.72 - 30;
        wp.vx = -155;
        wp.vy = 620 + Math.random() * 140;
        wp.size = 14;
        wp.alpha = 0.45 + Math.random() * 0.35;
        wp.maxLife = 0.38 + Math.random() * 0.24;
        wp.life = wp.maxLife;
      }
    } else if (this.activeWeatherVisual === 'dense_fog') {
      while (this.weatherSpawnTimer <= 0) {
        this.weatherSpawnTimer += 0.36;
        const wp = this.weatherParticles[this.weatherCursor];
        this.weatherCursor = (this.weatherCursor + 1) % this.weatherParticles.length;
        wp.active = true;
        wp.kind = 'fog';
        wp.x = Math.random() * this.viewW;
        wp.y = Math.random() * this.viewH;
        wp.vx = 24 + Math.random() * 22;
        wp.vy = -8 + Math.random() * 16;
        wp.size = 62 + Math.random() * 48;
        wp.alpha = 0.16 + Math.random() * 0.12;
        wp.maxLife = 3.8 + Math.random() * 1.6;
        wp.life = wp.maxLife;
      }
    }
  }

  private triggerGameOver(): void {
    this.audio.playGameOver();
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }
    const biomeId = getBiomeAt(this.player.x, this.player.y, this.seed);
    const summary: RunSummary = {
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      day: calculateDayNumber(this.elapsedSec),
      kills: this.kills,
      elapsedSec: Math.round(this.elapsedSec),
      biomeName: getBiomeDisplayName(biomeId),
      hatchlingsHatched: this.hatchlingsHatched,
      causeOfDeath: this.lastDamageSource,
    };
    this.setPhase('gameover', summary);
  }

  private emitHud(): void {
    const p = this.player;
    const dist = Math.hypot(p.x, p.y);
    const biomeId = getBiomeAt(p.x, p.y, this.seed);
    const weatherMods = getWeatherModifiers(this.activeWeatherVisual, this.weatherIntensity);
    const broodStats = computeBroodStats(this.evolution);
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const bossEnemy = this.enemies.find((e) => e.kind === 'boss' && e.aiState !== 'ko');
    const droneCount = this.hatchlings.filter((h) => h.variant === 'drone').length;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      ghostHp: Math.round(p.ghostHp),
      hunger: Math.round(p.hunger),
      maxHunger: p.maxHunger,
      thermal: Math.round(p.thermal),
      maxThermal: p.maxThermal,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      day: calculateDayNumber(this.elapsedSec),
      biomeId,
      biomeName: getBiomeDisplayName(biomeId),
      weatherKind: this.weatherIntensity > 0.08 ? this.activeWeatherVisual : 'clear',
      weatherLabel: this.weatherIntensity > 0.08 ? weatherMods.label : 'Clear',
      threatLevel: calculateThreatLevel(this.elapsedSec, dist, this.kills),
      hatchlingCount: this.hatchlings.length,
      droneCount,
      eggCount: this.eggs.length,
      maxBrood: broodStats.maxBrood,
      biomass: this.biomass,
      wood: this.wood,
      evolution: this.evolution,
      evolvedForm: matStats.evolvedForm,
      bestiaryCount: countDiscoveredFauna(this.bestiary),
      bestiaryTotal: BESTIARY_ENTRIES.length,
      kills: this.kills,
      elapsedSec: Math.round(this.elapsedSec),
      seed: this.seed,
      slashReadyRatio: 1 - clamp(p.slashCooldown / SLASH_COOLDOWN, 0, 1),
      eggReady: canLayBroodEgg(
        p.hunger,
        this.eggs.length,
        this.hatchlings.length,
        p.eggCooldown,
        broodStats.maxBrood,
        EGG_HUNGER_COST
      ),
      droneEggReady: canLayBroodEgg(
        p.hunger,
        this.eggs.length,
        this.hatchlings.length,
        p.eggCooldown,
        broodStats.maxBrood,
        DRONE_EGG_HUNGER_COST
      ),
      eggCooldownRatio: 1 - clamp(p.eggCooldown / 0.65, 0, 1),
      leapReady: matStats.leapUnlocked && p.leapCooldown <= 0,
      leapCooldownRatio: matStats.leapUnlocked ? 1 - clamp(p.leapCooldown / LEAP_COOLDOWN, 0, 1) : 0,
      roarReady: p.roarCooldown <= 0,
      roarCooldownRatio: 1 - clamp(p.roarCooldown / ROAR_COOLDOWN, 0, 1),
      alertLevel: Math.round(this.alertLevel),
      inNest: Boolean(this.nest?.playerInside),
      nestBuilt: this.nest !== null,
      nestBuildMode: this.nestBuildMode,
      nestSuitability: this.nest ? this.nest.suitability : this.nestPreview ? this.nestPreview.suitability : null,
      nestReinforcement: this.nest ? this.nest.reinforcementLevel : 0,
      inAltar: p.inAltar,
      inAcid: p.inAcid,
      larderFood: this.nest ? Math.round(this.nest.larder.foodBank) : 0,
      larderMaxFood: this.nest ? this.nest.larder.maxFood : NEST_MAX_FOOD,
      nest: this.nest
        ? {
            x: this.nest.x,
            y: this.nest.y,
            active: this.nest.playerInside,
            suitability: this.nest.suitability,
            foodBank: Math.round(this.nest.larder.foodBank),
            maxFood: this.nest.larder.maxFood,
            radius: this.nest.radius,
            reinforcementLevel: this.nest.reinforcementLevel,
          }
        : null,
      boss: bossEnemy
        ? {
            name: 'Apex Dreadgorgon',
            hp: Math.max(0, Math.round(bossEnemy.hp)),
            maxHp: bossEnemy.maxHp,
          }
        : null,
      starving: p.hunger <= 0.1,
      muted: this.audio.isMuted(),
    });
  }

  private render(): void {
    const shakeMag = this.trauma * this.trauma * 12;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    this.ctx.save();
    this.ctx.scale(this.dpr, this.dpr);
    renderGameScene(this.ctx, {
      time: this.time,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      cameraZoom: this.cameraZoom,
      shakeX,
      shakeY,
      viewW: this.viewW,
      viewH: this.viewH,
      chunks: this.activeChunks,
      nest: this.nest,
      nestPreview: this.nestPreview,
      acousticRipples: this.acousticRipples,
      player: this.player,
      enemies: this.enemies,
      eggs: this.eggs,
      hatchlings: this.hatchlings,
      projectiles: this.projectiles,
      scorchDecals: this.scorchDecals,
      slashEffects: this.slashEffects,
      particles: this.particles,
      weatherParticles: this.weatherParticles,
      weatherKind: this.activeWeatherVisual,
      weatherIntensity: this.weatherIntensity,
      floatingTexts: this.floatingTexts,
      aimWorldX: this.aimWorldX,
      aimWorldY: this.aimWorldY,
      showReticle: this.phase === 'playing',
      evolution: this.evolution,
      appearance: this.appearance,
    });
    this.ctx.restore();

    if (this.minimapCanvas && this.minimapCtx && this.phase === 'playing') {
      renderMinimap(
        this.minimapCtx,
        this.minimapCanvas.width,
        this.player,
        this.activeChunks,
        this.enemies,
        this.eggs,
        this.hatchlings,
        this.nest
      );
    }
  }
}
