import * as THREE from 'three';
import { GameEngine } from '../game/gameEngine';
import { getWeaponDef } from '../data/weapons';
import { getSkinDef } from '../data/skins';
import { getCharacterDef } from '../data/characters';
import { getModeDef } from '../modes';
import { renderRankBadgeSvg } from '../data/ranks';
import { RADIO_COMMANDS } from '../data/radio';
import { KillEvent, WeaponSlot } from '../types';

export class HudUI {
  private root: HTMLElement;
  private engine: GameEngine;
  private radarCanvas!: HTMLCanvasElement;
  private radarCtx!: CanvasRenderingContext2D;
  private scoreboardVisible = false;
  private chatOpen = false;
  private lastKillFeedSig = '';
  private lastChatSig = '';
  private lastKillcamId = '';

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
    this.renderShell();
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="hud-damage-vignette" id="hud-damage-vignette"></div>
      <div class="hud-sniper-scope hidden" id="hud-sniper-scope">
        <div class="scope-ring" id="hud-scope-ring">
          <div class="scope-h"></div>
          <div class="scope-v"></div>
          <div class="scope-dot"></div>
          <div class="scope-mildots"></div>
        </div>
        <div class="scope-qs-bar"><div class="scope-qs-fill" id="hud-qs-fill"></div></div>
      </div>

      <div class="hud-nameplates" id="hud-nameplates"></div>

      <div class="hud-top-left">
        <div class="radar-wrap">
          <canvas id="hud-radar" width="148" height="148"></canvas>
          <div class="radar-label" id="hud-map-label">鏡面世界</div>
        </div>
        <div class="hud-telemetry">
          <span id="hud-net-badge" class="pill-badge">SOLO</span>
          <span id="hud-ping">0 ms</span>
          <span id="hud-fps">60 FPS</span>
        </div>
      </div>

      <div class="hud-top-center">
        <div class="scoreboard-bar">
          <div class="sb-team sb-alpha">
            <span class="sb-label">ALPHA</span>
            <span class="sb-score" id="hud-alpha-score">0</span>
          </div>
          <div class="sb-mid">
            <div class="sb-mode" id="hud-mode-tag">GLASS · R1</div>
            <div class="sb-timer" id="hud-timer">01:30</div>
          </div>
          <div class="sb-team sb-bravo">
            <span class="sb-score" id="hud-bravo-score">0</span>
            <span class="sb-label">BRAVO</span>
          </div>
        </div>
        <div class="hud-c4-alert hidden" id="hud-c4-alert"></div>
      </div>

      <div class="hud-top-right">
        <div class="hud-killfeed" id="hud-killfeed"></div>
      </div>

      <div class="hud-center-banner hidden" id="hud-banner">
        <div class="banner-title" id="hud-banner-title"></div>
        <div class="banner-sub" id="hud-banner-sub"></div>
      </div>

      <div class="hud-crosshair" id="hud-crosshair">
        <span class="ch-line ch-t"></span>
        <span class="ch-line ch-b"></span>
        <span class="ch-line ch-l"></span>
        <span class="ch-line ch-r"></span>
        <span class="ch-dot"></span>
      </div>
      <div class="hud-hitmarker hidden" id="hud-hitmarker"></div>

      <div class="hud-action-progress hidden" id="hud-action-progress">
        <div class="ap-label" id="hud-ap-label">安裝 C4 中...</div>
        <div class="ap-track"><div class="ap-fill" id="hud-ap-fill"></div></div>
      </div>

      <div class="hud-radio-menu hidden" id="hud-radio-menu"></div>

      <div class="hud-chat-wrap">
        <div class="hud-chat-log" id="hud-chat-log"></div>
        <form class="hud-chat-form hidden" id="hud-chat-form">
          <input type="text" id="hud-chat-input" maxlength="80" placeholder="輸入戰術訊息（Enter 送出 / Esc 取消）..." />
        </form>
      </div>

      <div class="hud-bottom-left">
        <div class="hud-shield-tag hidden" id="hud-shield-tag">🛡 無敵復活護盾</div>
        <div class="hud-c4-tag hidden" id="hud-c4-tag">💣 攜帶 C4（至 A/B 點按住 E 安裝）</div>
        <div class="hud-hp-card">
          <div class="hp-char-name" id="hud-char-name">海豹重裝特勤</div>
          <div class="hp-row">
            <span class="hp-icon">HP</span>
            <span class="hp-val" id="hud-hp-val">100</span>
            <div class="hp-bar-track"><div class="hp-bar-fill" id="hud-hp-fill"></div></div>
          </div>
        </div>
      </div>

