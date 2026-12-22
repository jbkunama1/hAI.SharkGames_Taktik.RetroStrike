import * as THREE from 'three';
import type { AABB, BotDifficulty, CombatantStats, SmokeVolume, Team, WeaponId } from './types';
import { WEAPONS } from './weapons';
import { findShortestPath, isPointInZone, type DesertMapData } from './map';
import { loadSetting, loadSettingSync, saveSetting } from './platform';

export interface BotDifficultyConfig {
  id: BotDifficulty;
  label: string;
  reactionMin: number;
  reactionMax: number;
  aimSpread: number;
  hitChanceBase: number;
  hitChanceDistFalloff: number;
  hitChanceMin: number;
  headshotChance: number;
  burstCooldownMult: number;
  minFireCooldown: number;
  strafeIntervalMin: number;
  strafeIntervalMax: number;
  strafeSpeed: number;
  aimTurnRate: number;
  coverChance: number;
  utilityChance: number;
  rotateDelay: number;
  cornerCheckFreq: number;
  peekDuration: number;
}

export const BOT_DIFFICULTY_CONFIGS: Record<BotDifficulty, BotDifficultyConfig> = {
  leicht: {
    id: 'leicht',
    label: 'LEICHT',
    reactionMin: 0.48,
    reactionMax: 0.72,
    aimSpread: 0.095,
    hitChanceBase: 0.36,
    hitChanceDistFalloff: 0.012,
    hitChanceMin: 0.10,
    headshotChance: 0.05,
    burstCooldownMult: 1.95,
    minFireCooldown: 0.28,
    strafeIntervalMin: 0.95,
    strafeIntervalMax: 1.75,
    strafeSpeed: 1.75,
    aimTurnRate: 9.5,
    coverChance: 0.28,
    utilityChance: 0.25,
    rotateDelay: 2.2,
    cornerCheckFreq: 0.25,
    peekDuration: 1.35,
  },
  normal: {
    id: 'normal',
    label: 'NORMAL',
    reactionMin: 0.24,
    reactionMax: 0.40,
    aimSpread: 0.055,
    hitChanceBase: 0.56,
    hitChanceDistFalloff: 0.010,
    hitChanceMin: 0.18,
    headshotChance: 0.14,
    burstCooldownMult: 1.45,
    minFireCooldown: 0.18,
    strafeIntervalMin: 0.65,
    strafeIntervalMax: 1.45,
    strafeSpeed: 2.40,
    aimTurnRate: 14.5,
    coverChance: 0.64,
    utilityChance: 0.60,
    rotateDelay: 0.95,
    cornerCheckFreq: 0.65,
    peekDuration: 0.92,
  },
  profi: {
    id: 'profi',
    label: 'PROFI',
    reactionMin: 0.09,
    reactionMax: 0.17,
    aimSpread: 0.026,
    hitChanceBase: 0.74,
    hitChanceDistFalloff: 0.008,
    hitChanceMin: 0.32,
    headshotChance: 0.28,
    burstCooldownMult: 1.12,
    minFireCooldown: 0.12,
    strafeIntervalMin: 0.42,
    strafeIntervalMax: 0.92,
    strafeSpeed: 2.90,
    aimTurnRate: 21.0,
    coverChance: 0.90,
    utilityChance: 0.88,
    rotateDelay: 0.35,
    cornerCheckFreq: 0.95,
    peekDuration: 0.64,
  },
};

const BOT_DIFFICULTY_STORAGE_KEY = 'tgr_bot_difficulty_v1';

export function isValidBotDifficulty(val: unknown): val is BotDifficulty {
  return val === 'leicht' || val === 'normal' || val === 'profi';
}

export function loadBotDifficultySync(): BotDifficulty {
  const raw = loadSettingSync(BOT_DIFFICULTY_STORAGE_KEY);
  return isValidBotDifficulty(raw) ? raw : 'normal';
}

export async function loadBotDifficulty(): Promise<BotDifficulty> {
  const raw = await loadSetting(BOT_DIFFICULTY_STORAGE_KEY);
  return isValidBotDifficulty(raw) ? raw : 'normal';
}

export async function saveBotDifficulty(difficulty: BotDifficulty): Promise<void> {
  await saveSetting(BOT_DIFFICULTY_STORAGE_KEY, difficulty);
}

export interface BotRig {
  pelvis: THREE.Object3D | null;
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  forearmL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  forearmR: THREE.Object3D | null;
  weaponMount: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  shinL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  shinR: THREE.Object3D | null;
  muzzleFlash: THREE.Mesh | null;
  basePelvisY: number;
}

export type AngreiferStrategy =
  | 'a_split'
  | 'b_rush'
  | 'fake_a_to_b'
  | 'default_control'
  | 'b_split';

export type VerteidigerSetup =
  | 'setup_2_1_2'
  | 'setup_3_1_1_a'
  | 'setup_1_1_3_b'
  | 'setup_fast_rotate';

export const ANGREIFER_STRATEGY_LABELS: Record<AngreiferStrategy, string> = {
  a_split: 'A-Split (Hauptweg + Mitte)',
  b_rush: 'B-Rush',
  fake_a_to_b: 'Täuschung A → B',
  default_control: 'Default / Kartenkontrolle',
  b_split: 'B-Split (Hauptweg + Mitte)',
};

export const VERTEIDIGER_SETUP_LABELS: Record<VerteidigerSetup, string> = {
  setup_2_1_2: '2-1-2 Standard',
  setup_3_1_1_a: '3-1-1 Fokus A',
  setup_1_1_3_b: '1-1-3 Fokus B',
  setup_fast_rotate: 'Schnell-Rotation',
};

export type BotRole =
  | 'carrier'
  | 'entry'
  | 'support'
  | 'lurker'
  | 'anchor_a'
  | 'anchor_b'
  | 'rotator';

export type BotTacticalState =
  | 'advance'
  | 'hold_angle'
  | 'take_cover'
  | 'peek'
  | 'guard_bomb'
  | 'retake'
  | 'fake_pressure'
  | 'lurk';

export interface BotEntity {
  stats: CombatantStats;
  group: THREE.Group;
  rig: BotRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  weapon: WeaponId;
  ammo: number;
  fireCooldown: number;
  reloadTimer: number;
  reloadDuration: number;
  hasHeGrenade: boolean;
  hasSmokeGrenade: boolean;
  grenadeCooldown: number;
  path: string[];
  pathIndex: number;
  goalWaypoint: string;
  reactionTimer: number;
  strafeDir: number;
  strafeTimer: number;
  plantProgress: number;
  defuseProgress: number;
  stepTimer: number;
  prevY: number;
  hurtFlash: number;
  hitMeshes: Array<{ mesh: THREE.Mesh; zone: 'head' | 'body' | 'legs'; baseY: number }>;

  // Procedural animation state
  walkCycle: number;
  idlePhase: number;
  aimPitch: number;
  smoothAimPitch: number;
  smoothAimWeight: number;
  smoothFwdSpeed: number;
  smoothRightSpeed: number;
  crouchAmount: number;
  targetCrouch: number;
  recoilKick: number;
  muzzleTimer: number;
  isAiming: boolean;
  flinchTimer: number;
  flinchDirX: number;
  flinchDirZ: number;
  flinchZone: 'head' | 'body' | 'legs';
  deathProgress: number;
  deathFallDir: number;
  deathHitZone: 'head' | 'body' | 'legs';
  deathStartCrouch: number;

  // Navigation & obstacle avoidance state
  avoidDir: number;
  avoidTimer: number;
  stuckTimer: number;
  consecutiveStucks: number;
  lastCheckPos: THREE.Vector3;
  laneOffset: number;

  // Tactical AI state & memory
  role: BotRole;
  assignedLane: 'a' | 'mid' | 'b';
  tacticalState: BotTacticalState;
  tacticExecuted: boolean;
  stageTimer: number;
  lastSeenEnemyPos: THREE.Vector3 | null;
  lastSeenEnemyTimer: number;
  coverPos: THREE.Vector3 | null;
  coverTimer: number;
  takingFireTimer: number;
  holdSpot: { pos: THREE.Vector3; watchPos: THREE.Vector3; crouch?: boolean } | null;
  holdTimer: number;
  peekTimer: number;
  cornerScanPhase: number;
  rotatedForIntel: boolean;
  intelRotateDelay: number;
}

const ANGREIFER_NAMES = ['Falke', 'Skorpion', 'Düne', 'Kobra', 'Schakal'];
const VERTEIDIGER_NAMES = ['Schild', 'Adler', 'Bollwerk', 'Wächter', 'Sperber'];

