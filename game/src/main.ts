import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type {
  BotDifficulty,
  CombatantStats,
  CustomizableWeaponId,
  FootstepSurface,
  GameStateSnapshot,
  GrenadeId,
  HitMarkerKind,
  KillFeedEntry,
  Language,
  MapId,
  RoundPhase,
  SkinId,
  SpottedEnemy,
  Team,
  WeaponId,
  WeaponSkinLoadout,
  WeaponSlot,
  WeatherMode,
} from './types';
import {
  getSkinText,
  getWeaponName,
  loadLanguage,
  loadLanguageSync,
  saveLanguage,
  UI_STRINGS,
} from './i18n';
import { BUY_CATALOG, WEAPONS, type BuyMenuItem } from './weapons';
import { createRetroTextures, type RetroTextures } from './textures';
import {
  buildMap,
  detectSurfaceAt,
  findShortestPath,
  getGroundHeightAt,
  isPointInZone,
  MAP_CATALOG,
  type GameMapData,
} from './map';
import {
  createProceduralEnvMap,
  createSkyDome,
  updateSkyDome,
  type SkyDomeHandle,
} from './mapDetails';
import { SoundManager } from './audio';
import { WeaponViewmodel } from './viewmodel';
import {
  createDefaultSkinLoadout,
  CUSTOMIZABLE_WEAPONS,
  isCustomizableWeapon,
  loadSkinLoadout,
  loadSkinLoadoutSync,
  saveSkinLoadout,
  SKIN_BY_ID,
} from './skins';
import { InventoryWeaponPreview } from './inventoryPreview';
import {
  ANGREIFER_STRATEGY_LABELS,
  assignBotRoundGoal,
  assignPostPlantGuardSpot,
  BOT_DIFFICULTY_CONFIGS,
  botAutoBuy,
  checkBotBombZone,
  chooseTacticalSmokeTarget,
  computeBotSteering,
  createBotEntity,
  findNearbyCoverPosition,
  getBotName,
  hasLineOfSight,
  lerpAngle,
  loadBotDifficulty,
  loadBotDifficultySync,
  pickRoundStrategies,
  probeObstacleClearance,
  resetBotRig,
  resolveBotSeparation,
  resolveCircleColliders,
  saveBotDifficulty,
  triggerBotDelayedExecute,
  triggerBotFlinch,
  updateBotAnimation,
  VERTEIDIGER_SETUP_LABELS,
  type AngreiferStrategy,
  type BotEntity,
  type VerteidigerSetup,
} from './bots';
import { RetroHud, type BuyMenuOwnership } from './hud';
import { ImpactVfxSystem, type SurfaceType } from './vfx';
import {
  getWeatherDisplayLabel,
  loadWeatherMode,
  loadWeatherModeSync,
  saveWeatherMode,
  WeatherSystem,
} from './weather';

// ============================================================================
// CONSTANTS
// ============================================================================
const FREEZE_TIME = 5.0;
const ROUND_TIME = 105.0; // 1:45
const BUY_WINDOW_LIVE = 15.0;
const ROUND_END_TIME = 4.0;
const BOMB_TIMER_DURATION = 35.0;
const PLANT_DURATION = 3.0;
const DEFUSE_DURATION = 6.0;
const DEFUSE_DURATION_KIT = 3.0;
const WIN_ROUNDS = 8;

const PLAYER_RADIUS = 0.42;
const STAND_EYE_Y = 1.62;
const CROUCH_EYE_Y = 1.12;
const GRAVITY = 22.0;
const JUMP_SPEED = 7.6;
const BASE_RUN_SPEED = 6.8;
const WALK_SPEED_MULT = 0.52;
const CROUCH_SPEED_MULT = 0.48;

interface TracerVfx {
  line: THREE.Line;
  life: number;
}

interface ImpactDecal {
  mesh: THREE.Mesh;
  life: number;
}

interface ActiveGrenade {
  type: 'he' | 'smoke';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  bounceCooldown: number;
  ownerStats: CombatantStats;
}

class TaktikGefechtGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private timer = new THREE.Timer();
  private textures: RetroTextures;
  private currentMapId: MapId = 'rs_wueste';
  private map: GameMapData;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private skyDome: SkyDomeHandle;
  private interiorLights: THREE.PointLight[] = [];
  private sound = new SoundManager();
  private viewmodel = new WeaponViewmodel();
  private hud: RetroHud;

  // Loaded GLB templates
  private tplAngreifer: THREE.Group | null = null;
  private tplVerteidiger: THREE.Group | null = null;
  private tplC4: THREE.Group | null = null;

  // Match & Round state
  private screen: 'title' | 'playing' | 'gameover' = 'title';
  private paused = false;
  private round = 1;
  private phase: RoundPhase = 'FREEZETIME';
  private phaseTimer = FREEZE_TIME;
  private liveElapsed = 0;
  private scoreAngreifer = 0;
  private scoreVerteidiger = 0;
  private lossStreakAng = 0;
  private lossStreakVer = 0;
  private titleOrbitAngle = 0.4;

  // Player state
  private playerStats: CombatantStats = {
    id: 'player',
    name: 'DU (SPIELER)',
    team: 'angreifer',
    isPlayer: true,
    alive: true,
    hp: 100,
    armor: 0,
    hasHelmet: false,
    hasDefuseKit: false,
    money: 800,
    kills: 0,
    deaths: 0,
    hasBomb: false,
  };
  private playerPos = new THREE.Vector3(0, 0, 29.5);
  private playerVel = new THREE.Vector3();
  private playerOnGround = true;
  private playerEyeY = STAND_EYE_Y;
  private playerYaw = 0;
  private playerPitch = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private recoilSpread = 0;
  private landingSpread = 0;
  private sprayIndex = 0;
  private timeSinceLastShot = 10;
  private currentSpread = 0;
  private currentCrosshairPx = 4;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private reloadDuration = 0;
  private stepTimer = 0;
  private stepSide = 1;
  private playerSurface: FootstepSurface = 'stone';
  private scopeLevel: 0 | 1 | 2 = 0;
  private boltCycleTimer = 0;
  private viewBobPhase = 0;
  private cameraRoll = 0;
  private cameraShake = 0;
  private concussionRoll = 0;
  private concussionPitch = 0;
  private microShake = 0;
  private shakeTime = 0;
  private punchPitch = 0;
  private punchYaw = 0;
  private punchRoll = 0;
  private landDip = 0;
  private jumpBufferTimer = 0;
  private mouseDeltaX = 0;
  private mouseDeltaY = 0;

  // Player inventory per slot
  private slotWeapons: Partial<Record<WeaponSlot, WeaponId>> = {
    2: 'p9_taktik',
    3: 'kampfmesser',
  };
  private ownedGrenades: Record<GrenadeId, number> = {
    he_granate: 0,
    rauch_granate: 0,
  };
  private selectedGrenade: GrenadeId = 'he_granate';
  private ammoInMag: Partial<Record<WeaponId, number>> = { p9_taktik: 12 };
  private ammoReserve: Partial<Record<WeaponId, number>> = { p9_taktik: 48 };
  private activeSlot: WeaponSlot = 2;
  private prevSlot: WeaponSlot = 2;

  // Bomb state
  private bombPlanted = false;
  private bombSite: 'A' | 'B' | null = null;
  private bombTimer = BOMB_TIMER_DURATION;
  private bombPos = new THREE.Vector3();
  private bombDroppedPos: THREE.Vector3 | null = null;
  private bombDroppedSpotted = false;
  private droppedBombMesh: THREE.Group | null = null;
  private bombBeepTimer = 0;
  private bombMesh: THREE.Group | null = null;
  private bombLight: THREE.PointLight;
  private explosionLightTimer = 0;
  private plantProgress = 0;
  private defuseProgress = 0;

  // Entities & VFX
  private bots: BotEntity[] = [];
  private roundAngStrategy: AngreiferStrategy = 'a_split';
  private roundVerSetup: VerteidigerSetup = 'setup_2_1_2';
  private roundTacticSite: 'A' | 'B' = 'A';
  private roundElapsed = 0;
  private delayedExecuteTime = 10.0;
  private delayedExecuteTriggered = false;
  private ctGunfireHeatA = 0;
  private ctGunfireHeatB = 0;
  private spottedEnemies = new Map<string, SpottedEnemy>();
  private spotCheckTimer = 0;
  private tracers: TracerVfx[] = [];
  private decals: ImpactDecal[] = [];
  private impactVfx: ImpactVfxSystem;
  private grenades: ActiveGrenade[] = [];
  private killfeed: KillFeedEntry[] = [];
  private spectateBotIndex = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private mouseShotConsumed = false;
  private pointerLocked = false;
  private buyMenuOpen = false;
  private inventoryOpen = false;
  private pauseMenuOpen = false;
  private returnToPauseMenuAfterInventory = false;
  private scoreboardOpen = false;
  private raycaster = new THREE.Raycaster();

  // Weapon skins & 3D inventory preview
  private weaponSkins: WeaponSkinLoadout = loadSkinLoadoutSync();
  private botDifficulty: BotDifficulty = loadBotDifficultySync();
  private weatherMode: WeatherMode = loadWeatherModeSync();
  private language: Language = loadLanguageSync();
  private weatherSystem: WeatherSystem;
  private inventorySelectedWeapon: CustomizableWeaponId = 'ak_74m';
  private inventoryPreview: InventoryWeaponPreview;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8fb8d6);
    this.scene.fog = new THREE.Fog(0xdcc59e, 46, 132);
    this.scene.environment = createProceduralEnvMap(this.renderer);
    this.scene.environmentIntensity = 0.42;

    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);

    this.camera = new THREE.PerspectiveCamera(90, window.innerWidth / window.innerHeight, 0.08, 300);
    this.camera.rotation.order = 'YXZ';
    this.camera.add(this.viewmodel.root);
    this.scene.add(this.camera);

    // Fixed lighting rig (constant light count across map switches for WebGL2 shader stability)
    this.hemiLight = new THREE.HemisphereLight(0xaad4f5, 0x8f6f44, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe8bd, 2.85);
    this.sunLight.position.set(42, 48, 28);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 180;
    this.sunLight.shadow.camera.left = -62;
    this.sunLight.shadow.camera.right = 62;
    this.sunLight.shadow.camera.top = 62;
    this.sunLight.shadow.camera.bottom = -62;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);

    // 2 pooled interior point lights (always visible=true; total scene lights <= 4 for PBR speed)
    for (let i = 0; i < 2; i++) {
      const pl = new THREE.PointLight(0xffc670, 0, 26);
      pl.position.set(0, 4, 0);
      this.scene.add(pl);
      this.interiorLights.push(pl);
    }

    // Pooled bomb LED / explosion flash point light (kept visible=true, intensity toggled for shader stability)
    this.bombLight = new THREE.PointLight(0xff2211, 0, 8);
    this.scene.add(this.bombLight);

    // Dynamic atmospheric weather (dust haze, mist, coastal rain)
    this.weatherSystem = new WeatherSystem(this.scene);
    this.weatherSystem.setMode(this.weatherMode);

    // Build initial map (rs_wueste)
    this.textures = createRetroTextures();
    this.map = buildMap(this.currentMapId, this.textures);
    this.scene.add(this.map.group);
    this.applyMapEnvironment(this.map);

    // Pooled retro impact decals, dust puffs, debris & blood splatters
    this.impactVfx = new ImpactVfxSystem(this.scene);

    // Apply initial weapon skins and create 3D inventory turntable preview
    this.viewmodel.applySkinLoadout(this.weaponSkins);
    const invCanvas = document.getElementById('inv-preview-canvas') as HTMLCanvasElement;
    this.inventoryPreview = new InventoryWeaponPreview(this.viewmodel, invCanvas);
    this.inventoryPreview.setWeaponAndSkin(
      this.inventorySelectedWeapon,
      this.weaponSkins[this.inventorySelectedWeapon]
    );

    // Init HUD
    this.playerStats.name = UI_STRINGS[this.language].playerName;
    this.hud = new RetroHud(
      (team) => this.startMatch(team),
      (mapId) => this.selectMap(mapId),
      (difficulty) => this.selectBotDifficulty(difficulty),
      (mode) => this.selectWeatherMode(mode),
      (lang) => this.selectLanguage(lang),
      (item) => this.tryBuyItem(item),
      () => this.setBuyMenu(false),
      () => this.requestPointerLock(),
      () => this.startMatch(this.playerStats.team),
      () => this.returnToMenu(),
      () => this.setInventoryOpen(true),
      () => this.setInventoryOpen(false),
      (wid) => this.selectInventoryWeapon(wid),
      (wid, sid) => this.equipWeaponSkin(wid, sid),
      (sid) => this.applySkinToAllWeapons(sid),
      () => this.resetAllSkins(),
      () => this.setPauseMenuOpen(true),
      () => this.setPauseMenuOpen(false),
      () => this.setInventoryOpen(true, true),
      () => {
        if (this.canPlayerBuy()) {
          this.setPauseMenuOpen(false);
          this.setBuyMenu(true);
        }
      }
    );
    this.hud.setMapInfo(this.map);
    this.hud.setBotDifficulty(this.botDifficulty);
    this.hud.setWeatherMode(this.weatherMode, getWeatherDisplayLabel(this.map.id, this.weatherMode));
    this.hud.refreshBuyMenuSkins(this.weaponSkins);
    this.hud.setLanguage(this.language);

    this.bindEvents();
    this.onResize();
    this.registerWindowHandle();
    void this.initAssetsAndStartLoop();
  }

  private applyMapEnvironment(map: GameMapData): void {
    (this.scene.background as THREE.Color).setHex(map.skyColor);
    updateSkyDome(this.skyDome, map.skyPalette);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(map.fogColor);
    fog.near = map.fogNear;
    fog.far = map.fogFar;

    this.hemiLight.color.setHex(map.hemiSky);
    this.hemiLight.groundColor.setHex(map.hemiGround);
    this.hemiLight.intensity = map.hemiIntensity;

    this.sunLight.color.setHex(map.sunColor);
    this.sunLight.intensity = map.sunIntensity;
    this.sunLight.position.set(map.sunPos[0], map.sunPos[1], map.sunPos[2]);

    for (let i = 0; i < this.interiorLights.length; i++) {
      const pl = this.interiorLights[i];
      const spec = map.interiorLights[i];
      if (spec) {
        pl.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
        pl.color.setHex(spec.color);
        pl.intensity = spec.intensity;
        pl.distance = spec.distance;
      } else {
        pl.intensity = 0;
      }
    }

    this.weatherSystem.configureForMap(map);
  }

  public selectMap(mapId: MapId): void {
    if (this.currentMapId === mapId && this.map) {
      this.hud.setMapInfo(this.map);
      this.hud.setWeatherMode(this.weatherMode, getWeatherDisplayLabel(this.map.id, this.weatherMode));
      return;
    }
    this.currentMapId = mapId;

    // Dispose geometries/materials of old map group (preserve shared textures)
    if (this.map) {
      this.scene.remove(this.map.group);
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      this.map.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
            disposedGeos.add(mesh.geometry);
            mesh.geometry.dispose();
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (!disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        }
      });
    }

    this.map = buildMap(mapId, this.textures);
    this.scene.add(this.map.group);
    this.applyMapEnvironment(this.map);
    this.impactVfx.resetRound();
    this.hud.setMapInfo(this.map);
    this.hud.setWeatherMode(this.weatherMode, getWeatherDisplayLabel(this.map.id, this.weatherMode));

    if (this.screen === 'playing' || this.screen === 'gameover') {
      this.startMatch(this.playerStats.team);
    }
  }

  public selectBotDifficulty(difficulty: BotDifficulty): void {
    this.botDifficulty = difficulty;
    this.hud.setBotDifficulty(difficulty);
    this.sound.play2D('ui_buy', 0.35, 0.04);
    void saveBotDifficulty(difficulty);
  }

  public selectWeatherMode(mode: WeatherMode): void {
    this.weatherMode = mode;
    this.weatherSystem.setMode(mode);
    const label = getWeatherDisplayLabel(this.map.id, mode);
    this.hud.setWeatherMode(mode, label);
    if (mode === 'aus') {
      this.sound.setWeatherAudio('none', 0, false);
    }
    this.sound.play2D('ui_buy', 0.35, 0.04);
    void saveWeatherMode(mode);
  }

  public selectLanguage(lang: Language): void {
    this.language = lang;
    this.playerStats.name = UI_STRINGS[lang].playerName;
    this.hud.setLanguage(lang);
    this.sound.play2D('ui_buy', 0.35, 0.04);
    void saveLanguage(lang);
  }

  public returnToMenu(): void {
    this.screen = 'title';
    this.returnToPauseMenuAfterInventory = false;
    this.setPauseMenuOpen(false);
    this.setBuyMenu(false);
    this.setInventoryOpen(false);
    this.hud.setScoreboardOpen(false);
    this.hud.hideMatchEnd();
    this.hud.hideRoundBanner();
    this.hud.clearHitMarker();
    this.hud.showPointerHint(false);
    this.hud.showTitle(true);
    this.setScopeLevel(0);
    this.microShake = 0;
    this.punchPitch = 0;
    this.punchYaw = 0;
    this.punchRoll = 0;
    this.explosionLightTimer = 0;
    this.bombLight.intensity = 0;
    this.sound.resetConcussion();
    document.exitPointerLock?.();
  }

  private setPauseMenuOpen(open: boolean): void {
    if (open && this.screen !== 'playing') return;
    this.pauseMenuOpen = open;
    if (open) {
      if (this.buyMenuOpen) {
        this.buyMenuOpen = false;
        this.hud.setBuyMenuOpen(false, this.playerStats.money, this.getBuyOwnership());
      }
      if (this.inventoryOpen) {
        this.inventoryOpen = false;
        this.hud.setInventoryOpen(false, this.inventorySelectedWeapon, this.weaponSkins);
      }
      this.keys.clear();
      this.mouseDown = false;
      document.exitPointerLock?.();
    }
    this.hud.setPauseMenuOpen(open, this.playerStats.team, this.round, this.canPlayerBuy());
    if (!open && this.screen === 'playing' && !this.buyMenuOpen && !this.inventoryOpen && this.playerStats.alive) {
      this.requestPointerLock();
    }
    this.updatePointerHint();
  }

  private setInventoryOpen(open: boolean, fromPauseMenu = false): void {
    this.inventoryOpen = open;
    if (open) {
      this.returnToPauseMenuAfterInventory = fromPauseMenu;
      if (this.pauseMenuOpen) {
        this.pauseMenuOpen = false;
        this.hud.setPauseMenuOpen(false, this.playerStats.team, this.round, this.canPlayerBuy());
      }
      if (this.buyMenuOpen) {
        this.buyMenuOpen = false;
        this.hud.setBuyMenuOpen(false, this.playerStats.money, this.getBuyOwnership());
      }
      // Auto-select player's currently held weapon when opening inventory mid-match
      if (this.screen === 'playing') {
        const activeId = this.getActiveWeapon().id;
        if (isCustomizableWeapon(activeId)) {
          this.inventorySelectedWeapon = activeId;
        }
      }
      this.keys.clear();
      this.mouseDown = false;
      document.exitPointerLock?.();
      this.inventoryPreview.setWeaponAndSkin(
        this.inventorySelectedWeapon,
        this.weaponSkins[this.inventorySelectedWeapon]
      );
    }
    this.hud.setInventoryOpen(open, this.inventorySelectedWeapon, this.weaponSkins);
    if (!open) {
      const returnToPause = this.returnToPauseMenuAfterInventory;
      this.returnToPauseMenuAfterInventory = false;
      if (returnToPause && this.screen === 'playing') {
        this.setPauseMenuOpen(true);
        return;
      }
      if (this.screen === 'playing' && this.playerStats.alive) {
        this.requestPointerLock();
      }
    }
    this.updatePointerHint();
  }

  private selectInventoryWeapon(weaponId: CustomizableWeaponId): void {
    this.inventorySelectedWeapon = weaponId;
    this.inventoryPreview.setWeaponAndSkin(weaponId, this.weaponSkins[weaponId]);
    this.hud.refreshInventory(weaponId, this.weaponSkins);
    this.sound.play2D('ui_buy', 0.35, 0.06);
  }

  public equipWeaponSkin(weaponId: CustomizableWeaponId, skinId: SkinId): void {
    this.weaponSkins[weaponId] = skinId;
    this.viewmodel.setWeaponSkin(weaponId, skinId);
    if (this.inventorySelectedWeapon === weaponId) {
      this.inventoryPreview.setWeaponAndSkin(weaponId, skinId);
    }
    this.hud.refreshInventory(this.inventorySelectedWeapon, this.weaponSkins);
    this.hud.refreshBuyMenuSkins(this.weaponSkins);
    this.sound.play2D('ui_buy', 0.55, 0.03);
    void saveSkinLoadout(this.weaponSkins);
  }

  private applySkinToAllWeapons(skinId: SkinId): void {
    for (const meta of CUSTOMIZABLE_WEAPONS) {
      this.weaponSkins[meta.id] = skinId;
    }
    this.viewmodel.applySkinLoadout(this.weaponSkins);
    this.inventoryPreview.setWeaponAndSkin(
      this.inventorySelectedWeapon,
      this.weaponSkins[this.inventorySelectedWeapon]
    );
    this.hud.refreshInventory(this.inventorySelectedWeapon, this.weaponSkins);
    this.hud.refreshBuyMenuSkins(this.weaponSkins);
    this.sound.play2D('ui_buy', 0.65, 0.02);
    void saveSkinLoadout(this.weaponSkins);
  }

  private resetAllSkins(): void {
    this.weaponSkins = createDefaultSkinLoadout();
    this.viewmodel.applySkinLoadout(this.weaponSkins);
    this.inventoryPreview.setWeaponAndSkin(
      this.inventorySelectedWeapon,
      this.weaponSkins[this.inventorySelectedWeapon]
    );
    this.hud.refreshInventory(this.inventorySelectedWeapon, this.weaponSkins);
    this.hud.refreshBuyMenuSkins(this.weaponSkins);
    this.sound.play2D('ui_buy', 0.45, 0.05);
    void saveSkinLoadout(this.weaponSkins);
  }

  private async initAssetsAndStartLoop(): Promise<void> {
    const loader = new GLTFLoader();
    const loadGlb = async (url: string): Promise<THREE.Group | null> => {
      try {
        const gltf = await loader.loadAsync(url);
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        if (isFinite(box.min.y)) {
          root.position.y -= box.min.y;
        }
        return root;
      } catch {
        return null;
      }
    };

    const [ang, ver, c4, loadedSkins, loadedDifficulty, loadedWeather, loadedLanguage] =
      await Promise.all([
        loadGlb('assets/models/soldier_angreifer.glb'),
        loadGlb('assets/models/soldier_verteidiger.glb'),
        loadGlb('assets/models/bomb_c4.glb'),
        loadSkinLoadout(),
        loadBotDifficulty(),
        loadWeatherMode(),
        loadLanguage(),
      ]);
    this.tplAngreifer = ang;
    this.tplVerteidiger = ver;
    this.tplC4 = c4;
    this.weaponSkins = loadedSkins;
    this.botDifficulty = loadedDifficulty;
    this.weatherMode = loadedWeather;
    this.language = loadedLanguage;
    this.playerStats.name = UI_STRINGS[this.language].playerName;
    this.weatherSystem.setMode(this.weatherMode);
    this.hud.setBotDifficulty(this.botDifficulty);
    this.hud.setWeatherMode(this.weatherMode, getWeatherDisplayLabel(this.map.id, this.weatherMode));
    this.viewmodel.applySkinLoadout(this.weaponSkins);
    this.hud.refreshBuyMenuSkins(this.weaponSkins);
    this.hud.setLanguage(this.language);
    this.inventoryPreview.setWeaponAndSkin(
      this.inventorySelectedWeapon,
      this.weaponSkins[this.inventorySelectedWeapon]
    );

    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 400))]);
    }

    // Pre-warm WebGL2 shaders so first spawns, shots, tracers, and C4 never hitch
    await this.warmupShaders();

    // Mark title screen ready for interaction
    this.hud.setReady();
    this.hud.showTitle(true);
    this.animate(0);
  }

  private async warmupShaders(): Promise<void> {
    const staging = new THREE.Group();
    if (this.tplAngreifer) staging.add(this.tplAngreifer.clone(true));
    if (this.tplVerteidiger) staging.add(this.tplVerteidiger.clone(true));
    if (this.tplC4) staging.add(this.tplC4.clone(true));

    // Stage one tracer line and one explosion icosahedron
    const dummyLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0xffe484, transparent: true, opacity: 0.85 })
    );
    const dummyBlast = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.5, 1),
      new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.9 })
    );
    staging.add(dummyLine, dummyBlast);
    staging.position.set(0, -20, 0);
    this.scene.add(staging);

    for (const tex of this.impactVfx.getTextures()) {
      this.renderer.initTexture(tex);
    }
    for (const tex of this.weatherSystem.getTextures()) {
      this.renderer.initTexture(tex);
    }
    for (const tex of this.viewmodel.getSkinLibrary().getAllTextures()) {
      this.renderer.initTexture(tex);
    }
    const restoreImpactWarmup = this.impactVfx.prepareWarmup();

    const prevVmVis = this.viewmodel.root.visible;
    this.viewmodel.root.visible = true;
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
      this.renderer.render(this.scene, this.camera);
    } catch {
      // Ignore software WebGL fallback edge cases
    } finally {
      restoreImpactWarmup();
      this.viewmodel.root.visible = prevVmVis;
      this.scene.remove(staging);
      dummyLine.geometry.dispose();
      dummyBlast.geometry.dispose();
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.onResize());
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.paused = true;
    });

    window.addEventListener('keydown', (e) => {
      this.sound.unlock();
      if (this.inventoryOpen) {
        if (e.code === 'Escape' || e.code === 'KeyI') {
          e.preventDefault();
          this.setInventoryOpen(false);
        }
        return;
      }

      if (this.screen === 'title') {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          const idx = MAP_CATALOG.findIndex((m) => m.id === this.currentMapId);
          const dir = e.code === 'ArrowRight' ? 1 : -1;
          const next = MAP_CATALOG[(idx + dir + MAP_CATALOG.length) % MAP_CATALOG.length];
          if (next) this.selectMap(next.id);
        }
        if (e.code === 'Digit1' || e.code === 'Enter') this.startMatch('angreifer');
        if (e.code === 'Digit2') this.startMatch('verteidiger');
        return;
      }

      if (this.screen === 'gameover') {
        if (e.code === 'KeyI') {
          e.preventDefault();
          this.setInventoryOpen(true);
        }
        return;
      }

      if (this.screen !== 'playing') return;

      if (this.pauseMenuOpen) {
        if (e.code === 'Escape' || e.code === 'Digit1') {
          e.preventDefault();
          this.setPauseMenuOpen(false);
        } else if (e.code === 'Digit2' || e.code === 'KeyI') {
          e.preventDefault();
          this.setInventoryOpen(true, true);
        } else if (e.code === 'Digit3' || e.code === 'KeyB') {
          e.preventDefault();
          if (this.canPlayerBuy()) {
            this.setPauseMenuOpen(false);
            this.setBuyMenu(true);
          }
        } else if (e.code === 'Digit4') {
          e.preventDefault();
          this.returnToMenu();
        }
        return;
      }

      if (e.code === 'KeyI') {
        e.preventDefault();
        this.setInventoryOpen(true);
        return;
      }

      if (e.code === 'Tab') {
        e.preventDefault();
        this.scoreboardOpen = true;
        this.hud.setScoreboardOpen(true);
        return;
      }

      if (e.code === 'KeyB') {
        e.preventDefault();
        if (this.buyMenuOpen) {
          this.setBuyMenu(false);
        } else if (this.canPlayerBuy()) {
          this.setBuyMenu(true);
        }
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.buyMenuOpen) {
          this.setBuyMenu(false);
        } else {
          this.setPauseMenuOpen(true);
        }
        return;
      }

      if (this.buyMenuOpen) {
        const keyLower = e.key.toLowerCase();
        const match = BUY_CATALOG.find((item) => keyLower === item.key);
        if (match) {
          this.tryBuyItem(match);
        }
        return;
      }

      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) {
        this.jumpBufferTimer = 0.11;
      }

      if (e.code === 'Digit1') this.switchSlot(1);
      else if (e.code === 'Digit2') this.switchSlot(2);
      else if (e.code === 'Digit3') this.switchSlot(3);
      else if (e.code === 'Digit4') this.switchSlot(4);
      else if (e.code === 'Digit5') this.switchSlot(5);
      else if (e.code === 'KeyQ') this.switchSlot(this.prevSlot);
      else if (e.code === 'KeyR') this.startReload();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Tab') {
        this.scoreboardOpen = false;
        this.hud.setScoreboardOpen(false);
      }
    });

    window.addEventListener('wheel', (e) => {
      if (
        this.screen !== 'playing' ||
        this.buyMenuOpen ||
        this.inventoryOpen ||
        this.pauseMenuOpen ||
        !this.playerStats.alive
      )
        return;
      const owned = ([1, 2, 3, 4, 5] as WeaponSlot[]).filter((s) => !!this.slotWeapons[s]);
      if (owned.length <= 1) return;
      const idx = owned.indexOf(this.activeSlot);
      const next = owned[(idx + (e.deltaY > 0 ? 1 : owned.length - 1)) % owned.length];
      this.switchSlot(next);
    });

    window.addEventListener('mousedown', (e) => {
      this.sound.unlock();
      if (this.screen !== 'playing' || this.buyMenuOpen || this.inventoryOpen || this.pauseMenuOpen) return;

      if (!this.playerStats.alive) {
        if (e.button === 0) this.cycleSpectator();
        return;
      }

      if (!this.pointerLocked) {
        this.requestPointerLock();
      }
      if (e.button === 0) {
        this.mouseDown = true;
        this.mouseShotConsumed = false;
      } else if (e.button === 2) {
        const w = this.getActiveWeapon();
        if (w.isGrenade && this.phase === 'LIVE' && this.fireCooldown <= 0) {
          this.throwPlayerGrenade(true);
        } else if (w.hasScope && this.reloadTimer <= 0) {
          const nextLevel = ((this.scopeLevel + 1) % 3) as 0 | 1 | 2;
          this.setScopeLevel(nextLevel, true);
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseDown = false;
        this.mouseShotConsumed = false;
      }
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.screen === 'playing') e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (
        !this.pointerLocked ||
        this.screen !== 'playing' ||
        this.buyMenuOpen ||
        this.inventoryOpen ||
        this.pauseMenuOpen
      )
        return;
      const sens = this.scopeLevel === 2 ? 0.00055 : this.scopeLevel === 1 ? 0.0011 : 0.0022;
      this.playerYaw -= e.movementX * sens;
      this.playerPitch = Math.max(
        -Math.PI * 0.47,
        Math.min(Math.PI * 0.47, this.playerPitch - e.movementY * sens)
      );
      this.mouseDeltaX += e.movementX;
      this.mouseDeltaY += e.movementY;
    });

    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (
        wasLocked &&
        !this.pointerLocked &&
        this.screen === 'playing' &&
        !this.buyMenuOpen &&
        !this.inventoryOpen &&
        !this.pauseMenuOpen
      ) {
        this.setPauseMenuOpen(true);
        return;
      }
      this.updatePointerHint();
    });
  }

  private setScopeLevel(level: 0 | 1 | 2, playSound = false): void {
    this.scopeLevel = level;
    this.camera.fov = level === 2 ? 20 : level === 1 ? 42 : 90;
    this.camera.updateProjectionMatrix();
    if (playSound) {
      this.sound.play2D('scope_zoom', 0.6, 0.02);
    }
  }

  private requestPointerLock(): void {
    if (document.pointerLockElement === this.canvas) return;
    try {
      const p = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Ignore in headless environments
    }
  }

  private updatePointerHint(): void {
    const show =
      this.screen === 'playing' &&
      !this.buyMenuOpen &&
      !this.inventoryOpen &&
      !this.pauseMenuOpen &&
      !this.pointerLocked &&
      this.playerStats.alive;
    this.hud.showPointerHint(show);
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  // ============================================================================
  // MATCH & ROUND LIFECYCLE
  // ============================================================================
  public startMatch(team: Team = 'angreifer'): void {
    this.sound.unlock();
    this.returnToPauseMenuAfterInventory = false;
    this.setPauseMenuOpen(false);
    this.setInventoryOpen(false);
    this.screen = 'playing';
    this.round = 1;
    this.scoreAngreifer = 0;
    this.scoreVerteidiger = 0;
    this.lossStreakAng = 0;
    this.lossStreakVer = 0;
    this.killfeed = [];

    this.playerStats.team = team;
    this.playerStats.money = 800;
    this.playerStats.kills = 0;
    this.playerStats.deaths = 0;
    this.playerStats.armor = 0;
    this.playerStats.hasHelmet = false;
    this.playerStats.hasDefuseKit = false;

    this.slotWeapons = { 2: 'p9_taktik', 3: 'kampfmesser' };
    this.ownedGrenades = { he_granate: 0, rauch_granate: 0 };
    this.selectedGrenade = 'he_granate';
    this.ammoInMag = { p9_taktik: WEAPONS.p9_taktik.magSize };
    this.ammoReserve = { p9_taktik: WEAPONS.p9_taktik.reserveMax };
    this.activeSlot = 2;

    this.spawnAllBots();
    this.hud.showTitle(false);
    this.viewmodel.setTeam(this.playerStats.team);
    this.hud.hideMatchEnd();
    this.startRound();
    this.requestPointerLock();
  }

  private spawnAllBots(): void {
    for (const b of this.bots) {
      this.scene.remove(b.group);
    }
    this.bots = [];

    const teams: Team[] = ['angreifer', 'verteidiger'];
    for (const t of teams) {
      const count = t === this.playerStats.team ? 4 : 5;
      const spawns = t === 'angreifer' ? this.map.spawnsAngreifer : this.map.spawnsVerteidiger;
      const tpl = t === 'angreifer' ? this.tplAngreifer : this.tplVerteidiger;
      for (let i = 0; i < count; i++) {
        const spawnIdx = t === this.playerStats.team ? i + 1 : i;
        const bot = createBotEntity(
          `${t}_${i}`,
          getBotName(t, i),
          t,
          tpl,
          spawns[spawnIdx % spawns.length]
        );
        this.scene.add(bot.group);
        this.bots.push(bot);
      }
    }
  }

  private startRound(): void {
    this.phase = 'FREEZETIME';
    this.phaseTimer = FREEZE_TIME;
    this.liveElapsed = 0;
    this.bombPlanted = false;
    this.bombSite = null;
    this.bombTimer = BOMB_TIMER_DURATION;
    this.bombDroppedPos = null;
    this.bombDroppedSpotted = false;
    this.spottedEnemies.clear();
    this.spotCheckTimer = 0;
    this.bombBeepTimer = 0;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.bombLight.intensity = 0;
    if (this.bombMesh) {
      this.scene.remove(this.bombMesh);
      this.bombMesh = null;
    }
    if (this.droppedBombMesh) {
      this.scene.remove(this.droppedBombMesh);
      this.droppedBombMesh = null;
    }

    // Clear active grenades & round impact decals/particles/smoke
    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.grenades = [];
    this.impactVfx.resetRound();

    this.hud.hideRoundBanner();
    this.hud.clearHitMarker();
    this.setBuyMenu(false);

    // Reset player
    const playerSpawns =
      this.playerStats.team === 'angreifer'
        ? this.map.spawnsAngreifer
        : this.map.spawnsVerteidiger;
    this.playerPos.copy(playerSpawns[0]);
    this.playerVel.set(0, 0, 0);
    this.playerOnGround = true;
    this.playerEyeY = STAND_EYE_Y;
    this.playerYaw = this.playerStats.team === 'angreifer' ? 0 : Math.PI;
    this.playerPitch = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilSpread = 0;
    this.landingSpread = 0;
    this.timeSinceLastShot = 10;
    this.cameraRoll = 0;
    this.cameraShake = 0;
    this.concussionRoll = 0;
    this.concussionPitch = 0;
    this.microShake = 0;
    this.punchPitch = 0;
    this.punchYaw = 0;
    this.punchRoll = 0;
    this.explosionLightTimer = 0;
    this.sound.resetConcussion();
    this.landDip = 0;
    this.jumpBufferTimer = 0;
    this.sprayIndex = 0;
    this.reloadTimer = 0;
    this.boltCycleTimer = 0;
    this.setScopeLevel(0);

    // If player died last round, reset weapons, grenades, armor & kit to starter loadout
    if (!this.playerStats.alive) {
      this.slotWeapons = { 2: 'p9_taktik', 3: 'kampfmesser' };
      this.ownedGrenades = { he_granate: 0, rauch_granate: 0 };
      this.playerStats.armor = 0;
      this.playerStats.hasHelmet = false;
      this.playerStats.hasDefuseKit = false;
    }
    this.playerStats.alive = true;
    this.playerStats.hp = 100;
    this.playerStats.hasBomb = false;
    delete this.slotWeapons[5];

    // Refill ammo on owned firearms & sync grenade slot
    for (const s of [1, 2] as WeaponSlot[]) {
      const wid = this.slotWeapons[s];
      if (wid) {
        this.ammoInMag[wid] = WEAPONS[wid].magSize;
        this.ammoReserve[wid] = WEAPONS[wid].reserveMax;
      }
    }
    this.syncGrenadeSlot();
    this.activeSlot = this.slotWeapons[1] ? 1 : 2;
    this.viewmodel.setWeapon(this.getActiveWeapon().id);

    // Reset bots with varied round-by-round team strategies (no consecutive repeats)
    const picked = pickRoundStrategies(
      this.round > 1 ? this.roundAngStrategy : null,
      this.round > 1 ? this.roundVerSetup : null
    );
    this.roundAngStrategy = picked.angStrategy;
    this.roundVerSetup = picked.verSetup;
    this.roundTacticSite = picked.targetSite;
    this.roundElapsed = 0;
    this.delayedExecuteTriggered = false;
    this.delayedExecuteTime =
      this.roundAngStrategy === 'fake_a_to_b'
        ? 8.5 + Math.random() * 2.5
        : 9.5 + Math.random() * 3.0;
    this.ctGunfireHeatA = 0;
    this.ctGunfireHeatB = 0;

    let angIdx = this.playerStats.team === 'angreifer' ? 1 : 0;
    let verIdx = this.playerStats.team === 'verteidiger' ? 1 : 0;
    let angRoleIdx = 0;
    let verRoleIdx = 0;

    const angCandidates: Array<{ isPlayer: boolean; bot?: BotEntity; roleIdx: number }> = [];
    if (this.playerStats.team === 'angreifer') {
      angCandidates.push({ isPlayer: true, roleIdx: 0 });
    }

    const diffCfg = BOT_DIFFICULTY_CONFIGS[this.botDifficulty];
    for (const bot of this.bots) {
      const isAng = bot.stats.team === 'angreifer';
      const spawns = isAng ? this.map.spawnsAngreifer : this.map.spawnsVerteidiger;
      const idx = isAng ? angIdx++ : verIdx++;
      const roleIdx = isAng ? angRoleIdx++ : verRoleIdx++;
      bot.pos.copy(spawns[idx % spawns.length]);
      bot.group.position.copy(bot.pos);
      const startYaw = isAng ? 0 : Math.PI;
      bot.yaw = startYaw;
      bot.targetYaw = startYaw;
      bot.group.rotation.set(0, startYaw, 0);
      if (!bot.stats.alive) {
        bot.weapon = 'p9_taktik';
        bot.stats.armor = 0;
        bot.stats.hasHelmet = false;
        bot.stats.hasDefuseKit = false;
        bot.hasHeGrenade = false;
        bot.hasSmokeGrenade = false;
      }
      bot.stats.alive = true;
      bot.stats.hp = 100;
      bot.stats.hasBomb = false;
      bot.fireCooldown = 0;
      bot.reloadTimer = 0;
      bot.reloadDuration = 0;
      bot.reactionTimer =
        diffCfg.reactionMin + Math.random() * (diffCfg.reactionMax - diffCfg.reactionMin);
      bot.grenadeCooldown = 2.5 + Math.random() * 3.5;
      resetBotRig(bot);
      botAutoBuy(bot, this.botDifficulty);
      assignBotRoundGoal(
        bot,
        roleIdx,
        this.map,
        this.roundTacticSite,
        this.roundAngStrategy,
        this.roundVerSetup,
        this.round
      );
      if (isAng) angCandidates.push({ isPlayer: false, bot, roleIdx });
    }

    // Assign C4 to one Angreifer (give player high chance on round 1 so they can experience planting!)
    if (angCandidates.length > 0) {
      const pick =
        this.playerStats.team === 'angreifer' && this.round === 1
          ? angCandidates[0]
          : angCandidates[Math.floor(Math.random() * angCandidates.length)];
      if (pick.isPlayer) {
        this.playerStats.hasBomb = true;
        this.slotWeapons[5] = 'c4_sprengsatz';
      } else if (pick.bot) {
        pick.bot.stats.hasBomb = true;
        assignBotRoundGoal(
          pick.bot,
          pick.roleIdx,
          this.map,
          this.roundTacticSite,
          this.roundAngStrategy,
          this.roundVerSetup,
          this.round
        );
      }
    }

    this.sound.play2D('round_start', 0.65, 0.01);
    this.updatePointerHint();
  }

  private endRound(
    winner: Team,
    reason: string,
    reasonType: 'eliminated' | 'bomb_exploded' | 'bomb_defused' | 'time_expired' = 'eliminated'
  ): void {
    if (this.phase === 'ROUND_END' || this.phase === 'MATCH_END') return;
    this.phase = 'ROUND_END';
    this.phaseTimer = ROUND_END_TIME;
    this.setBuyMenu(false);

    if (winner === 'angreifer') {
      this.scoreAngreifer++;
      this.lossStreakAng = 0;
      this.lossStreakVer = Math.min(4, this.lossStreakVer + 1);
    } else {
      this.scoreVerteidiger++;
      this.lossStreakVer = 0;
      this.lossStreakAng = Math.min(4, this.lossStreakAng + 1);
    }

    // Economy payout
    const awardTeam = (team: Team, won: boolean, lossStreak: number) => {
      const payout = won ? 3250 : Math.min(3400, 1400 + (lossStreak - 1) * 500);
      if (this.playerStats.team === team) {
        this.playerStats.money = Math.min(16000, this.playerStats.money + payout);
      }
      for (const b of this.bots) {
        if (b.stats.team === team) {
          b.stats.money = Math.min(16000, b.stats.money + payout);
        }
      }
    };
    awardTeam('angreifer', winner === 'angreifer', this.lossStreakAng);
    awardTeam('verteidiger', winner === 'verteidiger', this.lossStreakVer);

    const playerWon = winner === this.playerStats.team;
    const isMatchEnd = this.scoreAngreifer >= WIN_ROUNDS || this.scoreVerteidiger >= WIN_ROUNDS;

    const title = winner === 'angreifer' ? 'TERRORISTS WIN' : 'COUNTER-TERRORISTS WIN';
    const outcomeTag = playerWon ? 'ROUND WON' : 'ROUND LOST';
    const kicker =
      reasonType === 'bomb_defused'
        ? `BOMB HAS BEEN DEFUSED · ${outcomeTag}`
        : outcomeTag;

    let subPrefix = 'TEAM ELIMINATED';
    if (reasonType === 'bomb_exploded') subPrefix = 'TARGET BOMBED';
    else if (reasonType === 'bomb_defused') subPrefix = 'BOMB DEFUSED';
    else if (reasonType === 'time_expired') subPrefix = 'TIME EXPIRED';

    const subtitle = `${subPrefix} · ${reason}`;
    const tone =
      reasonType === 'bomb_defused' && playerWon
        ? 'defuse'
        : playerWon
        ? 'win'
        : 'loss';

    this.hud.showRoundBanner(title, subtitle, { kicker, tone });
    this.sound.playAnnounceRoundEnd(winner, playerWon, {
      bombDefused: reasonType === 'bomb_defused',
      matchEnd: isMatchEnd,
    });

    if (isMatchEnd) {
      this.phase = 'MATCH_END';
      this.screen = 'gameover';
      document.exitPointerLock?.();
      this.hud.showMatchEnd(
        winner,
        this.playerStats.team,
        this.scoreAngreifer,
        this.scoreVerteidiger
      );
    }
  }

  // ============================================================================
  // BUY MENU & INVENTORY
  // ============================================================================
  private canPlayerBuy(): boolean {
    if (!this.playerStats.alive) return false;
    if (this.phase !== 'FREEZETIME' && !(this.phase === 'LIVE' && this.liveElapsed <= BUY_WINDOW_LIVE)) {
      return false;
    }
    const zone =
      this.playerStats.team === 'angreifer'
        ? this.map.buyZoneAngreifer
        : this.map.buyZoneVerteidiger;
    return isPointInZone(this.playerPos, zone);
  }

  private getBuyOwnership(): BuyMenuOwnership {
    return {
      he_granate: this.ownedGrenades.he_granate >= 1,
      rauch_granate: this.ownedGrenades.rauch_granate >= 1,
      kevlar: this.playerStats.armor >= 100,
      helmet: this.playerStats.armor >= 100 && this.playerStats.hasHelmet,
      defuseKit: this.playerStats.hasDefuseKit,
      team: this.playerStats.team,
    };
  }

  private syncGrenadeSlot(): void {
    const hasHe = this.ownedGrenades.he_granate > 0;
    const hasSmoke = this.ownedGrenades.rauch_granate > 0;
    this.ammoInMag.he_granate = this.ownedGrenades.he_granate;
    this.ammoInMag.rauch_granate = this.ownedGrenades.rauch_granate;

    if (!hasHe && !hasSmoke) {
      delete this.slotWeapons[4];
      return;
    }
    if (this.selectedGrenade === 'he_granate' && !hasHe) {
      this.selectedGrenade = 'rauch_granate';
    } else if (this.selectedGrenade === 'rauch_granate' && !hasSmoke) {
      this.selectedGrenade = 'he_granate';
    }
    this.slotWeapons[4] = this.selectedGrenade;
  }

  private setBuyMenu(open: boolean): void {
    this.buyMenuOpen = open;
    let focusWeapon: CustomizableWeaponId | undefined;
    if (open) {
      const activeId = this.getActiveWeapon().id;
      focusWeapon = isCustomizableWeapon(activeId) ? activeId : 'ak_74m';
    }
    this.hud.setBuyMenuOpen(open, this.playerStats.money, this.getBuyOwnership(), this.weaponSkins, focusWeapon);
    if (open) {
      document.exitPointerLock?.();
    } else if (this.screen === 'playing' && this.playerStats.alive) {
      this.requestPointerLock();
    }
    this.updatePointerHint();
  }

  private tryBuyItem(item: BuyMenuItem): void {
    if (!this.canPlayerBuy()) {
      this.setBuyMenu(false);
      return;
    }
    if (item.teamOnly && item.teamOnly !== this.playerStats.team) return;
    if (this.playerStats.money < item.price) return;

    if (item.defuseKit) {
      if (this.playerStats.hasDefuseKit) return;
      this.playerStats.money -= item.price;
      this.playerStats.hasDefuseKit = true;
    } else if (item.armorType === 'kevlar') {
      if (this.playerStats.armor >= 100) return;
      this.playerStats.money -= item.price;
      this.playerStats.armor = 100;
    } else if (item.armorType === 'helmet') {
      if (this.playerStats.armor >= 100 && this.playerStats.hasHelmet) return;
      this.playerStats.money -= item.price;
      this.playerStats.armor = 100;
      this.playerStats.hasHelmet = true;
    } else if (item.weaponId) {
      const spec = WEAPONS[item.weaponId];
      if (spec.isGrenade) {
        const gid = spec.id as GrenadeId;
        if (this.ownedGrenades[gid] >= 1) return;
        this.playerStats.money -= item.price;
        this.ownedGrenades[gid] = 1;
        this.selectedGrenade = gid;
        this.syncGrenadeSlot();
        this.activeSlot = 4;
        this.setScopeLevel(0);
        this.viewmodel.setWeapon(gid);
      } else {
        this.playerStats.money -= item.price;
        this.slotWeapons[spec.slot] = spec.id;
        this.ammoInMag[spec.id] = spec.magSize;
        this.ammoReserve[spec.id] = spec.reserveMax;
        this.switchSlot(spec.slot);
        this.viewmodel.setWeapon(spec.id);
        if (isCustomizableWeapon(spec.id)) {
          this.viewmodel.setWeaponSkin(spec.id, this.weaponSkins[spec.id]);
          this.hud.refreshBuyMenuSkins(this.weaponSkins, spec.id);
        }
      }
    }

    this.sound.play2D('ui_buy', 0.7, 0.02);
    this.hud.refreshBuyMenu(this.playerStats.money, this.getBuyOwnership());
  }

  private getActiveWeapon() {
    const id = this.slotWeapons[this.activeSlot] ?? 'kampfmesser';
    return WEAPONS[id];
  }

  private switchSlot(slot: WeaponSlot): void {
    if (slot === 4) {
      this.syncGrenadeSlot();
      if (!this.slotWeapons[4]) return;
      // Pressing 4 while already holding a grenade cycles between Splittergranate & Rauchgranate
      if (this.activeSlot === 4) {
        const other: GrenadeId =
          this.selectedGrenade === 'he_granate' ? 'rauch_granate' : 'he_granate';
        if (this.ownedGrenades[other] > 0) {
          this.selectedGrenade = other;
          this.slotWeapons[4] = other;
          this.viewmodel.setWeapon(other);
        }
        return;
      }
    }
    if (!this.slotWeapons[slot]) return;
    if (slot !== this.activeSlot) {
      this.prevSlot = this.activeSlot;
      this.activeSlot = slot;
      this.reloadTimer = 0;
      this.boltCycleTimer = 0;
      this.sprayIndex = 0;
      this.recoilPitch = 0;
      this.recoilYaw = 0;
      this.recoilSpread = 0;
      this.timeSinceLastShot = 10;
      this.setScopeLevel(0);
      this.viewmodel.setWeapon(this.slotWeapons[slot]!);
    }
  }

  private startReload(): void {
    if (this.reloadTimer > 0) return;
    const spec = this.getActiveWeapon();
    if (spec.isMelee || spec.isGrenade || spec.isBomb) return;
    const mag = this.ammoInMag[spec.id] ?? 0;
    const res = this.ammoReserve[spec.id] ?? 0;
    if (mag >= spec.magSize || res <= 0) return;

    this.reloadDuration = spec.reloadTime;
    this.reloadTimer = spec.reloadTime;
    this.boltCycleTimer = 0;
    this.setScopeLevel(0);
    this.sound.play2D('reload', 0.75, 0.02);
  }

  // ============================================================================
  // PLAYER MOVEMENT & SHOOTING
  // ============================================================================
  private updatePlayer(dt: number): void {
    if (!this.playerStats.alive) {
      this.updateSpectatorCamera(dt);
      return;
    }

    const crouching = this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    const walking = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const targetEye = crouching ? CROUCH_EYE_Y : STAND_EYE_Y;
    this.playerEyeY += (targetEye - this.playerEyeY) * Math.min(1, dt * 13.5);

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    // Movement disabled during FREEZETIME
    let wishX = 0;
    let wishZ = 0;
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);
    if (this.phase !== 'FREEZETIME' && !this.buyMenuOpen) {
      const fwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
      const side = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
      const forwardX = -Math.sin(this.playerYaw);
      const forwardZ = -Math.cos(this.playerYaw);
      wishX = forwardX * fwd + rightX * side;
      wishZ = forwardZ * fwd + rightZ * side;
      const len = Math.hypot(wishX, wishZ);
      if (len > 0.001) {
        wishX /= len;
        wishZ /= len;
      }
    }

    const spec = this.getActiveWeapon();
    let maxSpeed = BASE_RUN_SPEED * spec.moveSpeedMult;
    if (crouching) maxSpeed *= CROUCH_SPEED_MULT;
    else if (walking) maxSpeed *= WALK_SPEED_MULT;
    if (this.scopeLevel > 0) maxSpeed *= 0.6;

    const wasOnGround = this.playerOnGround;
    const prevVelY = this.playerVel.y;

    // GoldSrc/Source style ground friction + crisp counter-strafe braking + air strafe control
    if (this.playerOnGround) {
      const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
      if (speed > 0.01) {
        const stopSpeed = 2.85;
        const friction = 7.4;
        const control = speed < stopSpeed ? stopSpeed : speed;
        const drop = control * friction * dt;
        const newSpeed = Math.max(0, speed - drop) / speed;
        this.playerVel.x *= newSpeed;
        this.playerVel.z *= newSpeed;
      } else {
        this.playerVel.x = 0;
        this.playerVel.z = 0;
      }

      const currentSpeed = this.playerVel.x * wishX + this.playerVel.z * wishZ;
      // Extra counter-strafe braking when pressing opposite to current horizontal velocity
      const isCounterStrafing = (wishX !== 0 || wishZ !== 0) && currentSpeed < -0.15;
      const accel = isCounterStrafing ? 16.5 : 12.5;
      const addSpeed = maxSpeed - currentSpeed;
      if (addSpeed > 0) {
        const accelSpeed = Math.min(accel * dt * maxSpeed, addSpeed);
        this.playerVel.x += accelSpeed * wishX;
        this.playerVel.z += accelSpeed * wishZ;
      }

      const wantsJump = this.keys.has('Space') || this.jumpBufferTimer > 0;
      if (wantsJump && this.phase !== 'FREEZETIME' && !this.buyMenuOpen) {
        this.playerVel.y = JUMP_SPEED;
        this.playerOnGround = false;
        this.jumpBufferTimer = 0;
      }
    } else {
      // Crisp GoldSrc air-strafe control
      const airMax = 2.5;
      const currentSpeed = this.playerVel.x * wishX + this.playerVel.z * wishZ;
      const addSpeed = airMax - currentSpeed;
      if (addSpeed > 0) {
        const accelSpeed = Math.min(24.0 * dt, addSpeed);
        this.playerVel.x += accelSpeed * wishX;
        this.playerVel.z += accelSpeed * wishZ;
      }
      this.playerVel.y -= GRAVITY * dt;
    }

    // Integrate & resolve AABB collisions
    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.y += this.playerVel.y * dt;

    const groundY = getGroundHeightAt(
      this.playerPos,
      this.map.colliders,
      PLAYER_RADIUS * 0.75,
      this.playerPos.y + 0.42
    );
    if (this.playerPos.y <= groundY) {
      this.playerPos.y = groundY;
      this.playerVel.y = 0;
      this.playerOnGround = true;
      this.playerSurface = detectSurfaceAt(this.playerPos, this.map, PLAYER_RADIUS * 0.75);
      if (!wasOnGround && prevVelY < -2.4) {
        const impact = Math.min(1, Math.abs(prevVelY) / 10.5);
        this.landDip = Math.min(0.11, this.landDip + impact * 0.085);
        this.landingSpread = Math.min(0.055, this.landingSpread + impact * 0.045);
        this.viewmodel.triggerLand(impact);
        this.sound.playLanding2D(this.playerSurface, impact, crouching || walking, 'player');
      }
    } else if (wasOnGround && this.playerPos.y > groundY + 0.02 && this.playerVel.y <= 0) {
      // Walked off a raised step edge: begin falling smoothly
      this.playerOnGround = false;
    }

    resolveCircleColliders(this.playerPos, PLAYER_RADIUS, this.map.colliders, this.map.bounds);

    // Soft collision with alive bots so player never clips inside them
    for (const bot of this.bots) {
      if (!bot.stats.alive) continue;
      const dx = this.playerPos.x - bot.pos.x;
      const dz = this.playerPos.z - bot.pos.z;
      const dSq = dx * dx + dz * dz;
      const minSep = 0.80;
      if (dSq < minSep * minSep && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const push = (minSep - d) * 0.45;
        this.playerPos.x += (dx / d) * push;
        this.playerPos.z += (dz / d) * push;
      }
    }

    // Surface-aware footsteps: crisp loud steps when running, subtle/suppressed on Shift-walk, silent on Ctrl-crouch
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.playerOnGround) {
      this.playerSurface = detectSurfaceAt(this.playerPos, this.map, PLAYER_RADIUS * 0.75);
      if (!walking && !crouching && horizSpeed > 2.6) {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          this.stepTimer = Math.max(0.27, 0.42 - horizSpeed * 0.015);
          this.stepSide = -this.stepSide;
          const surfaceGain =
            this.playerSurface === 'metal' ? 0.46 : this.playerSurface === 'wood' ? 0.43 : 0.40;
          const speedScale = Math.min(1.08, 0.78 + (horizSpeed / BASE_RUN_SPEED) * 0.3);
          this.sound.playFootstep2D(
            this.playerSurface,
            'run',
            surfaceGain * speedScale,
            this.stepSide * 0.14,
            'player'
          );
        }
      } else if (walking && !crouching && horizSpeed > 1.2) {
        // Tactical Shift-walk: very quiet, slower cadence local-only step (suppresses loud noise)
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.54;
          this.stepSide = -this.stepSide;
          const walkGain = this.playerSurface === 'metal' ? 0.085 : 0.065;
          this.sound.playFootstep2D(
            this.playerSurface,
            'walk',
            walkGain,
            this.stepSide * 0.10,
            'player'
          );
        }
      } else {
        // Crouching or stopped: silent, keep timer primed for immediate first step on run
        this.stepTimer = Math.min(this.stepTimer, 0.12);
      }
    }

    // Subtle view-bobbing & strafe roll
    const strafeVel = this.playerVel.x * rightX + this.playerVel.z * rightZ;
    const targetRoll = this.scopeLevel > 0 ? 0 : THREE.MathUtils.clamp(-strafeVel * 0.0022, -0.015, 0.015);
    this.cameraRoll += (targetRoll - this.cameraRoll) * Math.min(1, dt * 11);
    this.landDip += (0 - this.landDip) * Math.min(1, dt * 14);

    let bobOffY = 0;
    let bobOffX = 0;
    if (this.playerOnGround && horizSpeed > 0.6 && this.scopeLevel === 0) {
      this.viewBobPhase += dt * (5.2 + horizSpeed * 0.85);
      const bobWeight = Math.min(1, horizSpeed / BASE_RUN_SPEED) * (crouching || walking ? 0.45 : 1.0);
      bobOffY = Math.sin(this.viewBobPhase * 2) * 0.024 * bobWeight;
      bobOffX = Math.cos(this.viewBobPhase) * 0.012 * bobWeight;
    }

    // Landing spread settles rapidly once back on solid ground
    if (this.playerOnGround && this.landingSpread > 0) {
      this.landingSpread *= Math.exp(-18 * dt);
      if (this.landingSpread < 0.0002) this.landingSpread = 0;
    }

    // Recoil & firing spread recovery (brief 55ms kick hold so full-auto climbs predictably,
    // then crisp exponential recovery when pausing fire or tapping)
    this.timeSinceLastShot += dt;
    const kickHold = 0.055;
    const crouchRecovBoost = crouching ? 1.18 : 1.0;
    if (this.timeSinceLastShot > kickHold) {
      const recDecay = Math.exp(-spec.recoilRecovery * crouchRecovBoost * dt);
      this.recoilPitch *= recDecay;
      this.recoilYaw *= recDecay;
      if (Math.abs(this.recoilPitch) < 0.0002) this.recoilPitch = 0;
      if (Math.abs(this.recoilYaw) < 0.0002) this.recoilYaw = 0;

      const sprDecay = Math.exp(-spec.spreadRecovery * crouchRecovBoost * dt);
      this.recoilSpread *= sprDecay;
      if (this.recoilSpread < 0.0002) this.recoilSpread = 0;
    }
    if (this.sprayIndex > 0 && this.timeSinceLastShot >= spec.sprayResetTime) {
      this.sprayIndex = 0;
    }

    // Reload timer
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        const curMag = this.ammoInMag[spec.id] ?? 0;
        const curRes = this.ammoReserve[spec.id] ?? 0;
        const needed = Math.min(spec.magSize - curMag, curRes);
        this.ammoInMag[spec.id] = curMag + needed;
        this.ammoReserve[spec.id] = curRes - needed;
      }
    }

    // Bolt-action cycle timer (audio + viewmodel bolt animation)
    if (this.boltCycleTimer > 0) {
      this.boltCycleTimer -= dt;
      if (this.boltCycleTimer <= 0) {
        this.boltCycleTimer = 0;
        if (spec.isBoltAction && this.reloadTimer <= 0) {
          this.sound.play2D('bolt_cycle', 0.78, 0.03);
          this.viewmodel.triggerBoltCycle();
        }
      }
    }

    // Fire cooldown & shooting
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (
      this.mouseDown &&
      this.phase === 'LIVE' &&
      !this.buyMenuOpen &&
      this.fireCooldown <= 0 &&
      this.reloadTimer <= 0
    ) {
      if (spec.automatic || !this.mouseShotConsumed) {
        this.firePlayerWeapon(crouching, horizSpeed);
        this.mouseShotConsumed = true;
      }
    }

    // Bomb Plant / Defuse via holding E
    this.updatePlayerBombInteraction(dt);

    // Explosion camera shake & directional concussion impulse decay
    let shakePitch = 0;
    let shakeYaw = 0;
    let shakeRoll = 0;
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.15);
      const amp = this.cameraShake * this.cameraShake;
      shakePitch = (Math.random() * 2 - 1) * amp * 0.14;
      shakeYaw = (Math.random() * 2 - 1) * amp * 0.12;
      shakeRoll = (Math.random() * 2 - 1) * amp * 0.16;
    }
    const concDecay = Math.exp(-dt * 5.2);
    this.concussionRoll *= concDecay;
    this.concussionPitch *= concDecay;
    if (Math.abs(this.concussionRoll) < 0.0005) this.concussionRoll = 0;
    if (Math.abs(this.concussionPitch) < 0.0005) this.concussionPitch = 0;

    // Subtle combat micro-shake (fire, hit-confirm, damage flinch) with smooth harmonic decay
    this.shakeTime += dt;
    let microPitch = 0;
    let microYaw = 0;
    let microRoll = 0;
    if (this.microShake > 0) {
      this.microShake *= Math.exp(-dt * 17.5);
      if (this.microShake < 0.002) {
        this.microShake = 0;
      } else {
        const mAmp = this.microShake * this.microShake;
        microPitch = Math.sin(this.shakeTime * 53) * mAmp * 0.013;
        microYaw = Math.cos(this.shakeTime * 61) * mAmp * 0.009;
        microRoll = Math.sin(this.shakeTime * 47 + 0.7) * mAmp * 0.016;
      }
    }
    const punchDecay = Math.exp(-dt * 14.0);
    this.punchPitch *= punchDecay;
    this.punchYaw *= punchDecay;
    this.punchRoll *= punchDecay;
    if (Math.abs(this.punchPitch) < 0.0001) this.punchPitch = 0;
    if (Math.abs(this.punchYaw) < 0.0001) this.punchYaw = 0;
    if (Math.abs(this.punchRoll) < 0.0001) this.punchRoll = 0;

    const scopeDamp = this.scopeLevel === 2 ? 0.18 : this.scopeLevel === 1 ? 0.35 : 1.0;

    // Update FPS camera & viewmodel
    this.camera.position.set(
      this.playerPos.x + rightX * bobOffX,
      this.playerPos.y + this.playerEyeY + bobOffY - this.landDip,
      this.playerPos.z + rightZ * bobOffX
    );
    this.camera.rotation.y =
      this.playerYaw + this.recoilYaw + shakeYaw + (microYaw + this.punchYaw) * scopeDamp;
    this.camera.rotation.x = Math.max(
      -Math.PI * 0.48,
      Math.min(
        Math.PI * 0.48,
        this.playerPitch +
          this.recoilPitch +
          shakePitch +
          this.concussionPitch +
          (microPitch + this.punchPitch) * scopeDamp
      )
    );
    this.camera.rotation.z =
      this.cameraRoll + shakeRoll + this.concussionRoll + (microRoll + this.punchRoll) * scopeDamp;

    const reloadProg =
      this.reloadTimer > 0 && this.reloadDuration > 0
        ? 1 - this.reloadTimer / this.reloadDuration
        : 0;
    this.viewmodel.update(dt, horizSpeed, this.playerOnGround, reloadProg, this.scopeLevel > 0, {
      lookDeltaX: this.mouseDeltaX,
      lookDeltaY: this.mouseDeltaY,
      strafeSpeed: strafeVel,
      velY: this.playerVel.y,
      crouching,
    });
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
  }

  private computeCurrentSpread(
    spec: (typeof WEAPONS)[WeaponId],
    crouching: boolean,
    horizSpeed: number
  ): number {
    if (spec.isMelee || spec.isGrenade || spec.isBomb) return 0;

    const scoped = Boolean(spec.hasScope && this.scopeLevel > 0);
    let base = scoped
      ? this.scopeLevel === 2
        ? spec.id === 'falke_70'
          ? 0.00015
          : 0.0002
        : spec.id === 'falke_70'
        ? 0.0004
        : 0.0005
      : spec.baseSpread;

    if (crouching) {
      base *= spec.crouchMult;
    }

    let motionSpread = 0;
    if (!this.playerOnGround) {
      motionSpread = spec.jumpSpread;
    } else {
      const runRef = BASE_RUN_SPEED * spec.moveSpeedMult;
      const stopDeadzone = 0.85;
      if (horizSpeed > stopDeadzone) {
        const ratio = Math.min(1, (horizSpeed - stopDeadzone) / Math.max(0.5, runRef - stopDeadzone));
        motionSpread = spec.moveSpread * Math.pow(ratio, 1.35);
        if (crouching) {
          motionSpread *= spec.crouchMult;
        }
      }
      motionSpread += this.landingSpread;
    }

    return base + motionSpread + this.recoilSpread;
  }

  private throwPlayerGrenade(underhand: boolean): void {
    const spec = this.getActiveWeapon();
    if (!spec.isGrenade) return;
    const gid = spec.id as GrenadeId;
    if (this.ownedGrenades[gid] <= 0) return;

    this.ownedGrenades[gid] = Math.max(0, this.ownedGrenades[gid] - 1);
    this.fireCooldown = 0.35;
    this.viewmodel.triggerThrow();
    this.sound.play2D('grenade_throw', 0.82, 0.05);

    const startPos = this.camera.position.clone().addScaledVector(this.getAimForward(), 0.38);
    this.throwGrenade(
      startPos,
      this.getAimForward(),
      this.playerStats,
      spec.grenadeType === 'smoke' ? 'smoke' : 'he',
      underhand,
      this.playerVel
    );

    this.syncGrenadeSlot();
    if (this.slotWeapons[4]) {
      this.viewmodel.setWeapon(this.slotWeapons[4]!);
    } else {
      this.switchSlot(this.slotWeapons[1] ? 1 : 2);
    }
  }

  private addMicroShake(
    trauma: number,
    pitchKick = 0,
    yawKick = 0,
    rollKick = 0,
    allowWhenScoped = false
  ): void {
    const scopeScale =
      this.scopeLevel === 0
        ? 1.0
        : allowWhenScoped
        ? this.scopeLevel === 2
          ? 0.45
          : 0.65
        : this.scopeLevel === 2
        ? 0.15
        : 0.3;
    const t = Math.max(0, trauma) * scopeScale;
    this.microShake = Math.min(1.0, Math.max(this.microShake, t) + t * 0.22);
    this.punchPitch = THREE.MathUtils.clamp(this.punchPitch + pitchKick * scopeScale, -0.055, 0.055);
    this.punchYaw = THREE.MathUtils.clamp(this.punchYaw + yawKick * scopeScale, -0.035, 0.035);
    this.punchRoll = THREE.MathUtils.clamp(this.punchRoll + rollKick * scopeScale, -0.06, 0.06);
  }

  private firePlayerWeapon(crouching: boolean, horizSpeed: number): void {
    const spec = this.getActiveWeapon();
    if (spec.isBomb) return;

    if (spec.isGrenade) {
      this.throwPlayerGrenade(false);
      return;
    }

    if (spec.isMelee) {
      this.fireCooldown = 60 / spec.rpm;
      this.viewmodel.triggerFire(true);
      this.sound.play2D(spec.sfx, 0.75, 0.08);
      this.addMicroShake(0.09, -0.004, 0, (Math.random() < 0.5 ? 1 : -1) * 0.007);
      this.performHitscan(
        this.camera.position.clone(),
        this.getAimForward(),
        spec,
        this.playerStats,
        0
      );
      return;
    }

    const mag = this.ammoInMag[spec.id] ?? 0;
    if (mag <= 0) {
      this.sound.play2D('dryfire', 0.6, 0.03);
      this.startReload();
      return;
    }

    this.ammoInMag[spec.id] = mag - 1;
    this.fireCooldown = 60 / spec.rpm;
    this.viewmodel.triggerFire(false);
    this.sound.play2D(spec.sfx, 0.85, 0.04);
    this.recordGunfireIntel(this.playerPos, this.playerStats.team);

    // Compute exact current spread & aim direction BEFORE applying this shot's recoil kick
    // so first shot and spaced taps land precisely where aimed
    const spread = this.computeCurrentSpread(spec, crouching, horizSpeed);
    const dir = this.getAimForward();
    this.performHitscan(this.camera.position.clone(), dir, spec, this.playerStats, spread);

    // Apply per-weapon spray pattern kick and burst/spray firing bloom
    const crouchRec = crouching ? spec.crouchRecoilMult : 1.0;
    const pat = spec.recoilPattern[Math.min(this.sprayIndex, spec.recoilPattern.length - 1)];
    this.recoilPitch = Math.min(0.24, this.recoilPitch + pat[0] * crouchRec);
    this.recoilYaw = THREE.MathUtils.clamp(this.recoilYaw + pat[1] * crouchRec, -0.14, 0.14);

    // Subtle weapon-scaled firing micro-shake (purely visual, complements recoil cleanly)
    const fireTrauma =
      spec.id === 'praezisionsgewehr'
        ? 0.34
        : spec.id === 'falke_70'
        ? 0.3
        : spec.id === 'wuestenadler'
        ? 0.28
        : spec.id === 'ak_74m'
        ? 0.22
        : spec.id === 'm4_karabiner'
        ? 0.19
        : spec.id === 'mp_kompakt'
        ? 0.14
        : 0.15;
    const rollSign = Math.random() < 0.5 ? 1 : -1;
    this.addMicroShake(
      fireTrauma * (0.82 + crouchRec * 0.18),
      fireTrauma * 0.022 * crouchRec,
      (Math.random() * 2 - 1) * fireTrauma * 0.008,
      rollSign * fireTrauma * 0.024
    );

    // Tight burst progression: shot 1 adds mild bloom, shots 2-3 modest, sustained spray climbs to cap
    const burstScale = this.sprayIndex === 0 ? 0.65 : this.sprayIndex <= 2 ? 0.85 : 1.0;
    this.recoilSpread = Math.min(
      spec.maxRecoilSpread,
      this.recoilSpread + spec.recoilSpreadPerShot * burstScale * crouchRec
    );
    this.sprayIndex++;
    this.timeSinceLastShot = 0;

    if (spec.isBoltAction && (this.ammoInMag[spec.id] ?? 0) > 0) {
      this.boltCycleTimer = 0.34;
    }

    if (spec.hasScope && this.scopeLevel > 0) {
      // Unscope after bolt-action shot so player feels the bolt cycle
      this.setScopeLevel(0);
    }
  }

  private getAimForward(): THREE.Vector3 {
    const aimEuler = new THREE.Euler(
      Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, this.playerPitch + this.recoilPitch)),
      this.playerYaw + this.recoilYaw,
      0,
      'YXZ'
    );
    return new THREE.Vector3(0, 0, -1).applyEuler(aimEuler).normalize();
  }

  private performHitscan(
    origin: THREE.Vector3,
    baseDir: THREE.Vector3,
    spec: (typeof WEAPONS)[WeaponId],
    shooter: CombatantStats,
    spread: number
  ): void {
    const dir = baseDir.clone();
    if (spread > 0) {
      // Circular 2D tangent-plane spread (pitch-independent, center-weighted like classic GoldSrc)
      const refUp = Math.abs(baseDir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(baseDir, refUp).normalize();
      const up = new THREE.Vector3().crossVectors(right, baseDir).normalize();
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.pow(Math.random(), 0.65) * spread;
      dir.addScaledVector(right, Math.cos(angle) * radius);
      dir.addScaledVector(up, Math.sin(angle) * radius);
      dir.normalize();
    }

    this.raycaster.set(origin, dir);
    this.raycaster.far = spec.range;

    // World wall hit distance
    const worldHits = this.raycaster.intersectObjects(this.map.wallMeshes, false);
    const wallHit = worldHits.length > 0 ? worldHits[0] : null;
    const wallDist = wallHit ? wallHit.distance : spec.range;

    // Enemy bot hitboxes
    const enemyHitMeshes: THREE.Object3D[] = [];
    for (const bot of this.bots) {
      if (!bot.stats.alive || bot.stats.team === shooter.team) continue;
      for (const hm of bot.hitMeshes) enemyHitMeshes.push(hm.mesh);
    }

    const botHits = this.raycaster.intersectObjects(enemyHitMeshes, false);
    let endPoint = wallHit ? wallHit.point.clone() : origin.clone().addScaledVector(dir, spec.range);

    if (botHits.length > 0 && botHits[0].distance < wallDist) {
      const hit = botHits[0];
      endPoint = hit.point.clone();
      const botId = hit.object.userData.botId as string;
      const zone = hit.object.userData.hitZone as 'head' | 'body' | 'legs';
      const targetBot = this.bots.find((b) => b.stats.id === botId);
      if (targetBot && targetBot.stats.alive) {
        this.impactVfx.spawnBloodSplatter(hit.point, dir, zone === 'head');
        this.applyDamage(targetBot.stats, shooter, spec, zone, targetBot, origin);
      }
    } else if (wallHit) {
      const worldNormal = wallHit.face
        ? wallHit.face.normal.clone().transformDirection(wallHit.object.matrixWorld).normalize()
        : dir.clone().negate();
      const surface = (wallHit.object.userData.surfaceType as SurfaceType) ?? 'stone';
      this.impactVfx.spawnSurfaceImpact(wallHit.point, worldNormal, surface, !spec.isMelee);
    }

    if (!spec.isMelee) {
      const startVis = shooter.isPlayer
        ? origin.clone().addScaledVector(dir, 0.55).add(new THREE.Vector3(0, -0.1, 0))
        : origin.clone();
      this.spawnTracer(startVis, endPoint);
    }
  }

  private applyDamage(
    victim: CombatantStats,
    attacker: CombatantStats,
    spec: (typeof WEAPONS)[WeaponId],
    zone: 'head' | 'body' | 'legs',
    victimBot?: BotEntity,
    sourcePos?: THREE.Vector3
  ): void {
    const zoneMult = zone === 'head' ? 4.0 : zone === 'legs' ? 0.75 : 1.0;
    let dmg = spec.damage * zoneMult;

    // Armor reduction (head protected only if hasHelmet)
    const armored = zone === 'head' ? victim.hasHelmet && victim.armor > 0 : victim.armor > 0 && zone !== 'legs';
    if (armored) {
      const absorbed = dmg * (1 - spec.armorPen);
      victim.armor = Math.max(0, victim.armor - absorbed * 0.5);
      dmg = dmg * spec.armorPen;
    }

    victim.hp -= dmg;
    const isLethal = victim.hp <= 0 && victim.alive;

    if (victimBot && victim.alive) {
      victimBot.takingFireTimer = 1.8;
      if (dmg > 0.5 && !isLethal) {
        triggerBotFlinch(victimBot, zone, sourcePos);
      }
      // Record attacker direction so the bot turns/seeks cover when shot from a flank
      if (attacker.isPlayer) {
        victimBot.lastSeenEnemyPos = this.playerPos.clone();
        victimBot.lastSeenEnemyTimer = 3.2;
      } else {
        const attackerBot = this.bots.find((b) => b.stats.id === attacker.id);
        if (attackerBot) {
          victimBot.lastSeenEnemyPos = attackerBot.pos.clone();
          victimBot.lastSeenEnemyTimer = 3.2;
        }
      }
    }

    if (attacker.isPlayer && victim.team !== attacker.team && dmg > 0.5) {
      const hitKind: HitMarkerKind =
        zone === 'head'
          ? isLethal
            ? 'headshot_kill'
            : 'headshot'
          : isLethal
          ? 'kill'
          : 'normal';
      this.hud.triggerHitMarker(hitKind);
      this.sound.playHitConfirm(hitKind);
      // Very subtle crisp hit-confirm micro-pulse (stronger on headshot/kill)
      if (hitKind === 'headshot' || hitKind === 'headshot_kill') {
        this.addMicroShake(0.15, 0.005, 0, (Math.random() < 0.5 ? 1 : -1) * 0.006);
      } else if (hitKind === 'kill') {
        this.addMicroShake(0.11, 0.0035, 0, 0);
      } else {
        this.addMicroShake(0.07, 0.002, 0, 0);
      }
    }
    if (victim.isPlayer && dmg > 0.5) {
      this.hud.triggerDamageFlash();
      this.sound.play2D(zone === 'head' ? 'hit_head' : 'hit_body', 0.65, 0.04);
      // Directional camera flinch proportional to damage taken
      const dmgNorm = Math.min(1, dmg / 50);
      const headMult = zone === 'head' ? 1.35 : 1.0;
      let sideDir = Math.random() < 0.5 ? 1 : -1;
      if (sourcePos) {
        const dx = sourcePos.x - this.playerPos.x;
        const dz = sourcePos.z - this.playerPos.z;
        const horizDist = Math.hypot(dx, dz);
        if (horizDist > 0.05) {
          const rightX = Math.cos(this.playerYaw);
          const rightZ = -Math.sin(this.playerYaw);
          sideDir = (dx * rightX + dz * rightZ) / horizDist;
        }
      }
      const trauma = Math.min(0.85, (0.22 + dmgNorm * 0.46) * headMult);
      const pitchJolt = (0.011 + dmgNorm * 0.026) * headMult;
      const yawJolt = -sideDir * (0.005 + dmgNorm * 0.012) * headMult;
      const rollJolt = -sideDir * (0.016 + dmgNorm * 0.032) * headMult;
      this.addMicroShake(trauma, pitchJolt, yawJolt, rollJolt, true);
    }

    if (isLethal) {
      victim.hp = 0;
      victim.alive = false;
      victim.deaths++;
      if (attacker.id !== victim.id) {
        attacker.kills++;
        attacker.money = Math.min(16000, attacker.money + spec.killReward);
      }

      if (victimBot) {
        // Keep visible so procedural death collapse plays out on the ground
        victimBot.vel.set(0, 0, 0);
        victimBot.deathProgress = 0.001;
        victimBot.deathFallDir = Math.random() < 0.5 ? 1 : -1;
        victimBot.deathHitZone = zone;
        victimBot.deathStartCrouch = victimBot.crouchAmount;
        // If bomb carrier died, drop C4 on the ground for Angreifer to retrieve
        if (victimBot.stats.hasBomb && !this.bombPlanted) {
          victimBot.stats.hasBomb = false;
          this.dropBomb(victimBot.pos);
        }
      } else if (victim.isPlayer) {
        if (this.playerStats.hasBomb && !this.bombPlanted) {
          this.playerStats.hasBomb = false;
          delete this.slotWeapons[5];
          this.dropBomb(this.playerPos);
        }
        this.boltCycleTimer = 0;
        this.setScopeLevel(0);
        this.cycleSpectator();
      }

      this.killfeed.unshift({
        killer: attacker.name,
        killerTeam: attacker.team,
        victim: victim.name,
        victimTeam: victim.team,
        weaponName: getWeaponName(spec.id, this.language),
        headshot: zone === 'head',
        timeLeft: 6.0,
      });
      if (this.killfeed.length > 4) this.killfeed.pop();

      this.checkEliminationWin();
    }
  }

  private createC4Mesh(): THREE.Group {
    if (this.tplC4) {
      return this.tplC4.clone(true);
    }
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.1, 0.22),
      new THREE.MeshLambertMaterial({ color: 0x7c7054 })
    );
    box.position.y = 0.05;
    g.add(box);
    return g;
  }

  private dropBomb(pos: THREE.Vector3): void {
    if (this.bombPlanted) return;
    const dropY = getGroundHeightAt(pos, this.map.stepColliders, 0.15);
    this.bombDroppedPos = new THREE.Vector3(pos.x, dropY, pos.z);
    this.bombDroppedSpotted = false;
    if (this.droppedBombMesh) {
      this.scene.remove(this.droppedBombMesh);
    }
    this.droppedBombMesh = this.createC4Mesh();
    this.droppedBombMesh.position.copy(this.bombDroppedPos);
    this.scene.add(this.droppedBombMesh);
  }

  private clearDroppedBomb(): void {
    this.bombDroppedPos = null;
    this.bombDroppedSpotted = false;
    if (this.droppedBombMesh) {
      this.scene.remove(this.droppedBombMesh);
      this.droppedBombMesh = null;
    }
  }

  private updateDroppedBombPickup(): void {
    if (!this.bombDroppedPos || this.bombPlanted || this.phase !== 'LIVE') return;

    // Player Angreifer pickup
    if (
      this.playerStats.team === 'angreifer' &&
      this.playerStats.alive &&
      this.playerPos.distanceTo(this.bombDroppedPos) < 2.2
    ) {
      this.playerStats.hasBomb = true;
      this.slotWeapons[5] = 'c4_sprengsatz';
      this.clearDroppedBomb();
      this.sound.play2D('ui_buy', 0.55, 0.03);
      return;
    }

    // Bot Angreifer pickup
    for (const bot of this.bots) {
      if (
        bot.stats.team === 'angreifer' &&
        bot.stats.alive &&
        bot.pos.distanceTo(this.bombDroppedPos) < 2.2
      ) {
        bot.stats.hasBomb = true;
        this.clearDroppedBomb();
        assignBotRoundGoal(
          bot,
          0,
          this.map,
          this.roundTacticSite,
          this.roundAngStrategy === 'fake_a_to_b' ? 'b_split' : this.roundAngStrategy,
          this.roundVerSetup,
          this.round
        );
        bot.stageTimer = 0;
        return;
      }
    }
  }

  private checkEliminationWin(): void {
    if (this.phase !== 'LIVE') return;
    const aliveAng =
      (this.playerStats.team === 'angreifer' && this.playerStats.alive ? 1 : 0) +
      this.bots.filter((b) => b.stats.team === 'angreifer' && b.stats.alive).length;
    const aliveVer =
      (this.playerStats.team === 'verteidiger' && this.playerStats.alive ? 1 : 0) +
      this.bots.filter((b) => b.stats.team === 'verteidiger' && b.stats.alive).length;

    const t = UI_STRINGS[this.language];
    if (aliveVer === 0) {
      this.endRound('angreifer', t.reasonAllDefElim);
    } else if (aliveAng === 0 && !this.bombPlanted) {
      this.endRound('verteidiger', t.reasonAllAtkElim);
    }
  }

  // ============================================================================
  // BOMB PLANT / DEFUSE / EXPLOSION
  // ============================================================================
  private getPlayerBombSite(): 'A' | 'B' | null {
    if (isPointInZone(this.playerPos, this.map.bombSiteA)) return 'A';
    if (isPointInZone(this.playerPos, this.map.bombSiteB)) return 'B';
    return null;
  }

  private updatePlayerBombInteraction(dt: number): void {
    const holdingE = this.keys.has('KeyE') && this.phase === 'LIVE' && !this.buyMenuOpen;

    // Plant C4
    const site = this.getPlayerBombSite();
    if (
      holdingE &&
      this.playerStats.team === 'angreifer' &&
      this.playerStats.hasBomb &&
      !this.bombPlanted &&
      site
    ) {
      this.plantProgress += dt;
      if (this.plantProgress >= PLANT_DURATION) {
        this.plantBomb(this.playerPos.clone(), site, this.playerStats);
        this.plantProgress = 0;
      }
    } else {
      this.plantProgress = 0;
    }

    // Defuse C4
    const defuseDur = this.playerStats.hasDefuseKit ? DEFUSE_DURATION_KIT : DEFUSE_DURATION;
    if (
      holdingE &&
      this.playerStats.team === 'verteidiger' &&
      this.bombPlanted &&
      this.playerPos.distanceTo(this.bombPos) < 2.6
    ) {
      this.defuseProgress += dt;
      if (this.defuseProgress >= defuseDur) {
        this.defuseBomb(this.playerStats);
        this.defuseProgress = 0;
      }
    } else {
      this.defuseProgress = 0;
    }
  }

  private plantBomb(pos: THREE.Vector3, site: 'A' | 'B', planter: CombatantStats): void {
    this.bombPlanted = true;
    this.bombSite = site;
    this.bombTimer = BOMB_TIMER_DURATION;
    const bombGroundY = getGroundHeightAt(pos, this.map.stepColliders, 0.15);
    this.bombPos.set(pos.x, bombGroundY, pos.z);
    this.bombBeepTimer = 0.2;

    planter.hasBomb = false;
    planter.money = Math.min(16000, planter.money + 300);
    if (planter.isPlayer) {
      delete this.slotWeapons[5];
      if (this.activeSlot === 5) this.switchSlot(this.slotWeapons[1] ? 1 : 2);
    }

    if (this.tplC4) {
      this.bombMesh = this.tplC4.clone(true);
    } else {
      const g = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.1, 0.22),
        new THREE.MeshLambertMaterial({ color: 0x7c7054 })
      );
      box.position.y = 0.05;
      g.add(box);
      this.bombMesh = g;
    }
    this.bombMesh.position.copy(this.bombPos);
    this.scene.add(this.bombMesh);

    this.bombLight.position.set(pos.x, bombGroundY + 0.35, pos.z);
    this.sound.play2D('c4_beep', 0.9, 0);
    this.sound.playAnnounceBombPlanted();
    const t = UI_STRINGS[this.language];
    this.hud.showRoundBanner(
      'BOMB HAS BEEN PLANTED',
      t.announceBombPlantedSub(site),
      {
        kicker: t.announceBombPlantedKicker(site),
        tone: 'alert',
        durationSec: 3.0,
      }
    );

    // Alert all Verteidiger bots to rotate rapidly to planted site, and assign Angreifer to guard hiding spots!
    const targetWp = site === 'A' ? 'site_a' : 'site_b';
    let guardIdx = 0;
    for (const bot of this.bots) {
      if (!bot.stats.alive) continue;
      if (bot.stats.team === 'verteidiger') {
        bot.tacticalState = 'retake';
        bot.holdSpot = null;
        bot.holdTimer = 0;
        bot.goalWaypoint = targetWp;
        bot.path = findShortestPath(this.map.waypoints, bot.pos, targetWp, this.map.colliders);
        bot.pathIndex = 0;
      } else {
        assignPostPlantGuardSpot(bot, guardIdx++, this.map, site, this.bombPos);
      }
    }
  }

  private defuseBomb(defuser: CombatantStats): void {
    this.bombPlanted = false;
    this.bombLight.intensity = 0;
    defuser.money = Math.min(16000, defuser.money + 300);
    this.endRound(
      'verteidiger',
      UI_STRINGS[this.language].reasonBombDefusedBy(defuser.name.toUpperCase()),
      'bomb_defused'
    );
  }

  private updateBombTimer(dt: number): void {
    if (!this.bombPlanted || this.phase !== 'LIVE') return;
    this.bombTimer -= dt;

    // Escalating beep interval: 1.0s down to 0.14s
    this.bombBeepTimer -= dt;
    if (this.bombBeepTimer <= 0) {
      const ratio = Math.max(0, this.bombTimer / BOMB_TIMER_DURATION);
      this.bombBeepTimer = 0.14 + ratio * 0.88;
      if (this.explosionLightTimer <= 0) {
        this.bombLight.color.setHex(0xff2211);
        this.bombLight.distance = 8;
        this.bombLight.position.set(this.bombPos.x, this.bombPos.y + 0.35, this.bombPos.z);
        this.bombLight.intensity = 6.5;
      }
      this.sound.play3D('c4_beep', this.bombPos, this.camera.position, this.playerYaw, 0.9, 65);
    } else if (this.explosionLightTimer <= 0) {
      this.bombLight.intensity = Math.max(0, this.bombLight.intensity - dt * 28);
    }

    if (this.bombTimer <= 0) {
      this.bombPlanted = false;
      this.bombLight.intensity = 0;
      this.sound.playExplosion3D(this.bombPos, this.camera.position, this.playerYaw, 1.25, 115);
      this.spawnExplosionFlash(this.bombPos, 5.5);
      this.applyExplosionConcussion(this.bombPos, 28.0, 1.0);
      // Explosion damage to nearby players
      if (this.playerStats.alive && this.playerPos.distanceTo(this.bombPos) < 16) {
        this.playerStats.hp = 0;
        this.playerStats.alive = false;
      }
      this.endRound(
        'angreifer',
        UI_STRINGS[this.language].reasonSiteDestroyed(this.bombSite ?? ''),
        'bomb_exploded'
      );
    }
  }

  private applyExplosionConcussion(blastPos: THREE.Vector3, maxRange: number, strength = 1.0): void {
    const dx = this.playerPos.x - blastPos.x;
    const dy = this.playerPos.y + 1.0 - blastPos.y;
    const dz = this.playerPos.z - blastPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist >= maxRange) return;

    const falloff = Math.pow(1 - dist / maxRange, 1.3) * strength;
    this.cameraShake = Math.min(1.0, Math.max(this.cameraShake, falloff * 1.05));

    // Directional camera jolt away from the blast
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);
    const horizDist = Math.max(0.001, Math.hypot(dx, dz));
    const sideDot = (dx * rightX + dz * rightZ) / horizDist;
    this.concussionRoll = Math.max(
      -0.22,
      Math.min(0.22, this.concussionRoll - sideDot * falloff * 0.16)
    );
    this.concussionPitch = Math.max(
      -0.14,
      Math.min(0.14, this.concussionPitch + falloff * 0.085)
    );

    // Subtle physical knockback impulse if very close to blast
    if (this.playerStats.alive && dist < 8.5) {
      const push = Math.pow(1 - dist / 8.5, 1.4) * 4.2 * strength;
      this.playerVel.x += (dx / horizDist) * push;
      this.playerVel.z += (dz / horizDist) * push;
      if (this.playerOnGround && push > 1.8) {
        this.playerVel.y = Math.max(this.playerVel.y, push * 0.55);
        this.playerOnGround = false;
      }
    }

    // Brief muffled-hearing & ear-ringing audio cue when very close
    if (dist < 11.5) {
      const earIntensity = Math.pow(1 - dist / 11.5, 1.15) * strength;
      this.sound.triggerConcussion(earIntensity);
    }
  }

  // ============================================================================
  // SPLITTERGRANATE & RAUCHGRANATE PHYSICS
  // ============================================================================
  private throwGrenade(
    startPos: THREE.Vector3,
    dir: THREE.Vector3,
    owner: CombatantStats,
    type: 'he' | 'smoke',
    underhand = false,
    inheritVel?: THREE.Vector3
  ): void {
    const grp = new THREE.Group();
    if (type === 'smoke') {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.056, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: 0x5c6662, roughness: 0.68, metalness: 0.24 })
      );
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.036, 10),
        new THREE.MeshStandardMaterial({ color: 0x3fa84a, roughness: 0.62 })
      );
      band.position.y = 0.025;
      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.024, 0.036, 8),
        new THREE.MeshStandardMaterial({ color: 0x8f98a2, roughness: 0.35, metalness: 0.7 })
      );
      fuse.position.y = 0.095;
      grp.add(body, band, fuse);
    } else {
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.068, 0.055, 5, 10),
        new THREE.MeshStandardMaterial({ color: 0x435d36, roughness: 0.78 })
      );
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.018, 10),
        new THREE.MeshStandardMaterial({ color: 0xdcb424, roughness: 0.55 })
      );
      band.position.y = 0.02;
      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.028, 0.036, 8),
        new THREE.MeshStandardMaterial({ color: 0x8f98a2, roughness: 0.35, metalness: 0.7 })
      );
      fuse.position.y = 0.095;
      grp.add(body, band, fuse);
    }
    grp.position.copy(startPos);
    this.scene.add(grp);

    const throwSpeed = underhand ? 8.6 : 16.8;
    const upBoost = underhand ? 2.2 : 3.6;
    const vel = dir.clone().multiplyScalar(throwSpeed);
    vel.y += upBoost;
    if (inheritVel) {
      vel.x += inheritVel.x * 0.35;
      vel.z += inheritVel.z * 0.35;
    }

    this.grenades.push({
      type,
      mesh: grp,
      pos: startPos.clone(),
      vel,
      fuse: type === 'smoke' ? 1.5 : 1.8,
      bounceCooldown: 0,
      ownerStats: owner,
    });
  }

  private updateGrenades(dt: number): void {
    const r = 0.12;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      if (g.bounceCooldown > 0) g.bounceCooldown = Math.max(0, g.bounceCooldown - dt);

      g.vel.y -= GRAVITY * 0.88 * dt;

      let bouncedSpeed = 0;
      let bounceSurface: 'stone' | 'wood' | 'metal' = 'stone';

      // Axis-resolved X step against world AABBs (walls & crates)
      const nextX = g.pos.x + g.vel.x * dt;
      let hitX = false;
      for (const b of this.map.colliders) {
        if (
          nextX + r > b.minX &&
          nextX - r < b.maxX &&
          g.pos.y + r > b.minY &&
          g.pos.y - r < b.maxY &&
          g.pos.z + r > b.minZ &&
          g.pos.z - r < b.maxZ
        ) {
          bouncedSpeed = Math.max(bouncedSpeed, Math.abs(g.vel.x));
          if (b.tag === 'crate') bounceSurface = 'wood';
          else if (b.tag === 'container') bounceSurface = 'metal';
          g.vel.x = -g.vel.x * 0.48;
          g.vel.z *= 0.84;
          hitX = true;
          break;
        }
      }
      if (!hitX) g.pos.x = nextX;

      // Axis-resolved Z step against world AABBs
      const nextZ = g.pos.z + g.vel.z * dt;
      let hitZ = false;
      for (const b of this.map.colliders) {
        if (
          g.pos.x + r > b.minX &&
          g.pos.x - r < b.maxX &&
          g.pos.y + r > b.minY &&
          g.pos.y - r < b.maxY &&
          nextZ + r > b.minZ &&
          nextZ - r < b.maxZ
        ) {
          bouncedSpeed = Math.max(bouncedSpeed, Math.abs(g.vel.z));
          if (b.tag === 'crate') bounceSurface = 'wood';
          else if (b.tag === 'container') bounceSurface = 'metal';
          g.vel.z = -g.vel.z * 0.48;
          g.vel.x *= 0.84;
          hitZ = true;
          break;
        }
      }
      if (!hitZ) g.pos.z = nextZ;

      // Axis-resolved Y step against floor and crate tops
      const nextY = g.pos.y + g.vel.y * dt;
      let hitY = false;
      if (nextY < r) {
        bouncedSpeed = Math.max(bouncedSpeed, Math.abs(g.vel.y));
        g.pos.y = r;
        g.vel.y = Math.abs(g.vel.y) > 0.9 ? -g.vel.y * 0.42 : 0;
        const groundDrag = g.type === 'smoke' ? 0.62 : 0.72;
        g.vel.x *= groundDrag;
        g.vel.z *= groundDrag;
        hitY = true;
      } else {
        for (const b of this.map.colliders) {
          if (
            g.pos.x + r > b.minX &&
            g.pos.x - r < b.maxX &&
            nextY + r > b.minY &&
            nextY - r < b.maxY &&
            g.pos.z + r > b.minZ &&
            g.pos.z - r < b.maxZ
          ) {
            bouncedSpeed = Math.max(bouncedSpeed, Math.abs(g.vel.y));
            if (b.tag === 'crate') bounceSurface = 'wood';
            else if (b.tag === 'container') bounceSurface = 'metal';
            if (g.vel.y < 0) {
              g.pos.y = b.maxY + r;
              g.vel.y = Math.abs(g.vel.y) > 0.9 ? -g.vel.y * 0.42 : 0;
              g.vel.x *= 0.7;
              g.vel.z *= 0.7;
            } else {
              g.pos.y = b.minY - r;
              g.vel.y = -g.vel.y * 0.42;
            }
            hitY = true;
            break;
          }
        }
      }
      if (!hitY) g.pos.y = nextY;

      // Play crisp surface-matched 3D metallic bounce clink on wall/floor/crate/container impact
      if (bouncedSpeed > 1.15 && g.bounceCooldown <= 0) {
        g.bounceCooldown = 0.13;
        const vol = Math.min(0.92, 0.28 + bouncedSpeed * 0.06);
        const bounceSfx =
          bounceSurface === 'wood'
            ? 'grenade_bounce_wood'
            : bounceSurface === 'metal'
            ? 'grenade_bounce_metal'
            : 'grenade_bounce';
        this.sound.play3D(bounceSfx, g.pos, this.camera.position, this.playerYaw, vol, 40, true, 0.08);
      }

      g.mesh.position.copy(g.pos);
      const spinSpeed = Math.min(1.0, g.vel.length() / 5.0);
      g.mesh.rotation.x += dt * 7.5 * spinSpeed;
      g.mesh.rotation.z += dt * 5.0 * spinSpeed;

      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);

        if (g.type === 'smoke') {
          this.sound.playSmokeDeploy3D(g.pos, this.camera.position, this.playerYaw, 0.96, 52);
          this.impactVfx.spawnSmokeCloud(g.pos, 17.0);
        } else {
          this.sound.playExplosion3D(g.pos, this.camera.position, this.playerYaw, 1.05, 86);
          this.spawnExplosionFlash(g.pos, 3.5);
          this.applyExplosionConcussion(g.pos, 18.0, 1.0);

          const playerDist = this.playerPos.distanceTo(g.pos);
          const radius = 9.0;
          const spec = WEAPONS.he_granate;
          const blastOrigin = new THREE.Vector3(g.pos.x, g.pos.y + 0.35, g.pos.z);

          // Damage player if in blast
          if (this.playerStats.alive && playerDist < radius) {
            const pTarget = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z);
            const coverMult = hasLineOfSight(blastOrigin, pTarget, this.map.colliders) ? 1.0 : 0.38;
            const falloff = Math.pow(1 - playerDist / radius, 1.15);
            const fakeSpec = { ...spec, damage: spec.damage * falloff * coverMult };
            this.applyDamage(this.playerStats, g.ownerStats, fakeSpec, 'body', undefined, g.pos);
          }

          // Damage bots if in blast
          for (const bot of this.bots) {
            if (!bot.stats.alive) continue;
            const d = bot.pos.distanceTo(g.pos);
            if (d < radius) {
              const bTarget = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.1, bot.pos.z);
              const coverMult = hasLineOfSight(blastOrigin, bTarget, this.map.colliders) ? 1.0 : 0.38;
              const falloff = Math.pow(1 - d / radius, 1.15);
              const fakeSpec = { ...spec, damage: spec.damage * falloff * coverMult };
              this.applyDamage(bot.stats, g.ownerStats, fakeSpec, 'body', bot, g.pos);
            }
          }
        }
      }
    }
  }

  private recordGunfireIntel(pos: THREE.Vector3, shooterTeam: Team): void {
    if (this.phase !== 'LIVE' || this.bombPlanted || shooterTeam !== 'angreifer') return;
    if (pos.x > 14 && pos.z < 24) {
      this.ctGunfireHeatA = Math.min(4.5, this.ctGunfireHeatA + 0.55);
    } else if (pos.x < -14 && pos.z < 24) {
      this.ctGunfireHeatB = Math.min(4.5, this.ctGunfireHeatB + 0.55);
    }
  }

  // ============================================================================
  // AI BOTS UPDATE
  // ============================================================================
  private updateBots(dt: number): void {
    // Even during FREEZETIME, keep bots animating their subtle idle ready stance
    if (this.phase === 'FREEZETIME') {
      for (const bot of this.bots) {
        bot.vel.set(0, 0, 0);
        bot.isAiming = false;
        bot.targetCrouch = 0;
        updateBotAnimation(bot, dt);
      }
      return;
    }

    const activeSmokes = this.impactVfx.getActiveSmokeVolumes();
    const diffCfg = BOT_DIFFICULTY_CONFIGS[this.botDifficulty];

    // Advance live round clock, decay gunfire heat, and trigger delayed team executes (Fake-A->B / Default)
    if (this.phase === 'LIVE') {
      this.roundElapsed += dt;
      this.ctGunfireHeatA = Math.max(0, this.ctGunfireHeatA - dt * 0.35);
      this.ctGunfireHeatB = Math.max(0, this.ctGunfireHeatB - dt * 0.35);

      if (
        !this.bombPlanted &&
        !this.delayedExecuteTriggered &&
        (this.roundAngStrategy === 'fake_a_to_b' || this.roundAngStrategy === 'default_control') &&
        this.roundElapsed >= this.delayedExecuteTime
      ) {
        this.delayedExecuteTriggered = true;
        for (const b of this.bots) {
          triggerBotDelayedExecute(b, this.map, this.roundAngStrategy, this.roundTacticSite);
        }
      }
    }

    // Track whether a CT is already defusing so teammates cover instead of piling onto the C4
    const activeDefuser = this.bombPlanted
      ? this.bots.find((b) => b.stats.alive && b.stats.team === 'verteidiger' && b.defuseProgress > 0.05) ?? null
      : null;

    // Shared CT intel: combine bomb sightings, visual enemy sightings, and gunfire heat per site
    let ctIntelScoreA = this.ctGunfireHeatA;
    let ctIntelScoreB = this.ctGunfireHeatB;
    if (this.phase === 'LIVE' && !this.bombPlanted) {
      const checkIntelPos = (pos: THREE.Vector3, weight: number) => {
        if (pos.x > 14 && pos.z < 18) {
          ctIntelScoreA += weight;
        } else if (pos.x < -14 && pos.z < 18) {
          ctIntelScoreB += weight;
        }
      };
      if (this.bombDroppedPos && this.bombDroppedSpotted) {
        checkIntelPos(this.bombDroppedPos, 4.0);
      }
      for (const bot of this.bots) {
        if (!bot.stats.alive || bot.stats.team !== 'verteidiger') continue;
        if (bot.lastSeenEnemyPos && bot.lastSeenEnemyTimer > 1.0) {
          checkIntelPos(bot.lastSeenEnemyPos, 1.35);
        }
      }
    }
    const ctIntelSite: 'A' | 'B' | null =
      ctIntelScoreA >= 1.6 && ctIntelScoreA >= ctIntelScoreB
        ? 'A'
        : ctIntelScoreB >= 1.6
        ? 'B'
        : null;
    const ctIntelStrength = ctIntelSite === 'A' ? ctIntelScoreA : ctIntelSite === 'B' ? ctIntelScoreB : 0;

    for (const bot of this.bots) {
      if (!bot.stats.alive) {
        updateBotAnimation(bot, dt);
        continue;
      }

      if (bot.fireCooldown > 0) bot.fireCooldown -= dt;
      if (bot.grenadeCooldown > 0) bot.grenadeCooldown -= dt;
      if (bot.avoidTimer > 0) bot.avoidTimer = Math.max(0, bot.avoidTimer - dt);
      if (bot.takingFireTimer > 0) bot.takingFireTimer = Math.max(0, bot.takingFireTimer - dt);
      if (bot.coverTimer > 0) bot.coverTimer = Math.max(0, bot.coverTimer - dt);
      if (bot.peekTimer > 0) bot.peekTimer = Math.max(0, bot.peekTimer - dt);
      if (bot.stageTimer > 0) bot.stageTimer = Math.max(0, bot.stageTimer - dt);
      if (bot.lastSeenEnemyTimer > 0) {
        bot.lastSeenEnemyTimer = Math.max(0, bot.lastSeenEnemyTimer - dt);
        if (bot.lastSeenEnemyTimer === 0) bot.lastSeenEnemyPos = null;
      }
      if (bot.reloadTimer > 0) {
        bot.reloadTimer -= dt;
        if (bot.reloadTimer <= 0) {
          bot.reloadTimer = 0;
          bot.reloadDuration = 0;
          bot.ammo = WEAPONS[bot.weapon].magSize;
        }
      }
      bot.cornerScanPhase += dt * (1.2 + diffCfg.cornerCheckFreq * 1.4);

      // Role-aware dynamic CT rotation:
      // - Rotators react quickly to gunfire or spotted enemies (intel >= 1.6)
      // - Opposite-site Anchors hold against single fakes and rotate on confirmed executes/bomb (intel >= 3.5)
      if (
        ctIntelSite &&
        bot.stats.team === 'verteidiger' &&
        !this.bombPlanted &&
        !bot.rotatedForIntel
      ) {
        const isRotator = bot.role === 'rotator';
        const isOppositeAnchor =
          this.botDifficulty !== 'leicht' &&
          ctIntelStrength >= 3.5 &&
          ((ctIntelSite === 'A' && bot.role === 'anchor_b') ||
            (ctIntelSite === 'B' && bot.role === 'anchor_a'));
        if (isRotator || isOppositeAnchor) {
          bot.intelRotateDelay += dt;
          const neededDelay = isRotator ? diffCfg.rotateDelay : diffCfg.rotateDelay + 1.1;
          if (bot.intelRotateDelay >= neededDelay) {
            bot.rotatedForIntel = true;
            bot.holdSpot = null;
            bot.holdTimer = 0;
            bot.tacticalState = 'retake';
            bot.assignedLane = ctIntelSite === 'A' ? 'a' : 'b';
            bot.goalWaypoint = ctIntelSite === 'A' ? 'site_a' : 'site_b';
            bot.path = findShortestPath(this.map.waypoints, bot.pos, bot.goalWaypoint, this.map.colliders);
            bot.pathIndex = 0;
          }
        }
      }

      const eyeH = 1.52 - bot.crouchAmount * 0.34;
      const botEye = new THREE.Vector3(bot.pos.x, eyeH, bot.pos.z);

      // 1. Find closest visible enemy (smoke clouds block bot sightlines!)
      let targetPos: THREE.Vector3 | null = null;
      let targetStats: CombatantStats | null = null;
      let targetBot: BotEntity | undefined;
      let bestDist = 52;

      if (this.playerStats.alive && this.playerStats.team !== bot.stats.team) {
        const pEye = new THREE.Vector3(this.playerPos.x, this.playerEyeY - 0.15, this.playerPos.z);
        const d = botEye.distanceTo(pEye);
        if (d < bestDist && hasLineOfSight(botEye, pEye, this.map.colliders, activeSmokes)) {
          bestDist = d;
          targetPos = pEye;
          targetStats = this.playerStats;
          targetBot = undefined;
        }
      }

      for (const other of this.bots) {
        if (!other.stats.alive || other.stats.team === bot.stats.team) continue;
        const oEye = new THREE.Vector3(other.pos.x, 1.42 - other.crouchAmount * 0.32, other.pos.z);
        const d = botEye.distanceTo(oEye);
        if (d < bestDist && hasLineOfSight(botEye, oEye, this.map.colliders, activeSmokes)) {
          bestDist = d;
          targetPos = oEye;
          targetStats = other.stats;
          targetBot = other;
        }
      }

      let wishVelX = 0;
      let wishVelZ = 0;
      let wantsMove = false;

      // 2. Active Cover Retreat (when reloading, low HP, or taking heavy fire)
      const needsCover =
        this.phase === 'LIVE' &&
        (bot.reloadTimer > 0.25 ||
          (targetPos !== null && (bot.stats.hp < 42 || bot.takingFireTimer > 1.05)));

      if (
        needsCover &&
        bot.coverTimer <= 0 &&
        (targetPos || bot.lastSeenEnemyPos) &&
        Math.random() < diffCfg.coverChance
      ) {
        const threat = targetPos ?? bot.lastSeenEnemyPos!;
        const foundCover = findNearbyCoverPosition(
          bot.pos,
          threat,
          this.map.colliders,
          this.map.bounds,
          PLAYER_RADIUS
        );
        if (foundCover) {
          bot.coverPos = foundCover;
          bot.coverTimer = bot.reloadTimer > 0 ? Math.max(1.2, bot.reloadTimer + 0.25) : 1.0 + Math.random() * 0.7;
          bot.tacticalState = 'take_cover';
        }
      }

      // 3. Execute Cover Retreat / Peek-out if currently taking cover
      if (bot.coverPos && bot.coverTimer > 0 && this.phase === 'LIVE') {
        const cdx = bot.coverPos.x - bot.pos.x;
        const cdz = bot.coverPos.z - bot.pos.z;
        const cdist = Math.hypot(cdx, cdz);
        const threatLook = targetPos ?? bot.lastSeenEnemyPos;
        if (threatLook) {
          bot.targetYaw = Math.atan2(-(threatLook.x - bot.pos.x), -(threatLook.z - bot.pos.z));
          bot.isAiming = true;
        }
        if (cdist > 0.75) {
          const steered = computeBotSteering(
            bot,
            cdx / cdist,
            cdz / cdist,
            this.bots,
            this.playerPos,
            this.playerStats.alive,
            this.map.colliders,
            PLAYER_RADIUS
          );
          const retreatSpeed = 4.9 * WEAPONS[bot.weapon].moveSpeedMult;
          wishVelX = steered.x * retreatSpeed;
          wishVelZ = steered.z * retreatSpeed;
          wantsMove = true;
          bot.targetCrouch = 0;
        } else {
          // Safely behind cover: crouch while reloading or recovering briefly
          bot.targetCrouch = 1;
          wantsMove = false;
        }
        // Still fire back if enemy pushes into view while retreating (and not reloading)
        if (targetPos && targetStats && bot.reloadTimer <= 0 && bot.fireCooldown <= 0) {
          bot.reactionTimer -= dt;
          if (bot.reactionTimer <= 0) {
            this.botFire(bot, botEye, targetPos, targetStats, targetBot);
          }
        }
        if (bot.coverTimer <= 0.05) {
          bot.coverPos = null;
          bot.peekTimer = diffCfg.peekDuration;
        }
      }
      // 4. Direct Combat Behavior
      else if (targetPos && targetStats && this.phase === 'LIVE') {
        bot.lastSeenEnemyPos = targetPos.clone();
        bot.lastSeenEnemyTimer = 4.0;

        // If CT spots the bomb carrier, share the callout immediately so rotators & anchors react!
        if (bot.stats.team === 'verteidiger' && targetStats.hasBomb && !this.bombPlanted) {
          const siteCall: 'A' | 'B' = targetPos.x >= 0 ? 'A' : 'B';
          if (siteCall === 'A') this.ctGunfireHeatA = Math.max(this.ctGunfireHeatA, 4.0);
          else this.ctGunfireHeatB = Math.max(this.ctGunfireHeatB, 4.0);
          for (const ally of this.bots) {
            if (ally.stats.alive && ally.stats.team === 'verteidiger' && ally.role === 'rotator' && !ally.rotatedForIntel) {
              ally.rotatedForIntel = true;
              ally.holdSpot = null;
              ally.holdTimer = 0;
              ally.tacticalState = 'retake';
              ally.assignedLane = siteCall === 'A' ? 'a' : 'b';
              ally.goalWaypoint = siteCall === 'A' ? 'site_a' : 'site_b';
              ally.path = findShortestPath(this.map.waypoints, ally.pos, ally.goalWaypoint, this.map.colliders);
              ally.pathIndex = 0;
            }
          }
        }

        const dx = targetPos.x - bot.pos.x;
        const dz = targetPos.z - bot.pos.z;
        const horizDist = Math.max(0.01, Math.hypot(dx, dz));
        bot.targetYaw = Math.atan2(-dx, -dz);
        bot.aimPitch = Math.atan2(targetPos.y - botEye.y, horizDist);
        bot.isAiming = true;

        // Tactical grenade throw during engagement
        if (bot.grenadeCooldown <= 0 && bot.fireCooldown <= 0 && Math.random() < dt * (0.4 + diffCfg.utilityChance * 0.7)) {
          if (bot.hasHeGrenade && horizDist > 8 && horizDist < 24) {
            bot.hasHeGrenade = false;
            bot.grenadeCooldown = 7.5;
            bot.fireCooldown = 0.65;
            const throwDir = new THREE.Vector3(dx, 0.25 * horizDist, dz).normalize();
            this.sound.play3D('grenade_throw', bot.pos, this.camera.position, this.playerYaw, 0.55, 28);
            this.throwGrenade(botEye.clone().addScaledVector(throwDir, 0.45), throwDir, bot.stats, 'he', false);
          } else if (bot.hasSmokeGrenade && horizDist > 14 && horizDist < 34) {
            bot.hasSmokeGrenade = false;
            bot.grenadeCooldown = 8.0;
            bot.fireCooldown = 0.65;
            const throwDir = new THREE.Vector3(dx, 0.18 * horizDist, dz).normalize();
            this.sound.play3D('grenade_throw', bot.pos, this.camera.position, this.playerYaw, 0.55, 28);
            this.throwGrenade(botEye.clone().addScaledVector(throwDir, 0.45), throwDir, bot.stats, 'smoke', false);
          }
        }

        // Strafe / crouch-shoot rhythm
        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeTimer =
            diffCfg.strafeIntervalMin +
            Math.random() * (diffCfg.strafeIntervalMax - diffCfg.strafeIntervalMin);
          bot.strafeDir = -bot.strafeDir;
        }
        const shouldCrouchShoot = horizDist > 13 && horizDist < 32 && bot.strafeTimer < 0.48;
        bot.targetCrouch = shouldCrouchShoot ? 1 : 0;

        const strafeSpeed = shouldCrouchShoot ? 0.55 : diffCfg.strafeSpeed;
        const rawX = Math.cos(bot.targetYaw) * bot.strafeDir;
        const rawZ = -Math.sin(bot.targetYaw) * bot.strafeDir;
        const steered = computeBotSteering(
          bot,
          rawX,
          rawZ,
          this.bots,
          this.playerPos,
          this.playerStats.alive,
          this.map.colliders,
          PLAYER_RADIUS
        );
        wishVelX = steered.x * strafeSpeed;
        wishVelZ = steered.z * strafeSpeed;
        wantsMove = strafeSpeed > 0.8;

        bot.reactionTimer -= dt;
        if (bot.reactionTimer <= 0 && bot.fireCooldown <= 0 && bot.reloadTimer <= 0) {
          this.botFire(bot, botEye, targetPos, targetStats, targetBot);
        }
      } else {
        bot.reactionTimer =
          diffCfg.reactionMin + Math.random() * (diffCfg.reactionMax - diffCfg.reactionMin);
        bot.isAiming = false;
        bot.aimPitch += (0 - bot.aimPitch) * Math.min(1, dt * 8);
        bot.targetCrouch = 0;

        // Proactive tactical utility when no enemy is directly visible:
        // (a) Throw HE at last-seen enemy position behind cover
        // (b) Throw Smoke at upcoming unsmoked choke point or planted bomb
        if (this.phase === 'LIVE' && bot.grenadeCooldown <= 0 && bot.fireCooldown <= 0) {
          if (
            bot.hasHeGrenade &&
            bot.lastSeenEnemyPos &&
            bot.lastSeenEnemyTimer > 0.6 &&
            bot.lastSeenEnemyTimer < 3.4 &&
            Math.random() < dt * diffCfg.utilityChance * 1.1
          ) {
            const dLast = bot.pos.distanceTo(bot.lastSeenEnemyPos);
            if (dLast > 7 && dLast < 23) {
              bot.hasHeGrenade = false;
              bot.grenadeCooldown = 8.0;
              bot.fireCooldown = 0.65;
              const throwDir = new THREE.Vector3(
                bot.lastSeenEnemyPos.x - bot.pos.x,
                0.27 * dLast,
                bot.lastSeenEnemyPos.z - bot.pos.z
              ).normalize();
              bot.targetYaw = Math.atan2(-throwDir.x, -throwDir.z);
              this.sound.play3D('grenade_throw', bot.pos, this.camera.position, this.playerYaw, 0.55, 28);
              this.throwGrenade(botEye.clone().addScaledVector(throwDir, 0.45), throwDir, bot.stats, 'he', false);
            }
          } else if (
            bot.hasSmokeGrenade &&
            Math.random() < dt * diffCfg.utilityChance * 0.55
          ) {
            const smokeTarget = chooseTacticalSmokeTarget(
              bot,
              this.map,
              this.bombPlanted,
              this.bombPlanted ? this.bombPos : null,
              activeSmokes
            );
            if (smokeTarget) {
              bot.hasSmokeGrenade = false;
              bot.grenadeCooldown = 9.0;
              bot.fireCooldown = 0.65;
              const dSmoke = Math.max(1, bot.pos.distanceTo(smokeTarget));
              const throwDir = new THREE.Vector3(
                smokeTarget.x - bot.pos.x,
                0.22 * dSmoke,
                smokeTarget.z - bot.pos.z
              ).normalize();
              bot.targetYaw = Math.atan2(-throwDir.x, -throwDir.z);
              this.sound.play3D('grenade_throw', bot.pos, this.camera.position, this.playerYaw, 0.55, 28);
              this.throwGrenade(botEye.clone().addScaledVector(throwDir, 0.45), throwDir, bot.stats, 'smoke', false);
            }
          }
        }

        // 5. Bomb planting (Angreifer bomb carrier)
        const site = checkBotBombZone(bot, this.map);
        if (
          this.phase === 'LIVE' &&
          bot.stats.team === 'angreifer' &&
          bot.stats.hasBomb &&
          !this.bombPlanted &&
          site
        ) {
          bot.targetCrouch = 1;
          bot.plantProgress += dt;
          if (bot.plantProgress >= PLANT_DURATION) {
            this.plantBomb(bot.pos.clone(), site, bot.stats);
            bot.plantProgress = 0;
          }
        }
        // 6. Bomb defusing (Verteidiger near planted bomb — only one defuses while teammates cover!)
        else if (
          this.phase === 'LIVE' &&
          bot.stats.team === 'verteidiger' &&
          this.bombPlanted &&
          bot.pos.distanceTo(this.bombPos) < 2.6 &&
          (!activeDefuser || activeDefuser === bot)
        ) {
          bot.targetCrouch = 1;
          const bdx = this.bombPos.x - bot.pos.x;
          const bdz = this.bombPos.z - bot.pos.z;
          bot.targetYaw = Math.atan2(-bdx, -bdz);
          bot.aimPitch = -0.35;
          bot.defuseProgress += dt;
          const botDefuseDur = bot.stats.hasDefuseKit ? DEFUSE_DURATION_KIT : DEFUSE_DURATION;
          if (bot.defuseProgress >= botDefuseDur) {
            this.defuseBomb(bot.stats);
            bot.defuseProgress = 0;
          }
        }
        // 7. Holding a tactical hiding spot / guarding planted bomb / covering defuser
        else if (
          bot.holdSpot &&
          bot.pathIndex >= bot.path.length &&
          bot.pos.distanceTo(bot.holdSpot.pos) < 1.8 &&
          (bot.tacticalState === 'guard_bomb' || bot.holdTimer > 0)
        ) {
          if (bot.tacticalState !== 'guard_bomb') {
            bot.holdTimer -= dt;
          }
          bot.targetCrouch = bot.holdSpot.crouch ? 1 : 0;
          bot.isAiming = true;
          const lookTarget = bot.lastSeenEnemyPos ?? bot.holdSpot.watchPos;
          const baseYaw = Math.atan2(-(lookTarget.x - bot.pos.x), -(lookTarget.z - bot.pos.z));
          const sweep = Math.sin(bot.cornerScanPhase * 0.7) * 0.22 * diffCfg.cornerCheckFreq;
          bot.targetYaw = baseYaw + sweep;
          wantsMove = false;
        }
        // 8. Waypoint & corridor navigation with corner-checking
        else {
          let dest: THREE.Vector3 | null = null;
          if (bot.stats.team === 'verteidiger' && this.bombPlanted && bot.pathIndex >= bot.path.length) {
            if (activeDefuser && activeDefuser !== bot && bot.pos.distanceTo(this.bombPos) < 9.5) {
              // Cover the defuser from nearby position, scanning approaches
              bot.isAiming = true;
              bot.targetCrouch = 0;
              bot.targetYaw += Math.sin(bot.cornerScanPhase) * 0.04;
              dest = null;
            } else {
              dest = this.bombPos;
            }
          } else if (
            bot.stats.team === 'angreifer' &&
            this.bombDroppedPos &&
            !this.bombPlanted &&
            bot.pos.distanceTo(this.bombDroppedPos) < 22
          ) {
            dest = this.bombDroppedPos;
          } else if (bot.pathIndex < bot.path.length) {
            dest = this.map.waypoints.get(bot.path[bot.pathIndex])?.pos ?? null;
          } else if (bot.holdSpot && bot.pos.distanceTo(bot.holdSpot.pos) >= 1.8) {
            dest = bot.holdSpot.pos;
          }

          if (dest) {
            const rawDx = dest.x - bot.pos.x;
            const rawDz = dest.z - bot.pos.z;
            const rawDist = Math.hypot(rawDx, rawDz);

            // Smooth corner cut: if close to current waypoint and have clear LOS to next, advance early
            let shouldAdvance = rawDist < 1.75;
            if (!shouldAdvance && rawDist < 3.0 && bot.pathIndex + 1 < bot.path.length) {
              const nextWp = this.map.waypoints.get(bot.path[bot.pathIndex + 1]);
              if (nextWp) {
                const nextEye = new THREE.Vector3(nextWp.pos.x, 1.35, nextWp.pos.z);
                if (hasLineOfSight(botEye, nextEye, this.map.colliders)) {
                  shouldAdvance = true;
                }
              }
            }

            if (shouldAdvance) {
              bot.pathIndex++;
              bot.stuckTimer = 0;
              bot.consecutiveStucks = 0;
              bot.lastCheckPos.copy(bot.pos);
              if (bot.pathIndex >= bot.path.length && this.phase === 'LIVE' && !bot.holdSpot) {
                const nextGoal =
                  bot.stats.team === 'angreifer'
                    ? this.bombPlanted
                      ? this.bombSite === 'A'
                        ? 'site_a'
                        : 'site_b'
                      : Math.random() < 0.5
                      ? 'site_a'
                      : 'site_b'
                    : this.bombPlanted
                    ? this.bombSite === 'A'
                      ? 'site_a'
                      : 'site_b'
                    : ['site_a', 'site_b', 'mid_north'][Math.floor(Math.random() * 3)];
                bot.goalWaypoint = nextGoal;
                bot.path = findShortestPath(this.map.waypoints, bot.pos, nextGoal, this.map.colliders);
                bot.pathIndex = 0;
              }
            } else {
              // Attenuate laneOffset in tight corridors/doorways so bots stay centered through doors
              const dirX = rawDx / rawDist;
              const dirZ = rawDz / rawDist;
              const leftClr = probeObstacleClearance(bot.pos.x, bot.pos.z, -dirZ, dirX, 2.2, PLAYER_RADIUS, this.map.colliders);
              const rightClr = probeObstacleClearance(bot.pos.x, bot.pos.z, dirZ, -dirX, 2.2, PLAYER_RADIUS, this.map.colliders);
              const narrowFactor = Math.min(leftClr, rightClr) < 0.75 ? 0.15 : 1.0;

              const perpX = -dirZ;
              const perpZ = dirX;
              const offScale = Math.min(1, rawDist / 4.0) * bot.laneOffset * narrowFactor;
              const goalX = dest.x + perpX * offScale;
              const goalZ = dest.z + perpZ * offScale;
              const dx = goalX - bot.pos.x;
              const dz = goalZ - bot.pos.z;
              const dist = Math.max(0.01, Math.hypot(dx, dz));

              const steered = computeBotSteering(
                bot,
                dx / dist,
                dz / dist,
                this.bots,
                this.playerPos,
                this.playerStats.alive,
                this.map.colliders,
                PLAYER_RADIUS
              );

              const rolePaceMult =
                bot.stageTimer > 0
                  ? 0.45
                  : bot.role === 'lurker' && bot.tacticalState === 'lurk'
                  ? 0.72
                  : 1.0;
              const speed = 4.9 * WEAPONS[bot.weapon].moveSpeedMult * rolePaceMult;
              wishVelX = steered.x * speed;
              wishVelZ = steered.z * speed;
              wantsMove = true;

              // Corner-checking / pre-aiming: look at last-seen enemy or sweep corners ahead!
              if (bot.lastSeenEnemyPos && bot.lastSeenEnemyTimer > 0.5 && bot.pos.distanceTo(bot.lastSeenEnemyPos) < 24) {
                bot.targetYaw = Math.atan2(
                  -(bot.lastSeenEnemyPos.x - bot.pos.x),
                  -(bot.lastSeenEnemyPos.z - bot.pos.z)
                );
                bot.isAiming = true;
              } else {
                const moveYaw = Math.atan2(-steered.x, -steered.z);
                const cornerSweep =
                  diffCfg.cornerCheckFreq > 0.3
                    ? Math.sin(bot.cornerScanPhase) * 0.28 * diffCfg.cornerCheckFreq
                    : 0;
                bot.targetYaw = moveYaw + cornerSweep;
              }
            }
          }
        }
      }

      // Smooth velocity acceleration & damping
      const accelRate = wantsMove ? 10.0 : 12.5;
      const alpha = Math.min(1, dt * accelRate);
      bot.vel.x += (wishVelX - bot.vel.x) * alpha;
      bot.vel.z += (wishVelZ - bot.vel.z) * alpha;

      bot.pos.x += bot.vel.x * dt;
      bot.pos.z += bot.vel.z * dt;

      // Smooth angular turn rate
      const turnRate = bot.isAiming ? diffCfg.aimTurnRate : 10.0;
      bot.yaw = lerpAngle(bot.yaw, bot.targetYaw, Math.min(1, dt * turnRate));
      bot.group.rotation.y = bot.yaw;

      // Spatial 3D surface-aware footsteps synced to actual velocity
      const actualSpeed = Math.hypot(bot.vel.x, bot.vel.z);
      const botSurface = detectSurfaceAt(bot.pos, this.map, PLAYER_RADIUS * 0.7);
      if (actualSpeed > 2.1 && bot.crouchAmount < 0.45) {
        bot.stepTimer -= dt;
        if (bot.stepTimer <= 0) {
          bot.stepTimer = Math.max(0.30, 0.50 - actualSpeed * 0.032);
          const surfaceVol = botSurface === 'metal' ? 0.50 : botSurface === 'wood' ? 0.46 : 0.42;
          const maxDist = botSurface === 'metal' ? 34 : botSurface === 'wood' ? 30 : 28;
          const speedScale = Math.min(1.08, 0.76 + (actualSpeed / 4.8) * 0.32);
          this.sound.playFootstep3D(
            botSurface,
            'run',
            bot.pos,
            this.camera.position,
            this.camera.rotation.y,
            surfaceVol * speedScale,
            maxDist,
            bot.stats.id
          );
        }
      } else if (actualSpeed > 0.85 && bot.crouchAmount < 0.45) {
        bot.stepTimer -= dt;
        if (bot.stepTimer <= 0) {
          bot.stepTimer = 0.58;
          const walkVol = botSurface === 'metal' ? 0.11 : 0.085;
          this.sound.playFootstep3D(
            botSurface,
            'walk',
            bot.pos,
            this.camera.position,
            this.camera.rotation.y,
            walkVol,
            10,
            bot.stats.id
          );
        }
      } else {
        bot.stepTimer = Math.min(bot.stepTimer, 0.15);
      }

      // Multi-stage stuck detection & A* detour recovery for narrow corridors/doorways
      if (wantsMove && !bot.isAiming) {
        bot.stuckTimer += dt;
        if (bot.stuckTimer >= 0.52) {
          const moved = bot.pos.distanceTo(bot.lastCheckPos);
          if (moved < 0.38) {
            bot.consecutiveStucks++;
            bot.avoidDir = -bot.avoidDir;
            bot.avoidTimer = 0.85;
            if (bot.coverPos) {
              bot.coverPos = null;
              bot.coverTimer = 0;
            }
            if (bot.consecutiveStucks >= 2) {
              const blockedId = bot.path[bot.pathIndex];
              const avoid = blockedId ? new Set<string>([blockedId]) : undefined;
              bot.path = findShortestPath(this.map.waypoints, bot.pos, bot.goalWaypoint, this.map.colliders, avoid);
              bot.pathIndex = 0;
              bot.consecutiveStucks = 0;
            } else if (bot.pathIndex + 1 < bot.path.length) {
              bot.pathIndex++;
            } else {
              bot.path = findShortestPath(this.map.waypoints, bot.pos, bot.goalWaypoint, this.map.colliders);
              bot.pathIndex = 0;
            }
          } else {
            bot.consecutiveStucks = 0;
          }
          bot.stuckTimer = 0;
          bot.lastCheckPos.copy(bot.pos);
        }
      } else {
        bot.stuckTimer = 0;
        bot.lastCheckPos.copy(bot.pos);
      }
    }

    // Hard minimum separation pass so bots NEVER overlap/stack into each other
    resolveBotSeparation(this.bots, this.playerPos, this.playerStats.alive, 0.88);

    // Final world collider pass + sync mesh transforms & procedural animations
    for (const bot of this.bots) {
      if (!bot.stats.alive) continue;
      resolveCircleColliders(bot.pos, PLAYER_RADIUS, this.map.colliders, this.map.bounds);
      bot.pos.y = getGroundHeightAt(bot.pos, this.map.stepColliders, PLAYER_RADIUS * 0.7);
      if (bot.prevY - bot.pos.y > 0.22) {
        const dropSurface = detectSurfaceAt(bot.pos, this.map, PLAYER_RADIUS * 0.7);
        const dropImpact = Math.min(1, (bot.prevY - bot.pos.y) / 0.65);
        this.sound.playLanding3D(
          dropSurface,
          bot.pos,
          this.camera.position,
          this.camera.rotation.y,
          dropImpact,
          30,
          bot.stats.id
        );
      }
      bot.prevY = bot.pos.y;
      bot.group.position.copy(bot.pos);
      updateBotAnimation(bot, dt);
    }
  }

  private botFire(
    bot: BotEntity,
    from: THREE.Vector3,
    targetPos: THREE.Vector3,
    targetStats: CombatantStats,
    targetBot?: BotEntity
  ): void {
    const spec = WEAPONS[bot.weapon];
    if (bot.ammo <= 0) {
      bot.reloadTimer = spec.reloadTime;
      bot.reloadDuration = spec.reloadTime;
      return;
    }

    const diffCfg = BOT_DIFFICULTY_CONFIGS[this.botDifficulty];

    bot.ammo--;
    bot.recoilKick = 1.0;
    bot.muzzleTimer = 0.055;
    // Bots shoot in controlled tactical bursts tuned by difficulty
    bot.fireCooldown = Math.max(diffCfg.minFireCooldown, (60 / spec.rpm) * diffCfg.burstCooldownMult);
    this.sound.play3D(spec.sfx, bot.pos, this.camera.position, this.playerYaw, 0.72, 54);
    this.recordGunfireIntel(bot.pos, bot.stats.team);

    const dir = new THREE.Vector3().subVectors(targetPos, from).normalize();
    const dist = from.distanceTo(targetPos);

    // Visual tracer with difficulty-tuned bot spread
    const aimSpread = diffCfg.aimSpread;
    const shotDir = dir.clone();
    shotDir.x += (Math.random() * 2 - 1) * aimSpread;
    shotDir.y += (Math.random() * 2 - 1) * aimSpread;
    shotDir.z += (Math.random() * 2 - 1) * aimSpread;
    shotDir.normalize();

    // Hit probability based on distance & difficulty (fair & readable tactical combat)
    const hitChance = Math.max(
      diffCfg.hitChanceMin,
      diffCfg.hitChanceBase - dist * diffCfg.hitChanceDistFalloff
    );
    if (Math.random() < hitChance) {
      const zone: 'head' | 'body' | 'legs' = Math.random() < diffCfg.headshotChance ? 'head' : 'body';
      if (targetBot) {
        const hitY =
          zone === 'head'
            ? 1.54 - targetBot.crouchAmount * 0.34
            : 1.12 - targetBot.crouchAmount * 0.24;
        const hitPoint = new THREE.Vector3(targetBot.pos.x, hitY, targetBot.pos.z);
        this.impactVfx.spawnBloodSplatter(hitPoint, shotDir, zone === 'head');
        this.spawnTracer(from, hitPoint);
      } else {
        const tracerEnd = from.clone().addScaledVector(shotDir, Math.min(dist, spec.range));
        this.spawnTracer(from, tracerEnd);
      }
      this.applyDamage(targetStats, bot.stats, spec, zone, targetBot, bot.pos);
    } else {
      // Missed shot: raycast against world geometry so stray bot rounds kick up dust & leave bullet holes
      this.raycaster.set(from, shotDir);
      this.raycaster.far = spec.range;
      const wallHits = this.raycaster.intersectObjects(this.map.wallMeshes, false);
      if (wallHits.length > 0) {
        const wh = wallHits[0];
        const worldNormal = wh.face
          ? wh.face.normal.clone().transformDirection(wh.object.matrixWorld).normalize()
          : shotDir.clone().negate();
        const surface = (wh.object.userData.surfaceType as SurfaceType) ?? 'stone';
        this.impactVfx.spawnSurfaceImpact(wh.point, worldNormal, surface, true);
        this.spawnTracer(from, wh.point);
      } else {
        const tracerEnd = from.clone().addScaledVector(shotDir, Math.min(dist + 2, spec.range));
        this.spawnTracer(from, tracerEnd);
      }
    }
  }

  // ============================================================================
  // SPECTATOR MODE
  // ============================================================================
  private cycleSpectator(): void {
    const aliveAllies = this.bots.filter((b) => b.stats.team === this.playerStats.team && b.stats.alive);
    if (aliveAllies.length === 0) return;
    this.spectateBotIndex = (this.spectateBotIndex + 1) % aliveAllies.length;
  }

  private getSpectatedBot(): BotEntity | null {
    const aliveAllies = this.bots.filter((b) => b.stats.team === this.playerStats.team && b.stats.alive);
    if (aliveAllies.length === 0) return null;
    return aliveAllies[this.spectateBotIndex % aliveAllies.length];
  }

  private updateSpectatorCamera(dt: number): void {
    const target = this.getSpectatedBot();
    this.viewmodel.root.visible = false;
    if (target) {
      const backX = Math.sin(target.yaw) * 3.2;
      const backZ = Math.cos(target.yaw) * 3.2;
      const desired = new THREE.Vector3(target.pos.x + backX, 2.7, target.pos.z + backZ);
      this.camera.position.lerp(desired, Math.min(1, dt * 8));
      this.camera.lookAt(target.pos.x, 1.45, target.pos.z);
    }
  }

  // ============================================================================
  // VFX (TRACERS, IMPACT DECALS & PARTICLES, EXPLOSION)
  // ============================================================================
  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffe484, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.065 });
  }

  private spawnExplosionFlash(pos: THREE.Vector3, scale: number): void {
    // Flash pooled point light warm orange-white (reuses bombLight to keep PointLight count <= 4)
    const sNorm = scale / 3.5;
    this.bombLight.color.setHex(0xffaa44);
    this.bombLight.position.set(pos.x, Math.max(0.85, pos.y + 0.95), pos.z);
    this.bombLight.intensity = Math.max(this.bombLight.intensity, 26 * sNorm);
    this.bombLight.distance = 20 * sNorm;
    this.explosionLightTimer = 0.28;

    this.impactVfx.spawnExplosionDust(pos, scale, this.map.colliders);
  }

  private updateVfx(dt: number): void {
    this.impactVfx.update(dt);

    if (this.explosionLightTimer > 0) {
      this.explosionLightTimer = Math.max(0, this.explosionLightTimer - dt);
      this.bombLight.intensity = Math.max(0, this.bombLight.intensity - dt * 95);
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) {
        this.scene.remove(this.tracers[i].line);
        this.tracers[i].line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) {
        this.scene.remove(this.decals[i].mesh);
        this.decals[i].mesh.geometry.dispose();
        (this.decals[i].mesh.material as THREE.Material).dispose();
        this.decals.splice(i, 1);
      }
    }
    for (let i = this.killfeed.length - 1; i >= 0; i--) {
      this.killfeed[i].timeLeft -= dt;
      if (this.killfeed[i].timeLeft <= 0) this.killfeed.splice(i, 1);
    }
  }

  // ============================================================================
  // TACTICAL ENEMY & DROPPED BOMB SPOTTING (FOR MINI-RADAR)
  // ============================================================================
  private updateEnemySpotting(dt: number, activeSmokes: Array<{ center: THREE.Vector3; radius: number }>): void {
    // Decay existing spotted markers & remove dead enemies
    for (const [id, entry] of this.spottedEnemies.entries()) {
      entry.timeLeft -= dt;
      const bot = this.bots.find((b) => b.stats.id === id);
      if (entry.timeLeft <= 0 || !bot || !bot.stats.alive) {
        this.spottedEnemies.delete(id);
      }
    }

    if (this.phase !== 'LIVE') return;
    this.spotCheckTimer -= dt;
    if (this.spotCheckTimer > 0) return;
    this.spotCheckTimer = 0.16;

    const myTeam = this.playerStats.team;
    const observers: THREE.Vector3[] = [];
    if (this.playerStats.alive) {
      observers.push(new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.playerEyeY - 0.1, this.playerPos.z));
    }
    for (const bot of this.bots) {
      if (bot.stats.alive && bot.stats.team === myTeam) {
        observers.push(new THREE.Vector3(bot.pos.x, bot.pos.y + 1.48, bot.pos.z));
      }
    }
    if (observers.length === 0) return;

    for (const enemy of this.bots) {
      if (!enemy.stats.alive || enemy.stats.team === myTeam) continue;
      const enemyEye = new THREE.Vector3(enemy.pos.x, enemy.pos.y + 1.42, enemy.pos.z);
      for (const obs of observers) {
        if (obs.distanceTo(enemyEye) < 46 && hasLineOfSight(obs, enemyEye, this.map.colliders, activeSmokes)) {
          this.spottedEnemies.set(enemy.stats.id, {
            id: enemy.stats.id,
            pos: enemy.pos.clone(),
            timeLeft: 2.2,
            hasBomb: enemy.stats.hasBomb,
          });
          break;
        }
      }
    }

    // Check if Verteidiger team spots a dropped bomb on the ground
    if (this.bombDroppedPos && !this.bombPlanted && myTeam === 'verteidiger' && !this.bombDroppedSpotted) {
      const bombTarget = new THREE.Vector3(
        this.bombDroppedPos.x,
        this.bombDroppedPos.y + 0.25,
        this.bombDroppedPos.z
      );
      for (const obs of observers) {
        if (obs.distanceTo(bombTarget) < 28 && hasLineOfSight(obs, bombTarget, this.map.colliders, activeSmokes)) {
          this.bombDroppedSpotted = true;
          break;
        }
      }
    }
  }

  // ============================================================================
  // FIXED SIMULATION STEP & RENDER LOOP
  // ============================================================================
  private stepSimulation(dt: number): void {
    if (this.screen === 'title') {
      this.titleOrbitAngle += dt * 0.14;
      const r = 48;
      this.camera.position.set(Math.cos(this.titleOrbitAngle) * r, 21.0, Math.sin(this.titleOrbitAngle) * r);
      this.camera.lookAt(0, 1.5, -2);
      this.viewmodel.root.visible = false;
      return;
    }

    if (this.screen !== 'playing' || this.paused || this.pauseMenuOpen) return;

    // Round Phase State Machine
    this.phaseTimer -= dt;
    const t = UI_STRINGS[this.language];
    if (this.phase === 'FREEZETIME') {
      if (this.phaseTimer <= 0) {
        this.phase = 'LIVE';
        this.phaseTimer = ROUND_TIME;
        this.liveElapsed = 0;
        this.sound.playAnnounceRoundStart();
        this.hud.showRoundBanner(
          'GO! GO! GO!',
          t.announceRoundLive(this.round),
          {
            kicker: 'RADIO // LIVE',
            tone: 'go',
            durationSec: 2.4,
          }
        );
      }
    } else if (this.phase === 'LIVE') {
      this.liveElapsed += dt;
      if (!this.bombPlanted && this.phaseTimer <= 0) {
        this.endRound('verteidiger', t.reasonTimeExpired, 'time_expired');
      }
    } else if (this.phase === 'ROUND_END') {
      if (this.phaseTimer <= 0) {
        this.round++;
        this.startRound();
      }
    }

    this.updatePlayer(dt);
    this.sound.updateListener(this.camera.position, this.camera.rotation.y, this.camera.rotation.x);
    this.updateBots(dt);
    this.updateDroppedBombPickup();
    this.updateBombTimer(dt);
    this.updateGrenades(dt);
    this.updateVfx(dt);

    const activeSmokeVolumes = this.impactVfx.getActiveSmokeVolumes();
    this.updateEnemySpotting(dt, activeSmokeVolumes);

    // Build HUD update — sync crosshair bloom tightly to actual spread (base + movement + air + recoil)
    const activeWpn = this.getActiveWeapon();
    const crouching = this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    this.currentSpread = this.computeCurrentSpread(activeWpn, crouching, horizSpeed);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const pixelsPerRad = (Math.max(360, window.innerHeight) * 0.5) / Math.tan(fovRad * 0.5);
    const minGapPx =
      activeWpn.isMelee || activeWpn.isGrenade || activeWpn.isBomb
        ? 4
        : crouching
        ? 2.2
        : 3.0;
    const recoilVisualKickPx = Math.min(8, Math.hypot(this.recoilPitch, this.recoilYaw) * 42);
    const targetCrosshairPx = Math.min(
      44,
      minGapPx + this.currentSpread * pixelsPerRad * 0.95 + recoilVisualKickPx
    );
    const chRate = targetCrosshairPx > this.currentCrosshairPx ? 36 : 24;
    this.currentCrosshairPx +=
      (targetCrosshairPx - this.currentCrosshairPx) * (1 - Math.exp(-chRate * dt));
    const dynamicSpreadPx = this.currentCrosshairPx;

    let actionHint = '';
    let progressLabel = '';
    let progressRatio = 0;

    if (this.canPlayerBuy() && !this.buyMenuOpen) {
      actionHint = t.hintOpenBuy;
    } else if (this.phase === 'LIVE' && activeWpn.isGrenade && !this.buyMenuOpen) {
      actionHint = t.hintGrenadeControls;
    }
    const inSite = this.getPlayerBombSite();
    if (
      this.phase === 'LIVE' &&
      this.playerStats.team === 'angreifer' &&
      this.playerStats.hasBomb &&
      !this.bombPlanted &&
      inSite
    ) {
      actionHint = t.hintPlantBomb(inSite);
    } else if (
      this.phase === 'LIVE' &&
      this.playerStats.team === 'verteidiger' &&
      this.bombPlanted &&
      this.playerPos.distanceTo(this.bombPos) < 2.6
    ) {
      actionHint = this.playerStats.hasDefuseKit ? t.hintDefuseKit : t.hintDefuseNoKit;
    }

    const defuseDur = this.playerStats.hasDefuseKit ? DEFUSE_DURATION_KIT : DEFUSE_DURATION;
    if (this.plantProgress > 0) {
      progressLabel = t.progPlanting;
      progressRatio = this.plantProgress / PLANT_DURATION;
    } else if (this.defuseProgress > 0) {
      progressLabel = this.playerStats.hasDefuseKit ? t.progDefusingKit : t.progDefusing;
      progressRatio = this.defuseProgress / defuseDur;
    } else if (this.reloadTimer > 0 && this.reloadDuration > 0) {
      progressLabel = t.progReloading;
      progressRatio = 1 - this.reloadTimer / this.reloadDuration;
    }

    const zoneLabel = this.getCurrentCalloutLabel();
    const specBot = !this.playerStats.alive ? this.getSpectatedBot() : null;
    const smokeObscurity = this.impactVfx.getSmokeObscurityAt(this.camera.position);

    const equippedSkinId = isCustomizableWeapon(activeWpn.id)
      ? this.weaponSkins[activeWpn.id]
      : 'standard';
    const equippedSkinName =
      equippedSkinId !== 'standard' ? getSkinText(equippedSkinId, this.language).name : undefined;

    // Identify current bomb carrier
    let bombCarrierName: string | null = null;
    let bombCarrierIsPlayer = false;
    if (!this.bombPlanted) {
      if (this.playerStats.alive && this.playerStats.hasBomb) {
        bombCarrierName = this.playerStats.name;
        bombCarrierIsPlayer = true;
      } else {
        const carrierBot = this.bots.find((b) => b.stats.alive && b.stats.hasBomb);
        if (carrierBot) bombCarrierName = carrierBot.stats.name;
      }
    }

    const slotAmmo: Partial<Record<WeaponId, { mag: number; reserve: number }>> = {};
    for (const s of [1, 2] as WeaponSlot[]) {
      const wid = this.slotWeapons[s];
      if (wid) {
        slotAmmo[wid] = {
          mag: this.ammoInMag[wid] ?? 0,
          reserve: this.ammoReserve[wid] ?? 0,
        };
      }
    }

    this.hud.update(
      dt,
      {
        phase: this.phase,
        phaseTimer: this.phaseTimer,
        round: this.round,
        scoreAngreifer: this.scoreAngreifer,
        scoreVerteidiger: this.scoreVerteidiger,
        bombPlanted: this.bombPlanted,
        bombSite: this.bombSite,
        bombTimer: this.bombTimer,
        bombPos: this.bombPlanted ? this.bombPos : null,
        bombDroppedPos: this.bombDroppedPos,
        bombDroppedSpotted: this.bombDroppedSpotted,
        bombCarrierName,
        bombCarrierIsPlayer,
        hp: this.playerStats.hp,
        armor: this.playerStats.armor,
        hasHelmet: this.playerStats.hasHelmet,
        hasDefuseKit: this.playerStats.hasDefuseKit,
        money: this.playerStats.money,
        alive: this.playerStats.alive,
        inBuyZone: this.canPlayerBuy(),
        inBombSite: inSite,
        spectateName: specBot ? specBot.stats.name : null,
        weaponId: activeWpn.id,
        equippedSkinName,
        ammo: this.ammoInMag[activeWpn.id] ?? 0,
        reserve: this.ammoReserve[activeWpn.id] ?? 0,
        slotWeapons: this.slotWeapons,
        slotAmmo,
        ownedSlots: {
          1: !!this.slotWeapons[1],
          2: !!this.slotWeapons[2],
          3: !!this.slotWeapons[3],
          4: !!this.slotWeapons[4],
          5: !!this.slotWeapons[5],
        },
        activeSlot: this.activeSlot,
        grenades: {
          he: this.ownedGrenades.he_granate,
          smoke: this.ownedGrenades.rauch_granate,
        },
        smokeObscurity,
        activeSmokeVolumes,
        spottedEnemies: Array.from(this.spottedEnemies.values()),
        crosshairSpreadPx: dynamicSpreadPx,
        scoped: this.scopeLevel > 0,
        scopeLevel: this.scopeLevel,
        actionHint,
        progressLabel,
        progressRatio,
        zoneLabel,
        killfeed: this.killfeed,
        playerPos: this.playerPos,
        playerYaw: this.playerYaw,
        playerTeam: this.playerStats.team,
        allCombatants: [
          { stats: this.playerStats, pos: this.playerPos, yaw: this.playerYaw },
          ...this.bots.map((b) => ({ stats: b.stats, pos: b.pos, yaw: b.yaw })),
        ],
      },
      this.map
    );
  }

  private getCurrentCalloutLabel(): string {
    return this.map.getCallout(this.playerPos);
  }

  private animate = (time: number): void => {
    requestAnimationFrame(this.animate);
    this.timer.update(time);
    const dt = Math.min(0.05, this.timer.getDelta());
    this.stepSimulation(dt);
    const weatherAudio = this.weatherSystem.update(
      dt,
      this.camera.position,
      this.scene.fog as THREE.Fog,
      this.map,
      this.sunLight,
      this.hemiLight
    );
    const titleAudioScale = this.screen === 'title' ? 0.55 : 1.0;
    this.sound.setWeatherAudio(
      weatherAudio.kind,
      weatherAudio.intensity * titleAudioScale,
      weatherAudio.sheltered
    );
    this.skyDome.uniforms.uTime.value += dt;
    this.skyDome.mesh.position.copy(this.camera.position);
    if (this.inventoryOpen) {
      this.inventoryPreview.updateAndRender(dt, this.renderer);
    }
    this.renderer.render(this.scene, this.camera);
  };

  // ============================================================================
  // WINDOW.GAME DEBUG & PLAYTEST HANDLE
  // ============================================================================
  private buildStateSnapshot(): GameStateSnapshot {
    const w = this.getActiveWeapon();
    const equippedSkin = isCustomizableWeapon(w.id) ? this.weaponSkins[w.id] : 'standard';
    return {
      screen: this.screen,
      language: this.language,
      mapId: this.map.id,
      mapName: this.map.name,
      botDifficulty: this.botDifficulty,
      weatherMode: this.weatherMode,
      weatherLabel: this.weatherSystem.getDisplayLabel(),
      score: this.playerStats.kills * 100 + this.scoreAngreifer * 10 + this.scoreVerteidiger * 10,
      lives: this.playerStats.alive ? 1 : 0,
      round: this.round,
      phase: this.phase,
      phaseTimer: Number(this.phaseTimer.toFixed(2)),
      scoreAngreifer: this.scoreAngreifer,
      scoreVerteidiger: this.scoreVerteidiger,
      bombPlanted: this.bombPlanted,
      bombDropped: !!this.bombDroppedPos,
      bombSite: this.bombSite,
      bombTimer: Number(this.bombTimer.toFixed(2)),
      buyMenuOpen: this.buyMenuOpen,
      inventoryOpen: this.inventoryOpen,
      pauseMenuOpen: this.pauseMenuOpen,
      activeGrenades: this.grenades.length,
      activeSmokes: this.impactVfx.getActiveSmokeVolumes().length,
      weaponSkins: { ...this.weaponSkins },
      footstepEvents: this.sound.footstepCount,
      lastFootstep: this.sound.lastFootstep,
      lastAnnouncement: this.sound.lastAnnouncement,
      announcementCount: this.sound.announcementCount,
      hitMarkerActive: this.hud.isHitMarkerActive(),
      hitMarkerKind: this.hud.getHitMarkerKind(),
      hitConfirmCount: this.sound.hitConfirmCount,
      lastHitConfirm: this.sound.lastHitConfirm,
      tStrategy: ANGREIFER_STRATEGY_LABELS[this.roundAngStrategy],
      ctSetup: VERTEIDIGER_SETUP_LABELS[this.roundVerSetup],
      botRoles: this.bots.map((b) => ({
        name: b.stats.name,
        team: b.stats.team,
        role: b.role,
        lane: b.assignedLane,
        state: b.tacticalState,
      })),
      player: {
        x: Number(this.playerPos.x.toFixed(2)),
        y: Number(this.playerPos.y.toFixed(2)),
        z: Number(this.playerPos.z.toFixed(2)),
        yaw: Number(this.playerYaw.toFixed(2)),
        pitch: Number(this.playerPitch.toFixed(2)),
        hp: Math.ceil(this.playerStats.hp),
        armor: Math.ceil(this.playerStats.armor),
        hasHelmet: this.playerStats.hasHelmet,
        hasDefuseKit: this.playerStats.hasDefuseKit,
        money: this.playerStats.money,
        alive: this.playerStats.alive,
        team: this.playerStats.team,
        weapon: w.id,
        equippedSkin,
        ammo: this.ammoInMag[w.id] ?? 0,
        reserve: this.ammoReserve[w.id] ?? 0,
        scopeLevel: this.scopeLevel,
        hasBomb: this.playerStats.hasBomb,
        inBuyZone: this.canPlayerBuy(),
        inBombSite: this.getPlayerBombSite(),
        grenades: {
          he: this.ownedGrenades.he_granate,
          smoke: this.ownedGrenades.rauch_granate,
        },
        crouching: this.keys.has('ControlLeft') || this.keys.has('ControlRight'),
        surface: this.playerSurface,
        spread: Number(this.currentSpread.toFixed(5)),
        recoilPitch: Number(this.recoilPitch.toFixed(4)),
        recoilYaw: Number(this.recoilYaw.toFixed(4)),
        sprayIndex: this.sprayIndex,
        crosshairGapPx: Number(this.currentCrosshairPx.toFixed(2)),
        microShake: Number(this.microShake.toFixed(3)),
        punchPitch: Number(this.punchPitch.toFixed(4)),
        punchRoll: Number(this.punchRoll.toFixed(4)),
      },
    };
  }

  private registerWindowHandle(): void {
    const self = this;
    window.game = {
      get state(): GameStateSnapshot {
        return self.buildStateSnapshot();
      },
      sim(seconds: number): void {
        const steps = Math.max(1, Math.round(seconds * 60));
        const dt = seconds / steps;
        for (let i = 0; i < steps; i++) {
          self.stepSimulation(dt);
        }
      },
      pause(): void {
        self.paused = true;
      },
      resume(): void {
        self.paused = false;
      },
      startMatch(team?: Team): void {
        self.startMatch(team ?? 'angreifer');
      },
      selectMap(mapId: MapId): void {
        self.selectMap(mapId);
      },
      setBotDifficulty(difficulty: BotDifficulty): void {
        self.selectBotDifficulty(difficulty);
      },
      setWeatherMode(mode: WeatherMode): void {
        self.selectWeatherMode(mode);
      },
      setLanguage(lang: Language): void {
        self.selectLanguage(lang);
      },
      moveToSite(site: 'A' | 'B'): void {
        const z = site === 'A' ? self.map.bombSiteA : self.map.bombSiteB;
        const target = new THREE.Vector3(z.center.x - 1.5, 0, z.center.z + 1.5);
        target.y = getGroundHeightAt(target, self.map.stepColliders, PLAYER_RADIUS * 0.75);
        self.playerPos.copy(target);
        self.playerVel.set(0, 0, 0);
        self.playerSurface = detectSurfaceAt(self.playerPos, self.map, PLAYER_RADIUS * 0.75);
      },
      setMoney(amount: number): void {
        self.playerStats.money = Math.max(0, Math.min(16000, Math.floor(amount)));
        if (self.buyMenuOpen) self.hud.refreshBuyMenu(self.playerStats.money, self.getBuyOwnership());
      },
      setBuyMenuOpen(open: boolean): void {
        self.setBuyMenu(open);
      },
      setInventoryOpen(open: boolean): void {
        self.setInventoryOpen(open);
      },
      setPauseMenuOpen(open: boolean): void {
        self.setPauseMenuOpen(open);
      },
      setWeaponSkin(weaponId: CustomizableWeaponId, skinId: SkinId): void {
        self.equipWeaponSkin(weaponId, skinId);
      },
      equipWeapon(weaponId: WeaponId): void {
        const spec = WEAPONS[weaponId];
        if (!spec) return;
        if (spec.slot === 4 && (weaponId === 'he_granate' || weaponId === 'rauch_granate')) {
          self.ownedGrenades[weaponId] = Math.max(1, self.ownedGrenades[weaponId]);
          self.selectedGrenade = weaponId;
        }
        self.slotWeapons[spec.slot] = weaponId;
        if (spec.magSize > 0) {
          self.ammoInMag[weaponId] = spec.magSize;
          self.ammoReserve[weaponId] = spec.reserveMax;
        }
        self.activeSlot = spec.slot;
        self.scopeLevel = 0;
        self.viewmodel.setWeapon(weaponId);
      },
      testGrenade(type: 'he' | 'smoke', dist = 8): void {
        const fwd = new THREE.Vector3(-Math.sin(self.playerYaw), 0, -Math.cos(self.playerYaw));
        const pos = self.playerPos.clone().addScaledVector(fwd, dist);
        pos.y = Math.max(0.15, getGroundHeightAt(pos, self.map.stepColliders, 0.25) + 0.12);
        if (type === 'smoke') {
          self.sound.playSmokeDeploy3D(pos, self.camera.position, self.playerYaw, 0.96, 52);
          self.impactVfx.spawnSmokeCloud(pos, 17.0);
        } else {
          self.sound.playExplosion3D(pos, self.camera.position, self.playerYaw, 1.05, 86);
          self.spawnExplosionFlash(pos, 3.5);
          self.applyExplosionConcussion(pos, 18.0, 1.0);
        }
      },
      testFootstep(surface?: FootstepSurface, spatial = false, dist = 6) {
        self.sound.unlock();
        self.sound.updateListener(self.camera.position, self.camera.rotation.y, self.camera.rotation.x);
        const surf = surface ?? detectSurfaceAt(self.playerPos, self.map, PLAYER_RADIUS * 0.75);
        if (spatial) {
          const right = new THREE.Vector3(Math.cos(self.playerYaw), 0, -Math.sin(self.playerYaw));
          const pos = self.playerPos.clone().addScaledVector(right, dist);
          return self.sound.playFootstep3D(
            surf,
            'run',
            pos,
            self.camera.position,
            self.camera.rotation.y,
            0.48,
            32,
            'test_bot'
          );
        }
        return self.sound.playFootstep2D(surf, 'run', 0.44, 0.14, 'player');
      },
      testHitFeedback(kind: HitMarkerKind = 'normal', damageTaken = 0): void {
        self.sound.unlock();
        self.hud.triggerHitMarker(kind);
        self.sound.playHitConfirm(kind);
        if (kind === 'headshot' || kind === 'headshot_kill') {
          self.addMicroShake(0.15, 0.005, 0, 0.006);
        } else if (kind === 'kill') {
          self.addMicroShake(0.11, 0.0035, 0, 0);
        } else {
          self.addMicroShake(0.07, 0.002, 0, 0);
        }
        if (damageTaken > 0) {
          self.hud.triggerDamageFlash();
          const dmgNorm = Math.min(1, damageTaken / 50);
          self.addMicroShake(0.22 + dmgNorm * 0.46, 0.011 + dmgNorm * 0.026, -0.008, -0.025, true);
        }
      },
      testAnnouncement(kind) {
        self.sound.unlock();
        const t = UI_STRINGS[self.language];
        if (kind === 'go') {
          self.sound.playAnnounceRoundStart();
          self.hud.showRoundBanner(
            'GO! GO! GO!',
            t.announceRoundLive(self.round),
            { kicker: 'RADIO // LIVE', tone: 'go', durationSec: 2.4 }
          );
        } else if (kind === 'bomb_planted') {
          self.sound.playAnnounceBombPlanted();
          self.hud.showRoundBanner(
            'BOMB HAS BEEN PLANTED',
            t.announceBombPlantedSub('A'),
            { kicker: t.announceBombPlantedKicker('A'), tone: 'alert', durationSec: 3.0 }
          );
        } else if (kind === 'bomb_defused') {
          const playerWon = self.playerStats.team === 'verteidiger';
          self.sound.playAnnounceRoundEnd('verteidiger', playerWon, { bombDefused: true });
          self.hud.showRoundBanner(
            'COUNTER-TERRORISTS WIN',
            `BOMB DEFUSED · ${t.reasonBombDefusedBy(t.pipYou)}`,
            {
              kicker: `BOMB HAS BEEN DEFUSED · ${playerWon ? 'ROUND WON' : 'ROUND LOST'}`,
              tone: playerWon ? 'defuse' : 'loss',
            }
          );
        } else if (kind === 't_win') {
          const playerWon = self.playerStats.team === 'angreifer';
          self.sound.playAnnounceRoundEnd('angreifer', playerWon);
          self.hud.showRoundBanner(
            'TERRORISTS WIN',
            `TARGET BOMBED · ${t.reasonSiteDestroyed('A')}`,
            { kicker: playerWon ? 'ROUND WON' : 'ROUND LOST', tone: playerWon ? 'win' : 'loss' }
          );
        } else if (kind === 'ct_win') {
          const playerWon = self.playerStats.team === 'verteidiger';
          self.sound.playAnnounceRoundEnd('verteidiger', playerWon);
          self.hud.showRoundBanner(
            'COUNTER-TERRORISTS WIN',
            `TIME EXPIRED · ${t.reasonTimeExpired}`,
            { kicker: playerWon ? 'ROUND WON' : 'ROUND LOST', tone: playerWon ? 'win' : 'loss' }
          );
        } else if (kind === 'match_win') {
          self.sound.playAnnounceRoundEnd(self.playerStats.team, true, { matchEnd: true });
          self.hud.showMatchEnd(self.playerStats.team, self.playerStats.team, 8, 5);
        } else if (kind === 'match_loss') {
          const opp: Team = self.playerStats.team === 'angreifer' ? 'verteidiger' : 'angreifer';
          self.sound.playAnnounceRoundEnd(opp, false, { matchEnd: true });
          self.hud.showMatchEnd(opp, self.playerStats.team, 4, 8);
        }
      },
    };
  }
}

new TaktikGefechtGame();
