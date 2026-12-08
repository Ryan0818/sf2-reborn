import { GameModeId, GameRules, LoadoutConfig, MapId, PlayerState, Team, WeaponId } from '../types';

export interface ModeDef {
  id: GameModeId;
  name: string;
  zhName: string;
  shortTag: string;
  description: string;
  defaultMap: MapId;
  isRoundBased: boolean;
  allowRespawn: boolean;
  respawnDelayMs: number;
  spawnShieldMs: number;
  usesGlass: boolean;
  usesMysteryBoxes: boolean;
  usesBomb: boolean;
  suddenDeathSec: number; // trigger climax / glass collapse when <= this remaining
  buildSlots: (loadout: LoadoutConfig, rules: GameRules, team: Team) => PlayerState['slots'];
  getStartWeapon: (slots: PlayerState['slots']) => WeaponId;
}
