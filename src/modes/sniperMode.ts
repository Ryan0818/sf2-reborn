import { ModeDef } from './types';
import { GameRules, LoadoutConfig, PlayerState, Team, WeaponId } from '../types';

export const SNIPER_MODE: ModeDef = {
  id: 'sniper',
  name: 'Sniper Only',
  zhName: '純狙擊瞬狙戰',
  shortTag: 'SNIPER',
  description: '致敬 SF2 極致瞬狙對決！限定 CZ700 / CheyTac M200 與近戰軍刀，頭 250 / 軀幹 115 / 四肢 85，105ms 滿精度瞬鏡＋經典 Q 鍵快切刀取消拉栓！',
  defaultMap: 'sniper_towers',
  isRoundBased: false,
  allowRespawn: true,
  respawnDelayMs: 2500,
  spawnShieldMs: 3000,
  usesGlass: false,
  usesMysteryBoxes: false,
  usesBomb: false,
  suddenDeathSec: 25,
  buildSlots: (loadout: LoadoutConfig, _rules: GameRules, _team: Team): PlayerState['slots'] => {
    const sniper: WeaponId = loadout.primary === 'm200' || loadout.primary === 'cz700' ? loadout.primary : 'cz700';
    return {
      1: sniper,
      2: null,
      3: loadout.melee,
      4: null,
      5: null,
    };
  },
  getStartWeapon: (slots: PlayerState['slots']): WeaponId => slots[1] ?? 'cz700',
};
