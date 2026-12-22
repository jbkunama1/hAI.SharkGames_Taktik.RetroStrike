import type {
  BotDifficulty,
  Language,
  MapId,
  SkinId,
  Team,
  WeaponId,
  WeatherMode,
} from './types';
import { loadSetting, loadSettingSync, saveSetting } from './platform';

const LANG_STORAGE_KEY = 'taktik_gefecht_language_v1';

export function parseLanguage(raw: string | null): Language {
  return raw === 'en' ? 'en' : 'de';
}

export function loadLanguageSync(): Language {
  return parseLanguage(loadSettingSync(LANG_STORAGE_KEY));
}

export async function loadLanguage(): Promise<Language> {
  return parseLanguage(await loadSetting(LANG_STORAGE_KEY));
}

export async function saveLanguage(lang: Language): Promise<void> {
  await saveSetting(LANG_STORAGE_KEY, lang);
}

// ============================================================================
// MAP NAMES & SUBTITLES
// ============================================================================
export const MAP_TEXT: Record<Language, Record<MapId, { name: string; sub: string }>> = {
  de: {
    rs_wueste: { name: 'Wüstenstadt', sub: 'RS_WUESTE · Basar, Torhaus & Tunnel' },
    rs_altstadt: { name: 'Altstadt-Hof', sub: 'RS_ALTSTADT · Gasthaus & Lagerhalle' },
    rs_hafen: { name: 'Hafen', sub: 'RS_HAFEN · Labyrinth, Zollhaus & Dock' },
  },
  en: {
    rs_wueste: { name: 'Desert Town', sub: 'RS_WUESTE · Bazaar, Gatehouse & Tunnels' },
    rs_altstadt: { name: 'Old Town Court', sub: 'RS_ALTSTADT · Tavern & Warehouse' },
    rs_hafen: { name: 'Harbor', sub: 'RS_HAFEN · Maze, Customs & Dock' },
  },
};

export function getMapDisplayName(mapId: MapId, lang: Language): string {
  return MAP_TEXT[lang][mapId]?.name ?? mapId;
}

// ============================================================================
// BOT DIFFICULTY & WEATHER LABELS
// ============================================================================
export const DIFFICULTY_LABELS: Record<Language, Record<BotDifficulty, string>> = {
  de: { leicht: 'LEICHT', normal: 'NORMAL', profi: 'PROFI' },
  en: { leicht: 'EASY', normal: 'NORMAL', profi: 'PRO' },
};

export const WEATHER_PROFILE_LABELS: Record<Language, Record<MapId, string>> = {
  de: {
    rs_wueste: 'Wüstendunst',
    rs_altstadt: 'Nebel & Nieselregen',
    rs_hafen: 'Küstenregen & Meeresnebel',
  },
  en: {
    rs_wueste: 'Desert Haze',
    rs_altstadt: 'Fog & Drizzle',
    rs_hafen: 'Coastal Rain & Sea Mist',
  },
};

export function getLocalizedWeatherLabel(mapId: MapId, mode: WeatherMode, lang: Language): string {
  if (mode === 'aus') {
    return lang === 'en' ? 'Off (Clear)' : 'Aus (Klar)';
  }
  return WEATHER_PROFILE_LABELS[lang][mapId];
}

export function getLocalizedWeatherShort(mapId: MapId, mode: WeatherMode, lang: Language): string {
  if (mode === 'aus') {
    return lang === 'en' ? 'CLEAR' : 'KLAR';
  }
  return WEATHER_PROFILE_LABELS[lang][mapId].toUpperCase();
}

// ============================================================================
// WEAPONS & BUY ITEMS
// ============================================================================
export const WEAPON_NAMES: Record<Language, Record<WeaponId, string>> = {
  de: {
    p9_taktik: 'P9-Taktik',
    wuestenadler: 'Wüstenadler',
    mp_kompakt: 'MP-Kompakt',
    ak_74m: 'AK-74M',
    m4_karabiner: 'M4-Karabiner',
    praezisionsgewehr: 'Präzisionsgewehr',
    falke_70: 'Falke-70',
    kampfmesser: 'Kampfmesser',
    he_granate: 'Splittergranate',
    rauch_granate: 'Rauchgranate',
    c4_sprengsatz: 'C4-Sprengsatz',
  },
  en: {
    p9_taktik: 'P9-Tactical',
    wuestenadler: 'Desert Hawk',
    mp_kompakt: 'SMG-Compact',
    ak_74m: 'AK-74M',
    m4_karabiner: 'M4-Carbine',
    praezisionsgewehr: 'Precision Rifle',
    falke_70: 'Falcon-70',
    kampfmesser: 'Combat Knife',
    he_granate: 'Frag Grenade',
    rauch_granate: 'Smoke Grenade',
    c4_sprengsatz: 'C4 Explosive',
  },
};

