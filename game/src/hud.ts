import type {
  BotDifficulty,
  CombatantStats,
  CustomizableWeaponId,
  HitMarkerKind,
  KillFeedEntry,
  Language,
  MapId,
  RoundPhase,
  SkinId,
  SmokeVolume,
  SpottedEnemy,
  Team,
  WeaponId,
  WeaponSkinLoadout,
  WeaponSlot,
  WeatherMode,
} from './types';
import { BUY_CATALOG, WEAPONS, type BuyMenuItem } from './weapons';
import {
  createDefaultSkinLoadout,
  CUSTOMIZABLE_WEAPONS,
  isCustomizableWeapon,
  SKIN_BY_ID,
  WEAPON_SKINS,
} from './skins';
import {
  DIFFICULTY_LABELS,
  getBuyItemLabel,
  getLocalizedWeatherLabel,
  getLocalizedWeatherShort,
  getMapDisplayName,
  getSkinText,
  getWeaponCategoryLabel,
  getWeaponName,
  INVENTORY_GROUP_LABELS,
  MAP_TEXT,
  translateCallout,
  UI_STRINGS,
} from './i18n';
import type { DesertMapData } from './map';
import type * as THREE from 'three';

export interface BuyMenuOwnership {
  he_granate: boolean;
  rauch_granate: boolean;
  kevlar: boolean;
  helmet: boolean;
  defuseKit: boolean;
  team: Team;
}

export interface HudUpdateData {
  phase: RoundPhase;
  phaseTimer: number;
  round: number;
  scoreAngreifer: number;
  scoreVerteidiger: number;
  bombPlanted: boolean;
  bombSite: 'A' | 'B' | null;
  bombTimer: number;
  bombPos: THREE.Vector3 | null;
  bombDroppedPos: THREE.Vector3 | null;
  bombDroppedSpotted: boolean;
  bombCarrierName: string | null;
  bombCarrierIsPlayer: boolean;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  money: number;
  alive: boolean;
  inBuyZone: boolean;
  inBombSite: 'A' | 'B' | null;
  spectateName: string | null;
  weaponId: WeaponId;
  equippedSkinName?: string;
  ammo: number;
  reserve: number;
  slotWeapons: Partial<Record<WeaponSlot, WeaponId>>;
  slotAmmo: Partial<Record<WeaponId, { mag: number; reserve: number }>>;
  ownedSlots: Record<WeaponSlot, boolean>;
  activeSlot: WeaponSlot;
  grenades: { he: number; smoke: number };
  smokeObscurity: number;
  activeSmokeVolumes: SmokeVolume[];
  spottedEnemies: SpottedEnemy[];
  crosshairSpreadPx: number;
  scoped: boolean;
  scopeLevel: 0 | 1 | 2;
  actionHint: string;
  progressLabel: string;
  progressRatio: number;
  zoneLabel: string;
  killfeed: KillFeedEntry[];
  playerPos: THREE.Vector3;
  playerYaw: number;
  playerTeam: Team;
  allCombatants: Array<{
    stats: CombatantStats;
    pos: THREE.Vector3;
    yaw: number;
  }>;
}

export type RoundBannerTone = 'go' | 'win' | 'loss' | 'alert' | 'defuse' | 'neutral';

export interface RoundBannerOptions {
  kicker?: string;
  tone?: RoundBannerTone;
  durationSec?: number;
}

export class RetroHud {
  private titleEl = document.getElementById('title-screen')!;
  private titleKickerEl = document.getElementById('title-kicker')!;
  private langButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.lang-btn'));
  private mapButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.map-btn'));
  private diffButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.diff-btn'));
  private weatherButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.weather-btn'));
  private weatherLabelEl = document.getElementById('weather-select-label');
  private lang: Language = 'de';
  private currentMapId: MapId = 'rs_wueste';
  private currentMapCode = 'RS_WUESTE';
  private currentDifficulty: BotDifficulty = 'normal';
  private currentWeatherMode: WeatherMode = 'dynamisch';
  private lastMatchEndState: {
    winner: Team;
    playerTeam: Team;
    scoreAng: number;
    scoreVer: number;
  } | null = null;
  private lastBuyMoney = 800;
  private lastBuyOwnership?: BuyMenuOwnership;
  private hudEl = document.getElementById('hud')!;

  // Top bar: score, timer, team status & bomb status
  private scoreAngEl = document.getElementById('score-ang')!;
  private scoreVerEl = document.getElementById('score-ver')!;
  private timerEl = document.getElementById('round-timer')!;
  private phaseEl = document.getElementById('phase-pill')!;
  private bombStatusEl = document.getElementById('bomb-status-pill')!;
  private teamStatusAngEl = document.getElementById('team-status-ang')!;
  private teamStatusVerEl = document.getElementById('team-status-ver')!;
  private aliveAngEl = document.getElementById('alive-ang')!;
  private aliveVerEl = document.getElementById('alive-ver')!;
  private teamPipsAngEl = document.getElementById('team-pips-ang')!;
  private teamPipsVerEl = document.getElementById('team-pips-ver')!;

  // Top-right: money & killfeed
  private moneyEl = document.getElementById('money-box')!;
  private killfeedEl = document.getElementById('killfeed')!;

  // Bottom-left: vitals, armor & special gear
  private hpEl = document.getElementById('hp-val')!;
  private hpBarFillEl = document.getElementById('hp-bar-fill')!;
  private apEl = document.getElementById('ap-val')!;
  private armorTypeTagEl = document.getElementById('armor-type-tag')!;
  private specialGearEl = document.getElementById('special-gear-badge')!;
  private specialGearCodeEl = document.getElementById('special-gear-code')!;
  private specialGearSubEl = document.getElementById('special-gear-sub')!;

  // Bottom-right: detailed equipment slots & active weapon/ammo
  private equipSlotEls: Record<WeaponSlot, HTMLElement> = {
    1: document.getElementById('equip-slot-1')!,
    2: document.getElementById('equip-slot-2')!,
    3: document.getElementById('equip-slot-3')!,
    4: document.getElementById('equip-slot-4')!,
    5: document.getElementById('equip-slot-5')!,
  };
  private equipName1El = document.getElementById('equip-name-1')!;
  private equipMeta1El = document.getElementById('equip-meta-1')!;
  private equipName2El = document.getElementById('equip-name-2')!;
  private equipMeta2El = document.getElementById('equip-meta-2')!;
  private equipKey5El = document.getElementById('equip-key-5')!;
  private equipName5El = document.getElementById('equip-name-5')!;
  private equipMeta5El = document.getElementById('equip-meta-5')!;
  private weaponNameEl = document.getElementById('weapon-name')!;
  private weaponSkinTagEl = document.getElementById('weapon-skin-tag')!;
  private ammoMagEl = document.getElementById('ammo-mag')!;
  private ammoResEl = document.getElementById('ammo-reserve')!;
  private grenHeEl = document.getElementById('gren-he')!;
  private grenSmokeEl = document.getElementById('gren-smoke')!;

  // Crosshair, scope, prompts, radar
  private crosshairEl = document.getElementById('crosshair')!;
  private chTop = document.getElementById('ch-top')!;
  private chBottom = document.getElementById('ch-bottom')!;
  private chLeft = document.getElementById('ch-left')!;
  private chRight = document.getElementById('ch-right')!;
  private hitmarkerEl = document.getElementById('hitmarker')!;
  private scopeEl = document.getElementById('scope-overlay')!;
  private scopeZoomLabelEl = document.getElementById('scope-zoom-label')!;
  private actionHintEl = document.getElementById('action-hint')!;
  private progressWrapEl = document.getElementById('progress-wrap')!;
  private progressLabelEl = document.getElementById('progress-label')!;
  private progressFillEl = document.getElementById('progress-bar-fill')!;
  private spectateEl = document.getElementById('spectator-banner')!;
  private radarMapCodeEl = document.getElementById('radar-map-code')!;
  private radarZoneEl = document.getElementById('radar-zone')!;
  private radarCanvas = document.getElementById('radar-canvas') as HTMLCanvasElement;
  private radarCtx = this.radarCanvas.getContext('2d')!;
  private roundBannerEl = document.getElementById('round-banner')!;
  private roundBannerKickerEl = document.getElementById('round-banner-kicker')!;
  private roundBannerTitleEl = document.getElementById('round-banner-title')!;
  private roundBannerSubEl = document.getElementById('round-banner-sub')!;
  private pointerHintBarEl = document.getElementById('pointer-hint-bar')!;
  private pointerHintEl = document.getElementById('pointer-hint')!;
  private hudMenuBtnEl = document.getElementById('btn-hud-menu') as HTMLButtonElement;
  private pauseMenuEl = document.getElementById('ingame-menu')!;
  private pauseMenuTitleEl = document.getElementById('pause-menu-title')!;
  private pauseMenuSubEl = document.getElementById('pause-menu-sub')!;
  private pauseBuyBtnEl = document.getElementById('btn-pause-buy') as HTMLButtonElement;
  private pauseBuyTagEl = document.getElementById('btn-pause-buy-tag')!;
  private lastPauseState: { team: Team; round: number; canBuy: boolean } = {
    team: 'angreifer',
    round: 1,
    canBuy: true,
  };
  private damageFlashEl = document.getElementById('damage-flash')!;
  private smokeOverlayEl = document.getElementById('smoke-overlay')!;

