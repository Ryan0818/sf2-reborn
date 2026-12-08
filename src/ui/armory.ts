import * as THREE from 'three';
import { GameEngine } from '../game/gameEngine';
import {
  getWeaponDef,
  MELEE_WEAPONS,
  PRIMARY_WEAPONS,
  SECONDARY_WEAPONS,
} from '../data/weapons';
import { GACHA_SKINS, getSkinDef, SKIN_LIST, SkinDef } from '../data/skins';
import { CHARACTER_LIST, getCharacterDef } from '../data/characters';
import { getRankByXp, RANKS, renderRankBadgeSvg } from '../data/ranks';
import { saveLoadout, saveProgress } from '../data/storage';
import { createTacticalEnvMap } from '../graphics/renderer';
import { buildWeaponModel } from '../graphics/weaponModels';
import { buildCharacterRig, setRigWeapon } from '../graphics/characterModels';
import { updateAnimatedTextures } from '../graphics/textures';
import { CharacterId, SkinId, WeaponId } from '../types';
import { sfx } from '../audio/sfx';

type ArmoryTab = 'weapons' | 'characters' | 'ranks' | 'gacha';

export class ArmoryUI {
  private root: HTMLElement;
  private engine: GameEngine;
  private visible = false;
  private inMatchMode = false;
  private tab: ArmoryTab = 'weapons';
  private selectedWeapon: WeaponId = 'm4a1';
  private gachaRolling = false;
  private lastGachaResults: SkinDef[] = [];

