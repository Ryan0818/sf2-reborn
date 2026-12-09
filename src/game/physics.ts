import * as THREE from 'three';
import { BouncePadState, GlassTileState, MysteryBoxState, PlayerState } from '../types';
import { MapBoxDef, MapDef, MapRampDef } from '../data/maps';

export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT_STAND = 1.78;
export const PLAYER_HEIGHT_CROUCH = 1.24;
export const EYE_HEIGHT_STAND = 1.58;
export const EYE_HEIGHT_CROUCH = 1.08;

export interface MoveResult {
  grounded: boolean;
  standingGlassId: number | null;
  surfaceSound: 'concrete' | 'metal' | 'glass';
  bouncedPadId: string | null;
  stompedVictimId: string | null;
}

function getRampSurfaceY(ramp: MapRampDef, x: number, z: number): number | null {
  const hw = ramp.w / 2;
  const hd = ramp.d / 2;
  if (x < ramp.x - hw || x > ramp.x + hw || z < ramp.z - hd || z > ramp.z + hd) return null;
  let t = 0;
  if (ramp.slopeDir === '+x') t = (x - (ramp.x - hw)) / ramp.w;
  else if (ramp.slopeDir === '-x') t = ((ramp.x + hw) - x) / ramp.w;
  else if (ramp.slopeDir === '+z') t = (z - (ramp.z - hd)) / ramp.d;
  else t = ((ramp.z + hd) - z) / ramp.d;
  t = Math.max(0, Math.min(1, t));
  return ramp.yLow + (ramp.yHigh - ramp.yLow) * t;
}

function aabbIntersectsBox(
  px: number,
  py: number,
  pz: number,
  radius: number,
  height: number,
  b: MapBoxDef
): boolean {
  const minX = b.x - b.w / 2;
  const maxX = b.x + b.w / 2;
  const minY = b.y - b.h / 2;
  const maxY = b.y + b.h / 2;
  const minZ = b.z - b.d / 2;
  const maxZ = b.z + b.d / 2;
  return (
    px + radius > minX &&
    px - radius < maxX &&
    py + height > minY &&
    py < maxY &&
    pz + radius > minZ &&
    pz - radius < maxZ
  );
}

