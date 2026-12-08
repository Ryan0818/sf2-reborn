import { GameEngine } from '../game/gameEngine';
import { saveSettings } from '../data/storage';
import { PlayerSettings } from '../types';
import { sfx } from '../audio/sfx';

export class SettingsModalUI {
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

  private render(): void {
    const s = this.engine.settings;
    const inMatch = this.engine.match.phase !== 'lobby';

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card settings-card">
          <div class="modal-header">
            <div>
              <h2>系統與手感設定</h2>
              <p>滑鼠靈敏度、狙擊開鏡倍率、視野 FOV、準心外觀與獨立 BGM / SFX 音控</p>
            </div>
            <button id="set-close" class="btn-icon">✕</button>
          </div>

          <div class="settings-grid">
            <label class="slider-row">
              <span>一般滑鼠靈敏度：<b>${s.sensitivity.toFixed(2)}</b></span>
              <input type="range" id="set-sens" min="0.2" max="3.0" step="0.05" value="${s.sensitivity}" />
            </label>
            <label class="slider-row">
              <span>狙擊開鏡靈敏度倍率：<b>${s.scopeSensitivity.toFixed(2)}</b></span>
              <input type="range" id="set-scope-sens" min="0.2" max="1.6" step="0.05" value="${s.scopeSensitivity}" />
            </label>
            <label class="slider-row">
              <span>第一人稱視野 (FOV)：<b>${s.fov}°</b></span>
              <input type="range" id="set-fov" min="70" max="105" step="1" value="${s.fov}" />
            </label>

            <div class="field-row">
              <span>準心樣式</span>
              <select id="set-ch-style">
                <option value="tactical" ${s.crosshairStyle === 'tactical' ? 'selected' : ''}>戰術十字（推薦）</option>
                <option value="classic" ${s.crosshairStyle === 'classic' ? 'selected' : ''}>經典 SF2</option>
                <option value="dynamic" ${s.crosshairStyle === 'dynamic' ? 'selected' : ''}>動態擴散</option>
                <option value="dot" ${s.crosshairStyle === 'dot' ? 'selected' : ''}>極簡紅點</option>
              </select>
            </div>

            <div class="field-row">
              <span>準心顏色</span>
              <div class="color-swatches">
                ${['#38f8a8', '#00e5ff', '#facc15', '#ff3b52', '#ffffff'].map(
                  (c) => `<button type="button" class="swatch ${s.crosshairColor === c ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`
                ).join('')}
              </div>
            </div>

            <hr class="sep-line" />

            <label class="slider-row">
              <span>BGM 動態配樂音量：<b>${Math.round(s.bgmVolume * 100)}%</b></span>
              <input type="range" id="set-bgm-vol" min="0" max="1" step="0.02" value="${s.bgmVolume}" />
            </label>
            <label class="toggle-row">
              <input type="checkbox" id="set-bgm-mute" ${s.bgmMuted ? 'checked' : ''} />
              <span>靜音背景音樂 (BGM)</span>
            </label>

            <label class="slider-row">
              <span>槍聲與戰術音效音量：<b>${Math.round(s.sfxVolume * 100)}%</b></span>
              <input type="range" id="set-sfx-vol" min="0" max="1" step="0.02" value="${s.sfxVolume}" />
            </label>
            <label class="toggle-row">
              <input type="checkbox" id="set-sfx-mute" ${s.sfxMuted ? 'checked' : ''} />
              <span>靜音全部音效 (SFX)</span>
            </label>

            <label class="toggle-row">
              <input type="checkbox" id="set-voice" ${s.voiceAnnouncer ? 'checked' : ''} />
              <span>啟用英文戰術無線電語音播報（First Blood / Headshot 等）</span>
            </label>
            <label class="toggle-row">
              <input type="checkbox" id="set-fps" ${s.showFps ? 'checked' : ''} />
              <span>於左上角顯示即時 FPS</span>
            </label>
          </div>

          <div class="modal-footer">
            ${inMatch ? '<button id="set-lobby" class="btn-danger">離開戰局返回大廳</button>' : ''}
            <button id="set-done" class="btn-primary">儲存並返回</button>
          </div>
        </div>
      </div>
    `;

    const patch = (p: Partial<PlayerSettings>) => {
      const next = { ...this.engine.settings, ...p };
      this.engine.updateLocalProfile(next, undefined, true);
      saveSettings(next);
    };

    this.root.querySelector('#set-close')?.addEventListener('click', () => this.close());
    this.root.querySelector('#set-done')?.addEventListener('click', () => {
      sfx.playUiClick();
      this.close();
    });
    this.root.querySelector('#set-lobby')?.addEventListener('click', () => {
      this.close();
      this.engine.returnToLobby();
    });

    this.root.querySelector('#set-sens')?.addEventListener('input', (e) => {
      patch({ sensitivity: Number((e.target as HTMLInputElement).value) });
      this.render();
    });
    this.root.querySelector('#set-scope-sens')?.addEventListener('input', (e) => {
      patch({ scopeSensitivity: Number((e.target as HTMLInputElement).value) });
      this.render();
    });
    this.root.querySelector('#set-fov')?.addEventListener('input', (e) => {
      patch({ fov: Number((e.target as HTMLInputElement).value) });
      this.render();
    });
    this.root.querySelector('#set-ch-style')?.addEventListener('change', (e) => {
      patch({ crosshairStyle: (e.target as HTMLSelectElement).value as PlayerSettings['crosshairStyle'] });
    });
    this.root.querySelectorAll('.swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        patch({ crosshairColor: (btn as HTMLElement).dataset.color || '#38f8a8' });
        this.render();
      });
    });
    this.root.querySelector('#set-bgm-vol')?.addEventListener('input', (e) => {
      patch({ bgmVolume: Number((e.target as HTMLInputElement).value) });
      this.render();
    });
    this.root.querySelector('#set-bgm-mute')?.addEventListener('change', (e) => {
      patch({ bgmMuted: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#set-sfx-vol')?.addEventListener('input', (e) => {
      patch({ sfxVolume: Number((e.target as HTMLInputElement).value) });
      this.render();
    });
    this.root.querySelector('#set-sfx-mute')?.addEventListener('change', (e) => {
      patch({ sfxMuted: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#set-voice')?.addEventListener('change', (e) => {
      patch({ voiceAnnouncer: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('#set-fps')?.addEventListener('change', (e) => {
      patch({ showFps: (e.target as HTMLInputElement).checked });
    });
  }
}
