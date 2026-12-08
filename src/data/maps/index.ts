import { MapId } from '../../types';
import { GLASS_WORLD_MAP } from './glassWorld';
import { DESERT_CAMP_MAP } from './desertCamp';
import { SNIPER_TOWERS_MAP } from './sniperTowers';

export type MaterialKind =
  | 'concrete'
  | 'sand'
  | 'metal'
  | 'metal_dark'
  | 'container_red'
  | 'container_blue'
  | 'container_olive'
  | 'wood_crate'
  | 'glass_wall'
  | 'neon_red'
  | 'neon_blue'
  | 'neon_cyan'
  | 'asphalt';

export interface MapBoxDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  material: MaterialKind;
  collidable?: boolean; // default true
  castShadow?: boolean;
  receiveShadow?: boolean;
  surfaceSound?: 'concrete' | 'metal' | 'glass';
}

export interface MapRampDef {
  x: number; // center x
  z: number; // center z
  w: number; // width along x
  d: number; // depth along z
  yLow: number;
  yHigh: number;
  slopeDir: '+z' | '-z' | '+x' | '-x'; // direction going UP
  material: MaterialKind;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface BombSiteDef {
  id: 'A' | 'B';
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface GlassConfig {
  tiers: number[]; // e.g. [0, 8, 16]
  gridSize: number; // 10
  tileSize: number; // 2.5
  abyssY: number; // -18
  bouncePads: Array<{
    id: string;
    x: number;
    y: number;
    z: number;
    axis: 'x' | 'z';
    minPos: number;
    maxPos: number;
    speed: number;
    phase: number;
  }>;
  mysterySpawns: Array<{ id: string; x: number; y: number; z: number }>;
}

export interface MapDef {
  id: MapId;
  name: string;
  zhName: string;
  subtitle: string;
  recommendedModes: string[];
  skyTopColor: string;
  skyBottomColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  ambientColor: string;
  ambientIntensity: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  deathY: number;
  boxes: MapBoxDef[];
  ramps: MapRampDef[];
  alphaSpawns: SpawnPoint[];
  bravoSpawns: SpawnPoint[];
  waypoints: Array<{ x: number; y: number; z: number }>;
  bombSites?: BombSiteDef[];
  glassConfig?: GlassConfig;
  previewCamera: { pos: [number, number, number]; target: [number, number, number] };
}

export const MAPS: Record<MapId, MapDef> = {
  glass_world: GLASS_WORLD_MAP,
  desert_camp: DESERT_CAMP_MAP,
  sniper_towers: SNIPER_TOWERS_MAP,
};

export const MAP_LIST: MapDef[] = Object.values(MAPS);

export function getMapDef(id: MapId): MapDef {
  return MAPS[id] ?? MAPS.glass_world;
}
