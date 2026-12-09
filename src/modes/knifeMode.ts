import { ModeDef } from './types';
import { GameRules, LoadoutConfig, PlayerState, Team, WeaponId } from '../types';

export const KNIFE_MODE: ModeDef = {
  id: 'knife',
  name: 'Knife Only',
  zhName: '純小刀近戰戰',
  shortTag: 'KNIFE',
  description: '純粹走位、距離拉扯、右鍵重刺與背後背刺一擊必殺對決！10 分鐘限時＋3 秒無敵復活護盾！',
  defaultMap: 'desert_camp',
  isRoundBased: false,
  allowRespawn: true,
  respawnDelayMs: 2200,
  spawnShieldMs: 3000,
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
