import * as THREE from 'three';

export type Team = 'angreifer' | 'verteidiger';

export type MapId = 'rs_wueste' | 'rs_altstadt' | 'rs_hafen';

export type BotDifficulty = 'leicht' | 'normal' | 'profi';

export type WeatherMode = 'dynamisch' | 'aus';

export type Language = 'de' | 'en';

export type RoundPhase = 'FREEZETIME' | 'LIVE' | 'ROUND_END' | 'MATCH_END';

export type WeaponId =
  | 'p9_taktik'
  | 'wuestenadler'
  | 'mp_kompakt'
  | 'ak_74m'
  | 'm4_karabiner'
  | 'praezisionsgewehr'
  | 'falke_70'
  | 'kampfmesser'
  | 'he_granate'
  | 'rauch_granate'
  | 'c4_sprengsatz';

export type GrenadeId = 'he_granate' | 'rauch_granate';

export type WeaponSlot = 1 | 2 | 3 | 4 | 5;

export interface SmokeVolume {
  center: THREE.Vector3;
  radius: number;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  slot: WeaponSlot;
  price: number;
  damage: number;
  armorPen: number; // 0..1 fraction of damage bypassing armor
  rpm: number; // rounds per minute
  automatic: boolean;
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  range: number;
  moveSpeedMult: number;
  baseSpread: number;
  moveSpread: number;
  jumpSpread: number;
  crouchMult: number;
  crouchRecoilMult: number;
  recoilSpreadPerShot: number;
  maxRecoilSpread: number;
  recoilRecovery: number;
  spreadRecovery: number;
  sprayResetTime: number;
  recoilPattern: Array<[number, number]>; // [pitchRad, yawRad]
  killReward: number;
  sfx: string;
  hasScope?: boolean;
  isBoltAction?: boolean;
  isMelee?: boolean;
  isGrenade?: boolean;
  grenadeType?: 'he' | 'smoke';
  isBomb?: boolean;
  teamOnly?: Team;
}

export type FootstepSurface = 'stone' | 'metal' | 'wood';

export type FootstepMode = 'run' | 'walk' | 'crouch' | 'land';

export interface FootstepTelemetry {
  surface: FootstepSurface;
  mode: FootstepMode;
  emitter: string;
  spatial: boolean;
  volume: number;
  dist: number;
  pan: number;
}

export interface AABB {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  tag?: string;
  surfaceType?: FootstepSurface;
}

export interface ZoneBox {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  center: THREE.Vector3;
}

export interface Waypoint {
  id: string;
  pos: THREE.Vector3;
  neighbors: string[];
  lane: 'a' | 'mid' | 'b' | 'spawn_ang' | 'spawn_ver';
  tag?: 'choke' | 'hiding' | 'connector' | 'room' | 'site';
}

export interface KillFeedEntry {
  killer: string;
  killerTeam: Team;
  victim: string;
  victimTeam: Team;
  weaponName: string;
  headshot: boolean;
  timeLeft: number;
}

export interface CombatantStats {
  id: string;
  name: string;
  team: Team;
  isPlayer: boolean;
  alive: boolean;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  money: number;
  kills: number;
  deaths: number;
  hasBomb: boolean;
}

export interface SpottedEnemy {
  id: string;
  pos: THREE.Vector3;
  timeLeft: number;
  hasBomb: boolean;
}

export type SkinId =
  | 'standard'
  | 'wald_tarn'
  | 'wuesten_tarn'
  | 'stadt_tarn'
  | 'taktik_oliv'
  | 'nachtschwarz'
  | 'chrom_silber'
  | 'retro_gold'
  | 'gefechts_rot';

export type CustomizableWeaponId =
  | 'p9_taktik'
  | 'wuestenadler'
  | 'mp_kompakt'
  | 'ak_74m'
  | 'm4_karabiner'
  | 'praezisionsgewehr'
  | 'falke_70'
  | 'kampfmesser';

export type WeaponSkinLoadout = Record<CustomizableWeaponId, SkinId>;

export type HitMarkerKind = 'normal' | 'kill' | 'headshot' | 'headshot_kill';

export interface GameStateSnapshot {
  screen: 'title' | 'playing' | 'gameover';
  language?: Language;
  mapId: MapId;
  mapName: string;
  botDifficulty: BotDifficulty;
  weatherMode?: WeatherMode;
  weatherLabel?: string;
  score: number;
  lives: number;
  round: number;
  phase: RoundPhase;
  phaseTimer: number;
  scoreAngreifer: number;
  scoreVerteidiger: number;
  bombPlanted: boolean;
  bombDropped?: boolean;
  bombSite: 'A' | 'B' | null;
  bombTimer: number;
  buyMenuOpen: boolean;
  inventoryOpen?: boolean;
  pauseMenuOpen?: boolean;
  activeGrenades?: number;
  activeSmokes?: number;
  weaponSkins?: WeaponSkinLoadout;
  footstepEvents?: number;
  lastFootstep?: FootstepTelemetry | null;
  lastAnnouncement?: string | null;
  announcementCount?: number;
  hitMarkerActive?: boolean;
  hitMarkerKind?: HitMarkerKind | null;
  hitConfirmCount?: number;
  lastHitConfirm?: HitMarkerKind | null;
  tStrategy?: string;
  ctSetup?: string;
  botRoles?: Array<{ name: string; team: Team; role: string; lane: string; state: string }>;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    hp: number;
    armor: number;
    hasHelmet?: boolean;
    hasDefuseKit?: boolean;
    money: number;
    alive: boolean;
    team: Team;
    weapon: WeaponId;
    equippedSkin?: SkinId;
    ammo: number;
    reserve: number;
    scopeLevel: 0 | 1 | 2;
    hasBomb: boolean;
    inBuyZone: boolean;
    inBombSite: 'A' | 'B' | null;
    grenades?: { he: number; smoke: number };
    crouching?: boolean;
    surface?: FootstepSurface;
    spread?: number;
    recoilPitch?: number;
    recoilYaw?: number;
    sprayIndex?: number;
    crosshairGapPx?: number;
    microShake?: number;
    punchPitch?: number;
    punchRoll?: number;
  };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startMatch(team?: Team): void;
  selectMap(mapId: MapId): void;
  setBotDifficulty?(difficulty: BotDifficulty): void;
  setWeatherMode?(mode: WeatherMode): void;
  setLanguage?(lang: Language): void;
  moveToSite(site: 'A' | 'B'): void;
  setMoney?(amount: number): void;
  setBuyMenuOpen?(open: boolean): void;
  setInventoryOpen?(open: boolean): void;
  setPauseMenuOpen?(open: boolean): void;
  setWeaponSkin?(weaponId: CustomizableWeaponId, skinId: SkinId): void;
  equipWeapon?(weaponId: WeaponId): void;
  testGrenade?(type: 'he' | 'smoke', dist?: number): void;
  testFootstep?(surface?: FootstepSurface, spatial?: boolean, dist?: number): FootstepTelemetry | null;
  testAnnouncement?(
    kind: 'go' | 'bomb_planted' | 'bomb_defused' | 't_win' | 'ct_win' | 'match_win' | 'match_loss'
  ): void;
  testHitFeedback?(kind?: HitMarkerKind, damageTaken?: number): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
