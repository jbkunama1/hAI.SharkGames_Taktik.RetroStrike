import * as THREE from 'three';
import { loadSetting, loadSettingSync, saveSetting } from './platform';
import type { AABB, MapId, WeatherMode } from './types';
import type { GameMapData } from './map';

const WEATHER_STORAGE_KEY = 'taktik_gefecht_weather_mode';

export type WeatherAudioKind = 'none' | 'desert_wind' | 'drizzle' | 'coastal_rain';

export interface MapWeatherProfile {
  label: string;
  fogColor: number;
  fogNearBase: number;
  fogFarBase: number;
  fogNearPulse: number;
  fogFarPulse: number;
  fogCycleSec: number;
  sunScale: number;
  hemiScale: number;
  rainCount: number;
  rainSpeed: number;
  rainLength: number;
  rainColor: number;
  rainOpacity: number;
  rainCycleMin: number;
  rainCycleSec: number;
  dustCount: number;
  dustColor: number;
  dustOpacity: number;
  dustSize: number;
  mistCount: number;
  mistColor: number;
  mistOpacity: number;
  mistSize: number;
  splashCount: number;
  splashColor: number;
  splashOpacity: number;
  windX: number;
  windY: number;
  windZ: number;
  audioKind: WeatherAudioKind;
  audioIntensity: number;
}

export const WEATHER_PROFILES: Record<MapId, MapWeatherProfile> = {
  rs_wueste: {
    label: 'Wüstendunst',
    fogColor: 0xe3c798,
    fogNearBase: 34,
    fogFarBase: 118,
    fogNearPulse: 4.0,
    fogFarPulse: 10.0,
    fogCycleSec: 22,
    sunScale: 0.98,
    hemiScale: 1.03,
    rainCount: 0,
    rainSpeed: 12,
    rainLength: 0.4,
    rainColor: 0xd0dce4,
    rainOpacity: 0.0,
    rainCycleMin: 1,
    rainCycleSec: 30,
    dustCount: 165,
    dustColor: 0xf2d9a8,
    dustOpacity: 0.42,
    dustSize: 0.24,
    mistCount: 16,
    mistColor: 0xe8cfa0,
    mistOpacity: 0.11,
    mistSize: 15.0,
    splashCount: 0,
    splashColor: 0xd0e4f2,
    splashOpacity: 0.0,
    windX: 2.6,
    windY: -0.16,
    windZ: 1.15,
    audioKind: 'desert_wind',
    audioIntensity: 0.24,
  },
  rs_altstadt: {
    label: 'Nebel & Nieselregen',
    fogColor: 0xbac5cc,
    fogNearBase: 28,
    fogFarBase: 106,
    fogNearPulse: 4.5,
    fogFarPulse: 12.0,
    fogCycleSec: 26,
    sunScale: 0.91,
    hemiScale: 1.07,
    rainCount: 260,
    rainSpeed: 13.5,
    rainLength: 0.42,
    rainColor: 0xc8d8e4,
    rainOpacity: 0.23,
    rainCycleMin: 0.55,
    rainCycleSec: 34,
    dustCount: 44,
    dustColor: 0xdce4ea,
    dustOpacity: 0.22,
    dustSize: 0.30,
    mistCount: 22,
    mistColor: 0xc8d4dc,
    mistOpacity: 0.14,
    mistSize: 16.5,
    splashCount: 20,
    splashColor: 0xcce0ee,
    splashOpacity: 0.26,
    windX: 1.25,
    windY: -0.08,
    windZ: 0.72,
    audioKind: 'drizzle',
    audioIntensity: 0.44,
  },
  rs_hafen: {
    label: 'Küstenregen & Meeresnebel',
    fogColor: 0xa6bccb,
    fogNearBase: 26,
    fogFarBase: 100,
    fogNearPulse: 4.0,
    fogFarPulse: 11.0,
    fogCycleSec: 20,
    sunScale: 0.87,
    hemiScale: 1.10,
    rainCount: 460,
    rainSpeed: 17.5,
    rainLength: 0.62,
    rainColor: 0xd0e4f2,
    rainOpacity: 0.31,
    rainCycleMin: 0.72,
    rainCycleSec: 28,
    dustCount: 54,
    dustColor: 0xd2e4f0,
    dustOpacity: 0.24,
    dustSize: 0.30,
    mistCount: 26,
    mistColor: 0xb8cedc,
    mistOpacity: 0.16,
    mistSize: 17.5,
    splashCount: 44,
    splashColor: 0xd8ecfa,
    splashOpacity: 0.34,
    windX: 2.85,
    windY: -0.1,
    windZ: -1.4,
    audioKind: 'coastal_rain',
    audioIntensity: 0.72,
  },
};

