import * as THREE from 'three';
import type { CustomizableWeaponId, SkinId, WeaponId, WeaponSkinLoadout } from './types';
import { loadSetting, loadSettingSync, saveSetting } from './platform';

const STORAGE_KEY = 'tgr_weapon_skins_v1';

export interface SkinDefinition {
  id: SkinId;
  name: string;
  category: string;
  description: string;
  swatchColors: [string, string, string];
}

export interface CustomizableWeaponMeta {
  id: CustomizableWeaponId;
  name: string;
  category: string;
  group: 'PRIMÄRWAFFEN' | 'PISTOLEN' | 'NAHKAMPF';
}

export const CUSTOMIZABLE_WEAPONS: CustomizableWeaponMeta[] = [
  { id: 'ak_74m', name: 'AK-74M', category: 'Sturmgewehr', group: 'PRIMÄRWAFFEN' },
  { id: 'm4_karabiner', name: 'M4-Karabiner', category: 'Sturmgewehr', group: 'PRIMÄRWAFFEN' },
  { id: 'mp_kompakt', name: 'MP-Kompakt', category: 'MP', group: 'PRIMÄRWAFFEN' },
  { id: 'praezisionsgewehr', name: 'Präzisionsgewehr', category: 'Sniper', group: 'PRIMÄRWAFFEN' },
  { id: 'falke_70', name: 'Falke-70', category: 'Scharfschütze', group: 'PRIMÄRWAFFEN' },
  { id: 'p9_taktik', name: 'P9-Taktik', category: 'Pistole', group: 'PISTOLEN' },
  { id: 'wuestenadler', name: 'Wüstenadler', category: 'Pistole', group: 'PISTOLEN' },
  { id: 'kampfmesser', name: 'Kampfmesser', category: 'Nahkampf', group: 'NAHKAMPF' },
];

export const WEAPON_SKINS: SkinDefinition[] = [
  {
    id: 'standard',
    name: 'Standard',
    category: 'WERK',
    description: 'Originale Werkslackierung mit klassischem Stahl-, Holz- und Polymer-Finish.',
    swatchColors: ['#3b424c', '#7c4c26', '#22262b'],
  },
  {
    id: 'wald_tarn',
    name: 'Wald-Tarn',
    category: 'TARNMUSTER',
    description: 'Klassisches 4-Farben-Waldtarnmuster in Oliv, Tannengrün, Braun und Khaki.',
    swatchColors: ['#4a5e32', '#2b3d1e', '#573f27'],
  },
  {
    id: 'wuesten_tarn',
    name: 'Wüsten-Tarn',
    category: 'TARNMUSTER',
    description: 'Wüstentarnung in Sandfarben, Ocker und Schokobraun für trockene Einsatzgebiete.',
    swatchColors: ['#c8ae7a', '#9c7d4b', '#5a4129'],
  },
  {
    id: 'stadt_tarn',
    name: 'Stadt-Tarn',
    category: 'TARNMUSTER',
    description: 'Digitales Stadttarnmuster in Schiefergrau, Aschweiß und Anthrazit.',
    swatchColors: ['#6e7882', '#a8b2bc', '#2e343b'],
  },
  {
    id: 'taktik_oliv',
    name: 'Taktik-Oliv',
    category: 'LACKIERUNG',
    description: 'Matte Militär-Olivbeschichtung mit dezenter Gebrauchspatina.',
    swatchColors: ['#4d5b3a', '#39452a', '#242b1c'],
  },
  {
    id: 'nachtschwarz',
    name: 'Nachtschwarz',
    category: 'LACKIERUNG',
    description: 'Tiefmattes Tarn-Schwarz mit feiner taktischer Kohlefaser-Struktur.',
    swatchColors: ['#1b1e23', '#101216', '#2b3038'],
  },
  {
    id: 'chrom_silber',
    name: 'Chrom-Silber',
    category: 'METALLIC',
    description: 'Poliertes Chrom-Stahl-Finish mit gebürstetem Retro-Metallglanz.',
    swatchColors: ['#d7e0ea', '#9aa6b4', '#505964'],
  },
  {
    id: 'retro_gold',
    name: 'Retro-Gold',
    category: 'METALLIC',
    description: 'Klassische Vergoldung im 90er-Arcade-Stil mit warmem Metallschimmer.',
    swatchColors: ['#f0c648', '#c69320', '#6d4c0e'],
  },
  {
    id: 'gefechts_rot',
    name: 'Gefechts-Rot',
    category: 'LACKIERUNG',
    description: 'Karmesinrote Gefechtslackierung mit mattschwarzen Diagonalstreifen.',
    swatchColors: ['#b52020', '#6e1414', '#1d2024'],
  },
];

