import './style.css';
import { loadLoadout, loadProgress, loadRules, loadSettings } from './data/storage';
import { GameEngine } from './game/gameEngine';
import { LobbyUI } from './ui/lobby';
import { HudUI } from './ui/hud';
import { ArmoryUI } from './ui/armory';
import { AdminPanelUI } from './ui/adminPanel';
import { SettingsModalUI } from './ui/settingsModal';
import { MvpScreenUI } from './ui/mvpScreen';
import { audioEngine } from './audio/audioEngine';
import { bgm } from './audio/bgm';

function showToast(text: string, tone: 'info' | 'gold' | 'danger' = 'info'): void {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast-item toast-${tone}`;
  el.textContent = text;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, 3400);
}

function bootstrap(): void {
  const canvasContainer = document.getElementById('game-canvas-container')!;
  const lobbyRoot = document.getElementById('lobby-root')!;
  const hudRoot = document.getElementById('hud-root')!;
  const armoryRoot = document.getElementById('armory-root')!;
  const adminRoot = document.getElementById('admin-root')!;
  const settingsRoot = document.getElementById('settings-root')!;
  const mvpRoot = document.getElementById('mvp-root')!;

  const rules = loadRules();
  const settings = loadSettings();
  const loadout = loadLoadout();
  const progress = loadProgress();

  const engine = new GameEngine(canvasContainer, rules, settings, loadout, progress);

  const lobby = new LobbyUI(lobbyRoot, engine);
  const hud = new HudUI(hudRoot, engine);
  const armory = new ArmoryUI(armoryRoot, engine);
  const admin = new AdminPanelUI(adminRoot, engine);
  const settingsModal = new SettingsModalUI(settingsRoot, engine);
  const mvp = new MvpScreenUI(mvpRoot, engine);

  const requestGamePointerLock = () => {
    audioEngine.unlock();
    try {
      engine.renderer.domElement.requestPointerLock();
    } catch {
      // ignore pointer lock restrictions in automated browsers
    }
  };

  const anyModalOpen = (): boolean =>
    armory.isOpen() || admin.isOpen() || settingsModal.isOpen();

  // First click anywhere unlocks Web Audio and launches iconic 128 BPM Lobby BGM!
  const unlockOnce = () => {
    audioEngine.unlock();
    if (engine.match.phase === 'lobby' && bgm.getTrack() === 'none') {
      bgm.setTrack('lobby');
    }
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce);
  window.addEventListener('keydown', unlockOnce);

  // Wire Engine callbacks
  engine.onToast = (msg, tone) => showToast(msg, tone);

  engine.onLobbyUpdate = () => {
    if (engine.match.phase === 'lobby') {
      hud.hide();
      mvp.hide();
      lobby.show();
    } else if (engine.match.phase === 'match_end') {
      hud.hide();
      lobby.hide();
    } else {
      lobby.hide();
      mvp.hide();
      hud.show();
    }
  };

  engine.onChatUpdate = () => {
    if (engine.match.phase === 'lobby') {
      lobby.render();
    }
  };

  engine.onHudUpdate = () => {
    hud.update(anyModalOpen());
  };

  engine.onMatchEnd = (winner, players) => {
    hud.hide();
    lobby.hide();
    armory.close();
    admin.close();
    settingsModal.close();
    mvp.show(winner, players);
  };

  engine.net.onStatusChange = () => {
    if (engine.match.phase === 'lobby') lobby.render();
  };

  // Wire Lobby triggers
  lobby.onOpenArmory = (tab) => armory.open(tab ?? 'weapons', false);
  lobby.onOpenAdmin = () => admin.open();
  lobby.onOpenSettings = () => settingsModal.open();
  lobby.onStartGame = () => {
    engine.startMatch();
    lobby.hide();
    hud.show();
    requestGamePointerLock();
  };

  // Wire HUD Resume Overlay triggers
  hud.bindResumeButtons({
    onResume: () => requestGamePointerLock(),
    onAdmin: () => admin.open(),
    onSettings: () => settingsModal.open(),
    onBackLobby: () => {
      engine.returnToLobby();
      hud.hide();
      lobby.show();
    },
  });

  // Wire LocalPlayerController keyboard overlays
  engine.controller.onRadioMenuChange = (menu) => hud.showRadioMenu(menu);
  engine.controller.onToggleOverlay = (which) => {
    if (engine.match.phase === 'lobby' || engine.match.phase === 'match_end') return;
    if (which === 'scoreboard_on') hud.setScoreboardVisible(true);
    else if (which === 'scoreboard_off') hud.setScoreboardVisible(false);
    else if (which === 'loadout') {
      if (armory.isOpen()) armory.close();
      else armory.open('weapons', true);
    } else if (which === 'admin') {
      if (admin.isOpen()) admin.close();
      else admin.open();
    } else if (which === 'settings') {
      if (settingsModal.isOpen()) settingsModal.close();
      else settingsModal.open();
    } else if (which === 'chat') {
      if (!hud.isChatOpen()) hud.openChat();
    }
  };

  // Global Escape handler for opening Settings / closing modals cleanly
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape') return;
    if (armory.isOpen()) {
      armory.close();
      return;
    }
    if (admin.isOpen()) {
      admin.close();
      return;
    }
    if (settingsModal.isOpen()) {
      settingsModal.close();
      return;
    }
    if (hud.isChatOpen()) {
      hud.closeChat();
      return;
    }
    if (engine.match.phase !== 'lobby' && engine.match.phase !== 'match_end' && !engine.controller.pointerLocked) {
      settingsModal.open();
    }
  });

  // Click on canvas during active match re-locks pointer
  engine.renderer.domElement.addEventListener('click', () => {
    if (
      engine.match.phase !== 'lobby' &&
      engine.match.phase !== 'match_end' &&
      !anyModalOpen() &&
      !hud.isChatOpen()
    ) {
      requestGamePointerLock();
    }
  });

  // Expose debug handle for automated browser verification!
  (window as unknown as { __SF2_ENGINE__: GameEngine }).__SF2_ENGINE__ = engine;

  // Render initial Lobby
  lobby.show();

  const urlRoom = new URLSearchParams(window.location.search).get('room');
  if (urlRoom) {
    showToast(`偵測到邀請房號 ${urlRoom.toUpperCase()}！點擊右側「加入」即可直連兄弟！`, 'gold');
  }
}

bootstrap();
