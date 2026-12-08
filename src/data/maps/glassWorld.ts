import { MapBoxDef, MapDef } from './index';

const boxes: MapBoxDef[] = [];

// Indestructible metallic spawn platforms on Top Tier (Y=16) at Z = -15.5 and Z = +15.5
// Alpha (Red) Spawn Platform
boxes.push(
  { x: 0, y: 15.6, z: -15.4, w: 14, h: 0.8, d: 5.8, material: 'metal_dark', surfaceSound: 'metal' },
  { x: 0, y: 16.05, z: -12.6, w: 14, h: 0.14, d: 0.3, material: 'neon_red', collidable: false },
  // Low side cover blocks on spawn
  { x: -5.4, y: 16.75, z: -14.2, w: 2.2, h: 1.5, d: 0.6, material: 'metal', surfaceSound: 'metal' },
  { x: 5.4, y: 16.75, z: -14.2, w: 2.2, h: 1.5, d: 0.6, material: 'metal', surfaceSound: 'metal' },
  // Back wall behind Alpha spawn
  { x: 0, y: 18.6, z: -18.5, w: 15, h: 5.4, d: 0.6, material: 'glass_wall', surfaceSound: 'glass' }
);

// Bravo (Blue) Spawn Platform
boxes.push(
  { x: 0, y: 15.6, z: 15.4, w: 14, h: 0.8, d: 5.8, material: 'metal_dark', surfaceSound: 'metal' },
  { x: 0, y: 16.05, z: 12.6, w: 14, h: 0.14, d: 0.3, material: 'neon_blue', collidable: false },
  { x: -5.4, y: 16.75, z: 14.2, w: 2.2, h: 1.5, d: 0.6, material: 'metal', surfaceSound: 'metal' },
  { x: 5.4, y: 16.75, z: 14.2, w: 2.2, h: 1.5, d: 0.6, material: 'metal', surfaceSound: 'metal' },
  { x: 0, y: 18.6, z: 18.5, w: 15, h: 5.4, d: 0.6, material: 'glass_wall', surfaceSound: 'glass' }
);

// Perimeter sci-fi transparent glass arena walls around the 25x25m (X: -12.5..12.5, Z: -12.5..12.5) shaft
// Left & Right full-height glass barriers (from Y=-14 up to Y=24)
boxes.push(
  { x: -13.0, y: 5, z: 0, w: 0.5, h: 38, d: 26, material: 'glass_wall', surfaceSound: 'glass' },
  { x: 13.0, y: 5, z: 0, w: 0.5, h: 38, d: 26, material: 'glass_wall', surfaceSound: 'glass' },
  // Front/Back lower shaft glass barriers (below Y=15.4 so players can step from spawn onto Y=16 glass!)
  { x: 0, y: 0.5, z: -13.0, w: 26, h: 29.8, d: 0.5, material: 'glass_wall', surfaceSound: 'glass' },
  { x: 0, y: 0.5, z: 13.0, w: 26, h: 29.8, d: 0.5, material: 'glass_wall', surfaceSound: 'glass' },
  // Spawn side glass walls
  { x: -7.25, y: 18.6, z: -15.5, w: 0.5, h: 5.4, d: 6.2, material: 'glass_wall', surfaceSound: 'glass' },
  { x: 7.25, y: 18.6, z: -15.5, w: 0.5, h: 5.4, d: 6.2, material: 'glass_wall', surfaceSound: 'glass' },
  { x: -7.25, y: 18.6, z: 15.5, w: 0.5, h: 5.4, d: 6.2, material: 'glass_wall', surfaceSound: 'glass' },
  { x: 7.25, y: 18.6, z: 15.5, w: 0.5, h: 5.4, d: 6.2, material: 'glass_wall', surfaceSound: 'glass' },
  // Flanking high walls beside spawn entrance on Z=±13 above Y=15.4
  { x: -10.1, y: 19.8, z: -13.0, w: 5.8, h: 8.6, d: 0.5, material: 'glass_wall', surfaceSound: 'glass' },
  { x: 10.1, y: 19.8, z: -13.0, w: 5.8, h: 8.6, d: 0.5, material: 'glass_wall', surfaceSound: 'glass' },
  { x: -10.1, y: 19.8, z: 13.0, w: 5.8, h: 8.6, d: 0.5, material: 'glass_wall', surfaceSound: 'glass' },
  { x: 10.1, y: 19.8, z: 13.0, w: 5.8, h: 8.6, d: 0.5, material: 'glass_wall', surfaceSound: 'glass' }
);

// 4 massive structural polar sci-fi steel corner pillars & tier frame beams
const corners: [number, number][] = [
  [-13.4, -13.4],
  [13.4, -13.4],
  [-13.4, 13.4],
  [13.4, 13.4],
];
for (const [cx, cz] of corners) {
  boxes.push({
    x: cx,
    y: 5,
    z: cz,
    w: 1.4,
    h: 44,
    d: 1.4,
    material: 'metal_dark',
    collidable: false,
  });
}