export const SKIN_BY_ID: Record<SkinId, SkinDefinition> = Object.fromEntries(
  WEAPON_SKINS.map((s) => [s.id, s])
) as Record<SkinId, SkinDefinition>;

export function isCustomizableWeapon(id: WeaponId): id is CustomizableWeaponId {
  return CUSTOMIZABLE_WEAPONS.some((w) => w.id === id);
}

export function createDefaultSkinLoadout(): WeaponSkinLoadout {
  return {
    p9_taktik: 'standard',
    wuestenadler: 'standard',
    mp_kompakt: 'standard',
    ak_74m: 'standard',
    m4_karabiner: 'standard',
    praezisionsgewehr: 'standard',
    falke_70: 'standard',
    kampfmesser: 'standard',
  };
}

function parseSkinLoadout(raw: string | null): WeaponSkinLoadout {
  const base = createDefaultSkinLoadout();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return base;
    for (const w of CUSTOMIZABLE_WEAPONS) {
      const candidate = parsed[w.id];
      if (typeof candidate === 'string' && candidate in SKIN_BY_ID) {
        base[w.id] = candidate as SkinId;
      }
    }
  } catch {
    // Ignore malformed JSON
  }
  return base;
}

export function loadSkinLoadoutSync(): WeaponSkinLoadout {
  return parseSkinLoadout(loadSettingSync(STORAGE_KEY));
}

export async function loadSkinLoadout(): Promise<WeaponSkinLoadout> {
  const raw = await loadSetting(STORAGE_KEY);
  return parseSkinLoadout(raw);
}

export async function saveSkinLoadout(loadout: WeaponSkinLoadout): Promise<void> {
  await saveSetting(STORAGE_KEY, JSON.stringify(loadout));
}

// ============================================================================
// PROCEDURAL NEAREST-FILTERED RETRO SKIN TEXTURES & MATERIALS
// ============================================================================

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeNearestSkinTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeat = 2
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  return tex;
}

/** Draws tiled organic retro pixel-camo blobs across a square canvas (seamless wrap). */
function drawCamoBlobs(
  ctx: CanvasRenderingContext2D,
  s: number,
  seed: number,
  baseColor: string,
  layers: Array<{ color: string; count: number; minR: number; maxR: number }>
): void {
  const rand = makeSeededRand(seed);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, s, s);

  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    for (let i = 0; i < layer.count; i++) {
      const cx = Math.floor(rand() * s);
      const cy = Math.floor(rand() * s);
      const rx = Math.floor(layer.minR + rand() * (layer.maxR - layer.minR));
      const ry = Math.floor(layer.minR + rand() * (layer.maxR - layer.minR));
      // Draw quantized 2px organic blob with wrap-around
      for (let dy = -ry; dy <= ry; dy += 2) {
        for (let dx = -rx; dx <= rx; dx += 2) {
          const nx = dx / Math.max(1, rx);
          const ny = dy / Math.max(1, ry);
          const wobble = Math.sin(dx * 0.45 + i) * 0.22 + Math.cos(dy * 0.55 - i) * 0.22;
          if (nx * nx + ny * ny <= 0.85 + wobble) {
            const px = ((cx + dx) % s + s) % s;
            const py = ((cy + dy) % s + s) % s;
            ctx.fillRect(px, py, 2, 2);
          }
        }
      }
    }
  }

  // Subtle retro pixel wear grain
  for (let i = 0; i < 160; i++) {
    const x = Math.floor(rand() * s);
    const y = Math.floor(rand() * s);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }
}