export function createFallbackSoldierMesh(team: Team): THREE.Group {
  const g = new THREE.Group();
  const isAng = team === 'angreifer';
  const mCloth = new THREE.MeshStandardMaterial({ color: isAng ? 0x727652 : 0x2e4466, roughness: 0.9 });
  const mPants = new THREE.MeshStandardMaterial({ color: isAng ? 0xa08c64 : 0x253754, roughness: 0.92 });
  const mVest = new THREE.MeshStandardMaterial({ color: isAng ? 0x3a342a : 0x242a34, roughness: 0.85 });
  const mHead = new THREE.MeshStandardMaterial({ color: isAng ? 0xb82a22 : 0x222e42, roughness: 0.72 });
  const mSkin = new THREE.MeshStandardMaterial({ color: 0xc29470, roughness: 0.8 });
  const mBoots = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.85 });

  const pelvis = new THREE.Group();
  pelvis.name = 'PelvisPivot';
  pelvis.position.set(0, 0.85, 0);
  g.add(pelvis);

  const addCyl = (
    parent: THREE.Object3D,
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 10), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
  };

  addCyl(pelvis, 0.162, 0.152, 0.17, 0, 0.01, 0, mPants);

  for (const [side, sx] of [['L', -0.106], ['R', 0.106]] as const) {
    const leg = new THREE.Group();
    leg.name = `Leg${side}Pivot`;
    leg.position.set(sx, -0.02, 0);
    pelvis.add(leg);
    addCyl(leg, 0.090, 0.068, 0.40, 0, -0.20, 0, mPants);
    const shin = new THREE.Group();
    shin.name = `Shin${side}Pivot`;
    shin.position.set(0, -0.40, 0);
    leg.add(shin);
    addCyl(shin, 0.068, 0.054, 0.33, 0, -0.165, 0, mPants);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.23), mBoots);
    boot.position.set(0, -0.38, -0.04);
    boot.castShadow = true;
    shin.add(boot);
  }

  const torso = new THREE.Group();
  torso.name = 'TorsoPivot';
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);
  addCyl(torso, 0.21, 0.155, 0.44, 0, 0.22, 0, mVest);

  const head = new THREE.Group();
  head.name = 'HeadPivot';
  head.position.set(0, 0.435, -0.008);
  torso.add(head);
  addCyl(head, 0.070, 0.074, 0.08, 0, 0.03, 0, isAng ? mSkin : mVest);
  const skull = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.082, 0.24, 10), mSkin);
  skull.position.set(0, 0.17, 0);
  skull.castShadow = true;
  head.add(skull);
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.124, 0.125, 10), mHead);
  helm.position.set(0, 0.24, 0);
  helm.castShadow = true;
  head.add(helm);

  const mGlove = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.82 });
  for (const [side, sx] of [['L', -0.226], ['R', 0.226]] as const) {
    const arm = new THREE.Group();
    arm.name = `Arm${side}Pivot`;
    arm.position.set(sx, 0.365, 0);
    torso.add(arm);
    addCyl(arm, 0.064, 0.050, 0.26, 0, -0.13, 0, mCloth);
    const fore = new THREE.Group();
    fore.name = `Forearm${side}Pivot`;
    fore.position.set(0, -0.26, 0);
    arm.add(fore);
    addCyl(fore, 0.050, 0.038, 0.22, 0, -0.11, 0, isAng ? mSkin : mCloth);
    addCyl(fore, 0.040, 0.038, 0.04, 0, -0.23, 0, mGlove);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.078, 0.058), mGlove);
    hand.position.set(0, -0.28, -0.01);
    hand.castShadow = true;
    fore.add(hand);
  }

  return g;
}

function extractBotRig(visual: THREE.Object3D): BotRig {
  const find = (name: string) => visual.getObjectByName(name) ?? null;
  const pelvis = find('PelvisPivot');
  const weaponMount = find('WeaponMount');

  // Attach a classic GoldSrc crossed-plane star muzzle flash at the rifle barrel tip
  let muzzleFlash: THREE.Mesh | null = null;
  if (weaponMount) {
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd85c,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const flashGeo = new THREE.PlaneGeometry(0.24, 0.24);
    muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.025, -0.90);
    const crossPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), flashMat);
    crossPlane.rotation.y = Math.PI * 0.5;
    muzzleFlash.add(crossPlane);
    muzzleFlash.visible = false;
    weaponMount.add(muzzleFlash);
  }

  return {
    pelvis,
    torso: find('TorsoPivot'),
    head: find('HeadPivot'),
    armL: find('ArmLPivot'),
    forearmL: find('ForearmLPivot'),
    armR: find('ArmRPivot'),
    forearmR: find('ForearmRPivot'),
    weaponMount,
    legL: find('LegLPivot'),
    shinL: find('ShinLPivot'),
    legR: find('LegRPivot'),
    shinR: find('ShinRPivot'),
    muzzleFlash,
    basePelvisY: pelvis ? pelvis.position.y : 0.85,
  };
}

export function createBotEntity(
  id: string,
  name: string,
  team: Team,
  template: THREE.Group | null,
  spawnPos: THREE.Vector3
): BotEntity {
  const group = new THREE.Group();
  group.name = `Bot_${id}`;

  const visual = template ? template.clone(true) : createFallbackSoldierMesh(team);
  visual.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Preserve crisp GoldSrc nearest-neighbor filtering on soldier textures
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.magFilter = THREE.NearestFilter;
          std.map.minFilter = THREE.NearestMipmapLinearFilter;
          std.map.needsUpdate = true;
        }
      }
    }
  });
  group.add(visual);

  const rig = extractBotRig(visual);

  // Invisible crisp raycast hitboxes matched tightly to the refined tactical character silhouette
  // (Head x4: y 1.35..1.68, Body x1: y 0.80..1.38, Legs x0.75: y 0.00..0.80)
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const makeHitbox = (w: number, h: number, d: number, y: number, zone: 'head' | 'body' | 'legs') => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
    m.position.set(0, y, 0);
    m.userData = { botId: id, hitZone: zone };
    group.add(m);
    return { mesh: m, zone, baseY: y };
  };

  const hitMeshes = [
    makeHitbox(0.28, 0.33, 0.28, 1.51, 'head'),
    makeHitbox(0.50, 0.58, 0.34, 1.09, 'body'),
    makeHitbox(0.44, 0.80, 0.34, 0.40, 'legs'),
  ];

  group.position.copy(spawnPos);
  const startYaw = team === 'angreifer' ? 0 : Math.PI;
  const seed = id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);

  return {
    stats: {
      id,
      name,
      team,
      isPlayer: false,
      alive: true,
      hp: 100,
      armor: 0,
      hasHelmet: false,
      hasDefuseKit: false,
      money: 800,
      kills: 0,
      deaths: 0,
      hasBomb: false,
    },
    group,
    rig,
    pos: spawnPos.clone(),
    vel: new THREE.Vector3(),
    yaw: startYaw,
    targetYaw: startYaw,
    weapon: 'p9_taktik',
    ammo: WEAPONS.p9_taktik.magSize,
    fireCooldown: 0,
    reloadTimer: 0,
    reloadDuration: 0,
    hasHeGrenade: false,
    hasSmokeGrenade: false,
    grenadeCooldown: 2.0,
    path: [],
    pathIndex: 0,
    goalWaypoint: 'mid_south',
    reactionTimer: 0.25,
    strafeDir: seed % 2 === 0 ? 1 : -1,
    strafeTimer: 1.0,
    plantProgress: 0,
    defuseProgress: 0,
    stepTimer: 0,
    prevY: spawnPos.y,
    hurtFlash: 0,
    hitMeshes,
    walkCycle: (seed % 7) * 0.9,
    idlePhase: (seed % 11) * 0.6,
    aimPitch: 0,
    smoothAimPitch: 0,
    smoothAimWeight: 0,
    smoothFwdSpeed: 0,
    smoothRightSpeed: 0,
    crouchAmount: 0,
    targetCrouch: 0,
    recoilKick: 0,
    muzzleTimer: 0,
    isAiming: false,
    flinchTimer: 0,
    flinchDirX: 0,
    flinchDirZ: -1,
    flinchZone: 'body',
    deathProgress: 0,
    deathFallDir: seed % 2 === 0 ? 1 : -1,
    deathHitZone: 'body',
    deathStartCrouch: 0,
    avoidDir: seed % 2 === 0 ? 1 : -1,
    avoidTimer: 0,
    stuckTimer: 0,
    consecutiveStucks: 0,
    lastCheckPos: spawnPos.clone(),
    laneOffset: ((seed % 5) - 2) * 0.28,
    role: team === 'angreifer' ? 'entry' : 'anchor_a',
    assignedLane: 'mid',
    tacticalState: 'advance',
    tacticExecuted: false,
    stageTimer: 0,
    lastSeenEnemyPos: null,
    lastSeenEnemyTimer: 0,
    coverPos: null,
    coverTimer: 0,
    takingFireTimer: 0,
    holdSpot: null,
    holdTimer: 0,
    peekTimer: 0,
    cornerScanPhase: (seed % 7) * 0.85,
    rotatedForIntel: false,
    intelRotateDelay: 0,
  };
}

export function resetBotRig(bot: BotEntity): void {
  bot.vel.set(0, 0, 0);
  bot.prevY = bot.pos.y;
  bot.aimPitch = 0;
  bot.smoothAimPitch = 0;
  bot.smoothAimWeight = 0;
  bot.smoothFwdSpeed = 0;
  bot.smoothRightSpeed = 0;
  bot.crouchAmount = 0;
  bot.targetCrouch = 0;
  bot.recoilKick = 0;
  bot.muzzleTimer = 0;
  bot.isAiming = false;
  bot.reloadDuration = 0;
  bot.flinchTimer = 0;
  bot.flinchDirX = 0;
  bot.flinchDirZ = -1;
  bot.flinchZone = 'body';
  bot.deathProgress = 0;
  bot.deathHitZone = 'body';
  bot.deathStartCrouch = 0;
  bot.avoidTimer = 0;
  bot.stuckTimer = 0;
  bot.consecutiveStucks = 0;
  bot.lastCheckPos.copy(bot.pos);
  bot.tacticalState = 'advance';
  bot.tacticExecuted = false;
  bot.stageTimer = 0;
  bot.lastSeenEnemyPos = null;
  bot.lastSeenEnemyTimer = 0;
  bot.coverPos = null;
  bot.coverTimer = 0;
  bot.takingFireTimer = 0;
  bot.holdSpot = null;
  bot.holdTimer = 0;
  bot.peekTimer = 0;
  bot.rotatedForIntel = false;
  bot.intelRotateDelay = 0;
  bot.group.visible = true;

  for (const hm of bot.hitMeshes) {
    hm.mesh.position.set(0, hm.baseY, 0);
    hm.mesh.scale.set(1, 1, 1);
    hm.mesh.visible = false;
  }

  const r = bot.rig;
  if (r.muzzleFlash) r.muzzleFlash.visible = false;
  if (r.pelvis) {
    r.pelvis.position.set(0, r.basePelvisY, 0);
    r.pelvis.rotation.set(0, 0, 0);
  }
  if (r.torso) r.torso.rotation.set(0, 0, 0);
  if (r.head) r.head.rotation.set(0, 0, 0);
  if (r.legL) r.legL.rotation.set(0, 0, 0);
  if (r.shinL) r.shinL.rotation.set(0, 0, 0);
  if (r.legR) r.legR.rotation.set(0, 0, 0);
  if (r.shinR) r.shinR.rotation.set(0, 0, 0);
  if (r.armL) r.armL.rotation.set(0, 0, 0);
  if (r.forearmL) r.forearmL.rotation.set(0, 0, 0);
  if (r.armR) r.armR.rotation.set(0, 0, 0);
  if (r.forearmR) r.forearmR.rotation.set(0, 0, 0);
  if (r.weaponMount) r.weaponMount.rotation.set(0, 0, 0);
}

