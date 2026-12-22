import * as THREE from 'three';
import type { CustomizableWeaponId, SkinId, Team, WeaponId, WeaponSkinLoadout } from './types';
import { applySkinToWeaponGroup, SkinMaterialLibrary } from './skins';
import {
  createHandMaterials,
  makeC4Hands,
  makeFiringHand,
  makeForendLeftHand,
  makeGrenadeHand,
  makeKnifeHand,
  makePistolLeftHand,
  type HandMaterials,
} from './viewmodelHands';

function makeProcCanvasTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  return tex;
}

function createViewmodelMaterials() {
  const texGun = makeProcCanvasTex(64, (ctx, s) => {
    ctx.fillStyle = '#30363e';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const v = 42 + ((y * 17) % 14);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
      ctx.fillRect(0, y, s, 1);
    }
    for (let i = 0; i < 120; i++) {
      const x = (i * 29) % s;
      const y = (i * 43) % s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 6, 1);
    }
  });

  const texSilver = makeProcCanvasTex(64, (ctx, s) => {
    ctx.fillStyle = '#9aa3ad';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const v = 144 + ((y * 13) % 24);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
      ctx.fillRect(0, y, s, 1);
    }
  });

  const texWood = makeProcCanvasTex(64, (ctx, s) => {
    ctx.fillStyle = '#7e4822';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y++) {
      const wave = Math.sin(y * 0.35) * 14 + Math.cos(y * 0.9) * 5;
      const r = Math.max(55, Math.min(180, Math.round(128 + wave)));
      const g = Math.max(30, Math.min(120, Math.round(72 + wave * 0.6)));
      const b = Math.max(15, Math.min(70, Math.round(36 + wave * 0.35)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, y, s, 1);
    }
  });

  const texWalnut = makeProcCanvasTex(64, (ctx, s) => {
    ctx.fillStyle = '#53331b';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y++) {
      const wave = Math.sin(y * 0.42) * 11 + Math.sin(y * 1.1) * 4;
      const r = Math.max(40, Math.min(130, Math.round(84 + wave)));
      const g = Math.max(22, Math.min(80, Math.round(50 + wave * 0.6)));
      const b = Math.max(12, Math.min(48, Math.round(28 + wave * 0.35)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, y, s, 1);
    }
  });

  const texPoly = makeProcCanvasTex(64, (ctx, s) => {
    ctx.fillStyle = '#202429';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        ctx.fillStyle = (x + y) % 8 === 0 ? '#292e35' : '#191c20';
        ctx.fillRect(x, y, 2, 2);
      }
    }
  });

  const texSleeveAng = makeProcCanvasTex(64, (ctx, s) => {
    ctx.fillStyle = '#9c865c';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#74613f';
    ctx.fillRect(4, 6, 22, 18);
    ctx.fillRect(34, 28, 24, 20);
    ctx.fillStyle = '#b49e72';
    ctx.fillRect(28, 4, 20, 16);
    ctx.fillRect(6, 40, 22, 16);
    for (let y = 0; y < s; y += 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, s, 1);
    }
  });

  const texSleeveVer = makeProcCanvasTex(64, (ctx, s) => {
    ctx.fillStyle = '#2c4062';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < s; i += 8) {
      ctx.fillRect(i, 0, 1, s);
      ctx.fillRect(0, i, s, 1);
    }
  });

  return {
    metalDark: new THREE.MeshStandardMaterial({ map: texGun, roughness: 0.44, metalness: 0.58 }),
    metalBlack: new THREE.MeshStandardMaterial({ color: 0x181b1f, roughness: 0.52, metalness: 0.48 }),
    metalSilver: new THREE.MeshStandardMaterial({ map: texSilver, roughness: 0.30, metalness: 0.78 }),
    wood: new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.72, metalness: 0.04 }),
    walnut: new THREE.MeshStandardMaterial({ map: texWalnut, roughness: 0.68, metalness: 0.05 }),
    polymer: new THREE.MeshStandardMaterial({ map: texPoly, roughness: 0.80, metalness: 0.08 }),
    green: new THREE.MeshStandardMaterial({ color: 0x435d36, roughness: 0.78, metalness: 0.08 }),
    oliveDark: new THREE.MeshStandardMaterial({ color: 0x2f4328, roughness: 0.76, metalness: 0.1 }),
    smokeCanister: new THREE.MeshStandardMaterial({ color: 0x5c6662, roughness: 0.68, metalness: 0.24 }),
    smokeBand: new THREE.MeshStandardMaterial({ color: 0x3fa84a, roughness: 0.62, metalness: 0.06 }),
    smokeLabel: new THREE.MeshStandardMaterial({ color: 0xd8ddd6, roughness: 0.72, metalness: 0.04 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc2983b, roughness: 0.35, metalness: 0.75 }),
    scopeLens: new THREE.MeshBasicMaterial({ color: 0x39d858 }),
    sightDot: new THREE.MeshBasicMaterial({ color: 0xeafff0 }),
    tan: new THREE.MeshStandardMaterial({ color: 0x9b865f, roughness: 0.88, metalness: 0.02 }),
    redLed: new THREE.MeshBasicMaterial({ color: 0xff2b20 }),
    wireRed: new THREE.MeshStandardMaterial({ color: 0xc8241c, roughness: 0.5 }),
    wireYellow: new THREE.MeshStandardMaterial({ color: 0xdcb424, roughness: 0.5 }),
    lcdGreen: new THREE.MeshBasicMaterial({ color: 0x2a8838 }),
    sleeve: new THREE.MeshStandardMaterial({ map: texSleeveAng, roughness: 0.90, metalness: 0.0 }),
    texSleeveAng,
    texSleeveVer,
    skin: new THREE.MeshStandardMaterial({ color: 0xc29674, roughness: 0.78, metalness: 0.0 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x242422, roughness: 0.84, metalness: 0.04 }),
    glovePad: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.72, metalness: 0.1 }),
  };
}

export class WeaponViewmodel {
  public readonly root = new THREE.Group();
  private models = new Map<WeaponId, THREE.Group>();
  private currentId: WeaponId = 'p9_taktik';
  private muzzleFlash: THREE.Mesh;
  private muzzleTimer = 0;
  private recoilKick = 0;
  private slashAnim = 0;
  private throwAnim = 0;
  private boltAnim = 0;
  private bobPhase = 0;
  private reloadRatio = 0;
  private swayX = 0;
  private swayY = 0;
  private strafeTilt = 0;
  private landOffset = 0;
  private crouchBlend = 0;
  private falkeBoltPivot: THREE.Group | null = null;
  private mats: ReturnType<typeof createViewmodelMaterials>;
  private handMats: HandMaterials;
  private skinLib = new SkinMaterialLibrary();

