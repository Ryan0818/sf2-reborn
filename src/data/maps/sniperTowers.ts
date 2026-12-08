import { MapBoxDef, MapDef, MapRampDef } from './index';

const boxes: MapBoxDef[] = [];
const ramps: MapRampDef[] = [];

// Industrial asphalt courtyard ground
boxes.push({
  x: 0,
  y: -0.5,
  z: 0,
  w: 60,
  h: 1,
  d: 88,
  material: 'asphalt',
  surfaceSound: 'concrete',
});

// Outer concrete arena boundary walls (X=±24, Z=±38)
boxes.push(
  { x: 0, y: 6, z: -38.5, w: 50, h: 12, d: 1.5, material: 'concrete' },
  { x: 0, y: 6, z: 38.5, w: 50, h: 12, d: 1.5, material: 'concrete' },
  { x: -24.5, y: 6, z: 0, w: 1.5, h: 12, d: 78, material: 'concrete' },
  { x: 24.5, y: 6, z: 0, w: 1.5, h: 12, d: 78, material: 'concrete' }
);

// Symmetric Twin 2-Story Sniper Towers (Z = -29 and Z = +29)
for (const side of [-1, 1]) {
  const zFront = side * 22;
  const zMid = side * 28;
  const zBack = side * 34;

  boxes.push(
    // 2nd Floor sniper deck (Y=4.8)
    { x: 0, y: 4.6, z: zMid, w: 28, h: 0.4, d: 12, material: 'concrete' },
    // Roof above sniper deck (Y=8.8)
    { x: 0, y: 8.8, z: zMid, w: 29, h: 0.5, d: 13, material: 'metal_dark' },
    // Ground floor front cover wall with center & side exit doorways
    { x: -7.5, y: 2.3, z: zFront, w: 7, h: 4.6, d: 1.0, material: 'concrete' },
    { x: 7.5, y: 2.3, z: zFront, w: 7, h: 4.6, d: 1.0, material: 'concrete' },
    // 2nd Floor sniper parapet (1.1m tall — stand to quick-scope, crouch for full cover!)
    { x: 0, y: 5.35, z: zFront, w: 28, h: 1.1, d: 0.6, material: 'concrete' },
    // Window divider pillars on 2nd floor for peek-a-boo quick-scoping!
    { x: -8, y: 7.1, z: zFront, w: 1.4, h: 3.4, d: 0.8, material: 'concrete' },
    { x: 0, y: 7.1, z: zFront, w: 1.6, h: 3.4, d: 0.8, material: 'concrete' },
    { x: 8, y: 7.1, z: zFront, w: 1.4, h: 3.4, d: 0.8, material: 'concrete' },
    // Side walls of tower
    { x: -14.2, y: 6.7, z: zMid, w: 0.8, h: 4.2, d: 12, material: 'concrete' },
    { x: 14.2, y: 6.7, z: zMid, w: 0.8, h: 4.2, d: 12, material: 'concrete' },
    // Neon team bar on tower fascia
    {
      x: 0,
      y: 8.6,
      z: zFront - side * 0.4,
      w: 22,
      h: 0.35,
      d: 0.25,
      material: side < 0 ? 'neon_red' : 'neon_blue',
      collidable: false,
    }
  );

  // Flanking Assault Ramps on Left & Right leading straight up to 2nd Floor Tower Deck!
  ramps.push(
    {
      x: -18.8,
      z: zMid,
      w: 8.5,
      d: 4.0,
      yLow: 0,
      yHigh: 4.8,
      slopeDir: '+x',
      material: 'metal',
    },
    {
      x: 18.8,
      z: zMid,
      w: 8.5,
      d: 4.0,
      yLow: 0,
      yHigh: 4.8,
      slopeDir: '-x',
      material: 'metal',
    }
  );

  // Low courtyard ballistic peek walls in front of each tower
  boxes.push(
    { x: -5.5, y: 0.85, z: side * 12.5, w: 4.6, h: 1.7, d: 0.9, material: 'concrete' },
    { x: 5.5, y: 0.85, z: side * 12.5, w: 4.6, h: 1.7, d: 0.9, material: 'concrete' },
    // Spawn safety crate behind back
    { x: 0, y: 1.1, z: zBack, w: 4, h: 2.2, d: 1.2, material: 'wood_crate' }
  );
}

