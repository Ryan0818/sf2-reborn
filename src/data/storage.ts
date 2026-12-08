import {
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  GameRules,
  LoadoutConfig,
  PlayerSettings,
  SkinId,
} from '../types';

const KEYS = {
  settings: 'sf2reborn_settings_v1',
  loadout: 'sf2reborn_loadout_v1',
  progress: 'sf2reborn_progress_v1',
  rules: 'sf2reborn_rules_v1',
};

export interface PlayerProgress {
  xp: number;
  spPoints: number; // Unlimited free refill virtual currency for fun gacha spins
  unlockedSkins: SkinId[];
  gachaSpins: number;
  fullUnlockEnabled: boolean;
}

export const DEFAULT_LOADOUT: LoadoutConfig = {
  primary: 'm4a1',
  secondary: 'deagle',
  melee: 'kukri',
  weaponSkins: {
    m4a1: 'golden_dragon',
    cz700: 'thunderbolt',
    m200: 'phantom_reaper',
    ak103: 'crimson_gt',
    deagle: 'golden_dragon',
    m92fs: 'sakura_snow',
    kukri: 'golden_dragon',
  },
  defaultSkin: 'golden_dragon',
  character: 'seal_heavy',
  rankOverride: 11, // Default Five-Star General enabled in full-unlock mode; user can pick any rank!
};

export const DEFAULT_PROGRESS: PlayerProgress = {
  xp: 0,
  spPoints: 999900,
  unlockedSkins: ['standard', 'golden_dragon', 'crimson_gt', 'thunderbolt'],
  gachaSpins: 0,
  fullUnlockEnabled: true, // 100% free full unlock enabled by default!
};

export function loadSettings(): PlayerSettings {
  try {
    const raw = localStorage.getItem(KEYS.settings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: PlayerSettings): void {
  try {
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadLoadout(): LoadoutConfig {
  try {
    const raw = localStorage.getItem(KEYS.loadout);
    if (!raw) return { ...DEFAULT_LOADOUT, weaponSkins: { ...DEFAULT_LOADOUT.weaponSkins } };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_LOADOUT,
      ...parsed,
      weaponSkins: { ...DEFAULT_LOADOUT.weaponSkins, ...(parsed.weaponSkins || {}) },
    };
  } catch {
    return { ...DEFAULT_LOADOUT, weaponSkins: { ...DEFAULT_LOADOUT.weaponSkins } };
  }
}

export function saveLoadout(loadout: LoadoutConfig): void {
  try {
    localStorage.setItem(KEYS.loadout, JSON.stringify(loadout));
  } catch {
    // ignore
  }
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(KEYS.progress);
    if (!raw) return { ...DEFAULT_PROGRESS, unlockedSkins: [...DEFAULT_PROGRESS.unlockedSkins] };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      unlockedSkins: Array.isArray(parsed.unlockedSkins) ? parsed.unlockedSkins : [...DEFAULT_PROGRESS.unlockedSkins],
    };
  } catch {
    return { ...DEFAULT_PROGRESS, unlockedSkins: [...DEFAULT_PROGRESS.unlockedSkins] };
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(KEYS.progress, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

export function loadRules(): GameRules {
  try {
    const raw = localStorage.getItem(KEYS.rules);
    if (!raw) return { ...DEFAULT_RULES };
    return { ...DEFAULT_RULES, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_RULES };
  }
}

export function saveRules(rules: GameRules): void {
  try {
    localStorage.setItem(KEYS.rules, JSON.stringify(rules));
  } catch {
    // ignore
  }
}
