import { GameEngine } from '../game/gameEngine';
import { MODE_LIST } from '../modes';
import { MAP_LIST } from '../data/maps';
import { BotDifficulty, GameModeId, MapId } from '../types';
import { saveProgress, saveRules } from '../data/storage';
import { sfx } from '../audio/sfx';

export class AdminPanelUI {
  private root: HTMLElement;
  private engine: GameEngine;
  private visible = false;
  public onClose?: () => void;

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
  }

  public isOpen(): boolean {
    return this.visible;
  }

  public open(): void {
    this.visible = true;
    this.engine.controller.controlsSuspended = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.render();
    this.root.classList.remove('hidden');
  }

  public close(): void {
    this.visible = false;
    this.engine.controller.controlsSuspended = false;
    this.root.classList.add('hidden');
    this.onClose?.();
  }

  public render(): void {
    const r = this.engine.rules;
    const isHost = this.engine.isHostOrSolo();
    const dis = isHost ? '' : 'disabled';

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card admin-card">
          <div class="modal-header">
            <div>
              <h2>房主全權限管理員控制台</h2>
              <p>${isHost ? '即時修改任意物理參數、AI 編制與娛樂規則，立即同步全體連線玩家！' : '目前為隊員身分（僅房主可調整規則）'}</p>
            </div>
            <button id="admin-close" class="btn-icon">✕</button>
          </div>

          <div class="admin-grid">
            <section class="admin-sec">
              <h3>模式與戰場即時控制</h3>
              <label class="field-row">
                <span>遊戲模式</span>
                <select id="adm-mode" ${dis}>
                  ${MODE_LIST.map((m) => `<option value="${m.id}" ${m.id === r.mode ? 'selected' : ''}>${m.zhName}</option>`).join('')}
                </select>
              </label>
              <label class="field-row">
                <span>戰場地圖</span>
                <select id="adm-map" ${dis}>
                  ${MAP_LIST.map((m) => `<option value="${m.id}" ${m.id === r.map ? 'selected' : ''}>${m.zhName}</option>`).join('')}
                </select>
              </label>
              <label class="field-row">
                <span>回合勝場目標（原廠 5~10 勝）</span>
                <select id="adm-round-target" ${dis}>
                  ${[5, 6, 7, 8, 9, 10].map((v) => `<option value="${v}" ${v === r.roundWinTarget ? 'selected' : ''}>先搶 ${v} 勝</option>`).join('')}
                </select>
              </label>
              <label class="field-row">
                <span>死鬥／狙擊目標擊殺</span>
                <select id="adm-tdm-target" ${dis}>
                  ${[20, 30, 40, 50].map((v) => `<option value="${v}" ${v === r.tdmKillTarget ? 'selected' : ''}>${v} 殺 (${v * 100} 分)</option>`).join('')}
                </select>
              </label>
              <label class="slider-row">
                <span>每回合限時（原廠 150 秒 = 2:30）：<b>${r.roundDurationSec} 秒</b></span>
                <input type="range" id="adm-round-dur" min="60" max="180" step="10" value="${r.roundDurationSec}" ${dis} />
              </label>

              <div class="admin-btn-row">
                <button id="adm-restart" class="btn-secondary" ${dis}>🔄 重開本回合</button>
                <button id="adm-swap" class="btn-secondary" ${dis}>⇄ 紅藍換隊</button>
                <button id="adm-balance" class="btn-secondary" ${dis}>⚖ 自動平衡</button>
              </div>
            </section>

            <section class="admin-sec">
              <h3>AI Bot 編制與戰術難度</h3>
              <label class="slider-row">
                <span>Alpha 紅隊 AI 數量：<b>${r.alphaBots}</b></span>
                <input type="range" id="adm-alpha-bots" min="0" max="5" step="1" value="${r.alphaBots}" ${dis} />
              </label>
              <label class="slider-row">
                <span>Bravo 藍隊 AI 數量：<b>${r.bravoBots}</b></span>
                <input type="range" id="adm-bravo-bots" min="0" max="5" step="1" value="${r.bravoBots}" ${dis} />
              </label>
              <label class="field-row">
                <span>AI 戰術難度</span>
                <select id="adm-bot-diff" ${dis}>
                  <option value="recruit" ${r.botDifficulty === 'recruit' ? 'selected' : ''}>新兵 (Recruit)</option>
                  <option value="veteran" ${r.botDifficulty === 'veteran' ? 'selected' : ''}>老兵 (Veteran)</option>
                  <option value="elite" ${r.botDifficulty === 'elite' ? 'selected' : ''}>特種菁英 (Elite)</option>
                </select>
              </label>
              <div class="admin-btn-row">
                <button id="adm-preset-1v1" class="btn-secondary" ${dis}>1v1 純兄弟單挑</button>
                <button id="adm-preset-coop" class="btn-secondary" ${dis}>雙人打 5 AI</button>
              </div>
            </section>

            <section class="admin-sec">
              <h3>物理引擎與玻璃耐度微調</h3>
              <label class="slider-row">
                <span>移動速度倍率：<b>${r.moveSpeedMult.toFixed(2)}x</b></span>
                <input type="range" id="adm-speed" min="0.5" max="2.0" step="0.05" value="${r.moveSpeedMult}" ${dis} />
              </label>
              <label class="slider-row">
                <span>重力倍率（低重力月球跳！）：<b>${r.gravityMult.toFixed(2)}x</b></span>
                <input type="range" id="adm-gravity" min="0.25" max="2.0" step="0.05" value="${r.gravityMult}" ${dis} />
              </label>
              <label class="slider-row">
                <span>玩家血量上限：<b>${r.maxHp} HP</b></span>
                <input type="range" id="adm-hp" min="50" max="300" step="10" value="${r.maxHp}" ${dis} />
              </label>
              <label class="slider-row">
                <span>玻璃方塊耐久度：<b>${r.glassHp} HP</b></span>
                <input type="range" id="adm-glass-hp" min="10" max="150" step="10" value="${r.glassHp}" ${dis} />
              </label>
              <label class="slider-row">
                <span>問號箱刷新速度：<b>${r.mysteryBoxIntervalSec} 秒</b></span>
                <input type="range" id="adm-mb-int" min="4" max="25" step="1" value="${r.mysteryBoxIntervalSec}" ${dis} />
              </label>
            </section>

            <section class="admin-sec">
              <h3>原廠硬派／娛樂規則與 100% 免費全解鎖</h3>
              <label class="toggle-row">
                <input type="checkbox" id="adm-hardcore" ${r.hardcoreMode ? 'checked' : ''} ${dis} />
                <span>SF2 原廠 Hardcore 硬派模式（隱藏準心＋一槍斃命）</span>
              </label>
              <label class="toggle-row">
                <input type="checkbox" id="adm-blast-half" ${r.blastHalftimeSwap ? 'checked' : ''} ${dis} />
                <span>爆破模式半場自動攻守互換</span>
              </label>
              <label class="toggle-row">
                <input type="checkbox" id="adm-hs-only" ${r.headshotOnly ? 'checked' : ''} ${dis} />
                <span>爆頭限定模式（僅爆頭造成傷害）</span>
              </label>
              <label class="toggle-row">
                <input type="checkbox" id="adm-inf-nade" ${r.infiniteGrenades ? 'checked' : ''} ${dis} />
                <span>無限 M67 手榴彈狂炸</span>
              </label>
              <label class="toggle-row">
                <input type="checkbox" id="adm-inf-ammo" ${r.infiniteAmmo ? 'checked' : ''} ${dis} />
                <span>無限子彈免耗備彈</span>
              </label>
              <label class="toggle-row">
                <input type="checkbox" id="adm-glass-all" ${r.glassAllowAllWeapons ? 'checked' : ''} ${dis} />
                <span>玻璃模式解禁全部主武器（M4/AK/狙擊）</span>
              </label>
              <button id="adm-unlock-all" class="btn-gold full-w">👑 一鍵免費全解鎖所有點數槍／角色／軍階</button>
            </section>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#admin-close')?.addEventListener('click', () => this.close());

    if (!isHost) return;

    const apply = (patch: Partial<typeof r>) => {
      this.engine.applyHostRules(patch);
      saveRules(this.engine.rules);
      sfx.playUiClick();
      this.render();
    };

    this.root.querySelector('#adm-mode')?.addEventListener('change', (e) => {
      apply({ mode: (e.target as HTMLSelectElement).value as GameModeId });
    });
    this.root.querySelector('#adm-map')?.addEventListener('change', (e) => {
      apply({ map: (e.target as HTMLSelectElement).value as MapId });
    });
    this.root.querySelector('#adm-round-target')?.addEventListener('change', (e) => {
      apply({ roundWinTarget: Number((e.target as HTMLSelectElement).value) });
    });
    this.root.querySelector('#adm-tdm-target')?.addEventListener('change', (e) => {
      apply({ tdmKillTarget: Number((e.target as HTMLSelectElement).value) });
    });
    this.root.querySelector('#adm-round-dur')?.addEventListener('input', (e) => {
      apply({ roundDurationSec: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#adm-hardcore')?.addEventListener('change', (e) => {
      apply({ hardcoreMode: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#adm-blast-half')?.addEventListener('change', (e) => {
      apply({ blastHalftimeSwap: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#adm-alpha-bots')?.addEventListener('input', (e) => {
      apply({ alphaBots: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#adm-bravo-bots')?.addEventListener('input', (e) => {
      apply({ bravoBots: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#adm-bot-diff')?.addEventListener('change', (e) => {
      apply({ botDifficulty: (e.target as HTMLSelectElement).value as BotDifficulty });
    });
    this.root.querySelector('#adm-speed')?.addEventListener('input', (e) => {
      apply({ moveSpeedMult: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#adm-gravity')?.addEventListener('input', (e) => {
      apply({ gravityMult: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#adm-hp')?.addEventListener('input', (e) => {
      apply({ maxHp: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#adm-glass-hp')?.addEventListener('input', (e) => {
      apply({ glassHp: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#adm-mb-int')?.addEventListener('input', (e) => {
      apply({ mysteryBoxIntervalSec: Number((e.target as HTMLInputElement).value) });
    });
    this.root.querySelector('#adm-hs-only')?.addEventListener('change', (e) => {
      apply({ headshotOnly: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#adm-inf-nade')?.addEventListener('change', (e) => {
      apply({ infiniteGrenades: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#adm-inf-ammo')?.addEventListener('change', (e) => {
      apply({ infiniteAmmo: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#adm-glass-all')?.addEventListener('change', (e) => {
      apply({ glassAllowAllWeapons: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#adm-restart')?.addEventListener('click', () => {
      this.engine.restartRound();
      this.close();
    });
    this.root.querySelector('#adm-swap')?.addEventListener('click', () => {
      this.engine.swapAllTeams();
      this.render();
    });
    this.root.querySelector('#adm-balance')?.addEventListener('click', () => {
      this.engine.autoBalanceTeams();
      this.render();
    });
    this.root.querySelector('#adm-preset-1v1')?.addEventListener('click', () => {
      apply({ alphaBots: 0, bravoBots: 0 });
    });
    this.root.querySelector('#adm-preset-coop')?.addEventListener('click', () => {
      apply({ alphaBots: 0, bravoBots: 5 });
    });
    this.root.querySelector('#adm-unlock-all')?.addEventListener('click', () => {
      this.engine.progress.fullUnlockEnabled = true;
      saveProgress(this.engine.progress);
      apply({ fullUnlock: true });
      this.engine.onToast?.('👑 已開啟 100% 全權限免費解鎖！全部點數槍、角色與軍階任君選用！', 'gold');
    });
  }
}