/**
 * Triggers a natural directional hit-flinch reaction on a bot when struck by gunfire.
 */
export function triggerBotFlinch(
  bot: BotEntity,
  zone: 'head' | 'body' | 'legs',
  sourcePos?: THREE.Vector3
): void {
  bot.flinchTimer = zone === 'head' ? 0.30 : 0.24;
  bot.flinchZone = zone;
  if (sourcePos) {
    const dx = bot.pos.x - sourcePos.x;
    const dz = bot.pos.z - sourcePos.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    // Project impact impulse into bot's local right (X) and forward (-Z) axes
    bot.flinchDirX = nx * Math.cos(bot.yaw) - nz * Math.sin(bot.yaw);
    bot.flinchDirZ = -(nx * Math.sin(bot.yaw) + nz * Math.cos(bot.yaw));
  } else {
    bot.flinchDirX = (Math.random() - 0.5) * 0.6;
    bot.flinchDirZ = -1;
  }
}

/**
 * Natural procedural tactical soldier animation:
 * - Subtle multi-harmonic idle breathing, weight shift, and head micro-scan
 * - Smoothly blended upper-body aim pitch, lateral strafe lean, and low-ready vs shouldered aim
 * - Velocity-aware walk/run/strafe/crouch stride with natural knee flexion and arm counter-swing
 * - Expressive reload hand dip, directional hit-flinch, and grounded death collapse
 */
export function updateBotAnimation(bot: BotEntity, dt: number): void {
  const r = bot.rig;
  if (!r.pelvis) return;

  // Muzzle flash decay
  if (bot.muzzleTimer > 0) {
    bot.muzzleTimer -= dt;
    if (r.muzzleFlash) {
      r.muzzleFlash.visible = bot.muzzleTimer > 0;
      r.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    }
  } else if (r.muzzleFlash && r.muzzleFlash.visible) {
    r.muzzleFlash.visible = false;
  }

  // Natural grounded death collapse animation
  if (!bot.stats.alive) {
    const collapseSpeed = bot.deathHitZone === 'head' ? 2.65 : 2.15;
    bot.deathProgress = Math.min(1, bot.deathProgress + dt * collapseSpeed);
    const t = bot.deathProgress;
    // Two-stage collapse: knee buckle (0..0.32) -> weighted fall + subtle floor settle (0.32..1.0)
    const buckle = Math.sin(Math.min(1, t / 0.35) * Math.PI * 0.5);
    const fallT = Math.max(0, (t - 0.12) / 0.88);
    const ease =
      fallT < 0.84
        ? (fallT / 0.84) * (fallT / 0.84)
        : 1.0 - Math.sin(((fallT - 0.84) / 0.16) * Math.PI) * 0.032;

    const startY = r.basePelvisY - 0.03 - bot.deathStartCrouch * 0.34;
    const headSnap = bot.deathHitZone === 'head' ? 1.45 : 1.0;
    const fallBack = -Math.PI * 0.48 * ease;

    r.pelvis.position.set(
      0.06 * bot.deathFallDir * ease,
      THREE.MathUtils.lerp(startY, 0.165, ease) - buckle * (1 - ease) * 0.16,
      0.34 * ease
    );
    r.pelvis.rotation.set(
      fallBack,
      0.26 * bot.deathFallDir * ease,
      0.20 * bot.deathFallDir * ease
    );

    if (r.torso) {
      r.torso.rotation.set(
        0.10 * ease - buckle * (1 - ease) * 0.18,
        0.14 * bot.deathFallDir * ease,
        0.08 * bot.deathFallDir * ease
      );
    }
    if (r.head) {
      r.head.rotation.set(
        -0.28 * headSnap * ease - buckle * (1 - ease) * 0.25 * headSnap,
        0.34 * bot.deathFallDir * ease,
        0.22 * bot.deathFallDir * ease
      );
    }
    if (r.legL) r.legL.rotation.set(0.18 * ease + buckle * (1 - ease) * 0.45, 0, -0.18 * ease);
    if (r.shinL) r.shinL.rotation.set(-0.32 * ease - buckle * (1 - ease) * 0.85, 0, 0);
    if (r.legR) r.legR.rotation.set(-0.08 * ease + buckle * (1 - ease) * 0.30, 0, 0.22 * ease);
    if (r.shinR) r.shinR.rotation.set(-0.22 * ease - buckle * (1 - ease) * 0.65, 0, 0);
    if (r.armL) r.armL.rotation.set(0.35 * ease, 0.10 * ease, -0.64 * ease);
    if (r.forearmL) r.forearmL.rotation.set(0.42 * ease, 0.12 * ease, 0);
    if (r.armR) r.armR.rotation.set(0.44 * ease, -0.08 * ease, 0.56 * ease);
    if (r.forearmR) r.forearmR.rotation.set(0.32 * ease, 0, 0);
    if (r.weaponMount) r.weaponMount.rotation.set(-0.4 * ease, 0.15 * ease, 0.3 * bot.deathFallDir * ease);
    return;
  }

  bot.idlePhase += dt * 2.05;
  bot.recoilKick = Math.max(0, bot.recoilKick - dt * 10.0);
  if (bot.flinchTimer > 0) bot.flinchTimer = Math.max(0, bot.flinchTimer - dt);

  const damp = (rate: number) => 1 - Math.exp(-rate * dt);
  bot.crouchAmount += (bot.targetCrouch - bot.crouchAmount) * damp(10.5);
  bot.smoothAimPitch += (THREE.MathUtils.clamp(bot.aimPitch, -0.52, 0.52) - bot.smoothAimPitch) * damp(12.0);
  const aimTarget = bot.isAiming && bot.reloadTimer <= 0 ? 1 : 0;
  bot.smoothAimWeight += (aimTarget - bot.smoothAimWeight) * damp(9.5);

  // Project world velocity into bot's local forward (-Z) and right (+X) frame
  const rawFwd = -(bot.vel.x * Math.sin(bot.yaw) + bot.vel.z * Math.cos(bot.yaw));
  const rawRight = bot.vel.x * Math.cos(bot.yaw) - bot.vel.z * Math.sin(bot.yaw);
  bot.smoothFwdSpeed += (rawFwd - bot.smoothFwdSpeed) * damp(11.0);
  bot.smoothRightSpeed += (rawRight - bot.smoothRightSpeed) * damp(11.0);

  const horizSpeed = Math.hypot(bot.smoothFwdSpeed, bot.smoothRightSpeed);
  const moveNorm = Math.min(1, horizSpeed / 4.4);
  const fwdNorm = THREE.MathUtils.clamp(bot.smoothFwdSpeed / 4.4, -1, 1);
  const rightNorm = THREE.MathUtils.clamp(bot.smoothRightSpeed / 3.2, -1, 1);

  if (horizSpeed > 0.18) {
    const strideSign = bot.smoothFwdSpeed < -0.35 ? -1 : 1;
    const cycleRate = 2.05 + moveNorm * 0.35;
    bot.walkCycle += horizSpeed * dt * cycleRate * strideSign;
  } else {
    const targetSin = Math.round(bot.walkCycle / Math.PI) * Math.PI;
    bot.walkCycle += (targetSin - bot.walkCycle) * damp(6.5);
  }

  const s = Math.sin(bot.walkCycle);
  const c = Math.cos(bot.walkCycle);
  const crouch = bot.crouchAmount;
  const aimW = bot.smoothAimWeight;
  const idleFactor = (1 - moveNorm) * (1 - crouch * 0.6);

  // Subtle multi-harmonic idle breathing & natural weight shift
  const breath = Math.sin(bot.idlePhase) * 0.015 + Math.sin(bot.idlePhase * 2.0 + 0.6) * 0.004;
  const weightShift = Math.sin(bot.idlePhase * 0.47) * idleFactor;

  // Directional hit-flinch damped spring
  const flinchDur = bot.flinchZone === 'head' ? 0.30 : 0.24;
  const flinchNorm = bot.flinchTimer > 0 ? bot.flinchTimer / flinchDur : 0;
  const flinchWave = flinchNorm > 0 ? Math.sin((1 - flinchNorm) * Math.PI) * flinchNorm : 0;
  const flinchTorsoX = flinchWave * (bot.flinchZone === 'body' ? 0.20 : 0.10) * Math.sign(bot.flinchDirZ || -1);
  const flinchTorsoZ = -flinchWave * 0.14 * bot.flinchDirX;
  const flinchHeadX = flinchWave * (bot.flinchZone === 'head' ? 0.34 : 0.14);

  // Smooth reload envelope & magazine-swap dip
  let reloadEnv = 0;
  let reloadMagDip = 0;
  if (bot.reloadTimer > 0 && bot.reloadDuration > 0.1) {
    const p = THREE.MathUtils.clamp(1 - bot.reloadTimer / bot.reloadDuration, 0, 1);
    const fadeIn = Math.min(1, p / 0.16);
    const fadeOut = Math.min(1, (1 - p) / 0.18);
    reloadEnv = Math.sin(fadeIn * Math.PI * 0.5) * Math.sin(fadeOut * Math.PI * 0.5);
    const dipP = THREE.MathUtils.clamp((p - 0.14) / 0.66, 0, 1);
    reloadMagDip = Math.sin(dipP * Math.PI);
  }

  // Natural stride amplitude (differentiates walk vs run vs crouch-walk)
  const strideAmp = moveNorm * (1 - crouch * 0.46);
  const hipBounce = (Math.abs(s) - 0.35) * 0.044 * strideAmp;
  const baseStanceDrop = (1 - crouch) * 0.026;
  const crouchDrop = crouch * 0.35;

  // Pelvis: grounded vertical rhythm + subtle idle weight shift + natural Weaver combat angle
  const weaverYaw = THREE.MathUtils.lerp(0.11, 0.21, aimW);
  r.pelvis.position.set(
    weightShift * 0.018 + rightNorm * 0.02,
    r.basePelvisY - baseStanceDrop - crouchDrop + hipBounce + breath * 0.18,
    0
  );
  r.pelvis.rotation.set(
    crouch * 0.13 + fwdNorm * 0.04,
    -s * 0.10 * strideAmp + weaverYaw,
    c * 0.032 * strideAmp + weightShift * 0.024 - rightNorm * 0.055
  );

  // Legs: smooth asymmetric walk/run stride (bent swing knee, athletic planted stance) + strafe abduction
  const swingStrength = 0.62 * strideAmp * (0.45 + 0.55 * Math.abs(fwdNorm));
  const strafeStep = Math.abs(rightNorm) * 0.26 * (1 - crouch * 0.4);
  const legSwingL =
    s * swingStrength + crouch * 0.96 + (1 - crouch) * 0.13 + idleFactor * (0.06 + weightShift * 0.03);
  const legSwingR =
    -s * swingStrength + crouch * 0.96 + (1 - crouch) * 0.10 - idleFactor * (0.06 - weightShift * 0.03);
  const kneeBendL = -(
    Math.max(0, -c) * 0.78 * strideAmp +
    Math.max(0, s) * 0.16 * strideAmp +
    crouch * 1.62 +
    (1 - crouch) * 0.22 +
    Math.max(0, weightShift) * 0.05
  );
  const kneeBendR = -(
    Math.max(0, c) * 0.78 * strideAmp +
    Math.max(0, -s) * 0.16 * strideAmp +
    crouch * 1.62 +
    (1 - crouch) * 0.19 +
    Math.max(0, -weightShift) * 0.05
  );

  const strafeAbduct = s * strafeStep;
  if (r.legL) r.legL.rotation.set(legSwingL, 0, -0.055 - crouch * 0.075 - Math.max(0, strafeAbduct));
  if (r.shinL) r.shinL.rotation.set(kneeBendL, 0, 0);
  if (r.legR) r.legR.rotation.set(legSwingR, 0, 0.055 + crouch * 0.075 + Math.max(0, -strafeAbduct));
  if (r.shinR) r.shinR.rotation.set(kneeBendR, 0, 0);

  // Torso: natural forward athletic lean + upper-body pitch tracking + counter-twist + strafe lean + flinch
  const pitchClamped = bot.smoothAimPitch;
  const runForwardLean = -0.095 * moveNorm * (1 - aimW * 0.45) - 0.04;
  if (r.torso) {
    r.torso.rotation.set(
      runForwardLean +
        crouch * 0.22 +
        pitchClamped * 0.52 +
        bot.recoilKick * 0.09 +
        breath * 1.15 +
        flinchTorsoX +
        reloadEnv * 0.05,
      s * 0.12 * strideAmp - THREE.MathUtils.lerp(0.09, 0.17, aimW) - reloadEnv * 0.06,
      -c * 0.028 * strideAmp - weightShift * 0.020 + rightNorm * 0.065 + flinchTorsoZ
    );
  }

  // Head: stays level against crouch, tracks aim pitch smoothly, subtle idle look-around & reload glance
  const idleHeadScan = Math.sin(bot.idlePhase * 0.55) * 0.075 * (1 - aimW);
  if (r.head) {
    r.head.rotation.set(
      pitchClamped * 0.48 - crouch * 0.17 - bot.recoilKick * 0.055 - reloadEnv * 0.14 + flinchHeadX,
      idleHeadScan + reloadEnv * 0.08,
      -rightNorm * 0.035 + flinchTorsoZ * 0.65
    );
  }

  // Arms: smooth blend between tactical low-ready carry (running) and shouldered two-handed aim + reload
  const runBob = Math.sin(bot.walkCycle * 2) * 0.036 * strideAmp;
  const runSwing = s * 0.085 * strideAmp * (1 - aimW * 0.72);
  const aimRaise = aimW * 0.20;
  const recoilLift = bot.recoilKick * 0.13;
  const lowReadyDip = (1 - aimW) * (0.12 + 0.06 * moveNorm);

  // Right arm (trigger hand & shouldered buttstock)
  const armRX =
    0.04 +
    aimRaise * 0.55 -
    lowReadyDip * 0.55 +
    pitchClamped * 0.24 +
    runBob -
    runSwing * 0.45 +
    recoilLift +
    breath +
    reloadEnv * 0.14 -
    flinchWave * 0.08;
  const foreRX = 1.40 + aimRaise * 0.14 - lowReadyDip * 0.18 + recoilLift * 0.36 - reloadEnv * 0.16;

  if (r.armR) {
    r.armR.rotation.set(armRX, 0.15 - reloadEnv * 0.10, -0.20 + reloadEnv * 0.12);
  }
  if (r.forearmR) {
    r.forearmR.rotation.set(foreRX, -0.18 + reloadEnv * 0.18, 0.0);
  }
  if (r.weaponMount) {
    // Keep rifle level & pointing forward (-Z), dipping slightly in low-ready or tilting during reload
    r.weaponMount.rotation.set(
      -(armRX + foreRX) + pitchClamped * 0.16 - lowReadyDip * 0.28 + recoilLift * 0.42 + reloadEnv * 0.20,
      0.24 - reloadEnv * 0.12,
      0.16 + reloadEnv * 0.34
    );
  }

  // Left arm (support hand cradling handguard, or dipping to chest/magwell during reload)
  const armLX =
    0.88 +
    aimRaise * 0.26 -
    lowReadyDip * 0.35 +
    pitchClamped * 0.22 -
    runBob +
    runSwing * 0.55 +
    recoilLift * 0.50 +
    breath -
    reloadMagDip * 0.58;
  const foreLX = 0.24 - aimRaise * 0.08 + reloadMagDip * 0.62;

  if (r.armL) {
    r.armL.rotation.set(armLX, 0.18 + aimRaise * 0.32 - reloadMagDip * 0.24, 0.44 - reloadMagDip * 0.18);
  }
  if (r.forearmL) {
    r.forearmL.rotation.set(foreLX, 0.76 - reloadMagDip * 0.22, 0.0);
  }

  // Sync hitboxes vertically & slightly forward with crouch so head/body/leg hits match the visual rig
  for (const hm of bot.hitMeshes) {
    if (hm.zone === 'head') {
      hm.mesh.position.set(0, hm.baseY - crouchDrop * 1.0, -crouch * 0.08);
    } else if (hm.zone === 'body') {
      hm.mesh.position.set(0, hm.baseY - crouchDrop * 0.76, -crouch * 0.04);
      hm.mesh.scale.set(1, 1 - crouch * 0.12, 1);
    } else {
      hm.mesh.position.set(0, hm.baseY - crouchDrop * 0.34, 0);
      hm.mesh.scale.set(1, 1 - crouch * 0.30, 1);
    }
  }
}