  private previewRenderer: THREE.WebGLRenderer | null = null;
  private previewScene: THREE.Scene | null = null;
  private previewCam: THREE.PerspectiveCamera | null = null;
  private previewTarget: THREE.Group | null = null;
  private previewRaf = 0;
  private dragRotY = 0.55;
  private dragRotX = 0.08;
  private dragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  public onClose?: () => void;

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
  }

  public isOpen(): boolean {
    return this.visible;
  }

  public open(initialTab: ArmoryTab = 'weapons', inMatch = false): void {
    this.visible = true;
    this.inMatchMode = inMatch;
    this.tab = initialTab;
    this.selectedWeapon = this.engine.loadout.primary;
    this.engine.controller.controlsSuspended = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.root.classList.remove('hidden');
    this.render();
  }

  public close(): void {
    this.visible = false;
    this.cleanup3D();
    this.engine.controller.controlsSuspended = false;
    this.root.classList.add('hidden');
    this.onClose?.();
  }

  private isSkinUnlocked(id: SkinId): boolean {
    return this.engine.progress.fullUnlockEnabled || this.engine.rules.fullUnlock || id === 'standard' || this.engine.progress.unlockedSkins.includes(id);
  }

  private getWeaponSkin(wid: WeaponId): SkinId {
    return this.engine.loadout.weaponSkins[wid] ?? this.engine.loadout.defaultSkin;
  }

  private render(): void {
    const p = this.engine.progress;
    const l = this.engine.loadout;
    const wDef = getWeaponDef(this.selectedWeapon);
    const curSkin = getSkinDef(this.getWeaponSkin(this.selectedWeapon));
    const curChar = getCharacterDef(l.character);
    const fullUnlock = p.fullUnlockEnabled || this.engine.rules.fullUnlock;

    this.root.innerHTML = `
      <div class="armory-backdrop">
        <div class="armory-shell">
          <header class="armory-top">
            <div class="armory-brand">
              <span class="brand-tag">ARMORY & GACHA</span>
              <h2>特種軍火庫・點數槍造型＆免費彩球轉蛋機</h2>
            </div>
            <div class="armory-top-right">
              <label class="unlock-pill">
                <input type="checkbox" id="arm-full-unlock" ${fullUnlock ? 'checked' : ''} />
                <span>👑 100% 免費全解鎖模式</span>
              </label>
              <div class="sp-chip">SP 點數：<b>${p.spPoints.toLocaleString()}</b></div>
              <button id="arm-close" class="btn-primary">${this.inMatchMode ? '套用並返回戰局' : '完成配裝返回大廳'}</button>
            </div>
          </header>

          <nav class="armory-tabs">
            <button class="arm-tab ${this.tab === 'weapons' ? 'active' : ''}" data-tab="weapons">🔫 武器與點數槍塗裝</button>
            <button class="arm-tab ${this.tab === 'characters' ? 'active' : ''}" data-tab="characters">🪖 人物造型與雙手外觀</button>
            <button class="arm-tab ${this.tab === 'ranks' ? 'active' : ''}" data-tab="ranks">⭐ 12 階軍階徽章</button>
            <button class="arm-tab ${this.tab === 'gacha' ? 'active' : ''}" data-tab="gacha">🎰 懷舊彩球樂透轉蛋機</button>
          </nav>

          <div class="armory-body">
            <div class="armory-preview-col">
              <div class="preview-header">
                <div>
                  <div class="pv-title">${this.tab === 'characters' ? curChar.zhName : wDef.zhName}</div>
                  <div class="pv-sub" style="color:${curSkin.killfeedColor}">
                    ${this.tab === 'characters' ? curChar.tagline : `${curSkin.zhName} · ${curSkin.rarityLabel}${curSkin.hasSilencer ? ' · 消音管' : ''}${curSkin.hasRedDot ? ' · 紅點鏡' : ''}`}
                  </div>
                </div>
                <span class="pv-hint">拖曳可 360° 旋轉檢視</span>
              </div>

              <div id="arm-3d-viewport" class="arm-3d-viewport"></div>

              ${
                this.tab !== 'characters'
                  ? `
                <div class="weapon-stats-box">
                  <div class="ws-desc">${wDef.description}</div>
                  <div class="ws-bars">
                    ${this.renderStatBar('殺傷威力', wDef.statsUI.damage)}
                    ${this.renderStatBar('精準度', wDef.statsUI.accuracy)}
                    ${this.renderStatBar('射擊速度', wDef.statsUI.fireRate)}
                    ${this.renderStatBar('機動跑速', wDef.statsUI.mobility)}
                    ${this.renderStatBar('穩定後座', wDef.statsUI.recoil)}
                  </div>
                </div>
              `
                  : `
                <div class="weapon-stats-box">
                  <div class="ws-desc">第一人稱持槍雙手袖口與手套外觀會同步隨人物切換！</div>
                  <div class="glove-preview-row">
                    <span>袖口色：<i style="background:${curChar.fpSleeveColor}"></i></span>
                    <span>飾條色：<i style="background:${curChar.fpSleeveTrim}"></i></span>
                    <span>手套色：<i style="background:${curChar.fpGloveColor}"></i></span>
                    <span>類型：<b>${curChar.fpFingerless ? '露指戰術手' : '全覆戰術手套'}</b></span>
                  </div>
                </div>
              `
              }
            </div>

            <div class="armory-content-col">
              ${this.renderActiveTabContent()}
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
    this.mount3DPreview();
  }

  private renderStatBar(label: string, val: number): string {
    return `
      <div class="stat-bar-row">
        <span>${label}</span>
        <div class="stat-track"><div class="stat-fill" style="width:${val}%"></div></div>
        <b>${val}</b>
      </div>
    `;
  }

  private renderActiveTabContent(): string {
    const l = this.engine.loadout;
    const p = this.engine.progress;

    if (this.tab === 'weapons') {
      const renderGroup = (title: string, ids: WeaponId[], equippedId: WeaponId) => `
        <div class="arm-group">
          <div class="arm-group-title">${title}</div>
          <div class="arm-card-grid">
            ${ids
              .map((id) => {
                const w = getWeaponDef(id);
                const sk = getSkinDef(this.getWeaponSkin(id));
                const sel = this.selectedWeapon === id ? 'selected' : '';
                const eq = equippedId === id ? 'equipped' : '';
                return `
                  <button class="item-card ${sel} ${eq}" data-weapon="${id}">
                    <div class="ic-top">
                      <span class="ic-name">${w.name}</span>
                      ${eq ? '<span class="eq-tag">已裝備</span>' : ''}
                    </div>
                    <div class="ic-sub">${w.zhName}</div>
                    <div class="ic-skin" style="color:${sk.killfeedColor}">${sk.zhName}</div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `;

      const curSkinId = this.getWeaponSkin(this.selectedWeapon);
      return `
        ${renderGroup('主武器（突擊步槍 / 瞬狙 / 重狙）', PRIMARY_WEAPONS, l.primary)}
        ${renderGroup('副武器（手槍）', SECONDARY_WEAPONS, l.secondary)}
        ${renderGroup('近戰武器（軍刀 / 彎刀）', MELEE_WEAPONS, l.melee)}

        <div class="arm-group">
          <div class="arm-group-title">
            <span>歷代點數槍／樂透槍塗裝（套用至：<b>${getWeaponDef(this.selectedWeapon).zhName}</b>）</span>
            <button id="arm-apply-all-skin" class="btn-mini">套用此塗裝到全部武器</button>
          </div>
          <div class="skin-grid">
            ${SKIN_LIST.map((s) => {
              const unlocked = this.isSkinUnlocked(s.id);
              const active = curSkinId === s.id;
              return `
                <button class="skin-card rarity-${s.rarity} ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}" data-skin="${s.id}">
                  <div class="skin-swatch" style="background:linear-gradient(135deg, ${s.baseColor}, ${s.accentColor})">
                    ${s.animatedPattern ? '<span class="anim-badge">動態</span>' : ''}
                  </div>
                  <div class="skin-info">
                    <div class="skin-name" style="color:${s.killfeedColor}">${s.zhName}</div>
                    <div class="skin-meta">${s.rarityLabel}${s.hasSilencer ? ' · 消音' : ''}</div>
                  </div>
                  ${!unlocked ? '<span class="lock-icon">🔒 轉蛋取得</span>' : active ? '<span class="eq-tag">套用中</span>' : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    if (this.tab === 'characters') {
      return `
        <div class="arm-group">
          <div class="arm-group-title"><span>6 款原創致敬 SF2 戰術人物造型（全免費解鎖）</span></div>
          <div class="char-grid">
            ${CHARACTER_LIST.map((c) => {
              const active = l.character === c.id;
              return `
                <button class="char-card ${active ? 'active' : ''}" data-char="${c.id}">
                  <div class="char-colors">
                    <span style="background:${c.torsoColor}"></span>
                    <span style="background:${c.vestColor}"></span>
                    <span style="background:${c.accentColor}"></span>
                  </div>
                  <div class="char-title">${c.zhName} <small>${c.name}</small></div>
                  <div class="char-desc">${c.tagline}</div>
                  ${active ? '<span class="eq-tag">出戰中</span>' : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    if (this.tab === 'ranks') {
      const xpRank = getRankByXp(p.xp);
      const activeRank = l.rankOverride !== null ? l.rankOverride : xpRank.index;
      return `
        <div class="arm-group">
          <div class="arm-group-title">
            <span>軍階徽章展示（目前累積經驗：<b>${p.xp} XP</b> · 自然軍階：${xpRank.zhName}）</span>
            <button id="arm-rank-auto" class="btn-mini">依實際經驗顯示</button>
          </div>
          <p class="arm-hint">全權限模式下可自由點選下方任意 12 階向量軍階徽章，同步顯示於大廳、隊友頭頂與擊殺卡片！</p>
          <div class="rank-grid">
            ${RANKS.map((r) => {
              const active = activeRank === r.index;
              return `
                <button class="rank-card ${active ? 'active' : ''}" data-rank="${r.index}">
                  ${renderRankBadgeSvg(r.index, 40)}
                  <div class="rk-name" style="color:${r.tierColor}">${r.zhName}</div>
                  <div class="rk-en">${r.enName}</div>
                  <div class="rk-xp">${r.minXp} XP</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    // Nostalgic Capsule Gacha Machine!
    const collectedCount = new Set(p.unlockedSkins).size;
    return `
      <div class="gacha-stage">
        <div class="gacha-machine ${this.gachaRolling ? 'rolling' : ''}">
          <div class="gacha-dome">
            <div class="capsule cap-gold"></div>
            <div class="capsule cap-cyan"></div>
            <div class="capsule cap-pink"></div>
            <div class="capsule cap-red"></div>
            <div class="capsule cap-purple"></div>
            <div class="capsule cap-gold2"></div>
          </div>
          <div class="gacha-base">
            <div class="gacha-title">SF2 懷舊彩球樂透轉蛋機</div>
            <div class="gacha-sub">已收集塗裝：<b>${collectedCount} / ${SKIN_LIST.length}</b> · 已抽次數：${p.gachaSpins} 次（完全免費無限點數！）</div>
            <div class="gacha-btns">
              <button id="gacha-spin-1" class="btn-gold" ${this.gachaRolling ? 'disabled' : ''}>🎲 單抽彩球 (免費 1,000 SP)</button>
              <button id="gacha-spin-10" class="btn-primary" ${this.gachaRolling ? 'disabled' : ''}>✨ 十連抽金球狂歡</button>
              <button id="gacha-refill" class="btn-secondary">💰 免費領取 +100,000 SP</button>
            </div>
          </div>
        </div>

        <div class="gacha-results">
          ${
            this.lastGachaResults.length === 0
              ? '<div class="gacha-empty">點擊上方按鈕轉動彩球機，體驗 SF2 爆金球／彩球噴光束開獎快感！</div>'
              : `
                <div class="gacha-prize-grid">
                  ${this.lastGachaResults
                    .map(
                      (s) => `
                    <div class="prize-card rarity-${s.rarity}" data-equip-prize="${s.id}">
                      <div class="prize-beam"></div>
                      <div class="prize-orb" style="background:radial-gradient(circle at 30% 30%, #fff, ${s.baseColor}, ${s.accentColor})"></div>
                      <div class="prize-rarity">${s.rarityLabel}</div>
                      <div class="prize-name" style="color:${s.killfeedColor}">${s.zhName}</div>
                      <button class="btn-mini equip-prize-btn" data-prize-skin="${s.id}">立即裝備預覽</button>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              `
          }
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.root.querySelector('#arm-close')?.addEventListener('click', () => {
      sfx.playUiClick();
      saveLoadout(this.engine.loadout);
      this.engine.updateLocalProfile(undefined, this.engine.loadout, !this.inMatchMode);
      this.close();
    });

    this.root.querySelector('#arm-full-unlock')?.addEventListener('change', (e) => {
      const checked = (e.target as HTMLInputElement).checked;
      this.engine.progress.fullUnlockEnabled = checked;
      saveProgress(this.engine.progress);
      if (this.engine.isHostOrSolo()) {
        this.engine.rules.fullUnlock = checked;
      }
      sfx.playUiClick();
      this.render();
    });

    this.root.querySelectorAll('.arm-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.tab = (btn as HTMLElement).dataset.tab as ArmoryTab;
        sfx.playUiClick();
        this.render();
      });
    });

    // Weapon selection
    this.root.querySelectorAll('[data-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = (btn as HTMLElement).dataset.weapon as WeaponId;
        this.selectedWeapon = wid;
        const def = getWeaponDef(wid);
        if (def.slot === 1) this.engine.loadout.primary = wid;
        else if (def.slot === 2) this.engine.loadout.secondary = wid;
        else if (def.slot === 3) this.engine.loadout.melee = wid;
        saveLoadout(this.engine.loadout);
        this.engine.updateLocalProfile(undefined, this.engine.loadout, !this.inMatchMode);
        sfx.playUiClick();
        this.render();
      });
    });

    // Skin selection
    this.root.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = (btn as HTMLElement).dataset.skin as SkinId;
        if (!this.isSkinUnlocked(sid)) {
          this.engine.onToast?.('請開啟右上角「免費全解鎖」或前往彩球轉蛋機抽取！', 'info');
          return;
        }
        this.engine.loadout.weaponSkins[this.selectedWeapon] = sid;
        this.engine.loadout.defaultSkin = sid;
        saveLoadout(this.engine.loadout);
        this.engine.updateLocalProfile(undefined, this.engine.loadout, true);
        sfx.playUiClick();
        this.render();
      });
    });

    this.root.querySelector('#arm-apply-all-skin')?.addEventListener('click', () => {
      const sid = this.getWeaponSkin(this.selectedWeapon);
      for (const id of [...PRIMARY_WEAPONS, ...SECONDARY_WEAPONS, ...MELEE_WEAPONS]) {
        this.engine.loadout.weaponSkins[id] = sid;
      }
      this.engine.loadout.defaultSkin = sid;
      saveLoadout(this.engine.loadout);
      this.engine.updateLocalProfile(undefined, this.engine.loadout, true);
      this.engine.onToast?.(`已將【${getSkinDef(sid).zhName}】套用至全部武器！`, 'gold');
      this.render();
    });

    // Character selection
    this.root.querySelectorAll('[data-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = (btn as HTMLElement).dataset.char as CharacterId;
        this.engine.loadout.character = cid;
        saveLoadout(this.engine.loadout);
        this.engine.updateLocalProfile(undefined, this.engine.loadout, true);
        sfx.playUiClick();
        this.render();
      });
    });

    // Rank selection
    this.root.querySelectorAll('[data-rank]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.rank);
        this.engine.loadout.rankOverride = idx;
        saveLoadout(this.engine.loadout);
        this.engine.updateLocalProfile(undefined, this.engine.loadout, true);
        sfx.playUiClick();
        this.render();
      });
    });

    this.root.querySelector('#arm-rank-auto')?.addEventListener('click', () => {
      this.engine.loadout.rankOverride = null;
      saveLoadout(this.engine.loadout);
      this.engine.updateLocalProfile(undefined, this.engine.loadout, true);
      this.render();
    });

    // Gacha handlers
    this.root.querySelector('#gacha-spin-1')?.addEventListener('click', () => this.rollGacha(1));
    this.root.querySelector('#gacha-spin-10')?.addEventListener('click', () => this.rollGacha(10));
    this.root.querySelector('#gacha-refill')?.addEventListener('click', () => {
      this.engine.progress.spPoints += 100000;
      saveProgress(this.engine.progress);
      sfx.playMysteryPickup();
      this.engine.onToast?.('免費補給 +100,000 SP 點數入帳！', 'gold');
      this.render();
    });
    this.root.querySelectorAll('.equip-prize-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = (btn as HTMLElement).dataset.prizeSkin as SkinId;
        this.engine.loadout.weaponSkins[this.selectedWeapon] = sid;
        this.engine.loadout.defaultSkin = sid;
        saveLoadout(this.engine.loadout);
        this.engine.updateLocalProfile(undefined, this.engine.loadout, true);
        this.refresh3DTarget();
        this.engine.onToast?.(`已立即套用【${getSkinDef(sid).zhName}】！`, 'gold');
      });
    });
  }

  private rollGacha(count: number): void {
    if (this.gachaRolling) return;
    const cost = count * 1000;
    if (this.engine.progress.spPoints < cost) {
      this.engine.progress.spPoints += 100000; // Auto-free refill!
    }
    this.engine.progress.spPoints -= cost;
    this.engine.progress.gachaSpins += count;
    this.gachaRolling = true;
    sfx.playGachaSpin();
    this.render();

    window.setTimeout(() => {
      const totalWeight = GACHA_SKINS.reduce((acc, s) => acc + s.gachaWeight, 0);
      const results: SkinDef[] = [];
      let gotLegendary = false;

      for (let i = 0; i < count; i++) {
        let roll = Math.random() * totalWeight;
        let picked = GACHA_SKINS[0];
        for (const s of GACHA_SKINS) {
          roll -= s.gachaWeight;
          if (roll <= 0) {
            picked = s;
            break;
          }
        }
        results.push(picked);
        if (picked.rarity === 'legendary') gotLegendary = true;
        if (!this.engine.progress.unlockedSkins.includes(picked.id)) {
          this.engine.progress.unlockedSkins.push(picked.id);
        }
      }

      // Preview the best rolled skin live on the 3D weapon!
      const best = results.find((r) => r.rarity === 'legendary') ?? results[0];
      if (best) {
        this.engine.loadout.weaponSkins[this.selectedWeapon] = best.id;
        saveLoadout(this.engine.loadout);
      }
      saveProgress(this.engine.progress);

      this.lastGachaResults = results;
      this.gachaRolling = false;
      sfx.playGachaWin(gotLegendary);
      this.render();
    }, 800);
  }

  private mount3DPreview(): void {
    const vp = this.root.querySelector('#arm-3d-viewport') as HTMLElement | null;
    if (!vp) return;
    this.cleanup3D();

    const w = vp.clientWidth || 380;
    const h = vp.clientHeight || 340;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    vp.innerHTML = '';
    vp.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environment = createTacticalEnvMap(renderer);
    const cam = new THREE.PerspectiveCamera(38, w / h, 0.05, 40);

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x111827, 1.1));
    const key = new THREE.DirectionalLight(0xfff5e0, 2.2);
    key.position.set(3, 4, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.8);
    rim.position.set(-3, 2, -3);
    scene.add(rim);

    // Sleek dark holographic turntable ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.015, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = this.tab === 'characters' ? 0.0 : -0.35;
    scene.add(ring);

    this.previewRenderer = renderer;
    this.previewScene = scene;
    this.previewCam = cam;
    this.refresh3DTarget();

    // Interactive drag to rotate 360°
    vp.onmousedown = (e) => {
      this.dragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    };
    window.addEventListener('mouseup', this.onDragEnd);
    window.addEventListener('mousemove', this.onDragMove);

    let last = performance.now();
    const animate = () => {
      this.previewRaf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      updateAnimatedTextures(dt);
      if (this.previewTarget) {
        if (!this.dragging) this.dragRotY += dt * 0.55;
        this.previewTarget.rotation.y = this.dragRotY;
        this.previewTarget.rotation.x = this.tab === 'characters' ? 0 : this.dragRotX;
      }
      renderer.render(scene, cam);
    };
    this.previewRaf = requestAnimationFrame(animate);
  }

  private onDragEnd = (): void => {
    this.dragging = false;
  };

  private onDragMove = (e: MouseEvent): void => {
    if (!this.dragging) return;
    this.dragRotY += (e.clientX - this.lastMouseX) * 0.01;
    this.dragRotX = THREE.MathUtils.clamp(this.dragRotX + (e.clientY - this.lastMouseY) * 0.008, -0.7, 0.7);
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private refresh3DTarget(): void {
    if (!this.previewScene || !this.previewCam) return;
    if (this.previewTarget) {
      this.previewScene.remove(this.previewTarget);
    }

    const holder = new THREE.Group();
    if (this.tab === 'characters') {
      const rig = buildCharacterRig(this.engine.loadout.character, this.engine.getLocalPlayer().team);
      const w = this.engine.loadout.primary;
      setRigWeapon(rig, w, this.getWeaponSkin(w));
      holder.add(rig.root);
      this.previewCam.position.set(0, 1.32, 3.05);
      this.previewCam.lookAt(0, 0.96, 0);
    } else {
      const skinId = this.getWeaponSkin(this.selectedWeapon);
      const built = buildWeaponModel(this.selectedWeapon, skinId);
      built.group.scale.setScalar(2.15);
      built.group.rotation.y = Math.PI / 2;
      // Center gun visually
      const box = new THREE.Box3().setFromObject(built.group);
      const center = box.getCenter(new THREE.Vector3());
      built.group.position.sub(center);
      holder.add(built.group);
      this.previewCam.position.set(0, 0.16, 1.65);
      this.previewCam.lookAt(0, 0, 0);
    }

    this.previewScene.add(holder);
    this.previewTarget = holder;
  }

  private cleanup3D(): void {
    window.removeEventListener('mouseup', this.onDragEnd);
    window.removeEventListener('mousemove', this.onDragMove);
    if (this.previewRaf) {
      cancelAnimationFrame(this.previewRaf);
      this.previewRaf = 0;
    }
    if (this.previewRenderer) {
      this.previewRenderer.dispose();
      this.previewRenderer = null;
    }
    this.previewScene = null;
    this.previewTarget = null;
  }
}
