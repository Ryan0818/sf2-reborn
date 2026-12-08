import { CharacterId } from '../types';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  zhName: string;
  tagline: string;
  headStyle: 'nvg_helmet' | 'arctic_hood' | 'ponytail_shades' | 'resort_shades' | 'cyber_visor' | 'reaper_skull';
  skinTone: string;
  torsoColor: string;
  vestColor: string;
  pantsColor: string;
  bootsColor: string;
  helmetColor: string;
  accentColor: string;
  visorGlow?: string;
  // First-person arms/gloves appearance!
  fpSleeveColor: string;
  fpSleeveTrim: string;
  fpGloveColor: string;
  fpFingerless?: boolean;
  fpWristAccent?: string;
  slimBody?: boolean;
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  seal_heavy: {
    id: 'seal_heavy',
    name: 'SEAL Heavy',
    zhName: '海豹重裝特勤',
    tagline: '夜視鏡頭盔、重裝防彈背心與黑色戰術手套。',
    headStyle: 'nvg_helmet',
    skinTone: '#d4a17e',
    torsoColor: '#2d3740',
    vestColor: '#1a2027',
    pantsColor: '#29323b',
    bootsColor: '#15181c',
    helmetColor: '#222a30',
    accentColor: '#4ade80',
    visorGlow: '#22c55e',
    fpSleeveColor: '#2c3640',
    fpSleeveTrim: '#1c232b',
    fpGloveColor: '#181a1f',
  },
  arctic_ghost: {
    id: 'arctic_ghost',
    name: 'Arctic Ghost',
    zhName: '雪地幽靈突擊兵',
    tagline: '極地迷彩兜帽、骷髏戰術面罩與灰白保暖手套。',
    headStyle: 'arctic_hood',
    skinTone: '#d8b094',
    torsoColor: '#cfd8e3',
    vestColor: '#6b7b8f',
    pantsColor: '#b8c5d4',
    bootsColor: '#2c3440',
    helmetColor: '#dde5ee',
    accentColor: '#94a3b8',
    fpSleeveColor: '#ced7e2',
    fpSleeveTrim: '#8b99ab',
    fpGloveColor: '#aeb9c7',
  },
  shadow_agent: {
    id: 'shadow_agent',
    name: 'Shadow Agent',
    zhName: '暗夜墨鏡女特務',
    tagline: '俐落高馬尾、反光墨鏡、黑紅修身戰術服與黑色露指皮手套。',
    headStyle: 'ponytail_shades',
    skinTone: '#e8bea4',
    torsoColor: '#1b1b22',
    vestColor: '#8f1d2c',
    pantsColor: '#17171d',
    bootsColor: '#121216',
    helmetColor: '#1c1618',
    accentColor: '#e11d48',
    fpSleeveColor: '#1b1b22',
    fpSleeveTrim: '#be123c',
    fpGloveColor: '#16161a',
    fpFingerless: true,
    slimBody: true,
  },
  summer_resort: {
    id: 'summer_resort',
    name: 'Summer Resort',
    zhName: '夏日度假特務',
    tagline: '時尚太陽眼鏡、清爽藍白度假裝與手腕飾環，經典趣味反差！',
    headStyle: 'resort_shades',
    skinTone: '#dfa983',
    torsoColor: '#0ea5e9',
    vestColor: '#f8fafc',
    pantsColor: '#e2e8f0',
    bootsColor: '#0284c7',
    helmetColor: '#3b2416',
    accentColor: '#f59e0b',
    fpSleeveColor: '#dfa983', // bare tan forearm!
    fpSleeveTrim: '#38bdf8',
    fpGloveColor: '#dfa983',
    fpFingerless: true,
    fpWristAccent: '#38bdf8',
    slimBody: true,
  },
  cyber_commando: {
    id: 'cyber_commando',
    name: 'Cyber Commando',
    zhName: '賽博光刃特勤',
    tagline: '發光科技護目鏡、黑銀裝甲與霓虹邊框能量手套。',
    headStyle: 'cyber_visor',
    skinTone: '#caa187',
    torsoColor: '#1d222c',
    vestColor: '#94a3b8',
    pantsColor: '#181c24',
    bootsColor: '#11151d',
    helmetColor: '#2b3240',
    accentColor: '#00e5ff',
    visorGlow: '#00e5ff',
    fpSleeveColor: '#252c38',
    fpSleeveTrim: '#00e5ff',
    fpGloveColor: '#181e28',
    fpWristAccent: '#00e5ff',
  },
  reaper_ops: {
    id: 'reaper_ops',
    name: 'Reaper Ops',
    zhName: '幽冥死神面具',
    tagline: '發光雙眼骷髏面具、深灰暗紅戰術風衣與紅黑皮手套。',
    headStyle: 'reaper_skull',
    skinTone: '#cbd5e1',
    torsoColor: '#26242a',
    vestColor: '#6e1423',
    pantsColor: '#1c1a1f',
    bootsColor: '#141216',
    helmetColor: '#211d24',
    accentColor: '#ef4444',
    visorGlow: '#ff2e4c',
    fpSleeveColor: '#2c262d',
    fpSleeveTrim: '#b91c1c',
    fpGloveColor: '#261418',
    fpWristAccent: '#dc2626',
  },
};

export const CHARACTER_LIST: CharacterDef[] = Object.values(CHARACTERS);

export function getCharacterDef(id: CharacterId): CharacterDef {
  return CHARACTERS[id] ?? CHARACTERS.seal_heavy;
}