  // Modals
  private buyMenuEl = document.getElementById('buy-menu')!;
  private buyTitleEl = document.getElementById('buy-title')!;
  private buyMoneyEl = document.getElementById('buy-money')!;
  private buyGridEl = document.getElementById('buy-grid')!;
  private buySkinWpnEl = document.getElementById('buy-skin-wpn')!;
  private buySkinActiveEl = document.getElementById('buy-skin-active')!;
  private buySkinSwatchesEl = document.getElementById('buy-skin-swatches')!;
  private inventoryModalEl = document.getElementById('inventory-modal')!;
  private invWeaponListEl = document.getElementById('inv-weapon-list')!;
  private invSkinsGridEl = document.getElementById('inv-skins-grid')!;
  private invPreviewWpnEl = document.getElementById('inv-preview-wpn')!;
  private invPreviewSkinEl = document.getElementById('inv-preview-skin')!;
  private invSkinDescEl = document.getElementById('inv-skin-desc')!;
  private scoreboardEl = document.getElementById('scoreboard')!;
  private sbMapTitleEl = document.getElementById('sb-map-title')!;
  private sbRoundInfoEl = document.getElementById('sb-round-info')!;
  private sbScoreAngEl = document.getElementById('sb-score-ang')!;
  private sbScoreVerEl = document.getElementById('sb-score-ver')!;
  private sbBodyAngEl = document.getElementById('sb-body-ang')!;
  private sbBodyVerEl = document.getElementById('sb-body-ver')!;
  private matchEndEl = document.getElementById('match-end')!;
  private matchEndKickerEl = document.getElementById('match-end-kicker')!;
  private matchEndTitleEl = document.getElementById('match-end-title')!;
  private matchEndSubEl = document.getElementById('match-end-sub')!;
  private matchEndScoreEl = document.getElementById('match-end-score')!;

  private buyButtons: Array<{
    item: BuyMenuItem;
    btn: HTMLButtonElement;
    labelWrap: HTMLElement;
    priceEl: HTMLElement;
  }> = [];
  private buySkinCards = new Map<
    CustomizableWeaponId,
    {
      card: HTMLElement;
      prevBtn: HTMLButtonElement;
      pill: HTMLButtonElement;
      nextBtn: HTMLButtonElement;
      swatchSpans: [HTMLElement, HTMLElement, HTMLElement];
      nameEl: HTMLElement;
    }
  >();
  private buySkinSwatchButtons = new Map<
    SkinId,
    { btn: HTMLButtonElement; nameEl: HTMLElement }
  >();
  private buyFocusedWeapon: CustomizableWeaponId = 'ak_74m';
  private buySkinLoadout: WeaponSkinLoadout = createDefaultSkinLoadout();
  private invGroupHeaders: Array<{
    group: 'PRIMÄRWAFFEN' | 'PISTOLEN' | 'NAHKAMPF';
    el: HTMLElement;
  }> = [];
  private invWeaponButtons = new Map<
    CustomizableWeaponId,
    {
      btn: HTMLButtonElement;
      nameEl: HTMLElement;
      catEl: HTMLElement;
      skinLabel: HTMLElement;
      swatch: HTMLElement;
    }
  >();
  private invSkinButtons = new Map<
    SkinId,
    { btn: HTMLButtonElement; nameEl: HTMLElement; catEl: HTMLElement }
  >();
  private invSelectedWeapon: CustomizableWeaponId = 'ak_74m';
  private invCurrentSkin: SkinId = 'standard';
  private lastKillfeedKey = '';
  private lastTeamStatusKey = '';
  private damageFlashTimer = 0;
  private bannerAutoHideTimer = 0;
  private hitmarkerTimer = 0;
  private hitmarkerDuration = 0.16;
  private hitmarkerKind: HitMarkerKind = 'normal';

