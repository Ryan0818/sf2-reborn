export type Team = 'alpha' | 'bravo';

export type GameModeId = 'glass' | 'tdm' | 'sniper' | 'blast' | 'knife';
export type MapId = 'glass_world' | 'desert_camp' | 'sniper_towers';
export type BotDifficulty = 'recruit' | 'veteran' | 'elite';

export type WeaponCategory = 'rifle' | 'sniper' | 'pistol' | 'melee' | 'grenade' | 'special';
export type WeaponSlot = 1 | 2 | 3 | 4 | 5; // 1: primary, 2: secondary, 3: melee, 4: grenade, 5: C4 / mystery special

export type WeaponId =
  | 'm4a1'
  | 'ak103'
  | 'famas'
  | 'sig551'
  | 'g36c'
  | 'cz700'
  | 'm200'
  | 'deagle'
  | 'm92fs'
  | 'm9_knife'
  | 'kukri'
  | 'm67'
  | 'shotgun_tactical'
  | 'crossbow'
  | 'throwing_knife';

export type SkinId =
  | 'standard'
  | 'golden_dragon'
  | 'crimson_gt'
  | 'thunderbolt'
  | 'sakura_snow'
  | 'phantom_reaper'
  | 'lunar_mist'
  | 'choco_sweet'
  | 'camo_jungle'
  | 'camo_desert'
  | 'camo_snow';

export type CharacterId =
  | 'seal_heavy'
  | 'arctic_ghost'
  | 'shadow_agent'
  | 'summer_resort'
  | 'cyber_commando'
  | 'reaper_ops';

export interface LoadoutConfig {
  primary: WeaponId;
  secondary: WeaponId;
  melee: WeaponId;
  weaponSkins: Partial<Record<WeaponId, SkinId>>;
  defaultSkin: SkinId;
  character: CharacterId;
  rankOverride: number | null; // 0..11 or null for XP rank
}

export interface GameRules {
  mode: GameModeId;
  map: MapId;
  roundWinTarget: number; // 5 / 6 / 7 / 8 / 9 / 10 for round modes (official SF2)
  tdmKillTarget: number; // 20 / 30 / 40 / 50 for TDM/Sniper/Knife
  roundDurationSec: number; // 150s (2:30 official SF2 Glass & Blasting)
  tdmDurationSec: number; // 600s (10 min official SF2)
  alphaBots: number; // 0..5
  bravoBots: number; // 0..5
  botDifficulty: BotDifficulty;
  moveSpeedMult: number; // 0.5..2.0
  gravityMult: number; // 0.25..2.0
  maxHp: number; // 50..300
  glassHp: number; // 10..150
  mysteryBoxIntervalSec: number; // 4..25
  headshotOnly: boolean;
  hardcoreMode: boolean; // Official SF2 Hardcore variant (no crosshair + 1-hit kill)
  blastHalftimeSwap: boolean; // Official SF2 Blasting halftime attack/defense swap
  infiniteGrenades: boolean;
  infiniteAmmo: boolean;
  glassAllowAllWeapons: boolean;
  fullUnlock: boolean;
}

export const DEFAULT_RULES: GameRules = {
  mode: 'glass',
  map: 'glass_world',
  roundWinTarget: 5,
  tdmKillTarget: 30,
  roundDurationSec: 150,
  tdmDurationSec: 600,
  alphaBots: 2,
  bravoBots: 3,
  botDifficulty: 'veteran',
  moveSpeedMult: 1.0,
  gravityMult: 1.0,
  maxHp: 100,
  glassHp: 40,
  mysteryBoxIntervalSec: 11,
  headshotOnly: false,
  hardcoreMode: false,
  blastHalftimeSwap: true,
  infiniteGrenades: false,
  infiniteAmmo: false,
  glassAllowAllWeapons: false,
  fullUnlock: true,
};

export interface PlayerSettings {
  playerName: string;
  sensitivity: number; // 0.2..3.0
  scopeSensitivity: number; // 0.2..2.0
  fov: number; // 70..105
  crosshairStyle: 'classic' | 'dot' | 'tactical' | 'dynamic';
  crosshairColor: string;
  bgmVolume: number; // 0..1
  bgmMuted: boolean;
  sfxVolume: number; // 0..1
  sfxMuted: boolean;
  voiceAnnouncer: boolean;
  showFps: boolean;
}

export const DEFAULT_SETTINGS: PlayerSettings = {
  playerName: '特勤隊員',
  sensitivity: 1.0,
  scopeSensitivity: 0.55,
  fov: 85,
  crosshairStyle: 'tactical',
  crosshairColor: '#38f8a8',
  bgmVolume: 0.45,
  bgmMuted: false,
  sfxVolume: 0.78,
  sfxMuted: false,
  voiceAnnouncer: true,
  showFps: true,
};

export interface PlayerStats {
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  glassFallKills: number;
  stompKills: number;
  bestStreak: number;
  currentStreak: number;
  damageDealt: number;
  plants: number;
  defuses: number;
}

export function createEmptyStats(): PlayerStats {
  return {
    kills: 0,
    deaths: 0,
    assists: 0,
    headshots: 0,
    glassFallKills: 0,
    stompKills: 0,
    bestStreak: 0,
    currentStreak: 0,
    damageDealt: 0,
    plants: 0,
    defuses: 0,
  };
}