export function getBotName(team: Team, index: number): string {
  const pool = team === 'angreifer' ? ANGREIFER_NAMES : VERTEIDIGER_NAMES;
  return pool[index % pool.length];
}

export function botAutoBuy(bot: BotEntity, difficulty: BotDifficulty = 'normal'): void {
  const cfg = BOT_DIFFICULTY_CONFIGS[difficulty];
  const m = bot.stats.money;
  if (m >= 1000 && !bot.stats.hasHelmet) {
    bot.stats.money -= 1000;
    bot.stats.armor = 100;
    bot.stats.hasHelmet = true;
  } else if (m >= 650 && bot.stats.armor < 50) {
    bot.stats.money -= 650;
    bot.stats.armor = 100;
  }

  const curMoney = bot.stats.money;
  if (curMoney >= 3100 && bot.stats.team === 'verteidiger') {
    bot.stats.money -= 3100;
    bot.weapon = 'm4_karabiner';
  } else if (curMoney >= 2500 && bot.stats.team === 'angreifer') {
    bot.stats.money -= 2500;
    bot.weapon = 'ak_74m';
  } else if (curMoney >= 1500 && WEAPONS[bot.weapon].slot !== 1) {
    bot.stats.money -= 1500;
    bot.weapon = 'mp_kompakt';
  } else if (curMoney >= 650 && bot.weapon === 'p9_taktik') {
    bot.stats.money -= 650;
    bot.weapon = 'wuestenadler';
  }
  bot.ammo = WEAPONS[bot.weapon].magSize;

  // Buy tactical utility (scaled by difficulty so Normal/Profi bots use smokes & HEs smartly)
  const nadeBuyChance = 0.25 + cfg.utilityChance * 0.65;
  if (!bot.hasSmokeGrenade && bot.stats.money >= 300 && Math.random() < nadeBuyChance) {
    bot.stats.money -= 300;
    bot.hasSmokeGrenade = true;
  }
  if (!bot.hasHeGrenade && bot.stats.money >= 300 && Math.random() < nadeBuyChance) {
    bot.stats.money -= 300;
    bot.hasHeGrenade = true;
  }
  if (
    bot.stats.team === 'verteidiger' &&
    !bot.stats.hasDefuseKit &&
    bot.stats.money >= 400 &&
    Math.random() < 0.35 + cfg.utilityChance * 0.45
  ) {
    bot.stats.money -= 400;
    bot.stats.hasDefuseKit = true;
  }
}

function pickExistingWp(map: DesertMapData, candidates: string[], fallback: string): string {
  for (const id of candidates) {
    if (map.waypoints.has(id)) return id;
  }
  return fallback;
}

function buildViaPath(
  map: DesertMapData,
  fromPos: THREE.Vector3,
  viaWpId: string,
  finalWpId: string,
  avoid?: Set<string>
): string[] {
  if (!map.waypoints.has(viaWpId) || viaWpId === finalWpId) {
    return findShortestPath(map.waypoints, fromPos, finalWpId, map.colliders, avoid);
  }
  const leg1 = findShortestPath(map.waypoints, fromPos, viaWpId, map.colliders, avoid);
  const viaWp = map.waypoints.get(viaWpId)!;
  const leg2 = findShortestPath(map.waypoints, viaWp.pos, finalWpId, map.colliders, avoid);
  return [...leg1, ...leg2.slice(1)];
}

