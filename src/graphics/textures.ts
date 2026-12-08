import * as THREE from 'three';
import { SkinId } from '../types';
import { getSkinDef } from '../data/skins';
import { MaterialKind } from '../data/maps';

interface SkinTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  animated?: 'thunderbolt' | 'lunar';
}

const skinTexCache = new Map<SkinId, SkinTextureSet>();
const envMatCache = new Map<string, THREE.Material>();
const animatedTextures: THREE.CanvasTexture[] = [];

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTex(
  c: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function updateAnimatedTextures(dt: number): void {
  for (const t of animatedTextures) {
    t.offset.x = (t.offset.x + dt * 0.42) % 1;
    t.offset.y = (t.offset.y + dt * 0.14) % 1;
  }
}

export function getSkinTextureSet(skinId: SkinId): SkinTextureSet {
  const cached = skinTexCache.get(skinId);
  if (cached) return cached;

  const skin = getSkinDef(skinId);
  const [c, ctx] = makeCanvas(512, 512);
  let emissiveMap: THREE.CanvasTexture | undefined;

  if (skinId === 'golden_dragon') {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#ffe87c');
    grad.addColorStop(0.35, '#d99b18');
    grad.addColorStop(0.65, '#fff099');
    grad.addColorStop(1, '#9e6b09');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Engraved dark dragon scales
    ctx.strokeStyle = 'rgba(24, 16, 4, 0.58)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 26) {
      for (let x = 0; x < 512; x += 32) {
        const ox = (Math.floor(y / 26) % 2) * 16;
        ctx.beginPath();
        ctx.arc(x + ox, y, 16, 0, Math.PI);
        ctx.stroke();
      }
    }
    // Stylized coiled dragon body silhouette in black-gold
    ctx.strokeStyle = '#1b1305';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(40, 260);
    ctx.bezierCurveTo(150, 90, 250, 410, 380, 180);
    ctx.bezierCurveTo(430, 100, 480, 240, 495, 220);
    ctx.stroke();
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 7;
    ctx.stroke();
  } else if (skinId === 'crimson_gt') {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#ef233c');
    grad.addColorStop(0.5, '#b80f22');
    grad.addColorStop(1, '#680814');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    // Carbon fiber band
    ctx.fillStyle = '#191b22';
    ctx.fillRect(0, 320, 512, 192);
    ctx.fillStyle = '#282c36';
    for (let y = 320; y < 512; y += 12) {
      for (let x = 0; x < 512; x += 12) {
        if ((x / 12 + y / 12) % 2 === 0) ctx.fillRect(x, y, 6, 6);
      }
    }
    // Twin gold racing stripes
    ctx.fillStyle = '#f8c846';
    ctx.fillRect(0, 215, 512, 24);
    ctx.fillRect(0, 255, 512, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 278, 512, 5);
  } else if (skinId === 'thunderbolt') {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#071529');
    grad.addColorStop(0.5, '#0f2b52');
    grad.addColorStop(1, '#05101f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Hex grid armor texture
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Emissive electric arc canvas (scrolling!)
    const [ec, ectx] = makeCanvas(512, 512);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);
    const drawBolt = (target: CanvasRenderingContext2D, yStart: number, color: string, lw: number) => {
      target.strokeStyle = color;
      target.lineWidth = lw;
      target.shadowColor = '#00f0ff';
      target.shadowBlur = 14;
      target.beginPath();
      let x = 0;
      let y = yStart;
      target.moveTo(x, y);
      while (x < 512) {
        x += 24 + Math.random() * 28;
        y = yStart + (Math.random() - 0.5) * 90;
        target.lineTo(x, y);
      }
      target.stroke();
    };
    for (const ys of [96, 220, 340, 440]) {
      drawBolt(ctx, ys, '#00e5ff', 5);
      drawBolt(ctx, ys, '#e0ffff', 2);
      drawBolt(ectx, ys, '#00f0ff', 9);
      drawBolt(ectx, ys, '#ffffff', 3);
    }
    emissiveMap = finalizeTex(ec, 1, 1, true);
    animatedTextures.push(emissiveMap);
  } else if (skinId === 'sakura_snow') {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#fff5f8');
    grad.addColorStop(0.5, '#ffc2da');
    grad.addColorStop(1, '#f472b6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    // Painted 5-petal sakura blossoms
    for (let i = 0; i < 28; i++) {
      const cx = (i * 97) % 480 + 16;
      const cy = (i * 151) % 480 + 16;
      const r = 10 + (i % 4) * 5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(i * 0.7);
      for (let p = 0; p < 5; p++) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#ff4d8d';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.8, r * 0.42, r * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Snowflakes
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const cx = (i * 137 + 40) % 490;
      const cy = (i * 89 + 30) % 490;
      for (let a = 0; a < 3; a++) {
        const ang = (a * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(ang) * 10, cy - Math.sin(ang) * 10);
        ctx.lineTo(cx + Math.cos(ang) * 10, cy + Math.sin(ang) * 10);
        ctx.stroke();
      }
    }
  } else if (skinId === 'phantom_reaper') {
    ctx.fillStyle = '#140c1f';
    ctx.fillRect(0, 0, 512, 512);
    const [ec, ectx] = makeCanvas(512, 512);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    const drawRune = (target: CanvasRenderingContext2D, col: string) => {
      target.strokeStyle = col;
      target.fillStyle = col;
      target.lineWidth = 4;
      for (let i = 0; i < 5; i++) {
        const sx = 64 + i * 96;
        const sy = 150 + (i % 2) * 180;
        // Stylized skull emblem
        target.beginPath();
        target.arc(sx, sy, 26, Math.PI, 0);
        target.lineTo(sx + 18, sy + 24);
        target.lineTo(sx - 18, sy + 24);
        target.closePath();
        target.stroke();
        // Eyes
        target.beginPath();
        target.arc(sx - 9, sy - 2, 5, 0, Math.PI * 2);
        target.arc(sx + 9, sy - 2, 5, 0, Math.PI * 2);
        target.fill();
      }
      // Runic diagonal slash lines
      for (let i = 0; i < 10; i++) {
        target.beginPath();
        target.moveTo(i * 58, 0);
        target.lineTo(i * 58 - 90, 512);
        target.stroke();
      }
    };
    drawRune(ctx, '#b347ff');
    drawRune(ectx, '#c060ff');
    emissiveMap = finalizeTex(ec, 1, 1, true);
  } else if (skinId === 'lunar_mist') {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#09102b');
    grad.addColorStop(0.5, '#1b2e66');
    grad.addColorStop(1, '#0c1638');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    const [ec, ectx] = makeCanvas(512, 512);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 8; i++) {
      const rg = ctx.createRadialGradient(i * 70, (i * 110) % 512, 10, i * 70, (i * 110) % 512, 120);
      rg.addColorStop(0, 'rgba(219, 234, 254, 0.55)');
      rg.addColorStop(0.5, 'rgba(96, 165, 250, 0.22)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, 512, 512);
      ectx.fillStyle = rg;
      ectx.fillRect(0, 0, 512, 512);
    }
    ctx.fillStyle = '#ffffff';
    ectx.fillStyle = '#dbeafe';
    for (let i = 0; i < 90; i++) {
      const sx = (i * 73) % 512;
      const sy = (i * 139) % 512;
      const r = (i % 3) + 1;
      ctx.fillRect(sx, sy, r, r);
      ectx.fillRect(sx, sy, r, r);
    }
    emissiveMap = finalizeTex(ec, 1, 1, true);
    animatedTextures.push(emissiveMap);
  } else if (skinId === 'choco_sweet') {
    // Crispy golden waffle cone grid
    ctx.fillStyle = '#e6af63';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#b97a2e';
    ctx.lineWidth = 6;
    for (let i = -512; i < 1024; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 512, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 512, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
    }
    // Glossy melted chocolate glaze dripping down top half
    ctx.fillStyle = '#4e240e';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(512, 0);
    ctx.lineTo(512, 230);
    for (let x = 512; x >= 0; x -= 32) {
      const drip = 210 + Math.sin(x * 0.06) * 55 + (x % 64 === 0 ? 45 : 0);
      ctx.lineTo(x, drip);
    }
    ctx.closePath();
    ctx.fill();
    // Colorful candy sprinkles
    const cols = ['#ff5e8e', '#ffe066', '#4ade80', '#38bdf8', '#ffffff'];
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.save();
      ctx.translate((i * 83) % 490 + 10, (i * 47) % 190 + 15);
      ctx.rotate(i * 0.5);
      ctx.fillRect(-6, -2, 12, 4);
      ctx.restore();
    }
  } else if (skinId === 'camo_jungle' || skinId === 'camo_desert' || skinId === 'camo_snow') {
    const palettes: Record<string, string[]> = {
      camo_jungle: ['#2f4528', '#4a613c', '#202b19', '#615037'],
      camo_desert: ['#c8ae7d', '#a68957', '#7b623f', '#dfd0ab'],
      camo_snow: ['#dbe4ed', '#b4c2d1', '#778899', '#f1f5f9'],
    };
    const pal = palettes[skinId];
    ctx.fillStyle = pal[0];
    ctx.fillRect(0, 0, 512, 512);
    if (skinId === 'camo_snow') {
      // Digital pixel blocks
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = pal[1 + (i % 3)];
        ctx.fillRect(((i * 53) % 32) * 16, ((i * 37) % 32) * 16, (1 + (i % 3)) * 16, (1 + ((i + 1) % 2)) * 16);
      }
    } else {
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = pal[1 + (i % 3)];
        ctx.beginPath();
        ctx.ellipse(
          (i * 97) % 512,
          (i * 131) % 512,
          28 + (i % 5) * 14,
          18 + (i % 4) * 10,
          i * 0.4,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
  } else {
    // Standard anodized tactical gunmetal
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#2a3038');
    grad.addColorStop(0.5, '#1e2329');
    grad.addColorStop(1, '#303741');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < 512; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }

  const map = finalizeTex(c, 1, 1, true);
  if (skin.animatedPattern === 'lunar') {
    animatedTextures.push(map);
  }
  const result: SkinTextureSet = { map, emissiveMap, animated: skin.animatedPattern };
  skinTexCache.set(skinId, result);
  return result;
}

export function createWeaponMaterial(skinId: SkinId): THREE.MeshStandardMaterial {
  const skin = getSkinDef(skinId);
  const tex = getSkinTextureSet(skinId);
  return new THREE.MeshStandardMaterial({
    map: tex.map,
    metalness: skin.metalness,
    roughness: skin.roughness,
    emissive: new THREE.Color(skin.emissiveColor),
    emissiveMap: tex.emissiveMap ?? null,
    emissiveIntensity: skin.emissiveIntensity,
    envMapIntensity: skinId === 'golden_dragon' ? 1.85 : 1.15,
  });
}

// Glass Tile Stage Textures (0 = intact, 1 = cracked, 2 = spiderweb heavy crack) x (normal | glowing red)
const glassStageCache = new Map<string, THREE.CanvasTexture>();
export function getGlassStageTexture(stage: 0 | 1 | 2, glowing = false): THREE.CanvasTexture {
  const key = `${stage}_${glowing ? 'red' : 'ice'}`;
  const cached = glassStageCache.get(key);
  if (cached) return cached;
  const [c, ctx] = makeCanvas(256, 256);

  // Frosted reinforced border & subtle diagonal specular sheen
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  if (glowing) {
    g.addColorStop(0, 'rgba(255, 92, 108, 0.72)');
    g.addColorStop(0.5, 'rgba(220, 38, 62, 0.48)');
    g.addColorStop(1, 'rgba(255, 118, 128, 0.76)');
  } else {
    g.addColorStop(0, 'rgba(185, 236, 255, 0.52)');
    g.addColorStop(0.5, 'rgba(110, 195, 245, 0.28)');
    g.addColorStop(1, 'rgba(210, 245, 255, 0.58)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp Neon Tempered Frame Edge (replaces 300 extra LineSegments draw calls!)
  ctx.strokeStyle = glowing ? 'rgba(255, 58, 82, 0.98)' : stage === 2 ? 'rgba(255, 184, 77, 0.95)' : 'rgba(92, 225, 255, 0.92)';
  ctx.lineWidth = glowing ? 14 : 10;
  ctx.strokeRect(5, 5, 246, 246);
  ctx.strokeStyle = glowing ? 'rgba(255, 210, 215, 0.9)' : 'rgba(230, 250, 255, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 228, 228);

  // Subtle corner bolts
  ctx.fillStyle = glowing ? 'rgba(255, 220, 220, 0.95)' : 'rgba(200, 240, 255, 0.8)';
  for (const [bx, by] of [[24, 24], [232, 24], [24, 232], [232, 232]]) {
    ctx.beginPath();
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (stage >= 1) {
    // Stage 1: radiating crisp white fracture cracks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = stage === 2 ? 3.4 : 2.5;
    const rays = stage === 2 ? 14 : 7;
    for (let i = 0; i < rays; i++) {
      const ang = (Math.PI * 2 * i) / rays + (i % 2) * 0.2;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      let r = 0;
      while (r < 118) {
        r += 24 + ((i * 13) % 18);
        const jitter = Math.sin(r + i * 3) * 0.14;
        ctx.lineTo(128 + Math.cos(ang + jitter) * r, 128 + Math.sin(ang + jitter) * r);
      }
      ctx.stroke();
    }
  }
  if (stage === 2) {
    // Stage 2: dense spiderweb concentric rings!
    ctx.strokeStyle = 'rgba(255, 245, 245, 0.96)';
    ctx.lineWidth = 2.3;
    for (const rad of [24, 52, 84, 108]) {
      ctx.beginPath();
      for (let a = 0; a <= 16; a++) {
        const ang = (Math.PI * 2 * a) / 16;
        const rr = rad + Math.sin(a * 5 + rad) * 6;
        const px = 128 + Math.cos(ang) * rr;
        const py = 128 + Math.sin(ang) * rr;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = finalizeTex(c, 1, 1, true);
  glassStageCache.set(key, tex);
  return tex;
}

export function getMysteryBoxTexture(): THREE.CanvasTexture {
  const key = '__mystery_box_tex__';
  if (envMatCache.has(key)) return (envMatCache.get(key) as THREE.MeshStandardMaterial).map as THREE.CanvasTexture;
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#102840');
  grad.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Caution border
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 216, 216);

  // Giant glowing '?'
  ctx.fillStyle = '#fde047';
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 18;
  ctx.font = '900 165px Rajdhani, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 128, 140);

  const tex = finalizeTex(c, 1, 1, true);
  envMatCache.set(key, new THREE.MeshStandardMaterial({ map: tex }));
  return tex;
}

export function getBombSiteTexture(site: 'A' | 'B'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 10;
  ctx.setLineDash([22, 12]);
  ctx.beginPath();
  ctx.arc(128, 128, 110, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fb923c';
  ctx.font = '900 112px Rajdhani, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(site, 128, 118);
  ctx.font = '700 26px Rajdhani, sans-serif';
  ctx.fillText('BOMB SITE', 128, 185);
  return finalizeTex(c, 1, 1, true);
}

export function getMapMaterial(kind: MaterialKind, repeatX = 1, repeatY = 1): THREE.Material {
  const cacheKey = `${kind}_${Math.round(repeatX)}_${Math.round(repeatY)}`;
  const cached = envMatCache.get(cacheKey);
  if (cached) return cached;

  let mat: THREE.Material;

  if (kind === 'glass_wall') {
    mat = new THREE.MeshPhongMaterial({
      color: 0x7dd3fc,
      specular: 0xe0f8ff,
      shininess: 110,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
  } else if (kind === 'neon_red' || kind === 'neon_blue' || kind === 'neon_cyan') {
    const colorMap = { neon_red: 0xff3b52, neon_blue: 0x3b82f6, neon_cyan: 0x22d3ee };
    const col = colorMap[kind];
    mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.5,
    });
  } else if (kind === 'container_red' || kind === 'container_blue' || kind === 'container_olive') {
    const base =
      kind === 'container_red' ? '#9e2a2b' : kind === 'container_blue' ? '#244b7a' : '#4a5d3b';
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    // Corrugated steel ribs!
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x, 0, 5, 256);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x + 5, 0, 4, 256);
    }
    // Frame border & stencil
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '700 22px Share Tech Mono, monospace';
    ctx.fillText('SF2-MIL', 22, 42);
    const tex = finalizeTex(c, Math.max(1, repeatX), 1, true);
    mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      metalness: 0.72,
      envMapIntensity: 1.25,
    });
  } else if (kind === 'wood_crate') {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#9c7447';
    ctx.fillRect(0, 0, 256, 256);
    // Horizontal planks
    ctx.strokeStyle = '#5c4123';
    ctx.lineWidth = 4;
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(0, y, 256, 32);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    // Perimeter & diagonal wood frame
    ctx.strokeStyle = '#7c5933';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, 234, 234);
    ctx.beginPath();
    ctx.moveTo(18, 18);
    ctx.lineTo(238, 238);
    ctx.stroke();
    ctx.fillStyle = '#291c0e';
    ctx.font = '700 26px Share Tech Mono, monospace';
    ctx.fillText('AMMO', 86, 62);
    const tex = finalizeTex(c, 1, 1, true);
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.08 });
  } else if (kind === 'sand') {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#c8aa7a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 96, 52, 0.18)' : 'rgba(255, 240, 210, 0.18)';
      ctx.fillRect((i * 73) % 256, (i * 139) % 256, 3, 2);
    }
    const tex = finalizeTex(c, Math.max(1, repeatX), Math.max(1, repeatY), true);
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.02 });
  } else if (kind === 'metal' || kind === 'metal_dark') {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = kind === 'metal_dark' ? '#1f2833' : '#586778';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 248);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.stroke();
    // Rivets
    ctx.fillStyle = 'rgba(200,220,240,0.35)';
    for (const [rx, ry] of [[16, 16], [240, 16], [16, 240], [240, 240], [120, 16], [136, 240]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = finalizeTex(c, Math.max(1, repeatX), Math.max(1, repeatY), true);
    mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: kind === 'metal_dark' ? 0.34 : 0.38,
      metalness: 0.82,
      envMapIntensity: 1.35,
    });
  } else if (kind === 'asphalt') {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#2d333d';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect((i * 59) % 256, (i * 113) % 256, 2, 2);
    }
    const tex = finalizeTex(c, Math.max(1, repeatX), Math.max(1, repeatY), true);
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.08 });
  } else {
    // Weathered tactical concrete
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#a99e8e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(60, 52, 42, 0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 124);
    ctx.strokeRect(2, 130, 252, 124);
    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(40,35,30,0.1)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect((i * 67) % 256, (i * 97) % 256, 3, 3);
    }
    const tex = finalizeTex(c, Math.max(1, repeatX), Math.max(1, repeatY), true);
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05 });
  }

  envMatCache.set(cacheKey, mat);
  return mat;
}
