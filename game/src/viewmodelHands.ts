import * as THREE from 'three';
import type { Team } from './types';

function makeCrispTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  isColor = true
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  return tex;
}

export interface HandMaterials {
  sleeve: THREE.MeshStandardMaterial;
  sleeveCuff: THREE.MeshStandardMaterial;
  forearmLower: THREE.MeshStandardMaterial;
  wristStrap: THREE.MeshStandardMaterial;
  buckleMetal: THREE.MeshStandardMaterial;
  gloveMain: THREE.MeshStandardMaterial;
  glovePalm: THREE.MeshStandardMaterial;
  gloveKnuckle: THREE.MeshStandardMaterial;
  fingerTip: THREE.MeshStandardMaterial;
  watchBezel: THREE.MeshStandardMaterial;
  watchFace: THREE.MeshBasicMaterial;
  setTeam: (team: Team) => void;
}

export function createHandMaterials(): HandMaterials {
  // 1. Verteidiger (CT) dark navy-slate BDU ripstop sleeve with natural fabric creases
  const texSleeveVer = makeCrispTex(128, (ctx, s) => {
    ctx.fillStyle = '#253650';
    ctx.fillRect(0, 0, s, s);
    // Subtle ripstop weave
    for (let y = 0; y < s; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(0, y, s, 1);
    }
    for (let x = 0; x < s; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(x, 0, 1, s);
    }
    // Painted GoldSrc-style diagonal cloth folds
    for (let y = 0; y < s; y += 2) {
      const wave = Math.sin(y * 0.14) * 10 + Math.cos(y * 0.31) * 5;
      ctx.fillStyle = wave > 0 ? `rgba(140,175,220,${wave * 0.0055})` : `rgba(8,12,20,${-wave * 0.011})`;
      ctx.fillRect(0, y, s, 2);
    }
    // Double-stitched BDU sleeve seam
    ctx.fillStyle = 'rgba(10,15,24,0.45)';
    ctx.fillRect(s * 0.48, 0, 3, s);
    ctx.fillStyle = 'rgba(130,160,200,0.12)';
    ctx.fillRect(s * 0.48 + 3, 0, 1, s);
  });

  // 2. Angreifer (T) olive-khaki rugged combat shirt sleeve with creases & canvas weave
  const texSleeveAng = makeCrispTex(128, (ctx, s) => {
    ctx.fillStyle = '#6c704c';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 3) {
      for (let x = 0; x < s; x += 3) {
        ctx.fillStyle = (x + y) % 6 === 0 ? 'rgba(255,245,215,0.04)' : 'rgba(20,22,12,0.05)';
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // Diagonal fabric creases
    for (let y = 0; y < s; y += 2) {
      const wave = Math.sin(y * 0.16) * 11 + Math.sin(y * 0.37) * 5;
      ctx.fillStyle = wave > 0 ? `rgba(215,205,160,${wave * 0.006})` : `rgba(24,26,14,${-wave * 0.012})`;
      ctx.fillRect(0, y, s, 2);
    }
    // Seam line
    ctx.fillStyle = 'rgba(26,28,16,0.42)';
    ctx.fillRect(s * 0.5, 0, 3, s);
  });

  // 3. Weathered tactical forearm / fingertip skin texture (used for Angreifer fingerless gloves & wrist)
  const texSkin = makeCrispTex(128, (ctx, s) => {
    ctx.fillStyle = '#ae7c58';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const shade = Math.sin(y * 0.12) * 8;
      ctx.fillStyle = shade > 0 ? `rgba(225,180,145,${shade * 0.0055})` : `rgba(75,44,26,${-shade * 0.012})`;
      ctx.fillRect(0, y, s, 2);
    }
    for (let i = 0; i < 240; i++) {
      const x = (i * 37) % s;
      const y = (i * 61) % s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(98,60,36,0.10)' : 'rgba(230,192,160,0.06)';
      ctx.fillRect(x, y, 3, 2);
    }
  });

  // 4. Tactical Cordura / Nomex glove fabric (charcoal with micro-mesh & stitched panels)
  const texGloveMain = makeCrispTex(128, (ctx, s) => {
    ctx.fillStyle = '#282b2f';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        const alt = ((x + y) >> 2) & 1;
        ctx.fillStyle = alt ? '#30343a' : '#212428';
        ctx.fillRect(x, y, 3, 3);
      }
    }
    // Stitched panel lines
    ctx.fillStyle = '#17191c';
    ctx.fillRect(0, 30, s, 2);
    ctx.fillRect(0, 94, s, 2);
    ctx.fillStyle = 'rgba(200,210,220,0.08)';
    for (let x = 2; x < s; x += 6) {
      ctx.fillRect(x, 29, 3, 1);
      ctx.fillRect(x, 93, 3, 1);
    }
  });

  // 5. Reinforced grippy leather/suede palm texture
  const texGlovePalm = makeCrispTex(128, (ctx, s) => {
    ctx.fillStyle = '#33302c';
    ctx.fillRect(0, 0, s, s);
    // Diamond grip stipple
    for (let y = 0; y < s; y += 6) {
      for (let x = 0; x < s; x += 6) {
        ctx.fillStyle = '#3d3934';
        ctx.fillRect(x + ((y / 6) % 2) * 3, y, 3, 3);
        ctx.fillStyle = '#252320';
        ctx.fillRect(x + ((y / 6) % 2) * 3 + 1, y + 3, 2, 2);
      }
    }
  });

  // 6. Molded carbon-polymer knuckle guard armor
  const texKnuckle = makeCrispTex(64, (ctx, s) => {
    ctx.fillStyle = '#181a1e';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        ctx.fillStyle = (x + y) % 8 === 0 ? '#262a30' : '#131518';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  });

  // 7. Tactical Velcro wrist strap webbing
  const texStrap = makeCrispTex(64, (ctx, s) => {
    ctx.fillStyle = '#1b1d20';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? '#272a2f' : '#15171a';
      ctx.fillRect(0, y, s, 2);
    }
    ctx.fillStyle = '#40454d';
    ctx.fillRect(0, 4, s, 2);
    ctx.fillRect(0, s - 6, s, 2);
  });

  // 8. Reinforced tactile leather fingertip (for CT full gloves)
  const texGloveTip = makeCrispTex(64, (ctx, s) => {
    ctx.fillStyle = '#2c2f35';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? '#353941' : '#23262b';
      ctx.fillRect(0, y, s, 2);
    }
  });

  // Subtle fabric/leather bump map for crisp grazing-light texture
  const texBump = makeCrispTex(
    64,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        for (let x = 0; x < s; x += 4) {
          ctx.fillStyle = ((x + y) >> 2) & 1 ? '#989898' : '#686868';
          ctx.fillRect(x, y, 3, 3);
        }
      }
    },
    false
  );

  // Retro tactical watch dial (subtle matte dark dial with small muted luminous ticks)
  const texWatch = makeCrispTex(64, (ctx, s) => {
    ctx.fillStyle = '#121614';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#2a4a34';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#4ea868';
    ctx.fillRect(s / 2 - 1, 8, 2, 6);
    ctx.fillRect(s / 2 - 1, s - 14, 2, 6);
    ctx.fillRect(8, s / 2 - 1, 6, 2);
    ctx.fillRect(s - 14, s / 2 - 1, 6, 2);
    ctx.strokeStyle = '#9ec8a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s / 2, s / 2);
    ctx.lineTo(s / 2 + 9, s / 2 - 10);
    ctx.moveTo(s / 2, s / 2);
    ctx.lineTo(s / 2 - 7, s / 2 - 5);
    ctx.stroke();
  });

  const sleeve = new THREE.MeshStandardMaterial({
    map: texSleeveAng,
    bumpMap: texBump,
    bumpScale: 0.0025,
    roughness: 0.88,
    metalness: 0.02,
  });
  const sleeveCuff = new THREE.MeshStandardMaterial({
    map: texSleeveAng,
    color: 0xd8d8d0,
    bumpMap: texBump,
    bumpScale: 0.003,
    roughness: 0.86,
    metalness: 0.02,
  });
  const forearmLower = new THREE.MeshStandardMaterial({
    map: texSkin,
    roughness: 0.78,
    metalness: 0.0,
  });
  const wristStrap = new THREE.MeshStandardMaterial({
    map: texStrap,
    bumpMap: texBump,
    bumpScale: 0.002,
    roughness: 0.76,
    metalness: 0.06,
  });
  const buckleMetal = new THREE.MeshStandardMaterial({
    color: 0x525860,
    roughness: 0.38,
    metalness: 0.72,
  });
  const gloveMain = new THREE.MeshStandardMaterial({
    map: texGloveMain,
    bumpMap: texBump,
    bumpScale: 0.003,
    roughness: 0.78,
    metalness: 0.05,
  });
  const glovePalm = new THREE.MeshStandardMaterial({
    map: texGlovePalm,
    bumpMap: texBump,
    bumpScale: 0.0035,
    roughness: 0.84,
    metalness: 0.03,
  });
  const gloveKnuckle = new THREE.MeshStandardMaterial({
    map: texKnuckle,
    roughness: 0.44,
    metalness: 0.22,
  });
  const fingerTip = new THREE.MeshStandardMaterial({
    map: texSkin,
    roughness: 0.76,
    metalness: 0.02,
  });
  const watchBezel = new THREE.MeshStandardMaterial({
    color: 0x1a1d20,
    roughness: 0.42,
    metalness: 0.52,
  });
  const watchFace = new THREE.MeshBasicMaterial({ map: texWatch });

  const setTeam = (team: Team) => {
    const isAng = team === 'angreifer';
    sleeve.map = isAng ? texSleeveAng : texSleeveVer;
    sleeveCuff.map = isAng ? texSleeveAng : texSleeveVer;
    sleeveCuff.color.setHex(isAng ? 0xd4d0c0 : 0xc0cce0);
    // Angreifer: rolled-up olive sleeve + weathered bare lower wrist + fingerless tactical gloves
    // Verteidiger: full dark navy BDU sleeve + full tactical SWAT gloves
    forearmLower.map = isAng ? texSkin : texSleeveVer;
    forearmLower.roughness = isAng ? 0.76 : 0.88;
    fingerTip.map = isAng ? texSkin : texGloveTip;
    fingerTip.roughness = isAng ? 0.75 : 0.76;
    sleeve.needsUpdate = true;
    sleeveCuff.needsUpdate = true;
    forearmLower.needsUpdate = true;
    fingerTip.needsUpdate = true;
  };

  // Default to Angreifer
  setTeam('angreifer');

  return {
    sleeve,
    sleeveCuff,
    forearmLower,
    wristStrap,
    buckleMetal,
    gloveMain,
    glovePalm,
    gloveKnuckle,
    fingerTip,
    watchBezel,
    watchFace,
    setTeam,
  };
}

