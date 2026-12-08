import { ModeDef } from './types';
import { GameRules, LoadoutConfig, PlayerState, Team, WeaponId } from '../types';

export const KNIFE_MODE: ModeDef = {
  id: 'knife',
  name: 'Knife Only',
  zhName: '純小刀近戰戰',
  shortTag: 'KNIFE',
  description: '純粹走位、距離拉扯與右鍵重刺秒殺對決！支援 M9 戰術軍刀與廓爾喀彎刀！',
  defaultMap: 'desert_camp',
  isRoundBased: false,
  allowRespawn: true,
  respawnDelayMs: 2200,
  spawnShieldMs: 2500,
  usesGlass: false,
  usesMysteryBoxes: false,
  usesBomb: false,
  suddenDeathSec: 20,
  buildSlots: (loadout: LoadoutConfig, _rules: GameRules, _team: Team): PlayerState['slots'] => ({
    1: null,
    2: null,
    3: loadout.melee,
    4: null,
    5: null,
  }),
  getStartWeapon: (slots: PlayerState['slots']): WeaponId => slots[3] ?? 'kukri',
};
