import * as THREE from 'three';
import { BombState, BouncePadState, GlassTileState, MysteryBoxState } from '../types';
import { MapDef, MapRampDef } from '../data/maps';
import {
  getBombSiteTexture,
  getGlassStageTexture,
  getMapMaterial,
  getMysteryBoxTexture,
} from './textures';

export interface GlassTileVisual {
  id: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  lastStage: 0 | 1 | 2;
  lastBroken: boolean;
  lastGlowQuant: number;
}

export interface BuiltMapScene {
  root: THREE.Group;
  glassVisuals: Map<number, GlassTileVisual>;
  glassInstanced: THREE.InstancedMesh[]; // [stage0, stage1, stage2]
  bouncePadMeshes: Map<string, THREE.Group>;
  mysteryBoxMeshes: Map<string, THREE.Group>;
  bombSiteMeshes: THREE.Group;
  c4Mesh: THREE.Group;
  c4LedMat: THREE.MeshBasicMaterial;
  collidableMeshes: THREE.Object3D[];
  dispose: () => void;
}

function buildRampGeometry(ramp: MapRampDef): THREE.BufferGeometry {
  const hw = ramp.w / 2;
  const hd = ramp.d / 2;
  const y0 = ramp.yLow;
  const y1 = ramp.yHigh;

  // Build prism vertices based on slope direction
  let corners: number[];
  if (ramp.slopeDir === '+x') {
    corners = [
      // bottom 4 (y0)
      -hw, y0, -hd,  hw, y0, -hd,  hw, y0, hd,  -hw, y0, hd,
      // top high edge at +x
      hw, y1, -hd,   hw, y1, hd,
    ];
  } else if (ramp.slopeDir === '-x') {
    corners = [
      hw, y0, hd,  -hw, y0, hd,  -hw, y0, -hd,  hw, y0, -hd,
      -hw, y1, hd,  -hw, y1, -hd,
    ];
  } else if (ramp.slopeDir === '+z') {
    corners = [
      hw, y0, -hd,  hw, y0, hd,  -hw, y0, hd,  -hw, y0, -hd,
      hw, y1, hd,   -hw, y1, hd,
    ];
  } else {
    corners = [
      -hw, y0, hd,  -hw, y0, -hd,  hw, y0, -hd,  hw, y0, hd,
      -hw, y1, -hd,  hw, y1, -hd,
    ];
  }

  const p = (i: number): [number, number, number] => [corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]];
  // Triangles: sloped top (0,3,5),(0,5,4); back vertical (1,4,5),(1,5,2); sides (0,4,1),(3,2,5); bottom (0,1,2),(0,2,3)
  const tris = [
    [0, 3, 5], [0, 5, 4],
    [1, 4, 5], [1, 5, 2],
    [0, 4, 1], [3, 2, 5],
    [0, 1, 2], [0, 2, 3],
  ];
  const positions: number[] = [];
  for (const [a, b, c] of tris) {
    positions.push(...p(a), ...p(b), ...p(c));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildSkyDome(map: MapDef): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, map.skyTopColor);
  grad.addColorStop(0.58, map.skyBottomColor);
  grad.addColorStop(1, map.fogColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (map.id === 'glass_world') {
    // Polar sci-fi aurora borealis curtains + crisp stars!
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(220,245,255,${0.35 + (i % 5) * 0.12})`;
      ctx.fillRect((i * 89) % 512, (i * 37) % 115, 2, 2);
    }
    const ag = ctx.createLinearGradient(0, 35, 512, 115);
    ag.addColorStop(0, 'rgba(34, 211, 238, 0.0)');
    ag.addColorStop(0.25, 'rgba(16, 185, 129, 0.32)');
    ag.addColorStop(0.55, 'rgba(56, 189, 248, 0.36)');
    ag.addColorStop(0.85, 'rgba(99, 102, 241, 0.22)');
    ag.addColorStop(1, 'rgba(34, 211, 238, 0.0)');
    ctx.fillStyle = ag;
    ctx.fillRect(0, 40, 512, 65);
  } else if (map.id === 'desert_camp') {
    // Blazing desert sun halo
    const sg = ctx.createRadialGradient(380, 72, 6, 380, 72, 60);
    sg.addColorStop(0, 'rgba(255, 252, 230, 0.95)');
    sg.addColorStop(0.4, 'rgba(255, 210, 130, 0.45)');
    sg.addColorStop(1, 'rgba(255, 190, 110, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(300, 0, 160, 160);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(220, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
  return dome;
}

export function buildMapScene(
  scene: THREE.Scene,
  map: MapDef,
  glassTiles: GlassTileState[],
  bouncePads: BouncePadState[],
  mysteryBoxes: MysteryBoxState[],
  showBombSites: boolean
): BuiltMapScene {
  const root = new THREE.Group();
  const collidableMeshes: THREE.Object3D[] = [];
  const glassVisuals = new Map<number, GlassTileVisual>();
  const glassInstanced: THREE.InstancedMesh[] = [];
  const bouncePadMeshes = new Map<string, THREE.Group>();
  const mysteryBoxMeshes = new Map<string, THREE.Group>();

  // Scene Fog & Lighting
  scene.fog = new THREE.Fog(map.fogColor, map.fogNear, map.fogFar);
  root.add(buildSkyDome(map));

  const hemi = new THREE.HemisphereLight(map.ambientColor, '#162030', map.ambientIntensity);
  root.add(hemi);

  const sun = new THREE.DirectionalLight(map.sunColor, map.sunIntensity);
  sun.position.set(...map.sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 1024;
  sun.shadow.mapSize.height = 1024;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 160;
  const d = 48;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  root.add(sun);

  // Build static boxes
  for (const b of map.boxes) {
    const repX = Math.max(1, Math.round(Math.max(b.w, b.d) / 4));
    const repY = Math.max(1, Math.round(b.h / 4));
    const mat = getMapMaterial(b.material, repX, repY);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    mesh.position.set(b.x, b.y, b.z);
    mesh.castShadow = b.castShadow !== false && b.material !== 'glass_wall';
    mesh.receiveShadow = b.receiveShadow !== false && b.material !== 'glass_wall';
    mesh.userData = { isMapGeometry: true, surfaceSound: b.surfaceSound ?? 'concrete' };
    root.add(mesh);
    if (b.collidable !== false) collidableMeshes.push(mesh);
  }

  // Build ramps
  for (const r of map.ramps) {
    const geo = buildRampGeometry(r);
    const mat = getMapMaterial(r.material, 2, 1);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(r.x, 0, r.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { isMapGeometry: true, surfaceSound: 'concrete' };
    root.add(mesh);
    collidableMeshes.push(mesh);
  }

  // Abyss neon danger laser grid for Glass World!
  if (map.id === 'glass_world') {
    const gridHelper = new THREE.GridHelper(32, 16, 0xff2e4c, 0x0ea5e9);
    gridHelper.position.set(0, -19.8, 0);
    root.add(gridHelper);
  }

  // Build 300 Destructible Glass Tiles using 3 InstancedMeshes (3 draw calls total!)
  if (glassTiles.length > 0) {
    const count = glassTiles.length;
    const tileSize = glassTiles[0].size - 0.05;
    const sharedGeo = new THREE.BoxGeometry(tileSize, 0.2, tileSize);
    const dummy = new THREE.Object3D();
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const iceColor = new THREE.Color(0.68, 0.94, 1.0);

    for (const st of [0, 1, 2] as const) {
      const mat = new THREE.MeshPhongMaterial({
        color: 0xffffff,
        specular: 0xd8f8ff,
        shininess: 135,
        map: getGlassStageTexture(st, false),
        transparent: true,
        opacity: st === 2 ? 0.72 : 0.56,
        depthWrite: false,
      });
      const inst = new THREE.InstancedMesh(sharedGeo, mat, count);
      inst.frustumCulled = false;
      inst.castShadow = false;
      inst.receiveShadow = false;
      for (let i = 0; i < count; i++) {
        if (st === 0) {
          const tile = glassTiles[i];
          dummy.position.set(tile.x, tile.y - 0.1, tile.z);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        } else {
          inst.setMatrixAt(i, zeroMat);
        }
        inst.setColorAt(i, iceColor);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      root.add(inst);
      glassInstanced.push(inst);
    }

    for (const tile of glassTiles) {
      glassVisuals.set(tile.id, {
        id: tile.id,
        baseX: tile.x,
        baseY: tile.y - 0.1,
        baseZ: tile.z,
        lastStage: 0,
        lastBroken: false,
        lastGlowQuant: 0,
      });
    }
  }

  // Build Moving Sci-Fi Bounce Pads (Y=-10)
  for (const pad of bouncePads) {
    const g = new THREE.Group();
    g.position.set(pad.x, pad.y, pad.z);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.95, 0.36, 8),
      new THREE.MeshStandardMaterial({ color: 0x162436, metalness: 0.85, roughness: 0.25 })
    );
    g.add(base);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.38, 0.42, 16),
      new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00e5ff,
        emissiveIntensity: 1.8,
        roughness: 0.15,
      })
    );
    g.add(core);

    // Upward translucent holographic air-jet cone
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 0.9, 2.4, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38f8ff,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    cone.position.y = 1.3;
    cone.name = 'airflow';
    g.add(cone);

    root.add(g);
    bouncePadMeshes.set(pad.id, g);
  }

  // Build Rotating '?' Mystery Boxes
  const mbTex = getMysteryBoxTexture();
  const mbGeo = new THREE.BoxGeometry(1.08, 1.08, 1.08);
  const mbRingGeo = new THREE.TorusGeometry(0.86, 0.04, 8, 24);
  for (const mb of mysteryBoxes) {
    const g = new THREE.Group();
    g.position.set(mb.x, mb.y, mb.z);
    const cube = new THREE.Mesh(
      mbGeo,
      new THREE.MeshStandardMaterial({
        map: mbTex,
        emissive: new THREE.Color(0xf59e0b),
        emissiveIntensity: 0.32,
        metalness: 0.45,
        roughness: 0.25,
      })
    );
    cube.name = 'cube';
    cube.userData = { isMysteryBox: true, boxId: mb.id };
    g.add(cube);

    const ring = new THREE.Mesh(
      mbRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x38f8ff, transparent: true, opacity: 0.72 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.name = 'ring';
    g.add(ring);

    root.add(g);
    mysteryBoxMeshes.set(mb.id, g);
  }

  // Build Bomb Sites A & B (Blast Mode)
  const bombSiteMeshes = new THREE.Group();
  bombSiteMeshes.visible = showBombSites;
  if (map.bombSites) {
    for (const site of map.bombSites) {
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(site.radius * 1.9, site.radius * 1.9),
        new THREE.MeshBasicMaterial({
          map: getBombSiteTexture(site.id),
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(site.x, site.y + 0.04, site.z);
      bombSiteMeshes.add(decal);

      // Vertical translucent beacon ring
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(site.radius * 0.9, site.radius * 0.9, 3.2, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beacon.position.set(site.x, site.y + 1.6, site.z);
      bombSiteMeshes.add(beacon);
    }
  }
  root.add(bombSiteMeshes);

  // Planted 3D C4 Pack
  const c4Mesh = new THREE.Group();
  c4Mesh.visible = false;
  const c4Body = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.14, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x3f4c36, roughness: 0.65 })
  );
  c4Body.position.y = 0.07;
  c4Mesh.add(c4Body);
  const c4Screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.02, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x0b1610 })
  );
  c4Screen.position.set(-0.04, 0.15, 0);
  c4Mesh.add(c4Screen);
  const c4LedMat = new THREE.MeshBasicMaterial({ color: 0xff2030 });
  const c4Led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), c4LedMat);
  c4Led.position.set(0.11, 0.16, 0);
  c4Mesh.add(c4Led);
  root.add(c4Mesh);

  scene.add(root);

  return {
    root,
    glassVisuals,
    glassInstanced,
    bouncePadMeshes,
    mysteryBoxMeshes,
    bombSiteMeshes,
    c4Mesh,
    c4LedMat,
    collidableMeshes,
    dispose: () => {
      scene.remove(root);
    },
  };
}

const _tmpMatrix = new THREE.Matrix4();
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _tmpColor = new THREE.Color();

export function updateMapVisuals(
  built: BuiltMapScene,
  glassTiles: GlassTileState[],
  bouncePads: BouncePadState[],
  mysteryBoxes: MysteryBoxState[],
  bomb: BombState,
  timeSec: number,
  onTileJustBroke?: (tile: GlassTileState) => void
): void {
  // Update 300 Glass Tiles via 3 InstancedMeshes (dirty-flagged!)
  if (built.glassInstanced.length === 3 && glassTiles.length > 0) {
    const matDirty = [false, false, false];
    const colDirty = [false, false, false];

    for (const tile of glassTiles) {
      const vis = built.glassVisuals.get(tile.id);
      if (!vis) continue;

      const hpRatio = tile.hp / Math.max(1, tile.maxHp);
      const stage: 0 | 1 | 2 = hpRatio <= 0.38 ? 2 : hpRatio <= 0.72 ? 1 : 0;

      if (tile.broken !== vis.lastBroken) {
        vis.lastBroken = tile.broken;
        if (tile.broken) {
          built.glassInstanced[vis.lastStage].setMatrixAt(tile.id, _zeroMatrix);
          matDirty[vis.lastStage] = true;
          if (onTileJustBroke) onTileJustBroke(tile);
          continue;
        } else {
          // Restored on new round!
          vis.lastStage = stage;
          _tmpMatrix.makeTranslation(vis.baseX, vis.baseY, vis.baseZ);
          built.glassInstanced[stage].setMatrixAt(tile.id, _tmpMatrix);
          matDirty[stage] = true;
          for (const other of [0, 1, 2]) {
            if (other !== stage) {
              built.glassInstanced[other].setMatrixAt(tile.id, _zeroMatrix);
              matDirty[other] = true;
            }
          }
        }
      }
      if (tile.broken) continue;

      if (stage !== vis.lastStage) {
        built.glassInstanced[vis.lastStage].setMatrixAt(tile.id, _zeroMatrix);
        matDirty[vis.lastStage] = true;
        vis.lastStage = stage;
        _tmpMatrix.makeTranslation(vis.baseX, vis.baseY, vis.baseZ);
        built.glassInstanced[stage].setMatrixAt(tile.id, _tmpMatrix);
        matDirty[stage] = true;
        vis.lastGlowQuant = -1; // refresh color on new stage instanced mesh
      }

      // Stage 2 heavy spiderweb jitter warning!
      if (stage === 2) {
        _tmpMatrix.makeTranslation(
          vis.baseX + Math.sin(timeSec * 45 + tile.id) * 0.025,
          vis.baseY + Math.cos(timeSec * 52 + tile.id) * 0.015,
          vis.baseZ
        );
        built.glassInstanced[2].setMatrixAt(tile.id, _tmpMatrix);
        matDirty[2] = true;
      }

      // Smooth per-instance Neon Crimson Step Glow!
      const glowQuant = Math.round(tile.stepGlow * 10);
      if (glowQuant !== vis.lastGlowQuant) {
        vis.lastGlowQuant = glowQuant;
        const g = glowQuant / 10;
        _tmpColor.setRGB(
          THREE.MathUtils.lerp(stage === 2 ? 0.92 : 0.68, 2.35, g),
          THREE.MathUtils.lerp(0.94, 0.16, g),
          THREE.MathUtils.lerp(1.0, 0.22, g)
        );
        built.glassInstanced[stage].setColorAt(tile.id, _tmpColor);
        colDirty[stage] = true;
      }
    }

    for (let s = 0; s < 3; s++) {
      if (matDirty[s]) built.glassInstanced[s].instanceMatrix.needsUpdate = true;
      if (colDirty[s] && built.glassInstanced[s].instanceColor) {
        built.glassInstanced[s].instanceColor!.needsUpdate = true;
      }
    }
  }

  // Update Moving Bounce Pads
  for (const pad of bouncePads) {
    const m = built.bouncePadMeshes.get(pad.id);
    if (!m) continue;
    m.position.set(pad.x, pad.y, pad.z);
    const airflow = m.getObjectByName('airflow');
    if (airflow) {
      airflow.rotation.y = timeSec * 3.5;
      airflow.scale.y = 0.85 + Math.sin(timeSec * 8) * 0.2;
    }
  }

  // Update Rotating '?' Mystery Boxes
  for (const mb of mysteryBoxes) {
    const g = built.mysteryBoxMeshes.get(mb.id);
    if (!g) continue;
    g.visible = mb.active;
    if (!mb.active) continue;
    g.position.set(mb.x, mb.y + Math.sin(timeSec * 3.2 + mb.x) * 0.22, mb.z);
    const cube = g.getObjectByName('cube');
    if (cube) {
      cube.rotation.y = timeSec * 1.9;
      cube.rotation.x = Math.sin(timeSec * 1.4) * 0.22;
    }
    const ring = g.getObjectByName('ring');
    if (ring) {
      ring.rotation.z = -timeSec * 2.5;
    }
  }

  // Update Planted OR Dropped C4 visual + blinking LED
  const showPlanted = bomb.planted && !bomb.exploded;
  const showDropped = bomb.dropped && !bomb.planted;
  built.c4Mesh.visible = showPlanted || showDropped;
  if (showPlanted) {
    built.c4Mesh.position.set(bomb.x, bomb.y, bomb.z);
    const remSec = Math.max(0.1, (bomb.explodeAt - Date.now()) / 1000);
    const blinkHz = remSec < 5 ? 12 : remSec < 12 ? 6 : 2.5;
    const on = Math.sin(timeSec * Math.PI * 2 * blinkHz) > 0;
    built.c4LedMat.color.setHex(on ? 0xff1e2d : 0x330508);
  } else if (showDropped) {
    built.c4Mesh.position.set(bomb.dropX, bomb.dropY + 0.05, bomb.dropZ);
    const on = Math.sin(timeSec * 8) > 0;
    built.c4LedMat.color.setHex(on ? 0xf59e0b : 0x78350f);
  }
}