export function getWeaponName(id: WeaponId, lang: Language): string {
  return WEAPON_NAMES[lang][id] ?? id;
}

const CATEGORY_EN: Record<string, string> = {
  Pistole: 'Pistol',
  MP: 'SMG',
  Sturmgewehr: 'Assault Rifle',
  Sniper: 'Sniper',
  Scharfschütze: 'Marksman',
  Nahkampf: 'Melee',
  Granate: 'Grenade',
  Rüstung: 'Armor',
  Verteidiger: 'Defenders',
};

export function getWeaponCategoryLabel(deCategory: string, lang: Language): string {
  if (lang === 'de') return deCategory;
  return CATEGORY_EN[deCategory] ?? deCategory;
}

export function getBuyItemLabel(
  item: { label: string; weaponId?: WeaponId; armorType?: 'kevlar' | 'helmet'; defuseKit?: boolean },
  lang: Language
): string {
  if (item.weaponId) return getWeaponName(item.weaponId, lang);
  if (item.armorType === 'kevlar') return lang === 'en' ? 'Kevlar Vest' : 'Kevlar-Weste';
  if (item.armorType === 'helmet') return lang === 'en' ? 'Kevlar + Helmet' : 'Kevlar + Helm';
  if (item.defuseKit) return lang === 'en' ? 'Defuse Kit' : 'Entschärfungskit';
  return item.label;
}

export const INVENTORY_GROUP_LABELS: Record<
  Language,
  Record<'PRIMÄRWAFFEN' | 'PISTOLEN' | 'NAHKAMPF', string>
> = {
  de: {
    PRIMÄRWAFFEN: 'PRIMÄRWAFFEN',
    PISTOLEN: 'PISTOLEN',
    NAHKAMPF: 'NAHKAMPF',
  },
  en: {
    PRIMÄRWAFFEN: 'PRIMARY WEAPONS',
    PISTOLEN: 'PISTOLS',
    NAHKAMPF: 'MELEE',
  },
};

// ============================================================================
// WEAPON SKINS
// ============================================================================
export interface LocalizedSkinText {
  name: string;
  category: string;
  description: string;
}

export const SKIN_TEXT: Record<Language, Record<SkinId, LocalizedSkinText>> = {
  de: {
    standard: {
      name: 'Standard',
      category: 'WERK',
      description: 'Originale Werkslackierung mit klassischem Stahl-, Holz- und Polymer-Finish.',
    },
    wald_tarn: {
      name: 'Wald-Tarn',
      category: 'TARNMUSTER',
      description: 'Klassisches 4-Farben-Waldtarnmuster in Oliv, Tannengrün, Braun und Khaki.',
    },
    wuesten_tarn: {
      name: 'Wüsten-Tarn',
      category: 'TARNMUSTER',
      description: 'Wüstentarnung in Sandfarben, Ocker und Schokobraun für trockene Einsatzgebiete.',
    },
    stadt_tarn: {
      name: 'Stadt-Tarn',
      category: 'TARNMUSTER',
      description: 'Digitales Stadttarnmuster in Schiefergrau, Aschweiß und Anthrazit.',
    },
    taktik_oliv: {
      name: 'Taktik-Oliv',
      category: 'LACKIERUNG',
      description: 'Matte Militär-Olivbeschichtung mit dezenter Gebrauchspatina.',
    },
    nachtschwarz: {
      name: 'Nachtschwarz',
      category: 'LACKIERUNG',
      description: 'Tiefmattes Tarn-Schwarz mit feiner taktischer Kohlefaser-Struktur.',
    },
    chrom_silber: {
      name: 'Chrom-Silber',
      category: 'METALLIC',
      description: 'Poliertes Chrom-Stahl-Finish mit gebürstetem Retro-Metallglanz.',
    },
    retro_gold: {
      name: 'Retro-Gold',
      category: 'METALLIC',
      description: 'Klassische Vergoldung im 90er-Arcade-Stil mit warmem Metallschimmer.',
    },
    gefechts_rot: {
      name: 'Gefechts-Rot',
      category: 'LACKIERUNG',
      description: 'Karmesinrote Gefechtslackierung mit mattschwarzen Diagonalstreifen.',
    },
  },
  en: {
    standard: {
      name: 'Standard',
      category: 'FACTORY',
      description: 'Original factory finish with classic steel, wood, and polymer details.',
    },
    wald_tarn: {
      name: 'Woodland Camo',
      category: 'CAMO',
      description: 'Classic 4-color woodland camouflage in olive, pine green, brown, and khaki.',
    },
    wuesten_tarn: {
      name: 'Desert Camo',
      category: 'CAMO',
      description: 'Desert camouflage in sand, ochre, and dark brown for arid combat zones.',
    },
    stadt_tarn: {
      name: 'Urban Camo',
      category: 'CAMO',
      description: 'Digital urban camouflage pattern in slate grey, ash white, and charcoal.',
    },
    taktik_oliv: {
      name: 'Tactical Olive',
      category: 'FINISH',
      description: 'Matte military olive drab coating with subtle field-wear patina.',
    },
    nachtschwarz: {
      name: 'Stealth Black',
      category: 'FINISH',
      description: 'Deep matte stealth black with fine tactical carbon-weave texture.',
    },
    chrom_silber: {
      name: 'Chrome Silver',
      category: 'METALLIC',
      description: 'Polished chrome-steel finish with brushed retro metallic sheen.',
    },
    retro_gold: {
      name: 'Retro Gold',
      category: 'METALLIC',
      description: 'Classic 90s arcade gold plating with warm metallic shimmer.',
    },
    gefechts_rot: {
      name: 'Combat Red',
      category: 'FINISH',
      description: 'Crimson tactical finish accented with matte black diagonal stripes.',
    },
  },
};