function makeWaypointHoldSpot(
  map: DesertMapData,
  posWpId: string,
  watchWpId: string,
  crouch = false
): { pos: THREE.Vector3; watchPos: THREE.Vector3; crouch: boolean } | null {
  const pWp = map.waypoints.get(posWpId);
  const wWp = map.waypoints.get(watchWpId);
  if (!pWp || !wWp) return null;
  return {
    pos: pWp.pos.clone(),
    watchPos: new THREE.Vector3(wWp.pos.x, 1.35, wWp.pos.z),
    crouch,
  };
}

export function pickRoundStrategies(
  prevAng: AngreiferStrategy | null,
  prevVer: VerteidigerSetup | null
): {
  angStrategy: AngreiferStrategy;
  verSetup: VerteidigerSetup;
  targetSite: 'A' | 'B';
} {
  const angPool: AngreiferStrategy[] = [
    'a_split',
    'b_rush',
    'fake_a_to_b',
    'default_control',
    'b_split',
  ].filter((s) => s !== prevAng) as AngreiferStrategy[];
  const verPool: VerteidigerSetup[] = [
    'setup_2_1_2',
    'setup_3_1_1_a',
    'setup_1_1_3_b',
    'setup_fast_rotate',
  ].filter((s) => s !== prevVer) as VerteidigerSetup[];

  const angStrategy = angPool[Math.floor(Math.random() * angPool.length)];
  const verSetup = verPool[Math.floor(Math.random() * verPool.length)];
  const targetSite: 'A' | 'B' =
    angStrategy === 'a_split'
      ? 'A'
      : angStrategy === 'b_rush' || angStrategy === 'fake_a_to_b' || angStrategy === 'b_split'
      ? 'B'
      : Math.random() < 0.5
      ? 'A'
      : 'B';

  return { angStrategy, verSetup, targetSite };
}