// Glowing structural tier perimeter beams at Y=0, Y=8, Y=16 + overhead sky-truss at Y=25
for (const ty of [0, 8, 16, 25]) {
  const mat = ty === 25 ? 'metal_dark' : 'neon_cyan';
  const h = ty === 25 ? 0.9 : 0.25;
  boxes.push(
    { x: -13.0, y: ty - 0.15, z: 0, w: 0.7, h, d: 26.8, material: mat, collidable: false },
    { x: 13.0, y: ty - 0.15, z: 0, w: 0.7, h, d: 26.8, material: mat, collidable: false },
    { x: 0, y: ty - 0.15, z: -13.0, w: 26.8, h, d: 0.7, material: mat, collidable: false },
    { x: 0, y: ty - 0.15, z: 13.0, w: 26.8, h, d: 0.7, material: mat, collidable: false }
  );
}

// Overhead diagonal light-trusses (visual polar facility architecture)
boxes.push(
  { x: 0, y: 25.5, z: -6, w: 26.8, h: 0.6, d: 0.6, material: 'metal', collidable: false },
  { x: 0, y: 25.5, z: 0, w: 26.8, h: 0.6, d: 0.6, material: 'metal', collidable: false },
  { x: 0, y: 25.5, z: 6, w: 26.8, h: 0.6, d: 0.6, material: 'metal', collidable: false }
);

// Bounce pad glowing guide rails at Y=-10.35
boxes.push(
  { x: 0, y: -10.35, z: -4.5, w: 24, h: 0.25, d: 0.4, material: 'neon_cyan', collidable: false },
  { x: 0, y: -10.35, z: 4.5, w: 24, h: 0.25, d: 0.4, material: 'neon_cyan', collidable: false }
);

// Abyss neon death floor visual at Y=-20
boxes.push({
  x: 0,
  y: -20.5,
  z: 0,
  w: 36,
  h: 0.5,
  d: 36,
  material: 'metal_dark',
  collidable: false,
});

export const GLASS_WORLD_MAP: MapDef = {
  id: 'glass_world',
  name: 'Glass World',
  zhName: '鏡面世界',
  subtitle: '三層極地立體可破壞玻璃擂台｜紅光警示・深淵移動彈跳墊・問號補給箱',
  recommendedModes: ['glass', 'knife'],
  skyTopColor: '#071326',
  skyBottomColor: '#1a3f66',
  fogColor: '#0d223d',
  fogNear: 28,
  fogFar: 115,
  sunColor: '#d8f0ff',
  sunIntensity: 1.5,
  sunPos: [25, 48, 22],
  ambientColor: '#7cc4ff',
  ambientIntensity: 0.85,
  bounds: { minX: -12.6, maxX: 12.6, minZ: -18.1, maxZ: 18.1 },
  deathY: -18,
  boxes,
  ramps: [],
  alphaSpawns: [
    { x: -4.2, y: 16.05, z: -16.0, yaw: Math.PI },
    { x: -2.1, y: 16.05, z: -16.4, yaw: Math.PI },
    { x: 0.0, y: 16.05, z: -16.6, yaw: Math.PI },
    { x: 2.1, y: 16.05, z: -16.4, yaw: Math.PI },
    { x: 4.2, y: 16.05, z: -16.0, yaw: Math.PI },
  ],
  bravoSpawns: [
    { x: -4.2, y: 16.05, z: 16.0, yaw: 0 },
    { x: -2.1, y: 16.05, z: 16.4, yaw: 0 },
    { x: 0.0, y: 16.05, z: 16.6, yaw: 0 },
    { x: 2.1, y: 16.05, z: 16.4, yaw: 0 },
    { x: 4.2, y: 16.05, z: 16.0, yaw: 0 },
  ],
  waypoints: [
    { x: -6, y: 16, z: -6 },
    { x: 6, y: 16, z: -6 },
    { x: 0, y: 16, z: 0 },
    { x: -6, y: 16, z: 6 },
    { x: 6, y: 16, z: 6 },
    { x: -5, y: 8, z: 0 },
    { x: 5, y: 8, z: 0 },
    { x: 0, y: 8, z: -5 },
    { x: 0, y: 8, z: 5 },
    { x: 0, y: 0, z: 0 },
    { x: -6, y: 0, z: 0 },
    { x: 6, y: 0, z: 0 },
  ],
  glassConfig: {
    tiers: [0, 8, 16],
    gridSize: 10,
    tileSize: 2.5,
    abyssY: -18,
    bouncePads: [
      { id: 'pad_north', x: 0, y: -10, z: -4.5, axis: 'x', minPos: -8.8, maxPos: 8.8, speed: 4.3, phase: 0 },
      { id: 'pad_south', x: 0, y: -10, z: 4.5, axis: 'x', minPos: -8.8, maxPos: 8.8, speed: 4.7, phase: Math.PI },
    ],
    mysterySpawns: [
      { id: 'mb_top_w', x: -5.0, y: 16.8, z: 0 },
      { id: 'mb_top_e', x: 5.0, y: 16.8, z: 0 },
      { id: 'mb_mid_n', x: 0, y: 8.8, z: -3.75 },
      { id: 'mb_mid_s', x: 0, y: 8.8, z: 3.75 },
      { id: 'mb_bot_w', x: -3.75, y: 0.8, z: 0 },
      { id: 'mb_bot_e', x: 3.75, y: 0.8, z: 0 },
    ],
  },
  previewCamera: { pos: [24, 24, 26], target: [0, 8, 0] },
};
