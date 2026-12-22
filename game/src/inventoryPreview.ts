import * as THREE from 'three';
import type { CustomizableWeaponId, SkinId } from './types';
import { applySkinToWeaponGroup, CUSTOMIZABLE_WEAPONS, type SkinMaterialLibrary } from './skins';
import type { WeaponViewmodel } from './viewmodel';

export class InventoryWeaponPreview {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.1, 20);
  private models = new Map<CustomizableWeaponId, THREE.Group>();
  private turntable = new THREE.Group();
  private skinLib: SkinMaterialLibrary;
  private activeWeapon: CustomizableWeaponId = 'ak_74m';
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  private yaw = -0.35;
  private pitch = 0.14;
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private autoRotatePause = 0;

  constructor(viewmodel: WeaponViewmodel, canvas: HTMLCanvasElement) {
    this.skinLib = viewmodel.getSkinLibrary();
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;

    this.scene.background = new THREE.Color(0x0c140e);

    // Balanced 3-point armory lighting so camo, matte, and metallic gold/chrome skins all read crisply
    const hemi = new THREE.HemisphereLight(0xd8f0dc, 0x263022, 1.35);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4dd, 2.4);
    key.position.set(2.2, 3.0, 2.8);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x78d896, 1.15);
    rim.position.set(-2.6, 1.4, -2.0);
    this.scene.add(rim);

    // Subtle retro tactical grid ring beneath weapon
    const grid = new THREE.GridHelper(1.6, 8, 0x2b6e35, 0x18381d);
    grid.position.y = -0.32;
    this.scene.add(grid);

    this.scene.add(this.turntable);

    for (const meta of CUSTOMIZABLE_WEAPONS) {
      const m = viewmodel.createPreviewWeaponModel(meta.id);
      m.visible = meta.id === this.activeWeapon;
      this.turntable.add(m);
      this.models.set(meta.id, m);
    }

    this.camera.position.set(0, 0.08, 1.38);
    this.camera.lookAt(0, -0.02, 0);

    this.bindPointerDrag();
  }

  private bindPointerDrag(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.autoRotatePause = 3.0;
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yaw += dx * 0.012;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.008, -0.55, 0.55);
      this.autoRotatePause = 3.0;
    });
    const endDrag = () => {
      this.dragging = false;
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
    this.canvas.addEventListener('pointerleave', endDrag);
  }

  public setWeaponAndSkin(weaponId: CustomizableWeaponId, skinId: SkinId): void {
    this.activeWeapon = weaponId;
    for (const [id, grp] of this.models.entries()) {
      grp.visible = id === weaponId;
      if (id === weaponId) {
        applySkinToWeaponGroup(grp, skinId, this.skinLib);
      }
    }
  }

  public updateAndRender(dt: number, renderer: THREE.WebGLRenderer): void {
    if (!this.dragging) {
      if (this.autoRotatePause > 0) {
        this.autoRotatePause = Math.max(0, this.autoRotatePause - dt);
      } else {
        this.yaw += dt * 0.52;
      }
    }

    this.turntable.rotation.set(this.pitch, this.yaw, 0);

    // Compute CSS viewport region on the main WebGL canvas (zero extra WebGL contexts!)
    const dpr = renderer.getPixelRatio();
    const domW = renderer.domElement.width;
    const domH = renderer.domElement.height;
    const cssW = Math.max(1, Math.floor(domW / dpr));
    const cssH = Math.max(1, Math.floor(domH / dpr));

    const pw = Math.min(this.canvas.width, cssW);
    const ph = Math.min(this.canvas.height, cssH);
    if (pw < 16 || ph < 16) return;

    this.camera.aspect = pw / ph;
    this.camera.updateProjectionMatrix();

    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, pw, ph);
    renderer.setScissor(0, 0, pw, ph);
    renderer.render(this.scene, this.camera);

    // Synchronously copy the rendered scissor rect to the 2D preview canvas before main scene draws
    const srcW = Math.round(pw * dpr);
    const srcH = Math.round(ph * dpr);
    const srcY = Math.max(0, domH - srcH);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(
      renderer.domElement,
      0,
      srcY,
      srcW,
      srcH,
      0,
      0,
      this.canvas.width,
      this.canvas.height
    );

    // Restore full viewport for main scene render
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, cssW, cssH);
    renderer.autoClear = prevAutoClear;
  }
}