// Central Sniper Duel Courtyard Obstacles (clean sightlines + tactical cover for rushing!)
boxes.push(
  // Center dual-lane concrete divider pillar with wide sniper lanes on left & right
  { x: 0, y: 2.1, z: 0, w: 4.2, h: 4.2, d: 4.2, material: 'concrete' },
  // Flanking metal containers on extreme left & right for lower corridor push
  { x: -16.5, y: 1.5, z: 0, w: 3.2, h: 3.0, d: 9.5, material: 'container_red', surfaceSound: 'metal' },
  { x: 16.5, y: 1.5, z: 0, w: 3.2, h: 3.0, d: 9.5, material: 'container_blue', surfaceSound: 'metal' },
  // Waist-high mid peek cover walls
  { x: -8.5, y: 0.75, z: 0, w: 4.0, h: 1.5, d: 0.8, material: 'concrete' },
  { x: 8.5, y: 0.75, z: 0, w: 4.0, h: 1.5, d: 0.8, material: 'concrete' },
  // Mid stacked crates for off-angle quick-scope jumps
  { x: -11.5, y: 0.9, z: -6.5, w: 1.8, h: 1.8, d: 1.8, material: 'wood_crate' },
  { x: 11.5, y: 0.9, z: 6.5, w: 1.8, h: 1.8, d: 1.8, material: 'wood_crate' }
);

export const SNIPER_TOWERS_MAP: MapDef = {
  id: 'sniper_towers',
  name: 'Sniper Towers',
  zhName: '雙塔狙擊長廊',
  subtitle: '純狙擊對決聖地｜雙邊二樓瞭望狙擊窗・底層掩體廊道・中路瞬狙對決區',
  recommendedModes: ['sniper', 'tdm', 'knife'],
  skyTopColor: '#131d33',
  skyBottomColor: '#4c5b7a',
  fogColor: '#26334d',
  fogNear: 40,
  fogFar: 145,
  sunColor: '#ffe0b5',
  sunIntensity: 1.55,
  sunPos: [-32, 38, 18],
  ambientColor: '#98b4dc',
  ambientIntensity: 0.85,
  bounds: { minX: -23.5, maxX: 23.5, minZ: -37.5, maxZ: 37.5 },
  deathY: -10,
  boxes,
  ramps,
  alphaSpawns: [
    { x: -8, y: 4.85, z: -28, yaw: Math.PI },
    { x: 0, y: 4.85, z: -29, yaw: Math.PI },
    { x: 8, y: 4.85, z: -28, yaw: Math.PI },
    { x: -5, y: 0.05, z: -29, yaw: Math.PI },
    { x: 5, y: 0.05, z: -29, yaw: Math.PI },
  ],
  bravoSpawns: [
    { x: -8, y: 4.85, z: 28, yaw: 0 },
    { x: 0, y: 4.85, z: 29, yaw: 0 },
    { x: 8, y: 4.85, z: 28, yaw: 0 },
    { x: -5, y: 0.05, z: 29, yaw: 0 },
    { x: 5, y: 0.05, z: 29, yaw: 0 },
  ],
  waypoints: [
    { x: -10, y: 4.8, z: -24 },
    { x: 0, y: 4.8, z: -24 },
    { x: 10, y: 4.8, z: -24 },
    { x: -10, y: 4.8, z: 24 },
    { x: 0, y: 4.8, z: 24 },
    { x: 10, y: 4.8, z: 24 },
    { x: -11, y: 0, z: -12 },
    { x: 11, y: 0, z: -12 },
    { x: -11, y: 0, z: 12 },
    { x: 11, y: 0, z: 12 },
    { x: -8, y: 0, z: 0 },
    { x: 8, y: 0, z: 0 },
  ],
  previewCamera: { pos: [30, 22, 30], target: [0, 4, 0] },
};
