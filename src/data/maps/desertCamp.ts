import { MapBoxDef, MapDef, MapRampDef } from './index';

const boxes: MapBoxDef[] = [];
const ramps: MapRampDef[] = [];

// Main desert ground floor
boxes.push({
  x: 0,
  y: -0.5,
  z: 0,
  w: 84,
  h: 1,
  d: 96,
  material: 'sand',
  surfaceSound: 'concrete',
});

// Concrete central combat pad
boxes.push({
  x: 0,
  y: 0.02,
  z: 0,
  w: 36,
  h: 0.06,
  d: 44,
  material: 'concrete',
  collidable: false,
});

// Perimeter compound walls (X = ±32, Z = ±40)
boxes.push(
  { x: 0, y: 4.5, z: -40.5, w: 66, h: 9, d: 1.5, material: 'concrete' },
  { x: 0, y: 4.5, z: 40.5, w: 66, h: 9, d: 1.5, material: 'concrete' },
  { x: -32.5, y: 4.5, z: 0, w: 1.5, h: 9, d: 82, material: 'concrete' },
  { x: 32.5, y: 4.5, z: 0, w: 1.5, h: 9, d: 82, material: 'concrete' }
);

// Symmetric Spawn Safety Blast Walls (leaving left/mid/right exits)
for (const side of [-1, 1]) {
  const zWall = side * 26;
  boxes.push(
    { x: -13, y: 2.5, z: zWall, w: 12, h: 5, d: 1.2, material: 'concrete' },
    { x: 13, y: 2.5, z: zWall, w: 12, h: 5, d: 1.2, material: 'concrete' },
    { x: 0, y: 2.1, z: side * 23, w: 7, h: 4.2, d: 1.2, material: 'concrete' },
    // Team neon base accent strip
    {
      x: 0,
      y: 4.3,
      z: side * 39.6,
      w: 18,
      h: 0.4,
      d: 0.3,
      material: side < 0 ? 'neon_red' : 'neon_blue',
      collidable: false,
    }
  );
}

// Left & Right Flank Covered Concrete Tunnels (X = ±25, Z = -18..+18)
for (const sx of [-1, 1]) {
  const xOuter = sx * 28;
  const xInner = sx * 21;
  // Inner tunnel walls with middle archway gap (Z=-4..+4 open!)
  boxes.push(
    { x: xInner, y: 2.2, z: -12, w: 1.1, h: 4.4, d: 14, material: 'concrete' },
    { x: xInner, y: 2.2, z: 12, w: 1.1, h: 4.4, d: 14, material: 'concrete' },
    // Tunnel ceiling slabs
    { x: sx * 26.5, y: 4.6, z: 0, w: 11, h: 0.6, d: 36, material: 'concrete' },
    // Tactical crates inside flank tunnels
    { x: xOuter - sx * 1.5, y: 0.9, z: -6, w: 1.8, h: 1.8, d: 1.8, material: 'wood_crate' },
    { x: xOuter - sx * 1.5, y: 0.9, z: 6, w: 1.8, h: 1.8, d: 1.8, material: 'wood_crate' }
  );
}

// Center Shipping Containers (Classic Desert Camp corrugated iron containers!)
boxes.push(
  // Central blue & red containers creating mid crossfire lanes
  { x: -6.5, y: 1.5, z: -2.0, w: 3.0, h: 3.0, d: 8.0, material: 'container_red', surfaceSound: 'metal' },
  { x: 6.5, y: 1.5, z: 2.0, w: 3.0, h: 3.0, d: 8.0, material: 'container_blue', surfaceSound: 'metal' },
  // Angled / offset olive containers near flanks
  { x: -13.5, y: 1.5, z: 11.5, w: 7.5, h: 3.0, d: 3.0, material: 'container_olive', surfaceSound: 'metal' },
  { x: 13.5, y: 1.5, z: -11.5, w: 7.5, h: 3.0, d: 3.0, material: 'container_olive', surfaceSound: 'metal' }
);

// Double-stacked military wooden crates in mid yard
boxes.push(
  { x: 0, y: 0.9, z: 0, w: 2.2, h: 1.8, d: 2.2, material: 'wood_crate' },
  { x: 0.4, y: 2.45, z: 0.2, w: 1.5, h: 1.3, d: 1.5, material: 'wood_crate' },
  { x: -2.4, y: 0.8, z: -1.1, w: 1.6, h: 1.6, d: 1.6, material: 'wood_crate' },
  { x: 2.4, y: 0.8, z: 1.1, w: 1.6, h: 1.6, d: 1.6, material: 'wood_crate' },
  // Bomb site cover crates
  { x: -15.5, y: 1.0, z: 6.5, w: 2.2, h: 2.0, d: 2.2, material: 'wood_crate' },
  { x: 15.5, y: 1.0, z: 6.5, w: 2.2, h: 2.0, d: 2.2, material: 'wood_crate' },
  { x: -15.5, y: 1.0, z: -6.5, w: 2.2, h: 2.0, d: 2.2, material: 'wood_crate' },
  { x: 15.5, y: 1.0, z: -6.5, w: 2.2, h: 2.0, d: 2.2, material: 'wood_crate' }
);

