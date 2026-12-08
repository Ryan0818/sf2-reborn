export interface RankDef {
  index: number;
  zhName: string;
  enName: string;
  minXp: number;
  tierColor: string;
  badgeType: 'chevron' | 'bar' | 'leaf' | 'star';
  count: number;
}

export const RANKS: RankDef[] = [
  { index: 0, zhName: '二等兵', enName: 'Private', minXp: 0, tierColor: '#94a3b8', badgeType: 'chevron', count: 1 },
  { index: 1, zhName: '一等兵', enName: 'Private First Class', minXp: 150, tierColor: '#cbd5e1', badgeType: 'chevron', count: 2 },
  { index: 2, zhName: '下士', enName: 'Corporal', minXp: 400, tierColor: '#d4a373', badgeType: 'chevron', count: 3 },
  { index: 3, zhName: '中士', enName: 'Sergeant', minXp: 800, tierColor: '#e2b77e', badgeType: 'bar', count: 1 },
  { index: 4, zhName: '上士', enName: 'Staff Sergeant', minXp: 1400, tierColor: '#eab308', badgeType: 'bar', count: 2 },
  { index: 5, zhName: '少尉', enName: '2nd Lieutenant', minXp: 2200, tierColor: '#f59e0b', badgeType: 'bar', count: 3 },
  { index: 6, zhName: '中尉', enName: '1st Lieutenant', minXp: 3400, tierColor: '#fbbf24', badgeType: 'leaf', count: 1 },
  { index: 7, zhName: '上尉', enName: 'Captain', minXp: 5000, tierColor: '#38bdf8', badgeType: 'leaf', count: 2 },
  { index: 8, zhName: '少校', enName: 'Major', minXp: 7200, tierColor: '#22d3ee', badgeType: 'star', count: 1 },
  { index: 9, zhName: '上校', enName: 'Colonel', minXp: 10000, tierColor: '#facc15', badgeType: 'star', count: 2 },
  { index: 10, zhName: '少將', enName: 'Brigadier General', minXp: 14000, tierColor: '#fb923c', badgeType: 'star', count: 3 },
  { index: 11, zhName: '五星上將', enName: 'Five-Star General', minXp: 20000, tierColor: '#fde047', badgeType: 'star', count: 5 },
];

export function getRankByIndex(idx: number): RankDef {
  return RANKS[Math.max(0, Math.min(RANKS.length - 1, idx))] ?? RANKS[0];
}

export function getRankByXp(xp: number): RankDef {
  let rank = RANKS[0];
  for (const r of RANKS) {
    if (xp >= r.minXp) rank = r;
  }
  return rank;
}

export function renderRankBadgeSvg(rankIndex: number, size = 24): string {
  const rank = getRankByIndex(rankIndex);
  const c = rank.tierColor;
  let inner = '';

  if (rank.badgeType === 'chevron') {
    for (let i = 0; i < rank.count; i++) {
      const y = 18 - i * 4.5;
      inner += `<path d="M5 ${y} L12 ${y - 4.5} L19 ${y}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  } else if (rank.badgeType === 'bar') {
    for (let i = 0; i < rank.count; i++) {
      const x = 12 - (rank.count - 1) * 3.5 + i * 7;
      inner += `<rect x="${x - 1.8}" y="5" width="3.6" height="14" rx="1" fill="${c}" stroke="#0f172a" stroke-width="0.6"/>`;
    }
  } else if (rank.badgeType === 'leaf') {
    for (let i = 0; i < rank.count; i++) {
      const cx = rank.count === 1 ? 12 : i === 0 ? 8.5 : 15.5;
      inner += `<polygon points="${cx},4 ${cx + 3.2},9 ${cx + 2.2},18 ${cx},20 ${cx - 2.2},18 ${cx - 3.2},9" fill="${c}" stroke="#0f172a" stroke-width="0.7"/>`;
    }
  } else {
    const starPath = (cx: number, cy: number, r: number) => {
      const pts: string[] = [];
      for (let k = 0; k < 10; k++) {
        const rad = k % 2 === 0 ? r : r * 0.45;
        const ang = (Math.PI / 5) * k - Math.PI / 2;
        pts.push(`${(cx + Math.cos(ang) * rad).toFixed(1)},${(cy + Math.sin(ang) * rad).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${c}" stroke="#0f172a" stroke-width="0.5"/>`;
    };
    if (rank.count === 1) inner = starPath(12, 12, 6.2);
    else if (rank.count === 2) inner = starPath(8, 12, 4.4) + starPath(16, 12, 4.4);
    else if (rank.count === 3) inner = starPath(12, 7.2, 3.8) + starPath(7.5, 15.5, 3.8) + starPath(16.5, 15.5, 3.8);
    else {
      // Five-Star General ring!
      for (let i = 0; i < 5; i++) {
        const ang = (Math.PI * 2 * i) / 5 - Math.PI / 2;
        inner += starPath(12 + Math.cos(ang) * 5.6, 12 + Math.sin(ang) * 5.6, 2.75);
      }
    }
  }

  return `<svg class="rank-badge-svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-label="${rank.zhName}">
    <polygon points="12,1.5 22,6.5 22,17.5 12,22.5 2,17.5 2,6.5" fill="#0d131c" stroke="${c}" stroke-width="1.3" opacity="0.96"/>
    ${inner}
  </svg>`;
}
