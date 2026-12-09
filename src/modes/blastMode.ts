import { ModeDef } from './types';
import { GameRules, LoadoutConfig, PlayerState, Team, WeaponId } from '../types';

export const BLAST_MODE: ModeDef = {
  id: 'blast',
  name: 'Blast Mode',
  zhName: '經典爆破模式',
  shortTag: 'BLAST',
  description: '原廠規則還原爆破模式！每回合 2:30，紅隊於 A / B 點按住 E 安裝 C4（3 秒安裝、30 秒引爆，帶包陣亡會掉落原地供隊友拾取），藍隊按住 E 拆除（7 秒），支援半場攻守互換！',
  defaultMap: 'desert_camp',
  isRoundBased: true,
  allowRespawn: false,
  respawnDelayMs: 0,
  spawnShieldMs: 0,
  usesGlass: false,
  usesMysteryBoxes: false,
  usesBomb: true,
  suddenDeathSec: 20,
  buildSlots: (loadout: LoadoutConfig, _rules: GameRules, _team: Team): PlayerState['slots'] => ({
    1: loadout.primary,
    2: loadout.secondary,
    3: loadout.melee,
    4: 'm67',
    5: null,
  }),
  getStartWeapon: (slots: PlayerState['slots']): WeaponId => slots[1] ?? 'm4a1',
};
