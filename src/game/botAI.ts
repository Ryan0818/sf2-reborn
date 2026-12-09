import * as THREE from 'three';
import {
  BombState,
  BotDifficulty,
  BouncePadState,
  CharacterId,
  GameRules,
  GlassTileState,
  LoadoutConfig,
  MysteryBoxState,
  PlayerState,
  SkinId,
  WeaponId,
} from '../types';
import { MapDef } from '../data/maps';
import { getWeaponDef, PRIMARY_WEAPONS, SECONDARY_WEAPONS, MELEE_WEAPONS } from '../data/weapons';
import { CHARACTER_LIST } from '../data/characters';
import { SKIN_LIST } from '../data/skins';
import { EYE_HEIGHT_STAND, hasLineOfSight } from './physics';

const BOT_NAMES = [
  '幽靈狙神',
  '赤色閃電',
  '鏡面獵手',
  '雷神突擊',
  '櫻花刺客',
  '沙漠孤狼',
  '暗夜魅影',
  '戰術鐵壁',
  '銀翼隊長',
  '極地獵鷹',
  '熾紅戰神',
  '死神特勤',
];

interface BotBrain {
  waypointIdx: number;
  strafeDir: number;
  strafeChangeAt: number;
  nextFireAt: number;
  jumpCooldownAt: number;
  targetSiteIdx: number;
}

const brains = new Map<string, BotBrain>();

export function createBotLoadout(seed: number): {
  name: string;
  character: CharacterId;
  rankIndex: number;
  loadout: LoadoutConfig;
} {
  const name = `[AI] ${BOT_NAMES[seed % BOT_NAMES.length]}`;
  const character = CHARACTER_LIST[seed % CHARACTER_LIST.length].id;
  const premiumSkins = SKIN_LIST.filter((s) => s.id !== 'standard');
  const skin: SkinId = premiumSkins[seed % premiumSkins.length].id;
  const primary: WeaponId = PRIMARY_WEAPONS[seed % PRIMARY_WEAPONS.length];
  const secondary: WeaponId = SECONDARY_WEAPONS[seed % SECONDARY_WEAPONS.length];
  const melee: WeaponId = MELEE_WEAPONS[seed % MELEE_WEAPONS.length];
  const rankIndex = 3 + (seed % 9);

  const weaponSkins: Partial<Record<WeaponId, SkinId>> = {
    [primary]: skin,
    [secondary]: skin,
    [melee]: skin,
    m92fs: skin,
    cz700: skin,
    m200: skin,
    shotgun_tactical: skin,
    crossbow: skin,
  };

  return {
    name,
    character,
    rankIndex,
    loadout: {
      primary,
      secondary,
      melee,
      weaponSkins,
      defaultSkin: skin,
      character,
      rankOverride: rankIndex,
    },
  };
}

function getDiffParams(diff: BotDifficulty): { aimJitter: number; fireIntervalMult: number; aggroRange: number } {
  if (diff === 'recruit') return { aimJitter: 0.12, fireIntervalMult: 1.8, aggroRange: 34 };
  if (diff === 'elite') return { aimJitter: 0.028, fireIntervalMult: 0.95, aggroRange: 64 };
  return { aimJitter: 0.065, fireIntervalMult: 1.25, aggroRange: 50 };
}

function isGlassHoleAt(x: number, y: number, z: number, glassTiles: GlassTileState[]): boolean {
  if (glassTiles.length === 0) return false;
  // On spawn platforms (|z| > 12.6 and y >= 15), no hole
  if (Math.abs(z) > 12.5 && y >= 15.2) return false;
  let foundTier = false;
  for (const t of glassTiles) {
    if (Math.abs(t.y - y) > 1.8) continue;
    const h = t.size / 2;
    if (x >= t.x - h && x <= t.x + h && z >= t.z - h && z <= t.z + h) {
      foundTier = true;
      return t.broken;
    }
  }
  return !foundTier && Math.abs(z) <= 12.5;
}

export interface BotAction {
  fire?: {
    origin: THREE.Vector3;
    dir: THREE.Vector3;
    weaponId: WeaponId;
    skinId: SkinId;
    spreadRad: number;
    heavyMelee?: boolean;
  };
  holdE?: boolean;
}