interface LoftRing {
  center: THREE.Vector3;
  rx: number;
  ry: number;
  xAxis: THREE.Vector3;
  yAxis: THREE.Vector3;
}

/**
 * Builds an organic, oval-cross-section lofted mesh along a sequence of oriented 3D rings.
 * Produces smooth anatomical forearms, cuffs, and contoured palm geometry without stiff pipes.
 */
function createLoftedTube(
  rings: LoftRing[],
  segs: number,
  mat: THREE.Material,
  uvScaleV = 2.0,
  capEnds = false
): THREE.Mesh {
  const ringCount = rings.length;
  const cols = segs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const vCoord = (r / Math.max(1, ringCount - 1)) * uvScaleV;
    for (let s = 0; s < cols; s++) {
      const ang = (s / segs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Slight subtle organic squaring (superellipse feel) so limbs/palms look sculpted, not balloon-like
      const px = ring.center.x + ring.xAxis.x * ca * ring.rx + ring.yAxis.x * sa * ring.ry;
      const py = ring.center.y + ring.xAxis.y * ca * ring.rx + ring.yAxis.y * sa * ring.ry;
      const pz = ring.center.z + ring.xAxis.z * ca * ring.rx + ring.yAxis.z * sa * ring.ry;
      positions.push(px, py, pz);
      uvs.push(s / segs, vCoord);
    }
  }

  // Auto-detect winding orientation from the first quad so normals ALWAYS point outward
  let flipWinding = false;
  if (ringCount >= 2 && segs >= 3) {
    const a = 0;
    const b = cols;
    const d = 1;
    const pa = new THREE.Vector3(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]);
    const pb = new THREE.Vector3(positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]);
    const pd = new THREE.Vector3(positions[d * 3], positions[d * 3 + 1], positions[d * 3 + 2]);
    const n = new THREE.Vector3().subVectors(pb, pa).cross(new THREE.Vector3().subVectors(pd, pa));
    const outward = pa.clone().sub(rings[0].center);
    if (n.dot(outward) < 0) flipWinding = true;
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * cols + s;
      const b = (r + 1) * cols + s;
      const c = (r + 1) * cols + (s + 1);
      const d = r * cols + (s + 1);
      if (flipWinding) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
  }

  if (capEnds && ringCount >= 2) {
    // Start cap (normal should point opposite to ring[1] - ring[0])
    const startIdx = positions.length / 3;
    const r0 = rings[0];
    positions.push(r0.center.x, r0.center.y, r0.center.z);
    uvs.push(0.5, 0.0);
    for (let s = 0; s < segs; s++) {
      if (flipWinding) indices.push(startIdx, s, s + 1);
      else indices.push(startIdx, s + 1, s);
    }
    // End cap (normal should point along ring[N-1] - ring[N-2])
    const endIdx = positions.length / 3;
    const rN = rings[ringCount - 1];
    const base = (ringCount - 1) * cols;
    positions.push(rN.center.x, rN.center.y, rN.center.z);
    uvs.push(0.5, uvScaleV);
    for (let s = 0; s < segs; s++) {
      if (flipWinding) indices.push(endIdx, base + s + 1, base + s);
      else indices.push(endIdx, base + s, base + s + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.renderOrder = 20;
  return mesh;
}

/**
 * Builds a contoured 3D forearm + layered sleeve cuff seamlessly connecting the hand's wrist
 * to the elbow position along a smooth quadratic curve (zero wrist kink, zero straight pipe).
 */
function buildCurvedForearm(
  wristPos: THREE.Vector3,
  wristDirBack: THREE.Vector3,
  wristRight: THREE.Vector3,
  elbowPos: THREE.Vector3,
  mats: HandMaterials,
  hasWatch: boolean
): THREE.Group {
  const grp = new THREE.Group();

  // Smooth curve: leave wrist aligned with wristDirBack, then sweep organically toward elbow
  const dist = wristPos.distanceTo(elbowPos);
  const ctrl = wristPos
    .clone()
    .addScaledVector(wristDirBack, dist * 0.34)
    .lerp(elbowPos, 0.18);
  const curve = new THREE.QuadraticBezierCurve3(wristPos, ctrl, elbowPos);

  const sampleRings = (
    tStart: number,
    tEnd: number,
    steps: number,
    radiusFn: (t: number) => [number, number]
  ): LoftRing[] => {
    const out: LoftRing[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = THREE.MathUtils.lerp(tStart, tEnd, i / steps);
      const center = curve.getPoint(t);
      const tangent = curve.getTangent(t).normalize();
      // Parallel-transport frame anchored to wristRight so oval cross-section doesn't twist
      const yAxis = new THREE.Vector3().crossVectors(tangent, wristRight);
      if (yAxis.lengthSq() < 1e-5) yAxis.set(0, 1, 0);
      yAxis.normalize();
      const xAxis = new THREE.Vector3().crossVectors(yAxis, tangent).normalize();
      const [rx, ry] = radiusFn(t);
      out.push({ center, rx, ry, xAxis, yAxis });
    }
    return out;
  };

  // 1. Tactical glove gauntlet / wrist cuff (t: 0.00 -> 0.11)
  const gloveCuffRings = sampleRings(0.0, 0.11, 3, (t) => {
    const u = t / 0.11;
    return [THREE.MathUtils.lerp(0.032, 0.035, u), THREE.MathUtils.lerp(0.024, 0.027, u)];
  });
  grp.add(createLoftedTube(gloveCuffRings, 12, mats.gloveMain, 0.8));

  // 2. Raised Velcro wrist strap band + matte buckle (t: 0.055 -> 0.105)
  const strapRings = sampleRings(0.048, 0.098, 2, () => [0.0365, 0.0285]);
  grp.add(createLoftedTube(strapRings, 12, mats.wristStrap, 0.5));

  // Small metal Velcro buckle on outer/dorsal wrist
  const strapMid = curve.getPoint(0.073);
  const strapTan = curve.getTangent(0.073).normalize();
  const strapY = new THREE.Vector3().crossVectors(strapTan, wristRight).normalize();
  const strapX = new THREE.Vector3().crossVectors(strapY, strapTan).normalize();
  const buckleMat = new THREE.Matrix4().makeBasis(strapX, strapY, strapTan);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.007, 0.015), mats.buckleMetal);
  buckle.position.copy(strapMid).addScaledVector(strapY, 0.029);
  buckle.quaternion.setFromRotationMatrix(buckleMat);
  buckle.renderOrder = 20;
  grp.add(buckle);

  // 3. Lower forearm section (skin for Angreifer rolled sleeves, navy BDU for Verteidiger) (t: 0.10 -> 0.25)
  const lowerRings = sampleRings(0.095, 0.255, 4, (t) => {
    const u = (t - 0.095) / 0.16;
    return [THREE.MathUtils.lerp(0.033, 0.039, u), THREE.MathUtils.lerp(0.026, 0.033, u)];
  });
  grp.add(createLoftedTube(lowerRings, 12, mats.forearmLower, 1.1));

  // Optional tactical field watch on the left wrist (classic FPS touch!)
  if (hasWatch) {
    const watchRings = sampleRings(0.118, 0.158, 2, () => [0.0365, 0.0295]);
    grp.add(createLoftedTube(watchRings, 12, mats.wristStrap, 0.4));
    const wCenter = curve.getPoint(0.138);
    const wTan = curve.getTangent(0.138).normalize();
    const wY = new THREE.Vector3().crossVectors(wTan, wristRight).normalize();
    const wX = new THREE.Vector3().crossVectors(wY, wTan).normalize();
    const wBasis = new THREE.Matrix4().makeBasis(wX, wY, wTan);

    const watchGroup = new THREE.Group();
    watchGroup.position.copy(wCenter).addScaledVector(wY, 0.030);
    watchGroup.quaternion.setFromRotationMatrix(wBasis);
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.007, 10), mats.watchBezel);
    bezel.renderOrder = 20;
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.008, 10), mats.watchFace);
    dial.position.y = 0.0005;
    dial.renderOrder = 21;
    watchGroup.add(bezel, dial);
    grp.add(watchGroup);
  }

  // 4. Layered flared sleeve cuff roll (t: 0.235 -> 0.305)
  const cuffRings = sampleRings(0.235, 0.305, 3, (t) => {
    const u = (t - 0.235) / 0.07;
    const bulge = Math.sin(u * Math.PI) * 0.0045;
    return [0.043 + bulge, 0.037 + bulge];
  });
  grp.add(createLoftedTube(cuffRings, 12, mats.sleeveCuff, 0.6));

  // 5. Main BDU forearm sleeve extending naturally toward elbow (t: 0.295 -> 1.0)
  const sleeveRings = sampleRings(0.295, 1.0, 6, (t) => {
    const u = (t - 0.295) / 0.705;
    // Slight natural muscular forearm swell then taper
    const swell = Math.sin(u * Math.PI * 0.75) * 0.005;
    return [
      THREE.MathUtils.lerp(0.042, 0.055, u) + swell,
      THREE.MathUtils.lerp(0.036, 0.049, u) + swell * 0.8,
    ];
  });
  grp.add(createLoftedTube(sleeveRings, 12, mats.sleeve, 2.6));

  return grp;
}