export interface PlayerState {
  id: string;
  name: string;
  team: Team;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  pingMs: number;
  character: CharacterId;
  rankIndex: number; // 0..11
  loadout: LoadoutConfig;
  // Live combat state
  alive: boolean;
  hp: number;
  maxHp: number;
  spawnShieldUntil: number; // ms timestamp
  respawnAt: number; // ms timestamp
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  sprinting: boolean;
  scoped: boolean;
  grounded: boolean;
  activeWeapon: WeaponId;
  activeSkin: SkinId;
  slots: {
    1: WeaponId | null;
    2: WeaponId | null;
    3: WeaponId | null;
    4: WeaponId | null;
    5: WeaponId | null;
  };
  ammoInMag: Partial<Record<WeaponId, number>>;
  ammoReserve: Partial<Record<WeaponId, number>>;
  hasC4: boolean;
  stats: PlayerStats;
}

export type KillType =
  | 'normal'
  | 'headshot'
  | 'glass_fall'
  | 'stomp'
  | 'grenade'
  | 'melee'
  | 'suicide'
  | 'c4';

export interface KillEvent {
  id: string;
  timestamp: number;
  killerId: string | null;
  killerName: string;
  killerTeam: Team | null;
  killerCharacter?: CharacterId;
  killerRank?: number;
  killerHpRemaining?: number;
  victimId: string;
  victimName: string;
  victimTeam: Team;
  weaponId: WeaponId | 'c4' | 'fall' | 'stomp';
  skinId: SkinId;
  killType: KillType;
}

export interface GlassTileState {
  id: number;
  tier: 0 | 1 | 2; // 0=bottom(Y=0), 1=mid(Y=8), 2=top(Y=16)
  gx: number;
  gz: number;
  x: number;
  y: number;
  z: number;
  size: number;
  hp: number;
  maxHp: number;
  broken: boolean;
  stepGlow: number; // 0..1
  lastAttackerId: string | null;
  lastAttackTime: number;
}

export interface MysteryBoxState {
  id: string;
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnAt: number;
  rewardWeapon?: WeaponId;
}

export interface BouncePadState {
  id: string;
  x: number;
  y: number;
  z: number;
  axis: 'x' | 'z';
  minPos: number;
  maxPos: number;
  speed: number;
  phase: number;
}

export interface BombState {
  planted: boolean;
  dropped: boolean;
  dropX: number;
  dropY: number;
  dropZ: number;
  site: 'A' | 'B' | null;
  x: number;
  y: number;
  z: number;
  plantTime: number;
  explodeAt: number;
  planterId: string | null;
  defusingPlayerId: string | null;
  defuseProgress: number; // 0..1
  plantingPlayerId: string | null;
  plantProgress: number; // 0..1
  defused: boolean;
  exploded: boolean;
}

export interface MatchState {
  phase: 'lobby' | 'countdown' | 'playing' | 'round_end' | 'match_end';
  roundNumber: number;
  halftimeSwapped: boolean;
  alphaScore: number;
  bravoScore: number;
  phaseEndsAt: number; // ms
  suddenDeath: boolean;
  suddenDeathRing: number;
  bannerText: string;
  bannerSubtext: string;
  bannerUntil: number;
  winnerTeam: Team | 'draw' | null;
  bomb: BombState;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderTeam: Team | null;
  text: string;
  isRadio?: boolean;
  isSystem?: boolean;
  timestamp: number;
}

export interface TracerEvent {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  color: string;
  skinId: SkinId;
  weaponId: WeaponId;
  shooterId: string;
  hitPoint?: { x: number; y: number; z: number; nx: number; ny: number; nz: number; surface: 'wall' | 'glass' | 'player' };
}

export interface ExplosionEvent {
  x: number;
  y: number;
  z: number;
  radius: number;
  isC4?: boolean;
}

export interface ProjectileSync {
  id: string;
  kind: 'grenade' | 'crossbow' | 'throwing_knife';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ownerId: string;
  skinId: SkinId;
}

export interface NetSnapshot {
  tick: number;
  serverTime: number;
  rules: GameRules;
  match: MatchState;
  players: Array<{
    id: string;
    name: string;
    team: Team;
    isBot: boolean;
    isHost: boolean;
    pingMs: number;
    character: CharacterId;
    rankIndex: number;
    alive: boolean;
    hp: number;
    maxHp: number;
    spawnShieldUntil: number;
    respawnAt: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    pitch: number;
    crouching: boolean;
    sprinting: boolean;
    scoped: boolean;
    activeWeapon: WeaponId;
    activeSkin: SkinId;
    slots: PlayerState['slots'];
    hasC4: boolean;
    stats: PlayerStats;
  }>;
  glassUpdates?: Array<{ id: number; hp: number; broken: boolean; stepGlow: number }>;
  mysteryBoxes?: Array<{ id: string; x: number; y: number; z: number; active: boolean }>;
  bouncePads?: Array<{ id: string; x: number; y: number; z: number }>;
  projectiles?: ProjectileSync[];
}
