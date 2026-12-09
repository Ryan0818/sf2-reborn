import { ModeDef } from './types';
import { GameRules, LoadoutConfig, PlayerState, Team, WeaponId } from '../types';

export const GLASS_MODE: ModeDef = {
  id: 'glass',
  name: 'Glass Mode',
  zhName: '經典玻璃模式',
  shortTag: 'GLASS',
  description: '原廠規則還原《鏡面世界》！三層玻璃、開局 M92FS 手槍、踩踏亮紅光、移動彈跳墊（撞頭需抬頭射破玻璃）、空中踩頭秒殺、問號補給箱！每回合 2:30，最後 30 秒 Sudden Death 外圍逐圈崩塌！',
  defaultMap: 'glass_world',
  isRoundBased: true,
  allowRespawn: false,
  respawnDelayMs: 0,
  spawnShieldMs: 0,
  usesGlass: true,
  usesMysteryBoxes: true,
  usesBomb: false,
  suddenDeathSec: 30,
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
