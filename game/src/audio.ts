import * as THREE from 'three';
import type { FootstepMode, FootstepSurface, FootstepTelemetry, HitMarkerKind, Team } from './types';

const SFX_NAMES = [
  'shot_pistol',
  'shot_heavy',
  'shot_smg',
  'shot_ak',
  'shot_m4',
  'shot_sniper',
  'shot_falke',
  'bolt_cycle',
  'scope_zoom',
  'knife_slash',
  'reload',
  'dryfire',
  'footstep',
  'step_stone_1',
  'step_stone_2',
  'step_stone_3',
  'step_stone_4',
  'step_metal_1',
  'step_metal_2',
  'step_metal_3',
  'step_metal_4',
  'step_wood_1',
  'step_wood_2',
  'step_wood_3',
  'step_wood_4',
  'land_stone',
  'land_metal',
  'land_wood',
  'hit_body',
  'hit_head',
  'c4_beep',
  'explosion',
  'explosion_far',
  'grenade_throw',
  'grenade_bounce',
  'grenade_bounce_wood',
  'grenade_bounce_metal',
  'smoke_pop',
  'smoke_hiss',
  'ui_buy',
  'round_start',
  'round_win',
  'round_loss',
] as const;

const VO_NAMES = [
  'vo_go',
  'vo_bomb_planted',
  'vo_bomb_defused',
  'vo_t_win',
  'vo_ct_win',
] as const;