export interface FingerPose {
  /** MCP bend (radians, positive curls down toward palm) */
  curl1: number;
  /** PIP bend (radians) */
  curl2: number;
  /** DIP bend (radians) */
  curl3: number;
  /** Lateral splay (radians, positive spreads outward) */
  splay?: number;
}

export interface ThumbPose {
  /** Pitch/curl at CMC base (radians) */
  pitch: number;
  /** Yaw/abduction inward/outward (radians) */
  yaw: number;
  /** Roll along thumb axis (radians) */
  roll?: number;
  /** IP distal bend (radians) */
  tipCurl: number;
}

export interface HandPoseConfig {
  side: 'L' | 'R';
  /** Palm center position in weapon local space */
  pos: [number, number, number];
  /** Hand orientation [rx, ry, rz] using 'YXZ' Euler order */
  rot: [number, number, number];
  /** Elbow target in weapon local space (forearm curves seamlessly from wrist to elbow) */
  elbow: [number, number, number];
  /** Overall hand scale (default 1.0) */
  scale?: number;
  /** [index, middle, ring, pinky] finger poses */
  fingers: [FingerPose, FingerPose, FingerPose, FingerPose];
  thumb: ThumbPose;
  /** Show tactical field watch on wrist (typically true for left hand) */
  hasWatch?: boolean;
}