export function isWeatherMode(val: unknown): val is WeatherMode {
  return val === 'dynamisch' || val === 'aus';
}

export function loadWeatherModeSync(): WeatherMode {
  const raw = loadSettingSync(WEATHER_STORAGE_KEY);
  return isWeatherMode(raw) ? raw : 'dynamisch';
}

export async function loadWeatherMode(): Promise<WeatherMode> {
  const raw = await loadSetting(WEATHER_STORAGE_KEY);
  return isWeatherMode(raw) ? raw : 'dynamisch';
}

export async function saveWeatherMode(mode: WeatherMode): Promise<void> {
  await saveSetting(WEATHER_STORAGE_KEY, mode);
}

export function getWeatherDisplayLabel(mapId: MapId, mode: WeatherMode): string {
  if (mode === 'aus') return 'Klar';
  return WEATHER_PROFILES[mapId].label;
}

const MAX_RAIN = 460;
const MAX_DUST = 170;
const MAX_MIST = 28;
const MAX_SPLASH = 44;

const RAIN_BOX_XZ = 36;
const RAIN_BOX_Y = 18;
const DUST_BOX_XZ = 34;
const DUST_BOX_Y = 10;

interface SplashState {
  x: number;
  y: number;
  z: number;
  age: number;
  duration: number;
  maxScale: number;
}

interface MistAnchor {
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  driftRadius: number;
}

