import * as THREE from 'three';
import { CharacterId, SkinId, Team, WeaponId } from '../types';
import { getCharacterDef } from '../data/characters';
import { buildWeaponModel } from './weaponModels';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponMount: THREE.Group;
  shieldMesh: THREE.Mesh;
  characterId: CharacterId;
  team: Team;
  equippedWeaponId: WeaponId | null;
  equippedSkinId: SkinId | null;
}

export function buildCharacterRig(characterId: CharacterId, team: Team): CharacterRig {
  const ch = getCharacterDef(characterId);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const slim = ch.slimBody ? 0.88 : 1.0;
  const teamColor = team === 'alpha' ? 0xff3b52 : 0x38bdf8;

  const skinMat = new THREE.MeshStandardMaterial({ color: ch.skinTone, roughness: 0.7, metalness: 0.04 });
  const torsoMat = new THREE.MeshStandardMaterial({ color: ch.torsoColor, roughness: 0.62, metalness: 0.16 });
  const vestMat = new THREE.MeshStandardMaterial({ color: ch.vestColor, roughness: 0.45, metalness: 0.32 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: ch.pantsColor, roughness: 0.72, metalness: 0.08 });
  const bootsMat = new THREE.MeshStandardMaterial({ color: ch.bootsColor, roughness: 0.55, metalness: 0.2 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: ch.helmetColor, roughness: 0.36, metalness: 0.42 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: ch.fpGloveColor, roughness: 0.52, metalness: 0.18 });
  const teamGlowMat = new THREE.MeshStandardMaterial({
    color: teamColor,
    emissive: teamColor,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.5,
  });

  // Torso + Armor Plate Vest (center at Y=1.12)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46 * slim, 0.56, 0.25 * slim), torsoMat);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.5 * slim, 0.42, 0.29 * slim), vestMat);
  vest.position.set(0, 1.15, 0);
  vest.castShadow = true;
  bodyGroup.add(vest);

  // Prominent Team Recognition Glow Strips on Chest, Back, and Both Shoulders!
  const chestBar = new THREE.Mesh(new THREE.BoxGeometry(0.32 * slim, 0.055, 0.31 * slim), teamGlowMat);
  chestBar.position.set(0, 1.27, 0);
  bodyGroup.add(chestBar);

  // Pelvis / Belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.45 * slim, 0.12, 0.26 * slim), bootsMat);
  belt.position.set(0, 0.82, 0);
  bodyGroup.add(belt);

  // Head Group (pivots at Y=1.54)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Distinct Character Headgear & Signature Look!
  if (ch.headStyle === 'nvg_helmet') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), helmetMat);
    helm.position.set(0, 0.03, 0);
    headGroup.add(helm);
    // Dual-tube glowing green Night Vision Goggles!
    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.08), bootsMat);
    nvgMount.position.set(0, 0.08, -0.14);
    headGroup.add(nvgMount);
    const nvgLensMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
    });
    for (const nx of [-0.042, 0.042]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 10), bootsMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(nx, 0.05, -0.17);
      headGroup.add(tube);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 10), nvgLensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(nx, 0.05, -0.212);
      headGroup.add(lens);
    }
  } else if (ch.headStyle === 'arctic_hood') {
    // Snow camo hood + dark skull balaclava mask
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.31, 0.29), helmetMat);
    hood.position.set(0, 0.02, 0.02);
    headGroup.add(hood);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.14, 0.1), bootsMat);
    mask.position.set(0, -0.04, -0.095);
    headGroup.add(mask);
    // White skull teeth bars
    const teeth = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.04, 0.015),
      new THREE.MeshBasicMaterial({ color: 0xf1f5f9 })
    );
    teeth.position.set(0, -0.06, -0.148);
    headGroup.add(teeth);
  } else if (ch.headStyle === 'ponytail_shades') {
    // Sleek dark hair cap + flowing ponytail + reflective dark shades!
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.26), helmetMat);
    hair.position.set(0, 0.1, 0.01);
    headGroup.add(hair);
    const pony = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.025, 0.28, 8), helmetMat);
    pony.position.set(0, -0.02, 0.18);
    pony.rotation.x = 0.45;
    headGroup.add(pony);
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.23, 0.065, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x090b10, metalness: 0.95, roughness: 0.08 })
    );
    shades.position.set(0, 0.025, -0.12);
    headGroup.add(shades);
  } else if (ch.headStyle === 'resort_shades') {
    // Styled hair + vibrant gold-rimmed resort sunglasses!
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.26), helmetMat);
    hair.position.set(0, 0.11, 0);
    headGroup.add(hair);
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.072, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        metalness: 0.92,
        roughness: 0.1,
      })
    );
    shades.position.set(0, 0.03, -0.122);
    headGroup.add(shades);
  } else if (ch.headStyle === 'cyber_visor') {
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), helmetMat);
    headGroup.add(helm);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.29, 0.085, 0.14),
      new THREE.MeshStandardMaterial({
        color: 0x00e5ff,
        emissive: 0x00e5ff,
        emissiveIntensity: 2.0,
        roughness: 0.1,
        metalness: 0.8,
      })
    );
    visor.position.set(0, 0.03, -0.095);
    headGroup.add(visor);
  } else if (ch.headStyle === 'reaper_skull') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.3, 0.29), helmetMat);
    hood.position.set(0, 0.02, 0.02);
    headGroup.add(hood);
    const skull = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.23, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
    );
    skull.position.set(0, -0.01, -0.125);
    headGroup.add(skull);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.02), eyeMat);
    e1.position.set(-0.055, 0.02, -0.155);
    const e2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.02), eyeMat);
    e2.position.set(0.055, 0.02, -0.155);
    headGroup.add(e1, e2);
    // Tactical trench coat tails!
    const coat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.29), torsoMat);
    coat.position.set(0, 0.62, 0.02);
    bodyGroup.add(coat);
  }

  // Arms + Glowing Team Shoulder Pads
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * (0.31 * slim), 1.32, 0);
    // Shoulder pad with team light strip
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.16), vestMat);
    arm.add(shoulder);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.038, 0.17), teamGlowMat);
    strip.position.set(0, 0.03, 0);
    arm.add(strip);
    // Upper + lower arm
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.12), torsoMat);
    upper.position.set(0, -0.22, 0);
    upper.castShadow = true;
    arm.add(upper);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.1), gloveMat);
    hand.position.set(0, -0.47, 0);
    arm.add(hand);
    return arm;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  // Hold-gun default posture (forward along -Z)
  rightArm.rotation.x = Math.PI * 0.42;
  leftArm.rotation.x = Math.PI * 0.36;
  leftArm.rotation.z = -0.22;
  bodyGroup.add(leftArm, rightArm);

  // Weapon mount attached to right hand!
  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.04, -0.46, -0.05);
  weaponMount.rotation.x = -Math.PI * 0.42;
  weaponMount.scale.setScalar(0.95);
  rightArm.add(weaponMount);

  // Legs
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * (0.13 * slim), 0.78, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.16 * slim, 0.52, 0.17 * slim), pantsMat);
    thigh.position.set(0, -0.26, 0);
    thigh.castShadow = true;
    leg.add(thigh);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.17 * slim, 0.28, 0.23 * slim), bootsMat);
    boot.position.set(0, -0.64, -0.02);
    boot.castShadow = true;
    leg.add(boot);
    return leg;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Spawn Shield Translucent Aura (visible during 3s respawn shield)
  const shieldMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 1.95, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shieldMesh.position.set(0, 0.98, 0);
  shieldMesh.visible = false;
  root.add(shieldMesh);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMount,
    shieldMesh,
    characterId,
    team,
    equippedWeaponId: null,
    equippedSkinId: null,
  };
}