  constructor() {
    this.root.name = 'WeaponViewmodel';

    // Key + subtle cool rim light attached to viewmodel so gunmetal/wood/glove silhouettes read crisply
    const vmLight = new THREE.PointLight(0xfff1d8, 2.2, 3.8);
    vmLight.position.set(0.18, 0.36, -0.05);
    this.root.add(vmLight);

    const m = createViewmodelMaterials();
    this.mats = m;
    const hm = createHandMaterials();
    this.handMats = hm;

    const tag = (mesh: THREE.Mesh, order = 20) => {
      mesh.renderOrder = order;
      return mesh;
    };

    const skin = (mesh: THREE.Mesh, zone: 'primary' | 'secondary' = 'primary') => {
      mesh.userData.skinZone = zone;
      mesh.userData.defaultMaterial = mesh.material;
      return mesh;
    };

    const box = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      return tag(mesh);
    };

    const cyl = (
      rTop: number,
      rBot: number,
      len: number,
      segs: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      rx = Math.PI / 2,
      ry = 0,
      rz = 0
    ) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      return tag(mesh);
    };

    const cap = (
      r: number,
      len: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      rx = Math.PI / 2,
      ry = 0,
      rz = 0
    ) => {
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      return tag(mesh);
    };

    /**
     * Extrudes a 2D (z, y) weapon side profile symmetrically along X (width = thickness).
     * Points are given in [z, y] coordinates in weapon space so +Z is back, -Z is forward, +Y is up!
     */
    const sideExtrude = (
      ptsZY: Array<[number, number]>,
      thickness: number,
      bevel: number,
      mat: THREE.Material,
      offsetX = 0,
      offsetY = 0,
      offsetZ = 0
    ) => {
      const shape = new THREE.Shape();
      ptsZY.forEach(([pz, py], idx) => {
        // Shape X maps to -Z after rotateY(Math.PI/2)
        if (idx === 0) shape.moveTo(-pz, py);
        else shape.lineTo(-pz, py);
      });
      shape.closePath();

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
      });
      // Center along extrusion axis (Z before rotation -> X after rotateY(PI/2))
      geom.translate(0, 0, -thickness * 0.5);
      geom.rotateY(Math.PI / 2);
      const uv = geom.attributes.uv;
      if (uv) {
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, uv.getX(i) * 2.4, uv.getY(i) * 2.4);
        }
        uv.needsUpdate = true;
      }
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(offsetX, offsetY, offsetZ);
      return tag(mesh);
    };

    const tube = (pts: Array<[number, number, number]>, radius: number, mat: THREE.Material, segs = 12) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 6, false), mat);
      return tag(mesh);
    };

    /** Articulated tactical right firing hand & seamlessly curved forearm */
    const makeRightHand = (
      gripX = 0.005,
      gripY = -0.055,
      gripZ = 0.015,
      gripWidth = 0.032,
      indexCurl = 0.22
    ) => makeFiringHand(hm, gripX, gripY, gripZ, { gripWidth, indexCurl });

    /** Articulated left support hand & curved forearm cradling rifle/SMG/sniper handguard */
    const makeLeftSupportHand = (hx = -0.015, hy = -0.028, hz = -0.27, forendRadius = 0.028) =>
      makeForendLeftHand(hm, hx, hy, hz, { forendRadius });

    /** Articulated left support hand cupping right firing hand for two-handed tactical pistol grip */
    const makePistolSupportHand = (gx = 0.004, gy = -0.054, gz = 0.018, gripWidth = 0.032) =>
      makePistolLeftHand(hm, gx, gy, gz, { gripWidth });

    // =========================================================================
    // 1. P9-TAKTIK (Contoured Tactical 9mm Pistol)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeRightHand(0.004, -0.052, 0.018));
      g.add(makePistolSupportHand(0.004, -0.052, 0.018));

      // Contoured polymer lower frame + angled grip + dust cover rail
      g.add(
        skin(
          sideExtrude(
            [
              [0.048, 0.024],
              [-0.175, 0.024],
              [-0.178, -0.002],
              [-0.082, -0.004],
              [-0.075, -0.034],
              [-0.030, -0.034],
              [-0.014, -0.008],
              [0.004, -0.112],
              [0.052, -0.106],
              [0.042, -0.015],
              [0.056, 0.008],
            ],
            0.032,
            0.003,
            m.polymer
          ),
          'secondary'
        )
      );
      // Machined steel upper slide (beveled top + ejection port)
      g.add(
        skin(
          sideExtrude(
            [
              [0.054, 0.022],
              [-0.180, 0.022],
              [-0.184, 0.048],
              [-0.174, 0.056],
              [0.044, 0.056],
              [0.054, 0.046],
            ],
            0.034,
            0.0035,
            m.metalDark
          ),
          'primary'
        )
      );
      // Ejection port recess & cylindrical steel barrel
      g.add(box(0.010, 0.016, 0.046, 0.016, 0.044, -0.055, m.metalSilver));
      g.add(cyl(0.0105, 0.0105, 0.055, 10, 0, 0.038, -0.195, m.metalSilver));
      g.add(cyl(0.007, 0.007, 0.012, 8, 0, 0.038, -0.220, m.metalBlack));
      // Slide serrations (rear grip grooves)
      for (let i = 0; i < 5; i++) {
        g.add(box(0.039, 0.022, 0.004, 0, 0.039, 0.005 + i * 0.009, m.metalBlack));
      }
      // Curved trigger + hammer + magazine baseplate
      g.add(box(0.007, 0.022, 0.008, 0, -0.012, -0.046, m.metalSilver, 0.25));
      g.add(cyl(0.008, 0.008, 0.012, 8, 0, 0.034, 0.058, m.metalDark, 0, 0, Math.PI / 2));
      g.add(box(0.034, 0.012, 0.054, 0, -0.114, 0.028, m.metalBlack));
      // Iron sights (rear notch + glowing front dot)
      g.add(box(0.010, 0.012, 0.014, -0.010, 0.062, 0.036, m.metalBlack));
      g.add(box(0.010, 0.012, 0.014, 0.010, 0.062, 0.036, m.metalBlack));
      g.add(box(0.007, 0.013, 0.014, 0, 0.063, -0.172, m.metalBlack));
      g.add(box(0.004, 0.005, 0.004, 0, 0.064, -0.165, m.sightDot));
      this.models.set('p9_taktik', g);
    }

    // =========================================================================
    // 2. WÜSTENADLER (Heavy Chrome .50 Handcannon)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeRightHand(0.004, -0.058, 0.022, 0.040));
      g.add(makePistolSupportHand(0.004, -0.058, 0.022, 0.040));

      // Heavy chamfered brushed-steel barrel & upper frame
      g.add(
        skin(
          sideExtrude(
            [
              [0.060, 0.024],
              [-0.245, 0.024],
              [-0.255, 0.064],
              [-0.240, 0.072],
              [0.048, 0.072],
              [0.060, 0.058],
            ],
            0.042,
            0.005,
            m.metalSilver
          ),
          'primary'
        )
      );
      // Iconic tapered top Picatinny rail rib
      g.add(skin(box(0.028, 0.012, 0.26, 0, 0.078, -0.105, m.metalDark), 'secondary'));
      // Lower dust cover & heavy trigger guard
      g.add(
        skin(
          sideExtrude(
            [
              [0.056, 0.026],
              [-0.235, 0.026],
              [-0.220, 0.000],
              [-0.095, -0.002],
              [-0.088, -0.040],
              [-0.032, -0.040],
              [-0.012, -0.006],
              [0.056, 0.004],
            ],
            0.036,
            0.003,
            m.metalSilver
          ),
          'primary'
        )
      );
      // Heavy rubberized contoured grip
      g.add(
        skin(
          sideExtrude(
            [
              [-0.006, 0.004],
              [0.054, 0.012],
              [0.068, -0.118],
              [0.004, -0.124],
            ],
            0.040,
            0.004,
            m.polymer
          ),
          'secondary'
        )
      );
      // Big bore cylindrical muzzle & recessed barrel
      g.add(cyl(0.015, 0.015, 0.03, 10, 0, 0.048, -0.256, m.metalDark));
      g.add(cyl(0.011, 0.011, 0.014, 10, 0, 0.048, -0.266, m.metalBlack));
      // Slide serrations & hammer & trigger
      for (let i = 0; i < 6; i++) {
        g.add(box(0.048, 0.028, 0.004, 0, 0.048, -0.005 + i * 0.009, m.metalBlack));
      }
      g.add(box(0.008, 0.026, 0.010, 0, -0.014, -0.052, m.metalBlack, 0.25));
      g.add(cyl(0.010, 0.010, 0.014, 8, 0, 0.045, 0.066, m.metalDark, 0, 0, Math.PI / 2));
      // Prominent iron sights
      g.add(box(0.012, 0.014, 0.016, -0.012, 0.086, 0.038, m.metalBlack));
      g.add(box(0.012, 0.014, 0.016, 0.012, 0.086, 0.038, m.metalBlack));
      g.add(box(0.008, 0.018, 0.018, 0, 0.088, -0.236, m.metalBlack));
      g.add(box(0.004, 0.006, 0.004, 0, 0.090, -0.227, m.sightDot));
      this.models.set('wuestenadler', g);
    }

    // =========================================================================
    // 3. MP-KOMPAKT (Classic MP5-style Tactical SMG)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeRightHand(0.004, -0.056, 0.024, 0.036));
      g.add(makeLeftSupportHand(0.0, 0.018, -0.275, 0.028));

      // Rounded tubular steel upper receiver + cocking tube on top
      g.add(skin(cyl(0.024, 0.024, 0.34, 12, 0, 0.034, -0.12, m.metalDark), 'primary'));
      g.add(skin(cyl(0.014, 0.014, 0.24, 10, 0, 0.058, -0.22, m.metalBlack), 'secondary'));
      // Charging handle on left side of cocking tube
      g.add(cyl(0.007, 0.007, 0.034, 8, -0.024, 0.058, -0.28, m.polymer, 0, 0, Math.PI / 2));
      // Contoured polymer lower trigger housing & angled grip
      g.add(
        skin(
          sideExtrude(
            [
              [0.048, 0.024],
              [-0.145, 0.024],
              [-0.145, -0.016],
              [-0.082, -0.018],
              [-0.072, -0.044],
              [-0.022, -0.044],
              [-0.006, -0.016],
              [0.012, -0.115],
              [0.055, -0.108],
              [0.046, -0.012],
            ],
            0.036,
            0.003,
            m.polymer
          ),
          'secondary'
        )
      );
      // Curved 30-round SMG magazine
      g.add(
        skin(
          sideExtrude(
            [
              [-0.130, 0.010],
              [-0.168, 0.010],
              [-0.184, -0.075],
              [-0.212, -0.158],
              [-0.178, -0.168],
              [-0.148, -0.080],
            ],
            0.024,
            0.0025,
            m.metalBlack
          ),
          'secondary'
        )
      );
      // Ribbed curved polymer tropical handguard
      g.add(skin(cyl(0.026, 0.029, 0.175, 10, 0, 0.018, -0.275, m.polymer), 'primary'));
      // Cylindrical barrel + 3-lug flash hider
      g.add(cyl(0.010, 0.010, 0.14, 10, 0, 0.032, -0.41, m.metalDark));
      g.add(cyl(0.014, 0.013, 0.045, 8, 0, 0.032, -0.48, m.metalBlack));
      // Hooded circular front sight & rotary drum rear sight
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0032, 6, 12), m.metalBlack));
      const fSight = g.children[g.children.length - 1] as THREE.Mesh;
      fSight.position.set(0, 0.074, -0.355);
      tag(fSight);
      g.add(box(0.003, 0.014, 0.004, 0, 0.070, -0.355, m.sightDot));
      g.add(cyl(0.014, 0.014, 0.016, 10, 0, 0.068, -0.005, m.metalBlack, 0, 0, 0));
      // Retractable stock rails & buttpad
      g.add(cyl(0.006, 0.006, 0.18, 8, -0.024, 0.028, 0.12, m.metalDark));
      g.add(cyl(0.006, 0.006, 0.18, 8, 0.024, 0.028, 0.12, m.metalDark));
      g.add(skin(box(0.048, 0.095, 0.024, 0, 0.012, 0.21, m.polymer), 'secondary'));
      this.models.set('mp_kompakt', g);
    }

    // =========================================================================
    // 4. AK-74M (Classic Stamped Steel + Laminated Wood + Curved Banana Mag)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeRightHand(0.004, -0.056, 0.028, 0.032));
      g.add(makeLeftSupportHand(0.0, 0.010, -0.325, 0.026));

      // Stamped steel receiver + arched ribbed dust cover
      g.add(skin(box(0.044, 0.064, 0.275, 0, 0.014, -0.105, m.metalDark), 'primary'));
      g.add(skin(cyl(0.021, 0.021, 0.265, 10, 0, 0.046, -0.102, m.metalBlack), 'secondary'));
      // Charging handle on right side
      g.add(cyl(0.006, 0.006, 0.032, 8, 0.032, 0.038, -0.125, m.metalSilver, 0, 0, Math.PI / 2));
      // Classic angled laminated wood buttstock + rubber buttpad
      g.add(
        skin(
          sideExtrude(
            [
              [0.032, 0.038],
              [0.245, 0.016],
              [0.252, -0.088],
              [0.032, -0.016],
            ],
            0.036,
            0.005,
            m.wood
          ),
          'primary'
        )
      );
      g.add(box(0.042, 0.108, 0.018, 0, -0.036, 0.256, m.metalBlack, -0.06));
      // Ergonomic bakelite/wood pistol grip + trigger guard
      g.add(
        skin(
          sideExtrude(
            [
              [0.002, -0.012],
              [0.044, -0.012],
              [0.062, -0.114],
              [0.018, -0.118],
            ],
            0.030,
            0.004,
            m.wood
          ),
          'secondary'
        )
      );
      g.add(box(0.016, 0.006, 0.058, 0, -0.038, -0.038, m.metalBlack));
      g.add(box(0.007, 0.022, 0.008, 0, -0.022, -0.032, m.metalSilver, 0.22));
      // Iconic curved 30-round AK banana magazine
      g.add(
        skin(
          sideExtrude(
            [
              [-0.145, -0.008],
              [-0.198, -0.008],
              [-0.214, -0.082],
              [-0.248, -0.168],
              [-0.200, -0.184],
              [-0.164, -0.092],
            ],
            0.028,
            0.0035,
            m.wood
          ),
          'primary'
        )
      );
      // Contoured lower & upper wooden handguard
      g.add(skin(cyl(0.024, 0.026, 0.195, 10, 0, 0.010, -0.335, m.wood), 'primary'));
      g.add(skin(cyl(0.017, 0.018, 0.165, 10, 0, 0.042, -0.325, m.wood), 'primary'));
      // Gas block + gas tube + long cylindrical barrel + slanted AK muzzle brake
      g.add(cyl(0.011, 0.010, 0.34, 10, 0, 0.022, -0.56, m.metalDark));
      g.add(cyl(0.0085, 0.0085, 0.13, 8, 0, 0.046, -0.46, m.metalBlack));
      g.add(box(0.022, 0.042, 0.032, 0, 0.034, -0.525, m.metalBlack));
      g.add(cyl(0.014, 0.014, 0.052, 10, 0, 0.022, -0.735, m.metalBlack));
      // Tangent rear sight + hooded front sight post
      g.add(box(0.022, 0.016, 0.044, 0, 0.064, -0.235, m.metalBlack));
      g.add(
        sideExtrude(
          [
            [-0.665, 0.022],
            [-0.702, 0.022],
            [-0.692, 0.072],
            [-0.674, 0.072],
          ],
          0.014,
          0.0015,
          m.metalBlack
        )
      );
      g.add(box(0.003, 0.014, 0.004, 0, 0.064, -0.684, m.sightDot));
      this.models.set('ak_74m', g);
    }

    // =========================================================================
    // 5. M4-KARABINER (Tactical Carbine with A2 Carry Handle & Quad-Rail)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeRightHand(0.004, -0.056, 0.025, 0.032));
      g.add(makeLeftSupportHand(0.0, 0.028, -0.345, 0.029));

      // Upper & lower receiver + flared magwell
      g.add(skin(box(0.046, 0.068, 0.255, 0, 0.018, -0.105, m.metalDark), 'primary'));
      g.add(skin(cyl(0.022, 0.022, 0.245, 10, 0, 0.048, -0.105, m.metalDark), 'primary'));
      // Shell deflector & forward assist on right side
      g.add(cyl(0.008, 0.008, 0.032, 8, 0.026, 0.038, -0.035, m.metalBlack, Math.PI * 0.44, 0, -0.35));
      // Iconic arched A2 Carry Handle (extruded arch!)
      g.add(
        skin(
          sideExtrude(
            [
              [0.008, 0.056],
              [-0.195, 0.056],
              [-0.185, 0.098],
              [0.002, 0.098],
            ],
            0.024,
            0.0025,
            m.metalBlack
          ),
          'secondary'
        )
      );
      // Hollow cutout impression via lighter side channel
      g.add(box(0.027, 0.018, 0.125, 0, 0.074, -0.092, m.metalDark));
      // Buffer tube + collapsible crane stock
      g.add(cyl(0.017, 0.017, 0.20, 10, 0, 0.030, 0.115, m.metalDark));
      g.add(
        skin(
          sideExtrude(
            [
              [0.085, 0.046],
              [0.238, 0.046],
              [0.242, -0.072],
              [0.195, -0.072],
              [0.095, -0.012],
            ],
            0.042,
            0.004,
            m.polymer
          ),
          'primary'
        )
      );
      // Pistol grip + trigger guard
      g.add(
        skin(
          sideExtrude(
            [
              [0.000, -0.012],
              [0.040, -0.012],
              [0.056, -0.114],
              [0.014, -0.118],
            ],
            0.030,
            0.004,
            m.polymer
          ),
          'secondary'
        )
      );
      g.add(box(0.016, 0.006, 0.056, 0, -0.038, -0.036, m.metalBlack));
      // STANAG 30-round magazine (subtle forward curve)
      g.add(
        skin(
          sideExtrude(
            [
              [-0.140, -0.010],
              [-0.192, -0.010],
              [-0.202, -0.085],
              [-0.218, -0.158],
              [-0.168, -0.164],
              [-0.150, -0.088],
            ],
            0.026,
            0.003,
            m.metalBlack
          ),
          'secondary'
        )
      );
      // Delta ring + ribbed cylindrical quad-rail handguard
      g.add(cyl(0.026, 0.029, 0.032, 10, 0, 0.028, -0.238, m.metalBlack));
      g.add(skin(cyl(0.027, 0.027, 0.215, 12, 0, 0.028, -0.358, m.polymer), 'primary'));
      for (let i = 0; i < 6; i++) {
        g.add(cyl(0.0295, 0.0295, 0.010, 10, 0, 0.028, -0.275 - i * 0.030, m.metalBlack));
      }
      // Cylindrical barrel + triangular A-frame front sight + birdcage flash hider
      g.add(cyl(0.011, 0.011, 0.28, 10, 0, 0.028, -0.585, m.metalDark));
      g.add(
        sideExtrude(
          [
            [-0.482, 0.024],
            [-0.532, 0.024],
            [-0.514, 0.092],
            [-0.496, 0.092],
          ],
          0.014,
          0.0015,
          m.metalBlack
        )
      );
      g.add(box(0.003, 0.014, 0.004, 0, 0.086, -0.506, m.sightDot));
      g.add(cyl(0.0145, 0.0135, 0.056, 10, 0, 0.028, -0.735, m.metalBlack));
      this.models.set('m4_karabiner', g);
    }

    // =========================================================================
    // 6. PRÄZISIONSGEWEHR (Olive Tactical Bolt-Action Sniper)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeRightHand(0.004, -0.056, 0.025, 0.044));
      g.add(makeLeftSupportHand(0.0, 0.004, -0.32, 0.028));

      // Contoured olive-green tactical sniper chassis & thumbhole stock
      g.add(
        skin(
          sideExtrude(
            [
              [0.240, 0.034],
              [-0.440, 0.034],
              [-0.448, -0.018],
              [-0.085, -0.022],
              [-0.020, -0.022],
              [0.012, -0.105],
              [0.056, -0.102],
              [0.068, -0.026],
              [0.165, -0.068],
              [0.242, -0.072],
            ],
            0.048,
            0.005,
            m.green
          ),
          'primary'
        )
      );
      // Rubber buttpad & adjustable cheek riser
      g.add(box(0.052, 0.112, 0.020, 0, -0.018, 0.250, m.metalBlack));
      g.add(cap(0.020, 0.095, 0, 0.048, 0.145, m.polymer, Math.PI / 2));
      // Cylindrical steel receiver & bolt handle
      g.add(skin(cyl(0.022, 0.022, 0.25, 12, 0, 0.048, -0.12, m.metalDark), 'secondary'));
      g.add(cyl(0.006, 0.006, 0.042, 8, 0.032, 0.048, -0.04, m.metalSilver, 0, 0, Math.PI / 2));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), m.metalBlack));
      const pKnob = g.children[g.children.length - 1] as THREE.Mesh;
      pKnob.position.set(0.054, 0.042, -0.04);
      tag(pKnob);
      // Detachable sniper mag
      g.add(box(0.034, 0.078, 0.088, 0, -0.048, -0.16, m.metalBlack));
      // Heavy free-floating cylindrical barrel + ported muzzle brake
      g.add(cyl(0.014, 0.016, 0.46, 12, 0, 0.046, -0.58, m.metalDark));
      g.add(box(0.034, 0.032, 0.075, 0, 0.046, -0.82, m.metalBlack));
      // Twin cylindrical scope rings + multi-stage telescopic optic
      g.add(cyl(0.024, 0.024, 0.018, 12, 0, 0.106, -0.06, m.metalSilver));
      g.add(cyl(0.024, 0.024, 0.018, 12, 0, 0.106, -0.20, m.metalSilver));
      g.add(box(0.022, 0.036, 0.018, 0, 0.078, -0.06, m.metalBlack));
      g.add(box(0.022, 0.036, 0.018, 0, 0.078, -0.20, m.metalBlack));
      g.add(skin(cyl(0.019, 0.019, 0.25, 14, 0, 0.106, -0.13, m.polymer), 'secondary'));
      g.add(cyl(0.026, 0.019, 0.075, 14, 0, 0.106, -0.285, m.metalBlack)); // Objective bell
      g.add(cyl(0.024, 0.019, 0.065, 14, 0, 0.106, 0.015, m.metalBlack)); // Ocular bell
      g.add(cyl(0.018, 0.018, 0.008, 12, 0, 0.106, 0.048, m.scopeLens)); // Green lens
      // Elevation & windage turrets
      g.add(cyl(0.009, 0.009, 0.018, 8, 0, 0.130, -0.13, m.metalDark, 0, 0, 0));
      g.add(cyl(0.009, 0.009, 0.018, 8, 0.024, 0.106, -0.13, m.metalDark, 0, 0, Math.PI / 2));
      this.models.set('praezisionsgewehr', g);
    }

    // =========================================================================
    // 6b. FALKE-70 (Signature Walnut/Olive Bolt-Action Sniper + Animated Bolt)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeRightHand(0.004, -0.056, 0.025, 0.044));
      g.add(makeLeftSupportHand(0.0, 0.004, -0.34, 0.028));

      // Matte olive tactical forend chassis
      g.add(
        skin(
          sideExtrude(
            [
              [0.055, 0.034],
              [-0.460, 0.034],
              [-0.468, -0.016],
              [-0.060, -0.022],
              [0.055, -0.022],
            ],
            0.050,
            0.005,
            m.oliveDark
          ),
          'primary'
        )
      );
      // Contoured walnut ergonomic buttstock + grip + rubber buttpad + cheek rest
      g.add(
        skin(
          sideExtrude(
            [
              [0.012, 0.032],
              [0.248, 0.032],
              [0.252, -0.082],
              [0.165, -0.072],
              [0.068, -0.024],
              [0.054, -0.112],
              [0.008, -0.114],
              [-0.016, -0.016],
            ],
            0.046,
            0.005,
            m.walnut
          ),
          'primary'
        )
      );
      g.add(box(0.052, 0.118, 0.020, 0, -0.025, 0.258, m.metalBlack));
      g.add(cap(0.021, 0.10, 0, 0.046, 0.148, m.polymer, Math.PI / 2));

      // Steel cylindrical upper receiver & ejection port
      g.add(skin(cyl(0.024, 0.024, 0.27, 12, 0, 0.050, -0.125, m.metalDark), 'secondary'));
      g.add(box(0.012, 0.018, 0.072, 0.020, 0.054, -0.12, m.metalSilver));
      // Detachable 10-round mag + trigger guard
      g.add(box(0.036, 0.098, 0.086, 0, -0.062, -0.165, m.polymer));
      g.add(box(0.016, 0.006, 0.058, 0, -0.042, -0.042, m.metalBlack));
      // Heavy fluted free-floating cylindrical barrel + slotted radial muzzle brake
      g.add(cyl(0.013, 0.0165, 0.48, 12, 0, 0.048, -0.61, m.metalDark));
      g.add(cyl(0.020, 0.018, 0.082, 10, 0, 0.048, -0.855, m.metalSilver));
      g.add(box(0.044, 0.010, 0.014, 0, 0.048, -0.84, m.metalBlack));
      g.add(box(0.044, 0.010, 0.014, 0, 0.048, -0.87, m.metalBlack));
      // Folded cylindrical bipod legs under forend
      g.add(cyl(0.0085, 0.0085, 0.21, 8, -0.032, -0.028, -0.46, m.metalSilver));
      g.add(cyl(0.0085, 0.0085, 0.21, 8, 0.032, -0.028, -0.46, m.metalSilver));
      g.add(cyl(0.012, 0.012, 0.020, 8, -0.032, -0.028, -0.565, m.polymer));
      g.add(cyl(0.012, 0.012, 0.020, 8, 0.032, -0.028, -0.565, m.polymer));

      // Twin machined scope rings + large high-magnification cylindrical sniper optic
      g.add(cyl(0.025, 0.025, 0.020, 12, 0, 0.114, -0.06, m.metalSilver));
      g.add(cyl(0.025, 0.025, 0.020, 12, 0, 0.114, -0.22, m.metalSilver));
      g.add(box(0.024, 0.040, 0.020, 0, 0.084, -0.06, m.metalBlack));
      g.add(box(0.024, 0.040, 0.020, 0, 0.084, -0.22, m.metalBlack));
      g.add(skin(cyl(0.020, 0.020, 0.27, 14, 0, 0.114, -0.14, m.polymer), 'secondary'));
      g.add(cyl(0.029, 0.020, 0.088, 14, 0, 0.114, -0.31, m.metalDark)); // Objective bell + sunshade
      g.add(cyl(0.026, 0.020, 0.068, 14, 0, 0.114, 0.018, m.metalDark)); // Ocular bell
      g.add(cyl(0.020, 0.020, 0.008, 14, 0, 0.114, 0.052, m.scopeLens)); // Retro green lens glow
      // Elevation & windage adjustment turrets
      g.add(cyl(0.010, 0.010, 0.020, 10, 0, 0.140, -0.14, m.metalSilver, 0, 0, 0));
      g.add(cyl(0.010, 0.010, 0.020, 10, 0.026, 0.114, -0.14, m.metalSilver, 0, 0, Math.PI / 2));

      // Animated bolt handle on right side of receiver (preserves exact falkeBoltPivot animation!)
      const boltPivot = new THREE.Group();
      boltPivot.position.set(0.026, 0.052, -0.06);
      boltPivot.add(cyl(0.0065, 0.0065, 0.044, 8, 0.022, 0, 0, m.metalSilver, 0, 0, Math.PI / 2));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), m.metalBlack);
      knob.position.set(0.046, -0.008, 0);
      tag(knob);
      boltPivot.add(knob);
      g.add(boltPivot);
      this.falkeBoltPivot = boltPivot;
      this.models.set('falke_70', g);
    }

    // =========================================================================
    // 7. KAMPFMESSER (Contoured Bowie / Tactical Combat Knife)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeKnifeHand(hm));
      // Contoured ribbed rubberized handle + steel pommel cap
      g.add(skin(cyl(0.016, 0.018, 0.115, 10, 0, -0.012, 0.008, m.polymer), 'secondary'));
      for (let i = 0; i < 4; i++) {
        g.add(cyl(0.0185, 0.0185, 0.008, 10, 0, -0.012, -0.028 + i * 0.022, m.metalBlack));
      }
      g.add(cyl(0.019, 0.016, 0.018, 10, 0, -0.012, 0.072, m.metalDark));
      // Angled steel crossguard
      g.add(box(0.024, 0.068, 0.012, 0, -0.006, -0.052, m.metalDark, 0.12));
      // Extruded clip-point Bowie combat blade (tapered tip + bevel)
      g.add(
        skin(
          sideExtrude(
            [
              [-0.056, 0.016],
              [-0.225, 0.016],
              [-0.285, -0.004],
              [-0.228, -0.026],
              [-0.056, -0.024],
            ],
            0.005,
            0.002,
            m.metalSilver
          ),
          'primary'
        )
      );
      // Darker fuller groove along blade spine
      g.add(box(0.009, 0.008, 0.125, 0, 0.006, -0.135, m.metalDark));
      this.models.set('kampfmesser', g);
    }

    // =========================================================================
    // 8. HE-GRANATE (Lathed Fragmentation Body + Fuse + Spoon Lever + Pull Ring)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeGrenadeHand(hm, 0.044, 0.012, -0.042));

      // Segmented ovoid frag body via LatheGeometry
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const a = t * Math.PI;
        const rib = 1.0 + Math.sin(t * Math.PI * 8) * 0.055;
        const r = Math.max(0.004, Math.sin(a) * 0.044 * rib);
        const y = -Math.cos(a) * 0.058;
        pts.push(new THREE.Vector2(r, y));
      }
      const fragBody = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), m.green);
      fragBody.position.set(0, 0.012, -0.042);
      g.add(tag(fragBody));

      // Yellow fragmentation band around equator
      g.add(cyl(0.0445, 0.0445, 0.010, 14, 0, 0.028, -0.042, m.wireYellow, 0, 0, 0));
      // Top fuse collar & striker assembly
      g.add(cyl(0.016, 0.019, 0.026, 10, 0, 0.074, -0.042, m.metalSilver, 0, 0, 0));
      g.add(box(0.028, 0.016, 0.024, 0.008, 0.088, -0.042, m.metalDark));
      // Curved safety spoon lever along right side
      g.add(
        tube(
          [
            [0.018, 0.090, -0.042],
            [0.048, 0.072, -0.042],
            [0.056, 0.020, -0.042],
            [0.048, -0.028, -0.042],
          ],
          0.0055,
          m.metalDark,
          10
        )
      );
      // Metallic pull-pin ring on left
      const pinRing = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0028, 6, 12), m.metalSilver);
      pinRing.position.set(-0.026, 0.082, -0.042);
      pinRing.rotation.set(0.2, 0.5, 0);
      g.add(tag(pinRing));
      this.models.set('he_granate', g);
    }

    // =========================================================================
    // 8b. RAUCHGRANATE (Retro-style Cylindrical M18 Tactical Smoke Canister)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeGrenadeHand(hm, 0.036, 0.016, -0.044));

      // Cylindrical steel canister body with beveled top & bottom caps
      g.add(cyl(0.036, 0.036, 0.132, 14, 0, 0.016, -0.044, m.smokeCanister, 0, 0, 0));
      g.add(cyl(0.034, 0.037, 0.010, 14, 0, 0.084, -0.044, m.metalDark, 0, 0, 0));
      g.add(cyl(0.037, 0.034, 0.010, 14, 0, -0.052, -0.044, m.metalDark, 0, 0, 0));

      // Signature green tactical identification band + pale stencil stripe
      g.add(cyl(0.0368, 0.0368, 0.028, 14, 0, 0.044, -0.044, m.smokeBand, 0, 0, 0));
      g.add(cyl(0.0366, 0.0366, 0.010, 14, 0, 0.014, -0.044, m.smokeLabel, 0, 0, 0));

      // Top emission vent ports (4 dark vents on canister lid)
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.4;
        g.add(
          cyl(
            0.0055,
            0.0055,
            0.006,
            6,
            Math.cos(ang) * 0.022,
            0.090,
            -0.044 + Math.sin(ang) * 0.022,
            m.metalBlack,
            0,
            0,
            0
          )
        );
      }

      // Top fuse collar & striker assembly
      g.add(cyl(0.014, 0.016, 0.024, 10, 0, 0.100, -0.044, m.metalSilver, 0, 0, 0));
      g.add(box(0.026, 0.014, 0.022, 0.007, 0.114, -0.044, m.metalDark));

      // Curved safety spoon lever along right side of canister
      g.add(
        tube(
          [
            [0.016, 0.116, -0.044],
            [0.044, 0.098, -0.044],
            [0.048, 0.036, -0.044],
            [0.044, -0.020, -0.044],
          ],
          0.005,
          m.metalDark,
          10
        )
      );

      // Metallic pull-pin ring on left side
      const smokePinRing = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0028, 6, 12), m.metalSilver);
      smokePinRing.position.set(-0.024, 0.106, -0.044);
      smokePinRing.rotation.set(0.18, 0.52, 0);
      g.add(tag(smokePinRing));

      this.models.set('rauch_granate', g);
    }

    // =========================================================================
    // 9. C4-SPRENGSATZ (Dual Clay Bricks + Tape + Keypad/LCD + Coiled Wires)
    // =========================================================================
    {
      const g = new THREE.Group();
      g.add(makeC4Hands(hm));

      // Dual sculpted clay explosive blocks
      g.add(cap(0.036, 0.075, -0.075, -0.002, -0.085, m.tan, 0, 0, Math.PI / 2));
      g.add(cap(0.036, 0.075, -0.015, -0.002, -0.085, m.tan, 0, 0, Math.PI / 2));
      // Black wrapping tape straps
      g.add(box(0.024, 0.082, 0.078, -0.095, -0.002, -0.085, m.metalBlack));
      g.add(box(0.024, 0.082, 0.078, 0.005, -0.002, -0.085, m.metalBlack));
      // Timer circuit module + backlit green LCD + keypad buttons + blinking LED dome
      g.add(box(0.078, 0.094, 0.022, -0.045, 0.006, -0.122, m.polymer));
      g.add(box(0.056, 0.024, 0.006, -0.045, 0.032, -0.132, m.lcdGreen));
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          g.add(box(0.012, 0.011, 0.006, -0.063 + c * 0.018, 0.006 - r * 0.016, -0.132, m.metalDark));
        }
      }
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), m.redLed);
      led.position.set(-0.012, 0.042, -0.132);
      g.add(tag(led));
      // Brass blasting cap + curved red & yellow detonator wires
      g.add(cyl(0.008, 0.008, 0.038, 8, 0.024, 0.044, -0.088, m.brass, 0.4, 0, 0.3));
      g.add(
        tube(
          [
            [-0.010, 0.036, -0.118],
            [0.018, 0.064, -0.112],
            [0.026, 0.056, -0.092],
          ],
          0.0038,
          m.wireRed,
          10
        )
      );
      g.add(
        tube(
          [
            [-0.082, 0.036, -0.118],
            [-0.106, 0.062, -0.104],
            [-0.096, 0.044, -0.080],
          ],
          0.0038,
          m.wireYellow,
          10
        )
      );
      this.models.set('c4_sprengsatz', g);
    }

    for (const [id, grp] of this.models.entries()) {
      grp.visible = id === this.currentId;
      this.root.add(grp);
    }

    // Crisp retro muzzle flash quad
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this.muzzleFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), flashMat);
    this.muzzleFlash.position.set(0, 0.04, -0.58);
    this.muzzleFlash.visible = false;
    this.muzzleFlash.renderOrder = 30;
    this.root.add(this.muzzleFlash);

    this.root.position.set(0.24, -0.22, -0.44);
  }

  public setTeam(team: Team): void {
    this.handMats.setTeam(team);
  }

  public getSkinLibrary(): SkinMaterialLibrary {
    return this.skinLib;
  }

  public setWeaponSkin(weaponId: WeaponId, skinId: SkinId): void {
    const grp = this.models.get(weaponId);
    if (!grp) return;
    applySkinToWeaponGroup(grp, skinId, this.skinLib);
  }

  public applySkinLoadout(loadout: WeaponSkinLoadout): void {
    for (const [wid, skinId] of Object.entries(loadout) as Array<[CustomizableWeaponId, SkinId]>) {
      this.setWeaponSkin(wid, skinId);
    }
  }

  /**
   * Builds a centered, hand-free clone of a weapon model for the 3D inventory turntable preview.
   */
  public createPreviewWeaponModel(id: CustomizableWeaponId): THREE.Group {
    const src = this.models.get(id);
    const pivot = new THREE.Group();
    if (!src) return pivot;

    const inner = new THREE.Group();
    for (const child of src.children) {
      if (child.userData.isHand) continue;
      const cloned = child.clone(true);
      // Preserve defaultMaterial references across nested meshes
      const srcMeshes: THREE.Mesh[] = [];
      const dstMeshes: THREE.Mesh[] = [];
      child.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) srcMeshes.push(o as THREE.Mesh);
      });
      cloned.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) dstMeshes.push(o as THREE.Mesh);
      });
      for (let i = 0; i < Math.min(srcMeshes.length, dstMeshes.length); i++) {
        dstMeshes[i].renderOrder = 0;
        if (srcMeshes[i].userData.skinZone) {
          dstMeshes[i].userData.skinZone = srcMeshes[i].userData.skinZone;
          dstMeshes[i].userData.defaultMaterial = srcMeshes[i].userData.defaultMaterial;
        }
      }
      inner.add(cloned);
    }

    // Center & normalize scale so pistols, knives, and long snipers all frame crisply
    const box = new THREE.Box3().setFromObject(inner);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    inner.position.sub(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.1);
    const targetSpan = id === 'kampfmesser' ? 0.72 : id === 'p9_taktik' || id === 'wuestenadler' ? 0.74 : 0.96;
    const scale = targetSpan / maxDim;
    inner.scale.setScalar(scale);

    // Orient sideways (+X = muzzle right, +Z = viewer) for classic armory side-profile inspection
    inner.rotation.y = Math.PI * 0.5;
    pivot.add(inner);
    return pivot;
  }

  public setWeapon(id: WeaponId): void {
    this.currentId = id;
    this.boltAnim = 0;
    for (const [k, grp] of this.models.entries()) {
      grp.visible = k === id;
    }
    const muzzleZ =
      id === 'falke_70'
        ? -0.92
        : id === 'praezisionsgewehr'
          ? -0.86
          : id === 'ak_74m' || id === 'm4_karabiner'
            ? -0.78
            : id === 'mp_kompakt'
              ? -0.54
              : id === 'wuestenadler'
                ? -0.32
                : -0.28;
    const muzzleY = id === 'falke_70' || id === 'praezisionsgewehr' || id === 'wuestenadler' ? 0.048 : 0.032;
    this.muzzleFlash.position.set(0, muzzleY, muzzleZ);
  }

  public triggerFire(isMelee = false): void {
    if (isMelee) {
      this.slashAnim = 1.0;
    } else {
      this.recoilKick = 1.0;
      this.muzzleTimer = 0.055;
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    }
  }

  public triggerThrow(): void {
    this.throwAnim = 1.0;
  }

  public triggerBoltCycle(): void {
    this.boltAnim = 1.0;
  }

  public triggerLand(impactStrength: number): void {
    this.landOffset = Math.min(0.055, this.landOffset + impactStrength * 0.038);
  }

  public update(
    dt: number,
    moveSpeed: number,
    onGround: boolean,
    reloadProgress: number,
    scoped: boolean,
    opts?: {
      lookDeltaX?: number;
      lookDeltaY?: number;
      strafeSpeed?: number;
      velY?: number;
      crouching?: boolean;
    }
  ): void {
    this.root.visible = !scoped;

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.muzzleFlash.visible = false;
    }

    this.recoilKick = Math.max(0, this.recoilKick - dt * 9.5);
    this.slashAnim = Math.max(0, this.slashAnim - dt * 5.0);
    this.throwAnim = Math.max(0, this.throwAnim - dt * 4.2);
    this.boltAnim = Math.max(0, this.boltAnim - dt * 1.9);
    this.reloadRatio = reloadProgress;

    // Animate Falke-70 bolt handle (lift -> pull back -> push forward -> lock)
    let boltTiltZ = 0;
    let boltTiltX = 0;
    if (this.falkeBoltPivot) {
      if (this.boltAnim > 0) {
        const p = 1 - this.boltAnim; // 0..1
        const lift = Math.sin(Math.min(1, p * 2.2) * Math.PI * 0.5) * (p > 0.78 ? (1 - p) / 0.22 : 1);
        const pull = p > 0.18 && p < 0.82 ? Math.sin(((p - 0.18) / 0.64) * Math.PI) : 0;
        this.falkeBoltPivot.rotation.z = lift * 0.95;
        this.falkeBoltPivot.position.z = -0.06 + pull * 0.085;
        boltTiltZ = Math.sin(p * Math.PI) * 0.18;
        boltTiltX = Math.sin(p * Math.PI) * 0.09;
      } else {
        this.falkeBoltPivot.rotation.z = 0;
        this.falkeBoltPivot.position.z = -0.06;
      }
    }

    // Smooth mouse-look weapon inertia sway
    const lx = THREE.MathUtils.clamp(-(opts?.lookDeltaX ?? 0) * 0.00055, -0.032, 0.032);
    const ly = THREE.MathUtils.clamp((opts?.lookDeltaY ?? 0) * 0.00045, -0.025, 0.025);
    const damp = Math.min(1, dt * 11);
    this.swayX += (lx - this.swayX) * damp;
    this.swayY += (ly - this.swayY) * damp;

    // Strafe roll & landing thump recovery
    const targetTilt = THREE.MathUtils.clamp(-(opts?.strafeSpeed ?? 0) * 0.009, -0.055, 0.055);
    this.strafeTilt += (targetTilt - this.strafeTilt) * Math.min(1, dt * 10);
    this.landOffset += (0 - this.landOffset) * Math.min(1, dt * 13);

    const targetCrouch = opts?.crouching ? 1 : 0;
    this.crouchBlend += (targetCrouch - this.crouchBlend) * Math.min(1, dt * 10);

    // Airborne vertical lag
    const airLagY = !onGround ? THREE.MathUtils.clamp(-(opts?.velY ?? 0) * 0.0045, -0.028, 0.032) : 0;

    if (onGround && moveSpeed > 0.35) {
      this.bobPhase += dt * (4.8 + moveSpeed * 0.92);
    } else {
      this.bobPhase += dt * 1.4;
    }

    const bobAmp = onGround ? Math.min(1, moveSpeed / 6.2) : 0.08;
    const bobX = Math.cos(this.bobPhase) * 0.013 * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * 0.015 * bobAmp;
    const idleBreathY = Math.sin(this.bobPhase * 0.7) * 0.0025 * (1 - bobAmp);

    const reloadDip = this.reloadRatio > 0 ? Math.sin(this.reloadRatio * Math.PI) * 0.18 : 0;
    const slashX = this.slashAnim > 0 ? -Math.sin(this.slashAnim * Math.PI) * 0.22 : 0;
    const slashZ = this.slashAnim > 0 ? -Math.sin(this.slashAnim * Math.PI) * 0.16 : 0;
    const throwArc = this.throwAnim > 0 ? Math.sin(this.throwAnim * Math.PI) : 0;
    const throwY = -throwArc * 0.12;
    const throwZ = -throwArc * 0.14;

    this.root.position.set(
      0.24 + bobX + slashX + this.swayX - this.crouchBlend * 0.018,
      -0.22 - bobY - reloadDip - this.landOffset + airLagY + this.swayY + idleBreathY - this.crouchBlend * 0.012 + throwY,
      -0.44 + this.recoilKick * 0.075 + slashZ + throwZ
    );
    this.root.rotation.set(
      this.recoilKick * 0.14 - reloadDip * 1.2 + this.swayY * 1.5 - this.landOffset * 0.9 + boltTiltX - throwArc * 0.55,
      this.slashAnim * 0.65 - this.swayX * 1.8,
      -bobX * 1.4 + this.strafeTilt + this.crouchBlend * 0.06 + boltTiltZ
    );
  }
}