  constructor(
    onStartTeam: (team: Team) => void,
    onSelectMap: (mapId: MapId) => void,
    onSelectDifficulty: (difficulty: BotDifficulty) => void,
    onSelectWeather: (mode: WeatherMode) => void,
    onSelectLanguage: (lang: Language) => void,
    onBuyItem: (item: BuyMenuItem) => void,
    onCloseBuy: () => void,
    onRequestPointerLock: () => void,
    onRematch: () => void,
    onReturnToMenu: () => void,
    onOpenInventory: () => void,
    onCloseInventory: () => void,
    onSelectInventoryWeapon: (weaponId: CustomizableWeaponId) => void,
    onEquipSkin: (weaponId: CustomizableWeaponId, skinId: SkinId) => void,
    onApplySkinToAll: (skinId: SkinId) => void,
    onResetSkins: () => void,
    onOpenPauseMenu: () => void,
    onResumeFromPause: () => void,
    onOpenInventoryFromPause: () => void,
    onOpenBuyFromPause: () => void
  ) {
    document.getElementById('btn-start-angreifer')?.addEventListener('click', () => onStartTeam('angreifer'));
    document.getElementById('btn-start-verteidiger')?.addEventListener('click', () => onStartTeam('verteidiger'));
    document.getElementById('btn-buy-inventory')?.addEventListener('click', onOpenInventory);
    document.getElementById('btn-match-inventory')?.addEventListener('click', onOpenInventory);
    document.getElementById('btn-inv-close')?.addEventListener('click', onCloseInventory);
    document.getElementById('btn-inv-apply-all')?.addEventListener('click', () => {
      onApplySkinToAll(this.invCurrentSkin);
    });
    document.getElementById('btn-inv-reset')?.addEventListener('click', onResetSkins);
    document.getElementById('btn-buy-close')?.addEventListener('click', onCloseBuy);
    document.getElementById('btn-rematch')?.addEventListener('click', onRematch);
    document.getElementById('btn-return-menu')?.addEventListener('click', onReturnToMenu);
    this.pointerHintEl.addEventListener('click', onRequestPointerLock);
    this.hudMenuBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      onOpenPauseMenu();
    });
    document.getElementById('btn-pause-resume')?.addEventListener('click', onResumeFromPause);
    document.getElementById('btn-pause-inventory')?.addEventListener('click', onOpenInventoryFromPause);
    document.getElementById('btn-pause-buy')?.addEventListener('click', onOpenBuyFromPause);
    document.getElementById('btn-pause-menu')?.addEventListener('click', onReturnToMenu);

    for (const btn of this.langButtons) {
      btn.addEventListener('click', () => {
        const lang = btn.dataset.lang as Language | undefined;
        if (lang === 'de' || lang === 'en') onSelectLanguage(lang);
      });
    }

    for (const btn of this.mapButtons) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.map as MapId | undefined;
        if (id) onSelectMap(id);
      });
    }

    for (const btn of this.diffButtons) {
      btn.addEventListener('click', () => {
        const diff = btn.dataset.difficulty as BotDifficulty | undefined;
        if (diff) onSelectDifficulty(diff);
      });
    }

    for (const btn of this.weatherButtons) {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.weather as WeatherMode | undefined;
        if (mode) onSelectWeather(mode);
      });
    }

    // Populate Buy Menu grid once (customizable weapons get inline skin/camo cycler)
    this.buyGridEl.innerHTML = '';
    const cycleSkin = (wid: CustomizableWeaponId, dir: -1 | 1) => {
      const curId = this.buySkinLoadout[wid] ?? 'standard';
      const idx = Math.max(0, WEAPON_SKINS.findIndex((s) => s.id === curId));
      const next = WEAPON_SKINS[(idx + dir + WEAPON_SKINS.length) % WEAPON_SKINS.length];
      this.buyFocusedWeapon = wid;
      onEquipSkin(wid, next.id);
    };

    for (const item of BUY_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'buy-item';
      btn.innerHTML = `<span class="buy-label-wrap"><span class="buy-key">[${item.key.toUpperCase()}]</span> ${item.label} <small style="opacity:0.7">(${item.category})</small></span><span class="buy-price">$${item.price}</span>`;
      const labelWrap = btn.querySelector('.buy-label-wrap') as HTMLElement;
      const priceEl = btn.querySelector('.buy-price') as HTMLElement;
      btn.addEventListener('click', () => onBuyItem(item));
      this.buyButtons.push({ item, btn, labelWrap, priceEl });

      if (item.weaponId && isCustomizableWeapon(item.weaponId)) {
        const wid = item.weaponId;
        const card = document.createElement('div');
        card.className = 'buy-card';
        card.dataset.weapon = wid;
        card.appendChild(btn);

        const skinBar = document.createElement('div');
        skinBar.className = 'buy-skin-bar';

        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'buy-skin-arrow';
        prevBtn.textContent = '◀';
        prevBtn.title = 'Vorherige Lackierung';
        prevBtn.setAttribute('aria-label', `${item.label}: Vorherige Lackierung`);
        prevBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          cycleSkin(wid, -1);
        });

        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'buy-skin-pill';
        pill.title = 'Tarnmuster / Lackierung auswählen';
        pill.innerHTML = `
          <span class="buy-skin-swatch-mini"><span></span><span></span><span></span></span>
          <span class="buy-skin-name">Standard</span>
        `;
        const spans = pill.querySelectorAll<HTMLElement>('.buy-skin-swatch-mini span');
        const nameEl = pill.querySelector('.buy-skin-name') as HTMLElement;
        pill.addEventListener('click', (e) => {
          e.stopPropagation();
          this.refreshBuyMenuSkins(this.buySkinLoadout, wid);
        });

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'buy-skin-arrow';
        nextBtn.textContent = '▶';
        nextBtn.title = 'Nächste Lackierung';
        nextBtn.setAttribute('aria-label', `${item.label}: Nächste Lackierung`);
        nextBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          cycleSkin(wid, 1);
        });

        skinBar.append(prevBtn, pill, nextBtn);
        card.appendChild(skinBar);
        card.addEventListener('mouseenter', () => {
          if (this.buyFocusedWeapon !== wid) {
            this.refreshBuyMenuSkins(this.buySkinLoadout, wid);
          }
        });
        this.buyGridEl.appendChild(card);
        this.buySkinCards.set(wid, {
          card,
          prevBtn,
          pill,
          nextBtn,
          swatchSpans: [spans[0], spans[1], spans[2]],
          nameEl,
        });
      } else {
        this.buyGridEl.appendChild(btn);
      }
    }

    // Populate compact 9-skin quick selector inside Buy Menu
    this.buySkinSwatchesEl.innerHTML = '';
    for (const skin of WEAPON_SKINS) {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'buy-skin-opt';
      opt.dataset.skin = skin.id;
      opt.title = `${skin.name} (${skin.category}) — ${skin.description}`;
      const [c1, c2, c3] = skin.swatchColors;
      opt.innerHTML = `
        <span class="buy-skin-swatch-mini">
          <span style="background:${c1}"></span>
          <span style="background:${c2}"></span>
          <span style="background:${c3}"></span>
        </span>
        <span class="buy-skin-opt-name">${skin.name}</span>
      `;
      const nameEl = opt.querySelector('.buy-skin-opt-name') as HTMLElement;
      opt.addEventListener('click', () => onEquipSkin(this.buyFocusedWeapon, skin.id));
      this.buySkinSwatchesEl.appendChild(opt);
      this.buySkinSwatchButtons.set(skin.id, { btn: opt, nameEl });
    }

    // Populate Inventory weapon list grouped by category
    this.invWeaponListEl.innerHTML = '';
    const groups: Array<'PRIMÄRWAFFEN' | 'PISTOLEN' | 'NAHKAMPF'> = ['PRIMÄRWAFFEN', 'PISTOLEN', 'NAHKAMPF'];
    for (const grpName of groups) {
      const hdr = document.createElement('div');
      hdr.className = 'inv-group-hdr';
      hdr.textContent = grpName;
      this.invWeaponListEl.appendChild(hdr);
      this.invGroupHeaders.push({ group: grpName, el: hdr });

      for (const meta of CUSTOMIZABLE_WEAPONS.filter((w) => w.group === grpName)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inv-wpn-btn';
        btn.dataset.weapon = meta.id;
        btn.innerHTML = `
          <div>
            <div class="inv-wpn-name">${meta.name}</div>
            <div class="inv-wpn-cat">${meta.category}</div>
          </div>
          <div class="inv-wpn-skin-pill">
            <span class="inv-mini-swatch"></span>
            <span class="inv-wpn-skin-name">Standard</span>
          </div>
        `;
        const nameEl = btn.querySelector('.inv-wpn-name') as HTMLElement;
        const catEl = btn.querySelector('.inv-wpn-cat') as HTMLElement;
        const skinLabel = btn.querySelector('.inv-wpn-skin-name') as HTMLElement;
        const swatch = btn.querySelector('.inv-mini-swatch') as HTMLElement;
        btn.addEventListener('click', () => onSelectInventoryWeapon(meta.id));
        this.invWeaponListEl.appendChild(btn);
        this.invWeaponButtons.set(meta.id, { btn, nameEl, catEl, skinLabel, swatch });
      }
    }

    // Populate Inventory skin cards
    this.invSkinsGridEl.innerHTML = '';
    for (const skin of WEAPON_SKINS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inv-skin-card';
      btn.dataset.skin = skin.id;
      const [c1, c2, c3] = skin.swatchColors;
      btn.innerHTML = `
        <span class="inv-skin-swatch">
          <span style="background:${c1}"></span>
          <span style="background:${c2}"></span>
          <span style="background:${c3}"></span>
          <span style="background:${c1}"></span>
        </span>
        <span class="inv-skin-meta">
          <span class="inv-skin-name">${skin.name}</span>
          <span class="inv-skin-cat">${skin.category}</span>
        </span>
      `;
      const nameEl = btn.querySelector('.inv-skin-name') as HTMLElement;
      const catEl = btn.querySelector('.inv-skin-cat') as HTMLElement;
      btn.addEventListener('click', () => onEquipSkin(this.invSelectedWeapon, skin.id));
      this.invSkinsGridEl.appendChild(btn);
      this.invSkinButtons.set(skin.id, { btn, nameEl, catEl });
    }
  }

  public setLanguage(lang: Language): void {
    this.lang = lang;
    document.documentElement.lang = lang;
    const t = UI_STRINGS[lang];

    // Update all language toggle buttons across Title, Buy Menu, Inventory
    for (const btn of this.langButtons) {
      const isSelected = btn.dataset.lang === lang;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    }

    const setText = (id: string, text: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    // Main Menu static & option labels
    setText('lang-toggle-label', t.langLabel);
    setText('title-sub', t.titleSub);
    setText('map-select-label', t.selectMap);
    setText('diff-select-label', t.botDifficulty);
    setText('btn-start-ang-label', t.joinAttackers);
    setText('btn-start-ang-tag', t.plantBombTag);
    setText('btn-start-ver-label', t.joinDefenders);
    setText('btn-start-ver-tag', t.defuseBombTag);

    // In-game Menu (post team selection)
    this.hudMenuBtnEl.textContent = t.hudMenuBtn;
    setText('btn-pause-resume-label', t.pauseResume);
    setText('btn-pause-resume-tag', t.pauseResumeTag);
    setText('btn-pause-inv-label', t.pauseInventory);
    setText('btn-pause-inv-tag', t.skinsTag);
    setText('btn-pause-buy-label', t.pauseBuyMenu);
    setText('btn-pause-menu-label', t.pauseReturnMenu);
    setText('btn-pause-menu-tag', t.pauseReturnMenuTag);
    this.refreshPauseMenu(
      this.lastPauseState.team,
      this.lastPauseState.round,
      this.lastPauseState.canBuy
    );

    const footerEl = document.getElementById('title-footer');
    if (footerEl) footerEl.innerHTML = t.footerControlsHtml;

    for (const btn of this.mapButtons) {
      const id = btn.dataset.map as MapId | undefined;
      if (!id) continue;
      const info = MAP_TEXT[lang][id];
      const nameEl = btn.querySelector('.map-btn-name');
      const subEl = btn.querySelector('.map-btn-sub');
      if (nameEl) nameEl.textContent = info.name.toUpperCase();
      if (subEl) subEl.textContent = info.sub;
    }

    for (const btn of this.diffButtons) {
      const diff = btn.dataset.difficulty as BotDifficulty | undefined;
      if (diff) btn.textContent = DIFFICULTY_LABELS[lang][diff];
    }

    for (const btn of this.weatherButtons) {
      const mode = btn.dataset.weather as WeatherMode | undefined;
      if (mode === 'dynamisch') btn.textContent = t.weatherDynamic;
      else if (mode === 'aus') btn.textContent = t.weatherOff;
    }

    // Dynamic map/weather/title headers
    const mapName = getMapDisplayName(this.currentMapId, lang);
    this.titleKickerEl.textContent = `${t.mapPrefix}: ${this.currentMapCode} (${mapName.toUpperCase()}) // ${t.titleModeTag}`;
    this.buyTitleEl.textContent = t.buyMenuTitle(this.currentMapCode);
    if (this.weatherLabelEl) {
      const wLabel = getLocalizedWeatherLabel(this.currentMapId, this.currentWeatherMode, lang);
      this.weatherLabelEl.textContent = `${t.weatherPrefix} (${wLabel.toUpperCase()})`;
    }

    // HUD static labels
    setText('rl-me-txt', t.radarYou);
    setText('rl-ally-txt', t.radarTeam);
    setText('rl-enemy-txt', t.radarEnemy);
    setText('hp-label', t.hpLabel);
    setText('ap-label', t.apLabel);
    setText('equip-name-3', t.knifeName);
    setText('equip-meta-3', t.meleeLabel);
    setText('equip-name-4', t.grenadesLabel);
    this.pointerHintEl.textContent = t.pointerHint;

    for (const el of document.querySelectorAll('.my-team-tag')) {
      el.textContent = t.yourTeam;
    }
    for (const el of document.querySelectorAll('.team-short-ang')) {
      el.textContent = t.teamShortAng;
    }
    for (const el of document.querySelectorAll('.team-short-ver')) {
      el.textContent = t.teamShortVer;
    }

    // Buy Menu static & item labels
    setText('buy-skin-panel-prefix', t.buySkinPanelTitle);
    setText('buy-footer-hint', t.buyFooterHint);
    setText('btn-buy-inventory', t.buyInventoryBtn);
    setText('btn-buy-close', t.buyCloseBtn);

    for (const entry of this.buyButtons) {
      const label = getBuyItemLabel(entry.item, lang);
      const cat = getWeaponCategoryLabel(entry.item.category, lang);
      entry.labelWrap.innerHTML = `<span class="buy-key">[${entry.item.key.toUpperCase()}]</span> ${label} <small style="opacity:0.7">(${cat})</small>`;
    }

    for (const [wid, cardEntry] of this.buySkinCards.entries()) {
      const wName = getWeaponName(wid, lang);
      cardEntry.prevBtn.title = t.prevSkinTitle;
      cardEntry.prevBtn.setAttribute('aria-label', `${wName}: ${t.prevSkinTitle}`);
      cardEntry.nextBtn.title = t.nextSkinTitle;
      cardEntry.nextBtn.setAttribute('aria-label', `${wName}: ${t.nextSkinTitle}`);
      cardEntry.pill.title = t.selectSkinTitle;
    }

    for (const [sid, optEntry] of this.buySkinSwatchButtons.entries()) {
      const st = getSkinText(sid, lang);
      optEntry.nameEl.textContent = st.name;
      optEntry.btn.title = `${st.name} (${st.category}) — ${st.description}`;
    }
    this.refreshBuyMenu(this.lastBuyMoney, this.lastBuyOwnership);
    this.refreshBuyMenuSkins(this.buySkinLoadout);

    // Inventory Modal labels
    setText('inv-title', t.invTitle);
    setText('inv-sub', t.invSub);
    setText('btn-inv-close', t.invCloseBtn);
    setText('inv-preview-hint', t.invDragHint);
    setText('btn-inv-apply-all', t.invApplyAll);
    setText('btn-inv-reset', t.invReset);

    for (const { group, el } of this.invGroupHeaders) {
      el.textContent = INVENTORY_GROUP_LABELS[lang][group];
    }

    for (const meta of CUSTOMIZABLE_WEAPONS) {
      const entry = this.invWeaponButtons.get(meta.id);
      if (!entry) continue;
      entry.nameEl.textContent = getWeaponName(meta.id, lang);
      entry.catEl.textContent = getWeaponCategoryLabel(meta.category, lang);
    }

    for (const [sid, entry] of this.invSkinButtons.entries()) {
      const st = getSkinText(sid, lang);
      entry.nameEl.textContent = st.name;
      entry.catEl.textContent = st.category;
    }
    this.refreshInventory(this.invSelectedWeapon, this.buySkinLoadout);

    // Scoreboard static headers
    setText('sb-team-ang-label', t.teamFullAng);
    setText('sb-team-ver-label', t.teamFullVer);
    for (const el of document.querySelectorAll('.sb-col-player')) el.textContent = t.sbColPlayer;
    for (const el of document.querySelectorAll('.sb-col-status')) el.textContent = t.sbColStatus;
    for (const el of document.querySelectorAll('.sb-col-kills')) el.textContent = t.sbColKills;
    for (const el of document.querySelectorAll('.sb-col-deaths')) el.textContent = t.sbColDeaths;
    for (const el of document.querySelectorAll('.sb-col-money')) el.textContent = t.sbColMoney;
    this.updateScoreboardTitle();

    // Match End buttons & active overlay
    setText('btn-rematch', t.btnRematch);
    setText('btn-match-inventory', t.btnMatchInventory);
    setText('btn-return-menu', t.btnReturnMenu);
    if (this.lastMatchEndState && this.matchEndEl.classList.contains('open')) {
      const s = this.lastMatchEndState;
      this.showMatchEnd(s.winner, s.playerTeam, s.scoreAng, s.scoreVer);
    }

    // Force immediate re-render of cached HUD strips/killfeed
    this.lastTeamStatusKey = '';
    this.lastKillfeedKey = '';
  }

  public setInventoryOpen(
    open: boolean,
    selectedWeapon: CustomizableWeaponId,
    loadout: WeaponSkinLoadout
  ): void {
    this.inventoryModalEl.classList.toggle('open', open);
    if (open) {
      this.refreshInventory(selectedWeapon, loadout);
    }
  }

  public refreshInventory(
    selectedWeapon: CustomizableWeaponId,
    loadout: WeaponSkinLoadout
  ): void {
    this.invSelectedWeapon = selectedWeapon;
    this.buySkinLoadout = { ...loadout };
    const equippedSkinId = loadout[selectedWeapon] ?? 'standard';
    this.invCurrentSkin = equippedSkinId;
    const skinText = getSkinText(equippedSkinId, this.lang);
    const wpnMeta = CUSTOMIZABLE_WEAPONS.find((w) => w.id === selectedWeapon);
    const wpnName = getWeaponName(selectedWeapon, this.lang);
    const wpnCat = getWeaponCategoryLabel(wpnMeta?.category ?? '', this.lang);
    const t = UI_STRINGS[this.lang];

    this.invPreviewWpnEl.textContent = `${wpnName.toUpperCase()} // ${wpnCat.toUpperCase()}`;
    this.invPreviewSkinEl.textContent = `${t.invFinishPrefix} ${skinText.name.toUpperCase()} (${skinText.category})`;
    this.invSkinDescEl.textContent = skinText.description;

    for (const [wid, entry] of this.invWeaponButtons.entries()) {
      entry.btn.classList.toggle('selected', wid === selectedWeapon);
      const sid = loadout[wid] ?? 'standard';
      const s = SKIN_BY_ID[sid];
      entry.skinLabel.textContent = getSkinText(sid, this.lang).name;
      entry.swatch.style.background = `linear-gradient(135deg, ${s.swatchColors[0]} 50%, ${s.swatchColors[1]} 50%)`;
    }

    for (const [sid, entry] of this.invSkinButtons.entries()) {
      entry.btn.classList.toggle('equipped', sid === equippedSkinId);
    }
  }

  public setMapInfo(map: DesertMapData): void {
    this.currentMapId = map.id;
    this.currentMapCode = map.code;
    const t = UI_STRINGS[this.lang];
    const mapName = getMapDisplayName(map.id, this.lang);
    this.titleKickerEl.textContent = `${t.mapPrefix}: ${map.code} (${mapName.toUpperCase()}) // ${t.titleModeTag}`;
    this.buyTitleEl.textContent = t.buyMenuTitle(map.code);
    this.updateScoreboardTitle();
    this.radarMapCodeEl.textContent = map.code;
    this.radarZoneEl.textContent = mapName.toUpperCase();
    for (const btn of this.mapButtons) {
      btn.classList.toggle('selected', btn.dataset.map === map.id);
    }
  }

  public setBotDifficulty(difficulty: BotDifficulty): void {
    this.currentDifficulty = difficulty;
    for (const btn of this.diffButtons) {
      const isSelected = btn.dataset.difficulty === difficulty;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    }
    this.updateScoreboardTitle();
  }

  public setWeatherMode(mode: WeatherMode, _weatherLabel?: string): void {
    this.currentWeatherMode = mode;
    for (const btn of this.weatherButtons) {
      const isSelected = btn.dataset.weather === mode;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    }
    if (this.weatherLabelEl) {
      const t = UI_STRINGS[this.lang];
      const wLabel = getLocalizedWeatherLabel(this.currentMapId, mode, this.lang);
      this.weatherLabelEl.textContent = `${t.weatherPrefix} (${wLabel.toUpperCase()})`;
    }
    this.updateScoreboardTitle();
  }

  private updateScoreboardTitle(): void {
    const t = UI_STRINGS[this.lang];
    const diffLabel = DIFFICULTY_LABELS[this.lang][this.currentDifficulty];
    const weatherText = getLocalizedWeatherShort(
      this.currentMapId,
      this.currentWeatherMode,
      this.lang
    );
    this.sbMapTitleEl.textContent = t.sbTitleFormat(this.currentMapCode, diffLabel, weatherText);
  }

  public setReady(): void {
    this.titleEl.setAttribute('data-gate', 'ready');
  }

  public showTitle(visible: boolean): void {
    this.titleEl.classList.toggle('hidden', !visible);
    this.hudEl.classList.toggle('visible', !visible);
  }

  public showPointerHint(visible: boolean): void {
    this.pointerHintBarEl.classList.toggle('visible', visible);
  }

  public setPauseMenuOpen(open: boolean, team: Team, round: number, canBuy: boolean): void {
    this.pauseMenuEl.classList.toggle('open', open);
    this.refreshPauseMenu(team, round, canBuy);
  }

  public refreshPauseMenu(team: Team, round: number, canBuy: boolean): void {
    this.lastPauseState = { team, round, canBuy };
    const t = UI_STRINGS[this.lang];
    const teamName = team === 'angreifer' ? t.teamFullAng : t.teamFullVer;
    this.pauseMenuTitleEl.textContent = t.pauseTitle(this.currentMapCode);
    this.pauseMenuSubEl.textContent = t.pauseSubFormat(teamName, round);
    this.pauseBuyBtnEl.disabled = !canBuy;
    this.pauseBuyTagEl.textContent = canBuy ? t.pauseBuyTagReady : t.pauseBuyTagOutside;
  }

  public setBuyMenuOpen(
    open: boolean,
    money: number,
    owned?: BuyMenuOwnership,
    loadout?: WeaponSkinLoadout,
    focusWeapon?: CustomizableWeaponId
  ): void {
    this.buyMenuEl.classList.toggle('open', open);
    if (open) {
      this.refreshBuyMenu(money, owned);
      if (loadout) {
        this.refreshBuyMenuSkins(loadout, focusWeapon);
      }
    }
  }

  public refreshBuyMenuSkins(
    loadout: WeaponSkinLoadout,
    focusWeapon?: CustomizableWeaponId
  ): void {
    this.buySkinLoadout = { ...loadout };
    if (focusWeapon) {
      this.buyFocusedWeapon = focusWeapon;
    }

    for (const [wid, entry] of this.buySkinCards.entries()) {
      const sid = loadout[wid] ?? 'standard';
      const skin = SKIN_BY_ID[sid];
      const skinText = getSkinText(sid, this.lang);
      entry.card.classList.toggle('skin-focused', wid === this.buyFocusedWeapon);
      entry.pill.classList.toggle('custom', sid !== 'standard');
      entry.nameEl.textContent = skinText.name;
      entry.swatchSpans[0].style.background = skin.swatchColors[0];
      entry.swatchSpans[1].style.background = skin.swatchColors[1];
      entry.swatchSpans[2].style.background = skin.swatchColors[2];
    }

    const focusedSkinId = loadout[this.buyFocusedWeapon] ?? 'standard';
    const focusedSkinText = getSkinText(focusedSkinId, this.lang);
    this.buySkinWpnEl.textContent = getWeaponName(this.buyFocusedWeapon, this.lang).toUpperCase();
    this.buySkinActiveEl.textContent = `${focusedSkinText.name.toUpperCase()} · ${focusedSkinText.category}`;

    for (const [sid, optEntry] of this.buySkinSwatchButtons.entries()) {
      optEntry.btn.classList.toggle('equipped', sid === focusedSkinId);
    }
  }

  public refreshBuyMenu(money: number, owned?: BuyMenuOwnership): void {
    this.lastBuyMoney = money;
    if (owned !== undefined) this.lastBuyOwnership = owned;
    const t = UI_STRINGS[this.lang];
    this.buyMoneyEl.textContent = `$${money}`;
    for (const { item, btn, priceEl } of this.buyButtons) {
      const wrongTeam = !!item.teamOnly && !!owned?.team && item.teamOnly !== owned.team;
      const alreadyOwned =
        (item.weaponId === 'he_granate' && !!owned?.he_granate) ||
        (item.weaponId === 'rauch_granate' && !!owned?.rauch_granate) ||
        (item.armorType === 'kevlar' && !!owned?.kevlar) ||
        (item.armorType === 'helmet' && !!owned?.helmet) ||
        (item.defuseKit && !!owned?.defuseKit);
      btn.disabled = wrongTeam || alreadyOwned || money < item.price;
      if (wrongTeam) {
        priceEl.textContent = item.teamOnly === 'verteidiger' ? t.buyOnlyDef : t.buyOnlyAtk;
      } else if (alreadyOwned) {
        priceEl.textContent = t.buyOwned;
      } else {
        priceEl.textContent = `$${item.price}`;
      }
    }
  }

  public setScoreboardOpen(open: boolean): void {
    this.scoreboardEl.classList.toggle('open', open);
  }

  public showRoundBanner(title: string, subtitle: string, opts?: RoundBannerOptions): void {
    const tone = opts?.tone ?? 'neutral';
    const kicker = opts?.kicker ?? '';
    this.roundBannerKickerEl.textContent = kicker;
    this.roundBannerKickerEl.style.display = kicker ? 'block' : 'none';
    this.roundBannerTitleEl.textContent = title;
    this.roundBannerSubEl.textContent = subtitle;

    this.roundBannerEl.className = '';
    // Force reflow so the retro pop-in keyframe replays cleanly on back-to-back banners
    void this.roundBannerEl.offsetWidth;
    if (tone !== 'neutral') {
      this.roundBannerEl.classList.add(`tone-${tone}`);
    }
    this.roundBannerEl.classList.add('visible');
    this.bannerAutoHideTimer = opts?.durationSec && opts.durationSec > 0 ? opts.durationSec : 0;
  }

  public hideRoundBanner(): void {
    this.bannerAutoHideTimer = 0;
    this.roundBannerEl.className = '';
  }

  public showMatchEnd(winner: Team, playerTeam: Team, scoreAng: number, scoreVer: number): void {
    this.lastMatchEndState = { winner, playerTeam, scoreAng, scoreVer };
    const t = UI_STRINGS[this.lang];
    const playerWon = winner === playerTeam;
    this.matchEndEl.classList.toggle('defeat', !playerWon);
    this.matchEndKickerEl.textContent = playerWon ? t.matchVictoryKicker : t.matchDefeatKicker;
    this.matchEndTitleEl.textContent =
      winner === 'angreifer' ? 'TERRORISTS WIN' : 'COUNTER-TERRORISTS WIN';
    this.matchEndSubEl.textContent = winner === 'angreifer' ? t.matchAtkWinSub : t.matchDefWinSub;
    this.matchEndScoreEl.textContent = t.matchScoreFormat(scoreAng, scoreVer);
    this.matchEndEl.classList.add('open');
  }

  public hideMatchEnd(): void {
    this.lastMatchEndState = null;
    this.matchEndEl.classList.remove('open', 'defeat');
  }

  public triggerDamageFlash(): void {
    this.damageFlashTimer = 0.25;
    this.damageFlashEl.style.opacity = '0.9';
  }

  public triggerHitMarker(kind: HitMarkerKind): void {
    this.hitmarkerKind = kind;
    this.hitmarkerDuration =
      kind === 'headshot_kill'
        ? 0.21
        : kind === 'headshot'
        ? 0.2
        : kind === 'kill'
        ? 0.19
        : 0.16;
    this.hitmarkerTimer = this.hitmarkerDuration;
    this.hitmarkerEl.className =
      kind === 'headshot_kill'
        ? 'hm-headshot-kill'
        : kind === 'headshot'
        ? 'hm-headshot'
        : kind === 'kill'
        ? 'hm-kill'
        : '';
    this.hitmarkerEl.style.opacity = '1';
    this.hitmarkerEl.style.transform = 'scale(1.18)';
  }

  public clearHitMarker(): void {
    this.hitmarkerTimer = 0;
    this.hitmarkerEl.style.opacity = '0';
    this.hitmarkerEl.style.transform = 'scale(1)';
    this.hitmarkerEl.className = '';
  }

  public isHitMarkerActive(): boolean {
    return this.hitmarkerTimer > 0;
  }

  public getHitMarkerKind(): HitMarkerKind | null {
    return this.hitmarkerTimer > 0 ? this.hitmarkerKind : null;
  }

  public update(dt: number, data: HudUpdateData, map: DesertMapData): void {
    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
      this.damageFlashEl.style.opacity = String((this.damageFlashTimer / 0.25) * 0.85);
    }

    if (this.hitmarkerTimer > 0) {
      if (!data.alive) {
        this.clearHitMarker();
      } else {
        this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
        if (this.hitmarkerTimer === 0) {
          this.hitmarkerEl.style.opacity = '0';
          this.hitmarkerEl.style.transform = 'scale(1)';
        } else {
          const t = this.hitmarkerTimer / this.hitmarkerDuration;
          const opacity = t > 0.72 ? 1 : Math.pow(t / 0.72, 1.35);
          const pop = t > 0.65 ? ((t - 0.65) / 0.35) * 0.2 : 0;
          this.hitmarkerEl.style.opacity = opacity.toFixed(3);
          this.hitmarkerEl.style.transform = `scale(${(1 + pop).toFixed(3)})`;
        }
      }
    }

    if (this.bannerAutoHideTimer > 0) {
      this.bannerAutoHideTimer = Math.max(0, this.bannerAutoHideTimer - dt);
      if (this.bannerAutoHideTimer <= 0.42 && this.bannerAutoHideTimer > 0) {
        this.roundBannerEl.classList.add('fading');
      }
      if (this.bannerAutoHideTimer === 0) {
        this.hideRoundBanner();
      }
    }

    // Score & timer
    this.scoreAngEl.textContent = String(data.scoreAngreifer);
    this.scoreVerEl.textContent = String(data.scoreVerteidiger);

    const displaySeconds = Math.max(0, Math.ceil(data.bombPlanted ? data.bombTimer : data.phaseTimer));
    const mins = Math.floor(displaySeconds / 60);
    const secs = displaySeconds % 60;
    this.timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.timerEl.classList.toggle('bomb-active', data.bombPlanted);

    // Team status strips (alive/dead pips, player highlight, C4 carrier, defuse kit)
    this.updateTeamStatusStrips(data);

    // Phase & Bomb/Round status pills
    const t = UI_STRINGS[this.lang];
    if (data.phase === 'FREEZETIME') {
      this.phaseEl.textContent = `${t.roundWord} ${data.round} · ${t.phaseFreeze}`;
    } else if (data.phase === 'LIVE') {
      this.phaseEl.textContent = `${t.roundWord} ${data.round} · ${t.phaseLive}`;
    } else {
      this.phaseEl.textContent = `${t.roundWord} ${data.round} · ${t.phaseEnd}`;
    }
    this.updateBombStatusPill(data);

    // Money
    this.moneyEl.textContent = `$${data.money}`;

    // Vitals, Armor (Kevlar / Kevlar + Helm), and Special Gear Badge
    const hpVal = Math.max(0, Math.ceil(data.hp));
    this.hpEl.textContent = String(hpVal);
    this.hpEl.classList.toggle('low', hpVal <= 25);
    this.hpBarFillEl.style.width = `${Math.min(100, hpVal)}%`;
    this.hpBarFillEl.classList.toggle('low', hpVal <= 25);

    const apVal = Math.max(0, Math.ceil(data.armor));
    this.apEl.textContent = String(apVal);
    if (apVal > 0 && data.hasHelmet) {
      this.armorTypeTagEl.textContent = t.armorHelmet;
      this.armorTypeTagEl.className = 'has-helmet';
    } else if (apVal > 0) {
      this.armorTypeTagEl.textContent = t.armorKevlar;
      this.armorTypeTagEl.className = 'has-kevlar';
    } else {
      this.armorTypeTagEl.textContent = t.armorNone;
      this.armorTypeTagEl.className = '';
    }

    // Special Gear Badge (C4 for Angreifer carrier, Defuse Kit for Verteidiger)
    this.specialGearEl.classList.remove('visible', 'gear-c4', 'gear-kit', 'in-site');
    if (data.playerTeam === 'angreifer' && data.bombCarrierIsPlayer && !data.bombPlanted && data.alive) {
      this.specialGearEl.classList.add('visible', 'gear-c4');
      if (data.inBombSite) {
        this.specialGearEl.classList.add('in-site');
        this.specialGearCodeEl.textContent = `C4 · ${data.inBombSite}`;
        this.specialGearSubEl.textContent = t.gearPlant;
      } else {
        this.specialGearCodeEl.textContent = 'C4';
        this.specialGearSubEl.textContent = t.gearExplosive;
      }
    } else if (data.playerTeam === 'verteidiger' && data.hasDefuseKit && data.alive) {
      this.specialGearEl.classList.add('visible', 'gear-kit');
      this.specialGearCodeEl.textContent = 'KIT';
      this.specialGearSubEl.textContent = t.gearDefuseKit;
    }

    // Smoke screen obscuration overlay
    this.smokeOverlayEl.style.opacity = data.smokeObscurity > 0.01 ? data.smokeObscurity.toFixed(3) : '0';

    // Detailed Equipment Loadout (Slots 1-5) + Active Weapon & Ammo
    this.updateEquipmentPanel(data);

    // Dynamic Crosshair & Sniper Scope
    const showScope = data.scoped && data.alive && data.scopeLevel > 0;
    this.scopeEl.style.display = showScope ? 'block' : 'none';
    this.scopeEl.classList.toggle('zoom-4x', data.scopeLevel === 2);
    if (showScope) {
      this.scopeZoomLabelEl.textContent = data.scopeLevel === 2 ? 'ZOOM 4x' : 'ZOOM 2x';
    }
    this.crosshairEl.style.display = data.alive && !showScope ? 'block' : 'none';
    const gap = Math.round(Math.max(2, Math.min(44, data.crosshairSpreadPx)));
    this.chTop.style.bottom = `${gap}px`;
    this.chBottom.style.top = `${gap}px`;
    this.chLeft.style.right = `${gap}px`;
    this.chRight.style.left = `${gap}px`;

    // Context hints & Progress Bar
    if (data.actionHint && data.alive) {
      this.actionHintEl.textContent = data.actionHint;
      this.actionHintEl.style.display = 'block';
    } else {
      this.actionHintEl.style.display = 'none';
    }

    if (data.progressRatio > 0 && data.alive) {
      this.progressWrapEl.style.display = 'block';
      this.progressLabelEl.textContent = data.progressLabel;
      this.progressFillEl.style.width = `${Math.min(100, Math.round(data.progressRatio * 100))}%`;
    } else {
      this.progressWrapEl.style.display = 'none';
    }

    // Spectator banner
    if (!data.alive) {
      this.spectateEl.style.display = 'block';
      this.spectateEl.textContent = data.spectateName
        ? t.spectatingFormat(data.spectateName.toUpperCase())
        : t.eliminatedWait;
    } else {
      this.spectateEl.style.display = 'none';
    }

    // Killfeed (diff check to avoid DOM thrash)
    const kfKey = `${this.lang}|` + data.killfeed.map((k) => `${k.killer}>${k.victim}:${k.weaponName}`).join('|');
    if (kfKey !== this.lastKillfeedKey) {
      this.lastKillfeedKey = kfKey;
      this.killfeedEl.innerHTML = '';
      for (const k of data.killfeed) {
        const row = document.createElement('div');
        row.className = 'kill-row';
        const c1 = k.killerTeam === 'angreifer' ? 'k-ang' : 'k-ver';
        const c2 = k.victimTeam === 'angreifer' ? 'k-ang' : 'k-ver';
        const hs = k.headshot ? `<span class="k-hs">${t.killfeedHeadshot}</span>` : '';
        row.innerHTML = `<span class="${c1}">${k.killer}</span><span class="k-wpn">[${k.weaponName}]</span>${hs}<span class="${c2}">${k.victim}</span>`;
        this.killfeedEl.appendChild(row);
      }
    }

    // Radar zone label & 2D minimap draw
    this.radarZoneEl.textContent = translateCallout(data.zoneLabel, this.lang);
    this.drawRadar(data, map);

    // Update scoreboard if open
    if (this.scoreboardEl.classList.contains('open')) {
      this.updateScoreboard(data);
    }
  }

  private updateTeamStatusStrips(data: HudUpdateData): void {
    const t = UI_STRINGS[this.lang];
    this.teamStatusAngEl.classList.toggle('my-team', data.playerTeam === 'angreifer');
    this.teamStatusVerEl.classList.toggle('my-team', data.playerTeam === 'verteidiger');

    const angList = data.allCombatants.filter((c) => c.stats.team === 'angreifer');
    const verList = data.allCombatants.filter((c) => c.stats.team === 'verteidiger');
    const aliveAng = angList.filter((c) => c.stats.alive).length;
    const aliveVer = verList.filter((c) => c.stats.alive).length;

    const spottedCarrierIds = new Set(
      data.spottedEnemies.filter((e) => e.hasBomb).map((e) => e.id)
    );

    const key = [
      this.lang,
      data.playerTeam,
      data.bombPlanted ? '1' : '0',
      ...angList.map((c) => {
        const showC4 =
          c.stats.alive &&
          c.stats.hasBomb &&
          (data.playerTeam === 'angreifer' || spottedCarrierIds.has(c.stats.id));
        return `${c.stats.id}:${c.stats.alive ? 1 : 0}:${c.stats.isPlayer ? 1 : 0}:${showC4 ? 1 : 0}`;
      }),
      '|',
      ...verList.map((c) => {
        const showKit = c.stats.alive && c.stats.hasDefuseKit && data.playerTeam === 'verteidiger';
        return `${c.stats.id}:${c.stats.alive ? 1 : 0}:${c.stats.isPlayer ? 1 : 0}:${showKit ? 1 : 0}`;
      }),
    ].join(',');

    if (key === this.lastTeamStatusKey) return;
    this.lastTeamStatusKey = key;

    this.aliveAngEl.textContent = `${aliveAng}/${angList.length}`;
    this.aliveVerEl.textContent = `${aliveVer}/${verList.length}`;

    const renderPips = (
      list: HudUpdateData['allCombatants'],
      container: HTMLElement,
      teamClass: 'ang' | 'ver'
    ) => {
      container.innerHTML = '';
      // Sort: alive first (player first), then dead
      const sorted = [...list].sort((a, b) => {
        if (a.stats.isPlayer !== b.stats.isPlayer) return a.stats.isPlayer ? -1 : 1;
        if (a.stats.alive !== b.stats.alive) return a.stats.alive ? -1 : 1;
        return 0;
      });
      for (const c of sorted) {
        const pip = document.createElement('span');
        pip.className = `player-pip ${teamClass} ${c.stats.alive ? 'alive' : 'dead'}`;
        if (c.stats.isPlayer) pip.classList.add('is-me');

        const showC4 =
          c.stats.alive &&
          c.stats.hasBomb &&
          !data.bombPlanted &&
          (data.playerTeam === 'angreifer' || spottedCarrierIds.has(c.stats.id));
        const showKit =
          c.stats.alive && c.stats.hasDefuseKit && data.playerTeam === 'verteidiger';

        if (!c.stats.alive) {
          pip.textContent = '×';
          pip.title = `${c.stats.name} (${t.pipEliminated})`;
        } else if (showC4) {
          pip.classList.add('has-c4');
          pip.textContent = 'C4';
          pip.title = `${c.stats.name} (${t.pipCarrier})`;
        } else if (showKit) {
          pip.classList.add('has-kit');
          pip.textContent = c.stats.isPlayer ? 'K*' : 'K';
          pip.title = `${c.stats.name} (${t.pipDefuseKit})`;
        } else if (c.stats.isPlayer) {
          pip.textContent = t.pipYou;
          pip.title = `${c.stats.name} (${t.pipYouTitle})`;
        } else {
          pip.textContent = '●';
          pip.title = `${c.stats.name} (${t.pipActive})`;
        }
        container.appendChild(pip);
      }
    };

    renderPips(angList, this.teamPipsAngEl, 'ang');
    renderPips(verList, this.teamPipsVerEl, 'ver');
  }

  private updateBombStatusPill(data: HudUpdateData): void {
    const t = UI_STRINGS[this.lang];
    this.bombStatusEl.className = '';
    if (data.bombPlanted) {
      this.bombStatusEl.classList.add('state-planted');
      const kitHint =
        data.playerTeam === 'verteidiger'
          ? data.hasDefuseKit
            ? t.kitHintReady
            : t.kitHintNone
          : '';
      this.bombStatusEl.textContent = t.bombPlantedSite(data.bombSite ?? '', kitHint);
      return;
    }

    if (data.bombDroppedPos) {
      if (data.playerTeam === 'angreifer') {
        this.bombStatusEl.classList.add('state-dropped');
        this.bombStatusEl.textContent = t.bombDroppedRecover;
      } else if (data.bombDroppedSpotted) {
        this.bombStatusEl.classList.add('state-dropped');
        this.bombStatusEl.textContent = t.bombDroppedSpotted;
      } else {
        this.bombStatusEl.classList.toggle('state-kit', data.hasDefuseKit);
        this.bombStatusEl.textContent = data.hasDefuseKit
          ? t.bombRemainingKit
          : t.bombRemainingNoKit;
      }
      return;
    }

    if (data.playerTeam === 'angreifer') {
      if (data.bombCarrierIsPlayer) {
        this.bombStatusEl.classList.add('state-carrier');
        this.bombStatusEl.textContent = data.inBombSite
          ? t.bombSitePlantHint(data.inBombSite)
          : t.bombYouCarry;
      } else if (data.bombCarrierName) {
        this.bombStatusEl.classList.add('state-carrier');
        this.bombStatusEl.textContent = t.bombCarrierNamed(data.bombCarrierName.toUpperCase());
      } else {
        this.bombStatusEl.textContent = t.bombRemainingGeneric;
      }
    } else {
      this.bombStatusEl.classList.toggle('state-kit', data.hasDefuseKit);
      this.bombStatusEl.textContent = data.hasDefuseKit
        ? t.bombRemainingKitReady
        : t.bombRemainingNoKit6s;
    }
  }

  private updateEquipmentPanel(data: HudUpdateData): void {
    const t = UI_STRINGS[this.lang];
    // Active weapon header & ammo readout
    const spec = WEAPONS[data.weaponId];
    this.weaponNameEl.textContent = getWeaponName(data.weaponId, this.lang).toUpperCase();
    if (data.equippedSkinName) {
      this.weaponSkinTagEl.textContent = `SKIN: ${data.equippedSkinName.toUpperCase()}`;
      this.weaponSkinTagEl.style.display = 'block';
    } else {
      this.weaponSkinTagEl.textContent = '';
      this.weaponSkinTagEl.style.display = 'none';
    }
    if (spec.isMelee || spec.isBomb) {
      this.ammoMagEl.textContent = '--';
      this.ammoResEl.textContent = '';
    } else if (spec.isGrenade) {
      this.ammoMagEl.textContent = String(data.ammo);
      this.ammoResEl.textContent = '';
    } else {
      this.ammoMagEl.textContent = String(data.ammo);
      this.ammoResEl.textContent = `/ ${data.reserve}`;
    }

    // Slot 1: Primary weapon
    const primId = data.slotWeapons[1];
    if (primId) {
      const pAmmo = data.slotAmmo[primId];
      this.equipName1El.textContent = getWeaponName(primId, this.lang).toUpperCase();
      this.equipMeta1El.textContent = pAmmo ? `${pAmmo.mag}/${pAmmo.reserve}` : '';
    } else {
      this.equipName1El.textContent = t.slotPrimaryEmpty;
      this.equipMeta1El.textContent = t.emptyLabel;
    }

    // Slot 2: Secondary weapon
    const secId = data.slotWeapons[2];
    if (secId) {
      const sAmmo = data.slotAmmo[secId];
      this.equipName2El.textContent = getWeaponName(secId, this.lang).toUpperCase();
      this.equipMeta2El.textContent = sAmmo ? `${sAmmo.mag}/${sAmmo.reserve}` : '';
    } else {
      this.equipName2El.textContent = t.slotSecondaryEmpty;
      this.equipMeta2El.textContent = t.emptyLabel;
    }

    // Slot 4: Grenades (Splittergranate + Rauchgranate)
    this.grenHeEl.textContent = `${t.heShort}:${data.grenades.he}`;
    this.grenHeEl.classList.toggle('owned', data.grenades.he > 0);
    this.grenHeEl.classList.toggle('active', data.activeSlot === 4 && data.weaponId === 'he_granate');

    this.grenSmokeEl.textContent = `${t.smokeShort}:${data.grenades.smoke}`;
    this.grenSmokeEl.classList.toggle('owned', data.grenades.smoke > 0);
    this.grenSmokeEl.classList.toggle('active', data.activeSlot === 4 && data.weaponId === 'rauch_granate');

    // Slot 5: C4-Sprengsatz (Angreifer) or Entschärfungskit (Verteidiger)
    const row5 = this.equipSlotEls[5];
    row5.classList.remove('c4-highlight', 'kit-highlight');
    if (data.playerTeam === 'angreifer') {
      this.equipKey5El.textContent = '[5]';
      this.equipName5El.textContent = t.c4Name;
      if (data.bombCarrierIsPlayer && !data.bombPlanted) {
        this.equipMeta5El.textContent = t.readyLabel;
        row5.classList.add('c4-highlight');
      } else if (data.bombPlanted) {
        this.equipMeta5El.textContent = t.plantedLabel;
      } else {
        this.equipMeta5El.textContent = '—';
      }
    } else {
      this.equipKey5El.textContent = '[K]';
      this.equipName5El.textContent = t.defuseKitName;
      if (data.hasDefuseKit) {
        this.equipMeta5El.textContent = t.kitActiveLabel;
        row5.classList.add('kit-highlight');
      } else {
        this.equipMeta5El.textContent = t.notOwnedLabel;
      }
    }

    // Owned / Active highlight across all 5 slots
    for (const slot of [1, 2, 3, 4, 5] as WeaponSlot[]) {
      const row = this.equipSlotEls[slot];
      const isOwned =
        slot === 5 && data.playerTeam === 'verteidiger'
          ? data.hasDefuseKit
          : !!data.ownedSlots[slot];
      const isActive = data.activeSlot === slot && (slot !== 5 || data.playerTeam === 'angreifer');
      row.classList.toggle('owned', isOwned);
      row.classList.toggle('active', isActive);
    }
  }

  private drawRadar(data: HudUpdateData, map: DesertMapData): void {
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const now = performance.now();

    ctx.fillStyle = map.radarBgColor || '#0b140c';
    ctx.fillRect(0, 0, w, h);

    const toX = (wx: number) => ((wx - map.bounds.minX) / (map.bounds.maxX - map.bounds.minX)) * w;
    const toY = (wz: number) => ((wz - map.bounds.minZ) / (map.bounds.maxZ - map.bounds.minZ)) * h;
    const scaleX = w / (map.bounds.maxX - map.bounds.minX);
    const scaleY = h / (map.bounds.maxZ - map.bounds.minZ);

    // Subtle GoldSrc tactical radar grid
    ctx.strokeStyle = 'rgba(88, 255, 106, 0.11)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.round((w * i) / 4) + 0.5, 0);
      ctx.lineTo(Math.round((w * i) / 4) + 0.5, h);
      ctx.moveTo(0, Math.round((h * i) / 4) + 0.5);
      ctx.lineTo(w, Math.round((h * i) / 4) + 0.5);
      ctx.stroke();
    }

    // Buy zone subtle tint during freeze/buy window
    if (data.phase === 'FREEZETIME' || data.inBuyZone) {
      const bz =
        data.playerTeam === 'angreifer' ? map.buyZoneAngreifer : map.buyZoneVerteidiger;
      const bx = toX(bz.minX);
      const by = toY(bz.minZ);
      const bw = (bz.maxX - bz.minX) * scaleX;
      const bh = (bz.maxZ - bz.minZ) * scaleY;
      ctx.fillStyle = 'rgba(88, 255, 106, 0.12)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(88, 255, 106, 0.35)';
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    }

    // Bombsite A & B tactical zone footprints
    const drawSiteZone = (
      zone: DesertMapData['bombSiteA'],
      label: 'A' | 'B',
      stroke: string,
      fill: string
    ) => {
      const zx = toX(zone.minX);
      const zy = toY(zone.minZ);
      const zw = (zone.maxX - zone.minX) * scaleX;
      const zh = (zone.maxZ - zone.minZ) * scaleY;
      ctx.fillStyle = fill;
      ctx.fillRect(zx, zy, zw, zh);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(zx + 0.5, zy + 0.5, zw - 1, zh - 1);

      const cx = toX(zone.center.x);
      const cy = toY(zone.center.z);
      ctx.fillStyle = 'rgba(10, 14, 10, 0.8)';
      ctx.fillRect(cx - 7, cy - 7, 14, 14);
      ctx.strokeStyle = stroke;
      ctx.strokeRect(cx - 6.5, cy - 6.5, 13, 13);
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = stroke;
      ctx.fillText(label, cx, cy + 0.5);
    };

    // Map geometry / walls & lanes
    ctx.save();
    for (const wall of map.radarWalls) {
      const wx = toX(wall.x - wall.w / 2);
      const wy = toY(wall.z - wall.d / 2);
      const ww = Math.max(2, wall.w * scaleX);
      const wh = Math.max(2, wall.d * scaleY);
      ctx.fillStyle = wall.color || '#9d8962';
      ctx.globalAlpha = 0.78;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#090e09';
      ctx.lineWidth = 1;
      ctx.strokeRect(wx + 0.5, wy + 0.5, Math.max(1, ww - 1), Math.max(1, wh - 1));
    }
    ctx.restore();

    // Draw Bombsites A & B cleanly above walls
    drawSiteZone(map.bombSiteA, 'A', '#ff5b4a', 'rgba(255, 74, 58, 0.14)');
    drawSiteZone(map.bombSiteB, 'B', '#ffb833', 'rgba(255, 184, 51, 0.14)');

    // Active tactical smoke clouds on radar
    for (const smoke of data.activeSmokeVolumes) {
      const sx = toX(smoke.center.x);
      const sy = toY(smoke.center.z);
      const sr = Math.max(5, smoke.radius * scaleX);
      ctx.save();
      ctx.fillStyle = 'rgba(195, 212, 196, 0.48)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = 'rgba(220, 238, 220, 0.78)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // Player FOV vision cone (drawn under player dot)
    if (data.alive) {
      const px = toX(data.playerPos.x);
      const py = toY(data.playerPos.z);
      const aimAngle = Math.atan2(-Math.cos(data.playerYaw), -Math.sin(data.playerYaw));
      const halfFov = 0.52;
      ctx.save();
      ctx.fillStyle = 'rgba(88, 255, 106, 0.16)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 24, aimAngle - halfFov, aimAngle + halfFov);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Teammates (alive dots + facing ticks; fallen teammates as subtle X)
    for (const c of data.allCombatants) {
      if (c.stats.team !== data.playerTeam || c.stats.isPlayer) continue;
      const rx = toX(c.pos.x);
      const ry = toY(c.pos.z);

      if (!c.stats.alive) {
        ctx.strokeStyle = 'rgba(150, 160, 150, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(rx - 2.5, ry - 2.5);
        ctx.lineTo(rx + 2.5, ry + 2.5);
        ctx.moveTo(rx + 2.5, ry - 2.5);
        ctx.lineTo(rx - 2.5, ry + 2.5);
        ctx.stroke();
        continue;
      }

      // Facing tick
      const fx = -Math.sin(c.yaw);
      const fz = -Math.cos(c.yaw);
      ctx.strokeStyle = '#7ce2ff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + fx * 6.5, ry + fz * 6.5);
      ctx.stroke();

      // Teammate dot
      ctx.fillStyle = '#40d0ff';
      ctx.beginPath();
      ctx.arc(rx, ry, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#081418';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Bomb carrier ring on friendly teammate
      if (c.stats.hasBomb && !data.bombPlanted) {
        ctx.strokeStyle = Math.floor(now / 320) % 2 === 0 ? '#ffb833' : '#fff0a6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rx, ry, 5.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Spotted enemies (red diamonds fading out over timeLeft)
    for (const enemy of data.spottedEnemies) {
      const ex = toX(enemy.pos.x);
      const ey = toY(enemy.pos.z);
      const alpha = Math.max(0.25, Math.min(1, enemy.timeLeft / 1.4));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ff3b2f';
      ctx.beginPath();
      ctx.moveTo(ex, ey - 4.2);
      ctx.lineTo(ex + 4.2, ey);
      ctx.lineTo(ex, ey + 4.2);
      ctx.lineTo(ex - 4.2, ey);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#240503';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Spotted enemy bomb carrier highlight
      if (enemy.hasBomb && !data.bombPlanted) {
        ctx.strokeStyle = '#ffdf5e';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(ex, ey, 6.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Dropped C4 marker (visible to Angreifer always, or Verteidiger if spotted)
    if (
      data.bombDroppedPos &&
      !data.bombPlanted &&
      (data.playerTeam === 'angreifer' || data.bombDroppedSpotted)
    ) {
      const dx = toX(data.bombDroppedPos.x);
      const dy = toY(data.bombDroppedPos.z);
      const blink = Math.floor(now / 260) % 2 === 0;
      ctx.fillStyle = blink ? '#ffb833' : '#fff3a1';
      ctx.fillRect(dx - 3.5, dy - 3.5, 7, 7);
      ctx.strokeStyle = '#ff4a3a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(dx - 4.5, dy - 4.5, 9, 9);
    }

    // Planted C4 flashing icon + expanding sonar ring
    if (data.bombPlanted && data.bombPos) {
      const bx = toX(data.bombPos.x);
      const by = toY(data.bombPos.z);
      const pulsePhase = (now % 900) / 900;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 62, 48, ${(1 - pulsePhase) * 0.85})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx, by, 4 + pulsePhase * 12, 0, Math.PI * 2);
      ctx.stroke();

      const blink = Math.floor(now / 200) % 2 === 0;
      ctx.fillStyle = blink ? '#ff2a1f' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(bx, by - 4.5);
      ctx.lineTo(bx + 4.5, by);
      ctx.lineTo(bx, by + 4.5);
      ctx.lineTo(bx - 4.5, by);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Player chevron / directional arrow (on top of everything)
    if (data.alive) {
      const px = toX(data.playerPos.x);
      const py = toY(data.playerPos.z);
      const aimAngle = Math.atan2(-Math.cos(data.playerYaw), -Math.sin(data.playerYaw));

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(aimAngle);
      ctx.fillStyle = '#58ff6a';
      ctx.beginPath();
      ctx.moveTo(5.8, 0);
      ctx.lineTo(-3.8, -3.6);
      ctx.lineTo(-1.8, 0);
      ctx.lineTo(-3.8, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#071c0a';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Amber C4 ring around player if carrying C4
      if (data.bombCarrierIsPlayer && !data.bombPlanted) {
        ctx.strokeStyle = Math.floor(now / 360) % 2 === 0 ? '#ffb833' : '#58ff6a';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(px, py, 7.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Subtle compass letters N / O(E) / S / W
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = 'rgba(184, 214, 184, 0.55)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('N', w / 2, 2);
    ctx.textBaseline = 'bottom';
    ctx.fillText('S', w / 2, h - 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('W', 3, h / 2);
    ctx.textAlign = 'right';
    ctx.fillText(UI_STRINGS[this.lang].compassEast, w - 3, h / 2);
  }

  private updateScoreboard(data: HudUpdateData): void {
    const t = UI_STRINGS[this.lang];
    this.sbRoundInfoEl.textContent = `${t.roundWord} ${data.round}`;
    this.sbScoreAngEl.textContent = String(data.scoreAngreifer);
    this.sbScoreVerEl.textContent = String(data.scoreVerteidiger);

    const renderTeam = (team: Team, tbody: HTMLElement) => {
      const list = data.allCombatants
        .filter((c) => c.stats.team === team)
        .sort((a, b) => b.stats.kills - a.stats.kills);
      tbody.innerHTML = '';
      for (const c of list) {
        const tr = document.createElement('tr');
        if (c.stats.isPlayer) tr.classList.add('sb-row-me');
        if (!c.stats.alive) tr.classList.add('sb-row-dead');
        const gearTag =
          c.stats.alive && c.stats.hasBomb && team === data.playerTeam
            ? ' [C4]'
            : c.stats.alive && c.stats.hasDefuseKit && team === data.playerTeam
            ? ' [KIT]'
            : '';
        const status = c.stats.alive ? `${t.sbAlive}${gearTag}` : t.sbDead;
        const moneyStr = team === data.playerTeam ? `$${c.stats.money}` : '---';
        tr.innerHTML = `<td>${c.stats.name}</td><td>${status}</td><td>${c.stats.kills}</td><td>${c.stats.deaths}</td><td>${moneyStr}</td>`;
        tbody.appendChild(tr);
      }
    };

    renderTeam('angreifer', this.sbBodyAngEl);
    renderTeam('verteidiger', this.sbBodyVerEl);
  }
}