export function setRigWeapon(rig: CharacterRig, weaponId: WeaponId, skinId: SkinId): void {
  if (rig.equippedWeaponId === weaponId && rig.equippedSkinId === skinId) return;
  rig.equippedWeaponId = weaponId;
  rig.equippedSkinId = skinId;
  while (rig.weaponMount.children.length > 0) {
    rig.weaponMount.remove(rig.weaponMount.children[0]);
  }
  const built = buildWeaponModel(weaponId, skinId);
  rig.weaponMount.add(built.group);
}

export function animateCharacterRig(
  rig: CharacterRig,
  speed: number,
  crouching: boolean,
  pitch: number,
  alive: boolean,
  timeSec: number,
  hasShield: boolean
): void {
  rig.shieldMesh.visible = alive && hasShield;
  if (hasShield) {
    rig.shieldMesh.rotation.y = timeSec * 2.2;
  }

  if (!alive) {
    // Dramatic fallen death pose
    rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(rig.bodyGroup.rotation.x, -Math.PI / 2, 0.18);
    rig.bodyGroup.position.y = THREE.MathUtils.lerp(rig.bodyGroup.position.y, 0.16, 0.18);
    return;
  }

  rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(rig.bodyGroup.rotation.x, 0, 0.25);
  const targetY = crouching ? -0.34 : 0;
  rig.bodyGroup.position.y = THREE.MathUtils.lerp(rig.bodyGroup.position.y, targetY, 0.25);

  const clampedPitch = THREE.MathUtils.clamp(pitch, -0.9, 0.9);
  rig.headGroup.rotation.x = clampedPitch * 0.7;
  rig.rightArm.rotation.x = Math.PI * 0.44 + clampedPitch * 0.6;
  rig.leftArm.rotation.x = Math.PI * 0.36 + clampedPitch * 0.5;

  // Stride cycle when moving
  const stride = Math.min(1, speed / 5.5);
  const swing = Math.sin(timeSec * 10.5) * 0.65 * stride;
  rig.leftLeg.rotation.x = swing;
  rig.rightLeg.rotation.x = -swing;
}