export function stepPlayerPhysics(
  player: PlayerState,
  dt: number,
  map: MapDef,
  glassTiles: GlassTileState[],
  bouncePads: BouncePadState[],
  allPlayers: PlayerState[],
  gravityMult: number
): MoveResult {
  const height = player.crouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;
  const gravity = 21.5 * gravityMult;
  let grounded = false;
  let standingGlassId: number | null = null;
  let surfaceSound: 'concrete' | 'metal' | 'glass' = 'concrete';
  let bouncedPadId: string | null = null;
  let stompedVictimId: string | null = null;

  const prevY = player.y;

  // Apply gravity
  player.vy -= gravity * dt;
  if (player.vy < -36) player.vy = -36;

  // 1) Horizontal X move & collide
  const oldX = player.x;
  player.x += player.vx * dt;
  player.x = Math.max(map.bounds.minX + PLAYER_RADIUS, Math.min(map.bounds.maxX - PLAYER_RADIUS, player.x));
  for (const b of map.boxes) {
    if (b.collidable === false) continue;
    if (aabbIntersectsBox(player.x, player.y + 0.08, player.z, PLAYER_RADIUS, height - 0.12, b)) {
      // Allow stepping up low curbs <= 0.42m
      const boxTop = b.y + b.h / 2;
      if (boxTop - player.y > 0.42) {
        player.x = oldX;
        player.vx = 0;
        break;
      }
    }
  }

  // 2) Horizontal Z move & collide
  const oldZ = player.z;
  player.z += player.vz * dt;
  player.z = Math.max(map.bounds.minZ + PLAYER_RADIUS, Math.min(map.bounds.maxZ - PLAYER_RADIUS, player.z));
  for (const b of map.boxes) {
    if (b.collidable === false) continue;
    if (aabbIntersectsBox(player.x, player.y + 0.08, player.z, PLAYER_RADIUS, height - 0.12, b)) {
      const boxTop = b.y + b.h / 2;
      if (boxTop - player.y > 0.42) {
        player.z = oldZ;
        player.vz = 0;
        break;
      }
    }
  }

  // 3) Vertical Y move & floor/ceiling resolution
  player.y += player.vy * dt;

  // Check static boxes
  for (const b of map.boxes) {
    if (b.collidable === false) continue;
    const minX = b.x - b.w / 2;
    const maxX = b.x + b.w / 2;
    const minZ = b.z - b.d / 2;
    const maxZ = b.z + b.d / 2;
    if (player.x + PLAYER_RADIUS <= minX || player.x - PLAYER_RADIUS >= maxX) continue;
    if (player.z + PLAYER_RADIUS <= minZ || player.z - PLAYER_RADIUS >= maxZ) continue;

    const boxTop = b.y + b.h / 2;
    const boxBot = b.y - b.h / 2;

    if (player.vy <= 0 && prevY >= boxTop - 0.45 && player.y <= boxTop) {
      player.y = boxTop;
      player.vy = 0;
      grounded = true;
      surfaceSound = b.surfaceSound ?? 'concrete';
    } else if (player.vy > 0 && prevY + height <= boxBot + 0.3 && player.y + height >= boxBot) {
      player.y = boxBot - height;
      player.vy = 0;
    }
  }

  // Check sloped ramps!
  for (const r of map.ramps) {
    const sy = getRampSurfaceY(r, player.x, player.z);
    if (sy !== null && player.vy <= 1.0 && prevY >= sy - 0.65 && player.y <= sy + 0.2) {
      player.y = sy;
      player.vy = 0;
      grounded = true;
      surfaceSound = r.material === 'metal' ? 'metal' : 'concrete';
    }
  }

  // Check unbroken Glass Tiles!
  if (glassTiles.length > 0) {
    let bestTile: GlassTileState | null = null;
    for (const tile of glassTiles) {
      if (tile.broken) continue;
      const half = tile.size / 2;
      if (
        player.x + PLAYER_RADIUS * 0.72 < tile.x - half ||
        player.x - PLAYER_RADIUS * 0.72 > tile.x + half ||
        player.z + PLAYER_RADIUS * 0.72 < tile.z - half ||
        player.z - PLAYER_RADIUS * 0.72 > tile.z + half
      ) {
        continue;
      }
      const tileTop = tile.y;
      const tileBot = tile.y - 0.24;
      if (player.vy <= 0 && prevY >= tileTop - 0.52 && player.y <= tileTop + 0.04) {
        if (!bestTile || tileTop > bestTile.y) {
          bestTile = tile;
        }
      } else if (player.vy > 0 && player.vy <= 14 && prevY + height <= tileBot + 0.25 && player.y + height >= tileBot) {
        player.y = tileBot - height;
        player.vy = 0;
      }
    }
    if (bestTile) {
      player.y = bestTile.y;
      player.vy = 0;
      grounded = true;
      standingGlassId = bestTile.id;
      surfaceSound = 'glass';
    }
  }

  // Check Moving Bounce Pads (Y = -10 redemption launch!)
  if (bouncePads.length > 0 && player.vy <= 2) {
    for (const pad of bouncePads) {
      const dx = player.x - pad.x;
      const dz = player.z - pad.z;
      const distSq = dx * dx + dz * dz;
      if (distSq <= 2.25 * 2.25 && prevY >= pad.y - 0.8 && player.y <= pad.y + 0.95) {
        player.y = pad.y + 0.35;
        // High launch velocity adjusted gently with gravity so player vaults all the way back to Top (Y=16), Mid (Y=8), or Bottom (Y=0) tier!
        player.vy = 35.5 * Math.sqrt(Math.max(0.45, gravityMult));
        grounded = false;
        bouncedPadId = pad.id;
        break;
      }
    }
  }

  // Check Aerial Head-Stomp Instant Kill! (Landing from above onto enemy's head!)
  if (player.vy < -4.2) {
    for (const other of allPlayers) {
      if (!other.alive || other.id === player.id || other.team === player.team) continue;
      const dx = player.x - other.x;
      const dz = player.z - other.z;
      if (dx * dx + dz * dz < 0.82 * 0.82) {
        const otherHeadY = other.y + (other.crouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND);
        if (prevY >= otherHeadY - 0.45 && player.y <= otherHeadY + 0.28) {
          stompedVictimId = other.id;
          player.vy = 9.5; // crisp stomp rebound hop!
          break;
        }
      }
    }
  }

  player.grounded = grounded;
  return { grounded, standingGlassId, surfaceSound, bouncedPadId, stompedVictimId };
}