      <div class="hud-bottom-right">
        <div class="hud-weapon-card">
          <div class="wp-header">
            <span class="wp-name" id="hud-wp-name">M4A1 Tactical</span>
            <span class="wp-skin" id="hud-wp-skin">黃金龍紋</span>
          </div>
          <div class="wp-ammo-row">
            <span class="wp-mag" id="hud-mag">30</span>
            <span class="wp-sep">/</span>
            <span class="wp-res" id="hud-res">120</span>
          </div>
          <div class="wp-reload-bar hidden" id="hud-reload-bar"><div class="wp-reload-fill" id="hud-reload-fill"></div></div>
          <div class="wp-slots" id="hud-slots"></div>
        </div>
      </div>

      <div class="hud-controls-hint">
        <span><b>WASD</b> 移動</span>
        <span><b>Shift</b> 衝刺</span>
        <span><b>Q</b> 快切</span>
        <span><b>F</b> 檢視槍身</span>
        <span><b>B</b> 配裝</span>
        <span><b>Z/X</b> 無線電</span>
        <span><b>P</b> 房主控台</span>
        <span><b>Tab</b> 戰績</span>
        <span><b>Esc</b> 設定</span>
      </div>

      <div class="hud-killcam-card hidden" id="hud-killcam-card"></div>

      <div class="hud-respawn-overlay hidden" id="hud-respawn-overlay"></div>

      <div class="hud-scoreboard-modal hidden" id="hud-scoreboard-modal"></div>

      <div class="hud-touch-controls hidden" id="hud-touch-controls">
        <div class="touch-look-zone" id="touch-look-zone"></div>
        <button class="touch-menu-btn" id="touch-btn-menu">☰ 選單</button>
        <div class="touch-joystick-base" id="touch-joy-base">
          <div class="touch-joystick-knob" id="touch-joy-knob"></div>
        </div>
        <div class="touch-action-pad">
          <button class="t-btn t-fire" id="touch-btn-fire">開火</button>
          <button class="t-btn t-scope" id="touch-btn-scope">開鏡</button>
          <button class="t-btn t-jump" id="touch-btn-jump">跳躍</button>
          <button class="t-btn t-reload" id="touch-btn-reload">換彈</button>
          <button class="t-btn t-q" id="touch-btn-q">Q切</button>
          <button class="t-btn t-crouch" id="touch-btn-crouch">蹲</button>
          <button class="t-btn t-e" id="touch-btn-e">C4</button>
        </div>
      </div>