function tagMesh(mesh: THREE.Mesh): THREE.Mesh {
  mesh.renderOrder = 20;
  return mesh;
}

/**
 * Builds one 3-phalanx articulated finger rooted at its MCP knuckle in local hand space.
 * Local -Z extends along the finger; negative X rotation curls the finger toward the palm (-Y).
 */
function buildArticulatedFinger(
  len1: number,
  len2: number,
  len3: number,
  baseRadius: number,
  pose: FingerPose,
  mats: HandMaterials
): THREE.Group {
  const mcp = new THREE.Group();
  mcp.rotation.order = 'YXZ';
  mcp.rotation.y = pose.splay ?? 0;
  mcp.rotation.x = -pose.curl1;

  // Molded knuckle joint dome at MCP
  const mcpJoint = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(baseRadius * 1.12, 8, 6), mats.gloveMain));
  mcpJoint.scale.set(1.05, 0.92, 1.0);
  mcp.add(mcpJoint);

  // Proximal phalanx (tapered chamfered cylinder)
  const prox = tagMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(baseRadius * 0.90, baseRadius * 1.02, len1, 8), mats.gloveMain)
  );
  prox.rotation.x = Math.PI / 2;
  prox.position.set(0, 0, -len1 * 0.5);
  mcp.add(prox);

  // Molded dorsal finger-guard pad on proximal phalanx
  const proxPad = tagMesh(
    new THREE.Mesh(new THREE.BoxGeometry(baseRadius * 1.45, baseRadius * 0.52, len1 * 0.58), mats.gloveKnuckle)
  );
  proxPad.position.set(0, baseRadius * 0.82, -len1 * 0.48);
  mcp.add(proxPad);

  // PIP joint
  const pip = new THREE.Group();
  pip.position.set(0, 0, -len1);
  pip.rotation.x = -pose.curl2;
  mcp.add(pip);

  const pipJoint = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(baseRadius * 0.92, 8, 6), mats.gloveMain));
  pip.add(pipJoint);

  // Middle phalanx
  const mid = tagMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(baseRadius * 0.80, baseRadius * 0.90, len2, 8), mats.gloveMain)
  );
  mid.rotation.x = Math.PI / 2;
  mid.position.set(0, 0, -len2 * 0.5);
  pip.add(mid);

  // Subtle PIP protective bumper
  const midPad = tagMesh(
    new THREE.Mesh(new THREE.BoxGeometry(baseRadius * 1.25, baseRadius * 0.42, len2 * 0.50), mats.gloveKnuckle)
  );
  midPad.position.set(0, baseRadius * 0.72, -len2 * 0.45);
  pip.add(midPad);

  // DIP joint + distal fingertip (uses mats.fingerTip -> exposed skin on Angreifer, reinforced glove on Verteidiger!)
  const dip = new THREE.Group();
  dip.position.set(0, 0, -len2);
  dip.rotation.x = -pose.curl3;
  pip.add(dip);

  const dipJoint = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(baseRadius * 0.80, 7, 6), mats.fingerTip));
  dip.add(dipJoint);

  const dist = tagMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(baseRadius * 0.66, baseRadius * 0.80, len3, 8), mats.fingerTip)
  );
  dist.rotation.x = Math.PI / 2;
  dist.position.set(0, 0, -len3 * 0.5);
  dip.add(dist);

  const tipCap = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(baseRadius * 0.68, 7, 6), mats.fingerTip));
  tipCap.scale.set(1.0, 0.86, 1.15);
  tipCap.position.set(0, 0, -len3);
  dip.add(tipCap);

  return mcp;
}

