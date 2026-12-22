import * as THREE from 'three';

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Deterministic 2D value noise (tileable on [0..period)) for natural weathering & clouds. */
function makeTileNoise(seed: number, period: number): (x: number, y: number) => number {
  const rand = makeSeededRand(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const sample = (ix: number, iy: number) => {
    const x = ((ix % period) + period) % period;
    const y = ((iy % period) + period) % period;
    return grid[y * period + x];
  };
  return (x: number, y: number) => {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const tx = x - fx;
    const ty = y - fy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = sample(fx, fy);
    const b = sample(fx + 1, fy);
    const c = sample(fx, fy + 1);
    const d = sample(fx + 1, fy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function finalizeRetroTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable tangent-space normal map from a grayscale height canvas.
 * White = raised, Black = recessed.
 */
function heightCanvasToNormal(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const getH = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = getH(x - 1, y - 1);
      const t = getH(x, y - 1);
      const tr = getH(x + 1, y - 1);
      const l = getH(x - 1, y);
      const r = getH(x + 1, y);
      const bl = getH(x - 1, y + 1);
      const b = getH(x, y + 1);
      const br = getH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return finalizeDataTexture(outCanvas, repeatX, repeatY);
}

/**
 * Derives a roughness map from a height canvas (recesses/grout rougher, raised faces smoother).
 */
function heightCanvasToRoughness(
  heightCanvas: HTMLCanvasElement,
  minRough: number,
  maxRough: number,
  repeatX = 1,
  repeatY = 1,
  invert = false
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  for (let i = 0; i < w * h; i++) {
    const hv = src[i * 4] / 255;
    const t = invert ? hv : 1 - hv;
    const r = Math.max(0, Math.min(255, Math.round((minRough + (maxRough - minRough) * t) * 255)));
    dst[i * 4] = r;
    dst[i * 4 + 1] = r;
    dst[i * 4 + 2] = r;
    dst[i * 4 + 3] = 255;
  }
  outCtx.putImageData(outImg, 0, 0);
  return finalizeDataTexture(outCanvas, repeatX, repeatY);
}

/** Applies subtle multi-octave weathering & grime blotches to both color and height canvases. */
function applySurfaceWeathering(
  cCtx: CanvasRenderingContext2D,
  hCtx: CanvasRenderingContext2D,
  size: number,
  seed: number,
  opts: {
    lightRGBA: string;
    darkRGBA: string;
    speckCount?: number;
    grimeBottom?: number;
    cracks?: number;
  }
): void {
  const rand = makeSeededRand(seed);
  const noiseLo = makeTileNoise(seed + 17, 8);
  const noiseHi = makeTileNoise(seed + 53, 16);

  // Soft blotches (low-frequency color & height modulation)
  const step = 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const n = noiseLo((x / size) * 8, (y / size) * 8) * 0.65 + noiseHi((x / size) * 16, (y / size) * 16) * 0.35;
      if (n > 0.56) {
        cCtx.fillStyle = opts.lightRGBA;
        cCtx.fillRect(x, y, step, step);
        hCtx.fillStyle = 'rgba(255,255,255,0.06)';
        hCtx.fillRect(x, y, step, step);
      } else if (n < 0.44) {
        cCtx.fillStyle = opts.darkRGBA;
        cCtx.fillRect(x, y, step, step);
        hCtx.fillStyle = 'rgba(0,0,0,0.08)';
        hCtx.fillRect(x, y, step, step);
      }
    }
  }

  // Fine mineral / surface grain
  const specks = opts.speckCount ?? 2200;
  for (let i = 0; i < specks; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const w = rand() > 0.7 ? 2 : 1;
    const h = rand() > 0.7 ? 2 : 1;
    const bright = rand() > 0.5;
    cCtx.fillStyle = bright ? opts.lightRGBA : opts.darkRGBA;
    cCtx.fillRect(x, y, w, h);
    hCtx.fillStyle = bright ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.15)';
    hCtx.fillRect(x, y, w, h);
  }

  // Optional subtle hairline cracks
  const crackCount = opts.cracks ?? 0;
  for (let k = 0; k < crackCount; k++) {
    let cx = rand() * size;
    let cy = rand() * size;
    const steps = 6 + Math.floor(rand() * 8);
    let ang = rand() * Math.PI * 2;
    cCtx.strokeStyle = 'rgba(42,32,22,0.22)';
    cCtx.lineWidth = 0.85;
    hCtx.strokeStyle = 'rgba(70,70,70,0.32)';
    hCtx.lineWidth = 0.9;
    cCtx.beginPath();
    hCtx.beginPath();
    cCtx.moveTo(cx, cy);
    hCtx.moveTo(cx, cy);
    for (let s = 0; s < steps; s++) {
      ang += (rand() - 0.5) * 0.75;
      cx += Math.cos(ang) * (3 + rand() * 3.5);
      cy += Math.sin(ang) * (3 + rand() * 3.5);
      cCtx.lineTo(cx, cy);
      hCtx.lineTo(cx, cy);
    }
    cCtx.stroke();
    hCtx.stroke();
  }

  // Optional bottom AO / dampness gradient for wall bases
  if (opts.grimeBottom && opts.grimeBottom > 0) {
    const grad = cCtx.createLinearGradient(0, size * (1 - opts.grimeBottom), 0, size);
    grad.addColorStop(0, 'rgba(24,18,12,0)');
    grad.addColorStop(1, 'rgba(24,18,12,0.34)');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, size * (1 - opts.grimeBottom), size, size * opts.grimeBottom);
  }
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface RetroTextures {
  sandFloor: THREE.CanvasTexture;
  sandWall: THREE.CanvasTexture;
  sandWallTrim: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  metalDoor: THREE.CanvasTexture;
  tunnelBrick: THREE.CanvasTexture;
  cobbleFloor: THREE.CanvasTexture;
  brickWall: THREE.CanvasTexture;
  stonePlaster: THREE.CanvasTexture;
  pillarStone: THREE.CanvasTexture;
  warehouseMetal: THREE.CanvasTexture;
  slateRoof: THREE.CanvasTexture;
  siteADecal: THREE.CanvasTexture;
  siteBDecal: THREE.CanvasTexture;
  buyZoneDecal: THREE.CanvasTexture;
  // Additional detail textures & full PBR sets
  terracottaRoof: THREE.CanvasTexture;
  awningDesert: THREE.CanvasTexture;
  awningAltstadt: THREE.CanvasTexture;
  drainGrate: THREE.CanvasTexture;
  sandbagTex: THREE.CanvasTexture;
  sandDriftDecal: THREE.CanvasTexture;
  plasterPatchDecal: THREE.CanvasTexture;
  puddleDecal: THREE.CanvasTexture;
  dirtWearDecal: THREE.CanvasTexture;
  wallGrimeDecal: THREE.CanvasTexture;
  shopShutter: THREE.CanvasTexture;
  windowShutter: THREE.CanvasTexture;
  ivyDecal: THREE.CanvasTexture;
  desertBanner: THREE.CanvasTexture;
  desertRoofStone: THREE.CanvasTexture;
  desertCarpet: THREE.CanvasTexture;
  desertCobbleDecal: THREE.CanvasTexture;
  desertWindowLattice: THREE.CanvasTexture;
  desertArchAlcove: THREE.CanvasTexture;
  // Harbor ("Hafen") textures
  harborConcrete: THREE.CanvasTexture;
  harborQuayWall: THREE.CanvasTexture;
  containerRed: THREE.CanvasTexture;
  containerBlue: THREE.CanvasTexture;
  containerYellow: THREE.CanvasTexture;
  dockPlanks: THREE.CanvasTexture;
  harborWater: THREE.CanvasTexture;
  pbr: {
    sandFloor: PbrTextureSet;
    sandWall: PbrTextureSet;
    sandWallTrim: PbrTextureSet;
    desertRoofStone: PbrTextureSet;
    crateWood: PbrTextureSet;
    metalDoor: PbrTextureSet;
    tunnelBrick: PbrTextureSet;
    cobbleFloor: PbrTextureSet;
    brickWall: PbrTextureSet;
    stonePlaster: PbrTextureSet;
    pillarStone: PbrTextureSet;
    warehouseMetal: PbrTextureSet;
    slateRoof: PbrTextureSet;
    terracottaRoof: PbrTextureSet;
    sandbag: PbrTextureSet;
    harborConcrete: PbrTextureSet;
    harborQuayWall: PbrTextureSet;
    containerRed: PbrTextureSet;
    containerBlue: PbrTextureSet;
    containerYellow: PbrTextureSet;
    dockPlanks: PbrTextureSet;
    harborWater: PbrTextureSet;
  };
}

function makePair(size = 256): {
  c: HTMLCanvasElement;
  h: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  hctx: CanvasRenderingContext2D;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const h = document.createElement('canvas');
  h.width = size;
  h.height = size;
  return { c, h, ctx: c.getContext('2d')!, hctx: h.getContext('2d')! };
}

export function createRetroTextures(): RetroTextures {
  const S = 256;

  // =========================================================================
  // 1. DESERT PACKED SAND, DUSTY EARTH & SCATTERED STONES FLOOR (256x256 PBR)
  // =========================================================================
  const sandFloorPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(101);
    const noiseLo = makeTileNoise(103, 6);
    const noiseHi = makeTileNoise(107, 14);

    // Rich organic compacted desert earth & warm ochre sand base (no boxy grid!)
    const step = 4;
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        const n1 = noiseLo((x / S) * 6, (y / S) * 6);
        const n2 = noiseHi((x / S) * 14, (y / S) * 14);
        // Subtle wind-swept sand ripple modulation
        const ripple = Math.sin((y / S) * Math.PI * 10 + n1 * 3.8) * 0.5 + 0.5;
        const v = n1 * 0.52 + n2 * 0.28 + ripple * 0.2;
        const r = Math.round(156 + v * 46);
        const g = Math.round(122 + v * 40);
        const b = Math.round(78 + v * 30);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, step, step);

        const hv = Math.round(92 + v * 96);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x, y, step, step);
      }
    }

    // Scattered half-buried irregular sandstone paving slabs (organic, not uniform grid)
    for (let i = 0; i < 14; i++) {
      const sx = rand() * S;
      const sy = rand() * S;
      const sw = 18 + rand() * 26;
      const sh = 14 + rand() * 20;
      const tone = rand();
      ctx.fillStyle = tone > 0.5 ? 'rgba(178,148,104,0.55)' : 'rgba(148,118,78,0.5)';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = 'rgba(232,208,166,0.22)';
      ctx.fillRect(sx, sy, sw, 2);
      ctx.fillStyle = 'rgba(74,54,30,0.25)';
      ctx.fillRect(sx, sy + sh - 2, sw, 2);
      hctx.fillStyle = 'rgba(205,205,205,0.48)';
      hctx.fillRect(sx, sy, sw, sh);
    }

    // Small gravel & desert pebbles
    for (let i = 0; i < 180; i++) {
      const px = rand() * S;
      const py = rand() * S;
      const pr = 1 + rand() * 2.4;
      ctx.fillStyle = rand() > 0.45 ? '#856942' : '#d6ba8a';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      hctx.fillStyle = '#e0e0e0';
      hctx.beginPath();
      hctx.arc(px, py, pr, 0, Math.PI * 2);
      hctx.fill();
    }

    applySurfaceWeathering(ctx, hctx, S, 109, {
      lightRGBA: 'rgba(242,220,178,0.12)',
      darkRGBA: 'rgba(72,52,28,0.16)',
      speckCount: 3200,
      cracks: 3,
    });

    const rx = 16;
    const ry = 16;
    return {
      map: finalizeColorTexture(c, rx, ry),
      normalMap: heightCanvasToNormal(h, 2.4, rx, ry),
      roughnessMap: heightCanvasToRoughness(h, 0.84, 0.98, rx, ry),
    };
  })();

  // =========================================================================
  // 2. SUN-BAKED LIME STUCCO & SANDSTONE WALL WITH STONE PLINTH (256x256 PBR)
  // =========================================================================
  const sandWallPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(202);
    // Distinct warm cream-ivory stucco plaster (clearly lighter/cooler than dusty sand floor)
    ctx.fillStyle = '#e2d2b2';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#c8c8c8';
    hctx.fillRect(0, 0, S, S);

    // Subtle lime-plaster trowel variation & organic sun-baked mottling
    const plasterNoise = makeTileNoise(204, 6);
    const fineNoise = makeTileNoise(207, 12);
    for (let y = 0; y < 190; y += 4) {
      for (let x = 0; x < S; x += 4) {
        const n1 = plasterNoise((x / S) * 6, (y / S) * 6);
        const n2 = fineNoise((x / S) * 12, (y / S) * 12);
        const shift = Math.round((n1 * 0.65 + n2 * 0.35 - 0.5) * 26);
        ctx.fillStyle = `rgb(${224 + shift},${208 + shift},${176 + shift})`;
        ctx.fillRect(x, y, 4, 4);
        const hv = Math.round(188 + (n2 - 0.5) * 28);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x, y, 4, 4);
      }
    }

    // Soft organic weathered plaster wash (no repeating hard-edged rectangles)
    for (let p = 0; p < 5; p++) {
      const px = rand() * S;
      const py = 24 + rand() * 140;
      const pr = 22 + rand() * 34;
      const g = ctx.createRadialGradient(px, py, 4, px, py, pr);
      g.addColorStop(0, p % 2 === 0 ? 'rgba(186,154,110,0.32)' : 'rgba(244,234,210,0.28)');
      g.addColorStop(1, 'rgba(186,154,110,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle upper cornice weathering band
    const topGrad = ctx.createLinearGradient(0, 0, 0, 22);
    topGrad.addColorStop(0, 'rgba(116,92,62,0.34)');
    topGrad.addColorStop(1, 'rgba(116,92,62,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, S, 22);

    // Lower cut-stone wainscoting / baseboard band (dark warm stone for strong grounding)
    ctx.fillStyle = '#8b704c';
    ctx.fillRect(0, 192, S, 64);
    hctx.fillStyle = '#dadada';
    hctx.fillRect(0, 192, S, 64);
    // Molded ledge separating stucco from stone plinth
    ctx.fillStyle = '#634d32';
    ctx.fillRect(0, 189, S, 5);
    ctx.fillStyle = '#efe0be';
    ctx.fillRect(0, 185, S, 4);
    hctx.fillStyle = '#ffffff';
    hctx.fillRect(0, 186, S, 6);
    hctx.fillStyle = '#383838';
    hctx.fillRect(0, 192, S, 3);

    // Baseboard ashlar stone blocks
    for (let x = 0; x < S; x += 42) {
      ctx.fillStyle = 'rgba(52,38,22,0.5)';
      ctx.fillRect(x, 194, 2, 62);
      hctx.fillStyle = '#444444';
      hctx.fillRect(x, 194, 2, 62);
    }

    // Subtle vertical rainwater streaks from top
    for (let s = 0; s < 16; s++) {
      const sx = rand() * S;
      const sh = 35 + rand() * 90;
      const g = ctx.createLinearGradient(0, 0, 0, sh);
      g.addColorStop(0, 'rgba(72,54,32,0.24)');
      g.addColorStop(1, 'rgba(72,54,32,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx, 0, 2 + rand() * 4, sh);
    }

    applySurfaceWeathering(ctx, hctx, S, 209, {
      lightRGBA: 'rgba(255,248,228,0.12)',
      darkRGBA: 'rgba(68,48,26,0.14)',
      speckCount: 2200,
      grimeBottom: 0.24,
      cracks: 6,
    });

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.3, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.72, 0.94, 1, 1),
    };
  })();

  // =========================================================================
  // 3. SANDSTONE PARAPET / TRIM WALL WITH FRIEZE & BLIND ARCH (256x256 PBR)
  // =========================================================================
  const sandWallTrimPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(303);
    ctx.fillStyle = '#c4a678';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#b0b0b0';
    hctx.fillRect(0, 0, S, S);

    // Top cornice & geometric desert frieze
    ctx.fillStyle = '#8b6f47';
    ctx.fillRect(0, 0, S, 26);
    ctx.fillStyle = '#dfC69a';
    ctx.fillRect(0, 26, S, 5);
    hctx.fillStyle = '#ececec';
    hctx.fillRect(0, 0, S, 28);
    // Dentil molding blocks
    for (let x = 4; x < S; x += 16) {
      ctx.fillStyle = '#6c5434';
      ctx.fillRect(x, 14, 9, 10);
      hctx.fillStyle = '#707070';
      hctx.fillRect(x, 14, 9, 10);
    }

    // Bottom plinth
    ctx.fillStyle = '#8d724b';
    ctx.fillRect(0, 220, S, 36);
    ctx.fillStyle = '#675032';
    ctx.fillRect(0, 217, S, 4);
    hctx.fillStyle = '#dcdcdc';
    hctx.fillRect(0, 220, S, 36);

    // Stone courses in middle field
    for (let row = 0; row < 6; row++) {
      const y = 34 + row * 30;
      ctx.fillStyle = 'rgba(105,82,52,0.35)';
      ctx.fillRect(0, y, S, 2);
      hctx.fillStyle = '#666666';
      hctx.fillRect(0, y, S, 2);
      const off = (row % 2) * 32;
      for (let x = off; x < S; x += 64) {
        ctx.fillRect(x, y, 2, 30);
        hctx.fillRect(x, y, 2, 30);
      }
    }

    // Recessed arched window / mashrabiya lattice motif
    ctx.fillStyle = '#7d6442';
    ctx.fillRect(92, 68, 72, 98);
    hctx.fillStyle = '#dcdcdc';
    hctx.fillRect(92, 68, 72, 98);

    ctx.fillStyle = '#33291d';
    ctx.fillRect(102, 80, 52, 78);
    hctx.fillStyle = '#181818';
    hctx.fillRect(102, 80, 52, 78);

    // Wooden lattice bars inside recess
    ctx.fillStyle = '#5c462e';
    for (let lx = 110; lx < 152; lx += 10) ctx.fillRect(lx, 80, 3, 78);
    for (let ly = 92; ly < 156; ly += 14) ctx.fillRect(102, ly, 52, 3);
    hctx.fillStyle = '#888888';
    for (let lx = 110; lx < 152; lx += 10) hctx.fillRect(lx, 80, 3, 78);

    // Stone sill
    ctx.fillStyle = '#d8be92';
    ctx.fillRect(88, 160, 80, 10);
    hctx.fillStyle = '#ffffff';
    hctx.fillRect(88, 160, 80, 10);

    applySurfaceWeathering(ctx, hctx, S, 311, {
      lightRGBA: 'rgba(255,240,210,0.12)',
      darkRGBA: 'rgba(55,38,20,0.15)',
      speckCount: 2000,
      grimeBottom: 0.18,
      cracks: 4,
    });
    void rand;

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.6, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.72, 0.94, 1, 1),
    };
  })();

  // =========================================================================
  // 4. MILITARY WOODEN CRATE WITH IRON CORNERS & GRAIN (256x256 PBR)
  // =========================================================================
  const crateWoodPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(404);
    ctx.fillStyle = '#9a7142';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#a8a8a8';
    hctx.fillRect(0, 0, S, S);

    // Horizontal timber planks with tone variation
    for (let i = 0; i < 8; i++) {
      const y = i * 32;
      const t = rand();
      ctx.fillStyle = t > 0.6 ? '#a57a49' : t > 0.3 ? '#946b3e' : '#896236';
      ctx.fillRect(0, y + 2, S, 29);
      ctx.fillStyle = '#4e351a';
      ctx.fillRect(0, y, S, 3);
      hctx.fillStyle = '#303030';
      hctx.fillRect(0, y, S, 3);
    }

    // Wood grain streaks
    for (let i = 0; i < 1600; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const len = 8 + rand() * 24;
      const bright = rand() > 0.5;
      ctx.fillStyle = bright ? 'rgba(225,186,128,0.16)' : 'rgba(42,24,10,0.22)';
      ctx.fillRect(x, y, len, 1.5);
      hctx.fillStyle = bright ? 'rgba(235,235,235,0.1)' : 'rgba(40,40,40,0.14)';
      hctx.fillRect(x, y, len, 1.5);
    }

    // Raised outer wooden frame & diagonal brace
    ctx.strokeStyle = '#755029';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, S - 24, S - 24);
    hctx.strokeStyle = '#ececec';
    hctx.lineWidth = 24;
    hctx.strokeRect(12, 12, S - 24, S - 24);

    // Inner bevel shadow around frame
    ctx.strokeStyle = '#4a3117';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, S - 48, S - 48);
    hctx.strokeStyle = '#282828';
    hctx.lineWidth = 3;
    hctx.strokeRect(24, 24, S - 48, S - 48);

    // Diagonal brace
    ctx.strokeStyle = '#7e572e';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(28, 28);
    ctx.lineTo(S - 28, S - 28);
    ctx.stroke();
    hctx.strokeStyle = '#dcdcdc';
    hctx.lineWidth = 20;
    hctx.beginPath();
    hctx.moveTo(28, 28);
    hctx.lineTo(S - 28, S - 28);
    hctx.stroke();

    // Dark iron corner brackets + nail heads
    const corners: Array<[number, number]> = [
      [0, 0],
      [S - 26, 0],
      [0, S - 26],
      [S - 26, S - 26],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#3b3e40';
      ctx.fillRect(cx, cy, 26, 26);
      ctx.fillStyle = '#62686b';
      ctx.fillRect(cx + 2, cy + 2, 22, 2);
      hctx.fillStyle = '#ffffff';
      hctx.fillRect(cx, cy, 26, 26);
    }

    // Military cargo stencil mark
    ctx.fillStyle = 'rgba(38,26,14,0.72)';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('M-04', 42, 212);
    ctx.fillRect(42, 218, 54, 4);

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.0, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.8, 0.96, 1, 1),
    };
  })();

  // =========================================================================
  // 5. HEAVY RIVETED METAL DOUBLE-DOOR (256x256 PBR)
  // =========================================================================
  const metalDoorPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(505);
    ctx.fillStyle = '#516063';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#c0c0c0';
    hctx.fillRect(0, 0, S, S);

    // Outer heavy steel frame
    ctx.strokeStyle = '#323d3f';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, S - 16, S - 16);
    hctx.strokeStyle = '#f0f0f0';
    hctx.lineWidth = 16;
    hctx.strokeRect(8, 8, S - 16, S - 16);

    // Recessed stamped panels
    const panels: Array<[number, number, number, number]> = [
      [28, 28, 200, 88],
      [28, 134, 200, 92],
    ];
    for (const [px, py, pw, ph] of panels) {
      ctx.fillStyle = '#3d494b';
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = '#68797c';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
      hctx.fillStyle = '#606060';
      hctx.fillRect(px, py, pw, ph);
    }

    // Raised rivets along border
    for (let i = 24; i <= S - 24; i += 26) {
      for (const [rx, ry] of [
        [i, 12],
        [i, S - 12],
        [12, i],
        [S - 12, i],
      ]) {
        ctx.fillStyle = '#707e80';
        ctx.beginPath();
        ctx.arc(rx, ry, 3, 0, Math.PI * 2);
        ctx.fill();
        hctx.fillStyle = '#ffffff';
        hctx.beginPath();
        hctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
        hctx.fill();
      }
    }

    // Rust drips & bare steel scratches
    for (let i = 0; i < 40; i++) {
      const rx = rand() * S;
      const ry = rand() * S;
      ctx.fillStyle = 'rgba(138,68,32,0.28)';
      ctx.fillRect(rx, ry, 3 + rand() * 10, 8 + rand() * 24);
    }
    for (let i = 0; i < 1600; i++) {
      const x = rand() * S;
      const y = rand() * S;
      ctx.fillStyle = rand() > 0.78 ? 'rgba(148,78,38,0.28)' : 'rgba(215,232,235,0.1)';
      ctx.fillRect(x, y, 2, 2);
    }

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.4, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.35, 0.78, 1, 1),
    };
  })();

  // =========================================================================
  // 6. TUNNEL STONE / DARK WARM BRICK (256x256 PBR)
  // =========================================================================
  const tunnelBrickPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(606);
    ctx.fillStyle = '#473c2f';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#282828';
    hctx.fillRect(0, 0, S, S);

    for (let row = 0; row < 10; row++) {
      const y = Math.floor((row * S) / 10);
      const bh = Math.floor(S / 10);
      const off = (row % 2) * 32;
      for (let col = -1; col < 5; col++) {
        const x = col * 64 + off;
        const t = rand();
        ctx.fillStyle =
          t > 0.7 ? '#88745d' : t > 0.4 ? '#786651' : t > 0.15 ? '#695846' : '#5f4f3f';
        ctx.fillRect(x + 3, y + 3, 58, bh - 5);
        ctx.fillStyle = 'rgba(215,195,165,0.12)';
        ctx.fillRect(x + 3, y + 3, 58, 2);

        const hv = Math.round(145 + t * 75);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + 3, y + 3, 58, bh - 5);
      }
    }

    applySurfaceWeathering(ctx, hctx, S, 611, {
      lightRGBA: 'rgba(210,190,160,0.12)',
      darkRGBA: 'rgba(24,18,12,0.22)',
      speckCount: 2200,
      grimeBottom: 0.28,
      cracks: 4,
    });

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 3.0, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.7, 0.96, 1, 1),
    };
  })();

  // =========================================================================
  // 7. EUROPEAN WORN BASALT COBBLESTONE COURTYARD FLOOR (256x256 PBR)
  // =========================================================================
  const cobbleFloorPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(711);
    ctx.fillStyle = '#292d2c';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#1c1c1c';
    hctx.fillRect(0, 0, S, S);

    const rows = 10;
    const rowH = S / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const off = (r % 2) * 18;
      for (let col = -1; col < 8; col++) {
        const cw = 34 + Math.floor((rand() - 0.5) * 6);
        const x = col * 36 + off;
        const tone = rand();
        ctx.fillStyle =
          tone > 0.78
            ? '#6c7072'
            : tone > 0.5
            ? '#5a5e61'
            : tone > 0.24
            ? '#4d5154'
            : '#635c54';
        ctx.fillRect(x + 2, y + 2, cw - 4, rowH - 4);
        // Rounded worn top-left stone bevel highlight
        ctx.fillStyle = 'rgba(218,225,230,0.16)';
        ctx.fillRect(x + 3, y + 3, cw - 7, 3);
        ctx.fillStyle = 'rgba(18,20,22,0.28)';
        ctx.fillRect(x + 2, y + rowH - 5, cw - 4, 3);

        const hv = Math.round(145 + tone * 85);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + 3, y + 3, cw - 6, rowH - 6);
        hctx.fillStyle = '#f2f2f2';
        hctx.fillRect(x + 6, y + 5, cw - 12, rowH - 11);
      }
    }

    // Moss & damp wear in cobblestone crevices
    for (let i = 0; i < 520; i++) {
      const x = rand() * S;
      const y = rand() * S;
      ctx.fillStyle = rand() > 0.58 ? 'rgba(62,92,48,0.32)' : 'rgba(18,22,24,0.24)';
      ctx.fillRect(x, y, 3, 3);
    }

    applySurfaceWeathering(ctx, hctx, S, 719, {
      lightRGBA: 'rgba(210,218,224,0.1)',
      darkRGBA: 'rgba(16,20,22,0.2)',
      speckCount: 2600,
    });

    const rx = 18;
    const ry = 18;
    return {
      map: finalizeColorTexture(c, rx, ry),
      normalMap: heightCanvasToNormal(h, 2.7, rx, ry),
      roughnessMap: heightCanvasToRoughness(h, 0.56, 0.94, rx, ry),
    };
  })();

  // =========================================================================
  // 8. WEATHERED EUROPEAN RED-OCHRE BRICK WALL (256x256 PBR)
  // =========================================================================
  const brickWallPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(722);
    ctx.fillStyle = '#5c524a';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#303030';
    hctx.fillRect(0, 0, S, S);

    // 14 brick courses above stone wainscoting
    for (let row = 0; row < 14; row++) {
      const y = row * 14;
      const off = (row % 2) * 24;
      for (let col = -1; col < 7; col++) {
        const x = col * 48 + off;
        const t = rand();
        ctx.fillStyle =
          t > 0.72
            ? '#a35641'
            : t > 0.42
            ? '#8e4836'
            : t > 0.16
            ? '#7c3e2e'
            : '#ab654c';
        ctx.fillRect(x + 2, y + 2, 44, 11);
        ctx.fillStyle = 'rgba(245,215,190,0.12)';
        ctx.fillRect(x + 2, y + 2, 44, 2);

        const hv = Math.round(155 + t * 65);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + 2, y + 2, 44, 11);
      }
    }

    // Cut-granite wainscoting band
    ctx.fillStyle = '#656763';
    ctx.fillRect(0, 196, S, 60);
    ctx.fillStyle = '#40423f';
    ctx.fillRect(0, 193, S, 5);
    ctx.fillStyle = '#8b8e88';
    ctx.fillRect(0, 190, S, 3);
    hctx.fillStyle = '#e0e0e0';
    hctx.fillRect(0, 192, S, 64);
    for (let x = 0; x < S; x += 64) {
      ctx.fillStyle = '#3a3c39';
      ctx.fillRect(x, 198, 3, 58);
      hctx.fillStyle = '#404040';
      hctx.fillRect(x, 198, 3, 58);
    }

    applySurfaceWeathering(ctx, hctx, S, 729, {
      lightRGBA: 'rgba(240,218,196,0.11)',
      darkRGBA: 'rgba(28,18,14,0.18)',
      speckCount: 2200,
      grimeBottom: 0.22,
      cracks: 3,
    });

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.8, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.72, 0.95, 1, 1),
    };
  })();

  // =========================================================================
  // 9. EUROPEAN PLASTER & STONE TRIM FACADE (256x256 PBR)
  // =========================================================================
  const stonePlasterPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(733);
    ctx.fillStyle = '#c2b7a0';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#b4b4b4';
    hctx.fillRect(0, 0, S, S);

    // Subtle warm lime-plaster color variation & exposed masonry flecks
    for (let i = 0; i < 6; i++) {
      const px = rand() * S;
      const py = 36 + rand() * 150;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(182,158,128,0.28)' : 'rgba(232,224,204,0.25)';
      ctx.fillRect(px, py, 32 + rand() * 48, 22 + rand() * 34);
    }

    // Carved stone top cornice & bottom plinth
    ctx.fillStyle = '#757770';
    ctx.fillRect(0, 0, S, 26);
    ctx.fillRect(0, 214, S, 42);
    ctx.fillStyle = '#50524d';
    ctx.fillRect(0, 26, S, 4);
    ctx.fillRect(0, 211, S, 4);
    ctx.fillStyle = '#999b93';
    ctx.fillRect(0, 22, S, 4);
    hctx.fillStyle = '#e6e6e6';
    hctx.fillRect(0, 0, S, 26);
    hctx.fillRect(0, 214, S, 42);

    // Subtle stone quoins / vertical seam
    for (let y = 30; y < 210; y += 26) {
      ctx.fillStyle = 'rgba(120,115,104,0.22)';
      ctx.fillRect(0, y, S, 1.5);
    }

    applySurfaceWeathering(ctx, hctx, S, 739, {
      lightRGBA: 'rgba(255,250,235,0.12)',
      darkRGBA: 'rgba(42,38,32,0.15)',
      speckCount: 2000,
      grimeBottom: 0.2,
      cracks: 5,
    });

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.2, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.72, 0.94, 1, 1),
    };
  })();

  // =========================================================================
  // 10. CARVED GREY ASHLAR LIMESTONE (256x256 PBR)
  // =========================================================================
  const pillarStonePbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(744);
    ctx.fillStyle = '#575a55';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#2a2a2a';
    hctx.fillRect(0, 0, S, S);

    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      const off = (row % 2) * 64;
      for (let col = -1; col < 3; col++) {
        const x = col * 128 + off;
        const t = rand();
        ctx.fillStyle = t > 0.65 ? '#969890' : t > 0.3 ? '#888a83' : '#7d8079';
        ctx.fillRect(x + 3, y + 3, 122, 58);
        ctx.fillStyle = 'rgba(240,242,236,0.22)';
        ctx.fillRect(x + 3, y + 3, 122, 4);
        ctx.fillStyle = 'rgba(35,38,36,0.22)';
        ctx.fillRect(x + 3, y + 57, 122, 4);

        const hv = Math.round(170 + t * 50);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + 3, y + 3, 122, 58);
      }
    }

    applySurfaceWeathering(ctx, hctx, S, 749, {
      lightRGBA: 'rgba(240,242,238,0.12)',
      darkRGBA: 'rgba(35,38,36,0.17)',
      speckCount: 2200,
      cracks: 4,
    });

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.7, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.64, 0.92, 1, 1),
    };
  })();

  // =========================================================================
  // 11. CORRUGATED WAREHOUSE STEEL & SHIPPING CONTAINERS (256x256 PBR)
  // =========================================================================
  const warehouseMetalPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(755);
    ctx.fillStyle = '#465865';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, S, S);

    // Sinusoidal corrugated ribs
    for (let x = 0; x < S; x++) {
      const wave = Math.sin((x / 16) * Math.PI * 2);
      const shade = Math.round(wave * 24);
      const r = Math.max(0, Math.min(255, 70 + shade));
      const g = Math.max(0, Math.min(255, 89 + shade));
      const b = Math.max(0, Math.min(255, 102 + shade));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, 0, 1, S);

      const hv = Math.round(128 + wave * 96);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, 0, 1, S);
    }

    // Structural frame border & cross-seam
    ctx.strokeStyle = '#29353e';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, S - 14, S - 14);
    hctx.strokeStyle = '#ececec';
    hctx.lineWidth = 14;
    hctx.strokeRect(7, 7, S - 14, S - 14);

    // Rust & grime speckles
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = 'rgba(138,72,36,0.26)';
      ctx.fillRect(rand() * S, rand() * S, 4 + rand() * 8, 12 + rand() * 30);
    }
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.78 ? 'rgba(142,76,40,0.28)' : 'rgba(20,28,34,0.16)';
      ctx.fillRect(rand() * S, rand() * S, 2, 2);
    }

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.8, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.38, 0.82, 1, 1),
    };
  })();

  // =========================================================================
  // 12. SLATE / INDUSTRIAL WAREHOUSE ROOF DECK (256x256 PBR)
  // =========================================================================
  const slateRoofPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(766);
    ctx.fillStyle = '#484d52';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#909090';
    hctx.fillRect(0, 0, S, S);

    // Recessed coffered ceiling bays + heavy steel beams
    ctx.fillStyle = '#31363b';
    hctx.fillStyle = '#ececec';
    for (let y = 0; y < S; y += 64) {
      ctx.fillRect(0, y, S, 10);
      hctx.fillRect(0, y, S, 10);
    }
    for (let x = 0; x < S; x += 128) {
      ctx.fillRect(x, 0, 8, S);
      hctx.fillRect(x, 0, 8, S);
    }
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(190,198,204,0.1)' : 'rgba(18,22,26,0.18)';
      ctx.fillRect(rand() * S, rand() * S, 2, 2);
    }

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.5, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.55, 0.88, 1, 1),
    };
  })();

  // =========================================================================
  // 13. MEDITERRANEAN TERRACOTTA ROOF TILES (256x256 PBR)
  // =========================================================================
  const terracottaRoofPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(811);
    ctx.fillStyle = '#733b28';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#404040';
    hctx.fillRect(0, 0, S, S);

    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      for (let col = 0; col < 12; col++) {
        const x = col * (S / 12);
        const w = S / 12;
        const t = rand();
        ctx.fillStyle = t > 0.65 ? '#b35b3d' : t > 0.3 ? '#9f4d32' : '#8d432c';
        ctx.fillRect(x + 1, y + 2, w - 2, 28);
        ctx.fillStyle = 'rgba(255,205,170,0.18)';
        ctx.fillRect(x + w * 0.35, y + 2, w * 0.3, 28);
        ctx.fillStyle = 'rgba(40,16,8,0.35)';
        ctx.fillRect(x, y + 28, w, 4);

        hctx.fillStyle = '#d8d8d8';
        hctx.fillRect(x + 2, y + 2, w - 4, 26);
        hctx.fillStyle = '#ffffff';
        hctx.fillRect(x + w * 0.35, y + 2, w * 0.3, 26);
      }
    }
    return {
      map: finalizeColorTexture(c, 2, 2),
      normalMap: heightCanvasToNormal(h, 2.8, 2, 2),
      roughnessMap: heightCanvasToRoughness(h, 0.65, 0.9, 2, 2),
    };
  })();

  // =========================================================================
  // 14. WOVEN SANDBAG BURLAP (128x128 PBR)
  // =========================================================================
  const sandbagPbr = (() => {
    const { c, h, ctx, hctx } = makePair(128);
    const rand = makeSeededRand(822);
    ctx.fillStyle = '#b49a6c';
    ctx.fillRect(0, 0, 128, 128);
    hctx.fillStyle = '#989898';
    hctx.fillRect(0, 0, 128, 128);

    // Woven burlap crosshatch
    for (let y = 0; y < 128; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(92,72,44,0.22)' : 'rgba(235,215,175,0.14)';
      ctx.fillRect(0, y, 128, 2);
      hctx.fillStyle = y % 8 === 0 ? '#707070' : '#c8c8c8';
      hctx.fillRect(0, y, 128, 2);
    }
    for (let x = 0; x < 128; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(92,72,44,0.2)' : 'rgba(235,215,175,0.12)';
      ctx.fillRect(x, 0, 2, 128);
    }
    // Center seam stitching
    ctx.fillStyle = '#6c5434';
    ctx.fillRect(0, 62, 128, 3);
    hctx.fillStyle = '#383838';
    hctx.fillRect(0, 62, 128, 3);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(240,220,180,0.12)' : 'rgba(60,44,24,0.14)';
      ctx.fillRect(rand() * 128, rand() * 128, 2, 2);
    }
    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.2, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.85, 0.98, 1, 1),
    };
  })();

  // =========================================================================
  // 15. STRIPED MARKET / CAFÉ AWNING FABRICS
  // =========================================================================
  const makeAwning = (colA: string, colB: string, seed: number) => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(seed);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? colA : colB;
      ctx.fillRect(i * 16, 0, 16, 128);
    }
    // Subtle sun-fade & fabric weave
    for (let y = 0; y < 128; y += 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y, 128, 1);
    }
    for (let i = 0; i < 450; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,245,220,0.1)' : 'rgba(40,28,16,0.1)';
      ctx.fillRect(rand() * 128, rand() * 128, 2, 2);
    }
    return finalizeColorTexture(c, 1, 1);
  };
  const awningDesert = makeAwning('#a84d2c', '#dfcba4', 831);
  const awningAltstadt = makeAwning('#2c5840', '#dfd5be', 832);

  // =========================================================================
  // 16. CAST-IRON STORM DRAIN GRATE
  // =========================================================================
  const drainGrate = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#5c5f5a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#25282a';
    ctx.fillRect(10, 10, 108, 108);
    // Dark void slots
    ctx.fillStyle = '#0d1012';
    for (let x = 18; x < 110; x += 12) {
      ctx.fillRect(x, 18, 6, 42);
      ctx.fillRect(x, 68, 6, 42);
    }
    ctx.strokeStyle = '#4c5256';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, 104, 104);
    return finalizeColorTexture(c, 1, 1, true);
  })();

  // =========================================================================
  // 17. FEATHERED SAND DRIFT & PLASTER PATCH DECALS (breaks up flat floors/walls)
  // =========================================================================
  const sandDriftDecal = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(841);
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0, 'rgba(218, 190, 138, 0.72)');
    grad.addColorStop(0.6, 'rgba(202, 172, 122, 0.38)');
    grad.addColorStop(1, 'rgba(202, 172, 122, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 360; i++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * 54;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(242,222,178,0.22)' : 'rgba(130,104,64,0.18)';
      ctx.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2, 2);
    }
    return finalizeColorTexture(c, 1, 1, true);
  })();

  const plasterPatchDecal = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(842);
    const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 58);
    grad.addColorStop(0, 'rgba(98, 72, 52, 0.45)');
    grad.addColorStop(0.65, 'rgba(84, 64, 48, 0.22)');
    grad.addColorStop(1, 'rgba(84, 64, 48, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    // Faint exposed brick hints inside chipped plaster patch
    ctx.fillStyle = 'rgba(130, 68, 48, 0.28)';
    for (let row = 0; row < 4; row++) {
      const y = 38 + row * 12;
      for (let col = 0; col < 3; col++) {
        if (rand() > 0.35) {
          ctx.fillRect(32 + col * 22 + (row % 2) * 8, y, 18, 8);
        }
      }
    }
    return finalizeColorTexture(c, 1, 1, true);
  })();

  // =========================================================================
  // 17B. RAINWATER PUDDLE, DIRT/WEAR & WALL GRIME DECALS
  // =========================================================================
  const puddleDecal = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(843);
    // Multi-lobe organic puddle silhouette
    const lobes: Array<[number, number, number]> = [
      [64, 64, 46],
      [44, 54, 28],
      [82, 72, 30],
      [56, 82, 24],
    ];
    for (const [lx, ly, lr] of lobes) {
      const grad = ctx.createRadialGradient(lx, ly, lr * 0.25, lx, ly, lr);
      grad.addColorStop(0, 'rgba(26, 38, 48, 0.78)');
      grad.addColorStop(0.7, 'rgba(34, 46, 56, 0.56)');
      grad.addColorStop(0.92, 'rgba(38, 48, 54, 0.22)');
      grad.addColorStop(1, 'rgba(38, 48, 54, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Faint sky reflection sheen inside puddle
    const sheen = ctx.createLinearGradient(28, 30, 98, 96);
    sheen.addColorStop(0, 'rgba(170, 206, 228, 0.28)');
    sheen.addColorStop(0.5, 'rgba(140, 178, 204, 0.14)');
    sheen.addColorStop(1, 'rgba(90, 120, 140, 0.04)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = 'source-over';
    void rand;
    return finalizeColorTexture(c, 1, 1, true);
  })();

  const dirtWearDecal = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(844);
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(36, 30, 24, 0.46)');
    grad.addColorStop(0.6, 'rgba(42, 36, 28, 0.24)');
    grad.addColorStop(1, 'rgba(42, 36, 28, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 320; i++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * 54;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(26,22,18,0.22)' : 'rgba(92,78,58,0.16)';
      ctx.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2 + rand() * 2, 2);
    }
    return finalizeColorTexture(c, 1, 1, true);
  })();

  const wallGrimeDecal = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(845);
    // Vertical rainwater streaks & bottom damp stain
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 128);
    baseGrad.addColorStop(0, 'rgba(34, 28, 22, 0.34)');
    baseGrad.addColorStop(0.45, 'rgba(34, 28, 22, 0.08)');
    baseGrad.addColorStop(0.75, 'rgba(30, 26, 20, 0.14)');
    baseGrad.addColorStop(1, 'rgba(24, 20, 16, 0.44)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(10, 0, 108, 128);
    for (let i = 0; i < 24; i++) {
      const sx = 14 + rand() * 100;
      const sh = 30 + rand() * 88;
      const sg = ctx.createLinearGradient(0, 0, 0, sh);
      sg.addColorStop(0, 'rgba(28, 22, 16, 0.32)');
      sg.addColorStop(1, 'rgba(28, 22, 16, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx, 0, 2 + rand() * 4, sh);
    }
    // Soft horizontal edge fade so decal blends cleanly into walls
    ctx.globalCompositeOperation = 'destination-in';
    const mask = ctx.createLinearGradient(0, 0, 128, 0);
    mask.addColorStop(0, 'rgba(0,0,0,0)');
    mask.addColorStop(0.18, 'rgba(0,0,0,1)');
    mask.addColorStop(0.82, 'rgba(0,0,0,1)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = 'source-over';
    return finalizeColorTexture(c, 1, 1, true);
  })();

  // =========================================================================
  // 17C. CORRUGATED SHOP SHUTTER, ARCHED WINDOW, CLIMBING IVY & DESERT BANNER
  // =========================================================================
  const shopShutter = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(846);
    ctx.fillStyle = '#5c666a';
    ctx.fillRect(0, 0, 128, 128);
    // Horizontal rolling steel slats
    for (let y = 0; y < 128; y += 8) {
      ctx.fillStyle = '#707b80';
      ctx.fillRect(0, y, 128, 3);
      ctx.fillStyle = '#545e62';
      ctx.fillRect(0, y + 3, 128, 3);
      ctx.fillStyle = '#363d40';
      ctx.fillRect(0, y + 6, 128, 2);
    }
    // Center lock plate & bottom handle bar
    ctx.fillStyle = '#2d3336';
    ctx.fillRect(0, 114, 128, 14);
    ctx.fillStyle = '#8b959a';
    ctx.fillRect(48, 118, 32, 5);
    // Sun dust & rust weathering near bottom
    const dust = ctx.createLinearGradient(0, 76, 0, 128);
    dust.addColorStop(0, 'rgba(174,142,96,0)');
    dust.addColorStop(1, 'rgba(174,142,96,0.42)');
    ctx.fillStyle = dust;
    ctx.fillRect(0, 76, 128, 52);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = rand() > 0.65 ? 'rgba(130,68,34,0.22)' : 'rgba(20,24,26,0.16)';
      ctx.fillRect(rand() * 128, rand() * 128, 2 + rand() * 3, 2);
    }
    return finalizeColorTexture(c, 1, 1, true);
  })();

  const windowShutter = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    // Carved stone arch surround
    ctx.fillStyle = '#8d8f88';
    ctx.fillRect(0, 0, 128, 192);
    // Dark recessed interior glass with subtle arched top
    ctx.fillStyle = '#1b2630';
    ctx.beginPath();
    ctx.arc(64, 56, 44, Math.PI, 0);
    ctx.lineTo(108, 178);
    ctx.lineTo(20, 178);
    ctx.closePath();
    ctx.fill();
    // Subtle sky reflection gradient across panes
    const refl = ctx.createLinearGradient(20, 20, 108, 178);
    refl.addColorStop(0, 'rgba(148,186,216,0.24)');
    refl.addColorStop(0.5, 'rgba(84,112,136,0.1)');
    refl.addColorStop(1, 'rgba(20,28,36,0.05)');
    ctx.fillStyle = refl;
    ctx.fill();
    // Wooden window muntins / crossbars
    ctx.fillStyle = '#4e3c2b';
    ctx.fillRect(61, 14, 6, 164);
    ctx.fillRect(20, 62, 88, 6);
    ctx.fillRect(20, 118, 88, 6);
    // Stone arch outline & keystones
    ctx.strokeStyle = '#b4b6ae';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 56, 46, Math.PI, 0);
    ctx.stroke();
    return finalizeColorTexture(c, 1, 1, true);
  })();

  const ivyDecal = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(847);
    ctx.clearRect(0, 0, 128, 192);
    // Trailing woody vines
    ctx.strokeStyle = '#3b4a26';
    ctx.lineWidth = 2.5;
    for (let v = 0; v < 5; v++) {
      let vx = 24 + v * 20 + (rand() - 0.5) * 10;
      let vy = 4;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      const steps = 10 + Math.floor(rand() * 8);
      for (let s = 0; s < steps; s++) {
        vx += (rand() - 0.5) * 12;
        vy += 9 + rand() * 7;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }
    // Clustered overlapping ivy leaves (heavier at top, tapering down)
    for (let i = 0; i < 220; i++) {
      const t = rand();
      const ly = t * t * 180;
      const spread = 56 * (1 - ly / 220);
      const lx = 64 + (rand() - 0.5) * 2 * spread;
      const lr = 4 + rand() * 5.5;
      const shade = rand();
      ctx.fillStyle =
        shade > 0.68 ? '#4c7532' : shade > 0.34 ? '#385c24' : '#29471b';
      ctx.beginPath();
      ctx.ellipse(lx, ly, lr, lr * 0.72, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    return finalizeColorTexture(c, 1, 1, true);
  })();

  const desertBanner = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(848);
    // Warm woven crimson-terracotta tapestry with ochre geometric trim
    ctx.fillStyle = '#9e3e28';
    ctx.fillRect(0, 0, 128, 192);
    ctx.fillStyle = '#d9b26a';
    ctx.fillRect(0, 14, 128, 12);
    ctx.fillRect(0, 160, 128, 12);
    ctx.fillStyle = '#2d4759';
    ctx.fillRect(10, 34, 108, 118);
    // Central geometric diamond motif
    ctx.fillStyle = '#e0bf7c';
    ctx.beginPath();
    ctx.moveTo(64, 48);
    ctx.lineTo(98, 93);
    ctx.lineTo(64, 138);
    ctx.lineTo(30, 93);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8442a';
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(84, 93);
    ctx.lineTo(64, 122);
    ctx.lineTo(44, 93);
    ctx.closePath();
    ctx.fill();
    // Subtle sun-faded fabric weave
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,240,210,0.1)' : 'rgba(32,18,12,0.12)';
      ctx.fillRect(rand() * 128, rand() * 192, 3, 2);
    }
    return finalizeColorTexture(c, 1, 1, true);
  })();

  // =========================================================================
  // 17D. DESERT ROOF SANDSTONE, KILIM CARPET, COBBLE PATCH, LATTICE WINDOW & ALCOVE
  // =========================================================================
  const desertRoofStonePbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(851);
    ctx.fillStyle = '#c4a87a';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#b4b4b4';
    hctx.fillRect(0, 0, S, S);

    // Dressed sandstone terrace blocks with staggered mortar joints (no windows!)
    const rows = 6;
    const rowH = S / rows;
    for (let row = 0; row < rows; row++) {
      const y = Math.floor(row * rowH);
      const bh = Math.ceil(rowH);
      const off = (row % 2) * 32;
      for (let col = -1; col < 5; col++) {
        const x = col * 64 + off;
        const tone = rand();
        ctx.fillStyle =
          tone > 0.68 ? '#cdb284' : tone > 0.34 ? '#c0a375' : '#b29466';
        ctx.fillRect(x + 2, y + 2, 60, bh - 4);
        ctx.fillStyle = 'rgba(244,228,194,0.18)';
        ctx.fillRect(x + 2, y + 2, 60, 2);
        ctx.fillStyle = 'rgba(72,54,32,0.28)';
        ctx.fillRect(x, y, 64, 2);
        ctx.fillRect(x, y, 2, bh);

        const hv = Math.round(165 + tone * 55);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + 2, y + 2, 60, bh - 4);
        hctx.fillStyle = '#505050';
        hctx.fillRect(x, y, 64, 2);
        hctx.fillRect(x, y, 2, bh);
      }
    }

    applySurfaceWeathering(ctx, hctx, S, 852, {
      lightRGBA: 'rgba(246,232,200,0.14)',
      darkRGBA: 'rgba(78,56,30,0.16)',
      speckCount: 2200,
      cracks: 5,
    });

    return {
      map: finalizeRetroTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.3, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.76, 0.95, 1, 1),
    };
  })();

  const desertCarpet = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(853);
    // Rich crimson-rust woven kilim base
    ctx.fillStyle = '#8e2d21';
    ctx.fillRect(0, 0, 128, 128);
    // Outer ochre & indigo border bands
    ctx.fillStyle = '#d4a656';
    ctx.fillRect(0, 8, 128, 8);
    ctx.fillRect(0, 112, 128, 8);
    ctx.fillStyle = '#243c52';
    ctx.fillRect(0, 20, 128, 14);
    ctx.fillRect(0, 94, 128, 14);
    // Stepped geometric medallions across center
    for (let x = 16; x < 128; x += 32) {
      ctx.fillStyle = '#e2c484';
      ctx.beginPath();
      ctx.moveTo(x, 42);
      ctx.lineTo(x + 12, 64);
      ctx.lineTo(x, 86);
      ctx.lineTo(x - 12, 64);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2b545a';
      ctx.beginPath();
      ctx.moveTo(x, 51);
      ctx.lineTo(x + 6, 64);
      ctx.lineTo(x, 77);
      ctx.lineTo(x - 6, 64);
      ctx.closePath();
      ctx.fill();
      // Small border diamonds
      ctx.fillStyle = '#e0b868';
      ctx.fillRect(x - 3, 24, 6, 6);
      ctx.fillRect(x - 3, 98, 6, 6);
    }
    // Woven thread texture
    for (let y = 0; y < 128; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,240,210,0.06)';
      ctx.fillRect(0, y, 128, 1);
    }
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,238,204,0.1)' : 'rgba(28,14,10,0.14)';
      ctx.fillRect(Math.floor(rand() * 128), Math.floor(rand() * 128), 2, 2);
    }
    return finalizeRetroTexture(c, 1, 1);
  })();

  const desertCobbleDecal = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(854);
    ctx.clearRect(0, 0, 128, 128);
    // Scattered weathered sandstone cobblestones clustered near center, fading to edges
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const cx = col * 16 + (row % 2) * 7 + (rand() - 0.5) * 3;
        const cy = row * 16 + (rand() - 0.5) * 3;
        const dist = Math.hypot(cx - 64, cy - 64);
        if (dist > 50 + rand() * 10) continue;
        const alpha = Math.max(0.15, 0.78 * (1 - dist / 62));
        const w = 11 + rand() * 4;
        const h = 10 + rand() * 4;
        const tone = rand();
        const r = Math.round(142 + tone * 34);
        const g = Math.round(118 + tone * 30);
        const b = Math.round(82 + tone * 22);
        ctx.fillStyle = `rgba(54,40,24,${(alpha * 0.58).toFixed(2)})`;
        ctx.fillRect(cx - 1, cy - 1, w + 2, h + 2);
        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(2)})`;
        ctx.fillRect(cx, cy, w, h);
        ctx.fillStyle = `rgba(235,214,174,${(alpha * 0.28).toFixed(2)})`;
        ctx.fillRect(cx, cy, w, 2);
      }
    }
    return finalizeRetroTexture(c, 1, 1, true);
  })();

  const desertWindowLattice = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    // Carved sandstone surround
    ctx.fillStyle = '#bda070';
    ctx.fillRect(0, 0, 128, 160);
    ctx.strokeStyle = '#7e633e';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 154);
    // Pointed/rounded arched dark shadow recess
    ctx.fillStyle = '#1e1812';
    ctx.beginPath();
    ctx.arc(64, 54, 42, Math.PI, 0);
    ctx.lineTo(106, 146);
    ctx.lineTo(22, 146);
    ctx.closePath();
    ctx.fill();
    // Carved wooden mashrabiya lattice bars
    ctx.fillStyle = '#6b492a';
    for (let x = 28; x <= 100; x += 12) {
      ctx.fillRect(x, 18, 4, 128);
    }
    for (let y = 32; y <= 136; y += 16) {
      ctx.fillRect(22, y, 84, 4);
    }
    // Cross-diagonal decorative wooden brace in arch
    ctx.strokeStyle = '#825b36';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(24, 54);
    ctx.lineTo(64, 16);
    ctx.lineTo(104, 54);
    ctx.stroke();
    // Stone arch outline
    ctx.strokeStyle = '#d6bc8e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 54, 45, Math.PI, 0);
    ctx.stroke();
    return finalizeRetroTexture(c, 1, 1, true);
  })();

  const desertArchAlcove = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    const rand = makeSeededRand(855);
    ctx.clearRect(0, 0, 128, 192);
    // Outer stone voussoir arch surround
    ctx.fillStyle = '#b49464';
    ctx.beginPath();
    ctx.arc(64, 62, 56, Math.PI, 0);
    ctx.lineTo(120, 190);
    ctx.lineTo(8, 190);
    ctx.closePath();
    ctx.fill();
    // Recessed shadowy sandstone interior
    const grad = ctx.createLinearGradient(0, 18, 0, 188);
    grad.addColorStop(0, '#3a2d1e');
    grad.addColorStop(0.45, '#5c4932');
    grad.addColorStop(1, '#7c6446');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(64, 62, 42, Math.PI, 0);
    ctx.lineTo(106, 184);
    ctx.lineTo(22, 184);
    ctx.closePath();
    ctx.fill();
    // Radial stone voussoir joint lines around arch
    ctx.strokeStyle = 'rgba(52,38,22,0.58)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 42, 62 + Math.sin(a) * 42);
      ctx.lineTo(64 + Math.cos(a) * 56, 62 + Math.sin(a) * 56);
      ctx.stroke();
    }
    // Horizontal side block joints
    for (let y = 78; y < 186; y += 22) {
      ctx.fillStyle = 'rgba(52,38,22,0.45)';
      ctx.fillRect(8, y, 14, 2);
      ctx.fillRect(106, y, 14, 2);
    }
    // Subtle weathering specks
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(240,220,180,0.12)' : 'rgba(32,22,12,0.16)';
      ctx.fillRect(12 + rand() * 104, 16 + rand() * 168, 2, 2);
    }
    return finalizeRetroTexture(c, 1, 1, true);
  })();

  // =========================================================================
  // 18. BOMBSITE A & B + BUY ZONE PAINTED FLOOR DECALS
  // =========================================================================
  const makeSiteDecal = (letter: string, color: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = color;
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 220, 220);
    ctx.fillStyle = color;
    ctx.font = 'bold 152px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 128, 136);
    // Subtle worn stencil scuffing
    const rand = makeSeededRand(letter === 'A' ? 901 : 902);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(rand() * 256, rand() * 256, 4 + rand() * 6, 2 + rand() * 4);
    }
    ctx.globalCompositeOperation = 'source-over';
    return finalizeColorTexture(c, 1, 1, true);
  };

  const buyZoneDecal = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(88, 255, 106, 0.55)';
    ctx.lineWidth = 7;
    ctx.setLineDash([22, 14]);
    ctx.strokeRect(14, 14, 228, 228);
    return finalizeColorTexture(c, 1, 1, true);
  })();

  // =========================================================================
  // 19. HARBOR DAMP WEATHERED CONCRETE & ASPHALT QUAY SLABS (256x256 PBR)
  // =========================================================================
  const harborConcretePbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(911);
    ctx.fillStyle = '#4c5258';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#8e8e8e';
    hctx.fillRect(0, 0, S, S);

    // 2x2 weathered industrial concrete/asphalt quay slabs (clearly darker than light quay walls)
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 2; col++) {
        const x = col * 128;
        const y = r * 128;
        const t = rand();
        ctx.fillStyle = t > 0.55 ? '#585f66' : t > 0.25 ? '#50575e' : '#484f55';
        ctx.fillRect(x + 3, y + 3, 122, 122);
        // Subtle bevel along expansion joint
        ctx.fillStyle = 'rgba(200,210,218,0.1)';
        ctx.fillRect(x + 3, y + 3, 122, 3);
        ctx.fillRect(x + 3, y + 3, 3, 122);

        const hv = Math.round(162 + t * 30);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + 3, y + 3, 122, 122);
      }
    }

    // Dark tarred expansion joints
    ctx.fillStyle = '#282d32';
    ctx.fillRect(0, 0, S, 4);
    ctx.fillRect(0, 126, S, 4);
    ctx.fillRect(0, 0, 4, S);
    ctx.fillRect(126, 0, 4, S);
    hctx.fillStyle = '#222222';
    hctx.fillRect(0, 0, S, 4);
    hctx.fillRect(0, 126, S, 4);
    hctx.fillRect(0, 0, 4, S);
    hctx.fillRect(126, 0, 4, S);

    // Tire skid & damp oil stain blotches
    for (let i = 0; i < 8; i++) {
      const ox = rand() * S;
      const oy = rand() * S;
      const rad = 12 + rand() * 24;
      const grad = ctx.createRadialGradient(ox, oy, 2, ox, oy, rad);
      grad.addColorStop(0, 'rgba(20,24,28,0.34)');
      grad.addColorStop(1, 'rgba(20,24,28,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(ox - rad, oy - rad, rad * 2, rad * 2);
    }

    applySurfaceWeathering(ctx, hctx, S, 919, {
      lightRGBA: 'rgba(205,214,222,0.1)',
      darkRGBA: 'rgba(18,22,26,0.2)',
      speckCount: 3000,
      cracks: 6,
    });

    const rx = 16;
    const ry = 16;
    return {
      map: finalizeColorTexture(c, rx, ry),
      normalMap: heightCanvasToNormal(h, 2.3, rx, ry),
      roughnessMap: heightCanvasToRoughness(h, 0.58, 0.92, rx, ry),
    };
  })();

  // =========================================================================
  // 20. MARITIME QUAY CONCRETE WALL WITH FORMWORK & WATERLINE (256x256 PBR)
  // =========================================================================
  const harborQuayWallPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(922);
    ctx.fillStyle = '#73797e';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#b4b4b4';
    hctx.fillRect(0, 0, S, S);

    // Cast concrete formwork panels
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      for (let col = 0; col < 2; col++) {
        const x = col * 128;
        const t = rand();
        ctx.fillStyle = t > 0.5 ? '#7c8388' : '#6f767b';
        ctx.fillRect(x + 2, y + 2, 124, 60);
        ctx.fillStyle = 'rgba(38,42,46,0.45)';
        ctx.fillRect(x, y, 128, 2);
        ctx.fillRect(x, y, 2, 64);

        const hv = Math.round(165 + t * 25);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + 2, y + 2, 124, 60);
        hctx.fillStyle = '#484848';
        hctx.fillRect(x, y, 128, 2);
        hctx.fillRect(x, y, 2, 64);

        // Concrete tie-rod holes
        for (const tx of [x + 28, x + 100]) {
          ctx.fillStyle = '#3d4247';
          ctx.beginPath();
          ctx.arc(tx, y + 32, 3.2, 0, Math.PI * 2);
          ctx.fill();
          hctx.fillStyle = '#202020';
          hctx.beginPath();
          ctx.arc(tx, y + 32, 3.5, 0, Math.PI * 2);
          hctx.fill();
        }
      }
    }

    // Yellow-black harbor hazard safety stripe near top coping
    ctx.fillStyle = '#4b5055';
    ctx.fillRect(0, 0, S, 18);
    hctx.fillStyle = '#e8e8e8';
    hctx.fillRect(0, 0, S, 18);

    // Damp sea-salt & moss grime near base
    const damp = ctx.createLinearGradient(0, S * 0.68, 0, S);
    damp.addColorStop(0, 'rgba(32,46,38,0)');
    damp.addColorStop(1, 'rgba(26,38,32,0.46)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, S * 0.68, S, S * 0.32);

    applySurfaceWeathering(ctx, hctx, S, 929, {
      lightRGBA: 'rgba(228,234,238,0.1)',
      darkRGBA: 'rgba(24,30,34,0.17)',
      speckCount: 2200,
      grimeBottom: 0.22,
      cracks: 4,
    });

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.5, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.72, 0.96, 1, 1),
    };
  })();

  // =========================================================================
  // 21. CORRUGATED SHIPPING CONTAINERS (RED / BLUE / YELLOW — 256x256 PBR)
  // =========================================================================
  const makeContainerPbr = (
    baseRGB: [number, number, number],
    frameHex: string,
    stencilText: string,
    seed: number
  ): PbrTextureSet => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(seed);
    ctx.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, S, S);

    // Deep vertical corrugated steel ribs
    for (let x = 0; x < S; x++) {
      const wave = Math.sin((x / 16) * Math.PI * 2);
      const shade = Math.round(wave * 24);
      const r = Math.max(0, Math.min(255, baseRGB[0] + shade));
      const g = Math.max(0, Math.min(255, baseRGB[1] + shade));
      const b = Math.max(0, Math.min(255, baseRGB[2] + shade));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, 0, 1, S);

      const hv = Math.round(128 + wave * 102);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, 0, 1, S);
    }

    // Heavy structural top/bottom rails & corner posts
    ctx.strokeStyle = frameHex;
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, S - 18, S - 18);
    hctx.strokeStyle = '#f2f2f2';
    hctx.lineWidth = 18;
    hctx.strokeRect(9, 9, S - 18, S - 18);

    // Corner casting steel blocks
    for (const [cx, cy] of [
      [0, 0],
      [S - 22, 0],
      [0, S - 22],
      [S - 22, S - 22],
    ]) {
      ctx.fillStyle = '#2c3238';
      ctx.fillRect(cx, cy, 22, 22);
      hctx.fillStyle = '#ffffff';
      hctx.fillRect(cx, cy, 22, 22);
    }

    // Maritime shipping stencil code
    ctx.fillStyle = 'rgba(244,242,232,0.78)';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(stencilText, 30, 52);
    ctx.fillRect(30, 58, 72, 3);

    // Salt spray scuffs & rust streaks
    for (let i = 0; i < 38; i++) {
      ctx.fillStyle = 'rgba(132,62,28,0.28)';
      ctx.fillRect(rand() * S, rand() * S, 3 + rand() * 8, 10 + rand() * 34);
    }
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.72 ? 'rgba(235,238,240,0.1)' : 'rgba(22,26,30,0.16)';
      ctx.fillRect(rand() * S, rand() * S, 2, 2);
    }

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 3.0, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.36, 0.82, 1, 1),
    };
  };

  const containerRedPbr = makeContainerPbr([142, 54, 44], '#5e231c', 'HFN-402', 931);
  const containerBluePbr = makeContainerPbr([48, 82, 114], '#1f364d', 'NORD-18', 932);
  const containerYellowPbr = makeContainerPbr([178, 134, 44], '#78591c', 'KAI-09', 933);

  // =========================================================================
  // 22. WEATHERED HARBOR DOCK PLANKS (256x256 PBR)
  // =========================================================================
  const dockPlanksPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const rand = makeSeededRand(941);
    ctx.fillStyle = '#383028';
    ctx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#202020';
    hctx.fillRect(0, 0, S, S);

    const planks = 8;
    const ph = S / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      const t = rand();
      ctx.fillStyle =
        t > 0.68 ? '#877660' : t > 0.36 ? '#796956' : '#6c5d4c';
      ctx.fillRect(0, y + 2, S, ph - 4);
      ctx.fillStyle = 'rgba(225,212,192,0.14)';
      ctx.fillRect(0, y + 2, S, 2);

      const hv = Math.round(165 + t * 50);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(0, y + 2, S, ph - 4);

      // Butt joints & iron bolt heads
      const jointX = Math.floor((rand() * 0.7 + 0.15) * S);
      ctx.fillStyle = '#2a231c';
      ctx.fillRect(jointX, y + 2, 3, ph - 4);
      hctx.fillStyle = '#222222';
      hctx.fillRect(jointX, y + 2, 3, ph - 4);

      for (const bx of [jointX - 10, jointX + 12]) {
        ctx.fillStyle = '#3b3e42';
        ctx.fillRect(bx, y + 8, 3, 3);
        ctx.fillRect(bx, y + ph - 11, 3, 3);
        hctx.fillStyle = '#ffffff';
        hctx.fillRect(bx, y + 8, 3, 3);
        hctx.fillRect(bx, y + ph - 11, 3, 3);
      }
    }

    // Salt-bleached wood grain lines
    for (let i = 0; i < 1600; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const len = 10 + rand() * 26;
      const bright = rand() > 0.45;
      ctx.fillStyle = bright ? 'rgba(218,210,196,0.14)' : 'rgba(32,24,18,0.2)';
      ctx.fillRect(x, y, len, 1.5);
    }

    return {
      map: finalizeColorTexture(c, 1, 1),
      normalMap: heightCanvasToNormal(h, 2.4, 1, 1),
      roughnessMap: heightCanvasToRoughness(h, 0.78, 0.96, 1, 1),
    };
  })();

  // =========================================================================
  // 23. STYLIZED NORTH SEA HARBOR WATER (256x256 PBR)
  // =========================================================================
  const harborWaterPbr = (() => {
    const { c, h, ctx, hctx } = makePair(S);
    const noiseA = makeTileNoise(951, 8);
    const noiseB = makeTileNoise(952, 16);

    const step = 4;
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        const w1 = noiseA((x / S) * 8, (y / S) * 16);
        const w2 = noiseB((x / S) * 16, (y / S) * 32);
        const v = w1 * 0.65 + w2 * 0.35;
        const r = Math.round(24 + v * 28);
        const g = Math.round(62 + v * 46);
        const b = Math.round(84 + v * 52);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, step, step);

        const hv = Math.round(80 + v * 150);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x, y, step, step);
      }
    }

    const rx = 24;
    const ry = 24;
    return {
      map: finalizeColorTexture(c, rx, ry),
      normalMap: heightCanvasToNormal(h, 2.0, rx, ry),
      roughnessMap: heightCanvasToRoughness(h, 0.14, 0.36, rx, ry),
    };
  })();

  return {
    sandFloor: sandFloorPbr.map,
    sandWall: sandWallPbr.map,
    sandWallTrim: sandWallTrimPbr.map,
    crateWood: crateWoodPbr.map,
    metalDoor: metalDoorPbr.map,
    tunnelBrick: tunnelBrickPbr.map,
    cobbleFloor: cobbleFloorPbr.map,
    brickWall: brickWallPbr.map,
    stonePlaster: stonePlasterPbr.map,
    pillarStone: pillarStonePbr.map,
    warehouseMetal: warehouseMetalPbr.map,
    slateRoof: slateRoofPbr.map,
    siteADecal: makeSiteDecal('A', '#d93829'),
    siteBDecal: makeSiteDecal('B', '#e68a1e'),
    buyZoneDecal,
    terracottaRoof: terracottaRoofPbr.map,
    awningDesert,
    awningAltstadt,
    drainGrate,
    sandbagTex: sandbagPbr.map,
    sandDriftDecal,
    plasterPatchDecal,
    puddleDecal,
    dirtWearDecal,
    wallGrimeDecal,
    shopShutter,
    windowShutter,
    ivyDecal,
    desertBanner,
    desertRoofStone: desertRoofStonePbr.map,
    desertCarpet,
    desertCobbleDecal,
    desertWindowLattice,
    desertArchAlcove,
    harborConcrete: harborConcretePbr.map,
    harborQuayWall: harborQuayWallPbr.map,
    containerRed: containerRedPbr.map,
    containerBlue: containerBluePbr.map,
    containerYellow: containerYellowPbr.map,
    dockPlanks: dockPlanksPbr.map,
    harborWater: harborWaterPbr.map,
    pbr: {
      sandFloor: sandFloorPbr,
      sandWall: sandWallPbr,
      sandWallTrim: sandWallTrimPbr,
      desertRoofStone: desertRoofStonePbr,
      crateWood: crateWoodPbr,
      metalDoor: metalDoorPbr,
      tunnelBrick: tunnelBrickPbr,
      cobbleFloor: cobbleFloorPbr,
      brickWall: brickWallPbr,
      stonePlaster: stonePlasterPbr,
      pillarStone: pillarStonePbr,
      warehouseMetal: warehouseMetalPbr,
      slateRoof: slateRoofPbr,
      terracottaRoof: terracottaRoofPbr,
      sandbag: sandbagPbr,
      harborConcrete: harborConcretePbr,
      harborQuayWall: harborQuayWallPbr,
      containerRed: containerRedPbr,
      containerBlue: containerBluePbr,
      containerYellow: containerYellowPbr,
      dockPlanks: dockPlanksPbr,
      harborWater: harborWaterPbr,
    },
  };
}
