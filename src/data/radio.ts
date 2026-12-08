export interface RadioCommand {
  group: 'Z' | 'X';
  key: '1' | '2' | '3' | '4';
  zhText: string;
  enVoice: string;
}

export const RADIO_COMMANDS: RadioCommand[] = [
  { group: 'Z', key: '1', zhText: '掩護我！', enVoice: 'Cover me!' },
  { group: 'Z', key: '2', zhText: '跟我衝！', enVoice: 'Follow me!' },
  { group: 'Z', key: '3', zhText: '發現敵人！', enVoice: 'Enemy spotted!' },
  { group: 'Z', key: '4', zhText: '需要支援！', enVoice: 'Need backup!' },
  { group: 'X', key: '1', zhText: '收到！', enVoice: 'Roger that!' },
  { group: 'X', key: '2', zhText: '幹得好！', enVoice: 'Nice shot!' },
  { group: 'X', key: '3', zhText: '守住陣地！', enVoice: 'Hold this position!' },
  { group: 'X', key: '4', zhText: '區域安全！', enVoice: 'Sector clear!' },
];

export function getRadioCommand(group: 'Z' | 'X', key: string): RadioCommand | undefined {
  return RADIO_COMMANDS.find((c) => c.group === group && c.key === key);
}