/**
 * Builds an anatomically positioned 2-phalanx opposable thumb with thenar base.
 */
function buildArticulatedThumb(side: 'L' | 'R', pose: ThumbPose, mats: HandMaterials): THREE.Group {
  const s = side === 'R' ? -1 : 1; // Thumb radial direction: -X for Right hand, +X for Left hand
  const cmc = new THREE.Group();
  cmc.position.set(s * 0.028, -0.006, 0.012);
  cmc.rotation.order = 'YXZ';
  cmc.rotation.set(pose.pitch, pose.yaw * -s, (pose.roll ?? 0) * s);

  const baseR = 0.0115;
  const len1 = 0.030;
  const len2 = 0.024;

  // Thenar muscle base blending thumb smoothly into palm
  const thenar = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.0165, 8, 6), mats.glovePalm));
  thenar.scale.set(1.0, 0.82, 1.35);
  thenar.position.set(-s * 0.005, -0.004, 0.006);
  cmc.add(thenar);

  // Proximal thumb phalanx
  const prox = tagMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.88, baseR * 1.05, len1, 8), mats.gloveMain)
  );
  prox.rotation.x = Math.PI / 2;
  prox.position.set(0, 0, -len1 * 0.5);
  cmc.add(prox);

  // Thumb knuckle guard strip
  const tPad = tagMesh(
    new THREE.Mesh(new THREE.BoxGeometry(baseR * 1.35, baseR * 0.45, len1 * 0.55), mats.gloveKnuckle)
  );
  tPad.position.set(0, baseR * 0.78, -len1 * 0.45);
  cmc.add(tPad);

  // IP joint + distal thumb tip
  const ip = new THREE.Group();
  ip.position.set(0, 0, -len1);
  ip.rotation.x = -pose.tipCurl;
  cmc.add(ip);

  const ipJoint = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(baseR * 0.88, 7, 6), mats.fingerTip));
  ip.add(ipJoint);

  const dist = tagMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.72, baseR * 0.88, len2, 8), mats.fingerTip)
  );
  dist.rotation.x = Math.PI / 2;
  dist.position.set(0, 0, -len2 * 0.5);
  ip.add(dist);

  const tip = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(baseR * 0.74, 7, 6), mats.fingerTip));
  tip.scale.set(1.05, 0.82, 1.15);
  tip.position.set(0, 0, -len2);
  ip.add(tip);

  return cmc;
}