export function getSkinText(skinId: SkinId, lang: Language): LocalizedSkinText {
  return SKIN_TEXT[lang][skinId];
}

// ============================================================================
// MAP CALLOUTS
// ============================================================================
const CALLOUT_EN: Record<string, string> = {
  'BOMBENPLATZ A': 'BOMBSITE A',
  'BOMBENPLATZ B': 'BOMBSITE B',
  'ANGREIFER-SPAWN': 'ATTACKER SPAWN',
  'VERTEIDIGER-SPAWN': 'DEFENDER SPAWN',
  'OST-GASSE': 'EAST ALLEY',
  'A-TORHAUS': 'A GATEHOUSE',
  'A-KURZ': 'A SHORT',
  'A-OST-NISCHE': 'A EAST ALCOVE',
  'OST-NISCHE': 'EAST ALCOVE',
  'WEST-SCHLEICHGANG': 'WEST FLANK',
  'B-WACHSTUBE': 'B GUARDHOUSE',
  'B-DUNKELNISCHE': 'B DARK ALCOVE',
  'B-WEST-NISCHE': 'B WEST ALCOVE',
  'A-LANG': 'A LONG',
  'B-KATAKOMBEN': 'B CATACOMBS',
  'SÜD-BASAR': 'SOUTH BAZAAR',
  'CT-SCHLEUSE': 'CT AIRLOCK',
  MITTE: 'MID',
  'BOMBENPLATZ A (STEINHOF)': 'BOMBSITE A (STONE COURT)',
  'BOMBENPLATZ B (LAGERHOF)': 'BOMBSITE B (STORAGE YARD)',
  GASTHAUS: 'TAVERN',
  GEWÖLBEGANG: 'VAULT PASSAGE',
  'WEST-SEITENGANG': 'WEST SIDE PASSAGE',
  'B-FLANKE': 'B FLANK',
  'A-GASSE': 'A ALLEY',
  'B-LAGERHALLE': 'B WAREHOUSE',
  'B-HOF': 'B COURTYARD',
  BRUNNENPLATZ: 'FOUNTAIN SQUARE',
  'ARKADEN-MITTE': 'ARCADE MID',
  'BOMBENPLATZ A (KRANPLATZ)': 'BOMBSITE A (CRANE YARD)',
  'BOMBENPLATZ B (LAGERPIER)': 'BOMBSITE B (STORAGE PIER)',
  ZOLLHÄUSCHEN: 'CUSTOMS BOOTH',
  'ZOLL-VERBINDUNG OST': 'EAST CUSTOMS LINK',
  'ZOLL-GANG WEST': 'WEST CUSTOMS HALL',
  'WERKSTATT-GANG': 'WORKSHOP PASSAGE',
  'CONTAINER-LABYRINTH': 'CONTAINER MAZE',
  DOCKHALLE: 'DOCK HALL',
  LAGERPIER: 'STORAGE PIER',
  ZOLLBRÜCKE: 'CUSTOMS BRIDGE',
  'KAI-PROMENADE': 'QUAY PROMENADE',
  WÜSTENSTADT: 'DESERT TOWN',
  'ALTSTADT-HOF': 'OLD TOWN COURT',
  HAFEN: 'HARBOR',
};

export function translateCallout(deLabel: string, lang: Language): string {
  if (lang === 'de') return deLabel;
  return CALLOUT_EN[deLabel] ?? deLabel;
}

