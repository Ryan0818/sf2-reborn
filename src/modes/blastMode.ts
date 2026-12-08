import { ModeDef } from './types';
import { GameRules, LoadoutConfig, PlayerState, Team, WeaponId } from '../types';

export const BLAST_MODE: ModeDef = {
  id: 'blast',
  name: 'Blast Mode',
  zhName: '經典爆破模式',
  shortTag: 'BLAST',
  description: '回合制戰術攻防！紅隊進攻於 A / B 爆破點按住 E 安裝 C4（3 秒安裝、35 秒引爆），藍隊防守並按住 E 拆除（4 秒拆除）！',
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
