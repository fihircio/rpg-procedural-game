import { SoundEngine } from './audio';
import { renderGameScene, renderMinimap } from './renderer';
import {
  calculateDayNumber,
  calculateThreatLevel,
  canLayBroodEgg,
  CHUNK_SIZE,
  clamp,
  EGG_HUNGER_COST,
  getBiomeDisplayName,
  getWeatherModifiers,
  isTargetInCone,
  lerp,
  lerpAngle,
  MAX_CONCURRENT_ATTACKERS,
  pickBiomeWeather,
  resolveCircleObstaclePush,
  SLASH_ARC_RAD,
  SLASH_COOLDOWN,
  stepSurvivalResources,
  THERMAL_HALF_ANGLE,
  THERMAL_RANGE,
} from './rules';
import {
  BroodEgg,
  Enemy,
  EnemyKind,
  FloatingText,
  GamePhase,
  Hatchling,
  HudSnapshot,
  Particle,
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
  purchaseUpgrade,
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
  private spawnTimer = 2.5;
  private ambientTimer = 0.25;
  private hudSyncTimer = 0;

  private chunks = new Map<string, WorldChunk>();
  private activeChunks: WorldChunk[] = [];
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

    const prevGrowth = this.evolution.bodyGrowth;
    this.evolution = res.nextState;
    this.biomass = res.nextBiomass;

    if (this.evolution.bodyGrowth > prevGrowth) {
      const matStats = computeMatriarchStats(this.evolution, this.appearance);
      const nextMaxHp = 100 + matStats.maxHpBonus;
      const gained = Math.max(0, nextMaxHp - this.player.maxHp);
      this.player.maxHp = nextMaxHp;
      this.player.hp = clamp(this.player.hp + gained, 0, this.player.maxHp);
      this.player.ghostHp = Math.max(this.player.ghostHp, this.player.hp);
      this.player.radius = 21 * matStats.radiusMultiplier;
    }

    if (id === 'broodDps') {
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
    this.spawnFloatingText(this.player.x, this.player.y - 40, 'Evolved!', '#67e8f9', 1.15);
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
    return true;
  }

  public setAppearance(next: CharacterAppearance): void {
    this.appearance = sanitizeAppearance(next);
    this.saveAppearance(this.appearance);
    this.callbacks.onAppearanceChange?.(this.appearance);
  }

  public resetAppearance(): void {
    this.setAppearance(createDefaultAppearance());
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
    this.evolution = createInitialEvolutionState();
    this.kills = 0;
    this.hatchlingsHatched = 0;
    this.lastDamageSource = 'Jungle Predators';
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.spawnTimer = 3.2;
    this.chunks.clear();
    this.activeChunks = [];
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
      squashX: 1,
      squashY: 1,
      hurtShake: 0,
    };

    this.cameraX = 0;
    this.cameraY = 0;
    this.aimWorldX = 140;
    this.aimWorldY = 0;

    this.ensureChunksAround(0, 0);
    // Spawn 2 early scouts outside immediate safe ring so exploration feels alive
    this.spawnEnemyAtRing(530, 'stalker');
    this.spawnEnemyAtRing(610, 'stalker');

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
    return {
      x: this.cameraX - this.viewW * 0.5 + sx,
      y: this.cameraY - this.viewH * 0.5 + sy,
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

    if (code === 'KeyR' && (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'gameover')) {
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

    // Smooth camera follow with slight aim lead
    const targetCamX = this.player.x + Math.cos(this.player.angle) * 32;
    const targetCamY = this.player.y + Math.sin(this.player.angle) * 32;
    this.cameraX = lerp(this.cameraX, targetCamX, Math.min(1, dt * 8));
    this.cameraY = lerp(this.cameraY, targetCamY, Math.min(1, dt * 8));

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

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.slashCooldown = Math.max(0, p.slashCooldown - dt);
    p.slashTimer = Math.max(0, p.slashTimer - dt);
    p.eggCooldown = Math.max(0, p.eggCooldown - dt);
    this.mouseLeftBuffered = Math.max(0, this.mouseLeftBuffered - dt);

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
    const baseSpeed = p.isBreathing ? 215 : 275;
    const moveSpeed = baseSpeed * weatherMods.moveSpeedMultiplier;
    p.vx = lerp(p.vx, ix * moveSpeed, Math.min(1, dt * 14));
    p.vy = lerp(p.vy, iy * moveSpeed, Math.min(1, dt * 14));

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Obstacle collision resolution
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

    const speed = Math.hypot(p.vx, p.vy);
    p.gaitPhase += (speed * dt) / 14;
    p.tailPhase += dt * (2.6 + speed * 0.018);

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

    // Thermal Breath intent
    const wantBreath =
      this.mouseRightHeld || this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight');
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
    if (surv.starving && p.hp < prevHp) {
      this.lastDamageSource = 'Starvation';
    }

    // Claw / Bite Melee Slash (Left click or Space)
    if (this.justPressed.has('Space')) {
      this.mouseLeftBuffered = 0.12;
    }
    if ((this.mouseLeftBuffered > 0 || this.mouseLeftHeld) && p.slashCooldown <= 0) {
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
    }

    // Lay Brood Egg (E or F)
    if (this.justPressed.has('KeyE') || this.justPressed.has('KeyF')) {
      this.tryLayBroodEgg();
    }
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
        this.damageEnemy(en, dmg, p.angle, 320, false);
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
          this.damageProp(chunk, i, 24 + Math.round(matStats.slashDamageBonus * 0.5));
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
    const count = Math.min(2, Math.max(1, Math.round(dt * 65)));
    const ox = p.x + Math.cos(p.angle) * 28;
    const oy = p.y + Math.sin(p.angle) * 28;
    for (let i = 0; i < count; i++) {
      const a = p.angle + (Math.random() * 2 - 1) * THERMAL_HALF_ANGLE * 0.9;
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
    const ox = p.x + Math.cos(p.angle) * 20;
    const oy = p.y + Math.sin(p.angle) * 20;

    // Leave glowing scorch/acid puddle along cone
    if (this.scorchDecals.length < 36) {
      const dist = 95 + Math.random() * (THERMAL_RANGE * 0.55);
      const a = p.angle + (Math.random() - 0.5) * THERMAL_HALF_ANGLE;
      this.scorchDecals.push({
        id: this.nextEntityId++,
        x: ox + Math.cos(a) * dist,
        y: oy + Math.sin(a) * dist,
        radius: 26 + Math.random() * 14,
        life: 3.4,
        maxLife: 3.4,
        tickTimer: 0.15,
        kind: 'thermal',
      });
    }

    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (
        isTargetInCone(
          ox,
          oy,
          p.angle,
          THERMAL_RANGE,
          THERMAL_HALF_ANGLE,
          en.x,
          en.y,
          en.radius
        )
      ) {
        // Thermal breath melts armor!
        en.armor = Math.max(0, en.armor - 0.12);
        en.burnTimer = 2.6;
        this.damageEnemy(en, 9, p.angle, 65, true);
      }
    }

    for (const chunk of this.activeChunks) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (!prop.destructible) continue;
        if (
          isTargetInCone(
            ox,
            oy,
            p.angle,
            THERMAL_RANGE,
            THERMAL_HALF_ANGLE,
            prop.x,
            prop.y,
            prop.radius
          )
        ) {
          this.damageProp(chunk, i, 7);
        }
      }
    }
  }

  private tryLayBroodEgg(): void {
    const p = this.player;
    const broodStats = computeBroodStats(this.evolution);
    if (!canLayBroodEgg(p.hunger, this.eggs.length, this.hatchlings.length, p.eggCooldown, broodStats.maxBrood)) {
      if (this.eggs.length + this.hatchlings.length >= broodStats.maxBrood) {
        this.spawnFloatingText(p.x, p.y - 34, 'Brood Full', '#7dd3fc', 0.9);
      } else if (p.hunger < EGG_HUNGER_COST + 4) {
        this.spawnFloatingText(p.x, p.y - 34, 'Need Hunger', '#fbbf24', 0.9);
      }
      return;
    }

    p.hunger = clamp(p.hunger - EGG_HUNGER_COST, 0, p.maxHunger);
    p.eggCooldown = 0.65;
    p.squashX = 0.86;
    p.squashY = 1.18;

    const ex = p.x - Math.cos(p.bodyAngle) * 28;
    const ey = p.y - Math.sin(p.bodyAngle) * 28;
    this.eggs.push({
      id: this.nextEntityId++,
      x: ex,
      y: ey,
      radius: 13,
      age: 0,
      hatchTime: broodStats.eggHatchTime,
      pulsePhase: Math.random() * Math.PI * 2,
    });

    this.audio.playEggLay();
    for (let i = 0; i < 10; i++) {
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
        color: '#67e8f9',
        alpha: 0.9,
        maxLife: 0.4,
        gravity: 110,
        kind: 'circle',
      });
    }
    this.emitHud();
  }

  private updateEggsAndHatchlings(dt: number): void {
    const broodStats = computeBroodStats(this.evolution);
    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const egg = this.eggs[i];
      egg.age += dt;
      if (egg.age >= egg.hatchTime) {
        this.eggs.splice(i, 1);
        this.hatchlingsHatched += 1;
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
        });
        this.audio.playHatch();
        this.spawnFloatingText(egg.x, egg.y - 22, 'Hatched!', '#67e8f9', 1.0);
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
        for (let k = 0; k < 14; k++) {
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

    // Update Hatchlings AI
    for (let i = this.hatchlings.length - 1; i >= 0; i--) {
      const h = this.hatchlings[i];
      h.life -= dt;
      h.attackCooldown = Math.max(0, h.attackCooldown - dt);
      h.hitFlash = Math.max(0, h.hitFlash - dt);

      if (h.hp <= 0 || h.life <= 0) {
        this.hatchlings.splice(i, 1);
        this.emitHud();
        continue;
      }

      // Find nearest living enemy within 420px
      let targetEnemy: Enemy | null = null;
      let bestDist = 420 * 420;
      for (const en of this.enemies) {
        if (en.aiState === 'ko') continue;
        const d2 = (en.x - h.x) ** 2 + (en.y - h.y) ** 2;
        if (d2 < bestDist) {
          bestDist = d2;
          targetEnemy = en;
        }
      }

      let tx = this.player.x + Math.cos(h.id * 1.9 + this.time) * 58;
      let ty = this.player.y + Math.sin(h.id * 1.9 + this.time) * 58;
      let speed = broodStats.followSpeed;

      if (targetEnemy) {
        tx = targetEnemy.x;
        ty = targetEnemy.y;
        speed = broodStats.chaseSpeed;
      }

      const dx = tx - h.x;
      const dy = ty - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 14) {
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

      // Bite attack on target enemy
      if (targetEnemy && d <= h.radius + targetEnemy.radius + 14 && h.attackCooldown <= 0) {
        h.attackCooldown = broodStats.attackCooldown;
        const biteAngle = Math.atan2(targetEnemy.y - h.y, targetEnemy.x - h.x);
        this.damageEnemy(targetEnemy, broodStats.damage, biteAngle, 95, true);
        this.spawnParticle({
          x: (h.x + targetEnemy.x) * 0.5,
          y: (h.y + targetEnemy.y) * 0.5,
          z: 8,
          vx: 0,
          vy: 0,
          vz: 0,
          size: 16,
          color: '#67e8f9',
          alpha: 0.9,
          maxLife: 0.2,
          gravity: 0,
          kind: 'ring',
        });
      }
    }
  }

  private damageProp(chunk: WorldChunk, propIndex: number, dmg: number): void {
    const prop = chunk.props[propIndex];
    prop.hp -= dmg;
    prop.hitFlash = 0.08;
    this.audio.playSplinter();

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
      this.score += 15;
      this.biomass += 3;
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      this.spawnFloatingText(prop.x, prop.y - 16, '+15 · +3 Bio', '#fbbf24', 0.9);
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
      // Chance to drop wild berry from smashed crate
      if (Math.random() < 0.65) {
        chunk.pickups.push({
          id: this.nextEntityId++,
          kind: 'berry',
          x: prop.x,
          y: prop.y,
          radius: 13,
          hungerRestore: 18,
          hpRestore: 8,
          scoreValue: 15,
          biomassValue: 4,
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
    quiet: boolean
  ): void {
    if (en.aiState === 'ko') return;
    en.hp -= dmg;
    en.hitFlash = 0.08;
    en.vx += Math.cos(hitAngle) * knockback;
    en.vy += Math.sin(hitAngle) * knockback;

    this.spawnFloatingText(
      en.x + (Math.random() - 0.5) * 14,
      en.y - en.radius - 8,
      `-${dmg}`,
      en.burnTimer > 0 ? '#fb923c' : '#fef08a',
      dmg >= 25 ? 1.15 : 0.95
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
      en.koDuration = 0.36;
      en.koTimer = 0.36;
      this.kills += 1;
      this.bestiary = recordFaunaKill(this.bestiary, en.kind, this.elapsedSec);
      this.saveBestiary(this.bestiary);
      this.callbacks.onBestiaryChange?.(this.bestiary);
      const pts = en.kind === 'brute' ? 120 : en.kind === 'spitter' ? 75 : 50;
      const killBio = en.kind === 'brute' ? 10 : en.kind === 'spitter' ? 6 : 4;
      this.score += pts;
      this.biomass += killBio;
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBestScore(this.bestScore);
      }
      this.spawnFloatingText(en.x, en.y - 26, `+${pts} · +${killBio} Bio`, '#34d399', 1.1);

      // Drop glowing nutrient morsel
      const pcx = Math.floor(en.x / CHUNK_SIZE);
      const pcy = Math.floor(en.y / CHUNK_SIZE);
      const ch = this.chunks.get(`${pcx},${pcy}`) || this.activeChunks[0];
      if (ch) {
        ch.pickups.push({
          id: this.nextEntityId++,
          kind: 'nutrient',
          x: en.x,
          y: en.y,
          radius: 13,
          hungerRestore: en.kind === 'brute' ? 32 : 20,
          hpRestore: en.kind === 'brute' ? 16 : 9,
          scoreValue: 25,
          biomassValue: en.kind === 'brute' ? 18 : 10,
          bobPhase: Math.random() * Math.PI * 2,
          ttl: 30,
        });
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

  private damagePlayer(amount: number, sourceName: string, knockAngle: number, knockForce: number): void {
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
    this.emitHud();
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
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

      // Despawn very distant offscreen enemies to keep action dense around player
      const distToPlayer = Math.hypot(p.x - en.x, p.y - en.y);
      if (distToPlayer > 1450) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (distToPlayer <= 440 && !this.bestiary[en.kind].discovered) {
        this.tryUnlockBestiary(en.kind);
      }

      // Burn DoT from Thermal Breath
      if (en.burnTimer > 0) {
        en.burnTimer -= dt;
        en.burnTickTimer -= dt;
        if (en.burnTickTimer <= 0) {
          en.burnTickTimer = 0.45;
          this.damageEnemy(en, 6, en.angle + Math.PI, 15, true);
          if (en.hp <= 0) continue;
        }
      }

      const angleToPlayer = Math.atan2(p.y - en.y, p.x - en.x);
      en.stateTimer -= dt;

      if (en.kind === 'vine') {
        // Stationary ambush hazard vine
        if (en.aiState === 'patrol') {
          if (distToPlayer < 175 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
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
            // Fire 4 radial thorns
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
        // Policy 1: Swift Flanker / Orbiter that circles then telegraphs a fast pounce lunge
        if (en.aiState === 'approach' || en.aiState === 'orbit') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 8));
          let desiredVx = 0;
          let desiredVy = 0;
          if (distToPlayer > 175) {
            desiredVx = Math.cos(angleToPlayer) * en.speed;
            desiredVy = Math.sin(angleToPlayer) * en.speed;
            en.aiState = 'approach';
          } else {
            // Orbit around player
            en.aiState = 'orbit';
            const tang = angleToPlayer + (Math.PI * 0.48) * en.orbitDir;
            desiredVx = Math.cos(tang) * en.speed * 0.92;
            desiredVy = Math.sin(tang) * en.speed * 0.92;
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
          en.vx = lerp(en.vx, desiredVx, Math.min(1, dt * 8));
          en.vy = lerp(en.vy, desiredVy, Math.min(1, dt * 8));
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
          }
        } else if (en.aiState === 'lunge') {
          if (distToPlayer <= p.radius + en.radius + 6) {
            this.damagePlayer(en.damage, 'Jungle Stalker', en.angle, 220);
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
        // Policy 2: Armored Heavy Charger / Ground Slammer
        if (en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 4.5));
          en.vx = lerp(en.vx, Math.cos(angleToPlayer) * en.speed, Math.min(1, dt * 5));
          en.vy = lerp(en.vy, Math.sin(angleToPlayer) * en.speed, Math.min(1, dt * 5));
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
            // Ground slam shockwave
            this.trauma = Math.min(1, this.trauma + 0.25);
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
              this.damagePlayer(en.damage, 'Ironclad Brute', angleToPlayer, 360);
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
        // Policy 3: Ranged Kiter maintaining optimal distance and firing telegraphed acid spores
        if (en.aiState === 'kite') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 7));
          let moveAngle = angleToPlayer;
          let moveMult = 0.4;
          if (distToPlayer < 190) {
            moveAngle = angleToPlayer + Math.PI; // retreat
            moveMult = 1.05;
          } else if (distToPlayer > 330) {
            moveAngle = angleToPlayer;
            moveMult = 0.9;
          } else {
            moveAngle = angleToPlayer + (Math.PI * 0.5) * en.orbitDir;
            moveMult = 0.7;
          }
          en.vx = lerp(en.vx, Math.cos(moveAngle) * en.speed * moveMult, Math.min(1, dt * 6));
          en.vy = lerp(en.vy, Math.sin(moveAngle) * en.speed * moveMult, Math.min(1, dt * 6));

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
      }

      en.x += en.vx * dt;
      en.y += en.vy * dt;
      en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 12;

      // Keep enemies from overlapping solid obstacles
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

      if (pr.fromEnemy && Math.hypot(pr.x - p.x, pr.y - p.y) <= pr.radius + p.radius) {
        this.damagePlayer(
          pr.damage,
          pr.kind === 'spore' ? 'Spore Spitter' : 'Hazard Vine',
          Math.atan2(pr.vy, pr.vx),
          140
        );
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
        if (d.kind === 'thermal') {
          for (const en of this.enemies) {
            if (en.aiState === 'ko') continue;
            if (Math.hypot(en.x - d.x, en.y - d.y) <= d.radius + en.radius * 0.6) {
              this.damageEnemy(en, 4, en.angle + Math.PI, 10, true);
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
        // Gentle magnetic pull when very close
        if (d < 68 && d > 1) {
          pk.x += ((p.x - pk.x) / d) * 140 * dt;
          pk.y += ((p.y - pk.y) / d) * 140 * dt;
        }
        if (d <= p.radius + pk.radius + 8) {
          const bioGain =
            pk.biomassValue ??
            (pk.kind === 'nutrient' ? 10 : pk.kind === 'fruit' ? 9 : pk.kind === 'tuber' ? 6 : 4);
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
            `+${pk.hungerRestore} Food · +${bioGain} Bio`,
            '#4ade80',
            0.95
          );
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
              color: pk.kind === 'fruit' ? '#fbbf24' : '#4ade80',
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

    this.spawnEnemyAtRing(440 + Math.random() * 200, kind);
  }

  private spawnEnemyAtRing(ringRadius: number, kind: EnemyKind): void {
    const a = Math.random() * Math.PI * 2;
    const x = this.player.x + Math.cos(a) * ringRadius;
    const y = this.player.y + Math.sin(a) * ringRadius;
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
    } else if (kind === 'vine') {
      hp = 54 * scale;
      speed = 0;
      damage = 11;
      radius = 20;
      aiState = 'patrol';
    }

    this.enemies.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: Math.atan2(this.player.y - y, this.player.x - x),
      radius,
      hp: Math.round(hp),
      maxHp: Math.round(hp),
      armor,
      speed,
      damage,
      aiState,
      stateTimer: 0.7 + Math.random() * 0.8,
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
    scale = 1
  ): void {
    const ft = this.floatingTexts[this.floatTextCursor];
    this.floatTextCursor = (this.floatTextCursor + 1) % this.floatingTexts.length;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vy = -34;
    ft.text = text;
    ft.color = color;
    ft.life = 0.85;
    ft.maxLife = 0.85;
    ft.scale = scale;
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
      ft.y += ft.vy * dt;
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
      eggCount: this.eggs.length,
      maxBrood: broodStats.maxBrood,
      biomass: this.biomass,
      evolution: this.evolution,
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
        broodStats.maxBrood
      ),
      eggCooldownRatio: 1 - clamp(p.eggCooldown / 0.65, 0, 1),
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
      shakeX,
      shakeY,
      viewW: this.viewW,
      viewH: this.viewH,
      chunks: this.activeChunks,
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
        this.hatchlings
      );
    }
  }
}