// Analytical Ray-AABB intersection returning distance t >= 0 and surface normal
function rayIntersectsAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
): { t: number; nx: number; ny: number; nz: number } | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  let nx = 0, ny = 0, nz = 0;

  const checkAxis = (o: number, d: number, mn: number, mx: number, ax: number, ay: number, az: number): boolean => {
    if (Math.abs(d) < 1e-8) {
      return o >= mn && o <= mx;
    }
    let t1 = (mn - o) / d;
    let t2 = (mx - o) / d;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = ax * sign;
      ny = ay * sign;
      nz = az * sign;
    }
    if (t2 < tmax) tmax = t2;
    return tmin <= tmax && tmax >= 0;
  };

  if (!checkAxis(ox, dx, minX, maxX, 1, 0, 0)) return null;
  if (!checkAxis(oy, dy, minY, maxY, 0, 1, 0)) return null;
  if (!checkAxis(oz, dz, minZ, maxZ, 0, 0, 1)) return null;

  const t = tmin >= 0 ? tmin : tmax;
  if (t < 0) return null;
  return { t, nx, ny, nz };
}

export interface CombatRayHit {
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  kind: 'wall' | 'glass' | 'player' | 'mystery_box';
  playerId?: string;
  hitZone?: 'head' | 'torso' | 'limb';
  glassId?: number;
  mysteryBoxId?: string;
}

