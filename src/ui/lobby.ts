import { GameEngine } from '../game/gameEngine';
import { MODE_LIST, getModeDef } from '../modes';
import { MAP_LIST, getMapDef } from '../data/maps';
import { getWeaponDef } from '../data/weapons';
import { getSkinDef } from '../data/skins';
import { getCharacterDef } from '../data/characters';
import { renderRankBadgeSvg, getRankByIndex } from '../data/ranks';
import { saveRules, saveSettings } from '../data/storage';
import { GameModeId, MapId, Team } from '../types';
import { sfx } from '../audio/sfx';
import { bgm } from '../audio/bgm';
import { audioEngine } from '../audio/audioEngine';

export class LobbyUI {
  private root: HTMLElement;
  private engine: GameEngine;
  private joinCodeDraft = '';

  public onOpenArmory?: (tab?: 'weapons' | 'characters' | 'ranks' | 'gacha') => void;
  public onOpenAdmin?: () => void;
  public onOpenSettings?: () => void;
  public onStartGame?: () => void;

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
    // Detect ?room=SF2-XXXX invite link parameter!
    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) {
      this.joinCodeDraft = urlRoom.toUpperCase();
    }
  }

  public show(): void {
    this.root.classList.remove('hidden');
    this.render();
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public render(): void {
    if (this.root.classList.contains('hidden')) return;

    const eng = this.engine;
    const lp = eng.getLocalPlayer();
    const isHost = eng.isHostOrSolo();
    const curMode = getModeDef(eng.rules.mode);
    const curMap = getMapDef(eng.rules.map);
    const all = eng.getAllPlayers();
    const alpha = all.filter((p) => p.team === 'alpha');
    const bravo = all.filter((p) => p.team === 'bravo');
    const rank = getRankByIndex(lp.rankIndex);

    this.root.innerHTML = `
      <div class="lobby-shell">
        <header class="lobby-header">
          <div class="logo-block">
            <div class="logo-badge">SF2</div>
            <div>
              <h1>SF2 REBORN <span class="logo-sub">特種部隊 2 致敬 3D 戰術連線版</span></h1>
              <div class="logo-tags">
                <span>100% 免費全解鎖</span>
                <span>WebRTC 跨網直連</span>
                <span>原創程序化 BGM＆音效</span>
              </div>
            </div>
          </div>

          <div class="header-profile">
            <div class="profile-chip">
              ${renderRankBadgeSvg(lp.rankIndex, 30)}
              <div class="profile-fields">
                <span class="rank-caption" style="color:${rank.tierColor}">${rank.zhName}</span>
                <input id="lob-name-input" type="text" maxlength="16" value="${lp.name}" title="修改作戰代號" />
              </div>
            </div>
            <button id="lob-btn-armory" class="btn-gold">🔫 軍火庫＆轉蛋機</button>
            <button id="lob-btn-admin" class="btn-secondary">🎛 房主全權限</button>
            <button id="lob-btn-settings" class="btn-secondary">⚙ 設定</button>
            <button id="lob-btn-bgm" class="btn-icon" title="切換 BGM 靜音">
              ${eng.settings.bgmMuted ? '🔇' : '🎵'}
            </button>
          </div>
        </header>

        <main class="lobby-main">
          <!-- LEFT COLUMN: MODES, MAPS & PRESETS -->
          <section class="panel lobby-left">
            <div class="panel-title">作戰模式選擇 ${isHost ? '' : '<small>(由房主切換)</small>'}</div>
            <div class="mode-list">
              ${MODE_LIST.map(
                (m) => `
                <button class="mode-card ${m.id === eng.rules.mode ? 'active' : ''}" data-mode="${m.id}" ${isHost ? '' : 'disabled'}>
                  <div class="mc-top">
                    <span class="mc-tag">${m.shortTag}</span>
                    <strong>${m.zhName}</strong>
                  </div>
                  <div class="mc-desc">${m.description}</div>
                </button>
              `
              ).join('')}
            </div>

            <div class="panel-title mt-12">戰場地圖</div>
            <div class="map-grid">
              ${MAP_LIST.map(
                (mp) => `
                <button class="map-pill ${mp.id === eng.rules.map ? 'active' : ''}" data-map="${mp.id}" ${isHost ? '' : 'disabled'}>
                  <b>${mp.zhName}</b>
                  <small>${mp.name}</small>
                </button>
              `
              ).join('')}
            </div>

            <div class="panel-title mt-12">快速編制（最高 5v5）</div>
            <div class="preset-row">
              <button class="btn-mini" data-preset="solo" ${isHost ? '' : 'disabled'}>單人打 Bot (3v3)</button>
              <button class="btn-mini" data-preset="1v1" ${isHost ? '' : 'disabled'}>1v1 兄弟單挑</button>
              <button class="btn-mini" data-preset="coop" ${isHost ? '' : 'disabled'}>雙人同隊打 AI</button>
              <button class="btn-mini" data-preset="5v5" ${isHost ? '' : 'disabled'}>5v5 滿編混戰</button>
            </div>
          </section>

          <!-- CENTER COLUMN: TEAM ROSTER & START -->
          <section class="panel lobby-center">
            <div class="match-hero">
              <div>
                <div class="mh-mode">${curMode.zhName} · ${curMap.zhName}</div>
                <div class="mh-sub">${curMap.subtitle}</div>
              </div>
              <div class="mh-rules-chips">
                <span>玻璃HP ${eng.rules.glassHp}</span>
                <span>重力 ${eng.rules.gravityMult.toFixed(1)}x</span>
                <span>AI ${eng.rules.alphaBots}v${eng.rules.bravoBots}</span>
              </div>
            </div>

            <div class="roster-grid">
              <div class="roster-col roster-alpha">
                <div class="roster-head">
                  <span>ALPHA 紅隊 (${alpha.length}/5)</span>
                  ${lp.team !== 'alpha' ? '<button id="lob-join-alpha" class="btn-mini">加入紅隊</button>' : '<span class="you-tag">你的隊伍</span>'}
                </div>
                <div class="roster-list">
                  ${alpha.map((p) => this.renderRosterRow(p, lp.id)).join('')}
                </div>
              </div>

              <div class="roster-col roster-bravo">
                <div class="roster-head">
                  <span>BRAVO 藍隊 (${bravo.length}/5)</span>
                  ${lp.team !== 'bravo' ? '<button id="lob-join-bravo" class="btn-mini">加入藍隊</button>' : '<span class="you-tag">你的隊伍</span>'}
                </div>
                <div class="roster-list">
                  ${bravo.map((p) => this.renderRosterRow(p, lp.id)).join('')}
                </div>
              </div>
            </div>

            <div class="start-bar">
              ${
                isHost
                  ? `<button id="lob-start-btn" class="btn-launch">⚔ 開始作戰 · MISSION START</button>`
                  : `<div class="waiting-host">已連線至房主（${eng.net.roomCode}），等待房主點擊開始戰鬥...</div>`
              }
            </div>
          </section>

          <!-- RIGHT COLUMN: CROSS-NETWORK P2P ROOM & CHAT -->
          <section class="panel lobby-right">
            <div class="panel-title">異地跨網路多人連線 (WebRTC)</div>
            <div class="net-status-bar ${eng.net.transport}">
              <span class="dot"></span>
              <span>${eng.net.statusText}</span>
              ${eng.net.role !== 'solo' ? `<b class="ping-pill">${eng.net.pingMs} ms</b>` : ''}
            </div>

            ${
              eng.net.role === 'host'
                ? `
              <div class="room-code-box">
                <div class="rc-label">房間代碼（傳給異地兄弟即可直連）</div>
                <div class="rc-code">${eng.net.roomCode}</div>
                <div class="rc-actions">
                  <button id="lob-copy-link" class="btn-gold full-w">📋 一鍵複製邀請連結 (?room=${eng.net.roomCode})</button>
                  <button id="lob-disconnect" class="btn-danger full-w">關閉房間回到單機</button>
                </div>
              </div>
            `
                : eng.net.role === 'client'
                ? `
              <div class="room-code-box">
                <div class="rc-label">目前所在房間</div>
                <div class="rc-code">${eng.net.roomCode}</div>
                <button id="lob-disconnect" class="btn-danger full-w">離開多人房間</button>
              </div>
            `
                : `
              <div class="net-actions">
                <button id="lob-host-btn" class="btn-primary full-w">📡 建立多人房間（自動產生房號）</button>
                <div class="join-divider"><span>或加入兄弟的房間</span></div>
                <div class="join-row">
                  <input id="lob-join-input" type="text" placeholder="輸入房號如 SF2-8842" value="${this.joinCodeDraft}" maxlength="12" />
                  <button id="lob-join-btn" class="btn-gold">加入</button>
                </div>
              </div>
            `
            }

            <div class="panel-title mt-12">目前出戰裝備預覽</div>
            <div class="mini-loadout">
              <div><b>角色：</b>${getCharacterDef(lp.character).zhName}</div>
              <div><b>主武：</b>${getWeaponDef(lp.loadout.primary).zhName} <span style="color:${getSkinDef(lp.loadout.weaponSkins[lp.loadout.primary] ?? lp.loadout.defaultSkin).killfeedColor}">[${getSkinDef(lp.loadout.weaponSkins[lp.loadout.primary] ?? lp.loadout.defaultSkin).zhName}]</span></div>
              <div><b>副武／近戰：</b>${getWeaponDef(lp.loadout.secondary).name} / ${getWeaponDef(lp.loadout.melee).zhName}</div>
              <button id="lob-open-gacha" class="btn-mini full-w mt-6">🎰 前往彩球轉蛋機＆3D 軍火庫</button>
            </div>

            <div class="panel-title mt-12">大廳戰術頻道</div>
            <div class="lobby-chat-box">
              <div class="lobby-chat-log" id="lob-chat-log">
                ${eng.chatMessages
                  .slice(-8)
                  .map(
                    (m) =>
                      `<div class="chat-line ${m.isSystem ? 'chat-sys' : ''}"><b>${m.senderName}:</b> ${m.text}</div>`
                  )
                  .join('')}
              </div>
              <form id="lob-chat-form" class="lobby-chat-form">
                <input id="lob-chat-input" type="text" maxlength="80" placeholder="發送訊息給隊友..." />
                <button type="submit" class="btn-mini">送出</button>
              </form>
            </div>
          </section>
        </main>
      </div>
    `;

    this.bindEvents();
  }

  private renderRosterRow(p: ReturnType<GameEngine['getAllPlayers']>[number], localId: string): string {
    const ch = getCharacterDef(p.character);
    const w = getWeaponDef(p.activeWeapon);
    const sk = getSkinDef(p.activeSkin);
    return `
      <div class="roster-row ${p.id === localId ? 'is-me' : ''}">
        <div class="rr-left">
          ${renderRankBadgeSvg(p.rankIndex, 24)}
          <div>
            <div class="rr-name">${p.name} ${p.isHost ? '<span class="host-tag">HOST</span>' : ''}</div>
            <div class="rr-meta">${ch.zhName} · <span style="color:${sk.killfeedColor}">${w.name} [${sk.zhName}]</span></div>
          </div>
        </div>
        <span class="rr-ping">${p.isBot ? 'AI' : `${p.pingMs}ms`}</span>
      </div>
    `;
  }

  private bindEvents(): void {
    const eng = this.engine;

    const nameInput = this.root.querySelector('#lob-name-input') as HTMLInputElement | null;
    nameInput?.addEventListener('change', () => {
      const val = nameInput.value.trim() || '特勤隊員';
      const next = { ...eng.settings, playerName: val };
      saveSettings(next);
      eng.updateLocalProfile(next, undefined, true);
    });

    this.root.querySelector('#lob-btn-armory')?.addEventListener('click', () => {
      audioEngine.unlock();
      sfx.playUiClick();
      this.onOpenArmory?.('weapons');
    });
    this.root.querySelector('#lob-open-gacha')?.addEventListener('click', () => {
      audioEngine.unlock();
      sfx.playUiClick();
      this.onOpenArmory?.('gacha');
    });
    this.root.querySelector('#lob-btn-admin')?.addEventListener('click', () => {
      audioEngine.unlock();
      sfx.playUiClick();
      this.onOpenAdmin?.();
    });
    this.root.querySelector('#lob-btn-settings')?.addEventListener('click', () => {
      audioEngine.unlock();
      sfx.playUiClick();
      this.onOpenSettings?.();
    });
    this.root.querySelector('#lob-btn-bgm')?.addEventListener('click', () => {
      audioEngine.unlock();
      const next = { ...eng.settings, bgmMuted: !eng.settings.bgmMuted };
      saveSettings(next);
      eng.updateLocalProfile(next, undefined, true);
      if (!next.bgmMuted && bgm.getTrack() === 'none') bgm.setTrack('lobby');
      this.render();
    });

    this.root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audioEngine.unlock();
        sfx.playUiClick();
        const mode = (btn as HTMLElement).dataset.mode as GameModeId;
        eng.applyHostRules({ mode });
        saveRules(eng.rules);
        this.render();
      });
    });

    this.root.querySelectorAll('[data-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audioEngine.unlock();
        sfx.playUiClick();
        const map = (btn as HTMLElement).dataset.map as MapId;
        eng.applyHostRules({ map });
        saveRules(eng.rules);
        this.render();
      });
    });

    this.root.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.playUiClick();
        const preset = (btn as HTMLElement).dataset.preset;
        if (preset === 'solo') eng.applyHostRules({ alphaBots: 2, bravoBots: 3 });
        else if (preset === '1v1') eng.applyHostRules({ alphaBots: 0, bravoBots: 0 });
        else if (preset === 'coop') eng.applyHostRules({ alphaBots: 0, bravoBots: 5 });
        else if (preset === '5v5') eng.applyHostRules({ alphaBots: 4, bravoBots: 5 });
        saveRules(eng.rules);
        this.render();
      });
    });

    this.root.querySelector('#lob-join-alpha')?.addEventListener('click', () => {
      sfx.playUiClick();
      eng.setLocalTeam('alpha' as Team);
      this.render();
    });
    this.root.querySelector('#lob-join-bravo')?.addEventListener('click', () => {
      sfx.playUiClick();
      eng.setLocalTeam('bravo' as Team);
      this.render();
    });

    this.root.querySelector('#lob-start-btn')?.addEventListener('click', () => {
      audioEngine.unlock();
      sfx.playUiClick();
      this.onStartGame?.();
    });

    this.root.querySelector('#lob-host-btn')?.addEventListener('click', async () => {
      audioEngine.unlock();
      sfx.playUiClick();
      const btn = this.root.querySelector('#lob-host-btn') as HTMLButtonElement;
      if (btn) btn.disabled = true;
      await eng.hostMultiplayerRoom();
      this.render();
    });

    const joinInput = this.root.querySelector('#lob-join-input') as HTMLInputElement | null;
    joinInput?.addEventListener('input', () => {
      this.joinCodeDraft = joinInput.value.toUpperCase();
    });

    this.root.querySelector('#lob-join-btn')?.addEventListener('click', async () => {
      audioEngine.unlock();
      sfx.playUiClick();
      const code = (joinInput?.value || this.joinCodeDraft).trim();
      if (!code) {
        eng.onToast?.('請輸入 6 碼房間代碼（如 SF2-8842）', 'danger');
        return;
      }
      const btn = this.root.querySelector('#lob-join-btn') as HTMLButtonElement;
      if (btn) btn.disabled = true;
      const ok = await eng.joinMultiplayerRoom(code);
      if (!ok) {
        eng.onToast?.(`無法加入房間 ${code}，請確認房號與房主狀態！`, 'danger');
      }
      this.render();
    });

    this.root.querySelector('#lob-copy-link')?.addEventListener('click', async () => {
      const url = eng.net.getInviteUrl();
      try {
        await navigator.clipboard.writeText(url);
        eng.onToast?.(`邀請連結已複製！(${eng.net.roomCode}) 傳給哥哥直接開打！`, 'gold');
      } catch {
        eng.onToast?.(`房間連結：${url}`, 'info');
      }
      sfx.playUiClick();
    });

    this.root.querySelector('#lob-disconnect')?.addEventListener('click', () => {
      sfx.playUiClick();
      eng.net.disconnect();
      eng.getLocalPlayer().isHost = true;
      eng.syncBotsToRules();
      this.render();
    });

    const chatForm = this.root.querySelector('#lob-chat-form') as HTMLFormElement | null;
    const chatInput = this.root.querySelector('#lob-chat-input') as HTMLInputElement | null;
    chatForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (chatInput && chatInput.value.trim()) {
        eng.sendChat(chatInput.value.trim(), false);
        chatInput.value = '';
      }
    });
  }
}