function createSoftParticleTexture(size: number, pixelStep: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  for (let y = 0; y < size; y += pixelStep) {
    for (let x = 0; x < size; x += pixelStep) {
      const dx = (x + pixelStep * 0.5 - half) / half;
      const dy = (y + pixelStep * 0.5 - half) / half;
      const d = Math.hypot(dx, dy);
      if (d >= 1) continue;
      // Soft radial falloff with slight retro stepping
      const falloff = Math.pow(1 - d, 1.85);
      const a = Math.min(1, falloff);
      ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
      ctx.fillRect(x, y, pixelStep, pixelStep);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function wrapDelta(v: number, span: number): number {
  const half = span * 0.5;
  let r = (v + half) % span;
  if (r < 0) r += span;
  return r - half;
}

export interface WeatherAudioState {
  kind: WeatherAudioKind;
  intensity: number;
  sheltered: boolean;
}

/**
 * Lightweight, competitive-clarity dynamic weather system for all 3 maps:
 * - Wüstenstadt: warm shifting dust haze + sparse wind-blown desert dust motes
 * - Altstadt-Hof: soft atmospheric mist/fog + gentle cycling drizzle
 * - Hafen: light coastal rain streaks + ground splash rings + gentle sea mist
 */
export class WeatherSystem {
  public readonly group: THREE.Group;

  private mode: WeatherMode = 'dynamisch';
  private mapId: MapId = 'rs_wueste';
  private profile: MapWeatherProfile = WEATHER_PROFILES.rs_wueste;
  private roofBoxes: AABB[] = [];
  private mapBounds = { minX: -48, maxX: 48, minZ: -50, maxZ: 50 };
  private elapsed = 0;

  // Rain streaks (single LineSegments draw call)
  private rainLines: THREE.LineSegments;
  private rainMat: THREE.LineBasicMaterial;
  private rainPositions: Float32Array;
  private rainOffsets: Float32Array; // [ox, oy, oz, speedMult] per drop

  // Wind-blown dust / sea-spray motes (single Points draw call)
  private dustPoints: THREE.Points;
  private dustMat: THREE.PointsMaterial;
  private dustPositions: Float32Array;
  private dustOffsets: Float32Array; // [ox, oy, oz, phase] per mote
  private dustTex: THREE.CanvasTexture;

  // Drifting low atmospheric mist / haze wisps (single Points draw call)
  private mistPoints: THREE.Points;
  private mistMat: THREE.PointsMaterial;
  private mistPositions: Float32Array;
  private mistAnchors: MistAnchor[] = [];
  private mistTex: THREE.CanvasTexture;

  // Ground rain splashes (single InstancedMesh draw call)
  private splashMesh: THREE.InstancedMesh;
  private splashMat: THREE.MeshBasicMaterial;
  private splashes: SplashState[] = [];
  private dummyObj = new THREE.Object3D();

  // Reusable color helpers (zero per-frame allocations)
  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = 'DynamicWeatherSystem';

    // 1. Rain streaks geometry
    this.rainPositions = new Float32Array(MAX_RAIN * 2 * 3);
    this.rainOffsets = new Float32Array(MAX_RAIN * 4);
    for (let i = 0; i < MAX_RAIN; i++) {
      this.rainOffsets[i * 4 + 0] = (Math.random() - 0.5) * RAIN_BOX_XZ;
      this.rainOffsets[i * 4 + 1] = Math.random() * RAIN_BOX_Y;
      this.rainOffsets[i * 4 + 2] = (Math.random() - 0.5) * RAIN_BOX_XZ;
      this.rainOffsets[i * 4 + 3] = 0.85 + Math.random() * 0.35;
    }
    const rainGeo = new THREE.BufferGeometry();
    const rainAttr = new THREE.BufferAttribute(this.rainPositions, 3);
    rainAttr.setUsage(THREE.DynamicDrawUsage);
    rainGeo.setAttribute('position', rainAttr);
    rainGeo.setDrawRange(0, 0);

    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xd0e4f2,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      fog: true,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.renderOrder = 4;
    this.group.add(this.rainLines);

    // 2. Dust / sea-spray motes
    this.dustTex = createSoftParticleTexture(32, 2);
    this.dustPositions = new Float32Array(MAX_DUST * 3);
    this.dustOffsets = new Float32Array(MAX_DUST * 4);
    for (let i = 0; i < MAX_DUST; i++) {
      this.dustOffsets[i * 4 + 0] = (Math.random() - 0.5) * DUST_BOX_XZ;
      this.dustOffsets[i * 4 + 1] = 0.4 + Math.random() * DUST_BOX_Y;
      this.dustOffsets[i * 4 + 2] = (Math.random() - 0.5) * DUST_BOX_XZ;
      this.dustOffsets[i * 4 + 3] = Math.random() * Math.PI * 2;
    }
    const dustGeo = new THREE.BufferGeometry();
    const dustAttr = new THREE.BufferAttribute(this.dustPositions, 3);
    dustAttr.setUsage(THREE.DynamicDrawUsage);
    dustGeo.setAttribute('position', dustAttr);
    dustGeo.setDrawRange(0, 0);

    this.dustMat = new THREE.PointsMaterial({
      color: 0xf2d9a8,
      map: this.dustTex,
      size: 0.24,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      fog: true,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 3;
    this.group.add(this.dustPoints);

    // 3. Soft drifting mist / haze wisps
    this.mistTex = createSoftParticleTexture(64, 2);
    this.mistPositions = new Float32Array(MAX_MIST * 3);
    for (let i = 0; i < MAX_MIST; i++) {
      const angle = (i / MAX_MIST) * Math.PI * 2 + (i % 3) * 0.4;
      const dist = 10 + ((i * 19.3) % 34);
      this.mistAnchors.push({
        baseX: Math.cos(angle) * dist,
        baseY: 2.2 + ((i * 1.37) % 3.4),
        baseZ: Math.sin(angle) * dist,
        phase: i * 1.13,
        speed: 0.14 + (i % 5) * 0.03,
        driftRadius: 4.5 + (i % 4) * 1.8,
      });
    }
    const mistGeo = new THREE.BufferGeometry();
    const mistAttr = new THREE.BufferAttribute(this.mistPositions, 3);
    mistAttr.setUsage(THREE.DynamicDrawUsage);
    mistGeo.setAttribute('position', mistAttr);
    mistGeo.setDrawRange(0, 0);

    this.mistMat = new THREE.PointsMaterial({
      color: 0xe8cfa0,
      map: this.mistTex,
      size: 16.0,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      fog: true,
    });
    this.mistPoints = new THREE.Points(mistGeo, this.mistMat);
    this.mistPoints.frustumCulled = false;
    this.mistPoints.renderOrder = 2;
    this.group.add(this.mistPoints);

    // 4. Ground rain splash rings
    const splashGeo = new THREE.RingGeometry(0.055, 0.115, 8);
    splashGeo.rotateX(-Math.PI / 2);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xd8ecfa,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, this.splashMat, MAX_SPLASH);
    this.splashMesh.frustumCulled = false;
    this.splashMesh.renderOrder = 3;
    for (let i = 0; i < MAX_SPLASH; i++) {
      this.splashes.push({
        x: 0,
        y: -100,
        z: 0,
        age: Math.random() * 0.35,
        duration: 0.24 + Math.random() * 0.18,
        maxScale: 0.9 + Math.random() * 0.85,
      });
      this.dummyObj.position.set(0, -100, 0);
      this.dummyObj.scale.set(0.001, 0.001, 0.001);
      this.dummyObj.updateMatrix();
      this.splashMesh.setMatrixAt(i, this.dummyObj.matrix);
    }
    this.splashMesh.instanceMatrix.needsUpdate = true;
    this.splashMesh.count = 0;
    this.group.add(this.splashMesh);

    scene.add(this.group);
  }

  public getTextures(): THREE.Texture[] {
    return [this.dustTex, this.mistTex];
  }

  public setMode(mode: WeatherMode): void {
    this.mode = mode;
    this.syncProfileDrawCounts();
  }

  public getMode(): WeatherMode {
    return this.mode;
  }

  public getDisplayLabel(): string {
    return getWeatherDisplayLabel(this.mapId, this.mode);
  }

  public configureForMap(map: GameMapData): void {
    this.mapId = map.id;
    this.profile = WEATHER_PROFILES[map.id];
    this.mapBounds = {
      minX: map.bounds.minX + 4,
      maxX: map.bounds.maxX - 4,
      minZ: map.bounds.minZ + 4,
      maxZ: map.bounds.maxZ - 4,
    };

    // Pre-filter overhead roofs/ceilings from map colliders so rain skips indoor rooms
    this.roofBoxes = map.colliders.filter((c) => c.minY >= 2.8 && (c.maxX - c.minX) >= 3 && (c.maxZ - c.minZ) >= 3);

    this.rainMat.color.setHex(this.profile.rainColor);
    this.rainMat.opacity = this.profile.rainOpacity;

    this.dustMat.color.setHex(this.profile.dustColor);
    this.dustMat.opacity = this.profile.dustOpacity;
    this.dustMat.size = this.profile.dustSize;

    this.mistMat.color.setHex(this.profile.mistColor);
    this.mistMat.opacity = this.profile.mistOpacity;
    this.mistMat.size = this.profile.mistSize;

    this.splashMat.color.setHex(this.profile.splashColor);
    this.splashMat.opacity = this.profile.splashOpacity;

    this.syncProfileDrawCounts();
  }

  private syncProfileDrawCounts(): void {
    const active = this.mode === 'dynamisch';
    this.group.visible = active;
    if (!active) {
      this.rainLines.geometry.setDrawRange(0, 0);
      this.dustPoints.geometry.setDrawRange(0, 0);
      this.mistPoints.geometry.setDrawRange(0, 0);
      this.splashMesh.count = 0;
      return;
    }

    this.rainLines.geometry.setDrawRange(0, Math.min(MAX_RAIN, this.profile.rainCount) * 2);
    this.dustPoints.geometry.setDrawRange(0, Math.min(MAX_DUST, this.profile.dustCount));
    this.mistPoints.geometry.setDrawRange(0, Math.min(MAX_MIST, this.profile.mistCount));
    this.splashMesh.count = Math.min(MAX_SPLASH, this.profile.splashCount);
  }

  private isUnderRoof(x: number, y: number, z: number): boolean {
    for (let i = 0; i < this.roofBoxes.length; i++) {
      const r = this.roofBoxes[i];
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ && y < r.maxY) {
        return true;
      }
    }
    return false;
  }

  /**
   * Advances dynamic weather particles, fog breathing, and returns the current
   * weather audio state for SoundManager.
   */
  public update(
    dt: number,
    cameraPos: THREE.Vector3,
    fog: THREE.Fog,
    map: GameMapData,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight
  ): WeatherAudioState {
    if (this.mode === 'aus') {
      // Restore crisp clear baseline map atmosphere
      fog.color.setHex(map.fogColor);
      fog.near = map.fogNear;
      fog.far = map.fogFar;
      sunLight.intensity = map.sunIntensity;
      hemiLight.intensity = map.hemiIntensity;
      return { kind: 'none', intensity: 0, sheltered: false };
    }

    this.elapsed += dt;
    const p = this.profile;

    // 1. Subtle dynamic fog & lighting breathing (keeps 3-lane sightlines crystal clear)
    const fogWave = Math.sin((this.elapsed / p.fogCycleSec) * Math.PI * 2);
    const fogWave2 = Math.cos((this.elapsed / (p.fogCycleSec * 1.63)) * Math.PI * 2);
    const fogMix = 0.5 + 0.5 * (fogWave * 0.7 + fogWave2 * 0.3);

    this.tmpColorA.setHex(map.fogColor);
    this.tmpColorB.setHex(p.fogColor);
    fog.color.copy(this.tmpColorA).lerp(this.tmpColorB, 0.65 + 0.25 * fogMix);
    fog.near = p.fogNearBase + fogWave * p.fogNearPulse;
    fog.far = p.fogFarBase + fogWave * p.fogFarPulse;

    sunLight.intensity = map.sunIntensity * p.sunScale;
    hemiLight.intensity = map.hemiIntensity * p.hemiScale;

    // Dynamic rain intensity cycle (e.g., Altstadt light drizzle ebbs & flows)
    const rainCycle =
      p.rainCount > 0
        ? p.rainCycleMin + (1 - p.rainCycleMin) * (0.5 + 0.5 * Math.sin((this.elapsed / p.rainCycleSec) * Math.PI * 2))
        : 0;

    // 2. Update falling rain streaks (camera-centered wrap box, roof-aware, crosshair-clear)
    const activeRain = Math.min(MAX_RAIN, Math.round(p.rainCount * rainCycle));
    this.rainLines.geometry.setDrawRange(0, activeRain * 2);
    if (activeRain > 0) {
      this.rainMat.opacity = p.rainOpacity * (0.78 + 0.22 * rainCycle);
      const cx = cameraPos.x;
      const cy = Math.max(1.5, cameraPos.y);
      const cz = cameraPos.z;
      const halfY = RAIN_BOX_Y * 0.5;
      const windLenScale = p.rainLength / p.rainSpeed;

      for (let i = 0; i < activeRain; i++) {
        const oi = i * 4;
        const speedMult = this.rainOffsets[oi + 3];
        const vy = p.rainSpeed * speedMult;

        let ox = this.rainOffsets[oi + 0] + p.windX * dt * speedMult;
        let oy = this.rainOffsets[oi + 1] - vy * dt;
        let oz = this.rainOffsets[oi + 2] + p.windZ * dt * speedMult;

        // Wrap around camera
        ox = wrapDelta(ox, RAIN_BOX_XZ);
        oz = wrapDelta(oz, RAIN_BOX_XZ);
        if (oy < -2.0) oy += RAIN_BOX_Y;
        if (oy > RAIN_BOX_Y - 2.0) oy -= RAIN_BOX_Y;

        this.rainOffsets[oi + 0] = ox;
        this.rainOffsets[oi + 1] = oy;
        this.rainOffsets[oi + 2] = oz;

        const wx = cx + ox;
        const wy = cy - 2.5 + oy - (halfY - 7.5);
        const wz = cz + oz;

        // Keep immediate crosshair/viewmodel zone (1.85m radius) and indoor roofs clean
        const distSq = ox * ox + oz * oz;
        const vi = i * 6;
        if (distSq < 3.42 || wy < 0.08 || this.isUnderRoof(wx, wy, wz)) {
          this.rainPositions[vi + 0] = 0;
          this.rainPositions[vi + 1] = -200;
          this.rainPositions[vi + 2] = 0;
          this.rainPositions[vi + 3] = 0;
          this.rainPositions[vi + 4] = -200;
          this.rainPositions[vi + 5] = 0;
        } else {
          const dx = p.windX * windLenScale;
          const dz = p.windZ * windLenScale;
          this.rainPositions[vi + 0] = wx;
          this.rainPositions[vi + 1] = wy;
          this.rainPositions[vi + 2] = wz;
          this.rainPositions[vi + 3] = wx - dx;
          this.rainPositions[vi + 4] = wy + p.rainLength;
          this.rainPositions[vi + 5] = wz - dz;
        }
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 3. Update wind-blown dust / sea-spray motes
    const activeDust = Math.min(MAX_DUST, p.dustCount);
    if (activeDust > 0) {
      const cx = cameraPos.x;
      const cy = Math.max(1.2, cameraPos.y);
      const cz = cameraPos.z;

      for (let i = 0; i < activeDust; i++) {
        const oi = i * 4;
        const phase = this.dustOffsets[oi + 3];
        const swirl = Math.sin(this.elapsed * 0.9 + phase) * 0.45;

        let ox = this.dustOffsets[oi + 0] + (p.windX + swirl) * dt;
        let oy = this.dustOffsets[oi + 1] + (p.windY + Math.cos(this.elapsed * 0.7 + phase) * 0.22) * dt;
        let oz = this.dustOffsets[oi + 2] + (p.windZ + Math.cos(this.elapsed * 0.8 + phase) * 0.35) * dt;

        ox = wrapDelta(ox, DUST_BOX_XZ);
        oz = wrapDelta(oz, DUST_BOX_XZ);
        if (oy < 0.25) oy += DUST_BOX_Y;
        if (oy > DUST_BOX_Y + 0.25) oy -= DUST_BOX_Y;

        this.dustOffsets[oi + 0] = ox;
        this.dustOffsets[oi + 1] = oy;
        this.dustOffsets[oi + 2] = oz;

        const vi = i * 3;
        if (ox * ox + oz * oz < 2.6) {
          this.dustPositions[vi + 0] = 0;
          this.dustPositions[vi + 1] = -200;
          this.dustPositions[vi + 2] = 0;
        } else {
          this.dustPositions[vi + 0] = cx + ox;
          this.dustPositions[vi + 1] = Math.max(0.25, Math.min(cy + 6.5, oy));
          this.dustPositions[vi + 2] = cz + oz;
        }
      }
      (this.dustPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 4. Update drifting atmospheric mist / haze wisps
    const activeMist = Math.min(MAX_MIST, p.mistCount);
    if (activeMist > 0) {
      this.mistMat.opacity = p.mistOpacity * (0.82 + 0.28 * fogMix);
      for (let i = 0; i < activeMist; i++) {
        const a = this.mistAnchors[i];
        const t = this.elapsed * a.speed + a.phase;
        const wx = THREE.MathUtils.clamp(
          a.baseX + Math.sin(t) * a.driftRadius,
          this.mapBounds.minX,
          this.mapBounds.maxX
        );
        const wz = THREE.MathUtils.clamp(
          a.baseZ + Math.cos(t * 0.82) * a.driftRadius,
          this.mapBounds.minZ,
          this.mapBounds.maxZ
        );
        const wy = a.baseY + Math.sin(t * 0.65) * 0.45;

        // Keep mist wisps from sitting right on top of the player camera
        const dx = wx - cameraPos.x;
        const dz = wz - cameraPos.z;
        const vi = i * 3;
        if (dx * dx + dz * dz < 42) {
          this.mistPositions[vi + 0] = 0;
          this.mistPositions[vi + 1] = -200;
          this.mistPositions[vi + 2] = 0;
        } else {
          this.mistPositions[vi + 0] = wx;
          this.mistPositions[vi + 1] = wy;
          this.mistPositions[vi + 2] = wz;
        }
      }
      (this.mistPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 5. Update ground rain splash rings (Hafen & Altstadt)
    const activeSplash = Math.min(MAX_SPLASH, Math.round(p.splashCount * rainCycle));
    this.splashMesh.count = activeSplash;
    if (activeSplash > 0) {
      for (let i = 0; i < activeSplash; i++) {
        const s = this.splashes[i];
        s.age += dt;
        if (s.age >= s.duration) {
          s.age = 0;
          s.duration = 0.22 + Math.random() * 0.18;
          s.maxScale = 0.85 + Math.random() * 0.9;
          const angle = Math.random() * Math.PI * 2;
          const radius = 2.8 + Math.random() * 17.5;
          const sx = cameraPos.x + Math.cos(angle) * radius;
          const sz = cameraPos.z + Math.sin(angle) * radius;
          if (
            sx >= this.mapBounds.minX &&
            sx <= this.mapBounds.maxX &&
            sz >= this.mapBounds.minZ &&
            sz <= this.mapBounds.maxZ &&
            !this.isUnderRoof(sx, 0.5, sz)
          ) {
            s.x = sx;
            s.y = 0.035;
            s.z = sz;
          } else {
            s.y = -100;
          }
        }

        const progress = Math.min(1, s.age / s.duration);
        const scale = s.y < -10 ? 0.001 : (0.28 + progress * s.maxScale) * (1 - progress * 0.35);
        this.dummyObj.position.set(s.x, s.y, s.z);
        this.dummyObj.scale.set(scale, scale, scale);
        this.dummyObj.updateMatrix();
        this.splashMesh.setMatrixAt(i, this.dummyObj.matrix);
      }
      this.splashMesh.instanceMatrix.needsUpdate = true;
    }

    const sheltered = this.isUnderRoof(cameraPos.x, cameraPos.y, cameraPos.z);
    const effectiveIntensity =
      p.rainCount > 0 ? p.audioIntensity * (0.65 + 0.35 * rainCycle) : p.audioIntensity;

    return {
      kind: p.audioKind,
      intensity: effectiveIntensity,
      sheltered,
    };
  }
}