export function assignBotRoundGoal(
  bot: BotEntity,
  teamSlotIdx: number,
  map: DesertMapData,
  roundTacticSite: 'A' | 'B',
  angStrategy: AngreiferStrategy = 'a_split',
  verSetup: VerteidigerSetup = 'setup_2_1_2',
  roundSeed = 0
): void {
  bot.holdSpot = null;
  bot.holdTimer = 0;
  bot.rotatedForIntel = false;
  bot.intelRotateDelay = 0;
  bot.tacticalState = 'advance';
  bot.tacticExecuted = false;
  bot.stageTimer = 0;

  // Map-agnostic waypoint aliases across Wüstenstadt, Altstadt-Hof, and Hafen
  const aAlleyWp = pickExistingWp(map, ['a_alley_exit', 'a_alley_n'], 'site_a');
  const aMainMidWp = pickExistingWp(map, ['a_long_mid', 'a_gasse_mid', 'a_lab_nw'], 'a_kurz_out');
  const aStageWp = pickExistingWp(map, ['a_house_n', 'a_inn_n', 'a_lab_w'], 't_a_entry');
  const bWestWp = pickExistingWp(map, ['b_tun_west_n', 'b_wh_west_n', 'b_dock_west_n'], 'site_b');
  const bMainWp = pickExistingWp(map, ['b_tun_exit', 'b_gate'], 'site_b');
  const bStageWp = pickExistingWp(map, ['b_tun_main_s', 'b_wh_main_s', 'b_dock_main_s'], 't_b_entry');
  const bMidCtrlWp = pickExistingWp(map, ['b_tun_main_m', 'b_wh_main_m', 'b_dock_main_m'], 't_b_entry');
  const midChokeWp = pickExistingWp(map, ['mid_doors', 'mid_south'], 'mid_north');

  const slot = teamSlotIdx % 5;

  if (bot.stats.team === 'angreifer') {
    const isCarrier = bot.stats.hasBomb;

    if (angStrategy === 'a_split') {
      // A-Split: Entry + Carrier push A-Main/Ost-Gasse, Support splits Mid -> conn_a_north, Lurker flanks Mid/B
      if (isCarrier) {
        bot.role = 'carrier';
        bot.assignedLane = 'a';
        bot.goalWaypoint = 'site_a';
        bot.stageTimer = 1.4;
        bot.grenadeCooldown = 3.8 + Math.random() * 2.0;
        const avoid = new Set<string>(['mid_doors', 'mid_south']);
        bot.path = buildViaPath(map, bot.pos, aMainMidWp, 'site_a', avoid);
      } else if (slot === 0) {
        bot.role = 'entry';
        bot.assignedLane = 'a';
        bot.goalWaypoint = 'site_a';
        bot.grenadeCooldown = 1.6 + Math.random() * 1.4;
        bot.path = buildViaPath(map, bot.pos, aMainMidWp, 'site_a');
      } else if (slot === 1) {
        // Mid-to-A split pinch via conn_a_north -> a_kurz_out
        bot.role = 'support';
        bot.assignedLane = 'mid';
        bot.goalWaypoint = 'site_a';
        bot.grenadeCooldown = 2.0 + Math.random() * 1.5;
        bot.path = buildViaPath(map, bot.pos, 'conn_a_north', 'site_a');
      } else if (slot === 2) {
        // East alley flank into Site A
        bot.role = 'support';
        bot.assignedLane = 'a';
        bot.goalWaypoint = 'site_a';
        bot.grenadeCooldown = 2.8 + Math.random() * 1.8;
        bot.path = buildViaPath(map, bot.pos, aAlleyWp, 'site_a');
      } else {
        // Dedicated Lurker watches B-connector / Mid rotations
        bot.role = 'lurker';
        bot.assignedLane = 'b';
        bot.tacticalState = 'lurk';
        bot.goalWaypoint = 'conn_b_south';
        bot.holdSpot = makeWaypointHoldSpot(map, 'conn_b_south', 'conn_b_north', true);
        bot.holdTimer = 14 + Math.random() * 8;
        bot.grenadeCooldown = 6.0 + Math.random() * 3.0;
        bot.path = findShortestPath(map.waypoints, bot.pos, bot.goalWaypoint, map.colliders);
      }
    } else if (angStrategy === 'b_split') {
      // B-Split: Entry + Carrier push B-Main, Support splits Mid -> conn_b_north, Lurker flanks A
      if (isCarrier) {
        bot.role = 'carrier';
        bot.assignedLane = 'b';
        bot.goalWaypoint = 'site_b';
        bot.stageTimer = 1.4;
        bot.grenadeCooldown = 3.8 + Math.random() * 2.0;
        const avoid = new Set<string>(['mid_doors', 'mid_south']);
        bot.path = buildViaPath(map, bot.pos, bMainWp, 'site_b', avoid);
      } else if (slot === 0) {
        bot.role = 'entry';
        bot.assignedLane = 'b';
        bot.goalWaypoint = 'site_b';
        bot.grenadeCooldown = 1.5 + Math.random() * 1.3;
        bot.path = buildViaPath(map, bot.pos, bMainWp, 'site_b');
      } else if (slot === 1) {
        // Mid-to-B split pinch via conn_b_north
        bot.role = 'support';
        bot.assignedLane = 'mid';
        bot.goalWaypoint = 'site_b';
        bot.grenadeCooldown = 2.0 + Math.random() * 1.5;
        bot.path = buildViaPath(map, bot.pos, 'conn_b_north', 'site_b');
      } else if (slot === 2) {
        // B-West passage entry
        bot.role = 'support';
        bot.assignedLane = 'b';
        bot.goalWaypoint = 'site_b';
        bot.grenadeCooldown = 2.6 + Math.random() * 1.6;
        bot.path = buildViaPath(map, bot.pos, bWestWp, 'site_b');
      } else {
        // Dedicated Lurker on A-side catches rotating CTs
        bot.role = 'lurker';
        bot.assignedLane = 'a';
        bot.tacticalState = 'lurk';
        bot.goalWaypoint = 'conn_a_south';
        bot.holdSpot = makeWaypointHoldSpot(map, 'conn_a_south', 'conn_a_north', true);
        bot.holdTimer = 14 + Math.random() * 8;
        bot.grenadeCooldown = 6.0 + Math.random() * 3.0;
        bot.path = findShortestPath(map.waypoints, bot.pos, bot.goalWaypoint, map.colliders);
      }
    } else if (angStrategy === 'b_rush') {
      // B-Rush: Fast high-tempo multi-door B flood + 1 Mid flank watcher
      if (isCarrier) {
        bot.role = 'carrier';
        bot.assignedLane = 'b';
        bot.goalWaypoint = 'site_b';
        bot.stageTimer = 0.6;
        bot.grenadeCooldown = 3.0 + Math.random() * 1.5;
        const avoid = new Set<string>(['mid_doors', 'mid_south']);
        bot.path = buildViaPath(map, bot.pos, bMainWp, 'site_b', avoid);
      } else if (slot === 0) {
        bot.role = 'entry';
        bot.assignedLane = 'b';
        bot.goalWaypoint = 'site_b';
        bot.grenadeCooldown = 1.0 + Math.random() * 1.0;
        bot.path = buildViaPath(map, bot.pos, bMainWp, 'site_b');
      } else if (slot === 1) {
        bot.role = 'support';
        bot.assignedLane = 'b';
        bot.goalWaypoint = 'site_b';
        bot.grenadeCooldown = 1.2 + Math.random() * 1.2;
        bot.path = buildViaPath(map, bot.pos, bWestWp, 'site_b');
      } else if (slot === 2) {
        bot.role = 'support';
        bot.assignedLane = 'b';
        bot.goalWaypoint = 'site_b';
        bot.grenadeCooldown = 2.0 + Math.random() * 1.4;
        bot.path = buildViaPath(map, bot.pos, 'b_entry_e', 'site_b');
      } else {
        // Rear guard / Mid lurker catches A->B rotators
        bot.role = 'lurker';
        bot.assignedLane = 'mid';
        bot.tacticalState = 'lurk';
        bot.goalWaypoint = 'mid_south';
        bot.holdSpot = makeWaypointHoldSpot(map, 'mid_south', midChokeWp, false);
        bot.holdTimer = 12 + Math.random() * 6;
        bot.grenadeCooldown = 4.5 + Math.random() * 2.0;
        bot.path = findShortestPath(map.waypoints, bot.pos, bot.goalWaypoint, map.colliders);
      }
    } else if (angStrategy === 'fake_a_to_b') {
      // Fake-A-into-B: Entry + Support apply loud pressure on A while Carrier + Support stage for B execute!
      if (isCarrier) {
        bot.role = 'carrier';
        bot.assignedLane = 'b';
        bot.goalWaypoint = bStageWp;
        bot.holdSpot = makeWaypointHoldSpot(map, bStageWp, bMidCtrlWp, false);
        bot.holdTimer = 9.0 + Math.random() * 2.0;
        bot.grenadeCooldown = 5.5 + Math.random() * 2.0;
        const avoid = new Set<string>(['mid_doors', 'mid_south']);
        bot.path = findShortestPath(map.waypoints, bot.pos, bStageWp, map.colliders, avoid);
      } else if (slot === 0) {
        // Fake-A point man: pushes A-Kurz/Long loudly with early utility!
        bot.role = 'entry';
        bot.assignedLane = 'a';
        bot.tacticalState = 'fake_pressure';
        bot.goalWaypoint = 'a_kurz_out';
        bot.holdSpot = makeWaypointHoldSpot(map, 'a_kurz_out', 'site_a', false);
        bot.holdTimer = 9.5 + Math.random() * 2.5;
        bot.grenadeCooldown = 1.0 + Math.random() * 0.9;
        bot.path = buildViaPath(map, bot.pos, aMainMidWp, 'a_kurz_out');
      } else if (slot === 1) {
        // Fake-A secondary: pressures Ost-Gasse / A-Alley before lurking
        bot.role = 'lurker';
        bot.assignedLane = 'a';
        bot.tacticalState = 'fake_pressure';
        bot.goalWaypoint = aAlleyWp;
        bot.holdSpot = makeWaypointHoldSpot(map, aAlleyWp, 'site_a', true);
        bot.holdTimer = 11.0 + Math.random() * 4.0;
        bot.grenadeCooldown = 1.6 + Math.random() * 1.2;
        bot.path = findShortestPath(map.waypoints, bot.pos, aAlleyWp, map.colliders);
      } else if (slot === 2) {
        // B-Execute Support: stages on B-West passage ready to swing onto B with Carrier
        bot.role = 'support';
        bot.assignedLane = 'b';
        bot.goalWaypoint = bMidCtrlWp;
        bot.holdSpot = makeWaypointHoldSpot(map, bMidCtrlWp, bMainWp, false);
        bot.holdTimer = 8.5 + Math.random() * 2.0;
        bot.grenadeCooldown = 4.2 + Math.random() * 2.0;
        bot.path = findShortestPath(map.waypoints, bot.pos, bMidCtrlWp, map.colliders);
      } else {
        // Mid Support: watches Mid connector to cut off CT rotators and pinch B via conn_b_north
        bot.role = 'support';
        bot.assignedLane = 'mid';
        bot.goalWaypoint = 'mid_south';
        bot.holdSpot = makeWaypointHoldSpot(map, 'mid_south', midChokeWp, false);
        bot.holdTimer = 8.5 + Math.random() * 2.0;
        bot.grenadeCooldown = 3.5 + Math.random() * 2.0;
        bot.path = findShortestPath(map.waypoints, bot.pos, 'mid_south', map.colliders);
      }
    } else {
      // Default / Map-Control: Spread across A, Mid, and B to fight for control, then execute targetSite while Lurker flanks!
      const lurkLane = roundTacticSite === 'A' ? 'b' : 'a';
      if (isCarrier) {
        bot.role = 'carrier';
        bot.assignedLane = roundTacticSite === 'A' ? 'a' : 'b';
        const stageId = roundTacticSite === 'A' ? aStageWp : bStageWp;
        const watchId = roundTacticSite === 'A' ? aMainMidWp : bMainWp;
        bot.goalWaypoint = stageId;
        bot.holdSpot = makeWaypointHoldSpot(map, stageId, watchId, false);
        bot.holdTimer = 9.5 + Math.random() * 3.0;
        bot.grenadeCooldown = 4.5 + Math.random() * 2.0;
        const avoid = new Set<string>(['mid_doors', 'mid_south']);
        bot.path = findShortestPath(map.waypoints, bot.pos, stageId, map.colliders, avoid);
      } else if (slot === 0) {
        // A-Lane map control
        bot.role = 'entry';
        bot.assignedLane = 'a';
        bot.goalWaypoint = aMainMidWp;
        bot.holdSpot = makeWaypointHoldSpot(map, aMainMidWp, 'a_kurz_out', false);
        bot.holdTimer = 9.5 + Math.random() * 2.5;
        bot.grenadeCooldown = 2.0 + Math.random() * 1.8;
        bot.path = findShortestPath(map.waypoints, bot.pos, aMainMidWp, map.colliders);
      } else if (slot === 1) {
        // Mid control
        bot.role = 'support';
        bot.assignedLane = 'mid';
        bot.goalWaypoint = 'mid_south';
        bot.holdSpot = makeWaypointHoldSpot(map, 'mid_south', midChokeWp, false);
        bot.holdTimer = 9.5 + Math.random() * 2.5;
        bot.grenadeCooldown = 2.2 + Math.random() * 1.8;
        bot.path = findShortestPath(map.waypoints, bot.pos, 'mid_south', map.colliders);
      } else if (slot === 2) {
        // B-Lane map control
        bot.role = 'support';
        bot.assignedLane = 'b';
        bot.goalWaypoint = bMidCtrlWp;
        bot.holdSpot = makeWaypointHoldSpot(map, bMidCtrlWp, bMainWp, false);
        bot.holdTimer = 9.5 + Math.random() * 2.5;
        bot.grenadeCooldown = 2.8 + Math.random() * 2.0;
        bot.path = findShortestPath(map.waypoints, bot.pos, bMidCtrlWp, map.colliders);
      } else {
        // Dedicated Lurker holds opposite lane permanently to flank rotating CTs!
        bot.role = 'lurker';
        bot.assignedLane = lurkLane;
        bot.tacticalState = 'lurk';
        const lurkWp = lurkLane === 'a' ? aAlleyWp : bWestWp;
        const lurkWatch = lurkLane === 'a' ? 'site_a' : 'site_b';
        bot.goalWaypoint = lurkWp;
        bot.holdSpot = makeWaypointHoldSpot(map, lurkWp, lurkWatch, true);
        bot.holdTimer = 18 + Math.random() * 10;
        bot.grenadeCooldown = 5.5 + Math.random() * 3.0;
        bot.path = findShortestPath(map.waypoints, bot.pos, lurkWp, map.colliders);
      }
    }
  } else {
    // =========================================================================
    // VERTEIDIGER (CT) SETUPS: Distinct anchors & rotators with varied angles!
    // =========================================================================
    const assignAnchorA = (spotOffset: number) => {
      bot.role = 'anchor_a';
      bot.assignedLane = 'a';
      const spots = map.hidingSpotsA;
      const spot = spots[(roundSeed + spotOffset) % spots.length];
      bot.holdSpot = spot ? { pos: spot.pos.clone(), watchPos: spot.watchPos.clone(), crouch: spot.crouch } : null;
      bot.goalWaypoint = spot?.wpId ?? 'site_a';
      bot.holdTimer = 24 + Math.random() * 14;
      bot.grenadeCooldown = 3.2 + spotOffset * 1.4 + Math.random() * 2.0;
    };

    const assignAnchorB = (spotOffset: number) => {
      bot.role = 'anchor_b';
      bot.assignedLane = 'b';
      const spots = map.hidingSpotsB;
      const spot = spots[(roundSeed + spotOffset) % spots.length];
      bot.holdSpot = spot ? { pos: spot.pos.clone(), watchPos: spot.watchPos.clone(), crouch: spot.crouch } : null;
      bot.goalWaypoint = spot?.wpId ?? 'site_b';
      bot.holdTimer = 24 + Math.random() * 14;
      bot.grenadeCooldown = 3.2 + spotOffset * 1.4 + Math.random() * 2.0;
    };

    const assignRotator = (lane: 'mid' | 'a' | 'b') => {
      bot.role = 'rotator';
      bot.assignedLane = lane;
      if (lane === 'a') {
        bot.goalWaypoint = 'conn_a_north';
        bot.holdSpot = makeWaypointHoldSpot(map, 'conn_a_north', 'a_kurz_out', false);
      } else if (lane === 'b') {
        bot.goalWaypoint = 'conn_b_north';
        bot.holdSpot = makeWaypointHoldSpot(map, 'conn_b_north', 'b_entry_e', false);
      } else {
        bot.goalWaypoint = 'mid_north';
        bot.holdSpot = makeWaypointHoldSpot(map, 'mid_north', midChokeWp, false);
      }
      bot.holdTimer = 16 + Math.random() * 10;
      bot.grenadeCooldown = 2.0 + Math.random() * 2.0;
    };

    if (verSetup === 'setup_3_1_1_a') {
      // 3-1-1 Fokus A: 2 A Anchors + 1 A-Connector Rotator, 1 Mid Rotator, 1 B Anchor
      if (slot === 0) assignAnchorA(0);
      else if (slot === 1) assignAnchorB(0);
      else if (slot === 2) assignRotator('mid');
      else if (slot === 3) assignAnchorA(1);
      else assignRotator('a');
    } else if (verSetup === 'setup_1_1_3_b') {
      // 1-1-3 Fokus B: 1 A Anchor, 1 Mid Rotator, 2 B Anchors + 1 B-Connector Rotator
      if (slot === 0) assignAnchorA(0);
      else if (slot === 1) assignAnchorB(0);
      else if (slot === 2) assignRotator('mid');
      else if (slot === 3) assignAnchorB(1);
      else assignRotator('b');
    } else if (verSetup === 'setup_fast_rotate') {
      // Fast-Rotate: 1 deep A Anchor, 1 deep B Anchor, 3 agile Mid/Connector Rotators
      if (slot === 0) assignAnchorA(1);
      else if (slot === 1) assignAnchorB(1);
      else if (slot === 2) assignRotator('mid');
      else if (slot === 3) assignRotator('a');
      else assignRotator('b');
    } else {
      // 2-1-2 Standard: 2 A Anchors, 1 Mid Rotator, 2 B Anchors
      if (slot === 0) assignAnchorA(0);
      else if (slot === 1) assignAnchorB(0);
      else if (slot === 2) assignRotator('mid');
      else if (slot === 3) assignAnchorA(1);
      else assignAnchorB(1);
    }

    bot.path = findShortestPath(map.waypoints, bot.pos, bot.goalWaypoint, map.colliders);
  }

  bot.pathIndex = 0;
  bot.plantProgress = 0;
  bot.defuseProgress = 0;
}