/**
 * Builds a complete, anatomically articulated tactical gloved hand + seamlessly curved forearm.
 */
export function buildTacticalHand(cfg: HandPoseConfig, mats: HandMaterials): THREE.Group {
  const root = new THREE.Group();
  root.userData.isHand = true;

  const scale = cfg.scale ?? 1.0;
  const s = cfg.side === 'R' ? 1 : -1; // +1 for Right (pinky at +X, thumb at -X); -1 for Left

  const handGroup = new THREE.Group();
  handGroup.position.set(...cfg.pos);
  handGroup.rotation.order = 'YXZ';
  handGroup.rotation.set(...cfg.rot);
  handGroup.scale.setScalar(scale);

  // 1. Sculpted anatomical metacarpal palm (lofted from wrist carpal -> wide knuckle arch)
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const palmRings: LoftRing[] = [
    { center: new THREE.Vector3(0, -0.002, 0.044), rx: 0.030, ry: 0.021, xAxis: X, yAxis: Y }, // Wrist base
    { center: new THREE.Vector3(0, 0.000, 0.020), rx: 0.036, ry: 0.022, xAxis: X, yAxis: Y }, // Mid carpal
    { center: new THREE.Vector3(0, 0.001, -0.008), rx: 0.041, ry: 0.020, xAxis: X, yAxis: Y }, // Metacarpal flare
    { center: new THREE.Vector3(0, 0.000, -0.032), rx: 0.040, ry: 0.016, xAxis: X, yAxis: Y }, // Knuckle ridge
    { center: new THREE.Vector3(0, -0.001, -0.039), rx: 0.034, ry: 0.011, xAxis: X, yAxis: Y }, // Distal cap
  ];
  handGroup.add(createLoftedTube(palmRings, 12, mats.gloveMain, 1.4, true));

  // Reinforced suede/leather palm grip pad on the underside (-Y)
  const palmPad = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.010, 0.062), mats.glovePalm));
  palmPad.position.set(0, -0.016, -0.002);
  handGroup.add(palmPad);

  // Hypothenar cushion (pinky-side heel of palm)
  const hypo = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), mats.glovePalm));
  hypo.scale.set(0.85, 0.72, 1.5);
  hypo.position.set(s * 0.026, -0.010, 0.016);
  handGroup.add(hypo);

  // 2. Molded tactical carbon-polymer knuckle guard bridge across the 4 knuckles
  const knuckleBar = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.011, 0.019), mats.gloveKnuckle));
  knuckleBar.position.set(0, 0.0155, -0.028);
  knuckleBar.rotation.y = -s * 0.08;
  handGroup.add(knuckleBar);

  // Back-of-hand protective tactical spine plate
  const dorsalPlate = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.006, 0.036), mats.gloveKnuckle));
  dorsalPlate.position.set(0, 0.0195, 0.004);
  handGroup.add(dorsalPlate);

  // 3. Four articulated 3-phalanx fingers (Index, Middle, Ring, Pinky) with anatomical arch & stagger
  const fingerSpecs: Array<{
    x: number;
    y: number;
    z: number;
    l1: number;
    l2: number;
    l3: number;
    r: number;
  }> = [
    // Index (radial / thumb side = -s)
    { x: -s * 0.0285, y: 0.002, z: -0.036, l1: 0.032, l2: 0.022, l3: 0.017, r: 0.0092 },
    // Middle (longest, highest arch)
    { x: -s * 0.0095, y: 0.0035, z: -0.039, l1: 0.035, l2: 0.024, l3: 0.018, r: 0.0094 },
    // Ring
    { x: s * 0.0098, y: 0.002, z: -0.037, l1: 0.032, l2: 0.022, l3: 0.017, r: 0.0088 },
    // Pinky (ulnar side = +s, stepped back & slimmer)
    { x: s * 0.0275, y: -0.001, z: -0.032, l1: 0.026, l2: 0.018, l3: 0.015, r: 0.0078 },
  ];

  for (let i = 0; i < 4; i++) {
    const sp = fingerSpecs[i];
    // Individual molded knuckle dome on top of the knuckle guard bar
    const kDome = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(sp.r * 1.15, 7, 5), mats.gloveKnuckle));
    kDome.scale.set(1.0, 0.72, 1.05);
    kDome.position.set(sp.x, sp.y + 0.014, sp.z + 0.006);
    handGroup.add(kDome);

    const finger = buildArticulatedFinger(sp.l1, sp.l2, sp.l3, sp.r, cfg.fingers[i], mats);
    finger.position.set(sp.x, sp.y, sp.z);
    handGroup.add(finger);
  }

  // 4. Articulated opposable thumb
  handGroup.add(buildArticulatedThumb(cfg.side, cfg.thumb, mats));

  root.add(handGroup);

  // 5. Seamlessly curved anatomical forearm & sleeve from hand's exact wrist matrix -> elbow
  handGroup.updateMatrix();
  const wristLocal = new THREE.Vector3(0, -0.002, 0.042);
  const wristWorld = wristLocal.clone().applyMatrix4(handGroup.matrix);
  const wristDirBack = new THREE.Vector3(0, 0, 1).transformDirection(handGroup.matrix).normalize();
  const wristRight = new THREE.Vector3(1, 0, 0).transformDirection(handGroup.matrix).normalize();
  const elbowWorld = new THREE.Vector3(...cfg.elbow);

  root.add(
    buildCurvedForearm(
      wristWorld,
      wristDirBack,
      wristRight,
      elbowWorld,
      mats,
      cfg.hasWatch ?? cfg.side === 'L'
    )
  );

  return root;
}