export function castCombatRay(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  shooterId: string,
  shooterTeam: string,
  map: MapDef,
  glassTiles: GlassTileState[],
  mysteryBoxes: MysteryBoxState[],
  players: PlayerState[]
): CombatRayHit | null {
  let best: CombatRayHit | null = null;
  let bestDist = maxDist;

  const ox = origin.x, oy = origin.y, oz = origin.z;
  const dx = dir.x, dy = dir.y, dz = dir.z;

  // 1) Static map boxes
  for (const b of map.boxes) {
    if (b.collidable === false) continue;
    const hit = rayIntersectsAABB(
      ox, oy, oz, dx, dy, dz,
      b.x - b.w / 2, b.y - b.h / 2, b.z - b.d / 2,
      b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2
    );
    if (hit && hit.t < bestDist) {
      bestDist = hit.t;
      best = {
        distance: hit.t,
        point: new THREE.Vector3(ox + dx * hit.t, oy + dy * hit.t, oz + dz * hit.t),
        normal: new THREE.Vector3(hit.nx, hit.ny, hit.nz),
        kind: 'wall',
      };
    }
  }

  // 2) Unbroken Glass Tiles
  for (const g of glassTiles) {
    if (g.broken) continue;
    const h = g.size / 2;
    const hit = rayIntersectsAABB(
      ox, oy, oz, dx, dy, dz,
      g.x - h, g.y - 0.24, g.z - h,
      g.x + h, g.y + 0.02, g.z + h
    );
    if (hit && hit.t < bestDist) {
      bestDist = hit.t;
      best = {
        distance: hit.t,
        point: new THREE.Vector3(ox + dx * hit.t, oy + dy * hit.t, oz + dz * hit.t),
        normal: new THREE.Vector3(hit.nx, hit.ny, hit.nz),
        kind: 'glass',
        glassId: g.id,
      };
    }
  }

  // 3) Active Mystery Boxes (shoot to pop!)
  for (const mb of mysteryBoxes) {
    if (!mb.active) continue;
    const hit = rayIntersectsAABB(
      ox, oy, oz, dx, dy, dz,
      mb.x - 0.65, mb.y - 0.65, mb.z - 0.65,
      mb.x + 0.65, mb.y + 0.65, mb.z + 0.65
    );
    if (hit && hit.t < bestDist) {
      bestDist = hit.t;
      best = {
        distance: hit.t,
        point: new THREE.Vector3(ox + dx * hit.t, oy + dy * hit.t, oz + dz * hit.t),
        normal: new THREE.Vector3(hit.nx, hit.ny, hit.nz),
        kind: 'mystery_box',
        mysteryBoxId: mb.id,
      };
    }
  }

  // 4) Enemy Player Hitboxes (Head / Torso / Limbs)
  for (const p of players) {
    if (!p.alive || p.id === shooterId || p.team === shooterTeam) continue;
    const crouchOff = p.crouching ? -0.45 : 0;

    // Head box (generous crisp FPS head hitbox!)
    const headHit = rayIntersectsAABB(
      ox, oy, oz, dx, dy, dz,
      p.x - 0.24, p.y + 1.42 + crouchOff, p.z - 0.24,
      p.x + 0.24, p.y + 1.84 + crouchOff, p.z + 0.24
    );
    if (headHit && headHit.t < bestDist) {
      bestDist = headHit.t;
      best = {
        distance: headHit.t,
        point: new THREE.Vector3(ox + dx * headHit.t, oy + dy * headHit.t, oz + dz * headHit.t),
        normal: new THREE.Vector3(headHit.nx, headHit.ny, headHit.nz),
        kind: 'player',
        playerId: p.id,
        hitZone: 'head',
      };
      continue;
    }

    // Torso box
    const torsoHit = rayIntersectsAABB(
      ox, oy, oz, dx, dy, dz,
      p.x - 0.36, p.y + 0.78 + crouchOff * 0.5, p.z - 0.36,
      p.x + 0.36, p.y + 1.44 + crouchOff, p.z + 0.36
    );
    if (torsoHit && torsoHit.t < bestDist) {
      bestDist = torsoHit.t;
      best = {
        distance: torsoHit.t,
        point: new THREE.Vector3(ox + dx * torsoHit.t, oy + dy * torsoHit.t, oz + dz * torsoHit.t),
        normal: new THREE.Vector3(torsoHit.nx, torsoHit.ny, torsoHit.nz),
        kind: 'player',
        playerId: p.id,
        hitZone: 'torso',
      };
      continue;
    }

    // Limbs / Legs box
    const limbHit = rayIntersectsAABB(
      ox, oy, oz, dx, dy, dz,
      p.x - 0.34, p.y, p.z - 0.34,
      p.x + 0.34, p.y + 0.8, p.z + 0.34
    );
    if (limbHit && limbHit.t < bestDist) {
      bestDist = limbHit.t;
      best = {
        distance: limbHit.t,
        point: new THREE.Vector3(ox + dx * limbHit.t, oy + dy * limbHit.t, oz + dz * limbHit.t),
        normal: new THREE.Vector3(limbHit.nx, limbHit.ny, limbHit.nz),
        kind: 'player',
        playerId: p.id,
        hitZone: 'limb',
      };
    }
  }

  return best;
}

export function hasLineOfSight(
  from: THREE.Vector3,
  to: THREE.Vector3,
  map: MapDef
): boolean {
  const dir = new THREE.Vector3().subVectors(to, from);
  const dist = dir.length();
  if (dist < 0.1) return true;
  dir.divideScalar(dist);
  for (const b of map.boxes) {
    if (b.collidable === false || b.material === 'glass_wall') continue;
    const hit = rayIntersectsAABB(
      from.x, from.y, from.z,
      dir.x, dir.y, dir.z,
      b.x - b.w / 2, b.y - b.h / 2, b.z - b.d / 2,
      b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2
    );
    if (hit && hit.t < dist - 0.3) return false;
  }
  return true;
}