/**
 * Transitions staged Angreifer bots (Fake-A-into-B or Default/Map-Control) into their
 * coordinated final site execute while keeping the dedicated Lurker flanking!
 */
export function triggerBotDelayedExecute(
  bot: BotEntity,
  map: DesertMapData,
  angStrategy: AngreiferStrategy,
  targetSite: 'A' | 'B'
): void {
  if (bot.stats.team !== 'angreifer' || !bot.stats.alive || bot.tacticExecuted) return;
  bot.tacticExecuted = true;

  // Dedicated Lurker keeps flanking / catching CT rotations instead of clumping onto site
  if (bot.role === 'lurker') {
    const flankWp = targetSite === 'A' ? 'conn_b_north' : 'conn_a_north';
    bot.tacticalState = 'lurk';
    bot.holdSpot = makeWaypointHoldSpot(map, flankWp, targetSite === 'A' ? 'ct_mid' : 'ct_mid', true);
    bot.goalWaypoint = flankWp;
    bot.holdTimer = 14 + Math.random() * 8;
    bot.path = findShortestPath(map.waypoints, bot.pos, flankWp, map.colliders);
    bot.pathIndex = 0;
    return;
  }

  const finalSiteWp = angStrategy === 'fake_a_to_b' ? 'site_b' : targetSite === 'A' ? 'site_a' : 'site_b';
  const viaConnWp = finalSiteWp === 'site_a' ? 'conn_a_north' : 'conn_b_north';
  const sideWp =
    finalSiteWp === 'site_a'
      ? pickExistingWp(map, ['a_alley_exit'], 'site_a')
      : pickExistingWp(map, ['b_tun_west_n', 'b_wh_west_n', 'b_dock_west_n'], 'site_b');

  const wasMid = bot.assignedLane === 'mid';
  bot.holdSpot = null;
  bot.holdTimer = 0;
  bot.tacticalState = 'advance';
  bot.goalWaypoint = finalSiteWp;
  bot.assignedLane = finalSiteWp === 'site_a' ? 'a' : 'b';

  if (bot.stats.hasBomb) {
    const avoid = new Set<string>(['mid_doors', 'mid_south']);
    bot.path = findShortestPath(map.waypoints, bot.pos, finalSiteWp, map.colliders, avoid);
  } else if (bot.role === 'support' && wasMid) {
    bot.path = buildViaPath(map, bot.pos, viaConnWp, finalSiteWp);
  } else if (bot.role === 'support') {
    bot.path = buildViaPath(map, bot.pos, sideWp, finalSiteWp);
  } else {
    bot.path = findShortestPath(map.waypoints, bot.pos, finalSiteWp, map.colliders);
  }
  bot.pathIndex = 0;
}

/**
 * Assigns an alive Angreifer bot to a tactical hiding spot overlooking the planted bomb
 * so Ts defend the plant from cover/alcoves rather than wandering off to the other site.
 */
export function assignPostPlantGuardSpot(
  bot: BotEntity,
  index: number,
  map: DesertMapData,
  site: 'A' | 'B',
  bombPos: THREE.Vector3
): void {
  const spots = site === 'A' ? map.hidingSpotsA : map.hidingSpotsB;
  const spot = spots[index % spots.length];
  bot.tacticalState = 'guard_bomb';
  if (spot) {
    bot.holdSpot = {
      pos: spot.pos.clone(),
      watchPos: new THREE.Vector3(bombPos.x, 1.25, bombPos.z),
      crouch: spot.crouch,
    };
    bot.goalWaypoint = spot.wpId;
  } else {
    bot.goalWaypoint = site === 'A' ? 'site_a' : 'site_b';
    bot.holdSpot = null;
  }
  bot.path = findShortestPath(map.waypoints, bot.pos, bot.goalWaypoint, map.colliders);
  bot.pathIndex = 0;
  bot.holdTimer = 40;
}

export function hasLineOfSight(
  from: THREE.Vector3,
  to: THREE.Vector3,
  colliders: AABB[],
  smokeVolumes?: SmokeVolume[]
): boolean {
  const dir = new THREE.Vector3().subVectors(to, from);
  const dist = dir.length();
  if (dist < 0.01) return true;
  dir.divideScalar(dist);

  // Active smoke clouds block sightlines when the ray segment intersects a smoke volume
  if (smokeVolumes && smokeVolumes.length > 0) {
    for (const s of smokeVolumes) {
      const ocX = from.x - s.center.x;
      const ocY = from.y - s.center.y;
      const ocZ = from.z - s.center.z;
      const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
      const c = ocX * ocX + ocY * ocY + ocZ * ocZ - s.radius * s.radius;
      if (c <= 0) return false;
      const disc = b * b - c;
      if (disc < 0) continue;
      const sqrtDisc = Math.sqrt(disc);
      const t1 = -b - sqrtDisc;
      const t2 = -b + sqrtDisc;
      if (t2 > 0 && t1 < dist) return false;
    }
  }

  for (const b of colliders) {
    let tmin = 0;
    let tmax = dist;

    if (Math.abs(dir.x) < 1e-6) {
      if (from.x < b.minX || from.x > b.maxX) continue;
    } else {
      let tx1 = (b.minX - from.x) / dir.x;
      let tx2 = (b.maxX - from.x) / dir.x;
      if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
      tmin = Math.max(tmin, tx1);
      tmax = Math.min(tmax, tx2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dir.y) < 1e-6) {
      if (from.y < b.minY || from.y > b.maxY) continue;
    } else {
      let ty1 = (b.minY - from.y) / dir.y;
      let ty2 = (b.maxY - from.y) / dir.y;
      if (ty1 > ty2) [ty1, ty2] = [ty2, ty1];
      tmin = Math.max(tmin, ty1);
      tmax = Math.min(tmax, ty2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dir.z) < 1e-6) {
      if (from.z < b.minZ || from.z > b.maxZ) continue;
    } else {
      let tz1 = (b.minZ - from.z) / dir.z;
      let tz2 = (b.maxZ - from.z) / dir.z;
      if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
      tmin = Math.max(tmin, tz1);
      tmax = Math.min(tmax, tz2);
      if (tmin > tmax) continue;
    }

    if (tmin < dist && tmax > 0) return false;
  }
  return true;
}

/**
 * Samples nearby walkable candidate spots around the bot to find a quick cover position
 * that breaks line of sight to `threatPos` (used when reloading, low HP, or under fire).
 */
