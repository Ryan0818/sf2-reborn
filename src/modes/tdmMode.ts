import { ModeDef } from './types';
import { GameRules, LoadoutConfig, PlayerState, Team, WeaponId } from '../types';

export const TDM_MODE: ModeDef = {
  id: 'tdm',
  name: 'Team Deathmatch',
  zhName: '團隊死鬥',
  shortTag: 'TDM',
  description: '紅藍兩隊高節奏正面交火！先達目標擊殺數或 10 分鐘最高分勝出。2.5 秒復活並享 3 秒無敵護盾（開火即解除），按 B 鍵隨時切換下次復活配裝。',
  defaultMap: 'desert_camp',
  isRoundBased: false,
  allowRespawn: true,
  respawnDelayMs: 2500,
  spawnShieldMs: 3000,
  usesGlass: false,
  usesMysteryBoxes: false,
  usesBomb: false,
  suddenDeathSec: 25,
  buildSlots: (loadout: LoadoutConfig, _rules: GameRules, _team: Team): PlayerState['slots'] => ({
    1: loadout.primary,
    2: loadout.secondary,
    3: loadout.melee,
    4: 'm67',
    5: null,
  }),
  getStartWeapon: (slots: PlayerState['slots']): WeaponId => slots[1] ?? 'm4a1',
};
