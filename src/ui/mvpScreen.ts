import * as THREE from 'three';
import { GameEngine } from '../game/gameEngine';
import { PlayerState, Team } from '../types';
import { getCharacterDef } from '../data/characters';
import { getSkinDef } from '../data/skins';
import { getWeaponDef } from '../data/weapons';
import { renderRankBadgeSvg } from '../data/ranks';
import { createTacticalEnvMap } from '../graphics/renderer';
import { buildCharacterRig, setRigWeapon } from '../graphics/characterModels';
import { sfx } from '../audio/sfx';

export class MvpScreenUI {
  private root: HTMLElement;
  private engine: GameEngine;
  private previewRenderer: THREE.WebGLRenderer | null = null;
  private previewRaf = 0;

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
  }

  public show(winner: Team | 'draw', players: PlayerState[]): void {
    this.cleanupPreview();

    // Calculate MVP (highest kills, tie-break by damage + stomp + glass falls)
    const sorted = [...players].sort((a, b) => {
      const scoreA = a.stats.kills * 100 + a.stats.headshots * 25 + a.stats.stompKills * 40 + a.stats.glassFallKills * 30;
      const scoreB = b.stats.kills * 100 + b.stats.headshots * 25 + b.stats.stompKills * 40 + b.stats.glassFallKills * 30;
      return scoreB - scoreA;
    });
    const mvp = sorted[0] ?? this.engine.getLocalPlayer();
    const lp = this.engine.getLocalPlayer();
    const outcome = winner === 'draw' ? 'DRAW' : winner === lp.team ? 'VICTORY' : 'DEFEAT';
    const outcomeZh = winner === 'draw' ? '戰局平手' : winner === lp.team ? '任務凱旋勝利！' : '戰敗 — 重整再戰';
    const mvpWeapon = getWeaponDef(mvp.activeWeapon);
    const mvpSkin = getSkinDef(mvp.activeSkin);
    const mvpChar = getCharacterDef(mvp.character);

    this.root.innerHTML = `
      <div class="mvp-backdrop">
        <div class="mvp-container">
          <div class="mvp-banner mvp-${outcome.toLowerCase()}">
            <div class="mvp-outcome-en">${outcome}</div>
            <div class="mvp-outcome-zh">${outcomeZh}</div>
            <div class="mvp-final-score">
              <span class="t-alpha">ALPHA ${this.engine.match.alphaScore}</span>
              <span class="mvp-vs">:</span>
              <span class="t-bravo">${this.engine.match.bravoScore} BRAVO</span>
            </div>
          </div>

          <div class="mvp-body">
            <div class="mvp-spotlight">
              <div class="mvp-crown">🏆 MATCH MVP</div>
              <div id="mvp-3d-stage" class="mvp-3d-stage"></div>
              <div class="mvp-meta">
                <div class="mvp-player-row">${renderRankBadgeSvg(mvp.rankIndex, 28)} <span>${mvp.name}</span></div>
                <div class="mvp-sub">${mvpChar.zhName}</div>
                <div class="mvp-gun" style="color:${mvpSkin.killfeedColor}">${mvpWeapon.zhName} · [${mvpSkin.zhName}]</div>
                <div class="mvp-kda">${mvp.stats.kills} 殺 / ${mvp.stats.deaths} 死 · 最高連殺 ${mvp.stats.bestStreak}</div>
              </div>
            </div>

            <div class="mvp-stats-panel">
              <h3>全場戰績結算</h3>
              <table class="mvp-table">
                <thead>
                  <tr>
                    <th>隊伍 / 軍階 / 隊員</th>
                    <th>K / D</th>
                    <th>爆頭率</th>
                    <th>玻璃墜落</th>
                    <th>空中踩頭</th>
                    <th>最高連殺</th>
                  </tr>
                </thead>
                <tbody>
                  ${sorted
                    .map((p) => {
                      const hsRate = p.stats.kills > 0 ? Math.round((p.stats.headshots / p.stats.kills) * 100) : 0;
                      return `
                        <tr class="${p.id === mvp.id ? 'mvp-row' : ''}">
                          <td class="sb-player-cell">
                            <span class="team-dot ${p.team}"></span>
                            ${renderRankBadgeSvg(p.rankIndex, 20)}
                            <span>${p.name}</span>
                          </td>
                          <td><b>${p.stats.kills}</b> / ${p.stats.deaths}</td>
                          <td>${hsRate}%</td>
                          <td>${p.stats.glassFallKills}</td>
                          <td>${p.stats.stompKills}</td>
                          <td>${p.stats.bestStreak}</td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>

              <div class="mvp-actions">
                ${this.engine.isHostOrSolo() ? '<button id="mvp-rematch" class="btn-primary">🔥 原班人馬再戰一局</button>' : ''}
                <button id="mvp-lobby" class="btn-secondary">返回戰術大廳</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.classList.remove('hidden');

    const stage = this.root.querySelector('#mvp-3d-stage') as HTMLElement;
    this.mountMvp3D(stage, mvp);

    this.root.querySelector('#mvp-rematch')?.addEventListener('click', () => {
      sfx.playUiClick();
      this.hide();
      this.engine.startMatch();
    });
    this.root.querySelector('#mvp-lobby')?.addEventListener('click', () => {
      sfx.playUiClick();
      this.hide();
      this.engine.returnToLobby();
    });
  }

  private mountMvp3D(container: HTMLElement, mvp: PlayerState): void {
    const w = container.clientWidth || 320;
    const h = container.clientHeight || 340;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    this.previewRenderer = renderer;

    const scene = new THREE.Scene();
    scene.environment = createTacticalEnvMap(renderer);
    const cam = new THREE.PerspectiveCamera(38, w / h, 0.1, 30);
    cam.position.set(0, 1.35, 3.1);
    cam.lookAt(0, 1.0, 0);

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.1));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    key.position.set(2.5, 4, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.6);
    rim.position.set(-3, 2.5, -2);
    scene.add(rim);

    // Pedestal ring
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: 0x1b2636, metalness: 0.85, roughness: 0.25 })
    );
    ped.position.y = -0.07;
    scene.add(ped);
    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.025, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xf5a623 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.01;
    scene.add(glowRing);

    const rig = buildCharacterRig(mvp.character, mvp.team);
    setRigWeapon(rig, mvp.activeWeapon, mvp.activeSkin);
    scene.add(rig.root);

    let ang = 0.35;
    const loop = () => {
      this.previewRaf = requestAnimationFrame(loop);
      ang += 0.01;
      rig.root.rotation.y = ang;
      renderer.render(scene, cam);
    };
    this.previewRaf = requestAnimationFrame(loop);
  }

  public hide(): void {
    this.cleanupPreview();
    this.root.classList.add('hidden');
  }

  private cleanupPreview(): void {
    if (this.previewRaf) {
      cancelAnimationFrame(this.previewRaf);
      this.previewRaf = 0;
    }
    if (this.previewRenderer) {
      this.previewRenderer.dispose();
      this.previewRenderer = null;
    }
  }
}