// ============================================================================
// GENERAL UI DICTIONARY
// ============================================================================
export interface UiStrings {
  langLabel: string;
  titleSub: string;
  titleModeTag: string;
  mapPrefix: string;
  selectMap: string;
  botDifficulty: string;
  weatherPrefix: string;
  weatherDynamic: string;
  weatherOff: string;
  joinAttackers: string;
  plantBombTag: string;
  joinDefenders: string;
  defuseBombTag: string;
  openInventory: string;
  skinsTag: string;
  footerControlsHtml: string;
  // Radar & HUD
  radarYou: string;
  radarTeam: string;
  radarEnemy: string;
  compassEast: string;
  yourTeam: string;
  teamShortAng: string;
  teamShortVer: string;
  teamFullAng: string;
  teamFullVer: string;
  roundWord: string;
  phaseFreeze: string;
  phaseLive: string;
  phaseEnd: string;
  // Vitals
  hpLabel: string;
  apLabel: string;
  armorHelmet: string;
  armorKevlar: string;
  armorNone: string;
  gearPlant: string;
  gearExplosive: string;
  gearDefuseKit: string;
  // Equipment
  slotPrimaryEmpty: string;
  slotSecondaryEmpty: string;
  emptyLabel: string;
  knifeName: string;
  meleeLabel: string;
  grenadesLabel: string;
  heShort: string;
  smokeShort: string;
  c4Name: string;
  defuseKitName: string;
  readyLabel: string;
  plantedLabel: string;
  kitActiveLabel: string;
  notOwnedLabel: string;
  // Pips & Status
  pipYou: string;
  pipEliminated: string;
  pipCarrier: string;
  pipDefuseKit: string;
  pipYouTitle: string;
  pipActive: string;
  // Bomb status pill
  bombPlantedSite: (site: string, kitHint: string) => string;
  kitHintReady: string;
  kitHintNone: string;
  bombDroppedRecover: string;
  bombDroppedSpotted: string;
  bombRemainingKit: string;
  bombRemainingNoKit: string;
  bombRemainingKitReady: string;
  bombRemainingNoKit6s: string;
  bombSitePlantHint: (site: string) => string;
  bombYouCarry: string;
  bombCarrierNamed: (name: string) => string;
  bombRemainingGeneric: string;
  // Prompts / Banners / Spectator
  pointerHint: string;
  spectatingFormat: (name: string) => string;
  eliminatedWait: string;
  killfeedHeadshot: string;
  // Action hints & progress
  hintOpenBuy: string;
  hintGrenadeControls: string;
  hintPlantBomb: (site: string) => string;
  hintDefuseKit: string;
  hintDefuseNoKit: string;
  progPlanting: string;
  progDefusingKit: string;
  progDefusing: string;
  progReloading: string;
  // Announcements
  announceRoundLive: (round: number) => string;
  announceBombPlantedSub: (site: string) => string;
  announceBombPlantedKicker: (site: string) => string;
  reasonAllDefElim: string;
  reasonAllAtkElim: string;
  reasonBombDefusedBy: (name: string) => string;
  reasonSiteDestroyed: (site: string) => string;
  reasonTimeExpired: string;
  // Buy menu
  buyMenuTitle: (mapCode: string) => string;
  buySkinPanelTitle: string;
  buyFooterHint: string;
  buyInventoryBtn: string;
  buyCloseBtn: string;
  buyOnlyDef: string;
  buyOnlyAtk: string;
  buyOwned: string;
  prevSkinTitle: string;
  nextSkinTitle: string;
  selectSkinTitle: string;
  // Inventory modal
  invTitle: string;
  invSub: string;
  invCloseBtn: string;
  invDragHint: string;
  invFinishPrefix: string;
  invApplyAll: string;
  invReset: string;
  // Scoreboard
  sbTitleFormat: (mapCode: string, diff: string, weather: string) => string;
  sbColPlayer: string;
  sbColStatus: string;
  sbColKills: string;
  sbColDeaths: string;
  sbColMoney: string;
  sbAlive: string;
  sbDead: string;
  playerName: string;
  // Match End
  matchVictoryKicker: string;
  matchDefeatKicker: string;
  matchAtkWinSub: string;
  matchDefWinSub: string;
  matchScoreFormat: (ang: number, ver: number) => string;
  btnRematch: string;
  btnMatchInventory: string;
  btnReturnMenu: string;
  // In-game menu (post team selection)
  hudMenuBtn: string;
  pauseTitle: (mapCode: string) => string;
  pauseSubFormat: (teamName: string, round: number) => string;
  pauseResume: string;
  pauseResumeTag: string;
  pauseInventory: string;
  pauseBuyMenu: string;
  pauseBuyTagReady: string;
  pauseBuyTagOutside: string;
  pauseReturnMenu: string;
  pauseReturnMenuTag: string;
}

