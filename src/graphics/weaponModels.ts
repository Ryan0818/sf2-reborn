import * as THREE from 'three';
import { CharacterId, SkinId, WeaponId } from '../types';
import { getSkinDef } from '../data/skins';
import { getCharacterDef } from '../data/characters';
import { createWeaponMaterial } from './textures';

export interface BuiltWeapon {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  boltHandle?: THREE.Object3D;
  ejectionPoint: THREE.Object3D;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function cyl(
  rt: number,
  rb: number,
  len: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rotX = Math.PI / 2
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, 12), mat);
  m.position.set(x, y, z);
  m.rotation.x = rotX;
  return m;
}

export function buildWeaponModel(weaponId: WeaponId, skinId: SkinId): BuiltWeapon {
  const group = new THREE.Group();
  const skinMat = createWeaponMaterial(skinId);
  const skin = getSkinDef(skinId);

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1b2028,
    metalness: 0.78,
    roughness: 0.34,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x12151a,
    metalness: 0.15,
    roughness: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: skinId === 'golden_dragon' ? 0xf5c542 : 0xcbd5e1,
    metalness: 0.94,
    roughness: 0.14,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: skin.scopeFrameColor ? new THREE.Color(skin.scopeFrameColor) : new THREE.Color(0x38bdf8),
    emissive: skin.scopeFrameColor ? new THREE.Color(skin.scopeFrameColor) : new THREE.Color(0x0ea5e9),
    emissiveIntensity: 0.75,
    metalness: 0.9,
    roughness: 0.08,
  });

  const muzzlePoint = new THREE.Object3D();
  const ejectionPoint = new THREE.Object3D();
  ejectionPoint.position.set(0.05, 0.04, -0.05);
  let boltHandle: THREE.Object3D | undefined;

  let barrelEndZ = -0.52;
  let railY = 0.075;
  let supportsAttachments = false;

  if (weaponId === 'm4a1' || weaponId === 'sig551' || weaponId === 'g36c') {
    supportsAttachments = true;
    const isShort = weaponId === 'g36c';
    const isLong = weaponId === 'sig551';
    const handLen = isShort ? 0.24 : isLong ? 0.36 : 0.3;
    barrelEndZ = isShort ? -0.46 : isLong ? -0.62 : -0.55;

    // Upper & lower receiver
    group.add(box(0.068, 0.092, 0.28, skinMat, 0, 0.01, -0.04));
    // Handguard / quad rail
    group.add(box(0.056, 0.062, handLen, skinMat, 0, 0.018, -0.18 - handLen / 2));
    // Picatinny top rail
    group.add(box(0.028, 0.016, 0.24 + handLen * 0.8, darkMetal, 0, 0.062, -0.14));
    // Barrel
    const bLen = Math.abs(barrelEndZ) - (0.18 + handLen);
    group.add(cyl(0.013, 0.014, bLen + 0.06, darkMetal, 0, 0.02, barrelEndZ + bLen / 2));
    // Flash hider
    group.add(cyl(0.018, 0.016, 0.055, chromeMat, 0, 0.02, barrelEndZ));
    // Stock
    group.add(cyl(0.018, 0.018, 0.18, darkMetal, 0, 0.015, 0.17));
    group.add(box(0.044, 0.125, 0.12, skinMat, 0, -0.008, 0.25));
    // Pistol grip
    const grip = box(0.04, 0.12, 0.055, gripMat, 0, -0.08, 0.055);
    grip.rotation.x = 0.24;
    group.add(grip);
    // Curved STANAG magazine
    const mag1 = box(0.036, 0.11, 0.068, darkMetal, 0, -0.08, -0.09);
    mag1.rotation.x = -0.12;
    group.add(mag1);
    const mag2 = box(0.036, 0.09, 0.064, skinMat, 0, -0.155, -0.112);
    mag2.rotation.x = -0.25;
    group.add(mag2);
    // Front iron sight post
    group.add(box(0.014, 0.045, 0.022, darkMetal, 0, 0.058, barrelEndZ + 0.08));
    if (weaponId === 'g36c') {
      // Iconic G36C raised top carry-rail bridge
      group.add(box(0.032, 0.018, 0.34, darkMetal, 0, 0.092, -0.1));
      group.add(box(0.024, 0.035, 0.024, darkMetal, 0, 0.072, 0.05));
      group.add(box(0.024, 0.035, 0.024, darkMetal, 0, 0.072, -0.24));
      railY = 0.105;
    }
  } else if (weaponId === 'ak103') {
    supportsAttachments = true;
    barrelEndZ = -0.58;
    // Receiver
    group.add(box(0.066, 0.085, 0.29, skinMat, 0, 0.008, -0.03));
    // Dust cover chamfer
    group.add(box(0.054, 0.026, 0.25, skinMat, 0, 0.056, -0.01));
    // Handguard + upper gas tube
    group.add(box(0.054, 0.055, 0.24, skinMat, 0, 0.006, -0.28));
    group.add(cyl(0.014, 0.014, 0.22, darkMetal, 0, 0.042, -0.27));
    // Barrel & compensator
    group.add(cyl(0.013, 0.015, 0.22, darkMetal, 0, 0.012, -0.47));
    group.add(cyl(0.019, 0.017, 0.05, chromeMat, 0, 0.012, -0.58));
    // Angled classic AK stock
    const stock = box(0.045, 0.105, 0.24, skinMat, 0, -0.025, 0.21);
    stock.rotation.x = 0.12;
    group.add(stock);
    // Grip
    const grip = box(0.038, 0.115, 0.05, gripMat, 0, -0.082, 0.065);
    grip.rotation.x = 0.26;
    group.add(grip);
    // Iconic steeply curved banana mag
    const m1 = box(0.036, 0.12, 0.068, darkMetal, 0, -0.09, -0.1);
    m1.rotation.x = -0.18;
    group.add(m1);
    const m2 = box(0.036, 0.11, 0.064, skinMat, 0, -0.18, -0.145);
    m2.rotation.x = -0.45;
    group.add(m2);
    // Front AK hood sight
    group.add(box(0.016, 0.055, 0.02, darkMetal, 0, 0.048, -0.53));
  } else if (weaponId === 'famas') {
    supportsAttachments = true;
    barrelEndZ = -0.46;
    // Bullpup compact receiver + rear stock integrated
    group.add(box(0.068, 0.115, 0.44, skinMat, 0, 0.0, -0.01));
    // Iconic tall French carry handle arch
    group.add(box(0.036, 0.022, 0.34, darkMetal, 0, 0.115, -0.08));
    group.add(box(0.034, 0.06, 0.032, darkMetal, 0, 0.082, 0.07));
    group.add(box(0.034, 0.06, 0.032, darkMetal, 0, 0.082, -0.23));
    railY = 0.13;
    // Barrel protruding forward
    group.add(cyl(0.013, 0.014, 0.24, darkMetal, 0, 0.022, -0.34));
    // Forward grip & rear bullpup magazine!
    const grip = box(0.038, 0.11, 0.05, gripMat, 0, -0.095, -0.05);
    grip.rotation.x = 0.18;
    group.add(grip);
    group.add(box(0.034, 0.15, 0.064, darkMetal, 0, -0.115, 0.12));
  } else if (weaponId === 'cz700' || weaponId === 'm200') {
    const heavy = weaponId === 'm200';
    barrelEndZ = heavy ? -0.92 : -0.78;
    // Sniper chassis
    group.add(box(heavy ? 0.082 : 0.068, heavy ? 0.1 : 0.086, 0.38, skinMat, 0, 0.0, -0.06));
    // Long precision barrel
    group.add(cyl(heavy ? 0.019 : 0.015, heavy ? 0.024 : 0.018, heavy ? 0.62 : 0.52, darkMetal, 0, 0.024, barrelEndZ / 2 - 0.14));
    // Muzzle brake (massive on M200!)
    group.add(
      box(heavy ? 0.052 : 0.036, heavy ? 0.044 : 0.032, heavy ? 0.11 : 0.075, chromeMat, 0, 0.024, barrelEndZ)
    );
    // Sniper stock
    if (heavy) {
      // M200 twin telescoping steel rods + buttpad
      group.add(cyl(0.011, 0.011, 0.28, chromeMat, 0, 0.02, 0.24));
      group.add(cyl(0.011, 0.011, 0.28, chromeMat, 0, -0.025, 0.24));
      group.add(box(0.045, 0.13, 0.05, darkMetal, 0, -0.005, 0.37));
      // M200 carry handle
      group.add(box(0.026, 0.02, 0.18, darkMetal, 0, 0.088, -0.32));
    } else {
      group.add(box(0.05, 0.12, 0.28, skinMat, 0, -0.015, 0.24));
    }
    // Grip & sniper box magazine
    const grip = box(0.038, 0.11, 0.052, gripMat, 0, -0.085, 0.07);
    grip.rotation.x = 0.22;
    group.add(grip);
    group.add(box(0.048, heavy ? 0.12 : 0.095, heavy ? 0.11 : 0.085, darkMetal, 0, -0.085, -0.08));
    // Metallic Bolt Handle (animated on bolt cycle!)
    boltHandle = new THREE.Group();
    boltHandle.position.set(0.04, 0.03, 0.04);
    boltHandle.add(cyl(0.008, 0.008, 0.055, chromeMat, 0.025, 0, 0, 0));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), chromeMat);
    knob.position.set(0.052, -0.01, 0);
    boltHandle.add(knob);
    group.add(boltHandle);
    // High-power Telescopic Sniper Scope!
    const scopeY = 0.108;
    group.add(cyl(0.02, 0.02, 0.34, darkMetal, 0, scopeY, -0.08));
    group.add(cyl(0.031, 0.022, 0.09, skinMat, 0, scopeY, -0.27));
    group.add(cyl(0.025, 0.02, 0.07, darkMetal, 0, scopeY, 0.1));
    // Glowing objective & ocular lenses
    group.add(cyl(0.026, 0.026, 0.008, lensMat, 0, scopeY, -0.316));
    group.add(cyl(0.021, 0.021, 0.008, lensMat, 0, scopeY, 0.136));
    // Scope rings
    group.add(box(0.044, 0.048, 0.025, darkMetal, 0, 0.078, -0.15));
    group.add(box(0.044, 0.048, 0.025, darkMetal, 0, 0.078, 0.01));
    // Folded bipod legs
    group.add(cyl(0.008, 0.008, 0.22, darkMetal, -0.04, -0.025, -0.38));
    group.add(cyl(0.008, 0.008, 0.22, darkMetal, 0.04, -0.025, -0.38));
  } else if (weaponId === 'deagle' || weaponId === 'm92fs') {
    supportsAttachments = true;
    const isDeagle = weaponId === 'deagle';
    barrelEndZ = isDeagle ? -0.28 : -0.23;
    railY = 0.055;
    // Slide
    group.add(box(isDeagle ? 0.052 : 0.038, isDeagle ? 0.068 : 0.052, isDeagle ? 0.29 : 0.23, skinMat, 0, 0.022, -0.1));
    // Frame
    group.add(box(isDeagle ? 0.046 : 0.034, 0.032, isDeagle ? 0.25 : 0.2, darkMetal, 0, -0.018, -0.08));
    // Grip
    const grip = box(isDeagle ? 0.042 : 0.033, 0.12, 0.06, gripMat, 0, -0.085, 0.008);
    grip.rotation.x = 0.22;
    group.add(grip);
    // Glowing tritium iron sight dots
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x22ff88 });
    group.add(box(0.006, 0.006, 0.006, dotMat, -0.01, 0.058, 0.025));
    group.add(box(0.006, 0.006, 0.006, dotMat, 0.01, 0.058, 0.025));
    group.add(box(0.006, 0.008, 0.006, dotMat, 0, 0.06, barrelEndZ + 0.02));
  } else if (weaponId === 'shotgun_tactical') {
    barrelEndZ = -0.68;
    group.add(box(0.064, 0.082, 0.26, skinMat, 0, 0.005, -0.04));
    // Twin barrel + magazine tube
    group.add(cyl(0.016, 0.016, 0.54, darkMetal, 0, 0.034, -0.4));
    group.add(cyl(0.015, 0.015, 0.48, darkMetal, 0, 0.002, -0.37));
    // Ribbed pump forend
    group.add(cyl(0.028, 0.028, 0.21, skinMat, 0, -0.002, -0.34));
    // Stock & grip
    const stock = box(0.048, 0.11, 0.26, gripMat, 0, -0.03, 0.2);
    stock.rotation.x = 0.16;
    group.add(stock);
  } else if (weaponId === 'crossbow') {
    barrelEndZ = -0.55;
    // Center rail stock
    group.add(box(0.056, 0.068, 0.58, skinMat, 0, 0, -0.12));
    // Recurve bow limbs
    const leftLimb = box(0.32, 0.026, 0.048, skinMat, -0.17, 0.01, -0.34);
    leftLimb.rotation.y = 0.36;
    group.add(leftLimb);
    const rightLimb = box(0.32, 0.026, 0.048, skinMat, 0.17, 0.01, -0.34);
    rightLimb.rotation.y = -0.36;
    group.add(rightLimb);
    // Bowstring
    const strMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const sL = box(0.28, 0.005, 0.005, strMat, -0.15, 0.018, -0.22);
    sL.rotation.y = -0.62;
    group.add(sL);
    const sR = box(0.28, 0.005, 0.005, strMat, 0.15, 0.018, -0.22);
    sR.rotation.y = 0.62;
    group.add(sR);
    // Loaded carbon bolt with glowing broadhead
    group.add(cyl(0.006, 0.006, 0.44, darkMetal, 0, 0.04, -0.34));
    group.add(cyl(0.001, 0.015, 0.06, lensMat, 0, 0.04, -0.56));
    // Mini optic
    group.add(cyl(0.018, 0.018, 0.18, darkMetal, 0, 0.088, -0.08));
  } else if (weaponId === 'm9_knife' || weaponId === 'kukri' || weaponId === 'throwing_knife') {
    barrelEndZ = -0.32;
    const isKukri = weaponId === 'kukri';
    const isThrow = weaponId === 'throwing_knife';
    // Handle
    group.add(cyl(0.018, 0.02, 0.13, gripMat, 0, -0.02, 0.04, 0));
    group.add(box(0.055, 0.014, 0.026, darkMetal, 0, 0.048, 0.04));
    if (isKukri) {
      // Iconic curved heavy Gurkha Kukri blade!
      const b1 = box(0.012, 0.18, 0.062, skinMat, 0, 0.14, 0.02);
      b1.rotation.x = -0.2;
      group.add(b1);
      const b2 = box(0.01, 0.22, 0.075, chromeMat, 0, 0.3, -0.045);
      b2.rotation.x = -0.46;
      group.add(b2);
    } else if (isThrow) {
      const blade = box(0.01, 0.24, 0.042, skinMat, 0, 0.17, 0.04);
      group.add(blade);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.08, 4), chromeMat);
      tip.position.set(0, 0.32, 0.04);
      group.add(tip);
    } else {
      // M9 tactical combat blade
      group.add(box(0.01, 0.25, 0.045, skinMat, 0, 0.175, 0.036));
      const edge = box(0.005, 0.25, 0.014, chromeMat, 0, 0.175, 0.012);
      group.add(edge);
    }
    group.rotation.x = -0.35;
  } else if (weaponId === 'm67') {
    barrelEndZ = -0.15;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d2b,
      roughness: 0.55,
      metalness: 0.35,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.058, 16, 16), bodyMat);
    group.add(sphere);
    // Fuse neck + spoon lever + safety ring
    group.add(cyl(0.018, 0.022, 0.045, darkMetal, 0, 0.065, 0, 0));
    group.add(box(0.016, 0.075, 0.016, chromeMat, 0.035, 0.04, 0));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 8, 16), chromeMat);
    ring.position.set(-0.028, 0.075, 0);
    group.add(ring);
  }

  // Skin-Driven Attachments! (Silencer & Red Dot Sight)
  if (supportsAttachments && skin.hasSilencer) {
    const silLen = weaponId === 'deagle' || weaponId === 'm92fs' ? 0.16 : 0.21;
    const sil = cyl(0.022, 0.022, silLen, darkMetal, 0, 0.02, barrelEndZ - silLen / 2);
    group.add(sil);
    // Accent ring on silencer
    const ringMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(skin.accentColor),
      emissive: new THREE.Color(skin.emissiveColor),
      emissiveIntensity: 0.6,
      metalness: 0.8,
      roughness: 0.2,
    });
    group.add(cyl(0.0235, 0.0235, 0.014, ringMat, 0, 0.02, barrelEndZ - silLen + 0.02));
    barrelEndZ -= silLen;
  }

  if (supportsAttachments && skin.hasRedDot && weaponId !== 'deagle' && weaponId !== 'm92fs') {
    // Tactical Reflex Red-Dot Sight!
    group.add(box(0.044, 0.014, 0.082, darkMetal, 0, railY, -0.05));
    group.add(box(0.006, 0.038, 0.06, darkMetal, -0.02, railY + 0.025, -0.05));
    group.add(box(0.006, 0.038, 0.06, darkMetal, 0.02, railY + 0.025, -0.05));
    group.add(box(0.046, 0.006, 0.06, darkMetal, 0, railY + 0.044, -0.05));
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0045, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(skin.tracerColor) })
    );
    dot.position.set(0, railY + 0.025, -0.05);
    group.add(dot);
  }

  muzzlePoint.position.set(0, 0.022, barrelEndZ - 0.02);
  group.add(muzzlePoint);
  group.add(ejectionPoint);

  return { group, muzzlePoint, boltHandle, ejectionPoint };
}

