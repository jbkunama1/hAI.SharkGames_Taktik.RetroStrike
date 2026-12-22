import * as THREE from 'three';
import type { RetroTextures } from './textures';

export interface SkyPalette {
  zenith: number;
  mid: number;
  horizon: number;
  sunColor: number;
  cloudColor: number;
  sunDir: [number, number, number];
  cloudAmount: number;
}

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uZenith: { value: THREE.Color };
    uMid: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uCloudColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uCloudAmount: { value: number };
    uTime: { value: number };
  };
}

export function createSkyDome(): SkyDomeHandle {
  const uniforms = {
    uZenith: { value: new THREE.Color(0x3f7fb8) },
    uMid: { value: new THREE.Color(0x8bbad8) },
    uHorizon: { value: new THREE.Color(0xe6cfa4) },
    uSunColor: { value: new THREE.Color(0xfff4d4) },
    uCloudColor: { value: new THREE.Color(0xfff5e4) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.35).normalize() },
    uCloudAmount: { value: 0.42 },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform vec3 uSunDir;
      uniform float uCloudAmount;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec2(17.3, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
        col = mix(col, uZenith, smoothstep(0.28, 0.92, h));

        float haze = pow(1.0 - h, 5.5);
        col = mix(col, uHorizon * 1.05, haze * 0.65);

        if (dir.y > 0.04) {
          vec2 uv = dir.xz / (dir.y + 0.24) * 1.35 + vec2(uTime * 0.004, uTime * 0.0018);
          float c = fbm(uv);
          float cloudMask = smoothstep(0.56 - uCloudAmount * 0.22, 0.82, c);
          cloudMask *= smoothstep(0.04, 0.24, dir.y) * smoothstep(0.98, 0.55, dir.y);
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          vec3 cloudCol = mix(uCloudColor * 0.88, uSunColor * 1.08, pow(sunDot, 3.0) * 0.55);
          col = mix(col, cloudCol, cloudMask * 0.68);
        }

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 10.0) * 0.26;
        col += uSunColor * pow(sunAmt, 96.0) * 0.55;
        float disc = smoothstep(0.9985, 0.9994, sunAmt);
        col = mix(col, uSunColor * 1.4, disc);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(210, 32, 20);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SkyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

export function updateSkyDome(sky: SkyDomeHandle, palette: SkyPalette): void {
  sky.uniforms.uZenith.value.setHex(palette.zenith);
  sky.uniforms.uMid.value.setHex(palette.mid);
  sky.uniforms.uHorizon.value.setHex(palette.horizon);
  sky.uniforms.uSunColor.value.setHex(palette.sunColor);
  sky.uniforms.uCloudColor.value.setHex(palette.cloudColor);
  sky.uniforms.uSunDir.value.set(palette.sunDir[0], palette.sunDir[1], palette.sunDir[2]).normalize();
  sky.uniforms.uCloudAmount.value = palette.cloudAmount;
}

export function createProceduralEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(20, 16, 12);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vP;
      void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      varying vec3 vP;
      void main() {
        float y = vP.y;
        vec3 sky = mix(vec3(0.86, 0.78, 0.64), vec3(0.45, 0.68, 0.92), clamp(y, 0.0, 1.0));
        vec3 gnd = mix(vec3(0.42, 0.36, 0.28), vec3(0.24, 0.20, 0.16), clamp(-y, 0.0, 1.0));
        vec3 col = y >= 0.0 ? sky : gnd;
        float sun = pow(max(dot(vP, normalize(vec3(0.5, 0.7, 0.4))), 0.0), 16.0);
        col += vec3(1.0, 0.92, 0.74) * sun * 1.2;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const rt = pmrem.fromScene(envScene, 0.04);
  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts?: { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; cast?: boolean; receive?: boolean }
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (opts?.rx) m.rotation.x = opts.rx;
  if (opts?.ry) m.rotation.y = opts.ry;
  if (opts?.rz) m.rotation.z = opts.rz;
  if (opts?.sx !== undefined || opts?.sy !== undefined || opts?.sz !== undefined) {
    m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  }
  m.castShadow = opts?.cast ?? false;
  m.receiveShadow = opts?.receive ?? true;
  parent.add(m);
  return m;
}

function addOverheadCable(
  group: THREE.Group,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  sag: number,
  mat: THREE.Material,
  radius = 0.028
): THREE.QuadraticBezierCurve3 {
  const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
  const geo = new THREE.TubeGeometry(curve, 12, radius, 5, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  group.add(mesh);
  return curve;
}

function addWallDecal(
  parent: THREE.Object3D,
  geo: THREE.PlaneGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  ry: number,
  sx = 1,
  sy = 1
): void {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.scale.set(sx, sy, 1);
  m.receiveShadow = true;
  parent.add(m);
}

// ============================================================================
// MAP 1 DETAILS: RS_WUESTE (Wüstenstadt — Expanded 100m x 104m)
// ============================================================================
export function addDesertDetails(group: THREE.Group, textures: RetroTextures): void {
  const details = new THREE.Group();
  details.name = 'DesertDetails';
  group.add(details);

  // Shared PBR & prop materials
  const matStoneTrim = new THREE.MeshStandardMaterial({
    map: textures.pbr.desertRoofStone.map,
    normalMap: textures.pbr.desertRoofStone.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.pbr.desertRoofStone.roughnessMap,
    color: 0xd0b384,
    roughness: 0.9,
    metalness: 0.02,
  });
  const matDarkPlinth = new THREE.MeshStandardMaterial({
    map: textures.pbr.tunnelBrick.map,
    normalMap: textures.pbr.tunnelBrick.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0x8f734e,
    roughness: 0.94,
    metalness: 0.02,
  });
  const matTimber = new THREE.MeshStandardMaterial({
    map: textures.pbr.crateWood.map,
    normalMap: textures.pbr.crateWood.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    color: 0x6b4b2c,
    roughness: 0.88,
    metalness: 0.04,
  });
  const matLightWood = new THREE.MeshStandardMaterial({
    map: textures.pbr.crateWood.map,
    color: 0x9b7245,
    roughness: 0.86,
    metalness: 0.02,
  });
  const matShutterTeal = new THREE.MeshStandardMaterial({
    map: textures.pbr.crateWood.map,
    color: 0x457072,
    roughness: 0.84,
    metalness: 0.04,
  });
  const matShutterOchre = new THREE.MeshStandardMaterial({
    map: textures.pbr.crateWood.map,
    color: 0x8d5a34,
    roughness: 0.86,
    metalness: 0.03,
  });
  const matAwning = new THREE.MeshStandardMaterial({
    map: textures.awningDesert,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const matAwningTeal = new THREE.MeshStandardMaterial({
    map: textures.awningAltstadt,
    color: 0xb6d2c8,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const matBanner = new THREE.MeshStandardMaterial({
    map: textures.desertBanner,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const matCarpet = new THREE.MeshStandardMaterial({
    map: textures.desertCarpet,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const matWindowLattice = new THREE.MeshStandardMaterial({
    map: textures.desertWindowLattice,
    roughness: 0.82,
    metalness: 0.04,
  });
  const matArchAlcove = new THREE.MeshStandardMaterial({
    map: textures.desertArchAlcove,
    transparent: true,
    roughness: 0.9,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matShutter = new THREE.MeshStandardMaterial({
    map: textures.shopShutter,
    roughness: 0.56,
    metalness: 0.52,
  });
  const matDarkIron = new THREE.MeshStandardMaterial({
    color: 0x2c3033,
    roughness: 0.48,
    metalness: 0.72,
  });
  const matRustPipe = new THREE.MeshStandardMaterial({
    color: 0x57483e,
    roughness: 0.62,
    metalness: 0.58,
  });
  const matAcBox = new THREE.MeshStandardMaterial({
    color: 0xc6c1b3,
    roughness: 0.66,
    metalness: 0.25,
  });
  const matCopper = new THREE.MeshStandardMaterial({
    color: 0x9e633b,
    roughness: 0.42,
    metalness: 0.75,
  });
  const matTerracottaPot = new THREE.MeshStandardMaterial({
    color: 0xb05d3a,
    roughness: 0.82,
    metalness: 0.04,
  });
  const matClayOchre = new THREE.MeshStandardMaterial({
    color: 0xc28a56,
    roughness: 0.86,
    metalness: 0.03,
  });
  const matRubbleStone = new THREE.MeshStandardMaterial({
    map: textures.pbr.desertRoofStone.map,
    color: 0xb89a6e,
    roughness: 0.94,
    metalness: 0.01,
  });
  const matBurlap = new THREE.MeshStandardMaterial({
    map: textures.pbr.sandbag.map,
    normalMap: textures.pbr.sandbag.normalMap,
    roughness: 0.94,
    metalness: 0.0,
  });
  const matLanternGlow = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffb347,
    emissiveIntensity: 2.3,
    roughness: 0.3,
  });
  const matPalmTrunk = new THREE.MeshStandardMaterial({ color: 0x765a3c, roughness: 0.92 });
  const matPalmLeaf = new THREE.MeshStandardMaterial({ color: 0x486932, roughness: 0.82, side: THREE.DoubleSide });
  const matPalmLeafDark = new THREE.MeshStandardMaterial({ color: 0x385525, roughness: 0.85, side: THREE.DoubleSide });
  const matCypress = new THREE.MeshStandardMaterial({ color: 0x3a542d, roughness: 0.88 });
  const matSandDrift = new THREE.MeshStandardMaterial({
    map: textures.sandDriftDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matCobblePatch = new THREE.MeshStandardMaterial({
    map: textures.desertCobbleDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matDirtWear = new THREE.MeshStandardMaterial({
    map: textures.dirtWearDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matWallGrime = new THREE.MeshStandardMaterial({
    map: textures.wallGrimeDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matPlasterChip = new THREE.MeshStandardMaterial({
    map: textures.plasterPatchDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matSkylineWarm = new THREE.MeshStandardMaterial({
    color: 0xc7a879,
    roughness: 0.94,
    metalness: 0.02,
  });
  const matSkylineLight = new THREE.MeshStandardMaterial({
    color: 0xd9c29a,
    roughness: 0.92,
    metalness: 0.02,
  });
  const matSkylineTerracotta = new THREE.MeshStandardMaterial({
    color: 0xb98d63,
    roughness: 0.93,
    metalness: 0.02,
  });
  const matSkylineMesa = new THREE.MeshStandardMaterial({
    color: 0xc8a477,
    roughness: 0.98,
    metalness: 0.0,
  });
  const matGoldSpire = new THREE.MeshStandardMaterial({
    color: 0xd9a848,
    roughness: 0.32,
    metalness: 0.82,
  });

  // Shared geometries for repeated props (keeps draw calls & memory lean)
  const beamGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.65, 6);
  const spoutGeo = new THREE.BoxGeometry(0.14, 0.12, 0.52);
  const merlonGeo = new THREE.BoxGeometry(0.95, 0.58, 0.42);
  const amphoraProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.24, 0.24),
    new THREE.Vector2(0.26, 0.44),
    new THREE.Vector2(0.13, 0.62),
    new THREE.Vector2(0.11, 0.74),
    new THREE.Vector2(0.16, 0.82),
    new THREE.Vector2(0.13, 0.82),
  ];
  const amphoraGeo = new THREE.LatheGeometry(amphoraProfile, 10);
  const widePotProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.32, 0.22),
    new THREE.Vector2(0.28, 0.42),
    new THREE.Vector2(0.31, 0.48),
    new THREE.Vector2(0.26, 0.48),
  ];
  const widePotGeo = new THREE.LatheGeometry(widePotProfile, 10);
  const decalPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const wheelRimGeo = new THREE.TorusGeometry(0.46, 0.055, 6, 12);
  const wheelSpokeGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.88, 5);
  const sackGeo = new THREE.SphereGeometry(0.32, 8, 6);
  const rubbleGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const carpetRollGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.35, 8);
  const flagTriGeo = new THREE.ConeGeometry(0.22, 0.42, 3);
  const lanternPlateGeo = new THREE.BoxGeometry(0.14, 0.32, 0.05);
  const lanternArmGeo = new THREE.BoxGeometry(0.05, 0.05, 0.42);
  const lanternCapGeo = new THREE.ConeGeometry(0.15, 0.14, 6);
  const lanternGlassGeo = new THREE.CylinderGeometry(0.095, 0.075, 0.24, 6);
  const pipeClampGeo = new THREE.BoxGeometry(0.14, 0.05, 0.12);
  const junctionBoxGeo = new THREE.BoxGeometry(0.26, 0.34, 0.14);
  const valveWheelGeo = new THREE.TorusGeometry(0.09, 0.018, 5, 8);
  const windowFrameGeo = new THREE.PlaneGeometry(1.18, 1.48);
  const windowSillGeo = new THREE.BoxGeometry(1.42, 0.14, 0.24);
  const windowLintelGeo = new THREE.BoxGeometry(1.46, 0.16, 0.2);
  const shutterLeafGeo = new THREE.BoxGeometry(0.56, 1.36, 0.06);

  // -------------------------------------------------------------------------
  // 1. ARCHITECTURAL BASEBOARDS, CORNICES, PILASTERS, VIGAS & PARAPETS
  // -------------------------------------------------------------------------
  const addWallTrimStrip = (x: number, z: number, len: number, h: number, axis: 'x' | 'z', facingSign: 1 | -1) => {
    const off = facingSign * 0.12;
    const ledgeW = axis === 'x' ? len : 0.28;
    const ledgeD = axis === 'x' ? 0.28 : len;
    // Upper stone cornice
    addMesh(
      details,
      new THREE.BoxGeometry(ledgeW, 0.28, ledgeD),
      matStoneTrim,
      axis === 'x' ? x : x + off,
      h - 0.16,
      axis === 'x' ? z + off : z,
      { cast: true }
    );
    // Lower protruding stone baseboard (Sockel)
    addMesh(
      details,
      new THREE.BoxGeometry(axis === 'x' ? len : 0.2, 0.46, axis === 'x' ? 0.2 : len),
      matDarkPlinth,
      axis === 'x' ? x : x + facingSign * 0.08,
      0.23,
      axis === 'x' ? z + facingSign * 0.08 : z
    );
    // Projecting wooden roof vigas (beams)
    const count = Math.max(2, Math.floor(len / 4.2));
    for (let i = 0; i < count; i++) {
      const t = -len * 0.44 + (i / Math.max(1, count - 1)) * len * 0.88;
      if (axis === 'x') {
        addMesh(details, beamGeo, matTimber, x + t, h - 0.56, z + facingSign * 0.24, { rx: Math.PI / 2 });
      } else {
        addMesh(details, beamGeo, matTimber, x + facingSign * 0.24, h - 0.56, z + t, { rz: Math.PI / 2 });
      }
    }
    // Stepped crenelated parapet merlons breaking flat rooflines
    const merlonCount = Math.max(3, Math.floor(len / 3.4));
    for (let i = 0; i < merlonCount; i++) {
      const t = -len * 0.46 + (i / Math.max(1, merlonCount - 1)) * len * 0.92;
      if (axis === 'x') {
        addMesh(details, merlonGeo, matStoneTrim, x + t, h + 0.28, z, { cast: true });
      } else {
        addMesh(details, merlonGeo, matStoneTrim, x, h + 0.28, z + t, { ry: Math.PI / 2, cast: true });
      }
    }
  };

  addWallTrimStrip(0, -49.0, 37.5, 6.4, 'x', 1);
  addWallTrimStrip(0, 49.0, 37.5, 6.4, 'x', -1);
  addWallTrimStrip(-15.8, 23.5, 20.0, 5.8, 'z', 1);
  addWallTrimStrip(15.8, 25.0, 17.5, 5.8, 'z', -1);
  addWallTrimStrip(-15.8, -2.0, 17.5, 5.8, 'z', 1);
  addWallTrimStrip(15.8, 2.5, 14.5, 5.8, 'z', -1);
  addWallTrimStrip(-15.8, -24.5, 14.5, 5.8, 'z', 1);
  addWallTrimStrip(15.8, -22.0, 19.5, 5.8, 'z', -1);

  // Additional stone plinths & cornice strips on interior lane walls, A-Torhaus, Mid Doors, CT-Schleuse & A-Lang
  const addPlinthAndCap = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    opts?: { vigas?: 'x+' | 'x-' | 'z+' | 'z-'; spouts?: boolean }
  ) => {
    // Low stone Sockel collar wrapping wall base
    addMesh(details, new THREE.BoxGeometry(w + 0.16, 0.42, d + 0.16), matDarkPlinth, x, 0.21, z);
    // Upper weathered sandstone cap ledge
    addMesh(details, new THREE.BoxGeometry(w + 0.22, 0.22, d + 0.22), matStoneTrim, x, h - 0.1, z);
    // Optional projecting wooden vigas on one face
    if (opts?.vigas) {
      const alongX = opts.vigas === 'z+' || opts.vigas === 'z-';
      const len = alongX ? w : d;
      const sign = opts.vigas.endsWith('+') ? 1 : -1;
      const n = Math.max(2, Math.floor(len / 2.6));
      for (let i = 0; i < n; i++) {
        const t = -len * 0.4 + (i / Math.max(1, n - 1)) * len * 0.8;
        if (alongX) {
          addMesh(details, beamGeo, matTimber, x + t, h - 0.48, z + sign * (d * 0.5 + 0.18), { rx: Math.PI / 2 });
        } else {
          addMesh(details, beamGeo, matTimber, x + sign * (w * 0.5 + 0.18), h - 0.48, z + t, { rz: Math.PI / 2 });
        }
      }
    }
    if (opts?.spouts) {
      addMesh(details, spoutGeo, matTerracottaPot, x, h + 0.05, z + d * 0.5 + 0.22);
    }
  };

  // Süd-Basar central pavilion & side baffles
  addPlinthAndCap(0, 22.0, 7.2, 4.8, 5.4, { vigas: 'z+' });
  addPlinthAndCap(-11.5, 22.0, 4.2, 4.8, 2.0);
  addPlinthAndCap(11.5, 22.0, 4.2, 4.8, 2.0);
  // Spawn protective facades (plinths + vigas on non-awning facades)
  addPlinthAndCap(-10.0, 35.5, 8.0, 4.2, 2.0, { vigas: 'z+' });
  addPlinthAndCap(10.0, 35.5, 8.0, 4.2, 2.0);
  addPlinthAndCap(-10.0, -35.5, 8.0, 4.2, 2.0);
  addPlinthAndCap(10.0, -35.5, 8.0, 4.2, 2.0, { vigas: 'z-' });
  // Mid Double-Door flanking walls
  addPlinthAndCap(-9.5, -4.0, 13.0, 5.4, 2.0, { vigas: 'z+' });
  addPlinthAndCap(9.5, -4.0, 13.0, 5.4, 2.0, { vigas: 'z+' });
  // CT-Mitte-Schleuse walls
  addPlinthAndCap(-2.2, -21.0, 8.8, 4.4, 2.0, { vigas: 'z+' });
  addPlinthAndCap(11.2, -21.0, 6.4, 4.4, 2.0, { vigas: 'z+' });
  // A-Torhaus outer walls plinths & vigas
  addPlinthAndCap(25.0, 30.0, 6.0, 5.2, 1.8, { vigas: 'z+', spouts: true });
  addPlinthAndCap(37.0, 30.0, 6.0, 5.2, 1.8, { vigas: 'z+' });
  addPlinthAndCap(25.0, 14.0, 6.0, 5.2, 1.8, { vigas: 'z-' });
  addPlinthAndCap(37.0, 14.0, 6.0, 5.2, 1.8, { vigas: 'z-', spouts: true });
  addPlinthAndCap(22.0, 27.0, 1.8, 5.2, 6.0, { vigas: 'x-' });
  addPlinthAndCap(40.0, 27.0, 1.8, 5.2, 6.0, { vigas: 'x+' });
  // A-Lang L-choke wall
  addPlinthAndCap(31.5, 2.0, 13.0, 5.2, 2.2, { vigas: 'z+' });
  addPlinthAndCap(38.0, -4.0, 2.2, 5.2, 12.0, { vigas: 'x-' });
  // Site A & Site B bunker low walls & pillars (plinths + carved capitals)
  for (const [px, pz] of [
    [27.0, -27.5],
    [39.5, -17.0],
    [-29.0, -28.0],
    [31.0, 22.0],
  ] as Array<[number, number]>) {
    addMesh(details, new THREE.BoxGeometry(2.34, 0.48, 2.34), matDarkPlinth, px, 0.24, pz);
    addMesh(details, new THREE.BoxGeometry(2.22, 0.24, 2.22), matStoneTrim, px, 0.56, pz);
    addMesh(details, new THREE.BoxGeometry(2.38, 0.34, 2.38), matStoneTrim, px, 4.78, pz);
  }
  // Low stone coping on Site A/B bunkers & B-Ausgang baffle
  addPlinthAndCap(38.5, -35.5, 5.4, 2.4, 1.0);
  addPlinthAndCap(-39.0, -35.5, 5.4, 2.4, 1.0);
  addPlinthAndCap(-31.5, -8.8, 5.4, 2.4, 1.2);

  // Corner stone pilasters / quoins on A-Torhaus & Süd-Basar pavilion
  const pilasterGeo = new THREE.BoxGeometry(0.42, 5.25, 0.42);
  for (const [px, pz] of [
    [21.1, 30.9],
    [40.9, 30.9],
    [21.1, 13.1],
    [40.9, 13.1],
    [-3.6, 24.7],
    [3.6, 24.7],
    [-3.6, 19.3],
    [3.6, 19.3],
  ] as Array<[number, number]>) {
    addMesh(details, pilasterGeo, matStoneTrim, px, 2.62, pz);
  }

  // Perimeter parapet towers & stepped crenellations breaking outer box silhouette
  const addRoofParapetLine = (x: number, z: number, len: number, y: number, axis: 'x' | 'z') => {
    const n = Math.max(4, Math.floor(len / 5.5));
    for (let i = 0; i < n; i++) {
      const t = -len * 0.46 + (i / Math.max(1, n - 1)) * len * 0.92;
      const hStep = i % 3 === 0 ? 1.25 : 0.65;
      if (axis === 'x') {
        addMesh(details, new THREE.BoxGeometry(2.6, hStep, 1.4), matStoneTrim, x + t, y + hStep / 2, z);
      } else {
        addMesh(details, new THREE.BoxGeometry(1.4, hStep, 2.6), matStoneTrim, x, y + hStep / 2, z + t);
      }
    }
  };
  addRoofParapetLine(0, -52.5, 96, 6.8, 'x');
  addRoofParapetLine(0, 52.5, 96, 6.8, 'x');
  addRoofParapetLine(-50.5, 0, 96, 6.8, 'z');
  addRoofParapetLine(50.5, 0, 96, 6.8, 'z');

  // A-Torhaus rooftop parapet, stepped corner cupola, wooden pergola overhang & clay chimney
  addMesh(details, new THREE.BoxGeometry(19.8, 0.7, 0.55), matStoneTrim, 31.0, 5.85, 30.6, { cast: true });
  addMesh(details, new THREE.BoxGeometry(19.8, 0.7, 0.55), matStoneTrim, 31.0, 5.85, 13.4, { cast: true });
  addMesh(details, new THREE.BoxGeometry(0.55, 0.7, 17.8), matStoneTrim, 21.4, 5.85, 22.0, { cast: true });
  addMesh(details, new THREE.BoxGeometry(0.55, 0.7, 17.8), matStoneTrim, 40.6, 5.85, 22.0, { cast: true });
  addMesh(details, new THREE.BoxGeometry(5.6, 1.6, 5.6), matStoneTrim, 36.2, 6.3, 17.2, { cast: true });
  addMesh(details, new THREE.SphereGeometry(2.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), matSkylineLight, 36.2, 7.1, 17.2);
  addMesh(details, new THREE.CylinderGeometry(0.06, 0.1, 0.85, 6), matGoldSpire, 36.2, 9.6, 17.2);
  // Rooftop clay chimneys / wind-vents on A-Torhaus & B-Katakomben
  for (const [cx, cy, cz] of [
    [25.0, 5.5, 27.5],
    [-24.0, 5.4, 22.0],
    [-42.0, 5.4, 6.0],
    [-30.0, 5.4, 14.0],
    [23.5, 5.2, -9.0],
    [-23.0, 5.2, -14.5],
  ] as Array<[number, number, number]>) {
    addMesh(details, new THREE.BoxGeometry(1.1, 1.5, 1.1), matStoneTrim, cx, cy + 0.75, cz, { cast: true });
    addMesh(details, new THREE.BoxGeometry(1.3, 0.22, 1.3), matDarkPlinth, cx, cy + 1.55, cz);
    addMesh(details, new THREE.CylinderGeometry(0.18, 0.22, 0.45, 7), matTerracottaPot, cx, cy + 1.85, cz);
  }

  // Timber shade pergolas over Süd-Basar, A-Kurz entry & A-Torhaus South entry
  for (let i = -3; i <= 3; i++) {
    addMesh(details, new THREE.BoxGeometry(0.18, 0.16, 4.4), matTimber, i * 1.15, 4.65, 18.2, { cast: true });
  }
  addMesh(details, new THREE.BoxGeometry(8.2, 0.22, 0.22), matTimber, 0, 4.5, 16.2);

  for (let i = -2; i <= 2; i++) {
    addMesh(details, new THREE.BoxGeometry(0.16, 0.14, 3.2), matTimber, 31.0 + i * 1.1, 4.95, 31.9);
  }
  addMesh(details, new THREE.BoxGeometry(6.4, 0.2, 0.2), matTimber, 31.0, 4.82, 33.2);

  // -------------------------------------------------------------------------
  // 1B. ARCHED DOORWAY SURROUNDS, RECESSED BLIND ALCOVES & CARVED WINDOWS
  // -------------------------------------------------------------------------
  const addDoorwayArch = (x: number, z: number, span: number, height: number, depth: number, axis: 'x' | 'z') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    if (axis === 'z') g.rotation.y = Math.PI / 2;
    const half = span * 0.5;
    // Flanking stone jambs
    addMesh(g, new THREE.BoxGeometry(0.38, height, depth), matStoneTrim, -half, height * 0.5, 0);
    addMesh(g, new THREE.BoxGeometry(0.38, height, depth), matStoneTrim, half, height * 0.5, 0);
    // Angled corbel brackets & central keystone
    addMesh(g, new THREE.BoxGeometry(1.15, 0.42, depth), matStoneTrim, -half + 0.52, height - 0.32, 0, { rz: 0.46 });
    addMesh(g, new THREE.BoxGeometry(1.15, 0.42, depth), matStoneTrim, half - 0.52, height - 0.32, 0, { rz: -0.46 });
    addMesh(g, new THREE.BoxGeometry(0.76, 0.72, depth + 0.14), matDarkPlinth, 0, height + 0.14, 0);
    details.add(g);
  };

  // Mid Double Doors arch (Z = -4)
  addDoorwayArch(0, -4.0, 6.4, 4.15, 2.3, 'x');
  // A-Torhaus South & North doorway arches (span 6.0m, Z = 30 & Z = 14)
  addDoorwayArch(31.0, 30.0, 6.1, 4.55, 2.05, 'x');
  addDoorwayArch(31.0, 14.0, 6.1, 4.55, 2.05, 'x');
  // B-Katakomben North exit arch (X = -32, Z = -2)
  addDoorwayArch(-32.0, -2.0, 7.6, 4.55, 2.4, 'x');
  // A-Kurz Mid entry arch (X = 17, Z = -9) & B-Wachstube Mid entry arch (X = -17, Z = -14.5)
  addDoorwayArch(17.0, -9.0, 6.8, 4.45, 2.6, 'z');
  addDoorwayArch(-17.0, -14.5, 6.0, 4.45, 2.6, 'z');

  // Recessed decorative blind-arch alcoves (flush against blank wall faces, ~0.08m relief)
  const addBlindAlcove = (x: number, y: number, z: number, ry: number, w = 1.65, h = 2.45) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    addMesh(g, decalPlaneGeo, matArchAlcove, 0, 0, 0.04, { sx: w, sy: h });
    // Slim carved stone sill at base of alcove
    addMesh(g, new THREE.BoxGeometry(w + 0.16, 0.12, 0.18), matStoneTrim, 0, -h * 0.5 - 0.04, 0.08);
    details.add(g);
  };

  addBlindAlcove(-15.76, 1.85, 29.0, Math.PI / 2);
  addBlindAlcove(15.76, 1.85, 29.0, -Math.PI / 2);
  addBlindAlcove(-15.76, 1.85, -7.5, Math.PI / 2);
  addBlindAlcove(15.76, 1.85, 7.0, -Math.PI / 2);
  addBlindAlcove(-10.0, 1.75, 36.54, 0, 1.5, 2.2);
  addBlindAlcove(10.0, 1.75, -36.54, Math.PI, 1.5, 2.2);
  addBlindAlcove(31.5, 1.85, 3.14, 0, 1.8, 2.5);
  addBlindAlcove(36.86, 1.85, -4.5, -Math.PI / 2, 1.65, 2.4);
  addBlindAlcove(0, 1.9, 19.26, Math.PI, 1.9, 2.6);
  addBlindAlcove(-2.2, 1.8, -19.96, 0, 1.6, 2.3);
  addBlindAlcove(18.24, 1.85, -26.0, Math.PI / 2, 1.65, 2.4);
  addBlindAlcove(-18.24, 1.85, -26.0, -Math.PI / 2, 1.65, 2.4);

  // Carved upper-story desert windows with open angled wooden shutters (y >= 3.2m, clear of gameplay)
  const addDesertWindow = (x: number, y: number, z: number, ry: number, teal = true) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const matS = teal ? matShutterTeal : matShutterOchre;
    addMesh(g, windowFrameGeo, matWindowLattice, 0, 0, 0.05);
    addMesh(g, windowSillGeo, matStoneTrim, 0, -0.78, 0.12);
    addMesh(g, windowLintelGeo, matDarkPlinth, 0, 0.8, 0.1);
    // Open angled left & right wooden shutters
    addMesh(g, shutterLeafGeo, matS, -0.82, 0, 0.16, { ry: -0.34 });
    addMesh(g, shutterLeafGeo, matS, 0.82, 0, 0.16, { ry: 0.34 });
    details.add(g);
  };

  addDesertWindow(-15.76, 3.85, 24.0, Math.PI / 2, true);
  addDesertWindow(-15.76, 3.85, 15.5, Math.PI / 2, false);
  addDesertWindow(15.76, 3.85, 24.0, -Math.PI / 2, false);
  addDesertWindow(15.76, 3.85, 1.5, -Math.PI / 2, true);
  addDesertWindow(-15.76, 3.85, -1.5, Math.PI / 2, true);
  addDesertWindow(-15.76, 3.85, -20.5, Math.PI / 2, false);
  addDesertWindow(15.76, 3.85, -20.5, -Math.PI / 2, true);
  addDesertWindow(25.0, 3.65, 30.94, 0, true);
  addDesertWindow(37.0, 3.65, 30.94, 0, false);
  addDesertWindow(25.0, 3.65, 13.06, Math.PI, false);
  addDesertWindow(37.0, 3.65, 13.06, Math.PI, true);
  addDesertWindow(21.06, 3.65, 27.0, -Math.PI / 2, true);
  addDesertWindow(40.94, 3.65, 27.0, Math.PI / 2, false);
  addDesertWindow(-9.5, 3.75, -2.96, 0, true);
  addDesertWindow(9.5, 3.75, -2.96, 0, false);
  addDesertWindow(0.0, 4.5, 48.94, Math.PI, true);
  addDesertWindow(-12.0, 4.5, -48.94, 0, false);
  addDesertWindow(12.0, 4.5, -48.94, 0, true);
  addDesertWindow(31.5, 3.65, 3.14, 0, false);
  addDesertWindow(36.86, 3.65, -2.0, -Math.PI / 2, true);

  // Projecting carved wooden Mashrabiya upper balconies (high overhead, y = 4.3m)
  const addMashrabiyaBalcony = (x: number, y: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    // Wooden corbel brackets underneath
    for (const bx of [-0.95, 0, 0.95]) {
      addMesh(g, new THREE.BoxGeometry(0.14, 0.42, 0.65), matTimber, bx, -0.78, 0.32, { rx: 0.35 });
    }
    // Box body with carved lattice front
    addMesh(g, new THREE.BoxGeometry(2.35, 1.35, 0.72), matTimber, 0, 0, 0.36);
    addMesh(g, decalPlaneGeo, matWindowLattice, 0, 0, 0.74, { sx: 2.05, sy: 1.15 });
    // Overhanging wooden roof eave
    addMesh(g, new THREE.BoxGeometry(2.6, 0.14, 0.92), matDarkPlinth, 0, 0.74, 0.42);
    details.add(g);
  };

  addMashrabiyaBalcony(-15.76, 4.35, 20.5, Math.PI / 2);
  addMashrabiyaBalcony(15.76, 4.35, 29.5, -Math.PI / 2);
  addMashrabiyaBalcony(0.0, 4.35, -48.94, 0);
  addMashrabiyaBalcony(18.24, 4.35, -21.5, Math.PI / 2);

  // -------------------------------------------------------------------------
  // 2. MARKET STALLS WITH FABRIC CANOPIES, ROLLED CARPETS & DRAPED CLOTHS
  // -------------------------------------------------------------------------
  const addMarketStall = (x: number, z: number, ry: number, useTeal = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const w = 3.6;
    const d = 1.45;
    // 4 wooden corner posts
    for (const px of [-w / 2 + 0.1, w / 2 - 0.1]) {
      addMesh(g, new THREE.BoxGeometry(0.12, 2.65, 0.12), matTimber, px, 1.325, -d / 2 + 0.1, { cast: true });
      addMesh(g, new THREE.BoxGeometry(0.12, 2.25, 0.12), matTimber, px, 1.125, d / 2 - 0.1, { cast: true });
    }
    // Counter table & apron
    addMesh(g, new THREE.BoxGeometry(w - 0.12, 0.86, d - 0.15), matLightWood, 0, 0.43, 0, { cast: true });
    addMesh(g, new THREE.BoxGeometry(w, 0.08, d + 0.08), matTimber, 0, 0.88, 0.04, { cast: true });
    // Draped woven carpet cloth hanging over front of counter
    addMesh(g, new THREE.BoxGeometry(1.45, 0.68, 0.05), useTeal ? matBanner : matCarpet, -0.25, 0.52, d * 0.5 + 0.02);
    // Sloped striped fabric canopy
    addMesh(g, new THREE.BoxGeometry(w + 0.35, 0.06, d + 0.55), useTeal ? matAwningTeal : matAwning, 0, 2.45, 0.1, {
      rx: 0.24,
      cast: true,
    });
    // Market goods on counter: spice bowls, folded kilim rugs, crate
    addMesh(g, new THREE.CylinderGeometry(0.22, 0.16, 0.18, 8), matTerracottaPot, -1.0, 1.0, 0.1);
    addMesh(g, new THREE.CylinderGeometry(0.2, 0.15, 0.16, 8), matClayOchre, -0.48, 0.99, -0.08);
    addMesh(g, new THREE.BoxGeometry(0.75, 0.14, 0.52), matCarpet, 0.4, 0.98, 0.05, { ry: 0.12 });
    addMesh(g, new THREE.BoxGeometry(0.68, 0.12, 0.48), matAwning, 0.42, 1.1, 0.02, { ry: -0.08 });
    addMesh(g, new THREE.BoxGeometry(0.52, 0.38, 0.44), matLightWood, 1.2, 1.1, -0.05);
    // Leaning rolled carpets propped tightly at the stall's back corner
    addMesh(g, carpetRollGeo, matCarpet, -w * 0.5 - 0.14, 0.65, -0.24, { rx: 0.14, rz: -0.18 });
    addMesh(g, carpetRollGeo, matBanner, -w * 0.5 - 0.26, 0.58, -0.04, { sy: 0.88, rx: 0.1, rz: -0.24 });
    details.add(g);
  };

  addMarketStall(-14.7, 26.8, Math.PI / 2, false);
  addMarketStall(14.7, 26.8, -Math.PI / 2, true);
  addMarketStall(-12.2, 48.0, Math.PI, true);
  addMarketStall(12.2, 48.0, Math.PI, false);
  addMarketStall(45.1, 24.0, -Math.PI / 2, false);
  addMarketStall(12.2, -48.0, 0, true);

  // Additional standalone rolled carpet bundles leaning flush against walls
  const addCarpetBundle = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    addMesh(g, carpetRollGeo, matCarpet, -0.14, 0.66, 0.16, { rx: -0.16, rz: 0.06 });
    addMesh(g, carpetRollGeo, matBanner, 0.12, 0.58, 0.18, { sy: 0.86, rx: -0.2, rz: -0.08 });
    addMesh(g, carpetRollGeo, matAwningTeal, 0.0, 0.11, 0.34, { rz: Math.PI / 2, sy: 0.72 });
    details.add(g);
  };

  addCarpetBundle(-3.6, 24.75, 0);
  addCarpetBundle(3.6, 24.75, 0);
  addCarpetBundle(-15.72, 31.2, Math.PI / 2);
  addCarpetBundle(15.72, 31.2, -Math.PI / 2);
  addCarpetBundle(24.0, 30.92, 0);
  addCarpetBundle(-8.5, 48.92, Math.PI);

  // Draped kilim carpets hanging over upper parapets / balconies (adds vibrant color up high)
  const addDrapedCarpet = (x: number, y: number, z: number, ry: number, useBanner = false) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const mat = useBanner ? matBanner : matCarpet;
    addMesh(g, new THREE.BoxGeometry(1.5, 1.45, 0.05), mat, 0, -0.68, 0.16);
    addMesh(g, new THREE.BoxGeometry(1.5, 0.05, 0.34), mat, 0, 0.04, 0.0);
    details.add(g);
  };

  addDrapedCarpet(-15.72, 5.75, 26.2, Math.PI / 2, false);
  addDrapedCarpet(15.72, 5.75, 21.5, -Math.PI / 2, true);
  addDrapedCarpet(0.0, 4.92, 24.85, 0, false);
  addDrapedCarpet(31.0, 5.52, 30.88, 0, true);
  addDrapedCarpet(-15.72, 5.75, -22.5, Math.PI / 2, false);
  addDrapedCarpet(15.72, 5.75, -18.5, -Math.PI / 2, false);

  // Additional upper market awnings above shopfronts
  const addMarketAwning = (x: number, y: number, z: number, width: number, depth: number, ry: number, useTeal = false) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    addMesh(g, new THREE.BoxGeometry(width, 0.06, depth), useTeal ? matAwningTeal : matAwning, 0, 0, depth * 0.5, {
      rx: 0.28,
      cast: true,
    });
    // Support struts
    for (const sx of [-width * 0.42, width * 0.42]) {
      addMesh(g, new THREE.CylinderGeometry(0.025, 0.025, depth * 0.9, 5), matDarkIron, sx, -0.35, depth * 0.42, {
        rx: -0.7,
      });
    }
    details.add(g);
  };
  addMarketAwning(-15.8, 3.65, 2.0, 4.8, 1.65, Math.PI / 2, true);
  addMarketAwning(15.8, 3.65, 2.0, 4.8, 1.65, -Math.PI / 2, false);
  addMarketAwning(-8.0, 3.7, 48.95, 5.4, 1.75, Math.PI, false);
  addMarketAwning(8.0, 3.7, -48.95, 5.4, 1.75, 0, true);
  addMarketAwning(18.2, 3.65, -22.0, 5.0, 1.65, Math.PI / 2, false);

  // -------------------------------------------------------------------------
  // 3. METAL SHOP SHUTTERS, WALL AC UNITS, PIPES/CONDUITS & LANTERN BRACKETS
  // -------------------------------------------------------------------------
  const addShopShutter = (x: number, z: number, w: number, h: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    addMesh(g, new THREE.BoxGeometry(w, h, 0.08), matShutter, 0, h / 2 + 0.08, 0.04);
    // Top steel roller-box hood
    addMesh(g, new THREE.BoxGeometry(w + 0.16, 0.34, 0.28), matDarkIron, 0, h + 0.22, 0.12, { cast: true });
    // Side guide rails
    addMesh(g, new THREE.BoxGeometry(0.1, h + 0.1, 0.14), matDarkIron, -w / 2 - 0.04, h / 2 + 0.08, 0.07);
    addMesh(g, new THREE.BoxGeometry(0.1, h + 0.1, 0.14), matDarkIron, w / 2 + 0.04, h / 2 + 0.08, 0.07);
    // Stone shop step
    addMesh(g, new THREE.BoxGeometry(w + 0.24, 0.14, 0.34), matDarkPlinth, 0, 0.07, 0.16);
    details.add(g);
  };

  addShopShutter(-15.78, 17.5, 2.8, 2.4, Math.PI / 2);
  addShopShutter(15.78, 18.8, 2.8, 2.4, -Math.PI / 2);
  addShopShutter(-15.78, -22.5, 2.8, 2.4, Math.PI / 2);
  addShopShutter(15.78, -26.0, 2.8, 2.4, -Math.PI / 2);
  addShopShutter(0.0, 24.72, 3.0, 2.4, 0);
  addShopShutter(21.08, 27.0, 2.6, 2.3, -Math.PI / 2);
  addShopShutter(-6.5, -48.98, 2.8, 2.4, 0);

  const addAcUnit = (x: number, y: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    addMesh(g, new THREE.BoxGeometry(0.92, 0.62, 0.42), matAcBox, 0, 0, 0.22, { cast: true });
    // Dark circular fan grille
    addMesh(g, new THREE.CylinderGeometry(0.22, 0.22, 0.05, 10), matDarkIron, -0.14, 0.02, 0.43, { rx: Math.PI / 2 });
    // Side louver vents
    addMesh(g, new THREE.BoxGeometry(0.24, 0.44, 0.04), matDarkIron, 0.26, 0.0, 0.43);
    // Wall mounting L-brackets
    addMesh(g, new THREE.BoxGeometry(0.06, 0.36, 0.4), matDarkIron, -0.32, -0.34, 0.2);
    addMesh(g, new THREE.BoxGeometry(0.06, 0.36, 0.4), matDarkIron, 0.32, -0.34, 0.2);
    // Copper refrigerant conduit dropping down wall
    addMesh(g, new THREE.CylinderGeometry(0.022, 0.022, 1.25, 5), matCopper, 0.42, -0.62, 0.06);
    details.add(g);
  };

  addAcUnit(-15.78, 3.9, 20.5, Math.PI / 2);
  addAcUnit(15.78, 3.8, -0.5, -Math.PI / 2);
  addAcUnit(-15.78, 4.0, -26.0, Math.PI / 2);
  addAcUnit(18.2, 3.8, -17.5, Math.PI / 2);
  addAcUnit(25.0, 3.8, 30.92, 0);
  addAcUnit(37.0, 3.9, 13.08, Math.PI);
  addAcUnit(-10.0, 3.42, 36.52, 0);
  addAcUnit(10.0, 3.42, -36.52, Math.PI);

  // Wall-mounted wrought-iron lantern brackets (y = 2.9..3.3m, flush on walls)
  const addWallLanternBracket = (x: number, y: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    addMesh(g, lanternPlateGeo, matDarkIron, 0, 0, 0.03);
    addMesh(g, lanternArmGeo, matDarkIron, 0, 0.1, 0.22);
    // Angled iron scroll brace
    addMesh(g, new THREE.BoxGeometry(0.04, 0.04, 0.32), matDarkIron, 0, -0.02, 0.15, { rx: -0.62 });
    // Lantern hood, glowing amber core & bottom finial
    addMesh(g, lanternCapGeo, matDarkIron, 0, -0.02, 0.4);
    addMesh(g, lanternGlassGeo, matLanternGlow, 0, -0.18, 0.4);
    addMesh(g, lanternCapGeo, matDarkIron, 0, -0.34, 0.4, { rx: Math.PI, sx: 0.7, sy: 0.6, sz: 0.7 });
    details.add(g);
  };

  addWallLanternBracket(-3.55, 3.1, -2.96, 0);
  addWallLanternBracket(3.55, 3.1, -2.96, 0);
  addWallLanternBracket(-3.55, 3.1, -5.04, Math.PI);
  addWallLanternBracket(3.55, 3.1, -5.04, Math.PI);
  addWallLanternBracket(27.5, 3.2, 30.94, 0);
  addWallLanternBracket(34.5, 3.2, 30.94, 0);
  addWallLanternBracket(27.5, 3.2, 13.06, Math.PI);
  addWallLanternBracket(34.5, 3.2, 13.06, Math.PI);
  addWallLanternBracket(-2.5, 3.0, 24.74, 0);
  addWallLanternBracket(2.5, 3.0, 24.74, 0);
  addWallLanternBracket(-15.76, 3.1, 14.2, Math.PI / 2);
  addWallLanternBracket(15.76, 3.1, 17.0, -Math.PI / 2);
  addWallLanternBracket(27.0, 3.1, -26.46, 0);
  addWallLanternBracket(39.5, 3.1, -18.04, Math.PI);
  addWallLanternBracket(-29.0, 3.1, -26.96, 0);
  addWallLanternBracket(-36.4, 3.1, -0.86, 0);
  addWallLanternBracket(-27.6, 3.1, -0.86, 0);
  addWallLanternBracket(-6.8, 2.95, 36.54, 0);
  addWallLanternBracket(6.8, 2.95, -36.54, Math.PI);

  // Wall-mounted pipes, conduits & junction boxes (hug walls at ~0.08m depth)
  const addWallPipeRun = (x: number, z: number, height: number, ry: number, hasHoriz = true) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    // Vertical drainage / water pipe
    addMesh(g, new THREE.CylinderGeometry(0.045, 0.045, height, 6), matRustPipe, 0, height * 0.5, 0.07);
    // Parallel thinner copper electrical conduit
    addMesh(g, new THREE.CylinderGeometry(0.022, 0.022, height * 0.84, 5), matCopper, 0.14, height * 0.42, 0.06);
    // Clamps along height
    for (const cy of [0.85, height * 0.48, height - 0.55]) {
      addMesh(g, pipeClampGeo, matDarkIron, 0.05, cy, 0.06);
    }
    // Junction box & brass shutoff valve wheel
    addMesh(g, junctionBoxGeo, matDarkIron, 0.24, 1.65, 0.08);
    addMesh(g, valveWheelGeo, matCopper, 0, 1.32, 0.15);
    if (hasHoriz) {
      addMesh(g, new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), matRustPipe, 1.05, height - 0.38, 0.07, {
        rz: Math.PI / 2,
      });
    }
    details.add(g);
  };

  addWallPipeRun(-15.76, 13.8, 5.2, Math.PI / 2, true);
  addWallPipeRun(15.76, 16.8, 5.2, -Math.PI / 2, true);
  addWallPipeRun(-15.76, -9.8, 5.2, Math.PI / 2, false);
  addWallPipeRun(15.76, -13.2, 5.2, -Math.PI / 2, true);
  addWallPipeRun(21.06, 24.6, 4.7, -Math.PI / 2, true);
  addWallPipeRun(40.94, 15.2, 4.7, Math.PI / 2, false);
  addWallPipeRun(26.2, 3.14, 4.8, 0, true);
  addWallPipeRun(-5.4, -19.96, 4.0, 0, true);
  addWallPipeRun(-12.5, -2.96, 4.9, 0, true);
  addWallPipeRun(12.5, -5.04, 4.9, Math.PI, false);
  addWallPipeRun(18.24, -13.6, 4.6, Math.PI / 2, false);
  addWallPipeRun(-18.24, -18.5, 4.6, -Math.PI / 2, false);

  // Foreground spawn-wall architectural accents (visible right on spawn!)
  addMarketAwning(10.0, 3.65, 36.5, 4.8, 1.35, 0, false);
  addMarketAwning(-10.0, 3.65, -36.5, 4.8, 1.35, Math.PI, true);
  addWallDecal(details, decalPlaneGeo, matBanner, -8.2, 2.2, 36.56, 0, 1.3, 2.1);
  addWallDecal(details, decalPlaneGeo, matBanner, 8.2, 2.2, -36.56, Math.PI, 1.3, 2.1);

  // -------------------------------------------------------------------------
  // 4. CLAY POTS / AMPHORAE, SANDBAG & RUBBLE ACCENTS, AND HANDCARTS
  // -------------------------------------------------------------------------
  const addPotCluster = (x: number, z: number, ry = 0, tipped = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    addMesh(g, amphoraGeo, matTerracottaPot, 0, 0, 0, { cast: true });
    addMesh(g, widePotGeo, matClayOchre, 0.46, 0, 0.24, { sx: 0.9, sy: 0.9, sz: 0.9, cast: true });
    if (tipped) {
      addMesh(g, amphoraGeo, matClayOchre, -0.38, 0.16, 0.34, { sx: 0.68, sy: 0.68, sz: 0.68, rx: Math.PI * 0.46, rz: 0.4 });
    } else {
      addMesh(g, amphoraGeo, matTerracottaPot, -0.34, 0, 0.36, { sx: 0.72, sy: 0.68, sz: 0.72, rz: 0.14 });
    }
    details.add(g);
  };

  addPotCluster(-14.9, 32.0, 0.4, false);
  addPotCluster(14.9, 31.5, -0.6, true);
  addPotCluster(-4.1, 22.8, 0.2, false);
  addPotCluster(4.1, 21.4, -0.8, true);
  addPotCluster(-14.6, 5.4, 0.9, false);
  addPotCluster(14.6, -2.5, -0.3, false);
  addPotCluster(28.3, -27.5, 0.5, true);
  addPotCluster(38.2, -16.8, 1.2, false);
  addPotCluster(-30.2, -28.0, -0.5, true);
  addPotCluster(-14.9, -46.8, 0.3, false);
  addPotCluster(14.9, -46.8, -0.4, false);
  addPotCluster(21.2, 14.5, 0.7, true);
  addPotCluster(39.0, 28.4, 2.2, false);
  addPotCluster(-13.2, 36.8, 0.2, true);
  addPotCluster(13.2, -36.8, -2.5, false);
  addPotCluster(-39.6, -34.6, 0.6, false);

  // Low decorative sandbag clusters tucked tightly against wall bases & bunker corners (<= 0.44m high)
  const addSandbagAccent = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    // Bottom row of 3 burlap bags
    addMesh(g, sackGeo, matBurlap, -0.44, 0.14, 0, { sx: 0.9, sy: 0.44, sz: 0.68, ry: 0.08 });
    addMesh(g, sackGeo, matBurlap, 0.04, 0.14, 0.04, { sx: 0.92, sy: 0.46, sz: 0.68, ry: -0.05 });
    addMesh(g, sackGeo, matBurlap, 0.48, 0.14, -0.02, { sx: 0.85, sy: 0.42, sz: 0.66, ry: 0.14 });
    // Upper staggered row of 2 bags
    addMesh(g, sackGeo, matBurlap, -0.22, 0.34, 0.02, { sx: 0.86, sy: 0.42, sz: 0.64, ry: -0.08 });
    addMesh(g, sackGeo, matBurlap, 0.24, 0.33, 0.0, { sx: 0.82, sy: 0.4, sz: 0.62, ry: 0.1 });
    details.add(g);
  };

  addSandbagAccent(-13.0, 2.75, 0);
  addSandbagAccent(13.0, 6.25, 0);
  addSandbagAccent(-5.5, -2.72, 0.12);
  addSandbagAccent(5.5, -2.72, -0.12);
  addSandbagAccent(38.5, -34.7, 0);
  addSandbagAccent(-39.0, -34.7, 0);
  addSandbagAccent(-31.5, -7.9, 0.06);
  addSandbagAccent(11.0, -19.7, -0.1);
  addSandbagAccent(-6.4, 34.2, Math.PI);
  addSandbagAccent(6.4, -34.2, 0);

  // Small weathered sandstone rubble & fallen plaster chunks tucked into wall corners
  const addRubblePile = (x: number, z: number, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const chunks: Array<[number, number, number, number, number, number]> = [
      [0.0, 0.11, 0.0, 1.3, 0.72, 1.1],
      [0.28, 0.08, 0.14, 0.9, 0.55, 0.85],
      [-0.24, 0.09, 0.18, 1.0, 0.6, 0.8],
      [0.12, 0.06, -0.22, 0.75, 0.45, 0.7],
      [-0.36, 0.05, -0.1, 0.62, 0.4, 0.65],
      [0.44, 0.05, -0.06, 0.58, 0.36, 0.55],
    ];
    for (let i = 0; i < chunks.length; i++) {
      const [cx, cy, cz, sx, sy, sz] = chunks[i];
      addMesh(g, rubbleGeo, i % 2 === 0 ? matRubbleStone : matDarkPlinth, cx, cy, cz, {
        rx: i * 0.7,
        ry: i * 1.1,
        sx,
        sy,
        sz,
      });
    }
    details.add(g);
  };

  addRubblePile(-15.3, -10.5, 0.4);
  addRubblePile(15.3, 9.4, -0.8);
  addRubblePile(25.4, 3.4, 0.2);
  addRubblePile(36.4, -9.4, 1.1);
  addRubblePile(-27.2, -19.0, -0.5);
  addRubblePile(-45.4, -27.4, 0.7);
  addRubblePile(45.4, -27.6, -0.7);
  addRubblePile(-14.8, -2.5, 0.3);
  addRubblePile(14.8, -5.5, 2.2);
  addRubblePile(22.4, 13.4, -0.4);

  const addWoodenCart = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    // Bed & side rails
    addMesh(g, new THREE.BoxGeometry(1.15, 0.12, 1.85), matLightWood, 0, 0.54, 0, { cast: true });
    addMesh(g, new THREE.BoxGeometry(0.08, 0.38, 1.85), matTimber, -0.56, 0.76, 0, { cast: true });
    addMesh(g, new THREE.BoxGeometry(0.08, 0.38, 1.85), matTimber, 0.56, 0.76, 0, { cast: true });
    addMesh(g, new THREE.BoxGeometry(1.15, 0.38, 0.08), matTimber, 0, 0.76, -0.9, { cast: true });
    // Two spoked wooden wheels
    for (const wx of [-0.66, 0.66]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.48, -0.1);
      wg.rotation.y = Math.PI / 2;
      addMesh(wg, wheelRimGeo, matTimber, 0, 0, 0, { cast: true });
      for (let s = 0; s < 4; s++) {
        addMesh(wg, wheelSpokeGeo, matTimber, 0, 0, 0, { rz: (s * Math.PI) / 4 });
      }
      g.add(wg);
    }
    // Pull handles & front support legs
    addMesh(g, new THREE.BoxGeometry(0.07, 0.07, 1.05), matTimber, -0.44, 0.46, 1.35, { rx: 0.2 });
    addMesh(g, new THREE.BoxGeometry(0.07, 0.07, 1.05), matTimber, 0.44, 0.46, 1.35, { rx: 0.2 });
    addMesh(g, new THREE.BoxGeometry(0.07, 0.5, 0.07), matTimber, -0.44, 0.25, 0.76);
    addMesh(g, new THREE.BoxGeometry(0.07, 0.5, 0.07), matTimber, 0.44, 0.25, 0.76);
    // Loaded burlap sacks & rolled rug inside cart
    addMesh(g, sackGeo, matBurlap, -0.2, 0.82, -0.32, { sx: 1.1, sy: 0.72, sz: 1.4, cast: true });
    addMesh(g, sackGeo, matBurlap, 0.24, 0.82, 0.16, { sx: 1.0, sy: 0.7, sz: 1.3, ry: 0.25, cast: true });
    addMesh(g, carpetRollGeo, matCarpet, 0.02, 1.02, -0.1, { rx: Math.PI / 2, ry: 0.18, sy: 0.92 });
    details.add(g);
  };

  addWoodenCart(-14.6, 14.5, 0.08);
  addWoodenCart(14.6, -15.5, Math.PI - 0.12);
  addWoodenCart(28.0, 46.8, Math.PI / 2 + 0.1);
  addWoodenCart(-27.0, -47.2, Math.PI / 2 - 0.12);

  // -------------------------------------------------------------------------
  // 5. HANGING LANTERNS, OVERHEAD CABLES & FESTIVE MARKET BANNERS
  // -------------------------------------------------------------------------
  const addHangingLantern = (x: number, y: number, z: number, cordLen = 0.65) => {
    addMesh(details, new THREE.CylinderGeometry(0.02, 0.02, cordLen, 6), matDarkIron, x, y + cordLen / 2, z);
    addMesh(details, new THREE.ConeGeometry(0.22, 0.14, 6), matDarkIron, x, y + 0.05, z);
    addMesh(details, new THREE.CylinderGeometry(0.11, 0.09, 0.26, 6), matLanternGlow, x, y - 0.12, z);
  };
  addHangingLantern(-28.0, 3.9, 13.0, 0.6);
  addHangingLantern(-41.0, 3.9, 13.0, 0.6);
  addHangingLantern(31.0, 4.1, 22.0, 0.6);
  addHangingLantern(23.5, 3.9, -9.0, 0.5);
  addHangingLantern(-23.0, 3.9, -14.5, 0.5);
  addHangingLantern(0.0, 3.8, -4.0, 0.24);

  const addFestoonedCable = (p0: THREE.Vector3, p1: THREE.Vector3, sag: number, count: number) => {
    const curve = addOverheadCable(details, p0, p1, sag, matDarkIron);
    const mats = [matBanner, matAwning, matAwningTeal];
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const pt = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const ry = Math.atan2(tangent.x, tangent.z);
      addMesh(details, flagTriGeo, mats[i % mats.length], pt.x, pt.y - 0.22, pt.z, { rx: Math.PI, ry });
    }
  };

  addFestoonedCable(new THREE.Vector3(-16, 5.4, 28), new THREE.Vector3(16, 5.4, 26), 1.3, 9);
  addFestoonedCable(new THREE.Vector3(-16, 5.4, 10), new THREE.Vector3(16, 5.4, 12), 1.1, 7);
  addFestoonedCable(new THREE.Vector3(-16, 5.3, -18), new THREE.Vector3(16, 5.3, -20), 1.1, 7);
  addOverheadCable(details, new THREE.Vector3(18, 5.4, -22), new THREE.Vector3(46, 5.8, -18), 1.2, matDarkIron);
  addOverheadCable(details, new THREE.Vector3(-16, 5.5, 42), new THREE.Vector3(16, 5.5, 40), 1.0, matDarkIron);
  addOverheadCable(details, new THREE.Vector3(-46, 5.6, -24), new THREE.Vector3(-18, 5.4, -20), 1.1, matDarkIron);

  // Vertical woven market wall banners
  for (const [bx, by, bz, ry] of [
    [-15.72, 3.4, 30.5, Math.PI / 2],
    [15.72, 3.4, 30.5, -Math.PI / 2],
    [-15.72, 3.4, -19.0, Math.PI / 2],
    [15.72, 3.4, -14.0, -Math.PI / 2],
    [31.0, 3.4, 30.96, 0],
    [-4.5, 3.4, -48.94, 0],
  ] as Array<[number, number, number, number]>) {
    addWallDecal(details, decalPlaneGeo, matBanner, bx, by, bz, ry, 1.35, 2.25);
    addMesh(details, new THREE.CylinderGeometry(0.03, 0.03, 1.55, 6), matTimber, bx, by + 1.14, bz, {
      rz: Math.PI / 2,
      ry,
    });
  }

  // -------------------------------------------------------------------------
  // 6. GROUND COBBLESTONE PATCHES, SAND DRIFTS, WEAR & WALL WEATHERING DECALS
  // -------------------------------------------------------------------------
  const driftGeo = new THREE.PlaneGeometry(5.5, 5.5);

  // Weathered sandstone cobblestone patches peeking through desert sand in plazas & lanes
  for (const [cx, cz, sc, rot] of [
    [0, 31, 1.45, 0.2],
    [-7, 22, 1.2, 0.6],
    [7, 22, 1.2, -0.4],
    [0, 6, 1.5, 0.1],
    [0, -14, 1.35, -0.3],
    [0, -34, 1.5, 0.4],
    [31, 22, 1.45, 0.0],
    [31, 36, 1.35, 0.5],
    [34, -18, 1.5, -0.2],
    [-34, -18, 1.5, 0.3],
    [-31, 36, 1.3, -0.5],
    [24, -9, 1.15, 0.0],
    [-23, -14, 1.15, 0.2],
  ] as Array<[number, number, number, number]>) {
    const m = new THREE.Mesh(driftGeo, matCobblePatch);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rot;
    m.scale.set(sc, sc * 0.9, 1);
    m.position.set(cx, 0.013, cz);
    details.add(m);
  }

  for (const [dx, dz, sc] of [
    [-12, 16, 1.35],
    [12, 16, 1.25],
    [43, 24, 1.4],
    [34, -28, 1.4],
    [-34, -28, 1.4],
    [0, 12, 1.55],
    [0, -28, 1.45],
    [-6, 38, 1.2],
    [8, 38, 1.3],
    [24, 3, 1.2],
    [-25, -14, 1.25],
    [42, -6, 1.15],
    [-45, -32, 1.25],
    [45, -32, 1.25],
    [-14, -42, 1.3],
    [14, -42, 1.3],
    [-44, 34, 1.3],
    [44, 36, 1.3],
  ] as Array<[number, number, number]>) {
    const m = new THREE.Mesh(driftGeo, matSandDrift);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = dx * 0.3;
    m.scale.set(sc, sc * 0.85, 1);
    m.position.set(dx, 0.016, dz);
    details.add(m);
  }

  for (const [wx, wz, sc] of [
    [0, 28, 1.3],
    [0, -10, 1.25],
    [32, 34, 1.4],
    [-32, 34, 1.4],
    [33, -14, 1.2],
    [-34, -14, 1.2],
    [0, -4, 1.15],
    [31, 14, 1.15],
    [-32, -2, 1.2],
  ] as Array<[number, number, number]>) {
    const m = new THREE.Mesh(driftGeo, matDirtWear);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(sc, sc, 1);
    m.position.set(wx, 0.018, wz);
    details.add(m);
  }

  // Wall grime & exposed plaster-chip patches on large walls
  for (const [wx, wy, wz, ry, sx, sy, chip] of [
    [-15.74, 2.5, 22.0, Math.PI / 2, 4.6, 4.4, false],
    [15.74, 2.6, 22.5, -Math.PI / 2, 4.4, 4.2, true],
    [-15.74, 2.5, -6.5, Math.PI / 2, 4.8, 4.4, true],
    [15.74, 2.5, 5.5, -Math.PI / 2, 4.4, 4.4, false],
    [0, 2.6, 48.94, Math.PI, 6.2, 4.8, false],
    [0, 2.6, -48.94, 0, 6.2, 4.8, true],
    [31.5, 2.4, 3.15, 0, 5.2, 4.2, true],
    [-31.5, 2.4, -0.84, 0, 4.8, 4.2, false],
    [25.0, 2.4, 30.95, 0, 3.6, 3.4, true],
    [37.0, 2.4, 13.05, Math.PI, 3.8, 3.4, false],
    [-9.5, 2.4, -2.95, 0, 4.2, 3.8, true],
    [9.5, 2.4, -5.05, Math.PI, 4.2, 3.8, false],
    [-2.2, 2.2, -19.95, 0, 4.0, 3.4, true],
    [11.2, 2.2, -22.05, Math.PI, 3.8, 3.4, false],
    [36.85, 2.5, -5.0, -Math.PI / 2, 4.4, 3.8, true],
    [18.25, 2.5, -24.0, Math.PI / 2, 4.6, 4.0, false],
    [-18.25, 2.5, -24.0, -Math.PI / 2, 4.6, 4.0, true],
    [10.0, 2.1, 34.45, Math.PI, 4.0, 3.2, true],
    [-10.0, 2.1, -34.45, 0, 4.0, 3.2, false],
  ] as Array<[number, number, number, number, number, number, boolean]>) {
    addWallDecal(details, decalPlaneGeo, chip ? matPlasterChip : matWallGrime, wx, wy, wz, ry, sx, sy);
  }

  // -------------------------------------------------------------------------
  // 7. DATE PALM CLUSTERS, CYPRESS & LAYERED 360-DEGREE MEDINA SKYLINE
  // -------------------------------------------------------------------------
  const addDatePalm = (x: number, z: number, height: number, tilt: number, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const segs = 6;
    let curY = 0;
    let curX = 0;
    for (let i = 0; i < segs; i++) {
      const sh = height / segs;
      const rTop = 0.3 - i * 0.032;
      const rBot = 0.36 - i * 0.034;
      addMesh(g, new THREE.CylinderGeometry(rTop, rBot, sh + 0.14, 7), matPalmTrunk, curX, curY + sh / 2, 0, {
        rz: -tilt * (i + 1) * 0.055,
      });
      curY += sh;
      curX += Math.sin(tilt * (i + 1) * 0.055) * sh;
    }
    // Date clusters under crown
    for (let d = 0; d < 3; d++) {
      const da = (d / 3) * Math.PI * 2;
      addMesh(g, new THREE.SphereGeometry(0.28, 6, 5), matClayOchre, curX + Math.cos(da) * 0.35, curY - 0.35, Math.sin(da) * 0.35);
    }
    // 2-tier arched palm fronds
    const frondInner = new THREE.BoxGeometry(0.46, 0.05, 2.4);
    const frondOuter = new THREE.BoxGeometry(0.36, 0.04, 2.2);
    for (let f = 0; f < 9; f++) {
      const fg = new THREE.Group();
      fg.position.set(curX, curY, 0);
      fg.rotation.y = (f / 9) * Math.PI * 2 + (f % 2) * 0.18;
      const matL = f % 2 === 0 ? matPalmLeaf : matPalmLeafDark;
      addMesh(fg, frondInner, matL, 0, 0.35, 1.15, { rx: 0.18 + (f % 3) * 0.08 });
      addMesh(fg, frondOuter, matL, 0, 0.15, 3.05, { rx: 0.56 + (f % 3) * 0.08 });
      g.add(fg);
    }
    details.add(g);
  };

  // Multi-palm clusters around all 4 sides outside perimeter
  addDatePalm(55.5, -8.0, 13.0, 0.55, 0.2);
  addDatePalm(58.5, -5.0, 10.2, 0.4, 2.1);
  addDatePalm(55.5, 16.0, 11.8, 0.5, 1.1);
  addDatePalm(57.8, 19.5, 9.5, -0.4, 3.0);
  addDatePalm(-55.5, -18.0, 12.6, -0.5, 0.4);
  addDatePalm(-58.2, -14.5, 9.8, 0.35, 2.4);
  addDatePalm(-55.5, 12.0, 11.4, 0.42, 1.7);
  addDatePalm(26.0, -58.0, 13.5, 0.45, 0.7);
  addDatePalm(30.5, -60.5, 10.4, -0.4, 2.8);
  addDatePalm(-28.0, -58.5, 12.0, -0.42, 1.3);
  addDatePalm(-28.0, 58.0, 12.4, -0.45, 0.9);
  addDatePalm(-24.0, 60.2, 9.6, 0.38, 3.5);
  addDatePalm(28.0, 58.5, 11.6, 0.48, 2.2);

  // Tall desert cypress silhouettes peeking over perimeter walls
  const cypressGeo = new THREE.ConeGeometry(1.15, 9.5, 7);
  for (const [cx, cz, sc] of [
    [54.5, -36, 1.05],
    [56.2, -33, 0.85],
    [-54.5, 38, 1.0],
    [-56.5, 34, 0.88],
    [-16, -57, 1.1],
    [16, 57, 1.0],
  ] as Array<[number, number, number]>) {
    addMesh(details, cypressGeo, matCypress, cx, 4.75 * sc + 1.2, cz, { sx: sc, sy: sc, sz: sc });
  }

  // Helper: Rooftop antenna / satellite dish / water-tank detail on distant Medina rooftops
  const addRoofAntenna = (x: number, y: number, z: number, h = 4.2) => {
    addMesh(details, new THREE.CylinderGeometry(0.05, 0.08, h, 5), matDarkIron, x, y + h * 0.5, z);
    addMesh(details, new THREE.BoxGeometry(1.6, 0.06, 0.06), matDarkIron, x, y + h * 0.82, z);
    addMesh(details, new THREE.BoxGeometry(1.1, 0.06, 0.06), matDarkIron, x, y + h * 0.64, z, { ry: Math.PI / 2 });
  };

  const addRoofDish = (x: number, y: number, z: number, ry = 0.6) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    addMesh(g, new THREE.CylinderGeometry(0.08, 0.1, 0.9, 5), matDarkIron, 0, 0.45, 0);
    addMesh(g, new THREE.ConeGeometry(0.95, 0.38, 10, 1, true), matAcBox, 0, 1.05, 0.12, { rx: 0.95 });
    details.add(g);
  };

  const addRoofWaterTank = (x: number, y: number, z: number) => {
    for (const [lx, lz] of [
      [-0.7, -0.7],
      [0.7, -0.7],
      [-0.7, 0.7],
      [0.7, 0.7],
    ]) {
      addMesh(details, new THREE.BoxGeometry(0.14, 1.5, 0.14), matDarkIron, x + lx, y + 0.75, z + lz);
    }
    addMesh(details, new THREE.CylinderGeometry(1.05, 1.05, 1.65, 10), matAcBox, x, y + 2.25, z);
    addMesh(details, new THREE.ConeGeometry(1.12, 0.42, 10), matRustPipe, x, y + 3.25, z);
  };

  // Detailed domes with drum bases & golden finials on existing skyline towers
  const addDetailedDome = (x: number, y: number, z: number, radius: number, pointed = false) => {
    // Octagonal drum base
    addMesh(details, new THREE.CylinderGeometry(radius * 0.96, radius * 1.02, 1.6, 8), matStoneTrim, x, y + 0.8, z);
    // Dome cupola
    addMesh(
      details,
      new THREE.SphereGeometry(radius, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      matSkylineLight,
      x,
      y + 1.5,
      z,
      { sy: pointed ? 1.28 : 1.0 }
    );
    // Golden spire & crescent finial
    const topY = y + 1.5 + radius * (pointed ? 1.28 : 1.0);
    addMesh(details, new THREE.CylinderGeometry(0.07, 0.14, 2.2, 6), matGoldSpire, x, topY + 1.0, z);
    addMesh(details, new THREE.SphereGeometry(0.28, 8, 6), matGoldSpire, x, topY + 1.4, z);
  };

  addDetailedDome(-60, 16, -32, 3.8, true);
  addDetailedDome(60, 18, -24, 4.0, false);
  addDetailedDome(0, 15, -64, 5.0, true);
  // Flanking secondary cupolas on central North mosque
  addDetailedDome(-6.5, 14.5, -64, 2.3, false);
  addDetailedDome(6.5, 14.5, -64, 2.3, false);

  // Detailed tiered minarets with square bases, octagonal shafts, twin galleries & spires
  const addMinaret = (x: number, z: number, h: number, variant = 0) => {
    const baseH = h * 0.28;
    const shaftH = h * 0.72;
    addMesh(details, new THREE.BoxGeometry(3.8, baseH, 3.8), matSkylineTerracotta, x, baseH * 0.5, z);
    addMesh(details, new THREE.CylinderGeometry(1.35, 1.75, shaftH, 8), matSkylineWarm, x, baseH + shaftH * 0.5, z);
    // Lower projecting balcony (shurfa)
    addMesh(details, new THREE.CylinderGeometry(2.25, 1.7, 0.95, 8), matStoneTrim, x, h * 0.64, z);
    addMesh(details, new THREE.CylinderGeometry(2.3, 2.3, 0.45, 8), matDarkPlinth, x, h * 0.64 + 0.62, z);
    // Upper lantern gallery
    addMesh(details, new THREE.CylinderGeometry(1.9, 1.5, 0.8, 8), matStoneTrim, x, h * 0.86, z);
    if (variant % 2 === 0) {
      addMesh(details, new THREE.ConeGeometry(1.45, 4.6, 8), matSkylineLight, x, h + 2.2, z);
      addMesh(details, new THREE.CylinderGeometry(0.08, 0.14, 2.2, 6), matGoldSpire, x, h + 5.2, z);
    } else {
      addMesh(
        details,
        new THREE.SphereGeometry(1.55, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        matSkylineLight,
        x,
        h,
        z,
        { sy: 1.4 }
      );
      addMesh(details, new THREE.CylinderGeometry(0.08, 0.14, 2.4, 6), matGoldSpire, x, h + 3.1, z);
    }
  };

  addMinaret(-42, -68, 27, 0);
  addMinaret(44, -66, 30, 1);
  addMinaret(68, 6, 24, 0);
  addMinaret(-68, 10, 23, 1);
  addMinaret(-18, -78, 32, 1);
  addMinaret(66, -54, 26, 0);
  addMinaret(-62, 56, 22, 0);
  addMinaret(32, 72, 25, 1);

  // Layered multi-tiered Medina skyline buildings with wind-catchers, domes, water tanks & antennas
  const skylineBuildings: Array<[number, number, number, number, number, number, 'dome' | 'tank' | 'antenna' | 'windcatcher']> = [
    [-72, -52, 16, 14, 14, 0, 'dome'],
    [-26, -72, 18, 19, 12, 1, 'windcatcher'],
    [24, -74, 16, 17, 14, 0, 'antenna'],
    [72, -46, 15, 15, 16, 2, 'tank'],
    [72, 42, 16, 13, 14, 0, 'antenna'],
    [-72, 46, 16, 14, 16, 1, 'dome'],
    [16, 68, 18, 15, 12, 0, 'windcatcher'],
    [-18, 68, 16, 13, 12, 2, 'tank'],
    [-78, -12, 15, 17, 18, 1, 'antenna'],
    [78, -6, 14, 16, 18, 0, 'dome'],
    [52, 68, 16, 14, 14, 2, 'antenna'],
    [-52, -72, 16, 16, 14, 0, 'windcatcher'],
    [0, 74, 20, 14, 12, 1, 'dome'],
    [-74, 22, 14, 12, 14, 2, 'tank'],
    [74, 20, 14, 13, 14, 1, 'windcatcher'],
  ];
  const skyMats = [matSkylineLight, matSkylineWarm, matSkylineTerracotta];
  for (const [sx, sz, sw, sh, sd, matIdx, crown] of skylineBuildings) {
    addMesh(details, new THREE.BoxGeometry(sw, sh, sd), skyMats[matIdx], sx, sh / 2, sz);
    // Stepped upper terrace room
    const tw = sw * 0.48;
    const td = sd * 0.48;
    addMesh(details, new THREE.BoxGeometry(tw, 3.0, td), matStoneTrim, sx + 1.2, sh + 1.5, sz);
    // Parapet rim
    addMesh(details, new THREE.BoxGeometry(sw + 0.5, 0.65, sd + 0.5), matDarkPlinth, sx, sh + 0.2, sz);
    if (crown === 'dome') {
      addDetailedDome(sx - sw * 0.16, sh, sz, 2.4, true);
      addRoofAntenna(sx + sw * 0.28, sh + 3.0, sz - 1.0, 3.6);
    } else if (crown === 'tank') {
      addRoofWaterTank(sx - sw * 0.22, sh, sz + 1.0);
      addRoofDish(sx + sw * 0.22, sh + 3.0, sz - 1.2, sx * 0.1);
    } else if (crown === 'antenna') {
      addRoofAntenna(sx + 1.2, sh + 3.0, sz, 5.2);
      addRoofDish(sx - sw * 0.26, sh, sz + 1.5, sz * 0.08);
    } else {
      // Traditional desert wind-catcher tower (Badgir)
      addMesh(details, new THREE.BoxGeometry(3.2, 5.4, 3.2), matSkylineLight, sx - sw * 0.2, sh + 2.7, sz);
      addMesh(details, new THREE.BoxGeometry(3.6, 0.45, 3.6), matDarkPlinth, sx - sw * 0.2, sh + 5.5, sz);
      addRoofAntenna(sx + sw * 0.24, sh + 3.0, sz, 3.4);
    }
  }

  // Far-horizon warm desert ridges / mesas softly fading into atmospheric fog (radius ~104..120m)
  const ridgeCoords: Array<[number, number, number, number, number]> = [
    [-98, -86, 48, 22, 0.3],
    [0, -108, 62, 26, 0.0],
    [98, -82, 52, 24, -0.4],
    [110, 0, 56, 20, 1.5],
    [96, 86, 46, 21, 0.5],
    [0, 108, 58, 23, 0.1],
    [-98, 84, 50, 19, -0.35],
    [-110, -4, 54, 22, 1.55],
  ];
  for (const [rx, rz, rw, rh, ry] of ridgeCoords) {
    addMesh(details, new THREE.ConeGeometry(rw * 0.55, rh, 6), matSkylineMesa, rx, rh * 0.46, rz, {
      ry,
      sx: 1.45,
      sz: 0.72,
    });
    // Flattened mesa cap
    addMesh(details, new THREE.CylinderGeometry(rw * 0.22, rw * 0.34, rh * 0.68, 7), matSkylineMesa, rx + 8, rh * 0.34, rz - 6, {
      ry: ry + 0.5,
    });
  }
}

// ============================================================================
// MAP 2 DETAILS: RS_ALTSTADT (Altstadt-Hof — Expanded 100m x 104m)
// ============================================================================
export function addAltstadtDetails(group: THREE.Group, textures: RetroTextures): void {
  const details = new THREE.Group();
  details.name = 'AltstadtDetails';
  group.add(details);

  const matStoneTrim = new THREE.MeshStandardMaterial({
    map: textures.pbr.pillarStone.map,
    normalMap: textures.pbr.pillarStone.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: textures.pbr.pillarStone.roughnessMap,
    color: 0xa2a59d,
    roughness: 0.86,
    metalness: 0.04,
  });
  const matCurbStone = new THREE.MeshStandardMaterial({
    map: textures.pbr.pillarStone.map,
    color: 0x6e716a,
    roughness: 0.9,
    metalness: 0.03,
  });
  const matBrickChimney = new THREE.MeshStandardMaterial({
    map: textures.pbr.brickWall.map,
    normalMap: textures.pbr.brickWall.normalMap,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matWroughtIron = new THREE.MeshStandardMaterial({ color: 0x202427, roughness: 0.4, metalness: 0.84 });
  const matBronze = new THREE.MeshStandardMaterial({ color: 0x5c523b, roughness: 0.44, metalness: 0.72 });
  const matTerracotta = new THREE.MeshStandardMaterial({
    map: textures.pbr.terracottaRoof.map,
    normalMap: textures.pbr.terracottaRoof.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.pbr.terracottaRoof.roughnessMap,
    roughness: 0.84,
    metalness: 0.03,
  });
  const matAwning = new THREE.MeshStandardMaterial({
    map: textures.awningAltstadt,
    roughness: 0.85,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const matShutterGreen = new THREE.MeshStandardMaterial({ color: 0x355441, roughness: 0.8, metalness: 0.05 });
  const matWindow = new THREE.MeshStandardMaterial({
    map: textures.windowShutter,
    roughness: 0.35,
    metalness: 0.25,
  });
  const matIvy = new THREE.MeshStandardMaterial({
    map: textures.ivyDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.86,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matFoliage = new THREE.MeshStandardMaterial({ color: 0x3f6b2c, roughness: 0.86 });
  const matFlowerRed = new THREE.MeshStandardMaterial({ color: 0xc94238, roughness: 0.78 });
  const matFlowerYellow = new THREE.MeshStandardMaterial({ color: 0xe3b63b, roughness: 0.78 });
  const matFlowerPurple = new THREE.MeshStandardMaterial({ color: 0x8756a8, roughness: 0.78 });
  const matOakWood = new THREE.MeshStandardMaterial({
    map: textures.pbr.crateWood.map,
    color: 0x785432,
    roughness: 0.86,
    metalness: 0.03,
  });
  const matTableCloth = new THREE.MeshStandardMaterial({ color: 0xe8e0cf, roughness: 0.88 });
  const matUmbrella = new THREE.MeshStandardMaterial({ color: 0x8f3428, roughness: 0.84, side: THREE.DoubleSide });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff0c4,
    emissive: 0xffc66b,
    emissiveIntensity: 2.4,
    roughness: 0.24,
  });
  const matWater = new THREE.MeshStandardMaterial({
    color: 0x3d889c,
    roughness: 0.1,
    metalness: 0.38,
    transparent: true,
    opacity: 0.84,
  });
  const matWaterJet = new THREE.MeshStandardMaterial({
    color: 0xbce6f2,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.62,
  });
  const matPuddle = new THREE.MeshStandardMaterial({
    map: textures.puddleDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.08,
    metalness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matDrain = new THREE.MeshStandardMaterial({
    map: textures.drainGrate,
    roughness: 0.52,
    metalness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matWallGrime = new THREE.MeshStandardMaterial({
    map: textures.wallGrimeDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  // Shared geometries
  const decalPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const barrelProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.35, 0.25),
    new THREE.Vector2(0.37, 0.48),
    new THREE.Vector2(0.35, 0.72),
    new THREE.Vector2(0.28, 0.96),
    new THREE.Vector2(0.0, 0.96),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelProfile, 12);
  const barrelHoopGeo = new THREE.TorusGeometry(0.355, 0.018, 5, 12);
  const balusterGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.96, 5);
  const shrubGeo = new THREE.DodecahedronGeometry(0.28, 0);
  const blossomGeo = new THREE.SphereGeometry(0.09, 6, 5);

  // -------------------------------------------------------------------------
  // 1. DETAILED CENTRAL FOUNTAIN AT (0, -1) WITH CASCADING WATER JETS
  // -------------------------------------------------------------------------
  addMesh(details, new THREE.BoxGeometry(4.5, 0.08, 4.5), matWater, 0, 1.24, -1.0, { receive: true });
  // Carved coping rim & corner piers
  addMesh(details, new THREE.BoxGeometry(5.5, 0.18, 0.36), matStoneTrim, 0, 1.32, -3.5, { cast: true });
  addMesh(details, new THREE.BoxGeometry(5.5, 0.18, 0.36), matStoneTrim, 0, 1.32, 1.5, { cast: true });
  addMesh(details, new THREE.BoxGeometry(0.36, 0.18, 5.5), matStoneTrim, -2.5, 1.32, -1.0, { cast: true });
  addMesh(details, new THREE.BoxGeometry(0.36, 0.18, 5.5), matStoneTrim, 2.5, 1.32, -1.0, { cast: true });
  for (const [cx, cz] of [
    [-2.5, -3.5],
    [2.5, -3.5],
    [-2.5, 1.5],
    [2.5, 1.5],
  ]) {
    addMesh(details, new THREE.BoxGeometry(0.46, 0.34, 0.46), matStoneTrim, cx, 1.42, cz, { cast: true });
  }
  // Stepped stone base skirt around fountain
  addMesh(details, new THREE.BoxGeometry(5.85, 0.24, 5.85), matCurbStone, 0, 0.12, -1.0);
  // Tiered upper stone basins & bronze finial
  addMesh(details, new THREE.CylinderGeometry(1.38, 0.82, 0.38, 12), matStoneTrim, 0, 3.85, -1.0, { cast: true });
  addMesh(details, new THREE.CylinderGeometry(1.16, 1.16, 0.06, 12), matWater, 0, 4.05, -1.0);
  addMesh(details, new THREE.CylinderGeometry(0.68, 0.42, 0.28, 10), matStoneTrim, 0, 4.55, -1.0, { cast: true });
  addMesh(details, new THREE.CylinderGeometry(0.08, 0.14, 0.72, 8), matBronze, 0, 5.02, -1.0, { cast: true });
  addMesh(details, new THREE.SphereGeometry(0.18, 10, 8), matBronze, 0, 5.42, -1.0);
  // 4 bronze spouts + translucent parabolic cascading water jets
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    addMesh(details, new THREE.CylinderGeometry(0.05, 0.07, 0.35, 6), matBronze, dx * 0.92, 3.45, -1.0 + dz * 0.92, {
      rx: dz * Math.PI * 0.5,
      rz: -dx * Math.PI * 0.5,
    });
    const jetCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(dx * 1.05, 3.45, -1.0 + dz * 1.05),
      new THREE.Vector3(dx * 1.65, 3.1, -1.0 + dz * 1.65),
      new THREE.Vector3(dx * 1.9, 1.24, -1.0 + dz * 1.9)
    );
    const jetMesh = new THREE.Mesh(new THREE.TubeGeometry(jetCurve, 10, 0.055, 6, false), matWaterJet);
    details.add(jetMesh);
  }

  // -------------------------------------------------------------------------
  // 2. ARCHITECTURAL VARIETY: SLOPED ROOFS, CHIMNEYS, ARCHES & BASEBOARDS
  // -------------------------------------------------------------------------
  const addGableRoof = (x: number, y: number, z: number, w: number, h: number, d: number, axis: 'x' | 'z' = 'z') => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (axis === 'x') g.rotation.y = Math.PI / 2;
    const span = axis === 'x' ? d : w;
    const len = axis === 'x' ? w : d;
    const slopeLen = Math.hypot(span * 0.54, h);
    const angle = Math.atan2(h, span * 0.5);
    addMesh(g, new THREE.BoxGeometry(slopeLen, 0.22, len + 0.8), matTerracotta, -span * 0.26, h * 0.5, 0, {
      rz: angle,
      cast: true,
    });
    addMesh(g, new THREE.BoxGeometry(slopeLen, 0.22, len + 0.8), matTerracotta, span * 0.26, h * 0.5, 0, {
      rz: -angle,
      cast: true,
    });
    // Ridge beam
    addMesh(g, new THREE.BoxGeometry(0.32, 0.32, len + 0.9), matStoneTrim, 0, h + 0.05, 0);
    details.add(g);
  };

  // Sloped terracotta roofs on Gasthaus, Nord-Kiosk & B-Lagerhalle
  addGableRoof(31.5, 5.75, 18.0, 21.0, 3.1, 18.0, 'z');
  addGableRoof(0, 4.8, -20.0, 5.8, 1.5, 5.0, 'z');
  addGableRoof(-33.5, 5.75, 13.0, 31.6, 3.0, 28.6, 'z');

  // Perimeter sloped terracotta eaves overhanging playable courtyard walls
  addMesh(details, new THREE.BoxGeometry(102, 0.24, 2.6), matTerracotta, 0, 7.55, -51.6, { rx: 0.36 });
  addMesh(details, new THREE.BoxGeometry(102, 0.24, 2.6), matTerracotta, 0, 7.55, 51.6, { rx: -0.36 });
  addMesh(details, new THREE.BoxGeometry(2.6, 0.24, 104), matTerracotta, -49.6, 7.55, 0, { rz: -0.36 });
  addMesh(details, new THREE.BoxGeometry(2.6, 0.24, 104), matTerracotta, 49.6, 7.55, 0, { rz: 0.36 });

  // Brick chimneys with terracotta pots on Gasthaus, B-Lagerhalle & perimeter
  for (const [cx, cy, cz] of [
    [26.5, 6.8, 22.0],
    [36.5, 6.8, 13.5],
    [-26.0, 6.8, 20.0],
    [-40.0, 6.8, 6.0],
    [-20.0, 7.2, -52.5],
    [18.0, 7.2, 52.5],
  ] as Array<[number, number, number]>) {
    addMesh(details, new THREE.BoxGeometry(1.15, 2.2, 1.15), matBrickChimney, cx, cy + 1.1, cz, { cast: true });
    addMesh(details, new THREE.BoxGeometry(1.36, 0.22, 1.36), matStoneTrim, cx, cy + 2.24, cz);
    addMesh(details, new THREE.CylinderGeometry(0.16, 0.2, 0.5, 7), matTerracotta, cx - 0.24, cy + 2.55, cz);
    addMesh(details, new THREE.CylinderGeometry(0.16, 0.2, 0.5, 7), matTerracotta, cx + 0.24, cy + 2.55, cz);
  }

  // Arched stone brackets & keystones under Süd-Arkade (Z = 18) & Nord-Arkade (Z = -20)
  for (const az of [18.0, -20.0]) {
    for (const ax of [-5.2, 5.2]) {
      addMesh(details, new THREE.BoxGeometry(0.55, 0.65, 2.7), matStoneTrim, ax, 4.1, az, { cast: true });
      addMesh(details, new THREE.BoxGeometry(1.25, 0.42, 2.45), matStoneTrim, ax - 2.35, 3.65, az, { rz: 0.52 });
      addMesh(details, new THREE.BoxGeometry(1.25, 0.42, 2.45), matStoneTrim, ax + 2.35, 3.65, az, { rz: -0.52 });
    }
  }

  // Granite baseboards & wall cornices along Brunnenplatz dividers
  for (const [bx, bz, len, sign] of [
    [-15.8, 23.0, 21.5, 1],
    [-15.8, -2.5, 16.5, 1],
    [-15.8, -24.5, 14.5, 1],
    [15.8, 25.0, 17.5, -1],
    [15.8, 1.5, 16.5, -1],
    [15.8, -22.5, 18.5, -1],
  ] as Array<[number, number, number, number]>) {
    addMesh(details, new THREE.BoxGeometry(0.22, 0.42, len), matCurbStone, bx + sign * 0.08, 0.21, bz);
    addMesh(details, new THREE.BoxGeometry(0.32, 0.26, len), matStoneTrim, bx + sign * 0.14, 5.72, bz, { cast: true });
  }

  // -------------------------------------------------------------------------
  // 3. ARCHED WINDOWS WITH WOODEN SHUTTERS & WROUGHT-IRON BALCONIES
  // -------------------------------------------------------------------------
  const addArchedWindow = (x: number, y: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    addMesh(g, new THREE.BoxGeometry(1.22, 1.82, 0.08), matWindow, 0, 0, 0.04);
    // Projecting stone sill
    addMesh(g, new THREE.BoxGeometry(1.46, 0.14, 0.24), matStoneTrim, 0, -0.94, 0.12, { cast: true });
    // Angled open wooden shutters flanking window
    addMesh(g, new THREE.BoxGeometry(0.46, 1.66, 0.07), matShutterGreen, -0.82, -0.04, 0.12, { ry: 0.28, cast: true });
    addMesh(g, new THREE.BoxGeometry(0.46, 1.66, 0.07), matShutterGreen, 0.82, -0.04, 0.12, { ry: -0.28, cast: true });
    details.add(g);
  };

  for (const [wx, wy, wz, ry] of [
    [-15.78, 3.5, 27.5, Math.PI / 2],
    [-15.78, 3.5, 19.5, Math.PI / 2],
    [-15.78, 3.5, -5.5, Math.PI / 2],
    [15.78, 3.5, 28.0, -Math.PI / 2],
    [15.78, 3.5, 4.5, -Math.PI / 2],
    [15.78, 3.5, -26.0, -Math.PI / 2],
    [25.5, 3.5, 26.92, 0],
    [37.5, 3.5, 26.92, 0],
    [25.5, 3.5, 9.08, Math.PI],
    [37.5, 3.5, 9.08, Math.PI],
    [49.96, 3.8, -6.0, -Math.PI / 2],
    [49.96, 3.8, 12.0, -Math.PI / 2],
    [-8.0, 4.3, 51.96, Math.PI],
    [8.0, 4.3, 51.96, Math.PI],
    [-8.0, 4.3, -51.96, 0],
    [8.0, 4.3, -51.96, 0],
  ] as Array<[number, number, number, number]>) {
    addArchedWindow(wx, wy, wz, ry);
  }

  const addBalcony = (x: number, y: number, z: number, w: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const d = 1.05;
    // Stone slab & carved corbels
    addMesh(g, new THREE.BoxGeometry(w, 0.18, d), matStoneTrim, 0, 0, d / 2, { cast: true });
    for (const cx of [-w * 0.36, 0, w * 0.36]) {
      addMesh(g, new THREE.BoxGeometry(0.2, 0.42, 0.65), matStoneTrim, cx, -0.28, 0.34);
    }
    // Wrought-iron top & bottom rails
    addMesh(g, new THREE.BoxGeometry(w, 0.06, 0.06), matWroughtIron, 0, 1.04, d - 0.05);
    addMesh(g, new THREE.BoxGeometry(w, 0.05, 0.05), matWroughtIron, 0, 0.18, d - 0.05);
    addMesh(g, new THREE.BoxGeometry(0.06, 0.06, d), matWroughtIron, -w / 2 + 0.04, 1.04, d / 2);
    addMesh(g, new THREE.BoxGeometry(0.06, 0.06, d), matWroughtIron, w / 2 - 0.04, 1.04, d / 2);
    // Vertical iron balusters
    const nBal = Math.max(5, Math.floor(w / 0.34));
    for (let i = 0; i <= nBal; i++) {
      const bx = -w / 2 + 0.08 + (i / nBal) * (w - 0.16);
      addMesh(g, balusterGeo, matWroughtIron, bx, 0.56, d - 0.05);
    }
    // Flower window box hanging on balcony front
    addMesh(g, new THREE.BoxGeometry(w * 0.55, 0.24, 0.24), matTerracotta, 0, 0.94, d + 0.1);
    for (let f = -2; f <= 2; f++) {
      addMesh(g, shrubGeo, matFoliage, f * 0.32, 1.12, d + 0.12, { sx: 0.72, sy: 0.55, sz: 0.72 });
      addMesh(g, blossomGeo, f % 2 === 0 ? matFlowerRed : matFlowerYellow, f * 0.32, 1.24, d + 0.16);
    }
    details.add(g);
  };

  addBalcony(-15.8, 3.6, 1.5, 3.4, Math.PI / 2);
  addBalcony(15.8, 3.6, -1.5, 3.4, -Math.PI / 2);
  addBalcony(15.8, 3.6, 22.0, 3.4, -Math.PI / 2);
  addBalcony(-15.8, 3.6, -24.5, 3.2, Math.PI / 2);
  addBalcony(0, 3.9, 51.98, 4.2, Math.PI);
  addBalcony(0, 3.9, -51.98, 4.2, 0);

  // -------------------------------------------------------------------------
  // 4. CAFÉ AWNINGS, BISTRO TABLES & CHAIRS, FLOWER PLANTERS & WALL IVY
  // -------------------------------------------------------------------------
  const addCafeAwning = (x: number, y: number, z: number, width: number, depth: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    addMesh(g, new THREE.BoxGeometry(width, 0.05, depth), matAwning, 0, 0, depth * 0.5, { rx: 0.28, cast: true });
    for (const sx of [-width * 0.42, width * 0.42]) {
      addMesh(g, new THREE.CylinderGeometry(0.024, 0.024, depth * 0.88, 5), matWroughtIron, sx, -0.34, depth * 0.42, {
        rx: -0.7,
      });
    }
    details.add(g);
  };
  addCafeAwning(-15.8, 3.3, 24.0, 5.2, 1.6, Math.PI / 2);
  addCafeAwning(15.8, 3.3, 24.0, 5.2, 1.6, -Math.PI / 2);
  addCafeAwning(49.9, 3.4, 2.0, 5.4, 1.7, -Math.PI / 2);
  addCafeAwning(18.2, 3.3, -22.5, 4.8, 1.5, Math.PI / 2);

  const addCafeSet = (x: number, z: number, ry: number, withUmbrella = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    // Bistro pedestal table
    addMesh(g, new THREE.CylinderGeometry(0.24, 0.3, 0.06, 8), matWroughtIron, 0, 0.03, 0);
    addMesh(g, new THREE.CylinderGeometry(0.035, 0.04, 0.72, 6), matWroughtIron, 0, 0.39, 0);
    addMesh(g, new THREE.CylinderGeometry(0.46, 0.46, 0.05, 12), matTableCloth, 0, 0.76, 0, { cast: true });
    // Coffee cups on table
    addMesh(g, new THREE.CylinderGeometry(0.045, 0.035, 0.08, 6), matTableCloth, -0.14, 0.82, 0.08);
    addMesh(g, new THREE.CylinderGeometry(0.045, 0.035, 0.08, 6), matTableCloth, 0.16, 0.82, -0.06);
    // 2 wrought-iron cafe chairs flanking table
    for (const [cx, cz, cry] of [
      [-0.68, 0.12, Math.PI / 2 - 0.18],
      [0.68, -0.1, -Math.PI / 2 + 0.22],
    ]) {
      const cg = new THREE.Group();
      cg.position.set(cx, 0, cz);
      cg.rotation.y = cry;
      addMesh(cg, new THREE.CylinderGeometry(0.22, 0.22, 0.04, 8), matOakWood, 0, 0.46, 0, { cast: true });
      addMesh(cg, new THREE.BoxGeometry(0.38, 0.44, 0.04), matWroughtIron, 0, 0.72, -0.2);
      for (const lx of [-0.15, 0.15]) {
        for (const lz of [-0.15, 0.15]) {
          addMesh(cg, new THREE.CylinderGeometry(0.016, 0.016, 0.46, 5), matWroughtIron, lx, 0.23, lz);
        }
      }
      g.add(cg);
    }
    if (withUmbrella) {
      addMesh(g, new THREE.CylinderGeometry(0.03, 0.03, 2.45, 6), matOakWood, 0, 1.25, 0);
      addMesh(g, new THREE.ConeGeometry(1.25, 0.38, 8), matUmbrella, 0, 2.52, 0, { cast: true });
    }
    details.add(g);
  };

  addCafeSet(-14.2, 23.2, Math.PI / 2, false);
  addCafeSet(-14.2, 25.6, Math.PI / 2 + 0.15, false);
  addCafeSet(14.2, 23.2, -Math.PI / 2, false);
  addCafeSet(14.2, 25.6, -Math.PI / 2 - 0.12, false);
  addCafeSet(48.3, 1.2, -Math.PI / 2, false);
  addCafeSet(48.3, 3.8, -Math.PI / 2 + 0.2, false);
  addCafeSet(14.0, -45.5, 0.3, true);
  addCafeSet(-14.0, 45.8, -0.25, true);

  // Flower planters along courtyard walls & arcades
  const addFlowerPlanter = (x: number, z: number, ry: number, len = 1.65) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    addMesh(g, new THREE.BoxGeometry(len, 0.56, 0.58), matStoneTrim, 0, 0.28, 0, { cast: true });
    addMesh(g, new THREE.BoxGeometry(len + 0.1, 0.08, 0.66), matCurbStone, 0, 0.58, 0);
    const flowerMats = [matFlowerRed, matFlowerYellow, matFlowerPurple];
    const count = Math.max(3, Math.floor(len / 0.42));
    for (let i = 0; i < count; i++) {
      const fx = -len * 0.36 + (i / Math.max(1, count - 1)) * len * 0.72;
      addMesh(g, shrubGeo, matFoliage, fx, 0.74, (i % 2 - 0.5) * 0.08, { sx: 0.95, sy: 0.85, sz: 0.9 });
      addMesh(g, blossomGeo, flowerMats[i % flowerMats.length], fx + 0.06, 0.94, 0.08);
      addMesh(g, blossomGeo, flowerMats[(i + 1) % flowerMats.length], fx - 0.08, 0.89, -0.06);
    }
    details.add(g);
  };

  addFlowerPlanter(-14.9, 14.5, Math.PI / 2, 1.8);
  addFlowerPlanter(14.9, 18.8, -Math.PI / 2, 1.8);
  addFlowerPlanter(-14.9, -6.5, Math.PI / 2, 1.8);
  addFlowerPlanter(14.9, -8.0, -Math.PI / 2, 1.8);
  addFlowerPlanter(-3.6, 1.5, 0, 1.3);
  addFlowerPlanter(3.6, -3.5, 0, 1.3);
  addFlowerPlanter(24.5, 27.4, 0, 1.6);
  addFlowerPlanter(38.5, 27.4, 0, 1.6);
  addFlowerPlanter(-12.5, -33.6, 0, 1.7);
  addFlowerPlanter(12.5, 33.6, 0, 1.7);
  // Foreground spawn-facing flower planters, arched shuttered windows & ivy
  addFlowerPlanter(-9.5, 36.4, 0, 2.2);
  addFlowerPlanter(9.5, 36.4, 0, 2.2);
  addFlowerPlanter(-9.5, -36.4, 0, 2.2);
  addFlowerPlanter(9.5, -36.4, 0, 2.2);
  addArchedWindow(-9.5, 2.35, 36.02, 0);
  addArchedWindow(9.5, 2.35, 36.02, 0);
  addArchedWindow(-9.5, 2.35, -36.02, Math.PI);
  addArchedWindow(9.5, 2.35, -36.02, Math.PI);

  // Lush clinging wall ivy draping down brick & plaster walls
  for (const [ix, iy, iz, ry, sx, sy] of [
    [-15.74, 3.8, 16.5, Math.PI / 2, 2.8, 3.8],
    [15.74, 3.9, 6.5, -Math.PI / 2, 3.0, 4.0],
    [-15.74, 3.7, -8.5, Math.PI / 2, 2.6, 3.6],
    [15.74, 3.8, -28.0, -Math.PI / 2, 2.8, 3.8],
    [22.0, 3.6, 27.02, 0, 2.4, 3.4],
    [41.0, 3.6, 9.02, Math.PI, 2.4, 3.4],
    [-12.0, 3.7, 19.16, 0, 2.6, 3.2],
    [12.0, 3.7, -21.16, Math.PI, 2.6, 3.2],
    [29.2, 3.2, -19.04, 0, 1.5, 2.8],
    [38.8, 3.2, -28.96, Math.PI, 1.5, 2.8],
    [-6.2, 2.4, 36.06, 0, 1.8, 2.6],
    [6.2, 2.4, -36.06, Math.PI, 1.8, 2.6],
  ] as Array<[number, number, number, number, number, number]>) {
    addWallDecal(details, decalPlaneGeo, matIvy, ix, iy, iz, ry, sx, sy);
  }

  // -------------------------------------------------------------------------
  // 5. ORNATE STREET LANTERNS & WOODEN BARRELS
  // -------------------------------------------------------------------------
  const addStreetLantern = (x: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    addMesh(g, new THREE.CylinderGeometry(0.18, 0.26, 0.55, 8), matWroughtIron, 0, 0.275, 0, { cast: true });
    addMesh(g, new THREE.CylinderGeometry(0.06, 0.09, 3.2, 7), matWroughtIron, 0, 2.1, 0, { cast: true });
    addMesh(g, new THREE.CylinderGeometry(0.16, 0.12, 0.44, 6), matLampGlow, 0, 3.92, 0);
    addMesh(g, new THREE.ConeGeometry(0.28, 0.26, 6), matWroughtIron, 0, 4.24, 0);
    details.add(g);
  };

  addStreetLantern(-14.6, 31.5);
  addStreetLantern(14.6, 31.5);
  addStreetLantern(-14.6, -31.5);
  addStreetLantern(14.6, -31.5);
  addStreetLantern(-5.2, 36.6);
  addStreetLantern(5.2, 36.6);
  addStreetLantern(-5.2, -36.6);
  addStreetLantern(5.2, -36.6);
  addStreetLantern(-14.5, 3.5);
  addStreetLantern(14.5, -6.5);
  addStreetLantern(47.8, -14.0);
  addStreetLantern(47.8, 18.0);

  const addBarrelCluster = (x: number, z: number, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const addOne = (bx: number, by: number, bz: number, tilt = false) => {
      const bg = new THREE.Group();
      bg.position.set(bx, by, bz);
      if (tilt) {
        bg.rotation.z = Math.PI / 2;
        bg.position.y = 0.36;
      }
      addMesh(bg, barrelGeo, matOakWood, 0, 0, 0, { cast: true });
      addMesh(bg, barrelHoopGeo, matWroughtIron, 0, 0.24, 0, { rx: Math.PI / 2 });
      addMesh(bg, barrelHoopGeo, matWroughtIron, 0, 0.72, 0, { rx: Math.PI / 2 });
      g.add(bg);
    };
    addOne(0, 0, 0, false);
    addOne(0.76, 0, 0.18, false);
    addOne(0.32, 0, 0.74, true);
    details.add(g);
  };

  addBarrelCluster(20.6, 23.0, 0.3);
  addBarrelCluster(42.5, 22.8, -0.5);
  addBarrelCluster(39.8, 7.8, 1.1);
  addBarrelCluster(-19.2, 23.0, 0.4);
  addBarrelCluster(-46.8, 12.0, -0.2);
  addBarrelCluster(39.5, -26.5, 0.7);
  addBarrelCluster(-44.0, -18.0, -0.6);

  // -------------------------------------------------------------------------
  // 6. STORM DRAINS, PUDDLES, WAREHOUSE BEAMS & SKYLINE
  // -------------------------------------------------------------------------
  const drainGeo = new THREE.PlaneGeometry(1.2, 1.2);
  for (const [dx, dz] of [
    [-9.5, 2.0],
    [9.5, -3.5],
    [32.0, 2.0],
    [-31.5, -9.5],
    [0, 25.0],
    [0, -28.0],
  ] as Array<[number, number]>) {
    const m = new THREE.Mesh(drainGeo, matDrain);
    m.rotation.x = -Math.PI / 2;
    m.position.set(dx, 0.015, dz);
    m.receiveShadow = true;
    details.add(m);
  }

  // Subtle rainwater puddles near drains & fountain
  const puddleGeo = new THREE.PlaneGeometry(3.4, 3.4);
  for (const [px, pz, sc] of [
    [-8.8, 2.6, 1.0],
    [8.8, -4.0, 0.9],
    [3.5, 1.8, 0.85],
    [31.5, 2.6, 1.1],
    [-31.0, -9.0, 1.05],
    [-2.5, -27.5, 0.95],
  ] as Array<[number, number, number]>) {
    const m = new THREE.Mesh(puddleGeo, matPuddle);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = px * 0.4;
    m.scale.set(sc, sc * 0.85, 1);
    m.position.set(px, 0.017, pz);
    details.add(m);
  }

  // Wall grime weathering streaks on large facades
  for (const [wx, wy, wz, ry, sx, sy] of [
    [-15.74, 2.6, 22.0, Math.PI / 2, 5.2, 4.4],
    [15.74, 2.6, -21.0, -Math.PI / 2, 5.0, 4.4],
    [0, 2.8, 51.92, Math.PI, 7.0, 5.0],
    [0, 2.8, -51.92, 0, 7.0, 5.0],
  ] as Array<[number, number, number, number, number, number]>) {
    addWallDecal(details, decalPlaneGeo, matWallGrime, wx, wy, wz, ry, sx, sy);
  }

  // B-Lagerhalle interior steel roof I-beams & industrial lamps
  for (const bz of [4.0, 12.0, 20.0]) {
    addMesh(details, new THREE.BoxGeometry(30.4, 0.34, 0.3), matWroughtIron, -33.5, 4.82, bz);
  }
  const addIndustrialLamp = (x: number, z: number, y = 4.6) => {
    addMesh(details, new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), matWroughtIron, x, y, z);
    addMesh(details, new THREE.ConeGeometry(0.38, 0.22, 10), matWroughtIron, x, y - 0.36, z);
    addMesh(details, new THREE.SphereGeometry(0.14, 8, 8), matLampGlow, x, y - 0.5, z);
  };
  addIndustrialLamp(-28.0, 14.0);
  addIndustrialLamp(-41.0, 14.0);
  addIndustrialLamp(-31.5, -1.0, 4.3);
  addIndustrialLamp(31.5, 18.0, 4.7);

  // Spawn facade coping caps
  for (const [sx, sz] of [
    [-9.5, 35.0],
    [9.5, 35.0],
    [-9.5, -35.0],
    [9.5, -35.0],
  ] as Array<[number, number]>) {
    addMesh(details, new THREE.BoxGeometry(7.8, 0.24, 2.25), matStoneTrim, sx, 4.05, sz, { cast: true });
    addMesh(details, new THREE.BoxGeometry(7.7, 0.22, 2.2), matCurbStone, sx, 0.11, sz);
  }

  // Skyline pitched terracotta roofs, gables & clocktower spire
  const addPitchedRoof = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const geo = new THREE.ConeGeometry(Math.max(w, d) * 0.72, h, 4);
    const m = addMesh(details, geo, matTerracotta, x, y + h / 2, z, { ry: Math.PI / 4 });
    m.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  };
  addPitchedRoof(-60, 18, -30, 15, 5.4, 15);
  addPitchedRoof(60, 20, -24, 15, 6.0, 17);
  addPitchedRoof(0, 17, -63, 23, 5.6, 13);
  addPitchedRoof(59, 17, 30, 15, 5.2, 15);
  addPitchedRoof(-58, 16, 32, 15, 4.8, 15);

  // Additional distant European town houses for a denser horizon
  for (const [hx, hz, hw, hh, hd] of [
    [-34, -68, 14, 14, 12],
    [42, -66, 15, 16, 12],
    [66, 4, 14, 15, 16],
    [-66, 2, 14, 14, 16],
    [-22, 66, 16, 15, 12],
    [22, 66, 16, 14, 12],
  ] as Array<[number, number, number, number, number]>) {
    addMesh(details, new THREE.BoxGeometry(hw, hh, hd), matStoneTrim, hx, hh / 2, hz);
    addPitchedRoof(hx, hh, hz, hw + 1.2, 4.8, hd + 1.2);
  }

  // Clocktower spire & illuminated clockface at (20, -64)
  addMesh(details, new THREE.ConeGeometry(5.8, 9.5, 4), matTerracotta, 20, 32.75, -64, { ry: Math.PI / 4 });
  addMesh(details, new THREE.CylinderGeometry(2.0, 2.0, 0.22, 16), matLampGlow, 20, 23.5, -59.95, { rx: Math.PI / 2 });
  addMesh(details, new THREE.BoxGeometry(0.16, 1.3, 0.28), matWroughtIron, 20, 24.0, -59.84);
  addMesh(details, new THREE.BoxGeometry(0.95, 0.16, 0.28), matWroughtIron, 20.42, 23.5, -59.84);
}

// ============================================================================
// MAP 3 DETAILS: RS_HAFEN (Hafen — Expanded 100m x 104m)
// ============================================================================
export function addHafenDetails(group: THREE.Group, textures: RetroTextures): void {
  const details = new THREE.Group();
  details.name = 'HafenDetails';
  group.add(details);

  const matWater = new THREE.MeshStandardMaterial({
    map: textures.pbr.harborWater.map,
    normalMap: textures.pbr.harborWater.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.pbr.harborWater.roughnessMap,
    roughness: 0.26,
    metalness: 0.34,
  });
  const matQuay = new THREE.MeshStandardMaterial({
    map: textures.pbr.harborQuayWall.map,
    normalMap: textures.pbr.harborQuayWall.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: textures.pbr.harborQuayWall.roughnessMap,
    roughness: 0.9,
    metalness: 0.04,
  });
  const matCraneYellow = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.46, metalness: 0.52 });
  const matCraneDark = new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.44, metalness: 0.78 });
  const matSteelLight = new THREE.MeshStandardMaterial({ color: 0x8a959e, roughness: 0.42, metalness: 0.64 });
  const matRubber = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.88, metalness: 0.08 });
  const matPalletWood = new THREE.MeshStandardMaterial({
    map: textures.pbr.dockPlanks.map,
    color: 0xa68963,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matCardboard = new THREE.MeshStandardMaterial({ color: 0xa68356, roughness: 0.9, metalness: 0.02 });
  const matTarpBlue = new THREE.MeshStandardMaterial({ color: 0x2a5473, roughness: 0.78, metalness: 0.08 });
  const matDrumBlue = new THREE.MeshStandardMaterial({ color: 0x2e5e86, roughness: 0.46, metalness: 0.62 });
  const matDrumRed = new THREE.MeshStandardMaterial({ color: 0x8e352a, roughness: 0.52, metalness: 0.58 });
  const matDrumOlive = new THREE.MeshStandardMaterial({ color: 0x4b5c3e, roughness: 0.55, metalness: 0.52 });
  const matRope = new THREE.MeshStandardMaterial({ color: 0xb99d6e, roughness: 0.94, metalness: 0.0 });
  const matHullDark = new THREE.MeshStandardMaterial({ color: 0x1d252c, roughness: 0.62, metalness: 0.45 });
  const matHullRed = new THREE.MeshStandardMaterial({ color: 0x7c261f, roughness: 0.68, metalness: 0.25 });
  const matShipWhite = new THREE.MeshStandardMaterial({ color: 0xdce2e6, roughness: 0.58, metalness: 0.12 });
  const matGlassDark = new THREE.MeshStandardMaterial({ color: 0x182a38, roughness: 0.15, metalness: 0.75 });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff2cc,
    emissive: 0xffc864,
    emissiveIntensity: 2.4,
    roughness: 0.25,
  });
  const matLightCone = new THREE.MeshBasicMaterial({
    color: 0xffe4a8,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const matBeaconRed = new THREE.MeshStandardMaterial({
    color: 0xff5a42,
    emissive: 0xff3018,
    emissiveIntensity: 2.8,
    roughness: 0.2,
  });
  const matAmberBeacon = new THREE.MeshStandardMaterial({
    color: 0xffb838,
    emissive: 0xff9810,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });
  const matSafetyYellow = new THREE.MeshStandardMaterial({
    color: 0xd9a82c,
    roughness: 0.82,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matPuddle = new THREE.MeshStandardMaterial({
    map: textures.puddleDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.07,
    metalness: 0.46,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matDirtWear = new THREE.MeshStandardMaterial({
    map: textures.dirtWearDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matWallGrime = new THREE.MeshStandardMaterial({
    map: textures.wallGrimeDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matWarehouseRoof = new THREE.MeshStandardMaterial({
    map: textures.pbr.warehouseMetal.map,
    normalMap: textures.pbr.warehouseMetal.normalMap,
    color: 0x5c6a74,
    roughness: 0.58,
    metalness: 0.48,
  });
  const matContRed = new THREE.MeshStandardMaterial({
    map: textures.pbr.containerRed.map,
    normalMap: textures.pbr.containerRed.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.62,
    metalness: 0.45,
  });
  const matContBlue = new THREE.MeshStandardMaterial({
    map: textures.pbr.containerBlue.map,
    normalMap: textures.pbr.containerBlue.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.62,
    metalness: 0.45,
  });
  const matContYellow = new THREE.MeshStandardMaterial({
    map: textures.pbr.containerYellow.map,
    normalMap: textures.pbr.containerYellow.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.62,
    metalness: 0.45,
  });

  // Shared geometries
  const decalPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const drumGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.92, 10);
  const drumRibGeo = new THREE.TorusGeometry(0.308, 0.018, 5, 10);
  const lockRodGeo = new THREE.CylinderGeometry(0.025, 0.025, 2.35, 5);
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
  const palletTopGeo = new THREE.BoxGeometry(1.22, 0.04, 1.04);
  const palletRunnerGeo = new THREE.BoxGeometry(1.22, 0.1, 0.12);

  // -------------------------------------------------------------------------
  // 1. HARBOR WATER BASIN, QUAY WALLS & TIMBER FENDER PILINGS
  // -------------------------------------------------------------------------
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), matWater);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -1.55, 0);
  waterMesh.receiveShadow = true;
  details.add(waterMesh);

  addMesh(details, new THREE.BoxGeometry(106.4, 2.2, 1.2), matQuay, 0, -1.1, -54.2);
  addMesh(details, new THREE.BoxGeometry(106.4, 2.2, 1.2), matQuay, 0, -1.1, 54.2);
  addMesh(details, new THREE.BoxGeometry(1.2, 2.2, 110.4), matQuay, 52.2, -1.1, 0);
  addMesh(details, new THREE.BoxGeometry(1.2, 2.2, 110.4), matQuay, -52.2, -1.1, 0);

  // Timber dock fender pilings rising out of the water along East & North quay edges
  const pilingGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.2, 8);
  for (let pz = -48; pz <= 48; pz += 12) {
    addMesh(details, pilingGeo, matPalletWood, 53.0, -0.4, pz);
  }
  for (let px = -44; px <= 44; px += 12) {
    addMesh(details, pilingGeo, matPalletWood, px, -0.4, -55.0);
  }

  // Painted yellow quay edge hazard lines
  const addFloorLine = (x: number, z: number, w: number, d: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matSafetyYellow);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.015, z);
    details.add(m);
  };
  addFloorLine(48.4, 0, 0.35, 100);
  addFloorLine(0, -50.6, 98, 0.35);
  addFloorLine(-15.2, 13.0, 0.25, 24);

  // -------------------------------------------------------------------------
  // 2. SHIPPING CONTAINER END-DOORS (LOCKING BARS & HINGES) & ARCHITECTURAL ROOFS
  // -------------------------------------------------------------------------
  const addContainerEndDoor = (x: number, y: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    // Center vertical door seam rubber gasket
    addMesh(g, new THREE.BoxGeometry(0.06, 2.45, 0.06), matRubber, 0, 1.35, 0.03);
    // 4 vertical steel locking rods + horizontal latch handles
    for (const rx of [-0.72, -0.32, 0.32, 0.72]) {
      addMesh(g, lockRodGeo, matSteelLight, rx, 1.35, 0.06);
      addMesh(g, new THREE.BoxGeometry(0.2, 0.05, 0.08), matCraneDark, rx + 0.08, 1.05, 0.09);
    }
    // Steel corner twist-lock blocks
    for (const cx of [-1.22, 1.22]) {
      for (const cy of [0.14, 2.56]) {
        addMesh(g, new THREE.BoxGeometry(0.18, 0.18, 0.12), matCraneDark, cx, cy, 0.04);
      }
    }
    details.add(g);
  };

  // Add realistic container doors to prominent container ends across all lanes
  addContainerEndDoor(-6.5, 0, 10.22, 0);
  addContainerEndDoor(-6.5, 0, 4.78, Math.PI);
  addContainerEndDoor(6.5, 0, -7.28, 0);
  addContainerEndDoor(6.5, 0, -12.72, Math.PI);
  addContainerEndDoor(37.5, 0.32, -21.58, 0);
  addContainerEndDoor(-38.5, 0.32, -21.08, 0);
  addContainerEndDoor(23.48, 0, 24.0, -Math.PI / 2);
  addContainerEndDoor(31.52, 0, 24.0, Math.PI / 2);
  addContainerEndDoor(39.5, 0, 22.02, 0);
  addContainerEndDoor(39.5, 0, -3.48, 0);
  addContainerEndDoor(46.2, 0, -22.48, 0);
  addContainerEndDoor(-42.5, 0, 17.92, 0);

  // Sloped corrugated gable roof & roof exhaust vents on Dockhalle & Zollhäuschen
  const addSlopedMetalRoof = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const slopeLen = Math.hypot(w * 0.52, h);
    const angle = Math.atan2(h, w * 0.5);
    addMesh(details, new THREE.BoxGeometry(slopeLen, 0.2, d + 0.5), matWarehouseRoof, x - w * 0.25, y + h * 0.5, z, {
      rz: angle,
      cast: true,
    });
    addMesh(details, new THREE.BoxGeometry(slopeLen, 0.2, d + 0.5), matWarehouseRoof, x + w * 0.25, y + h * 0.5, z, {
      rz: -angle,
      cast: true,
    });
  };
  addSlopedMetalRoof(-33.5, 5.7, 13.0, 31.4, 2.4, 28.4);
  addSlopedMetalRoof(0, 4.75, 21.5, 13.8, 1.3, 10.8);
  // Roof exhaust turbine vents on Dockhalle
  for (const vz of [4.0, 13.0, 22.0]) {
    addMesh(details, new THREE.CylinderGeometry(0.45, 0.5, 0.85, 8), matSteelLight, -33.5, 8.2, vz);
    addMesh(details, new THREE.ConeGeometry(0.65, 0.35, 8), matCraneDark, -33.5, 8.75, vz);
  }
  // Concrete baseboard curbs along West divider & Zollhäuschen
  addMesh(details, new THREE.BoxGeometry(0.24, 0.36, 21.6), matQuay, -15.72, 0.18, 23.0);
  addMesh(details, new THREE.BoxGeometry(0.24, 0.36, 16.6), matQuay, -15.72, 0.18, -2.5);
  addMesh(details, new THREE.BoxGeometry(0.24, 0.36, 14.6), matQuay, -15.72, 0.18, -24.5);

  // -------------------------------------------------------------------------
  // 3. BOMBSITE A PORTAL GANTRY CRANE, ZOLLBRÜCKE & WAREHOUSE LIGHTS
  // -------------------------------------------------------------------------
  addMesh(details, new THREE.BoxGeometry(17.0, 1.25, 1.3), matCraneYellow, 34.0, 8.0, -18.5, { cast: true });
  addMesh(details, new THREE.BoxGeometry(17.0, 1.25, 1.3), matCraneYellow, 34.0, 8.0, -29.5, { cast: true });
  addMesh(details, new THREE.BoxGeometry(1.2, 1.1, 12.2), matCraneYellow, 26.5, 8.0, -24.0, { cast: true });
  addMesh(details, new THREE.BoxGeometry(1.2, 1.1, 12.2), matCraneYellow, 41.5, 8.0, -24.0, { cast: true });
  // Diagonal crane bracing struts
  addMesh(details, new THREE.BoxGeometry(0.42, 4.6, 0.42), matCraneDark, 28.0, 6.4, -18.5, { rz: -0.62 });
  addMesh(details, new THREE.BoxGeometry(0.42, 4.6, 0.42), matCraneDark, 40.0, 6.4, -18.5, { rz: 0.62 });
  addMesh(details, new THREE.BoxGeometry(0.42, 4.6, 0.42), matCraneDark, 28.0, 6.4, -29.5, { rz: -0.62 });
  addMesh(details, new THREE.BoxGeometry(0.42, 4.6, 0.42), matCraneDark, 40.0, 6.4, -29.5, { rz: 0.62 });
  addMesh(details, new THREE.BoxGeometry(28.0, 0.85, 0.7), matCraneYellow, 46.0, 9.6, -22.2, { cast: true });
  addMesh(details, new THREE.BoxGeometry(28.0, 0.85, 0.7), matCraneYellow, 46.0, 9.6, -25.8, { cast: true });
  addMesh(details, new THREE.BoxGeometry(0.75, 5.4, 0.75), matCraneYellow, 34.0, 12.0, -22.2, { cast: true });
  addMesh(details, new THREE.BoxGeometry(0.75, 5.4, 0.75), matCraneYellow, 34.0, 12.0, -25.8, { cast: true });
  addMesh(details, new THREE.SphereGeometry(0.3, 8, 8), matBeaconRed, 34.0, 15.0, -24.0);
  addOverheadCable(details, new THREE.Vector3(34.0, 14.5, -22.2), new THREE.Vector3(59.0, 9.8, -22.2), 0.1, matCraneDark);
  addOverheadCable(details, new THREE.Vector3(34.0, 14.5, -25.8), new THREE.Vector3(59.0, 9.8, -25.8), 0.1, matCraneDark);
  addMesh(details, new THREE.BoxGeometry(2.6, 2.0, 2.2), matContBlue, 38.2, 6.6, -20.5, { cast: true });
  // Crane operator cabin window
  addMesh(details, new THREE.BoxGeometry(1.8, 0.9, 0.08), matGlassDark, 38.2, 6.7, -19.36);

  // Embedded crane rails on quay floor
  addMesh(details, new THREE.BoxGeometry(0.24, 0.06, 28.0), matCraneDark, 26.5, 0.03, -24.0);
  addMesh(details, new THREE.BoxGeometry(0.24, 0.06, 28.0), matCraneDark, 41.5, 0.03, -24.0);

  // Zollbrücke railings & floodlights at Z = -2.0 (32m span)
  addMesh(details, new THREE.BoxGeometry(32.0, 0.14, 0.14), matCraneYellow, 0, 5.9, -0.65);
  addMesh(details, new THREE.BoxGeometry(32.0, 0.14, 0.14), matCraneYellow, 0, 5.9, -3.35);
  addMesh(details, new THREE.BoxGeometry(0.95, 0.16, 0.34), matLampGlow, -3.0, 4.22, -2.0);
  addMesh(details, new THREE.BoxGeometry(0.95, 0.16, 0.34), matLampGlow, 3.0, 4.22, -2.0);

  // Dockhalle roof beams & hanging industrial high-bay lamps with subtle light cones
  for (const bz of [4.0, 13.0, 22.0]) {
    addMesh(details, new THREE.BoxGeometry(30.6, 0.36, 0.32), matCraneDark, -33.5, 4.82, bz);
  }
  const addIndustrialLamp = (x: number, z: number, y = 4.65) => {
    addMesh(details, new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), matCraneDark, x, y, z);
    addMesh(details, new THREE.ConeGeometry(0.44, 0.24, 10), matCraneDark, x, y - 0.4, z);
    addMesh(details, new THREE.SphereGeometry(0.16, 8, 8), matLampGlow, x, y - 0.54, z);
    addMesh(details, new THREE.ConeGeometry(1.85, 3.4, 10, 1, true), matLightCone, x, y - 2.3, z);
  };
  addIndustrialLamp(-28.0, 14.0);
  addIndustrialLamp(-41.0, 14.0);
  addIndustrialLamp(-28.0, 23.0);
  addIndustrialLamp(-31.5, -1.0);
  addIndustrialLamp(0.0, 21.5, 4.1);
  addIndustrialLamp(23.5, -10.0, 4.4);
  addIndustrialLamp(-23.0, -14.5, 4.4);

  // Tall port floodlight towers at perimeter corners
  const addFloodlightTower = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    addMesh(g, new THREE.CylinderGeometry(0.18, 0.32, 13.5, 8), matSteelLight, 0, 6.75, 0, { cast: true });
    addMesh(g, new THREE.BoxGeometry(2.6, 0.24, 0.36), matCraneDark, 0, 13.5, 0.1);
    for (const lx of [-0.9, 0, 0.9]) {
      addMesh(g, new THREE.BoxGeometry(0.62, 0.42, 0.28), matCraneDark, lx, 13.78, 0.14);
      addMesh(g, new THREE.BoxGeometry(0.52, 0.32, 0.06), matLampGlow, lx, 13.78, 0.3);
    }
    details.add(g);
  };
  addFloodlightTower(-48.5, 49.5, Math.PI * 0.25);
  addFloodlightTower(48.5, 49.5, -Math.PI * 0.25);
  addFloodlightTower(-48.5, -49.5, Math.PI * 0.75);

  // -------------------------------------------------------------------------
  // 4. INDUSTRIAL FORKLIFTS, WOODEN PALLETS, CARGO & OIL DRUMS
  // -------------------------------------------------------------------------
  const addForklift = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    // Counterweight body chassis
    addMesh(g, new THREE.BoxGeometry(1.32, 0.72, 2.05), matCraneYellow, 0, 0.64, -0.15, { cast: true });
    addMesh(g, new THREE.BoxGeometry(1.28, 0.56, 0.52), matCraneDark, 0, 0.58, -1.24, { cast: true });
    // 4 rubber tires with yellow wheel hubs
    for (const [tx, tz] of [
      [-0.72, 0.58],
      [0.72, 0.58],
      [-0.68, -0.82],
      [0.68, -0.82],
    ]) {
      addMesh(g, tireGeo, matRubber, tx, 0.34, tz, { rz: Math.PI / 2, cast: true });
    }
    // Driver seat & steering column
    addMesh(g, new THREE.BoxGeometry(0.52, 0.14, 0.48), matRubber, 0, 1.12, -0.35);
    addMesh(g, new THREE.BoxGeometry(0.52, 0.54, 0.12), matRubber, 0, 1.42, -0.58);
    addMesh(g, new THREE.CylinderGeometry(0.035, 0.04, 0.65, 6), matCraneDark, 0, 1.25, 0.38, { rx: -0.35 });
    addMesh(g, new THREE.TorusGeometry(0.18, 0.025, 6, 10), matRubber, 0, 1.56, 0.26, { rx: 1.1 });
    // 4-post overhead safety roll cage + amber beacon
    for (const px of [-0.56, 0.56]) {
      addMesh(g, new THREE.BoxGeometry(0.07, 1.32, 0.07), matCraneDark, px, 1.62, -0.78);
      addMesh(g, new THREE.BoxGeometry(0.07, 1.32, 0.07), matCraneDark, px, 1.62, 0.52);
    }
    addMesh(g, new THREE.BoxGeometry(1.22, 0.08, 1.42), matCraneDark, 0, 2.28, -0.13, { cast: true });
    addMesh(g, new THREE.CylinderGeometry(0.08, 0.09, 0.16, 8), matAmberBeacon, 0, 2.4, -0.55);
    // Twin vertical steel mast rails + steel forks carrying a loaded pallet
    addMesh(g, new THREE.BoxGeometry(0.12, 2.55, 0.16), matCraneDark, -0.42, 1.38, 0.96, { cast: true });
    addMesh(g, new THREE.BoxGeometry(0.12, 2.55, 0.16), matCraneDark, 0.42, 1.38, 0.96, { cast: true });
    addMesh(g, new THREE.BoxGeometry(0.96, 0.14, 0.12), matCraneDark, 0, 2.55, 0.96);
    addMesh(g, new THREE.BoxGeometry(0.12, 0.06, 1.15), matSteelLight, -0.34, 0.22, 1.58);
    addMesh(g, new THREE.BoxGeometry(0.12, 0.06, 1.15), matSteelLight, 0.34, 0.22, 1.58);
    // Loaded pallet & cargo box on the forks
    addMesh(g, palletTopGeo, matPalletWood, 0, 0.34, 1.66);
    addMesh(g, new THREE.BoxGeometry(0.96, 0.72, 0.86), matCardboard, 0, 0.72, 1.66, { cast: true });
    details.add(g);
  };

  addForklift(-45.5, 29.0, 0.42);
  addForklift(44.2, -37.2, -2.25);
  addForklift(15.2, 48.2, Math.PI - 0.32);

  // Stacked wooden pallets & strapped cargo boxes
  const addPalletStack = (x: number, z: number, ry: number, layers = 3, withCargo = true) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    for (let i = 0; i < layers; i++) {
      const py = i * 0.15;
      addMesh(g, palletTopGeo, matPalletWood, 0, py + 0.12, 0, { cast: true });
      addMesh(g, palletRunnerGeo, matPalletWood, 0, py + 0.05, -0.44);
      addMesh(g, palletRunnerGeo, matPalletWood, 0, py + 0.05, 0);
      addMesh(g, palletRunnerGeo, matPalletWood, 0, py + 0.05, 0.44);
    }
    if (withCargo) {
      const topY = layers * 0.15;
      addMesh(g, new THREE.BoxGeometry(0.98, 0.68, 0.84), matCardboard, -0.05, topY + 0.34, 0, { cast: true });
      addMesh(g, new THREE.BoxGeometry(0.68, 0.44, 0.64), matTarpBlue, 0.08, topY + 0.9, -0.04, { ry: 0.18 });
    }
    details.add(g);
  };

  addPalletStack(-14.8, 30.5, 0.08, 3, true);
  addPalletStack(-14.8, 28.8, -0.05, 4, false);
  addPalletStack(14.8, 31.2, 0.14, 3, true);
  addPalletStack(47.2, 24.5, -0.1, 3, true);
  addPalletStack(47.2, 6.5, 0.12, 4, false);
  addPalletStack(-47.2, 6.0, 0.05, 3, true);
  addPalletStack(-47.2, -16.0, -0.08, 3, true);
  addPalletStack(26.5, -35.5, 0.22, 2, true);
  addPalletStack(-14.8, -46.5, 0.06, 3, true);

  // Ribbed 55-gallon steel oil drum clusters
  const addOilDrumCluster = (x: number, z: number, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const addDrum = (dx: number, dz: number, mat: THREE.Material) => {
      addMesh(g, drumGeo, mat, dx, 0.46, dz, { cast: true });
      addMesh(g, drumRibGeo, matCraneDark, dx, 0.3, dz, { rx: Math.PI / 2 });
      addMesh(g, drumRibGeo, matCraneDark, dx, 0.64, dz, { rx: Math.PI / 2 });
    };
    addDrum(0, 0, matDrumBlue);
    addDrum(0.68, 0.12, matDrumRed);
    addDrum(0.32, 0.68, matDrumOlive);
    details.add(g);
  };

  addOilDrumCluster(-14.8, 17.5, 0.4);
  addOilDrumCluster(14.8, 17.2, -0.5);
  addOilDrumCluster(46.8, -10.5, 0.2);
  addOilDrumCluster(-46.8, 22.0, -0.3);
  addOilDrumCluster(28.0, 14.5, 0.7);
  addOilDrumCluster(-28.0, -34.5, -0.4);
  addOilDrumCluster(8.2, 24.5, 0.6);

  // Foreground spawn-wall maritime props (pallets, drums, coping & electrical box)
  addPalletStack(9.2, 37.2, 0.06, 3, true);
  addPalletStack(-9.2, -37.2, -0.06, 3, true);
  addOilDrumCluster(-7.2, 37.0, 0.3);
  addOilDrumCluster(7.2, -37.0, -0.3);
  for (const [sx, sz] of [
    [-9.5, 35.5],
    [9.5, 35.5],
    [-9.5, -35.5],
    [9.5, -35.5],
  ] as Array<[number, number]>) {
    addMesh(details, new THREE.BoxGeometry(7.4, 0.16, 1.96), matCraneDark, sx, 3.64, sz, { cast: true });
    addMesh(details, new THREE.BoxGeometry(7.35, 0.14, 1.92), matCraneYellow, sx, 0.2, sz);
  }
  // Wall-mounted steel electrical cabinet & conduit on spawn wall
  addMesh(details, new THREE.BoxGeometry(0.9, 1.2, 0.34), matSteelLight, -11.2, 1.95, 36.56, { cast: true });
  addMesh(details, new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), matCraneDark, -11.45, 2.8, 36.5);

  // -------------------------------------------------------------------------
  // 5. CONCRETE RAINWATER PUDDLES, WEAR PATCHES & SAFETY RAILINGS
  // -------------------------------------------------------------------------
  const puddleGeo = new THREE.PlaneGeometry(4.4, 4.4);
  for (const [px, pz, sc] of [
    [0, 6.0, 1.25],
    [-2.2, 33.5, 1.15],
    [3.8, 39.2, 1.05],
    [-8.5, 16.0, 1.05],
    [9.5, -6.5, 1.15],
    [31.0, 6.5, 1.3],
    [43.0, -16.0, 1.15],
    [-25.5, -12.0, 1.2],
    [-38.0, -31.5, 1.1],
    [12.0, -30.5, 1.15],
    [-12.0, 38.5, 1.0],
    [22.5, 32.0, 1.2],
  ] as Array<[number, number, number]>) {
    const m = new THREE.Mesh(puddleGeo, matPuddle);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = px * 0.35;
    m.scale.set(sc, sc * 0.8, 1);
    m.position.set(px, 0.017, pz);
    details.add(m);
  }

  for (const [wx, wz, sc] of [
    [0, -10, 1.4],
    [32, -14, 1.3],
    [-32, 34, 1.4],
    [32, 34, 1.4],
    [0, 32, 1.3],
  ] as Array<[number, number, number]>) {
    const m = new THREE.Mesh(puddleGeo, matDirtWear);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(sc, sc, 1);
    m.position.set(wx, 0.016, wz);
    details.add(m);
  }

  // Wall grime streaks on concrete/brick quay walls
  for (const [wx, wy, wz, ry, sx, sy] of [
    [-15.74, 2.6, 22.0, Math.PI / 2, 5.2, 4.6],
    [-15.74, 2.6, -24.0, Math.PI / 2, 4.8, 4.6],
    [0, 2.8, 51.92, Math.PI, 7.5, 5.0],
    [-49.92, 2.8, -16.0, Math.PI / 2, 7.0, 5.0],
  ] as Array<[number, number, number, number, number, number]>) {
    addWallDecal(details, decalPlaneGeo, matWallGrime, wx, wy, wz, ry, sx, sy);
  }

  // Sea-facing steel safety railings along East (X=50.8) & North (Z=-52.8)
  const addDockRailing = (x: number, z: number, len: number, axis: 'x' | 'z', baseY = 1.25) => {
    const railH = 1.15;
    if (axis === 'x') {
      addMesh(details, new THREE.BoxGeometry(len, 0.08, 0.08), matCraneYellow, x, baseY + railH, z);
      addMesh(details, new THREE.BoxGeometry(len, 0.06, 0.06), matSteelLight, x, baseY + railH * 0.52, z);
      const count = Math.max(4, Math.floor(len / 4.2));
      for (let i = 0; i <= count; i++) {
        addMesh(details, new THREE.BoxGeometry(0.1, railH, 0.1), matCraneDark, x - len / 2 + (i / count) * len, baseY + railH / 2, z);
      }
    } else {
      addMesh(details, new THREE.BoxGeometry(0.08, 0.08, len), matCraneYellow, x, baseY + railH, z);
      addMesh(details, new THREE.BoxGeometry(0.06, 0.06, len), matSteelLight, x, baseY + railH * 0.52, z);
      const count = Math.max(4, Math.floor(len / 4.2));
      for (let i = 0; i <= count; i++) {
        addMesh(details, new THREE.BoxGeometry(0.1, railH, 0.1), matCraneDark, x, baseY + railH / 2, z - len / 2 + (i / count) * len);
      }
    }
  };
  addDockRailing(50.8, 0, 102, 'z', 1.25);
  addDockRailing(0, -52.8, 100, 'x', 1.25);

  // -------------------------------------------------------------------------
  // 6. DOCKSIDE BOLLARDS WITH MOORING ROPES & HARBOR SHIP SKYLINE
  // -------------------------------------------------------------------------
  const bollardPostGeo = new THREE.CylinderGeometry(0.19, 0.22, 0.62, 10);
  const bollardCapGeo = new THREE.CylinderGeometry(0.27, 0.23, 0.14, 10);
  const ropeCoilGeo = new THREE.TorusGeometry(0.38, 0.075, 7, 14);
  const addBollard = (x: number, z: number) => {
    addMesh(details, bollardPostGeo, matCraneDark, x, 0.34, z, { cast: true });
    addMesh(details, bollardCapGeo, matCraneYellow, x, 0.68, z, { cast: true });
    addMesh(details, ropeCoilGeo, matRope, x, 0.18, z, { rx: Math.PI / 2 });
  };
  for (const bz of [-40, -16, 8, 34]) addBollard(49.2, bz);
  for (const bx of [-34, -12, 12, 34]) addBollard(bx, -51.2);

  // Mooring hawser ropes stretching from East bollards to the moored cargo freighter
  addOverheadCable(details, new THREE.Vector3(49.2, 0.55, -40), new THREE.Vector3(59.4, 2.8, -36), 0.75, matRope, 0.065);
  addOverheadCable(details, new THREE.Vector3(49.2, 0.55, -16), new THREE.Vector3(59.4, 3.0, -14), 0.7, matRope, 0.065);
  addOverheadCable(details, new THREE.Vector3(49.2, 0.55, 8), new THREE.Vector3(59.4, 3.0, 10), 0.7, matRope, 0.065);
  addOverheadCable(details, new THREE.Vector3(49.2, 0.55, 34), new THREE.Vector3(59.4, 2.8, 22), 0.85, matRope, 0.065);

  // Moored Cargo Freighter Ship along East quay (X = +66.5) with bridge windows, radar & lifeboats
  const ship = new THREE.Group();
  ship.position.set(66.5, -1.5, -8.0);
  addMesh(ship, new THREE.BoxGeometry(14.5, 4.6, 68.0), matHullDark, 0, 2.5, 0);
  addMesh(ship, new THREE.BoxGeometry(14.7, 1.2, 68.2), matHullRed, 0, 0.6, 0);
  addMesh(ship, new THREE.BoxGeometry(9.0, 4.4, 9.0), matHullDark, 0, 2.4, -36.5);
  addMesh(ship, new THREE.BoxGeometry(12.2, 9.2, 11.5), matShipWhite, 0, 9.0, 25.0);
  addMesh(ship, new THREE.BoxGeometry(13.8, 1.9, 4.0), matShipWhite, 0, 14.0, 23.5);
  // Bridge wrap-around glass windows
  addMesh(ship, new THREE.BoxGeometry(13.95, 0.9, 1.8), matGlassDark, 0, 14.15, 22.4);
  // Radar mast & funnel
  addMesh(ship, new THREE.CylinderGeometry(0.18, 0.28, 6.2, 6), matShipWhite, 0, 17.8, 23.8);
  addMesh(ship, new THREE.BoxGeometry(3.2, 0.25, 0.25), matCraneYellow, 0, 19.6, 23.8);
  addMesh(ship, new THREE.CylinderGeometry(1.15, 1.45, 5.2, 10), matHullRed, 0, 15.6, 27.5);
  addMesh(ship, new THREE.CylinderGeometry(1.22, 1.22, 1.0, 10), matCraneDark, 0, 18.0, 27.5);
  // Orange lifeboats on sides of superstructure
  addMesh(ship, new THREE.BoxGeometry(1.1, 1.1, 3.8), matCraneYellow, -6.5, 7.8, 25.0);
  addMesh(ship, new THREE.BoxGeometry(1.1, 1.1, 3.8), matCraneYellow, 6.5, 7.8, 25.0);
  const shipContMats = [matContRed, matContBlue, matContYellow];
  for (let row = 0; row < 6; row++) {
    const cz = -24 + row * 8.0;
    for (let col = -1; col <= 1; col++) {
      const m = shipContMats[(row + col + 3) % 3];
      addMesh(ship, new THREE.BoxGeometry(3.4, 2.8, 7.0), m, col * 3.8, 6.2, cz);
      if ((row + col) % 2 === 0) {
        addMesh(ship, new THREE.BoxGeometry(3.4, 2.8, 7.0), shipContMats[(row + 1) % 3], col * 3.8, 9.0, cz);
      }
    }
  }
  details.add(ship);

  // Distant Harbor Tugboat in North-East water
  const tug = new THREE.Group();
  tug.position.set(14.0, -1.5, -78.0);
  tug.rotation.y = 0.35;
  addMesh(tug, new THREE.BoxGeometry(5.2, 2.2, 13.5), matHullDark, 0, 1.1, 0);
  addMesh(tug, new THREE.BoxGeometry(5.3, 0.65, 13.6), matHullRed, 0, 0.35, 0);
  addMesh(tug, new THREE.BoxGeometry(3.8, 3.4, 4.6), matShipWhite, 0, 3.8, -1.2);
  addMesh(tug, new THREE.BoxGeometry(3.9, 0.85, 1.4), matGlassDark, 0, 4.6, -2.9);
  addMesh(tug, new THREE.CylinderGeometry(0.45, 0.55, 2.6, 8), matCraneYellow, 0, 5.2, 1.8);
  details.add(tug);

  // Distant second container ship silhouette out in North harbor
  const ship2 = new THREE.Group();
  ship2.position.set(-22.0, -1.5, -108.0);
  ship2.rotation.y = Math.PI / 2 - 0.14;
  addMesh(ship2, new THREE.BoxGeometry(12.0, 4.0, 56.0), matHullDark, 0, 2.0, 0);
  addMesh(ship2, new THREE.BoxGeometry(10.0, 8.2, 9.5), matShipWhite, 0, 7.8, 20.0);
  addMesh(ship2, new THREE.BoxGeometry(8.5, 4.2, 34.0), matContBlue, 0, 5.8, -6.0);
  details.add(ship2);

  // Distant Harbor Lighthouse (North-West across water)
  const lhX = -66;
  const lhZ = -68;
  addMesh(details, new THREE.CylinderGeometry(4.5, 5.6, 3.0, 12), matQuay, lhX, 0.0, lhZ);
  addMesh(details, new THREE.CylinderGeometry(2.2, 3.2, 19.0, 12), matShipWhite, lhX, 10.8, lhZ);
  addMesh(details, new THREE.CylinderGeometry(2.55, 2.75, 3.4, 12), matHullRed, lhX, 12.5, lhZ);
  addMesh(details, new THREE.CylinderGeometry(2.4, 2.4, 2.4, 12), matLampGlow, lhX, 21.2, lhZ);
  addMesh(details, new THREE.ConeGeometry(2.8, 3.0, 12), matHullRed, lhX, 23.8, lhZ);

  // Distant North-East Gantry Crane silhouette
  const dcX = 30;
  const dcZ = -70;
  addMesh(details, new THREE.BoxGeometry(1.1, 18.0, 1.1), matCraneYellow, dcX - 5.5, 9.0, dcZ);
  addMesh(details, new THREE.BoxGeometry(1.1, 18.0, 1.1), matCraneYellow, dcX + 5.5, 9.0, dcZ);
  addMesh(details, new THREE.BoxGeometry(24.0, 1.3, 1.5), matCraneYellow, dcX, 18.2, dcZ);

  // Sloped industrial roofs & grain silos/smokestacks on outer West/South warehouses
  addSlopedMetalRoof(-62, 15.0, 14, 16.8, 3.6, 34.8);
  addSlopedMetalRoof(-20, 15.0, 64, 26.8, 3.4, 12.8);
  addSlopedMetalRoof(20, 13.0, 64, 24.8, 3.2, 12.8);
  // Port silos & tall red-white smokestack behind West perimeter
  addMesh(details, new THREE.CylinderGeometry(3.8, 3.8, 19.0, 12), matQuay, -66, 9.5, -12);
  addMesh(details, new THREE.CylinderGeometry(3.8, 3.8, 17.0, 12), matQuay, -66, 8.5, -21);
  addMesh(details, new THREE.CylinderGeometry(1.1, 1.6, 26.0, 10), matShipWhite, -68, 13.0, 38);
  addMesh(details, new THREE.CylinderGeometry(1.22, 1.32, 3.5, 10), matHullRed, -68, 22.0, 38);
}