// ============================================================================
// WEAPON-SPECIFIC PRESET HAND BUILDERS
// ============================================================================

/**
 * Right firing hand seated cleanly on pistol / SMG / rifle / sniper grips.
 * Index finger reaches forward onto the trigger; middle/ring/pinky curl tightly around grip;
 * thumb wraps naturally over the upper-left tang of the grip.
 */
export function makeFiringHand(
  mats: HandMaterials,
  gx: number,
  gy: number,
  gz: number,
  opts?: {
    gripWidth?: number;
    indexCurl?: number;
    elbowOffset?: [number, number, number];
    scale?: number;
  }
): THREE.Group {
  const halfW = (opts?.gripWidth ?? 0.032) * 0.5;
  const eOff = opts?.elbowOffset ?? [0.20, -0.18, 0.34];
  return buildTacticalHand(
    {
      side: 'R',
      pos: [gx + halfW + 0.014, gy + 0.004, gz + 0.018],
      rot: [-0.20, -0.12, -Math.PI * 0.48],
      elbow: [gx + eOff[0], gy + eOff[1], gz + eOff[2]],
      scale: opts?.scale ?? 0.96,
      hasWatch: false,
      fingers: [
        // Index finger reaching forward cleanly into trigger guard
        { curl1: opts?.indexCurl ?? 0.22, curl2: 0.62, curl3: 0.48, splay: 0.06 },
        // Middle, Ring, Pinky tightly wrapped around front of grip
        { curl1: 0.95, curl2: 1.28, curl3: 0.85, splay: 0.0 },
        { curl1: 1.02, curl2: 1.32, curl3: 0.88, splay: -0.02 },
        { curl1: 1.08, curl2: 1.30, curl3: 0.85, splay: -0.05 },
      ],
      thumb: {
        pitch: -0.22,
        yaw: 0.48,
        roll: 0.35,
        tipCurl: 0.32,
      },
    },
    mats
  );
}

/**
 * Left support hand for two-handed tactical pistol grip (thumbs-forward lock!).
 * Sweeps naturally from lower-left (eliminating stiff parallel-pipe arms), cups left side of grip,
 * curls all 4 fingers cleanly over the right hand's fingers, and extends thumb forward along the frame.
 */
export function makePistolLeftHand(
  mats: HandMaterials,
  gx: number,
  gy: number,
  gz: number,
  opts?: {
    gripWidth?: number;
    scale?: number;
  }
): THREE.Group {
  const halfW = (opts?.gripWidth ?? 0.032) * 0.5;
  return buildTacticalHand(
    {
      side: 'L',
      pos: [gx - halfW - 0.016, gy - 0.003, gz + 0.008],
      rot: [-0.18, 0.28, Math.PI * 0.48],
      elbow: [gx - 0.36, gy - 0.20, gz + 0.30],
      scale: opts?.scale ?? 0.96,
      hasWatch: true,
      fingers: [
        // Four fingers wrapping cleanly over front of right hand's fingers
        { curl1: 0.82, curl2: 1.15, curl3: 0.72, splay: -0.04 },
        { curl1: 0.88, curl2: 1.18, curl3: 0.76, splay: 0.0 },
        { curl1: 0.92, curl2: 1.20, curl3: 0.78, splay: 0.02 },
        { curl1: 0.96, curl2: 1.18, curl3: 0.76, splay: 0.05 },
      ],
      thumb: {
        // Thumbs-forward tactical stance along left side of pistol frame
        pitch: -0.04,
        yaw: -0.14,
        roll: -0.15,
        tipCurl: 0.12,
      },
    },
    mats
  );
}

/**
 * Left support hand cradling a rifle, SMG, or sniper forend/handguard from below-left.
 * Palm cups underside of forend, 4 articulated fingers curl up around the right side,
 * thumb rests forward along the upper-left side of the handguard.
 */