export function findNearbyCoverPosition(
  botPos: THREE.Vector3,
  threatPos: THREE.Vector3,
  colliders: AABB[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  radius: number
): THREE.Vector3 | null {
  const threatEye = new THREE.Vector3(threatPos.x, Math.max(1.3, threatPos.y), threatPos.z);
  const awayAngle = Math.atan2(botPos.z - threatPos.z, botPos.x - threatPos.x);

  const offsets = [
    Math.PI * 0.5,
    -Math.PI * 0.5,
    Math.PI * 0.35,
    -Math.PI * 0.35,
    Math.PI * 0.72,
    -Math.PI * 0.72,
    0,
  ];
  const dists = [2.8, 5.0];

  let bestPos: THREE.Vector3 | null = null;
  let bestScore = Infinity;

  for (const dist of dists) {
    for (const off of offsets) {
      const a = awayAngle + off;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const clr = probeObstacleClearance(botPos.x, botPos.z, dx, dz, dist, radius + 0.12, colliders);
      if (clr < 0.78) continue;

      const cx = botPos.x + dx * dist * Math.min(0.92, clr);
      const cz = botPos.z + dz * dist * Math.min(0.92, clr);
      if (cx < bounds.minX + 1.2 || cx > bounds.maxX - 1.2 || cz < bounds.minZ + 1.2 || cz > bounds.maxZ - 1.2) {
        continue;
      }

      const candEye = new THREE.Vector3(cx, 1.38, cz);
      if (!hasLineOfSight(candEye, threatEye, colliders)) {
        const score = dist + Math.abs(off) * 0.6;
        if (score < bestScore) {
          bestScore = score;
          bestPos = new THREE.Vector3(cx, botPos.y, cz);
        }
      }
    }
    if (bestPos) break;
  }

  return bestPos;
}

/**
 * Picks a tactical smoke choke point to smoke off when approaching a sightline or covering a site.
 */
export function chooseTacticalSmokeTarget(
  bot: BotEntity,
  map: DesertMapData,
  bombPlanted: boolean,
  bombPos: THREE.Vector3 | null,
  activeSmokes: SmokeVolume[]
): THREE.Vector3 | null {
  if (!bot.hasSmokeGrenade || bot.grenadeCooldown > 0) return null;

  const isAlreadySmoked = (pt: THREE.Vector3) =>
    activeSmokes.some((s) => s.center.distanceToSquared(pt) < (s.radius + 2.5) * (s.radius + 2.5));

  // If CT retaking a planted bomb, smoke the bomb to cover the defuse!
  if (bombPlanted && bombPos && bot.stats.team === 'verteidiger') {
    const d = bot.pos.distanceTo(bombPos);
    if (d > 8 && d < 24 && !isAlreadySmoked(bombPos)) {
      return bombPos.clone();
    }
  }

  // Prioritize unsmoked choke points matching this bot's assigned lane first
  const sortedChokes = [...map.smokeChokes].sort((a, b) => {
    const aMatch = a.lane === bot.assignedLane ? 0 : 1;
    const bMatch = b.lane === bot.assignedLane ? 0 : 1;
    return aMatch - bMatch;
  });

  for (const choke of sortedChokes) {
    const d = bot.pos.distanceTo(choke.pos);
    if (d < 9.5 || d > 26) continue;
    if (isAlreadySmoked(choke.pos)) continue;
    const botEye = new THREE.Vector3(bot.pos.x, 1.5, bot.pos.z);
    const chokeHigh = new THREE.Vector3(choke.pos.x, 1.8, choke.pos.z);
    if (hasLineOfSight(botEye, chokeHigh, map.colliders)) {
      return choke.pos.clone();
    }
  }

  return null;
}

/**
 * 2D probe: returns the clearance fraction [0..1] along a horizontal ray
 * from (x, z) in unit direction (dx, dz) up to maxDist against obstacle AABBs.
 */
export function probeObstacleClearance(
  x: number,
  z: number,
  dx: number,
  dz: number,
  maxDist: number,
  pad: number,
  colliders: AABB[]
): number {
  let bestT = maxDist;
  for (const b of colliders) {
    if (b.maxY < 0.4 || b.minY > 1.7) continue;
    const minX = b.minX - pad;
    const maxX = b.maxX + pad;
    const minZ = b.minZ - pad;
    const maxZ = b.maxZ + pad;

    let tmin = 0;
    let tmax = bestT;

    if (Math.abs(dx) < 1e-6) {
      if (x < minX || x > maxX) continue;
    } else {
      let tx1 = (minX - x) / dx;
      let tx2 = (maxX - x) / dx;
      if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
      tmin = Math.max(tmin, tx1);
      tmax = Math.min(tmax, tx2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (z < minZ || z > maxZ) continue;
    } else {
      let tz1 = (minZ - z) / dz;
      let tz2 = (maxZ - z) / dz;
      if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
      tmin = Math.max(tmin, tz1);
      tmax = Math.min(tmax, tz2);
      if (tmin > tmax) continue;
    }

    if (tmin < bestT && tmax > 0) {
      bestT = Math.max(0, tmin);
    }
  }
  return bestT / maxDist;
}

/**
 * Computes a clean corridor/doorway-aware obstacle-avoiding + separation steering unit direction
 * so bots smoothly navigate narrow doorways, L-corners, and rooms without getting stuck.
 */
export function computeBotSteering(
  bot: BotEntity,
  desiredDirX: number,
  desiredDirZ: number,
  allBots: BotEntity[],
  playerPos: THREE.Vector3,
  playerAlive: boolean,
  colliders: AABB[],
  radius: number
): { x: number; z: number } {
  let steerX = desiredDirX;
  let steerZ = desiredDirZ;

  // Measure side clearance to detect narrow doorways/corridors
  const leftClear = probeObstacleClearance(bot.pos.x, bot.pos.z, -desiredDirZ, desiredDirX, 2.0, radius, colliders);
  const rightClear = probeObstacleClearance(bot.pos.x, bot.pos.z, desiredDirZ, -desiredDirX, 2.0, radius, colliders);
  const inNarrowSpace = leftClear < 0.85 || rightClear < 0.85;

  // 1. Multi-feeler forward obstacle avoidance (shorter lookahead in tight doorways)
  const lookDist = inNarrowSpace ? 1.75 : 2.35;
  const probePad = radius + (inNarrowSpace ? 0.08 : 0.14);
  const centerClear = probeObstacleClearance(bot.pos.x, bot.pos.z, desiredDirX, desiredDirZ, lookDist, probePad, colliders);

  if (centerClear < 0.92 || bot.avoidTimer > 0) {
    const baseAngle = Math.atan2(desiredDirZ, desiredDirX);
    const angles =
      centerClear < 0.5 || bot.avoidTimer > 0
        ? [0.42, -0.42, 0.85, -0.85, 1.32, -1.32, 1.85, -1.85, 2.4, -2.4]
        : [0.45, -0.45, 0.95, -0.95, 1.48, -1.48];
    let bestScore = -1;
    let bestDirX = desiredDirX;
    let bestDirZ = desiredDirZ;

    for (const off of angles) {
      const a = baseAngle + off;
      const px = Math.cos(a);
      const pz = Math.sin(a);
      const clr = probeObstacleClearance(bot.pos.x, bot.pos.z, px, pz, lookDist, probePad, colliders);
      const sideBias = Math.sign(off) === bot.avoidDir ? 0.09 : 0;
      const forwardBias = Math.cos(off) * 0.22;
      const score = clr + sideBias + forwardBias;
      if (score > bestScore) {
        bestScore = score;
        bestDirX = px;
        bestDirZ = pz;
      }
    }

    const blend = bot.avoidTimer > 0 ? 0.88 : Math.min(1, (1 - centerClear) * 1.5);
    steerX = desiredDirX * (1 - blend) + bestDirX * blend;
    steerZ = desiredDirZ * (1 - blend) + bestDirZ * blend;
  }

  // 2. Soft wall/doorframe repulsion (gentler in narrow doorways so bots glide straight through)
  const repelDist = radius + (inNarrowSpace ? 0.30 : 0.46);
  const repelGain = inNarrowSpace ? 0.95 : 1.30;
  for (const b of colliders) {
    if (b.maxY < 0.4 || b.minY > 1.7) continue;
    const cx = Math.max(b.minX, Math.min(bot.pos.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(bot.pos.z, b.maxZ));
    const dx = bot.pos.x - cx;
    const dz = bot.pos.z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < repelDist * repelDist && dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const strength = ((repelDist - d) / repelDist) * repelGain;
      steerX += (dx / d) * strength;
      steerZ += (dz / d) * strength;
    }
  }

  // 3. Bot-to-bot & bot-to-player separation steering
  const sepRadius = inNarrowSpace ? 1.05 : 1.45;
  for (const other of allBots) {
    if (other === bot || !other.stats.alive) continue;
    const dx = bot.pos.x - other.pos.x;
    const dz = bot.pos.z - other.pos.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < sepRadius * sepRadius) {
      const d = Math.sqrt(dSq);
      if (d > 0.001) {
        const push = ((sepRadius - d) / sepRadius) * 1.65;
        steerX += (dx / d) * push;
        steerZ += (dz / d) * push;
      } else {
        steerX += bot.avoidDir * 1.2;
      }
    }
  }

  if (playerAlive) {
    const dx = bot.pos.x - playerPos.x;
    const dz = bot.pos.z - playerPos.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < sepRadius * sepRadius && dSq > 0.0001) {
      const d = Math.sqrt(dSq);
      const push = ((sepRadius - d) / sepRadius) * 1.5;
      steerX += (dx / d) * push;
      steerZ += (dz / d) * push;
    }
  }

  const len = Math.hypot(steerX, steerZ);
  if (len > 0.001) {
    return { x: steerX / len, z: steerZ / len };
  }
  return { x: desiredDirX, z: desiredDirZ };
}

/**
 * Hard minimum separation pass so bots never overlap/merge into each other or the player.
 */
export function resolveBotSeparation(
  bots: BotEntity[],
  playerPos: THREE.Vector3,
  playerAlive: boolean,
  minDist = 0.86
): void {
  const minDistSq = minDist * minDist;
  for (let i = 0; i < bots.length; i++) {
    const a = bots[i];
    if (!a.stats.alive) continue;
    for (let j = i + 1; j < bots.length; j++) {
      const b = bots[j];
      if (!b.stats.alive) continue;
      const dx = a.pos.x - b.pos.x;
      const dz = a.pos.z - b.pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        const d = Math.sqrt(dSq);
        const nx = d > 0.0001 ? dx / d : a.avoidDir;
        const nz = d > 0.0001 ? dz / d : 0;
        const halfPush = (minDist - d) * 0.5;
        a.pos.x += nx * halfPush;
        a.pos.z += nz * halfPush;
        b.pos.x -= nx * halfPush;
        b.pos.z -= nz * halfPush;
      }
    }

    if (playerAlive) {
      const dx = a.pos.x - playerPos.x;
      const dz = a.pos.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        const d = Math.sqrt(dSq);
        const nx = d > 0.0001 ? dx / d : a.avoidDir;
        const nz = d > 0.0001 ? dz / d : 0;
        const push = minDist - d;
        a.pos.x += nx * push * 0.8;
        a.pos.z += nz * push * 0.8;
      }
    }
  }
}

export function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export function resolveCircleColliders(
  pos: THREE.Vector3,
  radius: number,
  colliders: AABB[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
): void {
  for (let pass = 0; pass < 2; pass++) {
    for (const b of colliders) {
      if (b.maxY <= pos.y + 0.38 || b.minY >= pos.y + 1.72) continue;
      const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Center inside AABB: push out along nearest face
          const dLeft = Math.abs(pos.x - b.minX);
          const dRight = Math.abs(b.maxX - pos.x);
          const dFront = Math.abs(pos.z - b.minZ);
          const dBack = Math.abs(b.maxZ - pos.z);
          const m = Math.min(dLeft, dRight, dFront, dBack);
          if (m === dLeft) pos.x = b.minX - radius;
          else if (m === dRight) pos.x = b.maxX + radius;
          else if (m === dFront) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
        }
      }
    }
  }
  pos.x = Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, pos.x));
  pos.z = Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, pos.z));
}

export function checkBotBombZone(bot: BotEntity, map: DesertMapData): 'A' | 'B' | null {
  if (isPointInZone(bot.pos, map.bombSiteA)) return 'A';
  if (isPointInZone(bot.pos, map.bombSiteB)) return 'B';
  return null;
}