export interface SkinMaterialPair {
  primary: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
}

export class SkinMaterialLibrary {
  private pairs = new Map<SkinId, SkinMaterialPair>();
  private textures: THREE.CanvasTexture[] = [];

  constructor() {
    // 1. WALD-TARN (Woodland Camo)
    const texWald = makeNearestSkinTex(64, (ctx, s) => {
      drawCamoBlobs(ctx, s, 1001, '#4c6033', [
        { color: '#293a1d', count: 14, minR: 6, maxR: 13 },
        { color: '#583f26', count: 12, minR: 5, maxR: 11 },
        { color: '#83784e', count: 9, minR: 4, maxR: 8 },
        { color: '#1b2414', count: 8, minR: 3, maxR: 6 },
      ]);
    }, 2);
    const texWaldSec = makeNearestSkinTex(64, (ctx, s) => {
      drawCamoBlobs(ctx, s, 1002, '#354325', [
        { color: '#212c17', count: 10, minR: 5, maxR: 10 },
        { color: '#46331f', count: 8, minR: 4, maxR: 8 },
      ]);
    }, 2);
    this.textures.push(texWald, texWaldSec);
    this.pairs.set('wald_tarn', {
      primary: new THREE.MeshStandardMaterial({ map: texWald, roughness: 0.78, metalness: 0.12 }),
      secondary: new THREE.MeshStandardMaterial({ map: texWaldSec, roughness: 0.84, metalness: 0.08 }),
    });

    // 2. WÜSTEN-TARN (Desert Camo)
    const texWueste = makeNearestSkinTex(64, (ctx, s) => {
      drawCamoBlobs(ctx, s, 2002, '#cbb382', [
        { color: '#a58450', count: 14, minR: 6, maxR: 13 },
        { color: '#e0cca2', count: 10, minR: 4, maxR: 9 },
        { color: '#61462c', count: 11, minR: 4, maxR: 8 },
      ]);
      // Classic desert chocolate-chip dark+light pixel flecks
      const rand = makeSeededRand(2099);
      for (let i = 0; i < 24; i++) {
        const x = Math.floor(rand() * (s - 4));
        const y = Math.floor(rand() * (s - 4));
        ctx.fillStyle = '#332417';
        ctx.fillRect(x, y, 2, 2);
        ctx.fillStyle = '#f0e2c2';
        ctx.fillRect(x + 2, y, 2, 2);
      }
    }, 2);
    const texWuesteSec = makeNearestSkinTex(64, (ctx, s) => {
      drawCamoBlobs(ctx, s, 2003, '#9a8055', [
        { color: '#785f3b', count: 10, minR: 5, maxR: 10 },
        { color: '#b49a6c', count: 8, minR: 4, maxR: 8 },
      ]);
    }, 2);
    this.textures.push(texWueste, texWuesteSec);
    this.pairs.set('wuesten_tarn', {
      primary: new THREE.MeshStandardMaterial({ map: texWueste, roughness: 0.80, metalness: 0.10 }),
      secondary: new THREE.MeshStandardMaterial({ map: texWuesteSec, roughness: 0.86, metalness: 0.06 }),
    });

    // 3. STADT-TARN (Urban Digital Grey Camo)
    const texStadt = makeNearestSkinTex(64, (ctx, s) => {
      const rand = makeSeededRand(3003);
      ctx.fillStyle = '#68727c';
      ctx.fillRect(0, 0, s, s);
      const palette = ['#2d333a', '#49525c', '#9ca6b0', '#c2cbd4', '#39414a'];
      // Crisp 4px digital blocks
      for (let i = 0; i < 85; i++) {
        ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
        const gx = Math.floor(rand() * 16) * 4;
        const gy = Math.floor(rand() * 16) * 4;
        const gw = (1 + Math.floor(rand() * 3)) * 4;
        const gh = (1 + Math.floor(rand() * 2)) * 4;
        ctx.fillRect(gx, gy, gw, gh);
        if (gx + gw > s) ctx.fillRect(gx - s, gy, gw, gh);
        if (gy + gh > s) ctx.fillRect(gx, gy - s, gw, gh);
      }
      // Micro 2px digital scatter pixels
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
        ctx.fillRect(Math.floor(rand() * 32) * 2, Math.floor(rand() * 32) * 2, 2, 2);
      }
    }, 2);
    const texStadtSec = makeNearestSkinTex(64, (ctx, s) => {
      const rand = makeSeededRand(3004);
      ctx.fillStyle = '#383f47';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 45; i++) {
        ctx.fillStyle = rand() > 0.5 ? '#262b30' : '#4f5862';
        ctx.fillRect(Math.floor(rand() * 16) * 4, Math.floor(rand() * 16) * 4, 8, 4);
      }
    }, 2);
    this.textures.push(texStadt, texStadtSec);
    this.pairs.set('stadt_tarn', {
      primary: new THREE.MeshStandardMaterial({ map: texStadt, roughness: 0.72, metalness: 0.18 }),
      secondary: new THREE.MeshStandardMaterial({ map: texStadtSec, roughness: 0.80, metalness: 0.14 }),
    });

    // 4. TAKTIK-OLIV (Matte Olive Drab)
    const texOliv = makeNearestSkinTex(64, (ctx, s) => {
      const rand = makeSeededRand(4004);
      ctx.fillStyle = '#4c5b39';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        const d = ((y * 11) % 10) - 5;
        ctx.fillStyle = `rgb(${76 + d},${91 + d},${57 + d})`;
        ctx.fillRect(0, y, s, 2);
      }
      // Subtle matte wear scratches & military stencil hash
      for (let i = 0; i < 140; i++) {
        const x = Math.floor(rand() * s);
        const y = Math.floor(rand() * s);
        ctx.fillStyle = rand() > 0.55 ? 'rgba(190,205,155,0.10)' : 'rgba(18,24,12,0.16)';
        ctx.fillRect(x, y, 4, 2);
      }
    }, 2);
    this.textures.push(texOliv);
    this.pairs.set('taktik_oliv', {
      primary: new THREE.MeshStandardMaterial({ map: texOliv, roughness: 0.78, metalness: 0.14 }),
      secondary: new THREE.MeshStandardMaterial({ color: 0x2b3322, roughness: 0.84, metalness: 0.12 }),
    });

    // 5. NACHTSCHWARZ (Stealth Matte Black)
    const texNacht = makeNearestSkinTex(64, (ctx, s) => {
      const rand = makeSeededRand(5005);
      ctx.fillStyle = '#15181c';
      ctx.fillRect(0, 0, s, s);
      // Subtle crisp tactical weave
      for (let y = 0; y < s; y += 4) {
        for (let x = 0; x < s; x += 4) {
          ctx.fillStyle = (x + y) % 8 === 0 ? '#1e2228' : '#111317';
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(120,135,150,0.06)' : 'rgba(0,0,0,0.25)';
        ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 4, 1);
      }
    }, 3);
    this.textures.push(texNacht);
    this.pairs.set('nachtschwarz', {
      primary: new THREE.MeshStandardMaterial({ map: texNacht, roughness: 0.86, metalness: 0.22 }),
      secondary: new THREE.MeshStandardMaterial({ color: 0x0e1013, roughness: 0.90, metalness: 0.15 }),
    });

    // 6. CHROM-SILBER (Metallic Silver/Chrome)
    const texChrom = makeNearestSkinTex(64, (ctx, s) => {
      ctx.fillStyle = '#d4dee8';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        const band = Math.round(Math.sin(y * 0.22) * 24 + ((y * 19) % 14));
        const v = Math.max(175, Math.min(252, 218 + band));
        ctx.fillStyle = `rgb(${v - 4},${v},${Math.min(255, v + 6)})`;
        ctx.fillRect(0, y, s, 2);
      }
      // Specular glint streaks
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(0, 12, s, 4);
      ctx.fillRect(0, 42, s, 2);
    }, 2);
    this.textures.push(texChrom);
    this.pairs.set('chrom_silber', {
      primary: new THREE.MeshStandardMaterial({
        map: texChrom,
        roughness: 0.24,
        metalness: 0.45,
        emissive: new THREE.Color(0x222a33),
        emissiveIntensity: 0.45,
      }),
      secondary: new THREE.MeshStandardMaterial({ color: 0x48515c, roughness: 0.38, metalness: 0.45 }),
    });

    // 7. RETRO-GOLD (Classic Gold Finish)
    const texGold = makeNearestSkinTex(64, (ctx, s) => {
      ctx.fillStyle = '#efc43e';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        const band = Math.round(Math.sin(y * 0.25) * 22 + ((y * 13) % 12));
        const r = Math.max(198, Math.min(255, 242 + band));
        const g = Math.max(150, Math.min(236, 198 + Math.round(band * 0.85)));
        const b = Math.max(36, Math.min(125, 62 + Math.round(band * 0.4)));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(0, y, s, 2);
      }
      ctx.fillStyle = 'rgba(255,252,205,0.58)';
      ctx.fillRect(0, 14, s, 4);
      ctx.fillRect(0, 46, s, 2);
    }, 2);
    this.textures.push(texGold);
    this.pairs.set('retro_gold', {
      primary: new THREE.MeshStandardMaterial({
        map: texGold,
        roughness: 0.26,
        metalness: 0.46,
        emissive: new THREE.Color(0x3a2906),
        emissiveIntensity: 0.55,
      }),
      secondary: new THREE.MeshStandardMaterial({ color: 0x2c2216, roughness: 0.52, metalness: 0.30 }),
    });

    // 8. GEFECHTS-ROT (Crimson/Black Tactical Finish)
    const texRot = makeNearestSkinTex(64, (ctx, s) => {
      ctx.fillStyle = '#9e1c1c';
      ctx.fillRect(0, 0, s, s);
      // Crisp diagonal tactical charcoal stripes (tileable)
      ctx.fillStyle = '#1b1d21';
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const d = (x + y) % 32;
          if (d < 10) {
            ctx.fillRect(x, y, 2, 2);
          } else if (d >= 10 && d < 12) {
            ctx.fillStyle = '#d9382c';
            ctx.fillRect(x, y, 2, 2);
            ctx.fillStyle = '#1b1d21';
          }
        }
      }
      // Subtle weathered pixel flecks
      const rand = makeSeededRand(8008);
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,140,120,0.12)' : 'rgba(0,0,0,0.2)';
        ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
      }
    }, 2);
    this.textures.push(texRot);
    this.pairs.set('gefechts_rot', {
      primary: new THREE.MeshStandardMaterial({ map: texRot, roughness: 0.46, metalness: 0.36 }),
      secondary: new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.70, metalness: 0.25 }),
    });
  }

  public getPair(skinId: SkinId): SkinMaterialPair | null {
    return this.pairs.get(skinId) ?? null;
  }

  public getAllTextures(): THREE.CanvasTexture[] {
    return this.textures;
  }

  public getAllMaterials(): THREE.Material[] {
    const out: THREE.Material[] = [];
    for (const pair of this.pairs.values()) {
      out.push(pair.primary, pair.secondary);
    }
    return out;
  }
}

export function applySkinToWeaponGroup(
  group: THREE.Object3D,
  skinId: SkinId,
  lib: SkinMaterialLibrary
): void {
  const pair = skinId === 'standard' ? null : lib.getPair(skinId);
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const zone = mesh.userData.skinZone as 'primary' | 'secondary' | undefined;
    if (!zone) return;
    const defMat = mesh.userData.defaultMaterial as THREE.Material | undefined;
    if (!pair) {
      if (defMat) mesh.material = defMat;
    } else {
      mesh.material = zone === 'primary' ? pair.primary : pair.secondary;
    }
  });
}