export function makeForendLeftHand(
  mats: HandMaterials,
  hx: number,
  hy: number,
  hz: number,
  opts?: {
    forendRadius?: number;
    scale?: number;
  }
): THREE.Group {
  const r = opts?.forendRadius ?? 0.028;
  return buildTacticalHand(
    {
      side: 'L',
      pos: [hx - 0.006, hy - r - 0.014, hz + 0.008],
      rot: [0.14, -0.56, Math.PI * 0.84],
      elbow: [hx - 0.46, hy - 0.28, hz + 0.34],
      scale: opts?.scale ?? 0.98,
      hasWatch: true,
      fingers: [
        { curl1: 0.85, curl2: 1.05, curl3: 0.65, splay: -0.06 },
        { curl1: 0.88, curl2: 1.08, curl3: 0.68, splay: 0.0 },
        { curl1: 0.92, curl2: 1.10, curl3: 0.70, splay: 0.03 },
        { curl1: 0.95, curl2: 1.08, curl3: 0.68, splay: 0.06 },
      ],
      thumb: {
        pitch: 0.12,
        yaw: -0.22,
        roll: -0.25,
        tipCurl: 0.18,
      },
    },
    mats
  );
}

/**
 * Dedicated sabre/tactical combat knife grip: all 4 fingers tightly wrapped around the ribbed handle,
 * thumb braced forward along the top spine/crossguard.
 */
export function makeKnifeHand(mats: HandMaterials): THREE.Group {
  return buildTacticalHand(
    {
      side: 'R',
      pos: [0.020, -0.015, 0.018],
      rot: [-0.04, -0.14, -Math.PI * 0.47],
      elbow: [0.19, -0.19, 0.34],
      scale: 0.98,
      hasWatch: false,
      fingers: [
        { curl1: 1.08, curl2: 1.38, curl3: 0.95, splay: 0.04 },
        { curl1: 1.12, curl2: 1.40, curl3: 0.98, splay: 0.0 },
        { curl1: 1.14, curl2: 1.40, curl3: 0.98, splay: -0.02 },
        { curl1: 1.16, curl2: 1.36, curl3: 0.95, splay: -0.05 },
      ],
      thumb: {
        pitch: 0.06,
        yaw: 0.20,
        roll: 0.20,
        tipCurl: 0.22,
      },
    },
    mats
  );
}

/**
 * Dedicated grenade hold grip (HE frag or M18 smoke canister):
 * Palm holds the safety spoon on the right side, 4 fingers wrap cleanly around the canister/ovoid body,
 * thumb braces on the upper-left shoulder near the pull ring.
 */
export function makeGrenadeHand(mats: HandMaterials, radius = 0.042, yCenter = 0.008, zCenter = -0.042): THREE.Group {
  return buildTacticalHand(
    {
      side: 'R',
      pos: [radius + 0.014, yCenter - 0.012, zCenter + 0.016],
      rot: [0.12, -0.22, -Math.PI * 0.46],
      elbow: [0.19, -0.20, 0.30],
      scale: 0.98,
      hasWatch: false,
      fingers: [
        { curl1: 0.68, curl2: 0.92, curl3: 0.62, splay: 0.08 },
        { curl1: 0.72, curl2: 0.96, curl3: 0.66, splay: 0.02 },
        { curl1: 0.76, curl2: 0.98, curl3: 0.68, splay: -0.02 },
        { curl1: 0.80, curl2: 0.96, curl3: 0.65, splay: -0.07 },
      ],
      thumb: {
        pitch: -0.08,
        yaw: 0.35,
        roll: 0.28,
        tipCurl: 0.28,
      },
    },
    mats
  );
}

/**
 * Dedicated two-handed C4 explosive pack hold:
 * Right hand braces the right clay brick & edge; left hand braces the left clay brick & tape strap,
 * leaving the backlit green LCD and keypad cleanly framed in front of the player.
 */
export function makeC4Hands(mats: HandMaterials): THREE.Group {
  const grp = new THREE.Group();
  grp.userData.isHand = true;

  // Right hand holding right edge of C4 pack
  grp.add(
    buildTacticalHand(
      {
        side: 'R',
        pos: [0.046, -0.018, -0.068],
        rot: [0.18, -0.24, -Math.PI * 0.50],
        elbow: [0.24, -0.22, 0.26],
        scale: 0.96,
        hasWatch: false,
        fingers: [
          { curl1: 0.62, curl2: 0.95, curl3: 0.60, splay: 0.06 },
          { curl1: 0.68, curl2: 1.00, curl3: 0.65, splay: 0.0 },
          { curl1: 0.72, curl2: 1.02, curl3: 0.68, splay: -0.03 },
          { curl1: 0.76, curl2: 1.00, curl3: 0.65, splay: -0.06 },
        ],
        thumb: {
          pitch: -0.10,
          yaw: 0.26,
          roll: 0.22,
          tipCurl: 0.22,
        },
      },
      mats
    )
  );

  // Left hand holding left edge of C4 pack
  grp.add(
    buildTacticalHand(
      {
        side: 'L',
        pos: [-0.132, -0.020, -0.068],
        rot: [0.18, 0.26, Math.PI * 0.50],
        elbow: [-0.34, -0.22, 0.26],
        scale: 0.96,
        hasWatch: true,
        fingers: [
          { curl1: 0.62, curl2: 0.95, curl3: 0.60, splay: -0.06 },
          { curl1: 0.68, curl2: 1.00, curl3: 0.65, splay: 0.0 },
          { curl1: 0.72, curl2: 1.02, curl3: 0.68, splay: 0.03 },
          { curl1: 0.76, curl2: 1.00, curl3: 0.65, splay: 0.06 },
        ],
        thumb: {
          pitch: -0.10,
          yaw: 0.26,
          roll: -0.22,
          tipCurl: 0.22,
        },
      },
      mats
    )
  );

  return grp;
}