export function updateBotAI(
  bot: PlayerState,
  dt: number,
  now: number,
  map: MapDef,
  rules: GameRules,
  players: PlayerState[],
  glassTiles: GlassTileState[],
  bouncePads: BouncePadState[],
  mysteryBoxes: MysteryBoxState[],
  bomb: BombState
): BotAction {
  if (!bot.alive) return {};

  let brain = brains.get(bot.id);
  if (!brain) {
    brain = {
      waypointIdx: Math.floor(Math.random() * Math.max(1, map.waypoints.length)),
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeChangeAt: now + 1500,
      nextFireAt: now + 400 + Math.random() * 500,
      jumpCooldownAt: 0,
      targetSiteIdx: Math.random() < 0.5 ? 0 : 1,
    };
    brains.set(bot.id, brain);
  }

  // Prefer best available weapon in slots (e.g., if Glass Mode Mystery Box granted Shotgun or Crossbow!)
  if (bot.slots[1] && bot.activeWeapon !== bot.slots[1] && (bot.ammoInMag[bot.slots[1]] ?? 0) > 0) {
    bot.activeWeapon = bot.slots[1];
    bot.activeSkin = bot.loadout.weaponSkins[bot.activeWeapon] ?? bot.loadout.defaultSkin;
  }

  const w = getWeaponDef(bot.activeWeapon);
  const diff = getDiffParams(rules.botDifficulty);
  const botEye = new THREE.Vector3(bot.x, bot.y + EYE_HEIGHT_STAND, bot.z);

  // Auto-refill bot mag if empty
  if (w.magSize > 0 && (bot.ammoInMag[bot.activeWeapon] ?? 0) <= 0) {
    bot.ammoInMag[bot.activeWeapon] = w.magSize;
    brain.nextFireAt = now + 900;
  }

  // 1) Falling toward abyss? Steer mid-air toward nearest moving bounce pad!
  if (map.glassConfig && bot.y < -0.5 && !bot.grounded && bouncePads.length > 0) {
    let bestPad = bouncePads[0];
    let bestD = Infinity;
    for (const p of bouncePads) {
      const d = Math.hypot(p.x - bot.x, p.z - bot.z);
      if (d < bestD) {
        bestD = d;
        bestPad = p;
      }
    }
    const dx = bestPad.x - bot.x;
    const dz = bestPad.z - bot.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const spd = 6.8 * rules.moveSpeedMult;
    bot.vx = THREE.MathUtils.lerp(bot.vx, (dx / len) * spd, Math.min(1, 6 * dt));
    bot.vz = THREE.MathUtils.lerp(bot.vz, (dz / len) * spd, Math.min(1, 6 * dt));
    return {};
  }

  // 2) Find best visible enemy
  let targetEnemy: PlayerState | null = null;
  let targetEnemyDist = Infinity;
  for (const p of players) {
    if (!p.alive || p.team === bot.team) continue;
    const d = Math.hypot(p.x - bot.x, p.y - bot.y, p.z - bot.z);
    if (d > diff.aggroRange) continue;
    const pEye = new THREE.Vector3(p.x, p.y + 1.3, p.z);
    if (hasLineOfSight(botEye, pEye, map) && d < targetEnemyDist) {
      targetEnemyDist = d;
      targetEnemy = p;
    }
  }

  // 3) Glass Mode: Check if an enemy is standing on a glowing red glass tile we can shatter!
  let aimPoint: THREE.Vector3 | null = null;
  let shootingGlassTarget = false;
  let shootingMysteryBox = false;

  if (rules.mode === 'glass' && glassTiles.length > 0 && w.category !== 'melee') {
    // Check nearby active mystery box first if bot only has starter pistol!
    if (!bot.slots[1]) {
      for (const mb of mysteryBoxes) {
        if (!mb.active) continue;
        const d = Math.hypot(mb.x - bot.x, mb.y - bot.y, mb.z - bot.z);
        if (d < 16 && hasLineOfSight(botEye, new THREE.Vector3(mb.x, mb.y, mb.z), map)) {
          aimPoint = new THREE.Vector3(mb.x, mb.y, mb.z);
          shootingMysteryBox = true;
          break;
        }
      }
    }

    // Prioritize shooting red glowing glass tile under an enemy!
    if (!aimPoint && targetEnemy && Math.random() < 0.58) {
      for (const t of glassTiles) {
        if (t.broken || t.stepGlow < 0.35) continue;
        if (
          Math.abs(t.x - targetEnemy.x) < t.size * 0.65 &&
          Math.abs(t.z - targetEnemy.z) < t.size * 0.65 &&
          Math.abs(t.y - targetEnemy.y) < 1.2
        ) {
          aimPoint = new THREE.Vector3(t.x, t.y - 0.08, t.z);
          shootingGlassTarget = true;
          break;
        }
      }
    }
  }

  if (!aimPoint && targetEnemy) {
    // Aim at head/chest depending on difficulty and headshot-only rule
    const aimY = rules.headshotOnly || rules.botDifficulty === 'elite' ? 1.56 : 1.24;
    aimPoint = new THREE.Vector3(targetEnemy.x, targetEnemy.y + aimY, targetEnemy.z);
  }

  // 4) Determine movement goal
  let goalX = 0;
  let goalZ = 0;
  let holdE = false;

  // Blast Mode objective priority!
  if (rules.mode === 'blast' && map.bombSites && map.bombSites.length > 0) {
    if (bot.team === 'alpha' && bomb.dropped && !bomb.planted) {
      // Rush to pick up dropped C4!
      goalX = bomb.dropX;
      goalZ = bomb.dropZ;
    } else if (bot.team === 'alpha' && bot.hasC4 && !bomb.planted) {
      const site = map.bombSites[brain.targetSiteIdx % map.bombSites.length];
      goalX = site.x;
      goalZ = site.z;
      if (Math.hypot(site.x - bot.x, site.z - bot.z) < site.radius * 0.85) {
        holdE = true;
      }
    } else if (bot.team === 'bravo' && bomb.planted && !bomb.defused && !bomb.exploded) {
      goalX = bomb.x;
      goalZ = bomb.z;
      if (Math.hypot(bomb.x - bot.x, bomb.z - bot.z) < 2.6) {
        holdE = true;
      }
    }
  }

  if (!holdE) {
    if (rules.mode === 'glass' && !bot.slots[1]) {
      // Rush nearest mystery box on same tier
      let nearMb: MysteryBoxState | null = null;
      let nearD = Infinity;
      for (const mb of mysteryBoxes) {
        if (!mb.active || Math.abs(mb.y - bot.y) > 2.5) continue;
        const d = Math.hypot(mb.x - bot.x, mb.z - bot.z);
        if (d < nearD) {
          nearD = d;
          nearMb = mb;
        }
      }
      if (nearMb) {
        goalX = nearMb.x;
        goalZ = nearMb.z;
      }
    }

    if (goalX === 0 && goalZ === 0) {
      if (targetEnemy && (w.category === 'melee' || targetEnemyDist < 12)) {
        // Close combat or melee rush
        goalX = targetEnemy.x;
        goalZ = targetEnemy.z;
      } else if (map.waypoints.length > 0) {
        const wp = map.waypoints[brain.waypointIdx % map.waypoints.length];
        if (Math.hypot(wp.x - bot.x, wp.z - bot.z) < 2.8) {
          brain.waypointIdx = Math.floor(Math.random() * map.waypoints.length);
        }
        const curWp = map.waypoints[brain.waypointIdx % map.waypoints.length];
        goalX = curWp.x;
        goalZ = curWp.z;
      }
    }
  }

  // Compute movement vector
  let moveX = goalX - bot.x;
  let moveZ = goalZ - bot.z;
  const moveLen = Math.hypot(moveX, moveZ);
  if (moveLen > 0.25 && !holdE) {
    moveX /= moveLen;
    moveZ /= moveLen;
  } else {
    moveX = 0;
    moveZ = 0;
  }

  // Combat strafing when engaging enemy (except melee/bomb hold)
  if (targetEnemy && !holdE && w.category !== 'melee' && targetEnemyDist < 22) {
    if (now > brain.strafeChangeAt) {
      brain.strafeDir = -brain.strafeDir;
      brain.strafeChangeAt = now + 900 + Math.random() * 1400;
    }
    const toEx = targetEnemy.x - bot.x;
    const toEz = targetEnemy.z - bot.z;
    const d = Math.max(0.1, Math.hypot(toEx, toEz));
    const perpX = (-toEz / d) * brain.strafeDir;
    const perpZ = (toEx / d) * brain.strafeDir;
    moveX = moveX * 0.35 + perpX * 0.85;
    moveZ = moveZ * 0.35 + perpZ * 0.85;
    const ml = Math.max(0.01, Math.hypot(moveX, moveZ));
    moveX /= ml;
    moveZ /= ml;
  }

  // Glass Mode Hole Avoidance & Jumping!
  if (rules.mode === 'glass' && glassTiles.length > 0 && (moveX !== 0 || moveZ !== 0)) {
    const probeX = bot.x + moveX * 1.9;
    const probeZ = bot.z + moveZ * 1.9;
    if (isGlassHoleAt(probeX, bot.y, probeZ, glassTiles)) {
      // Can we jump across to intact glass 3.8m ahead?
      const farX = bot.x + moveX * 3.8;
      const farZ = bot.z + moveZ * 3.8;
      if (bot.grounded && now > brain.jumpCooldownAt && !isGlassHoleAt(farX, bot.y, farZ, glassTiles)) {
        bot.vy = 8.4 * Math.sqrt(Math.max(0.4, rules.gravityMult));
        bot.grounded = false;
        brain.jumpCooldownAt = now + 900;
      } else {
        // Steer sideways to avoid falling into hole!
        const leftX = -moveZ;
        const leftZ = moveX;
        if (!isGlassHoleAt(bot.x + leftX * 1.8, bot.y, bot.z + leftZ * 1.8, glassTiles)) {
          moveX = leftX;
          moveZ = leftZ;
        } else {
          moveX = -leftX;
          moveZ = -leftZ;
        }
        brain.waypointIdx = Math.floor(Math.random() * Math.max(1, map.waypoints.length));
      }
    }
  }

  const moveSpd = (holdE ? 0 : 5.9) * w.moveSpeedFactor * rules.moveSpeedMult;
  bot.vx = THREE.MathUtils.lerp(bot.vx, moveX * moveSpd, Math.min(1, 9 * dt));
  bot.vz = THREE.MathUtils.lerp(bot.vz, moveZ * moveSpd, Math.min(1, 9 * dt));
  bot.sprinting = !targetEnemy && moveLen > 6 && !holdE;
  bot.crouching = holdE;

  // Smooth Aiming Yaw & Pitch
  let fireAction: BotAction['fire'];
  if (aimPoint) {
    const dx = aimPoint.x - botEye.x;
    const dy = aimPoint.y - botEye.y;
    const dz = aimPoint.z - botEye.z;
    const distXZ = Math.max(0.01, Math.hypot(dx, dz));
    const targetYaw = Math.atan2(-dx, -dz);
    const targetPitch = THREE.MathUtils.clamp(Math.atan2(dy, distXZ), -1.3, 1.3);
    // Smooth shortest-angle yaw turn
    let deltaYaw = targetYaw - bot.yaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    bot.yaw += deltaYaw * Math.min(1, 10 * dt);
    bot.pitch = THREE.MathUtils.lerp(bot.pitch, targetPitch, Math.min(1, 10 * dt));

    // Fire when lined up!
    const dist3d = Math.hypot(dx, dy, dz);
    const inRange = w.category === 'melee' ? dist3d <= (w.meleeRange ?? 2.6) + 0.5 : dist3d <= w.range;
    if (Math.abs(deltaYaw) < 0.25 && inRange && now >= brain.nextFireAt) {
      const baseCd = Math.max(110, (60 / w.rpm) * 1000 * diff.fireIntervalMult);
      brain.nextFireAt = now + baseCd * (0.85 + Math.random() * 0.45);
      const dir = new THREE.Vector3(dx, dy, dz).normalize();
      if (!shootingGlassTarget && !shootingMysteryBox) {
        dir.x += (Math.random() - 0.5) * diff.aimJitter;
        dir.y += (Math.random() - 0.5) * diff.aimJitter * 0.7;
        dir.z += (Math.random() - 0.5) * diff.aimJitter;
        dir.normalize();
      }
      if (!rules.infiniteAmmo && w.magSize > 0) {
        bot.ammoInMag[bot.activeWeapon] = Math.max(0, (bot.ammoInMag[bot.activeWeapon] ?? w.magSize) - 1);
      }
      fireAction = {
        origin: botEye.clone(),
        dir,
        weaponId: bot.activeWeapon,
        skinId: bot.activeSkin,
        spreadRad: w.spreadBase + diff.aimJitter * 0.35,
        heavyMelee: w.category === 'melee' && Math.random() < 0.45,
      };
    }
  } else if (moveX !== 0 || moveZ !== 0) {
    const targetYaw = Math.atan2(-moveX, -moveZ);
    let deltaYaw = targetYaw - bot.yaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    bot.yaw += deltaYaw * Math.min(1, 7 * dt);
    bot.pitch = THREE.MathUtils.lerp(bot.pitch, 0, Math.min(1, 6 * dt));
  }

  return { fire: fireAction, holdE };
}