export const UI_STRINGS: Record<Language, UiStrings> = {
  de: {
    langLabel: 'SPRACHE:',
    titleSub:
      'Rundenbasierter 5v5-Taktik-Shooter im Retro-Stil. Kein Respawn pro Runde. Wähle Karte und Team und kämpfe um Bombenplatz A und B.',
    titleModeTag: '5v5 BOMBENENTSCHÄRFUNG',
    mapPrefix: 'KARTE',
    selectMap: 'KARTE WÄHLEN:',
    botDifficulty: 'BOT-SCHWIERIGKEIT:',
    weatherPrefix: 'WETTER:',
    weatherDynamic: 'DYNAMISCH',
    weatherOff: 'AUS (KLAR)',
    joinAttackers: '1. ANGREIFER BEITRETEN',
    plantBombTag: 'BOMBE LEGEN',
    joinDefenders: '2. VERTEIDIGER BEITRETEN',
    defuseBombTag: 'ENTSCHÄRFEN',
    openInventory: '3. INVENTAR & SKINS',
    skinsTag: 'LACKIERUNGEN [I]',
    footerControlsHtml: [
      '<span><b>WASD</b> Bewegen</span>',
      '<span><b>MAUS</b> Zielen/Feuern</span>',
      '<span><b>RECHTSKLICK</b> Zoom / Kurzwurf</span>',
      '<span><b>SHIFT</b> Schleichen</span>',
      '<span><b>STRG</b> Ducken</span>',
      '<span><b>R</b> Nachladen</span>',
      '<span><b>1-5</b> Waffen (4: Granaten)</span>',
      '<span><b>B</b> Kaufmenü</span>',
      '<span><b>I</b> Inventar</span>',
      '<span><b>ESC</b> Menü</span>',
      '<span><b>E</b> Bombe</span>',
      '<span><b>TAB</b> Punkte</span>',
    ].join(''),
    radarYou: 'DU',
    radarTeam: 'TEAM',
    radarEnemy: 'FEIND',
    compassEast: 'O',
    yourTeam: 'DEIN TEAM',
    teamShortAng: 'ANG',
    teamShortVer: 'VER',
    teamFullAng: 'ANGREIFER',
    teamFullVer: 'VERTEIDIGER',
    roundWord: 'RUNDE',
    phaseFreeze: 'VORBEREITUNG',
    phaseLive: 'GEFECHT',
    phaseEnd: 'ENDE',
    hpLabel: 'LP',
    apLabel: 'RÜST',
    armorHelmet: 'KEVLAR + HELM',
    armorKevlar: 'KEVLAR-WESTE',
    armorNone: 'KEINE RÜSTUNG',
    gearPlant: '[E] LEGEN',
    gearExplosive: 'SPRENGSATZ',
    gearDefuseKit: 'ENTSCHÄRFER (3s)',
    slotPrimaryEmpty: '— PRIMÄRWAFFE —',
    slotSecondaryEmpty: '— SEKUNDÄR —',
    emptyLabel: 'LEER',
    knifeName: 'KAMPFMESSER',
    meleeLabel: 'NAHKAMPF',
    grenadesLabel: 'GRANATEN',
    heShort: 'SPL',
    smokeShort: 'RAUCH',
    c4Name: 'C4-SPRENGSATZ',
    defuseKitName: 'ENTSCHÄRFUNGSKIT',
    readyLabel: 'BEREIT',
    plantedLabel: 'GELEGT',
    kitActiveLabel: 'AKTIV (3s)',
    notOwnedLabel: 'NICHT GEKAUFT',
    pipYou: 'DU',
    pipEliminated: 'Ausgeschieden',
    pipCarrier: 'Bombenträger',
    pipDefuseKit: 'Entschärfungskit',
    pipYouTitle: 'Du',
    pipActive: 'Aktiv',
    bombPlantedSite: (site, kitHint) => `[C4] BOMBE GELEGT — PLATZ ${site}${kitHint}`,
    kitHintReady: ' · KIT BEREIT',
    kitHintNone: ' · OHNE KIT',
    bombDroppedRecover: '[C4] BOMBE FALLENGELASSEN — BERGEN!',
    bombDroppedSpotted: '[C4] BOMBE GESICHTET (AM BODEN)',
    bombRemainingKit: 'BOMBE: 1 VERBLEIBEND · KIT (3s)',
    bombRemainingNoKit: 'BOMBE: 1 VERBLEIBEND · OHNE KIT',
    bombRemainingKitReady: 'BOMBE: 1 VERBLEIBEND · KIT BEREIT (3s)',
    bombRemainingNoKit6s: 'BOMBE: 1 VERBLEIBEND · OHNE KIT (6s)',
    bombSitePlantHint: (site) => `[C4] PLATZ ${site}: [E] BOMBE LEGEN`,
    bombYouCarry: '[C4] DU TRÄGST DIE BOMBE (1 VERBLEIBEND)',
    bombCarrierNamed: (name) => `[C4] TRÄGER: ${name}`,
    bombRemainingGeneric: '[C4] BOMBE: 1 VERBLEIBEND',
    pointerHint: 'KLICKEN ZUM ZIELEN (MAUS SPERREN)',
    spectatingFormat: (name) => `ZUSCHAUER-MODUS: ${name} — KLICK FÜR WECHSEL`,
    eliminatedWait: 'AUSGESCHIEDEN — WARTE AUF NÄCHSTE RUNDE',
    killfeedHeadshot: '[KOPF]',
    hintOpenBuy: '[B] KAUFMENÜ ÖFFNEN (KAUFZONE)',
    hintGrenadeControls: '[LINKS] WURF  //  [RECHTS] KURZWURF  //  [4] WECHSELN',
    hintPlantBomb: (site) => `[E] HALTEN: BOMBE AUF PLATZ ${site} LEGEN`,
    hintDefuseKit: '[E] HALTEN: BOMBE ENTSCHÄRFEN (KIT: 3s)',
    hintDefuseNoKit: '[E] HALTEN: BOMBE ENTSCHÄRFEN (6s)',
    progPlanting: 'BOMBE WIRD GELEGT...',
    progDefusingKit: 'BOMBE WIRD ENTSCHÄRFT (KIT)...',
    progDefusing: 'BOMBE WIRD ENTSCHÄRFT...',
    progReloading: 'NACHLADEN...',
    announceRoundLive: (round) => `RUNDE ${round} GESTARTET · GEFECHT FREIGEGEBEN`,
    announceBombPlantedSub: (site) => `BOMBE GELEGT (PLATZ ${site}) · 35 SEKUNDEN BIS DETONATION`,
    announceBombPlantedKicker: (site) => `ALERT // C4 PLATZ ${site}`,
    reasonAllDefElim: 'ALLE VERTEIDIGER ELIMINIERT',
    reasonAllAtkElim: 'ALLE ANGREIFER ELIMINIERT',
    reasonBombDefusedBy: (name) => `BOMBE ENTSCHÄRFT VON ${name}`,
    reasonSiteDestroyed: (site) => `BOMBENPLATZ ${site} ZERSTÖRT`,
    reasonTimeExpired: 'ZEIT ABGELAUFEN',
    buyMenuTitle: (mapCode) => `KAUFMENÜ (${mapCode})`,
    buySkinPanelTitle: 'TARNMUSTER / LACKIERUNG:',
    buyFooterHint: 'TASTEN 1-0, K ZUM KAUFEN · ◀/▶ FÜR TARNMUSTER',
    buyInventoryBtn: '[I] INVENTAR',
    buyCloseBtn: '[B / ESC] SCHLIESSEN',
    buyOnlyDef: 'NUR VER',
    buyOnlyAtk: 'NUR ANG',
    buyOwned: 'BESITZ',
    prevSkinTitle: 'Vorherige Lackierung',
    nextSkinTitle: 'Nächste Lackierung',
    selectSkinTitle: 'Tarnmuster / Lackierung auswählen',
    invTitle: 'INVENTAR // WAFFEN-LACKIERUNGEN',
    invSub: 'Wähle eine Waffe und rüste klassische Tarnmuster oder Sonderlackierungen aus.',
    invCloseBtn: '[ESC / I] SCHLIESSEN',
    invDragHint: 'ZIEHEN ZUM DREHEN',
    invFinishPrefix: 'LACKIERUNG:',
    invApplyAll: 'AUF ALLE WAFFEN',
    invReset: 'ZURÜCKSETZEN',
    sbTitleFormat: (mapCode, diff, weather) =>
      `Strike:RetroDuell — ${mapCode} // BOTS: ${diff} // WETTER: ${weather}`,
    sbColPlayer: 'SPIELER',
    sbColStatus: 'STATUS',
    sbColKills: 'KILLS',
    sbColDeaths: 'TODE',
    sbColMoney: 'GELD',
    sbAlive: 'LEBT',
    sbDead: 'TOT',
    playerName: 'DU (SPIELER)',
    matchVictoryKicker: 'VICTORY // MATCH GEWONNEN',
    matchDefeatKicker: 'DEFEAT // MATCH VERLOREN',
    matchAtkWinSub: 'ANGREIFER GEWINNEN DAS MATCH',
    matchDefWinSub: 'VERTEIDIGER GEWINNEN DAS MATCH',
    matchScoreFormat: (ang, ver) => `ANGREIFER ${ang} : ${ver} VERTEIDIGER`,
    btnRematch: 'NEUES MATCH STARTEN',
    btnMatchInventory: 'INVENTAR & SKINS',
    btnReturnMenu: 'KARTE / TEAM WÄHLEN',
    hudMenuBtn: '[ESC] MENÜ',
    pauseTitle: (mapCode) => `MENÜ // ${mapCode}`,
    pauseSubFormat: (teamName, round) => `TEAM: ${teamName} · RUNDE ${round}`,
    pauseResume: '1. WEITERSPIELEN',
    pauseResumeTag: 'ZURÜCK [ESC]',
    pauseInventory: '2. INVENTAR & SKINS',
    pauseBuyMenu: '3. KAUFMENÜ',
    pauseBuyTagReady: 'KAUFZONE [B]',
    pauseBuyTagOutside: 'NUR IN KAUFZONE',
    pauseReturnMenu: '4. KARTE / TEAM WECHSELN',
    pauseReturnMenuTag: 'HAUPTMENÜ',
  },
  en: {
    langLabel: 'LANGUAGE:',
    titleSub:
      'Round-based 5v5 retro tactical shooter. No respawn per round. Choose your map and team and fight over Bombsites A and B.',
    titleModeTag: '5v5 BOMB DEFUSAL',
    mapPrefix: 'MAP',
    selectMap: 'SELECT MAP:',
    botDifficulty: 'BOT DIFFICULTY:',
    weatherPrefix: 'WEATHER:',
    weatherDynamic: 'DYNAMIC',
    weatherOff: 'OFF (CLEAR)',
    joinAttackers: '1. JOIN ATTACKERS',
    plantBombTag: 'PLANT BOMB',
    joinDefenders: '2. JOIN DEFENDERS',
    defuseBombTag: 'DEFUSE BOMB',
    openInventory: '3. INVENTORY & SKINS',
    skinsTag: 'WEAPON FINISHES [I]',
    footerControlsHtml: [
      '<span><b>WASD</b> Move</span>',
      '<span><b>MOUSE</b> Aim/Fire</span>',
      '<span><b>RIGHT-CLICK</b> Scope / Short Toss</span>',
      '<span><b>SHIFT</b> Walk</span>',
      '<span><b>CTRL</b> Crouch</span>',
      '<span><b>R</b> Reload</span>',
      '<span><b>1-5</b> Weapons (4: Grenades)</span>',
      '<span><b>B</b> Buy Menu</span>',
      '<span><b>I</b> Inventory</span>',
      '<span><b>ESC</b> Menu</span>',
      '<span><b>E</b> Bomb</span>',
      '<span><b>TAB</b> Scoreboard</span>',
    ].join(''),
    radarYou: 'YOU',
    radarTeam: 'TEAM',
    radarEnemy: 'ENEMY',
    compassEast: 'E',
    yourTeam: 'YOUR TEAM',
    teamShortAng: 'ATK',
    teamShortVer: 'DEF',
    teamFullAng: 'ATTACKERS',
    teamFullVer: 'DEFENDERS',
    roundWord: 'ROUND',
    phaseFreeze: 'FREEZETIME',
    phaseLive: 'LIVE',
    phaseEnd: 'END',
    hpLabel: 'HP',
    apLabel: 'AP',
    armorHelmet: 'KEVLAR + HELMET',
    armorKevlar: 'KEVLAR VEST',
    armorNone: 'NO ARMOR',
    gearPlant: '[E] PLANT',
    gearExplosive: 'EXPLOSIVE',
    gearDefuseKit: 'DEFUSE KIT (3s)',
    slotPrimaryEmpty: '— PRIMARY —',
    slotSecondaryEmpty: '— SECONDARY —',
    emptyLabel: 'EMPTY',
    knifeName: 'COMBAT KNIFE',
    meleeLabel: 'MELEE',
    grenadesLabel: 'GRENADES',
    heShort: 'HE',
    smokeShort: 'SMK',
    c4Name: 'C4 EXPLOSIVE',
    defuseKitName: 'DEFUSE KIT',
    readyLabel: 'READY',
    plantedLabel: 'PLANTED',
    kitActiveLabel: 'ACTIVE (3s)',
    notOwnedLabel: 'NOT OWNED',
    pipYou: 'YOU',
    pipEliminated: 'Eliminated',
    pipCarrier: 'Bomb Carrier',
    pipDefuseKit: 'Defuse Kit',
    pipYouTitle: 'You',
    pipActive: 'Active',
    bombPlantedSite: (site, kitHint) => `[C4] BOMB PLANTED — SITE ${site}${kitHint}`,
    kitHintReady: ' · KIT READY',
    kitHintNone: ' · NO KIT',
    bombDroppedRecover: '[C4] BOMB DROPPED — RECOVER!',
    bombDroppedSpotted: '[C4] BOMB SPOTTED (DROPPED)',
    bombRemainingKit: 'BOMB: 1 REMAINING · KIT (3s)',
    bombRemainingNoKit: 'BOMB: 1 REMAINING · NO KIT',
    bombRemainingKitReady: 'BOMB: 1 REMAINING · KIT READY (3s)',
    bombRemainingNoKit6s: 'BOMB: 1 REMAINING · NO KIT (6s)',
    bombSitePlantHint: (site) => `[C4] SITE ${site}: [E] PLANT BOMB`,
    bombYouCarry: '[C4] YOU CARRY THE BOMB (1 REMAINING)',
    bombCarrierNamed: (name) => `[C4] CARRIER: ${name}`,
    bombRemainingGeneric: '[C4] BOMB: 1 REMAINING',
    pointerHint: 'CLICK TO AIM (LOCK MOUSE)',
    spectatingFormat: (name) => `SPECTATING: ${name} — CLICK TO SWITCH`,
    eliminatedWait: 'ELIMINATED — WAITING FOR NEXT ROUND',
    killfeedHeadshot: '[HS]',
    hintOpenBuy: '[B] OPEN BUY MENU (BUY ZONE)',
    hintGrenadeControls: '[LMB] THROW  //  [RMB] SHORT TOSS  //  [4] CYCLE',
    hintPlantBomb: (site) => `HOLD [E]: PLANT BOMB AT SITE ${site}`,
    hintDefuseKit: 'HOLD [E]: DEFUSE BOMB (KIT: 3s)',
    hintDefuseNoKit: 'HOLD [E]: DEFUSE BOMB (6s)',
    progPlanting: 'PLANTING BOMB...',
    progDefusingKit: 'DEFUSING BOMB (KIT)...',
    progDefusing: 'DEFUSING BOMB...',
    progReloading: 'RELOADING...',
    announceRoundLive: (round) => `ROUND ${round} STARTED · LIVE`,
    announceBombPlantedSub: (site) => `BOMB PLANTED (SITE ${site}) · 35 SECONDS TO DETONATION`,
    announceBombPlantedKicker: (site) => `ALERT // C4 SITE ${site}`,
    reasonAllDefElim: 'ALL DEFENDERS ELIMINATED',
    reasonAllAtkElim: 'ALL ATTACKERS ELIMINATED',
    reasonBombDefusedBy: (name) => `BOMB DEFUSED BY ${name}`,
    reasonSiteDestroyed: (site) => `BOMBSITE ${site} DESTROYED`,
    reasonTimeExpired: 'TIME EXPIRED',
    buyMenuTitle: (mapCode) => `BUY MENU (${mapCode})`,
    buySkinPanelTitle: 'CAMO / FINISH:',
    buyFooterHint: 'KEYS 1-0, K TO BUY · ◀/▶ FOR SKINS',
    buyInventoryBtn: '[I] INVENTORY',
    buyCloseBtn: '[B / ESC] CLOSE',
    buyOnlyDef: 'DEF ONLY',
    buyOnlyAtk: 'ATK ONLY',
    buyOwned: 'OWNED',
    prevSkinTitle: 'Previous finish',
    nextSkinTitle: 'Next finish',
    selectSkinTitle: 'Select camo / finish',
    invTitle: 'INVENTORY // WEAPON SKINS',
    invSub: 'Select a weapon and equip classic camo patterns or custom finishes.',
    invCloseBtn: '[ESC / I] CLOSE',
    invDragHint: 'DRAG TO ROTATE',
    invFinishPrefix: 'FINISH:',
    invApplyAll: 'APPLY TO ALL WEAPONS',
    invReset: 'RESET ALL',
    sbTitleFormat: (mapCode, diff, weather) =>
      `Strike:RetroDuell — ${mapCode} // BOTS: ${diff} // WEATHER: ${weather}`,
    sbColPlayer: 'PLAYER',
    sbColStatus: 'STATUS',
    sbColKills: 'KILLS',
    sbColDeaths: 'DEATHS',
    sbColMoney: 'MONEY',
    sbAlive: 'ALIVE',
    sbDead: 'DEAD',
    playerName: 'YOU (PLAYER)',
    matchVictoryKicker: 'VICTORY // MATCH WON',
    matchDefeatKicker: 'DEFEAT // MATCH LOST',
    matchAtkWinSub: 'ATTACKERS WIN THE MATCH',
    matchDefWinSub: 'DEFENDERS WIN THE MATCH',
    matchScoreFormat: (ang, ver) => `ATTACKERS ${ang} : ${ver} DEFENDERS`,
    btnRematch: 'START NEW MATCH',
    btnMatchInventory: 'INVENTORY & SKINS',
    btnReturnMenu: 'CHANGE MAP / TEAM',
    hudMenuBtn: '[ESC] MENU',
    pauseTitle: (mapCode) => `MENU // ${mapCode}`,
    pauseSubFormat: (teamName, round) => `TEAM: ${teamName} · ROUND ${round}`,
    pauseResume: '1. RESUME MATCH',
    pauseResumeTag: 'BACK [ESC]',
    pauseInventory: '2. INVENTORY & SKINS',
    pauseBuyMenu: '3. BUY MENU',
    pauseBuyTagReady: 'BUY ZONE [B]',
    pauseBuyTagOutside: 'BUY ZONE ONLY',
    pauseReturnMenu: '4. CHANGE MAP / TEAM',
    pauseReturnMenuTag: 'MAIN MENU',
  },
};

export function getTeamFullName(team: Team, lang: Language): string {
  return team === 'angreifer' ? UI_STRINGS[lang].teamFullAng : UI_STRINGS[lang].teamFullVer;
}