      <div class="hud-resume-overlay hidden" id="hud-resume-overlay">
        <div class="resume-box">
          <div class="resume-title" id="hud-resume-title">點擊畫面鎖定準心繼續作戰</div>
          <div class="resume-actions">
            <button id="hud-btn-resume" class="btn-primary">繼續作戰</button>
            <button id="hud-btn-open-admin" class="btn-secondary">房主控台 (P)</button>
            <button id="hud-btn-open-settings" class="btn-secondary">遊戲設定 (Esc)</button>
            <button id="hud-btn-back-lobby" class="btn-danger">返回大廳</button>
          </div>
        </div>
      </div>
    `;

    this.radarCanvas = this.root.querySelector('#hud-radar') as HTMLCanvasElement;
    this.radarCtx = this.radarCanvas.getContext('2d')!;

    this.bindTouchControls();

    const chatForm = this.root.querySelector('#hud-chat-form') as HTMLFormElement;
    const chatInput = this.root.querySelector('#hud-chat-input') as HTMLInputElement;
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (chatInput.value.trim()) {
        this.engine.sendChat(chatInput.value.trim(), false);
        chatInput.value = '';
      }
      this.closeChat();
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.closeChat();
      }
    });
  }

  private bindTouchControls(): void {
    const ctrl = this.engine.controller;
    const touchRoot = this.root.querySelector('#hud-touch-controls') as HTMLElement;
    if (ctrl.isTouchDevice) {
      touchRoot.classList.remove('hidden');
    }

    // Virtual Left Joystick
    const joyBase = this.root.querySelector('#touch-joy-base') as HTMLElement;
    const joyKnob = this.root.querySelector('#touch-joy-knob') as HTMLElement;
    let joyTouchId: number | null = null;
    const maxR = 40;

    const updateJoy = (t: Touch) => {
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = t.clientX - cx;
      let dy = t.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      ctrl.touchMoveX = dx / maxR;
      ctrl.touchMoveY = -dy / maxR;
    };

    joyBase.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (joyTouchId === null && e.changedTouches.length > 0) {
        joyTouchId = e.changedTouches[0].identifier;
        updateJoy(e.changedTouches[0]);
      }
    }, { passive: false });

    joyBase.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joyTouchId) {
          updateJoy(e.changedTouches[i]);
        }
      }
    }, { passive: false });

    const resetJoy = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joyTouchId) {
          joyTouchId = null;
          joyKnob.style.transform = 'translate(0px, 0px)';
          ctrl.touchMoveX = 0;
          ctrl.touchMoveY = 0;
        }
      }
    };
    joyBase.addEventListener('touchend', resetJoy);
    joyBase.addEventListener('touchcancel', resetJoy);

    // Right-Side Touch-Look Zone
    const lookZone = this.root.querySelector('#touch-look-zone') as HTMLElement;
    let lookTouchId: number | null = null;
    let lastLookX = 0;
    let lastLookY = 0;

    lookZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (lookTouchId === null && e.changedTouches.length > 0) {
        lookTouchId = e.changedTouches[0].identifier;
        lastLookX = e.changedTouches[0].clientX;
        lastLookY = e.changedTouches[0].clientY;
      }
    }, { passive: false });

    lookZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === lookTouchId) {
          ctrl.applyTouchLook(t.clientX - lastLookX, t.clientY - lastLookY);
          lastLookX = t.clientX;
          lastLookY = t.clientY;
        }
      }
    }, { passive: false });

    const endLook = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === lookTouchId) {
          lookTouchId = null;
        }
      }
    };
    lookZone.addEventListener('touchend', endLook);
    lookZone.addEventListener('touchcancel', endLook);

    // Action Buttons
    const fireBtn = this.root.querySelector('#touch-btn-fire') as HTMLElement;
    fireBtn.addEventListener('touchstart', (e) => { e.preventDefault(); ctrl.mouseDownLeft = true; }, { passive: false });
    fireBtn.addEventListener('touchend', (e) => { e.preventDefault(); ctrl.mouseDownLeft = false; }, { passive: false });
    fireBtn.addEventListener('touchcancel', () => { ctrl.mouseDownLeft = false; });

    this.root.querySelector('#touch-btn-scope')?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      ctrl.triggerTouchScope();
    }, { passive: false });
    this.root.querySelector('#touch-btn-jump')?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      ctrl.triggerTouchJump();
    }, { passive: false });
    this.root.querySelector('#touch-btn-reload')?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      ctrl.triggerTouchReload();
    }, { passive: false });
    this.root.querySelector('#touch-btn-q')?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      ctrl.triggerTouchQuickSwitch();
    }, { passive: false });
    this.root.querySelector('#touch-btn-crouch')?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      ctrl.touchCrouch = !ctrl.touchCrouch;
      (e.currentTarget as HTMLElement).classList.toggle('active', ctrl.touchCrouch);
    }, { passive: false });

    const eBtn = this.root.querySelector('#touch-btn-e') as HTMLElement;
    eBtn.addEventListener('touchstart', (e) => { e.preventDefault(); ctrl.keys.add('KeyE'); }, { passive: false });
    eBtn.addEventListener('touchend', (e) => { e.preventDefault(); ctrl.keys.delete('KeyE'); }, { passive: false });

    this.root.querySelector('#touch-btn-menu')?.addEventListener('click', () => {
      ctrl.touchPauseMenuOpen = !ctrl.touchPauseMenuOpen;
    });
  }

  public bindResumeButtons(handlers: {
    onResume: () => void;
    onAdmin: () => void;
    onSettings: () => void;
    onBackLobby: () => void;
  }): void {
    this.root.querySelector('#hud-btn-resume')?.addEventListener('click', () => {
      this.engine.controller.touchPauseMenuOpen = false;
      handlers.onResume();
    });
    this.root.querySelector('#hud-btn-open-admin')?.addEventListener('click', () => {
      this.engine.controller.touchPauseMenuOpen = false;
      handlers.onAdmin();
    });
    this.root.querySelector('#hud-btn-open-settings')?.addEventListener('click', () => {
      this.engine.controller.touchPauseMenuOpen = false;
      handlers.onSettings();
    });
    this.root.querySelector('#hud-btn-back-lobby')?.addEventListener('click', () => {
      this.engine.controller.touchPauseMenuOpen = false;
      handlers.onBackLobby();
    });
  }

  public show(): void {
    this.root.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
    this.closeChat();
    this.setScoreboardVisible(false);
  }

  public setScoreboardVisible(v: boolean): void {
    this.scoreboardVisible = v;
    const modal = this.root.querySelector('#hud-scoreboard-modal')!;
    modal.classList.toggle('hidden', !v);
    if (v) this.renderScoreboard();
  }

  public openChat(): void {
    this.chatOpen = true;
    this.engine.controller.controlsSuspended = true;
    if (document.pointerLockElement) document.exitPointerLock();
    const form = this.root.querySelector('#hud-chat-form')!;
    const input = this.root.querySelector('#hud-chat-input') as HTMLInputElement;
    form.classList.remove('hidden');
    setTimeout(() => input.focus(), 10);
  }

  public closeChat(): void {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    this.engine.controller.controlsSuspended = false;
    this.root.querySelector('#hud-chat-form')?.classList.add('hidden');
  }

  public isChatOpen(): boolean {
    return this.chatOpen;
  }

  public showRadioMenu(group: 'Z' | 'X' | null): void {
    const el = this.root.querySelector('#hud-radio-menu')!;
    if (!group) {
      el.classList.add('hidden');
      return;
    }
    const items = RADIO_COMMANDS.filter((c) => c.group === group);
    el.innerHTML = `
      <div class="radio-title">戰術無線電 (${group})</div>
      ${items.map((c) => `<div class="radio-item"><span>${c.key}</span> ${c.zhText}</div>`).join('')}
    `;
    el.classList.remove('hidden');
  }

  public update(anyModalOpen: boolean): void {
    if (this.root.classList.contains('hidden')) return;

    const eng = this.engine;
    const lp = eng.getLocalPlayer();
    const mode = getModeDef(eng.rules.mode);
    const now = Date.now();
    const perfNow = performance.now();

    // Pointer lock resume overlay (on touch devices, only show when user taps ☰ 選單!)
    const resumeOverlay = this.root.querySelector('#hud-resume-overlay') as HTMLElement;
    const resumeTitle = this.root.querySelector('#hud-resume-title') as HTMLElement;
    const inActiveMatch =
      eng.match.phase === 'playing' || eng.match.phase === 'countdown' || eng.match.phase === 'round_end';
    const needsLockOverlay = eng.controller.isTouchDevice
      ? eng.controller.touchPauseMenuOpen
      : !eng.controller.pointerLocked;
    if (resumeTitle) {
      resumeTitle.textContent = eng.controller.isTouchDevice
        ? '戰術選單（觸控模式已啟用）'
        : '點擊畫面鎖定準心繼續作戰';
    }
    const showResume = needsLockOverlay && !anyModalOpen && !this.chatOpen && inActiveMatch;
    resumeOverlay.classList.toggle('hidden', !showResume);

    // Scores & Timer
    (this.root.querySelector('#hud-alpha-score') as HTMLElement).textContent = String(eng.match.alphaScore);
    (this.root.querySelector('#hud-bravo-score') as HTMLElement).textContent = String(eng.match.bravoScore);
    (this.root.querySelector('#hud-mode-tag') as HTMLElement).textContent = mode.isRoundBased
      ? `${mode.shortTag} · R${eng.match.roundNumber}`
      : `${mode.shortTag} · /${eng.rules.tdmKillTarget}`;

    const remMs = Math.max(0, eng.match.phaseEndsAt - now);
    const remSec = Math.ceil(remMs / 1000);
    const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    const ss = String(remSec % 60).padStart(2, '0');
    const timerEl = this.root.querySelector('#hud-timer') as HTMLElement;
    timerEl.textContent = eng.match.bomb.planted ? 'C4 ACTIVE' : `${mm}:${ss}`;
    timerEl.classList.toggle('urgent', eng.match.suddenDeath || eng.match.bomb.planted || remSec <= 15);

    // C4 planted top alert
    const c4Alert = this.root.querySelector('#hud-c4-alert') as HTMLElement;
    if (eng.match.bomb.planted && !eng.match.bomb.exploded && !eng.match.bomb.defused) {
      const bombSec = Math.max(0, (eng.match.bomb.explodeAt - now) / 1000).toFixed(1);
      c4Alert.textContent = `💣 C4 已安裝於 ${eng.match.bomb.site} 點 — 剩餘 ${bombSec}s`;
      c4Alert.classList.remove('hidden');
    } else {
      c4Alert.classList.add('hidden');
    }

    // Telemetry
    (this.root.querySelector('#hud-map-label') as HTMLElement).textContent = eng.currentMap.zhName;
    const netBadge = this.root.querySelector('#hud-net-badge') as HTMLElement;
    netBadge.textContent =
      eng.net.role === 'solo'
        ? 'SOLO'
        : eng.net.transport === 'webrtc'
        ? `P2P · ${eng.net.roomCode}`
        : `RELAY · ${eng.net.roomCode}`;
    (this.root.querySelector('#hud-ping') as HTMLElement).textContent = `${eng.net.pingMs} ms`;
    const fpsEl = this.root.querySelector('#hud-fps') as HTMLElement;
    fpsEl.textContent = eng.settings.showFps ? `${eng.fps} FPS` : '';

    // Center Banner
    const bannerEl = this.root.querySelector('#hud-banner') as HTMLElement;
    if (eng.match.bannerUntil > now && eng.match.bannerText) {
      bannerEl.classList.remove('hidden');
      (this.root.querySelector('#hud-banner-title') as HTMLElement).textContent = eng.match.bannerText;
      (this.root.querySelector('#hud-banner-sub') as HTMLElement).textContent = eng.match.bannerSubtext;
    } else {
      bannerEl.classList.add('hidden');
    }

    // Damage vignette
    const vig = this.root.querySelector('#hud-damage-vignette') as HTMLElement;
    const lowHpAlpha = lp.alive && lp.hp <= 30 ? 0.35 : 0;
    vig.style.opacity = String(Math.min(0.85, eng.damageFlashTimer * 2.2 + lowHpAlpha));

    // HP & Character
    (this.root.querySelector('#hud-char-name') as HTMLElement).textContent = getCharacterDef(lp.character).zhName;
    (this.root.querySelector('#hud-hp-val') as HTMLElement).textContent = String(Math.max(0, lp.hp));
    const hpFill = this.root.querySelector('#hud-hp-fill') as HTMLElement;
    const hpPct = Math.max(0, Math.min(100, (lp.hp / Math.max(1, lp.maxHp)) * 100));
    hpFill.style.width = `${hpPct}%`;
    hpFill.style.background = hpPct <= 30 ? '#ef4444' : hpPct <= 60 ? '#f59e0b' : '#22c55e';

    // Spawn Shield & C4 Carrier tags
    const shieldTag = this.root.querySelector('#hud-shield-tag') as HTMLElement;
    shieldTag.classList.toggle('hidden', !(lp.alive && lp.spawnShieldUntil > now));
    const c4Tag = this.root.querySelector('#hud-c4-tag') as HTMLElement;
    c4Tag.classList.toggle('hidden', !(lp.alive && lp.hasC4 && mode.usesBomb));

    // C4 Plant / Defuse Action Progress
    const apWrap = this.root.querySelector('#hud-action-progress') as HTMLElement;
    const bomb = eng.match.bomb;
    if (bomb.plantingPlayerId === lp.id && bomb.plantProgress > 0) {
      apWrap.classList.remove('hidden');
      (this.root.querySelector('#hud-ap-label') as HTMLElement).textContent = '正在安裝 C4...';
      (this.root.querySelector('#hud-ap-fill') as HTMLElement).style.width = `${bomb.plantProgress * 100}%`;
    } else if (bomb.defusingPlayerId === lp.id && bomb.defuseProgress > 0) {
      apWrap.classList.remove('hidden');
      (this.root.querySelector('#hud-ap-label') as HTMLElement).textContent = '正在拆除 C4...';
      (this.root.querySelector('#hud-ap-fill') as HTMLElement).style.width = `${bomb.defuseProgress * 100}%`;
    } else {
      apWrap.classList.add('hidden');
    }

    // Weapon & Ammo
    const w = getWeaponDef(lp.activeWeapon);
    const skin = getSkinDef(lp.activeSkin);
    (this.root.querySelector('#hud-wp-name') as HTMLElement).textContent = w.zhName;
    const skinEl = this.root.querySelector('#hud-wp-skin') as HTMLElement;
    skinEl.textContent = skin.zhName;
    skinEl.style.color = skin.killfeedColor;

    const mag = w.category === 'melee' ? '∞' : String(lp.ammoInMag[lp.activeWeapon] ?? 0);
    const res =
      w.category === 'melee' || eng.rules.infiniteAmmo || (w.category === 'grenade' && eng.rules.infiniteGrenades)
        ? '∞'
        : String(lp.ammoReserve[lp.activeWeapon] ?? 0);
    (this.root.querySelector('#hud-mag') as HTMLElement).textContent = mag;
    (this.root.querySelector('#hud-res') as HTMLElement).textContent = res;

    // Reload bar
    const reloadBar = this.root.querySelector('#hud-reload-bar') as HTMLElement;
    if (eng.controller.reloadingUntil > perfNow && w.reloadTimeSec > 0) {
      reloadBar.classList.remove('hidden');
      const pct = 1 - (eng.controller.reloadingUntil - perfNow) / (w.reloadTimeSec * 1000);
      (this.root.querySelector('#hud-reload-fill') as HTMLElement).style.width = `${Math.max(0, Math.min(100, pct * 100))}%`;
    } else {
      reloadBar.classList.add('hidden');
    }

    // Weapon slot badges
    const slotsEl = this.root.querySelector('#hud-slots') as HTMLElement;
    const slotNums: WeaponSlot[] = [1, 2, 3, 4, 5];
    slotsEl.innerHTML = slotNums
      .filter((n) => lp.slots[n] !== null)
      .map((n) => {
        const wid = lp.slots[n]!;
        const active = wid === lp.activeWeapon ? 'active' : '';
        return `<span class="slot-pill ${active}"><b>${n}</b> ${getWeaponDef(wid).name.split(' ')[0]}</span>`;
      })
      .join('');

    // Crosshair & Sniper Mil-Dot Scope Overlay! (Hidden crosshair in official SF2 Hardcore Mode!)
    const scopeEl = this.root.querySelector('#hud-sniper-scope') as HTMLElement;
    const chEl = this.root.querySelector('#hud-crosshair') as HTMLElement;
    const showScope = lp.alive && eng.controller.isScoped && w.hasScope;
    scopeEl.classList.toggle('hidden', !showScope);
    chEl.classList.toggle('hidden', !lp.alive || showScope || eng.rules.hardcoreMode);

    if (showScope) {
      const ring = this.root.querySelector('#hud-scope-ring') as HTMLElement;
      ring.style.borderColor = skin.scopeFrameColor ?? '#1e293b';
      ring.style.boxShadow = skin.scopeFrameColor
        ? `0 0 0 2000px rgba(8,4,14,0.92), inset 0 0 38px ${skin.scopeFrameColor}`
        : '0 0 0 2000px rgba(4,7,12,0.94), inset 0 0 28px rgba(0,0,0,0.85)';
      const qs = eng.controller.getQuickScopeAccuracyRatio(lp.activeWeapon, perfNow);
      (this.root.querySelector('#hud-qs-fill') as HTMLElement).style.width = `${Math.round(qs * 100)}%`;
    } else if (lp.alive) {
      const spd = Math.hypot(lp.vx, lp.vz);
      const gap = eng.settings.crosshairStyle === 'dot' ? 0 : 7 + Math.min(18, spd * 1.8) + (lp.grounded ? 0 : 9);
      chEl.style.setProperty('--ch-color', eng.settings.crosshairColor);
      chEl.style.setProperty('--ch-gap', `${gap}px`);
      chEl.classList.toggle('ch-dot-only', eng.settings.crosshairStyle === 'dot');
    }

    // Hitmarker
    const hm = this.root.querySelector('#hud-hitmarker') as HTMLElement;
    hm.classList.toggle('hidden', eng.hitmarkerTimer <= 0);
    hm.classList.toggle('headshot', eng.hitmarkerHeadshot);
    hm.classList.toggle('kill', eng.hitmarkerKill);

    // Respawn / Spectator / Killcam Card
    this.updateKillcamAndRespawn(now);

    // Killfeed
    this.updateKillFeed();

    // Chat log
    this.updateChatLog();

    // Friendly Overhead Nameplates + Rank Badges
    this.updateFriendlyNameplates();

    // Tactical Radar Minimap
    this.drawRadar();

    if (this.scoreboardVisible) {
      this.renderScoreboard();
    }
  }

  private updateKillcamAndRespawn(now: number): void {
    const eng = this.engine;
    const lp = eng.getLocalPlayer();
    const kcEl = this.root.querySelector('#hud-killcam-card') as HTMLElement;
    const respEl = this.root.querySelector('#hud-respawn-overlay') as HTMLElement;

    if (!lp.alive && eng.killcamUntil > now && eng.lastKillEventOnLocal && eng.lastKillEventOnLocal.killerId) {
      const ev = eng.lastKillEventOnLocal;
      kcEl.classList.remove('hidden');
      if (this.lastKillcamId !== ev.id) {
        this.lastKillcamId = ev.id;
        const skin = getSkinDef(ev.skinId);
        const wName =
          ev.weaponId === 'stomp'
            ? '🥾 空中踩頭重壓'
            : ev.weaponId === 'fall'
            ? '💥 破冰玻璃墜落'
            : ev.weaponId === 'c4'
            ? '💣 C4 爆破'
            : getWeaponDef(ev.weaponId).zhName;
        const charName = ev.killerCharacter ? getCharacterDef(ev.killerCharacter).zhName : '特勤隊員';
        const hpLeft = Math.max(0, ev.killerHpRemaining ?? 0);
        kcEl.innerHTML = `
          <div class="kc-badge">${renderRankBadgeSvg(ev.killerRank ?? 0, 38)}</div>
          <div class="kc-main">
            <div class="kc-label">擊殺者特寫 · KILLCAM（按 F 跳過）</div>
            <div class="kc-name">${ev.killerName} <span class="kc-char">(${charName})</span></div>
            <div class="kc-weapon" style="color:${skin.killfeedColor}">${wName} · [${skin.zhName}]</div>
          </div>
          <div class="kc-hp">
            <div class="kc-hp-num">剩餘 HP ${hpLeft}</div>
            <div class="kc-hp-bar"><div style="width:${Math.min(100, hpLeft)}%"></div></div>
          </div>
        `;
      }
    } else {
      kcEl.classList.add('hidden');
    }

    if (!lp.alive && eng.match.phase === 'playing') {
      respEl.classList.remove('hidden');
      if (lp.respawnAt > now) {
        const s = Math.max(0.1, (lp.respawnAt - now) / 1000).toFixed(1);
        respEl.textContent = `將於 ${s} 秒後復活（按 B 鍵可變更復活配裝）`;
      } else {
        respEl.textContent = '本回合已陣亡 — 正在觀戰隊友...';
      }
    } else {
      respEl.classList.add('hidden');
    }
  }

  private updateKillFeed(): void {
    const sig = this.engine.killFeed.map((k) => k.id).join(',');
    if (sig === this.lastKillFeedSig) return;
    this.lastKillFeedSig = sig;
    const kf = this.root.querySelector('#hud-killfeed') as HTMLElement;
    kf.innerHTML = this.engine.killFeed
      .map((k: KillEvent) => {
        const skin = getSkinDef(k.skinId);
        const wLabel =
          k.weaponId === 'stomp'
            ? '🥾 STOMP'
            : k.weaponId === 'fall'
            ? '[玻璃墜落]'
            : k.weaponId === 'c4'
            ? '💣 C4'
            : `${getWeaponDef(k.weaponId).name.split(' ')[0]} · ${skin.zhName}`;
        const badge =
          k.killType === 'headshot'
            ? '<span class="kf-hs">🎯 HS</span>'
            : k.killType === 'stomp'
            ? '<span class="kf-stomp">🥾 踩頭</span>'
            : k.killType === 'glass_fall'
            ? '<span class="kf-fall">💎 玻璃墜落</span>'
            : '';
        const kCls = k.killerTeam === 'alpha' ? 't-alpha' : k.killerTeam === 'bravo' ? 't-bravo' : '';
        const vCls = k.victimTeam === 'alpha' ? 't-alpha' : 't-bravo';
        return `
          <div class="kf-row">
            <span class="${kCls}">${k.killerName}</span>
            <span class="kf-weapon" style="color:${skin.killfeedColor}">[${wLabel}]</span>
            ${badge}
            <span class="${vCls}">${k.victimName}</span>
          </div>
        `;
      })
      .join('');
  }

  private updateChatLog(): void {
    const recent = this.engine.chatMessages.slice(-6);
    const sig = recent.map((m) => m.id).join(',');
    if (sig === this.lastChatSig) return;
    this.lastChatSig = sig;
    const el = this.root.querySelector('#hud-chat-log') as HTMLElement;
    el.innerHTML = recent
      .map((m) => {
        const cls = m.isSystem ? 'chat-sys' : m.isRadio ? 'chat-radio' : m.senderTeam === 'alpha' ? 't-alpha' : 't-bravo';
        return `<div class="chat-line ${cls}"><b>${m.senderName}:</b> ${m.text}</div>`;
      })
      .join('');
  }

  private updateFriendlyNameplates(): void {
    const container = this.root.querySelector('#hud-nameplates') as HTMLElement;
    const lp = this.engine.getLocalPlayer();
    const cam = this.engine.camera;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const v = new THREE.Vector3();
    let html = '';

    for (const p of this.engine.players.values()) {
      if (!p.alive || p.id === lp.id || p.team !== lp.team) continue;
      v.set(p.x, p.y + 2.15, p.z);
      v.project(cam);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) continue;
      html += `
        <div class="ally-plate" style="transform:translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px)">
          ${renderRankBadgeSvg(p.rankIndex, 18)}
          <span>${p.name}</span>
        </div>
      `;
    }
    container.innerHTML = html;
  }

  private drawRadar(): void {
    const ctx = this.radarCtx;
    const size = this.radarCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const scale = 2.3;
    const lp = this.engine.getLocalPlayer();

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(8, 15, 24, 0.84)';
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.fill();

    // Radar concentric rings
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1;
    for (const r of [24, 48, 70]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const toRadar = (wx: number, wz: number): [number, number] => {
      const dx = wx - lp.x;
      const dz = wz - lp.z;
      const cos = Math.cos(lp.yaw);
      const sin = Math.sin(lp.yaw);
      const rx = dx * cos - dz * sin;
      const rz = dx * sin + dz * cos;
      return [cx + rx * scale, cy + rz * scale];
    };

    // Bomb sites A / B + Dropped or Planted C4 beacon!
    if (getModeDef(this.engine.rules.mode).usesBomb && this.engine.currentMap.bombSites) {
      ctx.font = '700 10px Rajdhani';
      ctx.textAlign = 'center';
      for (const s of this.engine.currentMap.bombSites) {
        const [rx, ry] = toRadar(s.x, s.z);
        if (Math.hypot(rx - cx, ry - cy) < cx - 8) {
          ctx.fillStyle = '#fb923c';
          ctx.fillText(s.id, rx, ry + 3);
        }
      }
      const bomb = this.engine.match.bomb;
      if ((bomb.dropped && !bomb.planted) || (bomb.planted && !bomb.exploded)) {
        const bx = bomb.planted ? bomb.x : bomb.dropX;
        const bz = bomb.planted ? bomb.z : bomb.dropZ;
        const [rx, ry] = toRadar(bx, bz);
        if (Math.hypot(rx - cx, ry - cy) < cx - 8) {
          ctx.fillStyle = bomb.planted ? '#ff2e4c' : '#facc15';
          ctx.fillText('C4', rx, ry + 3);
        }
      }
    }

    // Active '?' Mystery Boxes (gold squares!)
    for (const mb of this.engine.mysteryBoxes) {
      if (!mb.active) continue;
      const [rx, ry] = toRadar(mb.x, mb.z);
      if (Math.hypot(rx - cx, ry - cy) < cx - 6) {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(rx - 2.5, ry - 2.5, 5, 5);
      }
    }

    // Players
    for (const p of this.engine.players.values()) {
      if (!p.alive || p.id === lp.id) continue;
      const [rx, ry] = toRadar(p.x, p.z);
      const dist = Math.hypot(rx - cx, ry - cy);
      if (dist > cx - 6) continue;
      ctx.fillStyle = p.team === lp.team ? '#38bdf8' : '#ff3b52';
      ctx.beginPath();
      ctx.arc(rx, ry, p.team === lp.team ? 3.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Local Player center triangle
    ctx.fillStyle = '#38f8a8';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 4);
    ctx.lineTo(cx + 4.5, cy + 4);
    ctx.closePath();
    ctx.fill();
  }

  private renderScoreboard(): void {
    const el = this.root.querySelector('#hud-scoreboard-modal') as HTMLElement;
    const all = this.engine.getAllPlayers();
    const renderTeam = (team: 'alpha' | 'bravo', title: string) => {
      const list = all.filter((p) => p.team === team).sort((a, b) => b.stats.kills - a.stats.kills);
      return `
        <div class="sb-col sb-col-${team}">
          <div class="sb-col-head">${title} — <span>${team === 'alpha' ? this.engine.match.alphaScore : this.engine.match.bravoScore}</span></div>
          <table>
            <thead><tr><th>軍階 / 隊員</th><th>積分</th><th>K</th><th>D</th><th>HS</th><th>墜落</th><th>踩頭</th><th>Ping</th></tr></thead>
            <tbody>
              ${list
                .map((p) => {
                  const pts = p.stats.kills * 100 + p.stats.headshots * 20 + p.stats.stompKills * 30 + p.stats.plants * 50 + p.stats.defuses * 80;
                  return `
                <tr class="${p.alive ? '' : 'dead-row'}">
                  <td class="sb-player-cell">${renderRankBadgeSvg(p.rankIndex, 18)} ${p.name}</td>
                  <td>${pts}</td>
                  <td>${p.stats.kills}</td>
                  <td>${p.stats.deaths}</td>
                  <td>${p.stats.headshots}</td>
                  <td>${p.stats.glassFallKills}</td>
                  <td>${p.stats.stompKills}</td>
                  <td>${p.isBot ? 'AI' : `${p.pingMs}ms`}</td>
                </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    };

    el.innerHTML = `
      <div class="sb-panel">
        <div class="sb-top">
          <span>${getModeDef(this.engine.rules.mode).zhName} · ${this.engine.currentMap.zhName}</span>
          <span>房號：${this.engine.net.roomCode || '單人戰局'}</span>
        </div>
        <div class="sb-grid">
          ${renderTeam('alpha', 'ALPHA 紅隊')}
          ${renderTeam('bravo', 'BRAVO 藍隊')}
        </div>
      </div>
    `;
  }
}