const MAX_CONCURRENT_FOOTSTEPS = 10;

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private concussionFilter: BiquadFilterNode | null = null;
  private activeRingOscs: OscillatorNode[] = [];
  private activeRingGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceBuffer: AudioBuffer | null = null;
  private weatherNoiseSource: AudioBufferSourceNode | null = null;
  private weatherRainGain: GainNode | null = null;
  private weatherRainFilter: BiquadFilterNode | null = null;
  private weatherWindGain: GainNode | null = null;
  private weatherWindFilter: BiquadFilterNode | null = null;
  private weatherState: {
    kind: 'none' | 'desert_wind' | 'drizzle' | 'coastal_rain';
    intensity: number;
    sheltered: boolean;
  } = { kind: 'none', intensity: 0, sheltered: false };
  private unlocked = false;
  private loadingStarted = false;
  public muted = false;

  // Footstep non-repeating variant tracker, polyphony guard & telemetry
  private lastStepVariant: Record<FootstepSurface, number> = {
    stone: 0,
    metal: 0,
    wood: 0,
  };
  private activeStepEndTimes: number[] = [];
  public footstepCount = 0;
  public lastFootstep: FootstepTelemetry | null = null;

  // Radio announcement telemetry & cached waveshaper curve
  public announcementCount = 0;
  public lastAnnouncement: string | null = null;
  private radioCurve: Float32Array<ArrayBuffer> | null = null;

  // Hit-confirm acoustic feedback telemetry & rate limit
  public hitConfirmCount = 0;
  public lastHitConfirm: HitMarkerKind | null = null;
  private lastHitConfirmTime = -1;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.65;

      // Master concussion lowpass (transparent at 20kHz, dips briefly on close HE blast)
      this.concussionFilter = this.ctx.createBiquadFilter();
      this.concussionFilter.type = 'lowpass';
      this.concussionFilter.frequency.value = 20000;
      this.concussionFilter.Q.value = 0.7;

      this.concussionFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this.ensureWeatherAudioGraph();
    this.applyWeatherAudioParams();
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAll();
    } else if (this.ambienceBuffer && !this.ambienceSource) {
      this.startAmbience();
    }
  }

  /**
   * Synchronizes the Web Audio 3D AudioListener with the active camera position
   * and orientation so PannerNode spatial footsteps track head rotation accurately.
   */
  public updateListener(pos: THREE.Vector3, yaw: number, pitch = 0): void {
    if (!this.ctx || !this.unlocked) return;
    const listener = this.ctx.listener;
    if (!listener) return;

    const cosPitch = Math.cos(pitch);
    const fwdX = -Math.sin(yaw) * cosPitch;
    const fwdY = Math.sin(pitch);
    const fwdZ = -Math.cos(yaw) * cosPitch;

    const now = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(pos.x, now);
      listener.positionY.setValueAtTime(pos.y, now);
      listener.positionZ.setValueAtTime(pos.z, now);
      listener.forwardX.setValueAtTime(fwdX, now);
      listener.forwardY.setValueAtTime(fwdY, now);
      listener.forwardZ.setValueAtTime(fwdZ, now);
      listener.upX.setValueAtTime(0, now);
      listener.upY.setValueAtTime(1, now);
      listener.upZ.setValueAtTime(0, now);
    } else if (typeof listener.setPosition === 'function') {
      listener.setPosition(pos.x, pos.y, pos.z);
      listener.setOrientation(fwdX, fwdY, fwdZ, 0, 1, 0);
    }
  }

  private getMixInput(): AudioNode | null {
    return this.concussionFilter ?? this.masterGain;
  }

  private async preloadAll(): Promise<void> {
    if (!this.ctx) return;
    const decodeFile = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        return await this.ctx!.decodeAudioData(arr);
      } catch {
        return null;
      }
    };

    await Promise.all([
      ...SFX_NAMES.map(async (name) => {
        const buf = await decodeFile(`assets/audio/${name}.wav`);
        if (buf) this.buffers.set(name, buf);
      }),
      ...VO_NAMES.map(async (name) => {
        const buf = await decodeFile(`assets/audio/${name}.mp3`);
        if (buf) this.buffers.set(name, buf);
      }),
      (async () => {
        const buf = await decodeFile('assets/audio/ambience.mp3');
        if (buf) {
          this.ambienceBuffer = buf;
          if (this.unlocked) this.startAmbience();
        }
      })(),
    ]);
  }

  private startAmbience(): void {
    const dest = this.getMixInput();
    if (!this.ctx || !dest || !this.ambienceBuffer || this.ambienceSource) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.ambienceBuffer;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.16;
    src.connect(gain);
    gain.connect(dest);
    src.start(0);
    this.ambienceSource = src;
  }

  private ensureWeatherAudioGraph(): void {
    const dest = this.getMixInput();
    if (!this.ctx || !dest || this.weatherNoiseSource) return;

    // Synthesize a seamless 3-second stereo rain/wind noise loop (zero network fetches)
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 3.0);
    const buf = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        // Mix soft pink body with crisp fine raindrop sparkle
        data[i] = (b0 + b1 + b2 + white * 0.18) * 0.35;
      }
      // Crossfade loop seam over 2048 samples for click-free looping
      const fade = Math.min(2048, length >> 2);
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[i] = data[i] * t + data[length - fade + i] * (1 - t);
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    // Rain patter band (high-mid airy drizzle/rain, stays clear of low-mid footsteps)
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2400;
    rainFilter.Q.value = 0.65;
    const rainGain = this.ctx.createGain();
    rainGain.gain.value = 0;
    src.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(dest);

    // Gentle wind / coastal mist bed
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.9;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0;
    src.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(dest);

    src.start(0);
    this.weatherNoiseSource = src;
    this.weatherRainFilter = rainFilter;
    this.weatherRainGain = rainGain;
    this.weatherWindFilter = windFilter;
    this.weatherWindGain = windGain;
  }

  public setWeatherAudio(
    kind: 'none' | 'desert_wind' | 'drizzle' | 'coastal_rain',
    intensity: number,
    sheltered = false
  ): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    if (
      this.weatherState.kind === kind &&
      Math.abs(this.weatherState.intensity - clamped) < 0.025 &&
      this.weatherState.sheltered === sheltered
    ) {
      return;
    }
    this.weatherState = { kind, intensity: clamped, sheltered };
    this.applyWeatherAudioParams();
  }

  private applyWeatherAudioParams(): void {
    if (!this.ctx || !this.weatherRainGain || !this.weatherWindGain || !this.weatherRainFilter || !this.weatherWindFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const { kind, intensity, sheltered } = this.weatherState;
    const active = !this.muted && this.unlocked && kind !== 'none' && intensity > 0.01;
    const shelterMult = sheltered ? 0.42 : 1.0;

    let targetRain = 0;
    let targetWind = 0;
    let rainFreq = 2400;
    let windFreq = 380;

    if (active) {
      if (kind === 'coastal_rain') {
        targetRain = 0.052 * intensity * shelterMult;
        targetWind = 0.032 * intensity * (sheltered ? 0.55 : 1.0);
        rainFreq = sheltered ? 1250 : 2500;
        windFreq = sheltered ? 260 : 420;
      } else if (kind === 'drizzle') {
        targetRain = 0.032 * intensity * shelterMult;
        targetWind = 0.018 * intensity * (sheltered ? 0.55 : 1.0);
        rainFreq = sheltered ? 1350 : 2850;
        windFreq = sheltered ? 240 : 350;
      } else if (kind === 'desert_wind') {
        targetRain = 0;
        targetWind = 0.024 * intensity * (sheltered ? 0.5 : 1.0);
        windFreq = sheltered ? 220 : 340;
      }
    }

    this.weatherRainGain.gain.setTargetAtTime(targetRain, now, 0.35);
    this.weatherWindGain.gain.setTargetAtTime(targetWind, now, 0.4);
    this.weatherRainFilter.frequency.setTargetAtTime(rainFreq, now, 0.3);
    this.weatherWindFilter.frequency.setTargetAtTime(windFreq, now, 0.35);
  }

  private pickStepBuffer(surface: FootstepSurface): AudioBuffer | null {
    const prev = this.lastStepVariant[surface];
    let next = 1 + Math.floor(Math.random() * 4);
    if (next === prev) {
      next = (next % 4) + 1;
    }
    this.lastStepVariant[surface] = next;
    return this.buffers.get(`step_${surface}_${next}`) ?? this.buffers.get('footstep') ?? null;
  }

  private pickLandBuffer(surface: FootstepSurface): AudioBuffer | null {
    return this.buffers.get(`land_${surface}`) ?? this.pickStepBuffer(surface);
  }

  private claimFootstepVoice(durationSec: number): boolean {
    if (!this.ctx) return false;
    const now = this.ctx.currentTime;
    this.activeStepEndTimes = this.activeStepEndTimes.filter((t) => t > now);
    if (this.activeStepEndTimes.length >= MAX_CONCURRENT_FOOTSTEPS) {
      return false;
    }
    this.activeStepEndTimes.push(now + durationSec);
    return true;
  }

  /**
   * Player's own footstep (2D with subtle alternating left/right stereo micro-pan
   * and muted high-cut when slow-walking or crouching).
   */
  public playFootstep2D(
    surface: FootstepSurface,
    mode: FootstepMode,
    volume: number,
    stereoBias = 0,
    emitter = 'player'
  ): FootstepTelemetry {
    const volJitter = 0.92 + Math.random() * 0.16;
    const finalVol = Math.max(0, Math.min(1.2, volume * volJitter));
    const telemetry: FootstepTelemetry = {
      surface,
      mode,
      emitter,
      spatial: false,
      volume: Number(finalVol.toFixed(3)),
      dist: 0,
      pan: Number(stereoBias.toFixed(2)),
    };
    this.footstepCount++;
    this.lastFootstep = telemetry;

    const dest = this.getMixInput();
    if (this.muted || !this.unlocked || !this.ctx || !dest || finalVol < 0.01) return telemetry;
    const buf = this.pickStepBuffer(surface);
    if (!buf || !this.claimFootstepVoice(buf.duration)) return telemetry;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const baseRate = mode === 'walk' ? 0.94 : mode === 'crouch' ? 0.88 : 1.0;
    src.playbackRate.value = baseRate * (0.93 + Math.random() * 0.14);

    let head: AudioNode = src;
    if (mode === 'walk' || mode === 'crouch') {
      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = mode === 'crouch' ? 1400 : 2400;
      lpf.Q.value = 0.6;
      head.connect(lpf);
      head = lpf;
    }

    const gain = this.ctx.createGain();
    gain.gain.value = finalVol;

    if (Math.abs(stereoBias) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, stereoBias));
      head.connect(panner);
      panner.connect(gain);
    } else {
      head.connect(gain);
    }
    gain.connect(dest);
    src.start(0);
    return telemetry;
  }

  /**
   * Player's own surface-matched landing thud after a jump or drop.
   */
  public playLanding2D(
    surface: FootstepSurface,
    impact: number,
    quiet = false,
    emitter = 'player'
  ): FootstepTelemetry {
    const clamped = Math.max(0.15, Math.min(1.0, impact));
    const surfaceBoost = surface === 'metal' ? 1.08 : surface === 'wood' ? 1.04 : 1.0;
    const finalVol = Math.min(0.88, (0.24 + clamped * 0.44) * surfaceBoost * (quiet ? 0.45 : 1.0));
    const telemetry: FootstepTelemetry = {
      surface,
      mode: 'land',
      emitter,
      spatial: false,
      volume: Number(finalVol.toFixed(3)),
      dist: 0,
      pan: 0,
    };
    this.footstepCount++;
    this.lastFootstep = telemetry;

    const dest = this.getMixInput();
    if (this.muted || !this.unlocked || !this.ctx || !dest || finalVol < 0.01) return telemetry;
    const buf = this.pickLandBuffer(surface);
    if (!buf || !this.claimFootstepVoice(buf.duration)) return telemetry;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    // Heavier drops sound slightly deeper and weightier
    src.playbackRate.value = (1.05 - clamped * 0.12) * (0.95 + Math.random() * 0.1);

    const gain = this.ctx.createGain();
    gain.gain.value = finalVol;
    src.connect(gain);
    gain.connect(dest);
    src.start(0);
    return telemetry;
  }

  /**
   * Spatialized 3D footstep emitted by bots via Web Audio PannerNode (HRTF/equalpower)
   * with distance low-pass filtering, rolloff, and voice-cap protection.
   */
  public playFootstep3D(
    surface: FootstepSurface,
    mode: FootstepMode,
    sourcePos: THREE.Vector3,
    listenerPos: THREE.Vector3,
    listenerYaw: number,
    volume = 0.46,
    maxDist = 30,
    emitter = 'bot'
  ): FootstepTelemetry | null {
    const { dist, pan } = this.computePan(sourcePos, listenerPos, listenerYaw);
    if (dist > maxDist) return null;

    const normDist = dist / maxDist;
    // Smooth distance tail fade to zero at maxDist (complements PannerNode inverse rolloff)
    const tailFade = Math.pow(1 - normDist, 1.15);
    const volJitter = 0.92 + Math.random() * 0.16;
    const estVol = volume * tailFade * volJitter;
    if (estVol < 0.012) return null;

    const telemetry: FootstepTelemetry = {
      surface,
      mode,
      emitter,
      spatial: true,
      volume: Number(estVol.toFixed(3)),
      dist: Number(dist.toFixed(2)),
      pan: Number(pan.toFixed(2)),
    };
    this.footstepCount++;
    this.lastFootstep = telemetry;

    const dest = this.getMixInput();
    if (this.muted || !this.unlocked || !this.ctx || !dest) return telemetry;
    const buf = this.pickStepBuffer(surface);
    if (!buf || !this.claimFootstepVoice(buf.duration)) return telemetry;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const baseRate = mode === 'walk' ? 0.94 : 1.0;
    src.playbackRate.value = baseRate * (0.93 + Math.random() * 0.14);

    // Distance air absorption low-pass filter (crisp up close, subtly muffled across corridors)
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    const baseCutoff = mode === 'walk' ? 3200 : 16500;
    lpf.frequency.value = Math.max(1050, baseCutoff * Math.pow(1 - normDist * 0.86, 2.0));
    lpf.Q.value = 0.65;

    const gain = this.ctx.createGain();
    src.connect(lpf);

    if (typeof this.ctx.createPanner === 'function') {
      const panner = this.ctx.createPanner();
      try {
        panner.panningModel = 'HRTF';
      } catch {
        panner.panningModel = 'equalpower';
      }
      panner.distanceModel = 'inverse';
      panner.refDistance = 2.6;
      panner.maxDistance = maxDist;
      panner.rolloffFactor = 1.1;
      panner.coneInnerAngle = 360;
      panner.coneOuterAngle = 360;
      panner.coneOuterGain = 1;

      const now = this.ctx.currentTime;
      if (panner.positionX) {
        panner.positionX.setValueAtTime(sourcePos.x, now);
        panner.positionY.setValueAtTime(sourcePos.y + 0.15, now);
        panner.positionZ.setValueAtTime(sourcePos.z, now);
      } else if (typeof panner.setPosition === 'function') {
        panner.setPosition(sourcePos.x, sourcePos.y + 0.15, sourcePos.z);
      }

      // Gentle outer fade near maxDist so PannerNode inverse curve reaches 0 smoothly
      const outerFade = Math.min(1, (1 - normDist) * 3.0);
      gain.gain.value = Math.min(1.15, volume * volJitter * outerFade);

      lpf.connect(panner);
      panner.connect(gain);
    } else if (typeof this.ctx.createStereoPanner === 'function') {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = pan;
      gain.gain.value = Math.min(1.15, estVol);
      lpf.connect(sp);
      sp.connect(gain);
    } else {
      gain.gain.value = Math.min(1.15, estVol);
      lpf.connect(gain);
    }

    gain.connect(dest);
    src.start(0);
    return telemetry;
  }

  /**
   * Spatialized 3D landing thud emitted by bots when dropping off ledges/platforms.
   */
  public playLanding3D(
    surface: FootstepSurface,
    sourcePos: THREE.Vector3,
    listenerPos: THREE.Vector3,
    listenerYaw: number,
    impact = 0.7,
    maxDist = 32,
    emitter = 'bot'
  ): FootstepTelemetry | null {
    const clamped = Math.max(0.2, Math.min(1.0, impact));
    const surfaceBoost = surface === 'metal' ? 1.1 : surface === 'wood' ? 1.05 : 1.0;
    const baseVol = (0.30 + clamped * 0.36) * surfaceBoost;
    const { dist, pan } = this.computePan(sourcePos, listenerPos, listenerYaw);
    if (dist > maxDist) return null;

    const normDist = dist / maxDist;
    const estVol = baseVol * Math.pow(1 - normDist, 1.15);
    if (estVol < 0.015) return null;

    const telemetry: FootstepTelemetry = {
      surface,
      mode: 'land',
      emitter,
      spatial: true,
      volume: Number(estVol.toFixed(3)),
      dist: Number(dist.toFixed(2)),
      pan: Number(pan.toFixed(2)),
    };
    this.footstepCount++;
    this.lastFootstep = telemetry;

    const dest = this.getMixInput();
    if (this.muted || !this.unlocked || !this.ctx || !dest) return telemetry;
    const buf = this.pickLandBuffer(surface);
    if (!buf || !this.claimFootstepVoice(buf.duration)) return telemetry;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = (1.04 - clamped * 0.1) * (0.95 + Math.random() * 0.1);

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = Math.max(950, 15000 * Math.pow(1 - normDist * 0.86, 2.0));
    lpf.Q.value = 0.65;

    const gain = this.ctx.createGain();
    src.connect(lpf);

    if (typeof this.ctx.createPanner === 'function') {
      const panner = this.ctx.createPanner();
      try {
        panner.panningModel = 'HRTF';
      } catch {
        panner.panningModel = 'equalpower';
      }
      panner.distanceModel = 'inverse';
      panner.refDistance = 2.8;
      panner.maxDistance = maxDist;
      panner.rolloffFactor = 1.1;
      const now = this.ctx.currentTime;
      if (panner.positionX) {
        panner.positionX.setValueAtTime(sourcePos.x, now);
        panner.positionY.setValueAtTime(sourcePos.y + 0.15, now);
        panner.positionZ.setValueAtTime(sourcePos.z, now);
      } else if (typeof panner.setPosition === 'function') {
        panner.setPosition(sourcePos.x, sourcePos.y + 0.15, sourcePos.z);
      }
      const outerFade = Math.min(1, (1 - normDist) * 3.0);
      gain.gain.value = Math.min(1.2, baseVol * outerFade);
      lpf.connect(panner);
      panner.connect(gain);
    } else if (typeof this.ctx.createStereoPanner === 'function') {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = pan;
      gain.gain.value = Math.min(1.2, estVol);
      lpf.connect(sp);
      sp.connect(gain);
    } else {
      gain.gain.value = Math.min(1.2, estVol);
      lpf.connect(gain);
    }

    gain.connect(dest);
    src.start(0);
    return telemetry;
  }

  public play2D(name: string, volume = 0.75, pitchJitter = 0.04): void {
    const dest = this.getMixInput();
    if (this.muted || !this.unlocked || !this.ctx || !dest) return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.5, volume));
    src.connect(gain);
    gain.connect(dest);
    src.start(0);
  }

  private computePan(
    sourcePos: THREE.Vector3,
    listenerPos: THREE.Vector3,
    listenerYaw: number
  ): { dist: number; pan: number } {
    const dx = sourcePos.x - listenerPos.x;
    const dy = sourcePos.y - listenerPos.y;
    const dz = sourcePos.z - listenerPos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    // Right vector for camera facing (-sin(yaw), 0, -cos(yaw)) is (cos(yaw), 0, -sin(yaw))
    const rightX = Math.cos(listenerYaw);
    const rightZ = -Math.sin(listenerYaw);
    const horizDist = Math.max(0.001, Math.hypot(dx, dz));
    // Soften extreme panning when sound is right on top of the listener
    const panScale = Math.min(1, horizDist / 1.2);
    const pan = Math.max(-1, Math.min(1, ((dx * rightX + dz * rightZ) / horizDist) * panScale));
    return { dist, pan };
  }

  public play3D(
    name: string,
    sourcePos: THREE.Vector3,
    listenerPos: THREE.Vector3,
    listenerYaw: number,
    volume = 0.85,
    maxDist = 52,
    distanceFilter = false,
    pitchJitter = 0.05
  ): void {
    const dest = this.getMixInput();
    if (this.muted || !this.unlocked || !this.ctx || !dest) return;
    const buf = this.buffers.get(name);
    if (!buf) return;

    const { dist, pan } = this.computePan(sourcePos, listenerPos, listenerYaw);
    if (dist > maxDist) return;

    const normDist = dist / maxDist;
    const atten = Math.pow(1 - normDist, 1.45);
    const finalVol = volume * atten;
    if (finalVol < 0.015) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;

    const gain = this.ctx.createGain();
    gain.gain.value = finalVol;

    let head: AudioNode = src;
    if (distanceFilter && normDist > 0.12) {
      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = Math.max(850, 16500 * Math.pow(1 - normDist * 0.88, 2.2));
      lpf.Q.value = 0.65;
      head.connect(lpf);
      head = lpf;
    }

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;
      head.connect(panner);
      panner.connect(gain);
    } else {
      head.connect(gain);
    }
    gain.connect(dest);
    src.start(0);
  }

  /**
   * Layered 3D explosion audio: blends sharp close-range punch & shrapnel crackle
   * with deep muffled distant rumble, distance low-pass filtering, and subtle
   * speed-of-sound delay.
   */
  public playExplosion3D(
    sourcePos: THREE.Vector3,
    listenerPos: THREE.Vector3,
    listenerYaw: number,
    volume = 1.0,
    maxDist = 86
  ): void {
    const dest = this.getMixInput();
    if (this.muted || !this.unlocked || !this.ctx || !dest) return;

    const { dist, pan } = this.computePan(sourcePos, listenerPos, listenerYaw);
    if (dist > maxDist) return;

    const now = this.ctx.currentTime;
    const soundDelay = Math.min(0.11, dist / 340);
    const startAt = now + soundDelay;

    const closeBuf = this.buffers.get('explosion');
    const farBuf = this.buffers.get('explosion_far');

    // Close / crisp layer (sharp & heavy near blast, attenuates & low-passes over distance)
    const closeNorm = Math.min(1, dist / (maxDist * 0.72));
    const closeVol = volume * Math.pow(1 - closeNorm, 1.35);
    if (closeBuf && closeVol >= 0.015) {
      const src = this.ctx.createBufferSource();
      src.buffer = closeBuf;
      src.playbackRate.value = 0.96 + Math.random() * 0.08;

      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      // Close: full crisp spectrum (18kHz); mid/far: muffled down to ~1.1kHz
      lpf.frequency.value = Math.max(1100, 18000 * Math.pow(1 - closeNorm * 0.9, 2.4));
      lpf.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.value = Math.min(1.4, closeVol);

      src.connect(lpf);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = pan;
        lpf.connect(panner);
        panner.connect(gain);
      } else {
        lpf.connect(gain);
      }
      gain.connect(dest);
      src.start(startAt);
    }

    // Far / sub-rumble layer (carries across the map as a deep muffled courtyard boom)
    const farNorm = Math.min(1, dist / maxDist);
    // Rises smoothly from 0.25 up close to full rumble presence at mid/far distance
    const farBlend = 0.28 + 0.72 * Math.min(1, dist / 18);
    const farVol = volume * farBlend * Math.pow(1 - farNorm, 1.05) * 0.9;
    if (farBuf && farVol >= 0.015) {
      const src = this.ctx.createBufferSource();
      src.buffer = farBuf;
      src.playbackRate.value = 0.95 + Math.random() * 0.07;

      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = Math.max(380, 2200 * (1 - farNorm * 0.78));
      lpf.Q.value = 0.6;

      const gain = this.ctx.createGain();
      gain.gain.value = Math.min(1.25, farVol);

      src.connect(lpf);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = pan * 0.85;
        lpf.connect(panner);
        panner.connect(gain);
      } else {
        lpf.connect(gain);
      }
      gain.connect(dest);
      src.start(startAt);
    }
  }

  /**
   * Layered 3D smoke deployment audio: sharp pressurized canister pop followed
   * immediately by the turbulent hissing/fizzing gas release.
   */
  public playSmokeDeploy3D(
    sourcePos: THREE.Vector3,
    listenerPos: THREE.Vector3,
    listenerYaw: number,
    volume = 0.95,
    maxDist = 52
  ): void {
    const dest = this.getMixInput();
    if (this.muted || !this.unlocked || !this.ctx || !dest) return;

    const { dist, pan } = this.computePan(sourcePos, listenerPos, listenerYaw);
    if (dist > maxDist) return;

    const normDist = dist / maxDist;
    const atten = Math.pow(1 - normDist, 1.35);
    const baseVol = volume * atten;
    if (baseVol < 0.015) return;

    const now = this.ctx.currentTime;
    const playLayer = (name: string, delaySec: number, gainMult: number, jitter: number) => {
      const buf = this.buffers.get(name);
      if (!buf || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;

      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = Math.max(1200, 17000 * Math.pow(1 - normDist * 0.85, 2.0));

      const gain = this.ctx.createGain();
      gain.gain.value = Math.min(1.35, baseVol * gainMult);

      src.connect(lpf);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = pan;
        lpf.connect(panner);
        panner.connect(gain);
      } else {
        lpf.connect(gain);
      }
      gain.connect(dest);
      src.start(now + delaySec);
    };

    playLayer('smoke_pop', 0, 1.0, 0.06);
    playLayer('smoke_hiss', 0.05, 0.94, 0.04);
  }

  /**
   * Brief muffled-hearing lowpass sweep + subtle ear-ringing when the player is
   * very close to an HE grenade detonation.
   */
  public triggerConcussion(intensity: number): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain || !this.concussionFilter) return;
    const clamped = Math.max(0.1, Math.min(1.0, intensity));
    const now = this.ctx.currentTime;

    // Muffle master mix then smoothly recover
    const minFreq = 420 + (1 - clamped) * 650;
    const holdTime = 0.25 + clamped * 0.55;
    const recoverTime = 1.6 + clamped * 1.9;
    const freq = this.concussionFilter.frequency;
    freq.cancelScheduledValues(now);
    freq.setValueAtTime(Math.max(300, freq.value), now);
    freq.exponentialRampToValueAtTime(minFreq, now + 0.05);
    freq.setValueAtTime(minFreq, now + 0.05 + holdTime);
    freq.exponentialRampToValueAtTime(20000, now + 0.05 + holdTime + recoverTime);

    // Subtle ear-ringing tone (only when close enough to feel concussed)
    if (clamped >= 0.35) {
      this.stopEarRing();
      const ringGain = this.ctx.createGain();
      const peak = 0.065 * clamped;
      const ringDur = 1.5 + clamped * 1.8;
      ringGain.gain.setValueAtTime(0.0001, now);
      ringGain.gain.linearRampToValueAtTime(peak, now + 0.14);
      ringGain.gain.exponentialRampToValueAtTime(0.0001, now + ringDur);
      ringGain.connect(this.masterGain);

      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      oscA.type = 'sine';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(3780, now);
      oscB.frequency.setValueAtTime(3825, now);

      const subGainB = this.ctx.createGain();
      subGainB.gain.value = 0.35;

      oscA.connect(ringGain);
      oscB.connect(subGainB);
      subGainB.connect(ringGain);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + ringDur + 0.05);
      oscB.stop(now + ringDur + 0.05);

      this.activeRingOscs = [oscA, oscB];
      this.activeRingGain = ringGain;
    }
  }

  private stopEarRing(): void {
    for (const osc of this.activeRingOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeRingOscs = [];
    if (this.activeRingGain) {
      try {
        this.activeRingGain.disconnect();
      } catch {
        // Ignore
      }
      this.activeRingGain = null;
    }
  }

  public resetConcussion(): void {
    this.stopEarRing();
    if (this.ctx && this.concussionFilter) {
      const now = this.ctx.currentTime;
      this.concussionFilter.frequency.cancelScheduledValues(now);
      this.concussionFilter.frequency.setValueAtTime(20000, now);
    }
  }

  // ============================================================================
  // RETRO RADIO ANNOUNCEMENTS & ROUND STINGERS
  // ============================================================================
  private getRadioCurve(): Float32Array<ArrayBuffer> {
    if (this.radioCurve) return this.radioCurve;
    const samples = 256;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const drive = 3.2;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    this.radioCurve = curve;
    return curve;
  }

  /**
   * Classic GoldSrc-style tactical walkie-talkie mic-click & squelch chirp.
   */
  public playRadioChirp(delaySec = 0, volume = 0.26, isTail = false): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + Math.max(0, delaySec);

    // Short two-tone FM/square squelch chirp
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    if (isTail) {
      osc.frequency.setValueAtTime(1650, now);
      osc.frequency.exponentialRampToValueAtTime(1120, now + 0.028);
    } else {
      osc.frequency.setValueAtTime(1750, now);
      osc.frequency.setValueAtTime(2380, now + 0.018);
    }

    const bpf = this.ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.value = 1950;
    bpf.Q.value = 2.6;

    const gain = this.ctx.createGain();
    const dur = isTail ? 0.03 : 0.042;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume * (isTail ? 0.55 : 0.8), now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(bpf);
    bpf.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    // Subtle 18ms radio static click burst
    const sampleRate = this.ctx.sampleRate;
    const noiseLen = Math.max(1, Math.floor(sampleRate * (isTail ? 0.022 : 0.032)));
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      const env = 1 - i / noiseLen;
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const nBpf = this.ctx.createBiquadFilter();
    nBpf.type = 'bandpass';
    nBpf.frequency.value = 2200;
    nBpf.Q.value = 1.4;

    const nGain = this.ctx.createGain();
    nGain.gain.value = volume * (isTail ? 0.35 : 0.5);

    noiseSrc.connect(nBpf);
    nBpf.connect(nGain);
    nGain.connect(this.masterGain);
    noiseSrc.start(now);
  }

  /**
   * Plays a preloaded announcer voice clip through a retro 90s tactical radio
   * bandpass + mild saturation chain, framed by walkie-talkie mic clicks.
   */
  private playRadioVoice(name: string, delaySec = 0.05, volume = 0.92, withChirp = true): number {
    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain) return 0;
    const buf = this.buffers.get(name);
    if (!buf) {
      if (withChirp) this.playRadioChirp(delaySec, 0.24, false);
      return 0;
    }

    const startAt = this.ctx.currentTime + Math.max(0, delaySec);
    if (withChirp) {
      this.playRadioChirp(Math.max(0, delaySec - 0.045), 0.24, false);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const hpf = this.ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = 390;
    hpf.Q.value = 0.8;

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 3250;
    lpf.Q.value = 0.9;

    const midBoost = this.ctx.createBiquadFilter();
    midBoost.type = 'peaking';
    midBoost.frequency.value = 1520;
    midBoost.gain.value = 4.5;
    midBoost.Q.value = 1.3;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.getRadioCurve();
    shaper.oversample = 'none';

    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.4, volume));

    src.connect(hpf);
    hpf.connect(lpf);
    lpf.connect(midBoost);
    midBoost.connect(shaper);
    shaper.connect(gain);
    gain.connect(this.masterGain);
    src.start(startAt);

    if (withChirp) {
      this.playRadioChirp(delaySec + Math.min(buf.duration, 1.8) + 0.02, 0.2, true);
    }
    return buf.duration;
  }

  /**
   * Plays a crisp procedural retro synth note routed to masterGain.
   */
  private playRetroTone(
    freq: number,
    startDelay: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    cutoffHz = 2800,
    detuneCents = 0
  ): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + Math.max(0, startDelay);
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detuneCents !== 0) osc.detune.setValueAtTime(detuneCents, now);

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(cutoffHz, now);
    lpf.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.setValueAtTime(volume * 0.82, now + Math.max(0.02, duration * 0.55));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(lpf);
    lpf.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Round live ("GO! GO! GO!") radio chirp + crisp upbeat 2-note tactical chime + voice.
   */
  public playAnnounceRoundStart(): void {
    this.announcementCount++;
    this.lastAnnouncement = 'GO! GO! GO!';
    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain) return;

    // Punchy retro 2-note tactical go chime (A4 -> E5)
    this.playRetroTone(440, 0.0, 0.11, 'square', 0.14, 2400);
    this.playRetroTone(659.25, 0.085, 0.18, 'square', 0.16, 2800);
    this.playRetroTone(659.25, 0.085, 0.22, 'triangle', 0.12, 3200);

    // Classic radio voice callout
    this.playRadioVoice('vo_go', 0.12, 0.94, true);
  }

  /**
   * Bomb planted ("BOMB HAS BEEN PLANTED") urgent radar alert + tense sub pulse + radio voice.
   */
  public playAnnounceBombPlanted(): void {
    this.announcementCount++;
    this.lastAnnouncement = 'BOMB HAS BEEN PLANTED';
    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain) return;

    // Urgent double alert pulse + tense low drone
    this.playRetroTone(987.77, 0.0, 0.09, 'square', 0.16, 3000);
    this.playRetroTone(987.77, 0.12, 0.12, 'square', 0.18, 3000);
    this.playRetroTone(146.83, 0.02, 0.45, 'sawtooth', 0.13, 620);

    // Classic radio voice callout
    this.playRadioVoice('vo_bomb_planted', 0.2, 0.96, true);
  }

  /**
   * Plays an upbeat retro arcade victory stinger or tense low defeat stinger.
   */
  private playRoundOutcomeStinger(playerWon: boolean, delaySec: number, matchEnd = false): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain) return;

    if (playerWon) {
      // Classic upbeat retro tactical fanfare (C5 -> E5 -> G5 -> C6)
      const notes = matchEnd
        ? [
            { f: 523.25, t: 0.0, d: 0.14 },
            { f: 659.25, t: 0.12, d: 0.14 },
            { f: 783.99, t: 0.24, d: 0.16 },
            { f: 1046.5, t: 0.38, d: 0.58 },
            { f: 783.99, t: 0.38, d: 0.55 },
          ]
        : [
            { f: 523.25, t: 0.0, d: 0.12 },
            { f: 659.25, t: 0.1, d: 0.12 },
            { f: 783.99, t: 0.2, d: 0.34 },
          ];
      for (const n of notes) {
        this.playRetroTone(n.f, delaySec + n.t, n.d, 'square', 0.13, 2900);
        this.playRetroTone(n.f * 0.5, delaySec + n.t, n.d + 0.04, 'triangle', 0.12, 1800);
      }
      // Subtle layer of existing round_win wav if loaded
      const winBuf = this.buffers.get('round_win');
      if (winBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = winBuf;
        const g = this.ctx.createGain();
        g.gain.value = 0.35;
        src.connect(g);
        g.connect(this.masterGain);
        src.start(this.ctx.currentTime + delaySec);
      }
    } else {
      // Tense descending minor retro stinger (D4 -> C4 -> Bb3 -> A3)
      const notes = matchEnd
        ? [
            { f: 293.66, t: 0.0, d: 0.2 },
            { f: 261.63, t: 0.18, d: 0.2 },
            { f: 233.08, t: 0.36, d: 0.24 },
            { f: 174.61, t: 0.56, d: 0.65 },
          ]
        : [
            { f: 293.66, t: 0.0, d: 0.16 },
            { f: 233.08, t: 0.15, d: 0.18 },
            { f: 196.0, t: 0.3, d: 0.42 },
          ];
      for (const n of notes) {
        this.playRetroTone(n.f, delaySec + n.t, n.d, 'sawtooth', 0.13, 1200);
        this.playRetroTone(n.f * 0.5, delaySec + n.t, n.d + 0.05, 'triangle', 0.14, 720);
      }
      const lossBuf = this.buffers.get('round_loss');
      if (lossBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = lossBuf;
        const g = this.ctx.createGain();
        g.gain.value = 0.35;
        src.connect(g);
        g.connect(this.masterGain);
        src.start(this.ctx.currentTime + delaySec);
      }
    }
  }

  /**
   * Round end / Bomb defused / Match end classic radio announcements + stingers.
   */
  public playAnnounceRoundEnd(
    winner: Team,
    playerWon: boolean,
    opts?: { bombDefused?: boolean; matchEnd?: boolean }
  ): void {
    const bombDefused = !!opts?.bombDefused;
    const matchEnd = !!opts?.matchEnd;
    const teamLabel = winner === 'angreifer' ? 'TERRORISTS WIN' : 'COUNTER-TERRORISTS WIN';
    this.announcementCount++;
    this.lastAnnouncement = bombDefused ? `BOMB HAS BEEN DEFUSED // ${teamLabel}` : teamLabel;

    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain) return;

    const winVo = winner === 'angreifer' ? 'vo_t_win' : 'vo_ct_win';

    if (bombDefused) {
      // Crisp 4-note ascending electronic disarm chime
      this.playRetroTone(587.33, 0.0, 0.08, 'triangle', 0.16, 3600);
      this.playRetroTone(739.99, 0.07, 0.08, 'triangle', 0.16, 3600);
      this.playRetroTone(880.0, 0.14, 0.1, 'triangle', 0.18, 3800);
      this.playRetroTone(1174.66, 0.22, 0.18, 'square', 0.11, 3200);

      // "Bomb has been defused." followed by "Counter-Terrorists win." + stinger
      const defDur = this.playRadioVoice('vo_bomb_defused', 0.12, 0.94, true);
      const nextDelay = Math.max(1.25, defDur + 0.18);
      this.playRoundOutcomeStinger(playerWon, nextDelay, matchEnd);
      this.playRadioVoice(winVo, nextDelay + 0.12, 0.95, true);
    } else {
      // Immediate stinger + classic team win radio callout
      this.playRoundOutcomeStinger(playerWon, 0.0, matchEnd);
      this.playRadioVoice(winVo, 0.16, 0.96, true);
    }
  }

  // ============================================================================
  // HIT-CONFIRM ACOUSTIC FEEDBACK (NORMAL / KILL / HEADSHOT)
  // ============================================================================
  /**
   * Plays a crisp, punchy retro hit-confirm sound when the player lands damage
   * on an enemy, distinguishing standard body hits, lethal hits, and headshots.
   */
  public playHitConfirm(kind: HitMarkerKind): void {
    this.hitConfirmCount++;
    this.lastHitConfirm = kind;

    if (this.muted || !this.unlocked || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const isPriority = kind !== 'normal';
    // Guard against harsh stacking on simultaneous multi-target HE hits
    if (!isPriority && this.lastHitConfirmTime >= 0 && now - this.lastHitConfirmTime < 0.028) {
      return;
    }
    this.lastHitConfirmTime = now;

    const isHead = kind === 'headshot' || kind === 'headshot_kill';
    const isKill = kind === 'kill' || kind === 'headshot_kill';
    const jitter = 0.96 + Math.random() * 0.08;

    // 1. Balanced layer of existing impact WAV sample
    const sampleName = isHead ? 'hit_head' : 'hit_body';
    const sampleBuf = this.buffers.get(sampleName);
    const mixDest = this.getMixInput();
    if (sampleBuf && mixDest) {
      const src = this.ctx.createBufferSource();
      src.buffer = sampleBuf;
      src.playbackRate.value = (isHead ? 1.04 : 1.0) * jitter;
      const g = this.ctx.createGain();
      g.gain.value = isHead ? 0.56 : 0.46;
      src.connect(g);
      g.connect(mixDest);
      src.start(now);
    }

    // 2. Synthesized retro hit-confirm transient routed cleanly to masterGain
    if (isHead) {
      // Crisp metallic helmet-dink chime + sharp crunch burst
      const pingA = this.ctx.createOscillator();
      const pingB = this.ctx.createOscillator();
      pingA.type = 'triangle';
      pingB.type = 'sine';
      pingA.frequency.setValueAtTime(2680 * jitter, now);
      pingA.frequency.exponentialRampToValueAtTime(2150 * jitter, now + 0.075);
      pingB.frequency.setValueAtTime(4120 * jitter, now);
      pingB.frequency.exponentialRampToValueAtTime(3400 * jitter, now + (isKill ? 0.11 : 0.08));

      const pingGainA = this.ctx.createGain();
      pingGainA.gain.setValueAtTime(0.0001, now);
      pingGainA.gain.linearRampToValueAtTime(isKill ? 0.14 : 0.12, now + 0.003);
      pingGainA.gain.exponentialRampToValueAtTime(0.0001, now + (isKill ? 0.095 : 0.075));

      const pingGainB = this.ctx.createGain();
      pingGainB.gain.setValueAtTime(0.0001, now);
      pingGainB.gain.linearRampToValueAtTime(isKill ? 0.11 : 0.085, now + 0.002);
      pingGainB.gain.exponentialRampToValueAtTime(0.0001, now + (isKill ? 0.115 : 0.085));

      pingA.connect(pingGainA);
      pingB.connect(pingGainB);
      pingGainA.connect(this.masterGain);
      pingGainB.connect(this.masterGain);
      pingA.start(now);
      pingB.start(now);
      pingA.stop(now + 0.125);
      pingB.stop(now + 0.13);

      // Tight 20ms high-bandpass crunch transient
      const sr = this.ctx.sampleRate;
      const len = Math.max(1, Math.floor(sr * 0.022));
      const nBuf = this.ctx.createBuffer(1, len, sr);
      const ch = nBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 1.8);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = nBuf;
      const bpf = this.ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 3100;
      bpf.Q.value = 1.5;
      const nGain = this.ctx.createGain();
      nGain.gain.value = 0.16;
      nSrc.connect(bpf);
      bpf.connect(nGain);
      nGain.connect(this.masterGain);
      nSrc.start(now);

      // Subtle low-mid confirm thump
      const thump = this.ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(220, now);
      thump.frequency.exponentialRampToValueAtTime(92, now + 0.042);
      const tGain = this.ctx.createGain();
      tGain.gain.setValueAtTime(0.0001, now);
      tGain.gain.linearRampToValueAtTime(0.13, now + 0.004);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
      thump.connect(tGain);
      tGain.connect(this.masterGain);
      thump.start(now);
      thump.stop(now + 0.055);
    } else {
      // Standard / lethal body hit: crisp tactile "tick" + punchy subtle "thud"
      const tick = this.ctx.createOscillator();
      tick.type = 'triangle';
      tick.frequency.setValueAtTime((isKill ? 2050 : 1850) * jitter, now);
      tick.frequency.exponentialRampToValueAtTime((isKill ? 1280 : 1080) * jitter, now + 0.028);

      const tickGain = this.ctx.createGain();
      tickGain.gain.setValueAtTime(0.0001, now);
      tickGain.gain.linearRampToValueAtTime(isKill ? 0.15 : 0.13, now + 0.002);
      tickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      tick.connect(tickGain);
      tickGain.connect(this.masterGain);
      tick.start(now);
      tick.stop(now + 0.038);

      const thud = this.ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(isKill ? 210 : 185, now);
      thud.frequency.exponentialRampToValueAtTime(isKill ? 74 : 88, now + (isKill ? 0.054 : 0.042));

      const thudGain = this.ctx.createGain();
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.linearRampToValueAtTime(isKill ? 0.16 : 0.13, now + 0.003);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + (isKill ? 0.058 : 0.045));
      thud.connect(thudGain);
      thudGain.connect(this.masterGain);
      thud.start(now);
      thud.stop(now + 0.065);

      if (isKill) {
        // Short crisp kill-confirm retro blip (15ms after impact)
        const kOsc = this.ctx.createOscillator();
        kOsc.type = 'square';
        kOsc.frequency.setValueAtTime(1480, now + 0.015);
        kOsc.frequency.setValueAtTime(2120, now + 0.032);
        const kLpf = this.ctx.createBiquadFilter();
        kLpf.type = 'lowpass';
        kLpf.frequency.value = 2800;
        const kGain = this.ctx.createGain();
        kGain.gain.setValueAtTime(0.0001, now + 0.015);
        kGain.gain.linearRampToValueAtTime(0.075, now + 0.018);
        kGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
        kOsc.connect(kLpf);
        kLpf.connect(kGain);
        kGain.connect(this.masterGain);
        kOsc.start(now + 0.015);
        kOsc.stop(now + 0.075);
      }
    }
  }
}
