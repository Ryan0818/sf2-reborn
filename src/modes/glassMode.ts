import { ModeDef } from './types';
import { GameRules, LoadoutConfig, PlayerState, Team, WeaponId } from '../types';

export const GLASS_MODE: ModeDef = {
  id: 'glass',
  name: 'Glass Mode',
  zhName: '經典玻璃模式',
  shortTag: 'GLASS',
  description: '致敬台服《鏡面世界》！腳踩紅光警示、三階破裂粉碎、移動彈跳墊回彈、空中踩頭秒殺與問號補給箱！最後 20 秒進入 Sudden Death 外圍逐圈崩塌！',
  defaultMap: 'glass_world',
  isRoundBased: true,
  allowRespawn: false,
  respawnDelayMs: 0,
  spawnShieldMs: 0,
  usesGlass: true,
  usesMysteryBoxes: true,
  usesBomb: false,
  suddenDeathSec: 20,
  buildSlots: (loadout: LoadoutConfig, rules: GameRules, _team: Team): PlayerState['slots'] => {
    if (rules.glassAllowAllWeapons) {
      return {
        1: loadout.primary,
        2: loadout.secondary,
        3: loadout.melee,
        4: 'm67',
        5: null,
      };
    }
    return {
      1: null,
      2: 'm92fs',
      3: loadout.melee,
      4: rules.infiniteGrenades ? 'm67' : null,
      5: null,
    };
  },
  getStartWeapon: (slots: PlayerState['slots']): WeaponId => {
    return slots[1] ?? slots[2] ?? slots[3] ?? 'm92fs';
  },
};
