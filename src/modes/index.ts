import { GameModeId } from '../types';
import { ModeDef } from './types';
import { GLASS_MODE } from './glassMode';
import { TDM_MODE } from './tdmMode';
import { SNIPER_MODE } from './sniperMode';
import { BLAST_MODE } from './blastMode';
import { KNIFE_MODE } from './knifeMode';

export type { ModeDef };

export const MODES: Record<GameModeId, ModeDef> = {
  glass: GLASS_MODE,
  tdm: TDM_MODE,
  sniper: SNIPER_MODE,
  blast: BLAST_MODE,
  knife: KNIFE_MODE,
};

export const MODE_LIST: ModeDef[] = Object.values(MODES);

export function getModeDef(id: GameModeId): ModeDef {
  return MODES[id] ?? GLASS_MODE;
}