/**
 * Builds First-Person Character-Matched Arms (Sleeves, Wrist Accent & Gloves)
 * attached to the viewmodel so switching characters visibly transforms your hands!
 */
export function buildFirstPersonArms(characterId: CharacterId, isMeleeOrGrenade: boolean): THREE.Group {
  const ch = getCharacterDef(characterId);
  const arms = new THREE.Group();

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ch.fpSleeveColor),
    roughness: 0.65,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ch.fpSleeveTrim),
    emissive: ch.visorGlow ? new THREE.Color(ch.visorGlow) : new THREE.Color(0x000000),
    emissiveIntensity: ch.visorGlow ? 0.5 : 0,
    roughness: 0.35,
    metalness: 0.45,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ch.fpGloveColor),
    roughness: 0.58,
    metalness: 0.15,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ch.skinTone),
    roughness: 0.72,
    metalness: 0.04,
  });

  const makeArm = (isRight: boolean) => {
    const arm = new THREE.Group();
    // Forearm sleeve
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.36, 10), sleeveMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, 0, 0.18);
    arm.add(forearm);
    // Cuff trim / neon bracelet
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.03, 10), trimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0, 0.015);
    arm.add(cuff);
    // Palm / Glove
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.055, 0.088), gloveMat);
    hand.position.set(0, 0, -0.04);
    arm.add(hand);
    // Fingers (exposed skin tips if fingerless!)
    const fingers = new THREE.Mesh(
      new THREE.BoxGeometry(0.062, 0.032, 0.045),
      ch.fpFingerless ? skinMat : gloveMat
    );
    fingers.position.set(0, -0.008, -0.092);
    arm.add(fingers);

    if (isRight) {
      arm.position.set(0.045, -0.095, 0.14);
      arm.rotation.set(0.18, -0.14, 0.08);
    } else {
      arm.position.set(-0.085, -0.09, -0.14);
      arm.rotation.set(0.12, 0.52, -0.18);
    }
    return arm;
  };

  arms.add(makeArm(true));
  if (!isMeleeOrGrenade) {
    arms.add(makeArm(false));
  }
  return arms;
}
