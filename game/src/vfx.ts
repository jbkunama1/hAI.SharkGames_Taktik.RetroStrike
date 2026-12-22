import * as THREE from 'three';
import type { AABB, SmokeVolume } from './types';

export type SurfaceType = 'stone' | 'sand' | 'wood' | 'metal';

const MAX_DECALS = 72;
const MAX_SCORCH_DECALS = 16;
const MAX_DUST_PUFFS = 128;
const MAX_BLOOD_PUFFS = 48;
const MAX_EXPLOSION_FLASHES = 12;
const MAX_SHOCKWAVES = 6;
const MAX_DEBRIS = 280;

const Z_AXIS = new THREE.Vector3(0, 0, 1);

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizePixelTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 32x32 nearest-filtered pixel-art stone/sand bullet crater with radial cracks,
 * scorched ring, deep dark center, and subtle chipped edge highlights.
 */
function createStoneBulletHoleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(701);
  ctx.clearRect(0, 0, 32, 32);

  const cx = 16;
  const cy = 16;

  // Radial micro-cracks
  const crackAngles = [0.25, 1.35, 2.45, 3.7, 4.9, 5.75];
  for (const ang of crackAngles) {
    const len = 8 + Math.floor(rand() * 6);
    let px = cx;
    let py = cy;
    for (let step = 3; step <= len; step++) {
      const jitter = (rand() - 0.5) * 0.35;
      px = Math.round(cx + Math.cos(ang + jitter) * step);
      py = Math.round(cy + Math.sin(ang + jitter) * step);
      if (px >= 1 && px < 31 && py >= 1 && py < 31) {
        ctx.fillStyle = step < 8 ? 'rgba(34,26,18,0.88)' : 'rgba(58,46,32,0.55)';
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  // Pixel-by-pixel crater rings
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // Deterministic jaggedness around the perimeter
      const jag = Math.sin(ang * 5 + 0.4) * 1.1 + Math.cos(ang * 9 - 0.7) * 0.75;
      const r = d + jag;

      if (r < 4.8) {
        // Deep crater core
        ctx.fillStyle = r < 3.0 ? '#090705' : '#18120d';
        ctx.fillRect(x, y, 1, 1);
      } else if (r < 7.2) {
        // Scorched / shaded inner lip
        ctx.fillStyle = rand() > 0.35 ? '#32261a' : '#211911';
        ctx.fillRect(x, y, 1, 1);
      } else if (r < 10.2) {
        // Chipped sandstone rim (slightly brighter on bottom-right for retro relief)
        const lightSide = dx + dy > 0;
        if (rand() > 0.2) {
          ctx.fillStyle = lightSide
            ? rand() > 0.4
              ? 'rgba(224,200,156,0.88)'
              : 'rgba(180,152,110,0.84)'
            : 'rgba(84,66,46,0.84)';
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (r < 12.6 && rand() > 0.62) {
        // Outer scorch/dust speckles
        ctx.fillStyle = 'rgba(66,52,36,0.48)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  return finalizePixelTexture(c);
}

/**
 * 32x32 nearest-filtered pixel-art wooden crate puncture with horizontal
 * splinter tears, exposed pale wood fibers, and charred core.
 */
function createWoodBulletHoleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(702);
  ctx.clearRect(0, 0, 32, 32);

  const cx = 16;
  const cy = 16;

  // Horizontal splinter tears along wood grain
  for (let i = 0; i < 6; i++) {
    const sy = cy - 4 + Math.floor((i / 5) * 9);
    const halfLen = 7 + Math.floor(rand() * 8);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(224,180,120,0.88)' : 'rgba(136,90,46,0.88)';
    ctx.fillRect(cx - halfLen, sy, halfLen * 2, 1);
  }

  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      // Slightly elliptical horizontally along wood planks
      const dx = (x - cx + 0.5) * 0.85;
      const dy = (y - cy + 0.5) * 1.15;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const jag = Math.sin(ang * 7 + 1.1) * 1.15 + Math.cos(ang * 4) * 0.7;
      const r = d + jag;

      if (r < 4.5) {
        ctx.fillStyle = r < 2.8 ? '#0a0502' : '#211006';
        ctx.fillRect(x, y, 1, 1);
      } else if (r < 6.8) {
        ctx.fillStyle = rand() > 0.4 ? '#4a2a12' : '#2e1809';
        ctx.fillRect(x, y, 1, 1);
      } else if (r < 9.8 && rand() > 0.22) {
        // Fresh pale splintered wood fibers
        ctx.fillStyle = rand() > 0.45 ? 'rgba(228,188,128,0.92)' : 'rgba(182,132,74,0.88)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  return finalizePixelTexture(c);
}

/**
 * 32x32 nearest-filtered pixel-art metal dent/puncture with bright torn rim
 * and dark scorched center.
 */
function createMetalBulletHoleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(703);
  ctx.clearRect(0, 0, 32, 32);

  const cx = 16;
  const cy = 16;

  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const jag = Math.sin(ang * 6) * 0.8 + Math.cos(ang * 11) * 0.5;
      const r = d + jag;

      if (r < 3.4) {
        ctx.fillStyle = r < 2.0 ? '#090c0e' : '#1b2226';
        ctx.fillRect(x, y, 1, 1);
      } else if (r < 5.2) {
        // Bright scraped steel rim
        ctx.fillStyle = dx + dy > 0 ? '#d8e3e6' : '#8c9ca1';
        ctx.fillRect(x, y, 1, 1);
      } else if (r < 7.8 && rand() > 0.45) {
        // Scorched halo
        ctx.fillStyle = 'rgba(28,34,38,0.65)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  return finalizePixelTexture(c);
}

/**
 * 32x32 nearest-filtered pixelated dust cloud puff (chunky 2x2 pixel blocks,
 * stepped alpha silhouette for authentic GoldSrc sprite feel).
 */
function createDustPuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(704);
  ctx.clearRect(0, 0, 32, 32);

  const lobes: Array<[number, number, number]> = [
    [16, 16, 9.5],
    [11, 14, 6.5],
    [21, 15, 6.5],
    [15, 11, 6.0],
    [17, 21, 6.0],
  ];

  for (let y = 0; y < 32; y += 2) {
    for (let x = 0; x < 32; x += 2) {
      let minNorm = 99;
      for (const [lx, ly, lr] of lobes) {
        const d = Math.hypot(x + 1 - lx, y + 1 - ly) / lr;
        if (d < minNorm) minNorm = d;
      }
      if (minNorm < 1.05) {
        const n = rand();
        if (minNorm < 0.55) {
          ctx.fillStyle = n > 0.4 ? 'rgba(255,252,244,0.92)' : 'rgba(235,226,208,0.88)';
          ctx.fillRect(x, y, 2, 2);
        } else if (minNorm < 0.85) {
          ctx.fillStyle = n > 0.5 ? 'rgba(225,214,194,0.72)' : 'rgba(200,188,166,0.65)';
          ctx.fillRect(x, y, 2, 2);
        } else if (n > 0.35) {
          ctx.fillStyle = 'rgba(186,174,152,0.42)';
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  return finalizePixelTexture(c);
}

/**
 * 32x32 nearest-filtered dense retro tactical smoke cloud sprite with solid
 * opaque pixelated core and stepped wispy edges (retro GoldSrc style).
 */
function createSmokeCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(709);
  ctx.clearRect(0, 0, 32, 32);

  const lobes: Array<[number, number, number]> = [
    [16, 16, 11.5],
    [10, 14, 8.2],
    [22, 15, 8.2],
    [15, 10, 7.8],
    [17, 22, 7.8],
    [12, 20, 6.8],
    [21, 20, 6.8],
  ];

  for (let y = 0; y < 32; y += 2) {
    for (let x = 0; x < 32; x += 2) {
      let minNorm = 99;
      for (const [lx, ly, lr] of lobes) {
        const d = Math.hypot(x + 1 - lx, y + 1 - ly) / lr;
        if (d < minNorm) minNorm = d;
      }
      if (minNorm < 1.06) {
        const n = rand();
        const shade = (y < 16 ? 12 : -10) + Math.round((n - 0.5) * 18);
        const r = Math.max(150, Math.min(238, 206 + shade));
        const g = Math.max(154, Math.min(240, 210 + shade));
        const b = Math.max(150, Math.min(236, 202 + shade));
        if (minNorm < 0.68) {
          ctx.fillStyle = `rgba(${r},${g},${b},0.98)`;
          ctx.fillRect(x, y, 2, 2);
        } else if (minNorm < 0.90) {
          ctx.fillStyle = `rgba(${r - 10},${g - 10},${b - 8},0.88)`;
          ctx.fillRect(x, y, 2, 2);
        } else if (n > 0.25) {
          ctx.fillStyle = `rgba(${r - 18},${g - 18},${b - 15},0.55)`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  return finalizePixelTexture(c);
}

/**
 * 32x32 nearest-filtered retro blood splatter/mist sprite (punchy dark-red
 * pixelated burst with outer droplets, high contrast at medium range).
 */
function createBloodSplatterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(705);
  ctx.clearRect(0, 0, 32, 32);

  const cx = 16;
  const cy = 16;

  // Core chunky splatter
  for (let y = 2; y < 30; y += 2) {
    for (let x = 2; x < 30; x += 2) {
      const dx = x + 1 - cx;
      const dy = y + 1 - cy;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const lobes = 7.5 + Math.sin(ang * 5 + 0.6) * 2.8 + Math.cos(ang * 8 - 0.3) * 1.8;

      if (d < lobes) {
        const v = rand();
        if (d < 4.5) {
          ctx.fillStyle = v > 0.35 ? 'rgba(138,10,10,0.96)' : 'rgba(92,4,4,0.96)';
        } else if (d < lobes * 0.75) {
          ctx.fillStyle = v > 0.4 ? 'rgba(182,18,18,0.88)' : 'rgba(124,8,8,0.88)';
        } else {
          ctx.fillStyle = v > 0.5 ? 'rgba(198,24,24,0.72)' : 'rgba(110,6,6,0.7)';
        }
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  // Scattered outer pixel droplets
  for (let i = 0; i < 18; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 9 + rand() * 5.5;
    const px = Math.round(cx + Math.cos(ang) * dist);
    const py = Math.round(cy + Math.sin(ang) * dist);
    if (px >= 1 && px < 30 && py >= 1 && py < 30) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(168,14,14,0.9)' : 'rgba(104,6,6,0.88)';
      ctx.fillRect(px, py, 2, 2);
    }
  }

  return finalizePixelTexture(c);
}

/**
 * 32x32 nearest-filtered wispy billowing smoke puff variant for layered
 * dynamic smoke grenade clouds and rising blast plumes.
 */
function createSmokeWispTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(713);
  ctx.clearRect(0, 0, 32, 32);

  const lobes: Array<[number, number, number]> = [
    [16, 15, 10.8],
    [9, 17, 7.6],
    [23, 14, 7.8],
    [14, 9, 7.2],
    [19, 22, 7.6],
    [11, 11, 6.2],
    [22, 21, 6.4],
  ];

  for (let y = 0; y < 32; y += 2) {
    for (let x = 0; x < 32; x += 2) {
      let minNorm = 99;
      for (const [lx, ly, lr] of lobes) {
        const d = Math.hypot(x + 1 - lx, y + 1 - ly) / lr;
        if (d < minNorm) minNorm = d;
      }
      if (minNorm < 1.08) {
        const n = rand();
        const shade = (y < 14 ? 14 : -12) + Math.round((n - 0.5) * 22);
        const r = Math.max(148, Math.min(242, 212 + shade));
        const g = Math.max(152, Math.min(244, 216 + shade));
        const b = Math.max(150, Math.min(240, 210 + shade));
        if (minNorm < 0.62) {
          ctx.fillStyle = `rgba(${r},${g},${b},0.96)`;
          ctx.fillRect(x, y, 2, 2);
        } else if (minNorm < 0.88) {
          ctx.fillStyle = `rgba(${r - 8},${g - 8},${b - 6},0.82)`;
          ctx.fillRect(x, y, 2, 2);
        } else if (n > 0.3) {
          ctx.fillStyle = `rgba(${r - 16},${g - 16},${b - 14},0.46)`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  return finalizePixelTexture(c);
}

/**
 * 32x32 nearest-filtered retro GoldSrc explosion fireball/starburst core
 * (hot white center -> golden yellow -> jagged orange flame rays, additive).
 */
function createExplosionCoreTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(719);
  ctx.clearRect(0, 0, 32, 32);

  const cx = 16;
  const cy = 16;

  for (let y = 0; y < 32; y += 2) {
    for (let x = 0; x < 32; x += 2) {
      const dx = x + 1 - cx;
      const dy = y + 1 - cy;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // Chunky starburst flame spikes
      const spike =
        Math.sin(ang * 6 + 0.3) * 2.2 +
        Math.cos(ang * 10 - 0.7) * 1.4 +
        (rand() - 0.5) * 1.2;
      const r = d - spike * 0.42;

      if (r < 5.2) {
        ctx.fillStyle = 'rgba(255,254,236,1.0)';
        ctx.fillRect(x, y, 2, 2);
      } else if (r < 8.4) {
        ctx.fillStyle = rand() > 0.3 ? 'rgba(255,230,110,0.95)' : 'rgba(255,204,64,0.92)';
        ctx.fillRect(x, y, 2, 2);
      } else if (r < 11.6) {
        ctx.fillStyle = rand() > 0.35 ? 'rgba(255,134,32,0.82)' : 'rgba(242,88,16,0.78)';
        ctx.fillRect(x, y, 2, 2);
      } else if (r < 14.2 && rand() > 0.45) {
        ctx.fillStyle = 'rgba(210,56,12,0.45)';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  return finalizePixelTexture(c);
}

/**
 * 48x48 nearest-filtered charred blast scorch decal with dark soot crater,
 * radial blast streaks, and ragged outer soot ring.
 */
function createScorchDecalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(727);
  ctx.clearRect(0, 0, 48, 48);

  const cx = 24;
  const cy = 24;

  // Radial blast soot streaks
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const len = 14 + Math.floor(rand() * 9);
    for (let s = 6; s <= len; s++) {
      const px = Math.round(cx + Math.cos(ang) * s);
      const py = Math.round(cy + Math.sin(ang) * s);
      if (px >= 1 && px < 47 && py >= 1 && py < 47) {
        const a = Math.max(0.18, 0.72 * (1 - s / 24));
        ctx.fillStyle = `rgba(18,15,12,${a.toFixed(2)})`;
        ctx.fillRect(px, py, 2, 2);
      }
    }
  }

  // Pixelated charred blast crater & outer soot halo
  for (let y = 0; y < 48; y += 2) {
    for (let x = 0; x < 48; x += 2) {
      const dx = x + 1 - cx;
      const dy = y + 1 - cy;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const jag = Math.sin(ang * 7 + 0.5) * 2.1 + Math.cos(ang * 11 - 0.8) * 1.4;
      const r = d + jag;

      if (r < 7.5) {
        ctx.fillStyle = r < 4.5 ? 'rgba(8,6,5,0.95)' : 'rgba(18,14,11,0.92)';
        ctx.fillRect(x, y, 2, 2);
      } else if (r < 12.5) {
        ctx.fillStyle = rand() > 0.3 ? 'rgba(28,22,17,0.82)' : 'rgba(42,33,24,0.74)';
        ctx.fillRect(x, y, 2, 2);
      } else if (r < 17.5 && rand() > 0.25) {
        ctx.fillStyle = rand() > 0.45 ? 'rgba(38,30,22,0.52)' : 'rgba(54,44,33,0.38)';
        ctx.fillRect(x, y, 2, 2);
      } else if (r < 21.5 && rand() > 0.65) {
        ctx.fillStyle = 'rgba(32,26,20,0.28)';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  return finalizePixelTexture(c);
}

interface PuffParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  vel: THREE.Vector3;
  drag: number;
  riseAccel: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  rotSpeed: number;
  hasColorFade: boolean;
  startColor: THREE.Color;
  endColor: THREE.Color;
}

interface ExplosionFlashParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  rotSpeed: number;
  startColor: THREE.Color;
  endColor: THREE.Color;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface DebrisParticle {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: THREE.Vector3;
  gravity: number;
  bounces: boolean;
  alignToVelocity: boolean;
}

interface SmokePuffSlot {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  offset: THREE.Vector3;
  baseScale: number;
  bloomDelay: number;
  bloomDur: number;
  driftPhase: number;
  driftSpeed: number;
  swirlSpeed: number;
  rotSpeed: number;
  baseOpacity: number;
  layer: 'core' | 'mid' | 'outer';
}

interface ActiveSmokeCloud {
  active: boolean;
  center: THREE.Vector3;
  radius: number;
  age: number;
  duration: number;
  ventTimer: number;
  ventEmitAccum: number;
  windDirX: number;
  windDirZ: number;
  puffs: SmokePuffSlot[];
}

const MAX_SMOKE_CLOUDS = 8;
const PUFFS_PER_SMOKE = 38;

export class ImpactVfxSystem {
  public readonly group = new THREE.Group();

  // Shared pixel-art textures (all NearestFilter)
  private texStoneHole: THREE.CanvasTexture;
  private texWoodHole: THREE.CanvasTexture;
  private texMetalHole: THREE.CanvasTexture;
  private texScorchDecal: THREE.CanvasTexture;
  private texDustPuff: THREE.CanvasTexture;
  private texSmokeCloud: THREE.CanvasTexture;
  private texSmokeWisp: THREE.CanvasTexture;
  private texBloodMist: THREE.CanvasTexture;
  private texExplosionCore: THREE.CanvasTexture;

  // Shared decal materials
  private matDecalStone: THREE.MeshBasicMaterial;
  private matDecalWood: THREE.MeshBasicMaterial;
  private matDecalMetal: THREE.MeshBasicMaterial;
  private matDecalScorch: THREE.MeshBasicMaterial;

  // Pooled bullet hole & scorch decals (ring buffers)
  private decalGeo: THREE.PlaneGeometry;
  private decals: THREE.Mesh[] = [];
  private nextDecalIdx = 0;
  private scorchDecals: THREE.Mesh[] = [];
  private nextScorchIdx = 0;

  // Pooled additive explosion flash cores & ground shockwave rings
  private explosionFlashes: ExplosionFlashParticle[] = [];
  private nextFlashIdx = 0;
  private shockwaveGeo: THREE.RingGeometry;
  private shockwaves: ShockwaveRing[] = [];
  private nextShockwaveIdx = 0;

  // Pooled billboarded sprites (dust puffs + blood mist + tactical smoke clouds)
  private dustPuffs: PuffParticle[] = [];
  private nextDustIdx = 0;
  private bloodPuffs: PuffParticle[] = [];
  private nextBloodIdx = 0;
  private smokeClouds: ActiveSmokeCloud[] = [];
  private nextSmokeIdx = 0;

  // Pooled 3D debris/splinters/sparks/shrapnel/blood droplets (single InstancedMesh)
  private debrisGeo: THREE.BoxGeometry;
  private debrisMat: THREE.MeshBasicMaterial;
  private debrisInstanced: THREE.InstancedMesh;
  private debris: DebrisParticle[] = [];
  private nextDebrisIdx = 0;
  private debrisDirty = false;

  // Scratch math objects to avoid per-frame allocations
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpSpin = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpTangentA = new THREE.Vector3();
  private readonly tmpTangentB = new THREE.Vector3();
  private readonly tmpRefUp = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.group.name = 'ImpactVfxSystem';

    this.texStoneHole = createStoneBulletHoleTexture();
    this.texWoodHole = createWoodBulletHoleTexture();
    this.texMetalHole = createMetalBulletHoleTexture();
    this.texScorchDecal = createScorchDecalTexture();
    this.texDustPuff = createDustPuffTexture();
    this.texSmokeCloud = createSmokeCloudTexture();
    this.texSmokeWisp = createSmokeWispTexture();
    this.texBloodMist = createBloodSplatterTexture();
    this.texExplosionCore = createExplosionCoreTexture();

    const makeDecalMat = (map: THREE.CanvasTexture) =>
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        alphaTest: 0.05,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        side: THREE.DoubleSide,
      });

    this.matDecalStone = makeDecalMat(this.texStoneHole);
    this.matDecalWood = makeDecalMat(this.texWoodHole);
    this.matDecalMetal = makeDecalMat(this.texMetalHole);
    this.matDecalScorch = new THREE.MeshBasicMaterial({
      map: this.texScorchDecal,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
      side: THREE.DoubleSide,
    });

    // 1. Pre-allocate pooled bullet hole decals
    this.decalGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < MAX_DECALS; i++) {
      const mat =
        i === 0 ? this.matDecalStone : i === 1 ? this.matDecalWood : i === 2 ? this.matDecalMetal : this.matDecalStone;
      const mesh = new THREE.Mesh(this.decalGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.decals.push(mesh);
    }

    // 1b. Pre-allocate pooled scorch/blast decals
    for (let i = 0; i < MAX_SCORCH_DECALS; i++) {
      const mesh = new THREE.Mesh(this.decalGeo, this.matDecalScorch);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.scorchDecals.push(mesh);
    }

    // 1c. Pre-allocate pooled additive explosion flash core sprites
    for (let i = 0; i < MAX_EXPLOSION_FLASHES; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.texExplosionCore,
        color: 0xffffff,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 7;
      this.group.add(sprite);
      this.explosionFlashes.push({
        sprite,
        mat,
        active: false,
        life: 0,
        maxLife: 0.2,
        startScale: 1.0,
        endScale: 3.5,
        rotSpeed: 0,
        startColor: new THREE.Color(0xffffff),
        endColor: new THREE.Color(0xff6614),
      });
    }

    // 1d. Pre-allocate pooled horizontal blast shockwave rings
    this.shockwaveGeo = new THREE.RingGeometry(0.68, 1.0, 18);
    this.shockwaveGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd280,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.group.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.28,
        startScale: 0.4,
        endScale: 5.5,
      });
    }

    // 2. Pre-allocate pooled dust / blast smoke / vent wisp puff sprites
    for (let i = 0; i < MAX_DUST_PUFFS; i++) {
      const mat = new THREE.SpriteMaterial({
        map: i % 3 === 0 ? this.texSmokeWisp : this.texDustPuff,
        color: 0xdcc8a2,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 3;
      this.group.add(sprite);
      this.dustPuffs.push({
        sprite,
        mat,
        active: false,
        life: 0,
        maxLife: 1,
        vel: new THREE.Vector3(),
        drag: 3.5,
        riseAccel: 1.2,
        startScale: 0.2,
        endScale: 0.7,
        baseOpacity: 0.8,
        rotSpeed: 0,
        hasColorFade: false,
        startColor: new THREE.Color(0xdcc8a2),
        endColor: new THREE.Color(0xdcc8a2),
      });
    }

    // 3. Pre-allocate pooled blood mist/splatter sprites
    for (let i = 0; i < MAX_BLOOD_PUFFS; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.texBloodMist,
        color: 0xffffff,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 4;
      this.group.add(sprite);
      this.bloodPuffs.push({
        sprite,
        mat,
        active: false,
        life: 0,
        maxLife: 1,
        vel: new THREE.Vector3(),
        drag: 5.5,
        riseAccel: -2.2,
        startScale: 0.22,
        endScale: 0.58,
        baseOpacity: 0.92,
        rotSpeed: 0,
        hasColorFade: false,
        startColor: new THREE.Color(0xffffff),
        endColor: new THREE.Color(0xffffff),
      });
    }

    // 4. Pre-allocate pooled instanced 3D debris / splinters / sparks / shrapnel / blood droplets
    this.debrisGeo = new THREE.BoxGeometry(1, 1, 1);
    this.debrisMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.debrisInstanced = new THREE.InstancedMesh(this.debrisGeo, this.debrisMat, MAX_DEBRIS);
    this.debrisInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debrisInstanced.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debrisInstanced.setMatrixAt(i, zeroMat);
      this.debrisInstanced.setColorAt(i, white);
      this.debris.push({
        active: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: new THREE.Vector3(0.04, 0.04, 0.04),
        gravity: 16,
        bounces: true,
        alignToVelocity: false,
      });
    }
    this.debrisInstanced.instanceMatrix.needsUpdate = true;
    if (this.debrisInstanced.instanceColor) {
      this.debrisInstanced.instanceColor.needsUpdate = true;
    }
    this.group.add(this.debrisInstanced);

    // 5. Pre-allocate pooled dense layered tactical smoke clouds (8 clouds x 38 billowing sprites)
    const coreTints = [0xc8d0c7, 0xbdc6bc, 0xb2bbb1, 0xd0d7cf];
    const midTints = [0xd6dcd4, 0xc7cec5, 0xb7bfb6, 0xdfe4dc];
    const outerTints = [0xe4e8e1, 0xd4dad2, 0xc8cfc7];

    for (let c = 0; c < MAX_SMOKE_CLOUDS; c++) {
      const puffs: SmokePuffSlot[] = [];
      for (let i = 0; i < PUFFS_PER_SMOKE; i++) {
        let ox = 0;
        let oy = 0;
        let oz = 0;
        let baseScale = 3.2;
        let bloomDelay = 0;
        let bloomDur = 0.72;
        let swirlSpeed = 0.14;
        let layer: 'core' | 'mid' | 'outer' = 'core';
        let tintHex = coreTints[(c + i) % coreTints.length];
        let useWisp = false;

        if (i < 10) {
          // Dense inner core (blooms fastest to slam shut sightlines)
          layer = 'core';
          const a = (i / 10) * Math.PI * 2 + 0.15;
          const r = i < 2 ? 0.25 : 0.75 + (i % 3) * 0.35;
          ox = Math.cos(a) * r;
          oy = 0.95 + (i % 4) * 0.48;
          oz = Math.sin(a) * r;
          baseScale = 3.55 + (i % 3) * 0.42;
          bloomDelay = (i % 4) * 0.03;
          bloomDur = 0.58 + (i % 3) * 0.08;
          swirlSpeed = (i % 2 === 0 ? 1 : -1) * (0.09 + (i % 3) * 0.03);
          tintHex = coreTints[(c + i) % coreTints.length];
          useWisp = i % 3 === 1;
        } else if (i < 28) {
          // Thick mid-wall billowing ring (eye height & ground huggers)
          layer = 'mid';
          const idx = i - 10;
          const a = (idx / 18) * Math.PI * 2 + 0.3;
          const r = 1.75 + (idx % 3) * 0.48;
          ox = Math.cos(a) * r;
          oy = 0.75 + (idx % 4) * 0.58;
          oz = Math.sin(a) * r;
          baseScale = 3.15 + (idx % 4) * 0.34;
          bloomDelay = 0.08 + (idx % 5) * 0.055;
          bloomDur = 0.78 + (idx % 3) * 0.12;
          swirlSpeed = (idx % 2 === 0 ? 1 : -1) * (0.14 + (idx % 4) * 0.035);
          tintHex = midTints[(c + idx) % midTints.length];
          useWisp = idx % 2 === 1;
        } else {
          // Outer crown & drifting upper tendrils
          layer = 'outer';
          const idx = i - 28;
          const a = (idx / 10) * Math.PI * 2 + 0.55;
          const r = 1.15 + (idx % 3) * 0.85;
          ox = Math.cos(a) * r;
          oy = 2.35 + (idx % 3) * 0.55;
          oz = Math.sin(a) * r;
          baseScale = 2.85 + (idx % 3) * 0.42;
          bloomDelay = 0.16 + (idx % 4) * 0.075;
          bloomDur = 0.95 + (idx % 3) * 0.14;
          swirlSpeed = (idx % 2 === 0 ? 1 : -1) * (0.18 + (idx % 3) * 0.045);
          tintHex = outerTints[(c + idx) % outerTints.length];
          useWisp = true;
        }

        const mat = new THREE.SpriteMaterial({
          map: useWisp ? this.texSmokeWisp : this.texSmokeCloud,
          color: tintHex,
          transparent: true,
          depthWrite: false,
          opacity: 0,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.visible = false;
        sprite.renderOrder = layer === 'core' ? 6 : 7;
        this.group.add(sprite);

        puffs.push({
          sprite,
          mat,
          offset: new THREE.Vector3(ox, oy, oz),
          baseScale,
          bloomDelay,
          bloomDur,
          driftPhase: i * 1.43 + c * 2.17,
          driftSpeed: 0.48 + (i % 5) * 0.14,
          swirlSpeed,
          rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.12 + (i % 4) * 0.06),
          baseOpacity: layer === 'core' ? 0.96 : layer === 'mid' ? 0.91 : 0.78,
          layer,
        });
      }
      this.smokeClouds.push({
        active: false,
        center: new THREE.Vector3(),
        radius: 4.1,
        age: 0,
        duration: 17.0,
        ventTimer: 0,
        ventEmitAccum: 0,
        windDirX: 0.25,
        windDirZ: -0.15,
        puffs,
      });
    }

    scene.add(this.group);
  }

  /**
   * Reveals one representative of each pooled VFX type below the floor so
   * WebGL2 shader compilation warms up every material/mesh permutation up front.
   */
  public prepareWarmup(): () => void {
    const warmed: THREE.Object3D[] = [
      this.decals[0],
      this.decals[1],
      this.decals[2],
      this.scorchDecals[0],
      this.explosionFlashes[0].sprite,
      this.shockwaves[0].mesh,
      this.dustPuffs[0].sprite,
      this.dustPuffs[1].sprite,
      this.bloodPuffs[0].sprite,
      this.smokeClouds[0].puffs[0].sprite,
      this.smokeClouds[0].puffs[11].sprite,
    ];
    for (const obj of warmed) {
      obj.position.set(0, -20, 0);
      obj.visible = true;
    }
    this.explosionFlashes[0].mat.opacity = 0.5;
    this.shockwaves[0].mat.opacity = 0.5;
    this.dustPuffs[0].mat.opacity = 0.5;
    this.dustPuffs[1].mat.opacity = 0.5;
    this.bloodPuffs[0].mat.opacity = 0.5;
    this.smokeClouds[0].puffs[0].mat.opacity = 0.5;
    this.smokeClouds[0].puffs[11].mat.opacity = 0.5;

    return () => {
      for (const obj of warmed) {
        obj.visible = false;
      }
      this.explosionFlashes[0].mat.opacity = 0;
      this.shockwaves[0].mat.opacity = 0;
      this.dustPuffs[0].mat.opacity = 0;
      this.dustPuffs[1].mat.opacity = 0;
      this.bloodPuffs[0].mat.opacity = 0;
      this.smokeClouds[0].puffs[0].mat.opacity = 0;
      this.smokeClouds[0].puffs[11].mat.opacity = 0;
    };
  }

  public getTextures(): THREE.Texture[] {
    return [
      this.texStoneHole,
      this.texWoodHole,
      this.texMetalHole,
      this.texScorchDecal,
      this.texDustPuff,
      this.texSmokeCloud,
      this.texSmokeWisp,
      this.texBloodMist,
      this.texExplosionCore,
    ];
  }

  public resetRound(): void {
    for (const d of this.decals) d.visible = false;
    this.nextDecalIdx = 0;

    for (const d of this.scorchDecals) d.visible = false;
    this.nextScorchIdx = 0;

    for (const f of this.explosionFlashes) {
      f.active = false;
      f.sprite.visible = false;
      f.mat.opacity = 0;
    }
    this.nextFlashIdx = 0;

    for (const s of this.shockwaves) {
      s.active = false;
      s.mesh.visible = false;
      s.mat.opacity = 0;
    }
    this.nextShockwaveIdx = 0;

    for (const p of this.dustPuffs) {
      p.active = false;
      p.sprite.visible = false;
    }
    for (const p of this.bloodPuffs) {
      p.active = false;
      p.sprite.visible = false;
    }
    for (const cloud of this.smokeClouds) {
      cloud.active = false;
      cloud.ventTimer = 0;
      for (const pf of cloud.puffs) {
        pf.sprite.visible = false;
        pf.mat.opacity = 0;
      }
    }
    this.nextSmokeIdx = 0;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debris[i].active = false;
      this.debrisInstanced.setMatrixAt(i, zeroMat);
    }
    this.debrisInstanced.instanceMatrix.needsUpdate = true;
    this.debrisDirty = false;
  }

  /**
   * Builds an orthonormal basis around `normal` in `tmpTangentA` / `tmpTangentB`.
   */
  private buildBasis(normal: THREE.Vector3): void {
    if (Math.abs(normal.y) > 0.92) {
      this.tmpRefUp.set(1, 0, 0);
    } else {
      this.tmpRefUp.set(0, 1, 0);
    }
    this.tmpTangentA.crossVectors(normal, this.tmpRefUp).normalize();
    this.tmpTangentB.crossVectors(normal, this.tmpTangentA).normalize();
  }

  /**
   * Spawns a surface-aligned bullet hole decal + material-matched dust clouds
   * and debris chips/splinters/sparks.
   */
  public spawnSurfaceImpact(
    point: THREE.Vector3,
    worldNormal: THREE.Vector3,
    surface: SurfaceType,
    spawnDecal = true
  ): void {
    if (spawnDecal) {
      this.spawnDecal(point, worldNormal, surface);
    }

    this.buildBasis(worldNormal);

    if (surface === 'wood') {
      // Warm wood dust puffs
      const puffCount = 2 + (Math.random() < 0.5 ? 1 : 0);
      for (let i = 0; i < puffCount; i++) {
        const s1 = (Math.random() - 0.5) * 1.4;
        const s2 = (Math.random() - 0.5) * 1.4;
        const speed = 0.7 + Math.random() * 1.1;
        this.spawnDustPuff(
          point,
          worldNormal,
          worldNormal.x * speed + this.tmpTangentA.x * s1 + this.tmpTangentB.x * s2,
          worldNormal.y * speed + this.tmpTangentA.y * s1 + this.tmpTangentB.y * s2 + 0.4,
          worldNormal.z * speed + this.tmpTangentA.z * s1 + this.tmpTangentB.z * s2,
          Math.random() > 0.5 ? 0xc99c63 : 0xb28249,
          0.16 + Math.random() * 0.08,
          0.52 + Math.random() * 0.22,
          0.38 + Math.random() * 0.22,
          0.74
        );
      }

      // Elongated wooden splinters tumbling outward
      const chipCount = 6 + Math.floor(Math.random() * 3);
      for (let i = 0; i < chipCount; i++) {
        const spreadA = (Math.random() - 0.5) * 3.6;
        const spreadB = (Math.random() - 0.5) * 3.6;
        const fwd = 1.6 + Math.random() * 2.8;
        const palette = [0xb9884c, 0x8d5e2d, 0xdfb67a, 0x6f461d];
        this.spawnDebris(
          point,
          worldNormal,
          worldNormal.x * fwd + this.tmpTangentA.x * spreadA + this.tmpTangentB.x * spreadB,
          worldNormal.y * fwd + this.tmpTangentA.y * spreadA + this.tmpTangentB.y * spreadB + 1.4,
          worldNormal.z * fwd + this.tmpTangentA.z * spreadA + this.tmpTangentB.z * spreadB,
          0.022 + Math.random() * 0.014,
          0.02 + Math.random() * 0.012,
          0.09 + Math.random() * 0.09,
          palette[i % palette.length],
          0.55 + Math.random() * 0.35,
          16.5,
          true
        );
      }
    } else if (surface === 'metal') {
      // Quick metallic smoke wisp
      this.spawnDustPuff(
        point,
        worldNormal,
        worldNormal.x * 1.1 + (Math.random() - 0.5) * 0.6,
        worldNormal.y * 1.1 + 0.5,
        worldNormal.z * 1.1 + (Math.random() - 0.5) * 0.6,
        0xa6b2b5,
        0.14,
        0.46,
        0.34,
        0.55
      );

      // Bright flying sparks
      const sparkCount = 7 + Math.floor(Math.random() * 4);
      for (let i = 0; i < sparkCount; i++) {
        const spreadA = (Math.random() - 0.5) * 5.2;
        const spreadB = (Math.random() - 0.5) * 5.2;
        const fwd = 2.6 + Math.random() * 4.2;
        const palette = [0xfff5b8, 0xffcc44, 0xff8a22];
        this.spawnDebris(
          point,
          worldNormal,
          worldNormal.x * fwd + this.tmpTangentA.x * spreadA + this.tmpTangentB.x * spreadB,
          worldNormal.y * fwd + this.tmpTangentA.y * spreadA + this.tmpTangentB.y * spreadB + 1.6,
          worldNormal.z * fwd + this.tmpTangentA.z * spreadA + this.tmpTangentB.z * spreadB,
          0.018,
          0.018,
          0.11 + Math.random() * 0.08,
          palette[i % palette.length],
          0.22 + Math.random() * 0.2,
          10.0,
          true
        );
      }
    } else {
      // Stone or packed desert sand: billowy sandy dust puffs + stone chips + 1-2 ricochet sparks
      const isSand = surface === 'sand';
      const puffCount = isSand ? 4 : 3;
      const dustColors = isSand ? [0xe6d4ae, 0xd4be92, 0xc7ae7e] : [0xe3d3b4, 0xcab895, 0xb8a37e];
      for (let i = 0; i < puffCount; i++) {
        const s1 = (Math.random() - 0.5) * 1.6;
        const s2 = (Math.random() - 0.5) * 1.6;
        const speed = 0.8 + Math.random() * 1.3;
        this.spawnDustPuff(
          point,
          worldNormal,
          worldNormal.x * speed + this.tmpTangentA.x * s1 + this.tmpTangentB.x * s2,
          worldNormal.y * speed + this.tmpTangentA.y * s1 + this.tmpTangentB.y * s2 + (isSand ? 0.85 : 0.45),
          worldNormal.z * speed + this.tmpTangentA.z * s1 + this.tmpTangentB.z * s2,
          dustColors[i % dustColors.length],
          0.18 + Math.random() * 0.1,
          0.66 + Math.random() * 0.34,
          0.48 + Math.random() * 0.32,
          0.78
        );
      }

      // Chunky stone/sand chips
      const chipCount = 5 + Math.floor(Math.random() * 3);
      const chipPalette = [0xd8c296, 0xb29668, 0x7b6546, 0x564631];
      for (let i = 0; i < chipCount; i++) {
        const spreadA = (Math.random() - 0.5) * 3.8;
        const spreadB = (Math.random() - 0.5) * 3.8;
        const fwd = 1.5 + Math.random() * 2.8;
        const sz = 0.03 + Math.random() * 0.028;
        this.spawnDebris(
          point,
          worldNormal,
          worldNormal.x * fwd + this.tmpTangentA.x * spreadA + this.tmpTangentB.x * spreadB,
          worldNormal.y * fwd + this.tmpTangentA.y * spreadA + this.tmpTangentB.y * spreadB + 1.5,
          worldNormal.z * fwd + this.tmpTangentA.z * spreadA + this.tmpTangentB.z * spreadB,
          sz,
          sz,
          sz,
          chipPalette[i % chipPalette.length],
          0.48 + Math.random() * 0.35,
          17.5,
          true
        );
      }

      // Occasional quick ricochet spark on sandstone
      if (!isSand) {
        for (let i = 0; i < 2; i++) {
          const spreadA = (Math.random() - 0.5) * 4.5;
          const spreadB = (Math.random() - 0.5) * 4.5;
          const fwd = 2.4 + Math.random() * 2.4;
          this.spawnDebris(
            point,
            worldNormal,
            worldNormal.x * fwd + this.tmpTangentA.x * spreadA + this.tmpTangentB.x * spreadB,
            worldNormal.y * fwd + this.tmpTangentA.y * spreadA + this.tmpTangentB.y * spreadB + 1.1,
            worldNormal.z * fwd + this.tmpTangentA.z * spreadA + this.tmpTangentB.z * spreadB,
            0.018,
            0.018,
            0.09,
            0xffe898,
            0.16 + Math.random() * 0.1,
            12.0,
            false
          );
        }
      }
    }
  }

  /**
   * Spawns crisp retro blood splatter mist + flying crimson pixel droplets
   * bursting outward from a character hit point.
   */
  public spawnBloodSplatter(
    point: THREE.Vector3,
    shotDir: THREE.Vector3,
    headshot = false
  ): void {
    // Primary spray bursts through the target along shotDir, plus back-splatter toward shooter
    this.buildBasis(shotDir);

    const puffCount = headshot ? 5 : 3;
    for (let i = 0; i < puffCount; i++) {
      const forwardSign = i === 0 ? -0.55 : 0.75 + Math.random() * 0.65;
      const spreadA = (Math.random() - 0.5) * (headshot ? 2.2 : 1.5);
      const spreadB = (Math.random() - 0.5) * (headshot ? 2.2 : 1.5);
      const speed = (headshot ? 1.8 : 1.25) + Math.random() * 1.1;

      const p = this.bloodPuffs[this.nextBloodIdx];
      this.nextBloodIdx = (this.nextBloodIdx + 1) % MAX_BLOOD_PUFFS;
      p.active = true;
      p.life = 0;
      p.maxLife = (headshot ? 0.42 : 0.34) + Math.random() * 0.16;
      p.sprite.position.copy(point).addScaledVector(shotDir, forwardSign * 0.08);
      p.vel.set(
        shotDir.x * speed * forwardSign + this.tmpTangentA.x * spreadA + this.tmpTangentB.x * spreadB,
        shotDir.y * speed * forwardSign + this.tmpTangentA.y * spreadA + this.tmpTangentB.y * spreadB + (headshot ? 0.9 : 0.45),
        shotDir.z * speed * forwardSign + this.tmpTangentA.z * spreadA + this.tmpTangentB.z * spreadB
      );
      p.drag = 4.8;
      p.riseAccel = -2.4;
      p.startScale = headshot ? 0.28 + Math.random() * 0.1 : 0.2 + Math.random() * 0.08;
      p.endScale = headshot ? 0.82 + Math.random() * 0.24 : 0.56 + Math.random() * 0.18;
      p.baseOpacity = headshot ? 0.96 : 0.9;
      p.mat.color.setHex(i % 2 === 0 ? 0xffffff : 0xd83232);
      p.mat.opacity = p.baseOpacity;
      p.sprite.scale.set(p.startScale, p.startScale, 1);
      p.sprite.visible = true;
    }

    // Crisp flying crimson pixel droplets
    const dropCount = headshot ? 15 : 9;
    const bloodColors = [0xb50c0c, 0xd91818, 0x7a0505, 0x990808];
    for (let i = 0; i < dropCount; i++) {
      const isBackSplash = i < (headshot ? 4 : 3);
      const dirSign = isBackSplash ? -0.65 : 1.0;
      const spreadA = (Math.random() - 0.5) * (headshot ? 4.4 : 3.2);
      const spreadB = (Math.random() - 0.5) * (headshot ? 4.4 : 3.2);
      const fwd = (headshot ? 2.4 : 1.7) + Math.random() * 2.8;
      const sz = (headshot ? 0.042 : 0.034) + Math.random() * 0.026;

      this.spawnDebris(
        point,
        shotDir,
        shotDir.x * fwd * dirSign + this.tmpTangentA.x * spreadA + this.tmpTangentB.x * spreadB,
        shotDir.y * fwd * dirSign + this.tmpTangentA.y * spreadA + this.tmpTangentB.y * spreadB + (headshot ? 1.8 : 1.1),
        shotDir.z * fwd * dirSign + this.tmpTangentA.z * spreadA + this.tmpTangentB.z * spreadB,
        sz,
        sz * 1.15,
        sz,
        bloodColors[i % bloodColors.length],
        0.35 + Math.random() * 0.28,
        15.0,
        false
      );
    }
  }

  /**
   * Spawns a multi-layered retro GoldSrc explosion for HE Splittergranate / C4:
   *  1. Bright additive flash/fireball core + expanding ground shockwave ring
   *  2. Fast velocity-aligned hot sparks & shrapnel streaks
   *  3. Tumbling dark rubble & charred debris chunks
   *  4. Expanding ground dust shock ring + lingering rising dark blast smoke plume
   *  5. Charred ground & nearby wall scorch decals
   */
  public spawnExplosionDust(pos: THREE.Vector3, scale: number, colliders?: AABB[]): void {
    const up = new THREE.Vector3(0, 1, 0);
    const sNorm = scale / 3.5;

    // 1a. Bright blinding additive flash core + secondary offset fireball starbursts
    this.spawnExplosionFlash(
      pos.x,
      Math.max(0.45, pos.y + 0.55),
      pos.z,
      1.15 * sNorm,
      4.4 * sNorm,
      0.16,
      0xffffff,
      0xffaa28,
      (Math.random() - 0.5) * 4
    );
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + Math.random() * 0.6;
      const r = (0.35 + Math.random() * 0.45) * sNorm;
      this.spawnExplosionFlash(
        pos.x + Math.cos(ang) * r,
        Math.max(0.4, pos.y + 0.45 + Math.random() * 0.65 * sNorm),
        pos.z + Math.sin(ang) * r,
        0.75 * sNorm,
        3.2 * sNorm,
        0.22 + Math.random() * 0.12,
        0xfff2a8,
        0xff4a10,
        (i % 2 === 0 ? 1 : -1) * (2.5 + Math.random() * 3.0)
      );
    }

    // 1b. Expanding horizontal shockwave ring along the floor
    this.spawnShockwave(
      pos.x,
      Math.max(0.06, pos.y + 0.08),
      pos.z,
      0.45 * sNorm,
      5.8 * sNorm,
      0.26
    );

    // 2. Inner fireball puffs that cool from bright orange into dark charred smoke
    const fireStartColors = [0xffe46b, 0xff9824, 0xff5e14];
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + Math.random() * 0.35;
      const spd = (1.1 + Math.random() * 2.4) * sNorm;
      this.spawnDustPuff(
        pos,
        up,
        Math.cos(ang) * spd,
        1.6 + Math.random() * 2.6,
        Math.sin(ang) * spd,
        fireStartColors[i % fireStartColors.length],
        0.78 * sNorm,
        2.35 * sNorm,
        0.44 + Math.random() * 0.24,
        0.96,
        {
          drag: 3.4,
          riseAccel: 1.8,
          rotSpeed: (i % 2 === 0 ? 1 : -1) * (1.2 + Math.random() * 1.4),
          endColorHex: 0x2b2520,
        }
      );
    }

    // 3. Radial ground-hugging dust shock ring skimming outward
    const ringCount = Math.min(10, Math.round(7 * sNorm));
    const dustRingColors = [0xdcc7a0, 0xc4ad84, 0xa8926e];
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + Math.random() * 0.25;
      const spd = (3.4 + Math.random() * 3.2) * sNorm;
      this.spawnDustPuff(
        pos,
        up,
        Math.cos(ang) * spd,
        0.55 + Math.random() * 1.1,
        Math.sin(ang) * spd,
        dustRingColors[i % dustRingColors.length],
        0.65 * sNorm,
        2.45 * sNorm,
        0.95 + Math.random() * 0.55,
        0.84,
        {
          drag: 2.8,
          riseAccel: 0.75,
          rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.9 + Math.random() * 0.8),
        }
      );
    }

    // 4. Lingering rising dark smoke & soot column (lasts 2.2 - 3.6s after flash)
    const plumeCount = Math.min(10, Math.round(7 * sNorm));
    const smokeColors = [0x2c2824, 0x3f3932, 0x564e44, 0x221f1c];
    for (let i = 0; i < plumeCount; i++) {
      const ang = (i / plumeCount) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (0.55 + Math.random() * 1.45) * sNorm;
      this.spawnDustPuff(
        pos,
        up,
        Math.cos(ang) * spd,
        1.5 + Math.random() * 2.1,
        Math.sin(ang) * spd,
        smokeColors[i % smokeColors.length],
        0.95 * sNorm,
        3.1 * sNorm,
        2.2 + Math.random() * 1.35,
        0.82,
        {
          drag: 1.5,
          riseAccel: 0.95,
          rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.35 + Math.random() * 0.45),
          endColorHex: 0x6b655c,
        }
      );
    }

    // 5. Fast velocity-aligned flying hot sparks & shrapnel streaks
    const sparkCount = Math.min(34, Math.round(24 * sNorm));
    const sparkPalette = [0xfff8cc, 0xffd244, 0xff8a1e, 0xff5214];
    for (let i = 0; i < sparkCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (6.5 + Math.random() * 9.5) * Math.min(1.4, sNorm);
      const vy = 2.8 + Math.random() * 7.8;
      this.spawnDebris(
        pos,
        up,
        Math.cos(ang) * spd,
        vy,
        Math.sin(ang) * spd,
        0.024,
        0.024,
        0.22 + Math.random() * 0.24,
        sparkPalette[i % sparkPalette.length],
        0.28 + Math.random() * 0.34,
        14.5,
        true,
        true
      );
    }

    // 6. Dark tumbling debris chunks (charred rubble, sandstone & shrapnel chunks)
    const chunkCount = Math.min(26, Math.round(18 * sNorm));
    const chunkPalette = [0x1c1814, 0x2f2820, 0x524535, 0x7a664c];
    for (let i = 0; i < chunkCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (2.8 + Math.random() * 6.8) * Math.min(1.35, sNorm);
      const sx = 0.055 + Math.random() * 0.085;
      const sy = 0.045 + Math.random() * 0.065;
      const sz = 0.055 + Math.random() * 0.095;
      this.spawnDebris(
        pos,
        up,
        Math.cos(ang) * spd,
        4.2 + Math.random() * 6.8,
        Math.sin(ang) * spd,
        sx,
        sy,
        sz,
        chunkPalette[i % chunkPalette.length],
        0.85 + Math.random() * 0.75,
        18.0,
        true,
        false
      );
    }

    // 7. Ground scorch decal + nearby wall/crate scorch decals
    const groundY = pos.y < 0.85 ? 0.0 : pos.y - 0.12;
    this.tmpPos.set(pos.x, Math.max(0.0, groundY), pos.z);
    this.spawnScorchDecal(this.tmpPos, up, (2.35 + Math.random() * 0.45) * sNorm);

    if (colliders && colliders.length > 0) {
      const maxWallDist = 2.35 * sNorm;
      let wallsScorched = 0;
      for (let i = 0; i < colliders.length && wallsScorched < 2; i++) {
        const b = colliders[i];
        // Skip thin step colliders or boxes way above/below the blast
        if (b.maxY - b.minY < 0.9 || pos.y > b.maxY + 0.5 || pos.y + 1.2 < b.minY) continue;
        const clampedX = Math.max(b.minX, Math.min(b.maxX, pos.x));
        const clampedY = Math.max(b.minY + 0.45, Math.min(b.maxY - 0.45, Math.max(0.65, pos.y + 0.3)));
        const clampedZ = Math.max(b.minZ, Math.min(b.maxZ, pos.z));
        const dx = pos.x - clampedX;
        const dz = pos.z - clampedZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.02 && dist < maxWallDist) {
          // Determine dominant horizontal face normal
          if (Math.abs(dx) >= Math.abs(dz)) {
            this.tmpDir.set(dx > 0 ? 1 : -1, 0, 0);
          } else {
            this.tmpDir.set(0, 0, dz > 0 ? 1 : -1);
          }
          this.tmpPos.set(clampedX, clampedY, clampedZ);
          const wallSize = (1.85 - dist * 0.25) * sNorm;
          if (wallSize > 0.7) {
            this.spawnScorchDecal(this.tmpPos, this.tmpDir, wallSize);
            wallsScorched++;
          }
        }
      }
    }
  }

  /**
   * Spawns an initial pressurized canister burst + a dense, layered, billowing
   * and swirling retro tactical smoke cloud lasting ~17s that visually blocks
   * sightlines and registers as an active SmokeVolume for bot LOS checks.
   */
  public spawnSmokeCloud(pos: THREE.Vector3, duration = 17.0): void {
    const cloud = this.smokeClouds[this.nextSmokeIdx];
    this.nextSmokeIdx = (this.nextSmokeIdx + 1) % MAX_SMOKE_CLOUDS;
    cloud.active = true;
    cloud.center.set(pos.x, Math.max(0.18, pos.y), pos.z);
    cloud.radius = 4.15;
    cloud.age = 0;
    cloud.duration = duration;
    cloud.ventTimer = 2.6;
    cloud.ventEmitAccum = 0;
    const windAng = Math.random() * Math.PI * 2;
    cloud.windDirX = Math.cos(windAng) * 0.32;
    cloud.windDirZ = Math.sin(windAng) * 0.32;

    for (const pf of cloud.puffs) {
      pf.sprite.position.set(cloud.center.x, cloud.center.y + 0.28, cloud.center.z);
      pf.sprite.scale.set(0.35, 0.35, 1);
      pf.mat.opacity = 0;
      pf.mat.rotation = Math.random() * Math.PI * 2;
      pf.sprite.visible = true;
    }

    // Immediate pressurized canister burst: fast radial & upward bright smoke puffs
    const up = new THREE.Vector3(0, 1, 0);
    const burstColors = [0xe8ece6, 0xd8dfd6, 0xc7cfc5];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.6 + Math.random() * 3.4;
      this.spawnDustPuff(
        cloud.center,
        up,
        Math.cos(ang) * spd,
        1.1 + Math.random() * 2.5,
        Math.sin(ang) * spd,
        burstColors[i % burstColors.length],
        0.48 + Math.random() * 0.22,
        2.35 + Math.random() * 0.65,
        0.75 + Math.random() * 0.45,
        0.9,
        {
          drag: 3.1,
          riseAccel: 0.75,
          rotSpeed: (i % 2 === 0 ? 1 : -1) * (1.5 + Math.random() * 1.2),
        }
      );
    }

    // Tiny pressurized fuse-cap sparks at ignition
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 3.2;
      this.spawnDebris(
        cloud.center,
        up,
        Math.cos(ang) * spd,
        2.2 + Math.random() * 2.8,
        Math.sin(ang) * spd,
        0.018,
        0.018,
        0.1,
        0xfff2b0,
        0.18 + Math.random() * 0.14,
        14.0,
        false,
        true
      );
    }
  }

  /**
   * Returns active smoke blocking volumes for bot LOS checks and radar display.
   */
  public getActiveSmokeVolumes(): SmokeVolume[] {
    const list: SmokeVolume[] = [];
    for (const cloud of this.smokeClouds) {
      if (!cloud.active) continue;
      const remaining = cloud.duration - cloud.age;
      // Fully blocks sightlines once bloomed (>0.32s) until final fade-out (<1.4s)
      if (cloud.age >= 0.32 && remaining > 1.4) {
        const bloom = Math.min(1, (cloud.age - 0.12) / 0.72);
        list.push({
          center: new THREE.Vector3(cloud.center.x, cloud.center.y + 1.55, cloud.center.z),
          radius: cloud.radius * (0.65 + 0.35 * bloom),
        });
      }
    }
    return list;
  }

  /**
   * Returns 0..0.94 screen obscuration factor when the camera is inside an active smoke cloud.
   */
  public getSmokeObscurityAt(camPos: THREE.Vector3): number {
    let maxObscurity = 0;
    for (const cloud of this.smokeClouds) {
      if (!cloud.active) continue;
      const bloom = Math.min(1, cloud.age / 0.85);
      const remaining = cloud.duration - cloud.age;
      const fade = remaining < 2.1 ? Math.max(0, remaining / 2.1) : 1;
      const env = bloom * fade;
      if (env <= 0.01) continue;

      const dx = camPos.x - cloud.center.x;
      const dy = (camPos.y - (cloud.center.y + 1.5)) * 0.9;
      const dz = camPos.z - cloud.center.z;
      const d = Math.hypot(dx, dy, dz);
      const effR = cloud.radius * 0.92;
      if (d < effR) {
        const depth = 1 - d / effR;
        const val = Math.min(0.94, Math.pow(depth, 0.55) * 1.15 * env);
        if (val > maxObscurity) maxObscurity = val;
      }
    }
    return maxObscurity;
  }

  private spawnDecal(point: THREE.Vector3, worldNormal: THREE.Vector3, surface: SurfaceType): void {
    const idx = this.nextDecalIdx;
    this.nextDecalIdx = (this.nextDecalIdx + 1) % MAX_DECALS;
    const mesh = this.decals[idx];

    if (surface === 'wood') {
      mesh.material = this.matDecalWood;
    } else if (surface === 'metal') {
      mesh.material = this.matDecalMetal;
    } else {
      mesh.material = this.matDecalStone;
    }

    // Offset slightly along surface normal + tiny per-slot micro-stagger to prevent z-fighting
    const offset = 0.014 + (idx % 12) * 0.00045;
    mesh.position.copy(point).addScaledVector(worldNormal, offset);

    // Align plane +Z to worldNormal, then apply natural spin around normal
    this.tmpQuat.setFromUnitVectors(Z_AXIS, worldNormal);
    const spinAngle =
      surface === 'wood' ? (Math.random() - 0.5) * 0.45 : Math.random() * Math.PI * 2;
    this.tmpSpin.setFromAxisAngle(Z_AXIS, spinAngle);
    mesh.quaternion.copy(this.tmpQuat).multiply(this.tmpSpin);

    const size =
      surface === 'metal'
        ? 0.17 + Math.random() * 0.05
        : surface === 'wood'
        ? 0.23 + Math.random() * 0.06
        : 0.22 + Math.random() * 0.06;
    mesh.scale.set(size, size, 1);
    mesh.visible = true;
  }

  private spawnScorchDecal(point: THREE.Vector3, worldNormal: THREE.Vector3, size: number): void {
    const idx = this.nextScorchIdx;
    this.nextScorchIdx = (this.nextScorchIdx + 1) % MAX_SCORCH_DECALS;
    const mesh = this.scorchDecals[idx];

    const offset = 0.018 + (idx % 8) * 0.0006;
    mesh.position.copy(point).addScaledVector(worldNormal, offset);

    this.tmpQuat.setFromUnitVectors(Z_AXIS, worldNormal);
    this.tmpSpin.setFromAxisAngle(Z_AXIS, Math.random() * Math.PI * 2);
    mesh.quaternion.copy(this.tmpQuat).multiply(this.tmpSpin);

    mesh.scale.set(size, size, 1);
    mesh.visible = true;
  }

  private spawnExplosionFlash(
    x: number,
    y: number,
    z: number,
    startScale: number,
    endScale: number,
    maxLife: number,
    startColorHex: number,
    endColorHex: number,
    rotSpeed: number
  ): void {
    const f = this.explosionFlashes[this.nextFlashIdx];
    this.nextFlashIdx = (this.nextFlashIdx + 1) % MAX_EXPLOSION_FLASHES;
    f.active = true;
    f.life = 0;
    f.maxLife = maxLife;
    f.startScale = startScale;
    f.endScale = endScale;
    f.rotSpeed = rotSpeed;
    f.startColor.setHex(startColorHex);
    f.endColor.setHex(endColorHex);
    f.sprite.position.set(x, y, z);
    f.sprite.scale.set(startScale, startScale, 1);
    f.mat.color.copy(f.startColor);
    f.mat.opacity = 1.0;
    f.mat.rotation = Math.random() * Math.PI * 2;
    f.sprite.visible = true;
  }

  private spawnShockwave(
    x: number,
    y: number,
    z: number,
    startScale: number,
    endScale: number,
    maxLife: number
  ): void {
    const sw = this.shockwaves[this.nextShockwaveIdx];
    this.nextShockwaveIdx = (this.nextShockwaveIdx + 1) % MAX_SHOCKWAVES;
    sw.active = true;
    sw.life = 0;
    sw.maxLife = maxLife;
    sw.startScale = startScale;
    sw.endScale = endScale;
    sw.mesh.position.set(x, y, z);
    sw.mesh.scale.set(startScale, 1, startScale);
    sw.mat.opacity = 0.85;
    sw.mesh.visible = true;
  }

  private spawnDustPuff(
    origin: THREE.Vector3,
    offsetDir: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    maxLife: number,
    baseOpacity: number,
    opts?: {
      drag?: number;
      riseAccel?: number;
      rotSpeed?: number;
      endColorHex?: number;
    }
  ): void {
    const p = this.dustPuffs[this.nextDustIdx];
    this.nextDustIdx = (this.nextDustIdx + 1) % MAX_DUST_PUFFS;
    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.sprite.position.copy(origin).addScaledVector(offsetDir, 0.06);
    p.vel.set(vx, vy, vz);
    p.drag = opts?.drag ?? 3.2;
    p.riseAccel = opts?.riseAccel ?? 1.15;
    p.startScale = startScale;
    p.endScale = endScale;
    p.baseOpacity = baseOpacity;
    p.rotSpeed = opts?.rotSpeed ?? (Math.random() - 0.5) * 1.0;
    p.startColor.setHex(colorHex);
    if (opts?.endColorHex !== undefined) {
      p.hasColorFade = true;
      p.endColor.setHex(opts.endColorHex);
    } else {
      p.hasColorFade = false;
      p.endColor.setHex(colorHex);
    }
    p.mat.color.setHex(colorHex);
    p.mat.opacity = baseOpacity;
    p.mat.rotation = Math.random() * Math.PI * 2;
    p.sprite.scale.set(startScale, startScale, 1);
    p.sprite.visible = true;
  }

  private spawnDebris(
    origin: THREE.Vector3,
    offsetDir: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    sx: number,
    sy: number,
    sz: number,
    colorHex: number,
    maxLife: number,
    gravity: number,
    bounces: boolean,
    alignToVelocity = false
  ): void {
    const idx = this.nextDebrisIdx;
    this.nextDebrisIdx = (this.nextDebrisIdx + 1) % MAX_DEBRIS;
    const d = this.debris[idx];
    d.active = true;
    d.life = 0;
    d.maxLife = maxLife;
    d.pos.copy(origin).addScaledVector(offsetDir, 0.04);
    d.vel.set(vx, vy, vz);
    d.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    d.rotVel.set(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18
    );
    d.scale.set(sx, sy, sz);
    d.gravity = gravity;
    d.bounces = bounces;
    d.alignToVelocity = alignToVelocity;

    this.tmpColor.setHex(colorHex);
    this.debrisInstanced.setColorAt(idx, this.tmpColor);
    if (this.debrisInstanced.instanceColor) {
      this.debrisInstanced.instanceColor.needsUpdate = true;
    }
    this.debrisDirty = true;
  }

  public update(dt: number): void {
    // 0a. Update additive explosion flash cores
    for (let i = 0; i < this.explosionFlashes.length; i++) {
      const f = this.explosionFlashes[i];
      if (!f.active) continue;
      f.life += dt;
      if (f.life >= f.maxLife) {
        f.active = false;
        f.sprite.visible = false;
        f.mat.opacity = 0;
        continue;
      }
      const t = f.life / f.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const sc = f.startScale + (f.endScale - f.startScale) * easeOut;
      f.sprite.scale.set(sc, sc, 1);
      f.mat.color.copy(f.startColor).lerp(f.endColor, t);
      f.mat.opacity = Math.pow(1 - t, 1.45);
      f.mat.rotation += f.rotSpeed * dt;
    }

    // 0b. Update expanding shockwave rings
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        sw.active = false;
        sw.mesh.visible = false;
        sw.mat.opacity = 0;
        continue;
      }
      const t = sw.life / sw.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 2.5);
      const sc = sw.startScale + (sw.endScale - sw.startScale) * easeOut;
      sw.mesh.scale.set(sc, 1, sc);
      sw.mat.opacity = 0.82 * Math.pow(1 - t, 1.6);
    }

    // 1. Update dust / blast smoke / vent wisp puffs
    this.updatePuffPool(this.dustPuffs, dt);

    // 2. Update blood mist puffs
    this.updatePuffPool(this.bloodPuffs, dt);

    // 2b. Update layered billowing & swirling tactical smoke clouds
    const up = new THREE.Vector3(0, 1, 0);
    for (let c = 0; c < this.smokeClouds.length; c++) {
      const cloud = this.smokeClouds[c];
      if (!cloud.active) continue;
      cloud.age += dt;
      if (cloud.age >= cloud.duration) {
        cloud.active = false;
        cloud.ventTimer = 0;
        for (const pf of cloud.puffs) {
          pf.sprite.visible = false;
          pf.mat.opacity = 0;
        }
        continue;
      }

      // Emit continuous pressurized canister venting wisps during first 2.6s
      if (cloud.ventTimer > 0) {
        cloud.ventTimer = Math.max(0, cloud.ventTimer - dt);
        cloud.ventEmitAccum += dt;
        const emitInterval = 0.14;
        if (cloud.ventEmitAccum >= emitInterval) {
          cloud.ventEmitAccum -= emitInterval;
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.6 + Math.random() * 2.2;
          this.spawnDustPuff(
            cloud.center,
            up,
            Math.cos(ang) * spd + cloud.windDirX * 1.4,
            1.6 + Math.random() * 1.8,
            Math.sin(ang) * spd + cloud.windDirZ * 1.4,
            0xe0e5de,
            0.42,
            1.85 + Math.random() * 0.45,
            0.95 + Math.random() * 0.4,
            0.74,
            { drag: 2.6, riseAccel: 0.55 }
          );
        }
      }

      const remaining = cloud.duration - cloud.age;
      const windDrift = Math.min(1.0, cloud.age / cloud.duration) * 1.25;

      for (let i = 0; i < cloud.puffs.length; i++) {
        const pf = cloud.puffs[i];
        const localAge = Math.max(0, cloud.age - pf.bloomDelay);
        const bloom = Math.min(1, localAge / pf.bloomDur);
        const bloomEase = 1 - Math.pow(1 - bloom, 3);

        // Outer puffs start dissipating slightly earlier than the dense core
        const fadeWindow = pf.layer === 'outer' ? 2.6 : pf.layer === 'mid' ? 2.1 : 1.7;
        const fade = remaining < fadeWindow ? Math.max(0, remaining / fadeWindow) : 1;

        // Swirl offset around cloud center + subtle convection bob + gentle wind drift
        const swirlAng = cloud.age * pf.swirlSpeed;
        const cosS = Math.cos(swirlAng);
        const sinS = Math.sin(swirlAng);
        const rx = pf.offset.x * cosS - pf.offset.z * sinS;
        const rz = pf.offset.x * sinS + pf.offset.z * cosS;

        const phase = pf.driftPhase + cloud.age * pf.driftSpeed;
        const driftX = Math.cos(phase) * 0.28 * bloomEase + cloud.windDirX * windDrift;
        const driftY =
          Math.sin(phase * 0.85) * 0.2 * bloomEase +
          (pf.layer === 'outer' ? 0.35 * windDrift : 0.12 * windDrift);
        const driftZ = Math.sin(phase * 1.15) * 0.28 * bloomEase + cloud.windDirZ * windDrift;

        pf.sprite.position.set(
          cloud.center.x + rx * bloomEase + driftX,
          Math.max(0.42, cloud.center.y + pf.offset.y * bloomEase + driftY),
          cloud.center.z + rz * bloomEase + driftZ
        );

        const pulse = 1 + Math.sin(phase * 0.9) * 0.08;
        const sc = (0.38 + (pf.baseScale - 0.38) * bloomEase) * pulse * (0.86 + 0.14 * fade);
        pf.sprite.scale.set(sc, sc, 1);
        pf.mat.rotation += pf.rotSpeed * dt;
        pf.mat.opacity = pf.baseOpacity * bloomEase * fade;
      }
    }

    // 3. Update instanced debris / splinters / sparks / shrapnel / blood droplets
    let anyDebrisUpdated = this.debrisDirty;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const d = this.debris[i];
      if (!d.active) continue;
      anyDebrisUpdated = true;
      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        this.tmpMat4.makeScale(0, 0, 0);
        this.debrisInstanced.setMatrixAt(i, this.tmpMat4);
        continue;
      }

      d.vel.y -= d.gravity * dt;
      d.pos.addScaledVector(d.vel, dt);

      if (d.pos.y < 0.025) {
        if (d.bounces) {
          d.pos.y = 0.025;
          d.vel.y = -d.vel.y * (d.alignToVelocity ? 0.52 : 0.36);
          d.vel.x *= d.alignToVelocity ? 0.78 : 0.65;
          d.vel.z *= d.alignToVelocity ? 0.78 : 0.65;
          d.rotVel.multiplyScalar(0.6);
        } else {
          d.pos.y = 0.025;
          d.vel.set(0, 0, 0);
        }
      }

      const t = d.life / d.maxLife;
      const shrink = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1;

      if (d.alignToVelocity && d.vel.lengthSq() > 0.04) {
        this.tmpDir.copy(d.vel).normalize();
        this.tmpQuat.setFromUnitVectors(Z_AXIS, this.tmpDir);
        // Stretch streak slightly faster when moving fast
        const speedStretch = Math.min(2.2, 0.75 + d.vel.length() * 0.12);
        this.tmpScale.set(
          d.scale.x * Math.max(0.001, shrink),
          d.scale.y * Math.max(0.001, shrink),
          d.scale.z * speedStretch * Math.max(0.001, shrink)
        );
      } else {
        d.rot.x += d.rotVel.x * dt;
        d.rot.y += d.rotVel.y * dt;
        d.rot.z += d.rotVel.z * dt;
        this.tmpQuat.setFromEuler(d.rot);
        this.tmpScale.copy(d.scale).multiplyScalar(Math.max(0.001, shrink));
      }

      this.tmpMat4.compose(d.pos, this.tmpQuat, this.tmpScale);
      this.debrisInstanced.setMatrixAt(i, this.tmpMat4);
    }

    if (anyDebrisUpdated) {
      this.debrisInstanced.instanceMatrix.needsUpdate = true;
      this.debrisDirty = false;
    }
  }

  private updatePuffPool(pool: PuffParticle[], dt: number): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }

      const t = p.life / p.maxLife;
      const damp = Math.exp(-p.drag * dt);
      p.vel.x *= damp;
      p.vel.z *= damp;
      p.vel.y = p.vel.y * damp + p.riseAccel * dt;
      p.sprite.position.addScaledVector(p.vel, dt);

      // Keep puffs above ground
      if (p.sprite.position.y < 0.08) {
        p.sprite.position.y = 0.08;
      }

      // Fast ease-out expansion + crisp fade out
      const easeOut = 1 - Math.pow(1 - t, 2);
      const scale = p.startScale + (p.endScale - p.startScale) * easeOut;
      p.sprite.scale.set(scale, scale, 1);
      p.mat.rotation += p.rotSpeed * dt;
      if (p.hasColorFade) {
        p.mat.color.copy(p.startColor).lerp(p.endColor, Math.min(1, t * 1.45));
      }
      p.mat.opacity = p.baseOpacity * (1 - t * t);
    }
  }
}