// Two 2nd-floor Sniper Overlooks at Z = ±16, X = 0 (Y = 3.6 deck) + smooth walkable ramps!
for (const side of [-1, 1]) {
  const zDeck = side * 16.5;
  boxes.push(
    // Deck floor
    { x: 0, y: 3.4, z: zDeck, w: 11, h: 0.4, d: 4.5, material: 'concrete' },
    // Support pillars
    { x: -4.8, y: 1.6, z: zDeck - 1.6, w: 0.9, h: 3.2, d: 0.9, material: 'concrete' },
    { x: 4.8, y: 1.6, z: zDeck - 1.6, w: 0.9, h: 3.2, d: 0.9, material: 'concrete' },
    { x: -4.8, y: 1.6, z: zDeck + 1.6, w: 0.9, h: 3.2, d: 0.9, material: 'concrete' },
    { x: 4.8, y: 1.6, z: zDeck + 1.6, w: 0.9, h: 3.2, d: 0.9, material: 'concrete' },
    // Waist-high sniper parapet facing mid
    { x: 0, y: 4.15, z: zDeck - side * 2.0, w: 11, h: 1.1, d: 0.45, material: 'concrete' }
  );
  // Ramp leading up from side towards deck
  ramps.push({
    x: -8.5,
    z: zDeck,
    w: 6.2,
    d: 3.2,
    yLow: 0,
    yHigh: 3.6,
    slopeDir: '+x',
    material: 'concrete',
  });
  ramps.push({
    x: 8.5,
    z: zDeck,
    w: 6.2,
    d: 3.2,
    yLow: 0,
    yHigh: 3.6,
    slopeDir: '-x',
    material: 'concrete',
  });
}

export const DESERT_CAMP_MAP: MapDef = {
  id: 'desert_camp',
  name: 'Desert Camp',
  zhName: '沙漠基地',
  subtitle: '經典對稱沙漠軍事基地｜中路貨櫃木箱交火・雙側翼走廊・二樓狙擊制高點・A/B 爆破點',
  recommendedModes: ['tdm', 'blast', 'knife'],
  skyTopColor: '#2c68a8',
  skyBottomColor: '#e8c48d',
  fogColor: '#d9bc92',
  fogNear: 45,
  fogFar: 155,
  sunColor: '#fff2d1',
  sunIntensity: 1.9,
  sunPos: [38, 52, -25],
  ambientColor: '#ffdcb4',
  ambientIntensity: 0.8,
  bounds: { minX: -31.5, maxX: 31.5, minZ: -39.5, maxZ: 39.5 },
  deathY: -10,
  boxes,
  ramps,
  alphaSpawns: [
    { x: -8, y: 0.05, z: -34, yaw: Math.PI },
    { x: -4, y: 0.05, z: -35, yaw: Math.PI },
    { x: 0, y: 0.05, z: -35, yaw: Math.PI },
    { x: 4, y: 0.05, z: -35, yaw: Math.PI },
    { x: 8, y: 0.05, z: -34, yaw: Math.PI },
  ],
  bravoSpawns: [
    { x: -8, y: 0.05, z: 34, yaw: 0 },
    { x: -4, y: 0.05, z: 35, yaw: 0 },
    { x: 0, y: 0.05, z: 35, yaw: 0 },
    { x: 4, y: 0.05, z: 35, yaw: 0 },
    { x: 8, y: 0.05, z: 34, yaw: 0 },
  ],
  waypoints: [
    { x: -25, y: 0, z: -15 },
    { x: -25, y: 0, z: 0 },
    { x: -25, y: 0, z: 15 },
    { x: 25, y: 0, z: -15 },
    { x: 25, y: 0, z: 0 },
    { x: 25, y: 0, z: 15 },
    { x: -12, y: 0, z: -8 },
    { x: 12, y: 0, z: 8 },
    { x: -12, y: 0, z: 8 },
    { x: 12, y: 0, z: -8 },
    { x: 0, y: 0, z: -9 },
    { x: 0, y: 0, z: 9 },
    { x: 0, y: 3.6, z: -16.5 },
    { x: 0, y: 3.6, z: 16.5 },
  ],
  bombSites: [
    { id: 'A', x: -15.5, y: 0.05, z: 10.0, radius: 4.5 },
    { id: 'B', x: 15.5, y: 0.05, z: 10.0, radius: 4.5 },
  ],
  previewCamera: { pos: [34, 24, 34], target: [0, 3, 0] },
};
