import * as THREE from 'three';
import {
  BombState,
  BouncePadState,
  ChatMessage,
  createEmptyStats,
  ExplosionEvent,
  GameRules,
  GlassTileState,
  KillEvent,
  KillType,
  LoadoutConfig,
  MatchState,
  MysteryBoxState,
  NetSnapshot,
  PlayerSettings,
  PlayerState,
  ProjectileSync,
  SkinId,
  Team,
  TracerEvent,
  WeaponId,
} from '../types';
import { getMapDef, MapDef } from '../data/maps';
import { getModeDef } from '../modes';
import { getWeaponDef, MYSTERY_REWARDS } from '../data/weapons';
import { getSkinDef } from '../data/skins';
import { getRankByXp } from '../data/ranks';
import { RADIO_COMMANDS } from '../data/radio';
import { PlayerProgress, saveProgress } from '../data/storage';
import { createMainRenderer, createTacticalEnvMap } from '../graphics/renderer';
import { buildMapScene, BuiltMapScene, updateMapVisuals } from '../graphics/mapBuilder';
import { animateCharacterRig, buildCharacterRig, CharacterRig, setRigWeapon } from '../graphics/characterModels';
import { EffectsManager } from '../graphics/effects';
import { updateAnimatedTextures } from '../graphics/textures';
import { audioEngine } from '../audio/audioEngine';
import { bgm } from '../audio/bgm';
import { sfx } from '../audio/sfx';
import { castCombatRay, EYE_HEIGHT_STAND, stepPlayerPhysics } from './physics';
import { LocalPlayerController, PlayerFireIntent } from './playerController';
import { createBotLoadout, updateBotAI } from './botAI';
import { NetPacket, NetworkManager } from '../net/network';

interface ActiveProjectile extends ProjectileSync {
  createdAt: number;
  fuseSec: number;
  bounces: number;
}

interface InterpTarget {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

function emptyBomb(): BombState {
  return {
    planted: false,
    dropped: false,
    dropX: 0,
    dropY: 0,
    dropZ: 0,
    site: null,
    x: 0,
    y: 0,
    z: 0,
    plantTime: 0,
    explodeAt: 0,
    planterId: null,
    defusingPlayerId: null,
    defuseProgress: 0,
    plantingPlayerId: null,
    plantProgress: 0,
    defused: false,
    exploded: false,
  };
}

export class GameEngine {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public envMap: THREE.Texture;
  public effects: EffectsManager;
  public controller: LocalPlayerController;
  public net: NetworkManager;

  public rules: GameRules;
  public settings: PlayerSettings;
  public loadout: LoadoutConfig;
  public progress: PlayerProgress;

  public currentMap: MapDef;
  private builtMap: BuiltMapScene | null = null;
  private rigs = new Map<string, CharacterRig>();
  private interpTargets = new Map<string, InterpTarget>();

  public players = new Map<string, PlayerState>();
  public glassTiles: GlassTileState[] = [];
  public bouncePads: BouncePadState[] = [];
  public mysteryBoxes: MysteryBoxState[] = [];
  public projectiles: ActiveProjectile[] = [];
  public chatMessages: ChatMessage[] = [];
  public killFeed: KillEvent[] = [];

  public match: MatchState = {
    phase: 'lobby',
    roundNumber: 0,
    halftimeSwapped: false,
    alphaScore: 0,
    bravoScore: 0,
    phaseEndsAt: 0,
    suddenDeath: false,
    suddenDeathRing: 0,
    bannerText: '',
    bannerSubtext: '',
    bannerUntil: 0,
    winnerTeam: null,
    bomb: emptyBomb(),
  };

  // Local feedback & killcam
  public killcamUntil = 0;
  public killcamKillerId: string | null = null;
  public lastKillEventOnLocal: KillEvent | null = null;
  public hitmarkerTimer = 0;
  public hitmarkerHeadshot = false;
  public hitmarkerKill = false;
  public damageFlashTimer = 0;
  public localEHeld = false;
  public fps = 60;
  private fpsFrames = 0;
  private fpsAccum = 0;

  private tickCount = 0;
  private lastNetSendAt = 0;
  private lastC4BeepAt = 0;
  private lastSuddenDeathStepAt = 0;
  private firstBloodAwarded = false;
  private remoteEHeld = new Map<string, boolean>();
  private surfaceSoundLocal: 'concrete' | 'metal' | 'glass' = 'concrete';
  private pendingLoadoutOnRespawn: LoadoutConfig | null = null;
  private lastFrameTime = performance.now();
  private rafId = 0;

  // Callbacks to UI layer
  public onHudUpdate?: () => void;
  public onLobbyUpdate?: () => void;
  public onMatchEnd?: (winner: Team | 'draw', players: PlayerState[]) => void;
  public onToast?: (text: string, tone?: 'info' | 'gold' | 'danger') => void;
  public onKillEvent?: (ev: KillEvent) => void;
  public onChatUpdate?: () => void;

  constructor(
    container: HTMLElement,
    rules: GameRules,
    settings: PlayerSettings,
    loadout: LoadoutConfig,
    progress: PlayerProgress
  ) {
    this.rules = { ...rules };
    this.settings = { ...settings };
    this.loadout = { ...loadout, weaponSkins: { ...loadout.weaponSkins } };
    this.progress = { ...progress };

    this.renderer = createMainRenderer(container);
    this.scene = new THREE.Scene();
    this.envMap = createTacticalEnvMap(this.renderer);
    this.scene.environment = this.envMap;

    this.camera = new THREE.PerspectiveCamera(
      settings.fov,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.06,
      360
    );
    this.scene.add(this.camera);

    this.effects = new EffectsManager(this.scene);
    this.controller = new LocalPlayerController(this.camera);
    this.net = new NetworkManager();

    this.currentMap = getMapDef(this.rules.map);

    this.wireController();
    this.wireNetwork();

    this.ensureLocalPlayer();
    this.rebuildMap(this.rules.map);
    this.syncBotsToRules();

    audioEngine.applySettings(this.settings);
    sfx.setVoiceEnabled(this.settings.voiceAnnouncer);

    window.addEventListener('resize', () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    this.startLoop();
  }

  public isHostOrSolo(): boolean {
    return this.net.role === 'solo' || this.net.role === 'host';
  }

  public getLocalPlayer(): PlayerState {
    return this.players.get(this.net.localPlayerId)!;
  }

  public getAllPlayers(): PlayerState[] {
    return Array.from(this.players.values());
  }

  private getEffectiveRankIndex(): number {
    if (this.rules.fullUnlock && this.loadout.rankOverride !== null) {
      return this.loadout.rankOverride;
    }
    return getRankByXp(this.progress.xp).index;
  }

  private ensureLocalPlayer(): void {
    const id = this.net.localPlayerId;
    if (this.players.has(id)) return;
    const mode = getModeDef(this.rules.mode);
    const slots = mode.buildSlots(this.loadout, this.rules, 'alpha');
    const activeW = mode.getStartWeapon(slots);
    const activeSkin = this.loadout.weaponSkins[activeW] ?? this.loadout.defaultSkin;
    const p: PlayerState = {
      id,
      name: this.settings.playerName || '特勤隊員',
      team: 'alpha',
      isBot: false,
      isHost: true,
      connected: true,
      pingMs: 0,
      character: this.loadout.character,
      rankIndex: this.getEffectiveRankIndex(),
      loadout: { ...this.loadout, weaponSkins: { ...this.loadout.weaponSkins } },
      alive: false,
      hp: this.rules.maxHp,
      maxHp: this.rules.maxHp,
      spawnShieldUntil: 0,
      respawnAt: 0,
      x: 0,
      y: 16,
      z: -16,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.PI,
      pitch: 0,
      crouching: false,
      sprinting: false,
      scoped: false,
      grounded: true,
      activeWeapon: activeW,
      activeSkin,
      slots,
      ammoInMag: {},
      ammoReserve: {},
      hasC4: false,
      stats: createEmptyStats(),
    };
    this.refillAllAmmo(p);
    this.players.set(id, p);
  }

  private wireController(): void {
    this.controller.onFire = (intent) => this.handleLocalFire(intent);
    this.controller.onRadioTrigger = (group, key) => {
      const cmd = RADIO_COMMANDS.find((c) => c.group === group && c.key === key);
      if (!cmd) return;
      const lp = this.getLocalPlayer();
      sfx.announce(cmd.enVoice, false);
      this.sendChat(`[無線電] ${cmd.zhText}`, true);
    };
  }

  private wireNetwork(): void {
    this.net.onPacket = (pkt) => this.handlePacket(pkt);
    this.net.onPeerDisconnected = (pid) => {
      if (pid === 'host' && this.net.role === 'client') {
        this.onToast?.('與房主連線中斷，已返回大廳', 'danger');
        this.returnToLobby(true);
        return;
      }
      const p = this.players.get(pid);
      if (p) {
        this.pushSystemChat(`${p.name} 離開了房間`);
        this.removePlayerRig(pid);
        this.players.delete(pid);
        this.onLobbyUpdate?.();
      }
    };
  }

  // ==================== ROOM & COSMETIC SYNC ====================

  public updateLocalProfile(
    settings?: PlayerSettings,
    loadout?: LoadoutConfig,
    applyImmediately = true
  ): void {
    if (settings) {
      this.settings = { ...settings };
      audioEngine.applySettings(this.settings);
      sfx.setVoiceEnabled(this.settings.voiceAnnouncer);
    }
    if (loadout) {
      this.loadout = { ...loadout, weaponSkins: { ...loadout.weaponSkins } };
    }
    const lp = this.getLocalPlayer();
    lp.name = this.settings.playerName || '特勤隊員';
    lp.character = this.loadout.character;
    lp.rankIndex = this.getEffectiveRankIndex();
    lp.loadout = { ...this.loadout, weaponSkins: { ...this.loadout.weaponSkins } };

    if (applyImmediately) {
      lp.activeSkin = lp.loadout.weaponSkins[lp.activeWeapon] ?? lp.loadout.defaultSkin;
      if (this.match.phase === 'lobby' || !lp.alive) {
        const mode = getModeDef(this.rules.mode);
        lp.slots = mode.buildSlots(lp.loadout, this.rules, lp.team);
        lp.activeWeapon = mode.getStartWeapon(lp.slots);
        lp.activeSkin = lp.loadout.weaponSkins[lp.activeWeapon] ?? lp.loadout.defaultSkin;
        this.refillAllAmmo(lp);
      }
    } else {
      this.pendingLoadoutOnRespawn = { ...this.loadout, weaponSkins: { ...this.loadout.weaponSkins } };
      this.onToast?.('配裝已儲存，將於下次復活或新回合生效！', 'info');
    }

    if (this.net.role === 'client') {
      this.net.sendToHost({
        type: 'client_cosmetics',
        playerId: lp.id,
        name: lp.name,
        character: lp.character,
        rankIndex: lp.rankIndex,
        loadout: lp.loadout,
        team: lp.team,
      });
    } else if (this.net.role === 'host') {
      this.broadcastSnapshot();
    }
    this.onLobbyUpdate?.();
  }

  public setLocalTeam(team: Team): void {
    const lp = this.getLocalPlayer();
    lp.team = team;
    if (this.net.role === 'client') {
      this.net.sendToHost({
        type: 'client_cosmetics',
        playerId: lp.id,
        name: lp.name,
        character: lp.character,
        rankIndex: lp.rankIndex,
        loadout: lp.loadout,
        team,
      });
    } else {
      this.broadcastSnapshot();
    }
    this.onLobbyUpdate?.();
  }

  public async hostMultiplayerRoom(): Promise<string> {
    const code = await this.net.hostRoom();
    const lp = this.getLocalPlayer();
    lp.isHost = true;
    this.pushSystemChat(`已建立多人房間：${code}，將邀請連結傳給兄弟即可直連！`);
    this.onLobbyUpdate?.();
    return code;
  }

  public async joinMultiplayerRoom(code: string): Promise<boolean> {
    const lp = this.getLocalPlayer();
    const ok = await this.net.joinRoom(code, {
      name: lp.name,
      character: lp.character,
      rankIndex: lp.rankIndex,
      loadout: lp.loadout,
      preferredTeam: lp.team,
    });
    if (ok) {
      lp.isHost = false;
      this.onToast?.(`成功加入房間 ${this.net.roomCode}！`, 'gold');
    }
    this.onLobbyUpdate?.();
    return ok;
  }

  // ==================== HOST ADMIN CONTROLS ====================

  public applyHostRules(partial: Partial<GameRules>, rebuildIfNeeded = true): void {
    if (!this.isHostOrSolo()) {
      this.onToast?.('只有房主可以調整規則！', 'danger');
      return;
    }
    const prevMode = this.rules.mode;
    const prevMap = this.rules.map;
    const prevGlassHp = this.rules.glassHp;
    const prevAllowAll = this.rules.glassAllowAllWeapons;

    this.rules = { ...this.rules, ...partial };

    // Auto-select recommended map if mode changed and map wasn't explicitly set
    if (partial.mode && !partial.map && partial.mode !== prevMode) {
      this.rules.map = getModeDef(partial.mode).defaultMap;
    }

    if (rebuildIfNeeded && (this.rules.map !== prevMap || this.rules.mode !== prevMode)) {
      this.rebuildMap(this.rules.map);
      if (this.match.phase !== 'lobby') {
        this.startMatch();
        return;
      }
    } else if (this.rules.glassHp !== prevGlassHp) {
      for (const t of this.glassTiles) {
        const ratio = t.hp / Math.max(1, t.maxHp);
        t.maxHp = this.rules.glassHp;
        t.hp = Math.max(1, Math.round(t.maxHp * ratio));
      }
    }

    // Update max HP & weapon unlocks immediately on live players
    for (const p of this.players.values()) {
      p.maxHp = this.rules.maxHp;
      if (p.hp > p.maxHp) p.hp = p.maxHp;
      if (this.rules.glassAllowAllWeapons !== prevAllowAll && this.rules.mode === 'glass') {
        const mode = getModeDef('glass');
        p.slots = mode.buildSlots(p.loadout, this.rules, p.team);
        p.activeWeapon = mode.getStartWeapon(p.slots);
        p.activeSkin = p.loadout.weaponSkins[p.activeWeapon] ?? p.loadout.defaultSkin;
        this.refillAllAmmo(p);
      }
    }

    this.syncBotsToRules();
    if (this.net.role === 'host') {
      this.net.broadcast({ type: 'rules_update', rules: this.rules });
      this.broadcastSnapshot();
    }
    this.onLobbyUpdate?.();
  }

  public syncBotsToRules(): void {
    if (!this.isHostOrSolo()) return;
    // Remove existing bots
    for (const [id, p] of Array.from(this.players.entries())) {
      if (p.isBot) {
        this.removePlayerRig(id);
        this.players.delete(id);
      }
    }

    const mode = getModeDef(this.rules.mode);
    const spawnTeamBots = (team: Team, count: number, seedOffset: number) => {
      for (let i = 0; i < count; i++) {
        const seed = seedOffset + i;
        const info = createBotLoadout(seed);
        const id = `bot_${team}_${i}`;
        const slots = mode.buildSlots(info.loadout, this.rules, team);
        const activeWeapon = mode.getStartWeapon(slots);
        const activeSkin = info.loadout.weaponSkins[activeWeapon] ?? info.loadout.defaultSkin;
        const bot: PlayerState = {
          id,
          name: info.name,
          team,
          isBot: true,
          isHost: false,
          connected: true,
          pingMs: 0,
          character: info.character,
          rankIndex: info.rankIndex,
          loadout: info.loadout,
          alive: false,
          hp: this.rules.maxHp,
          maxHp: this.rules.maxHp,
          spawnShieldUntil: 0,
          respawnAt: 0,
          x: 0,
          y: 16,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: 0,
          pitch: 0,
          crouching: false,
          sprinting: false,
          scoped: false,
          grounded: true,
          activeWeapon,
          activeSkin,
          slots,
          ammoInMag: {},
          ammoReserve: {},
          hasC4: false,
          stats: createEmptyStats(),
        };
        this.refillAllAmmo(bot);
        this.players.set(id, bot);
        if (this.match.phase === 'playing' || this.match.phase === 'countdown') {
          this.spawnPlayer(bot, i);
        }
      }
    };

    spawnTeamBots('alpha', Math.max(0, Math.min(5, this.rules.alphaBots)), 0);
    spawnTeamBots('bravo', Math.max(0, Math.min(5, this.rules.bravoBots)), 6);
  }

  public swapAllTeams(): void {
    if (!this.isHostOrSolo()) return;
    for (const p of this.players.values()) {
      p.team = p.team === 'alpha' ? 'bravo' : 'alpha';
      this.removePlayerRig(p.id);
    }
    this.pushSystemChat('房主已將紅藍兩隊互換！');
    if (this.match.phase !== 'lobby') {
      this.startRound();
    } else {
      this.broadcastSnapshot();
      this.onLobbyUpdate?.();
    }
  }

  public autoBalanceTeams(): void {
    if (!this.isHostOrSolo()) return;
    const all = this.getAllPlayers();
    all.forEach((p, idx) => {
      p.team = idx % 2 === 0 ? 'alpha' : 'bravo';
      this.removePlayerRig(p.id);
    });
    this.pushSystemChat('房主已自動平衡雙方人數！');
    if (this.match.phase !== 'lobby') {
      this.startRound();
    } else {
      this.broadcastSnapshot();
      this.onLobbyUpdate?.();
    }
  }

  public restartRound(): void {
    if (!this.isHostOrSolo()) return;
    this.pushSystemChat('房主已重開本回合！');
    this.startRound();
  }

  // ==================== MAP & MATCH LIFECYCLE ====================

  public rebuildMap(mapId: MapDef['id']): void {
    this.currentMap = getMapDef(mapId);
    if (this.builtMap) {
      this.builtMap.dispose();
      this.builtMap = null;
    }
    this.effects.clear();
    this.projectiles = [];

    // Init Glass Tiles (3 tiers × 10 × 10 = 300 tiles)
    this.glassTiles = [];
    this.bouncePads = [];
    this.mysteryBoxes = [];

    if (this.currentMap.glassConfig) {
      const gc = this.currentMap.glassConfig;
      let id = 0;
      const halfSpan = ((gc.gridSize - 1) * gc.tileSize) / 2;
      for (let tierIdx = 0; tierIdx < gc.tiers.length; tierIdx++) {
        const ty = gc.tiers[tierIdx];
        for (let gx = 0; gx < gc.gridSize; gx++) {
          for (let gz = 0; gz < gc.gridSize; gz++) {
            this.glassTiles.push({
              id: id++,
              tier: tierIdx as 0 | 1 | 2,
              gx,
              gz,
              x: -halfSpan + gx * gc.tileSize,
              y: ty,
              z: -halfSpan + gz * gc.tileSize,
              size: gc.tileSize,
              hp: this.rules.glassHp,
              maxHp: this.rules.glassHp,
              broken: false,
              stepGlow: 0,
              lastAttackerId: null,
              lastAttackTime: 0,
            });
          }
        }
      }
      for (const p of gc.bouncePads) {
        this.bouncePads.push({ ...p });
      }
      for (const m of gc.mysterySpawns) {
        this.mysteryBoxes.push({ ...m, active: true, respawnAt: 0 });
      }
    }

    const mode = getModeDef(this.rules.mode);
    this.builtMap = buildMapScene(
      this.scene,
      this.currentMap,
      this.glassTiles,
      this.bouncePads,
      this.mysteryBoxes,
      mode.usesBomb
    );
  }

  public startMatch(): void {
    if (!this.isHostOrSolo()) return;
    audioEngine.unlock();
    this.rebuildMap(this.rules.map);
    this.syncBotsToRules();

    this.killFeed = [];
    this.match = {
      phase: 'countdown',
      roundNumber: 0,
      halftimeSwapped: false,
      alphaScore: 0,
      bravoScore: 0,
      phaseEndsAt: Date.now() + 3000,
      suddenDeath: false,
      suddenDeathRing: 0,
      bannerText: '準備出擊',
      bannerSubtext: `${getModeDef(this.rules.mode).zhName} · ${this.currentMap.zhName}`,
      bannerUntil: Date.now() + 2800,
      winnerTeam: null,
      bomb: emptyBomb(),
    };

    for (const p of this.players.values()) {
      p.stats = createEmptyStats();
    }

    if (this.net.role === 'host') {
      this.net.broadcast({ type: 'rules_update', rules: this.rules });
      this.net.broadcast({ type: 'start_match' });
    }

    this.startRound();
  }

  public startRound(): void {
    if (!this.isHostOrSolo()) return;
    const mode = getModeDef(this.rules.mode);
    this.match.roundNumber += 1;
    this.match.phase = 'countdown';
    this.match.phaseEndsAt = Date.now() + 2800;
    this.match.suddenDeath = false;
    this.match.suddenDeathRing = 0;
    this.match.bomb = emptyBomb();
    this.match.bannerText = mode.isRoundBased ? `ROUND ${this.match.roundNumber}` : 'MISSION START';
    this.match.bannerSubtext = `${mode.zhName} — 準備交火！`;
    this.match.bannerUntil = Date.now() + 2800;
    this.firstBloodAwarded = false;
    this.projectiles = [];
    this.effects.clear();

    // Reset all 300 Glass Tiles & Mystery Boxes!
    for (const t of this.glassTiles) {
      t.hp = this.rules.glassHp;
      t.maxHp = this.rules.glassHp;
      t.broken = false;
      t.stepGlow = 0;
      t.lastAttackerId = null;
      t.lastAttackTime = 0;
    }
    for (const mb of this.mysteryBoxes) {
      mb.active = true;
      mb.respawnAt = 0;
    }

    // Spawn all players on respective team spawns
    let aIdx = 0;
    let bIdx = 0;
    let c4Assigned = false;
    for (const p of this.players.values()) {
      p.hasC4 = false;
      const idx = p.team === 'alpha' ? aIdx++ : bIdx++;
      this.spawnPlayer(p, idx);
      if (mode.usesBomb && p.team === 'alpha' && !c4Assigned) {
        p.hasC4 = true;
        c4Assigned = true;
      }
    }

    // Prefer human Alpha player to carry C4 in Blast Mode!
    if (mode.usesBomb) {
      const humanAlpha = this.getAllPlayers().find((p) => !p.isBot && p.team === 'alpha');
      if (humanAlpha) {
        for (const p of this.players.values()) p.hasC4 = false;
        humanAlpha.hasC4 = true;
      }
    }

    bgm.setTrack('countdown');
    sfx.announce('Mission start!', true);
    this.broadcastSnapshot();
    this.onLobbyUpdate?.();
  }

  public returnToLobby(fromDisconnect = false): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.match.phase = 'lobby';
    this.killcamUntil = 0;
    this.controller.controlsSuspended = false;
    bgm.setTrack('lobby');
    if (!fromDisconnect && this.net.role === 'host') {
      this.net.broadcast({ type: 'return_lobby' });
      this.broadcastSnapshot();
    }
    this.onLobbyUpdate?.();
  }

  private spawnPlayer(p: PlayerState, slotIdx = 0): void {
    const mode = getModeDef(this.rules.mode);
    if (p.id === this.net.localPlayerId && this.pendingLoadoutOnRespawn) {
      this.loadout = this.pendingLoadoutOnRespawn;
      p.loadout = { ...this.loadout, weaponSkins: { ...this.loadout.weaponSkins } };
      p.character = this.loadout.character;
      this.pendingLoadoutOnRespawn = null;
    }

    const spawns = p.team === 'alpha' ? this.currentMap.alphaSpawns : this.currentMap.bravoSpawns;
    const sp = spawns[slotIdx % spawns.length] ?? { x: 0, y: 1, z: 0, yaw: 0 };

    p.alive = true;
    p.maxHp = this.rules.maxHp;
    p.hp = this.rules.maxHp;
    p.spawnShieldUntil = mode.spawnShieldMs > 0 ? Date.now() + mode.spawnShieldMs : 0;
    p.respawnAt = 0;
    p.x = sp.x;
    p.y = sp.y;
    p.z = sp.z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.yaw = sp.yaw;
    p.pitch = 0;
    p.crouching = false;
    p.sprinting = false;
    p.scoped = false;
    p.grounded = true;

    p.slots = mode.buildSlots(p.loadout, this.rules, p.team);
    p.activeWeapon = mode.getStartWeapon(p.slots);
    p.activeSkin = p.loadout.weaponSkins[p.activeWeapon] ?? p.loadout.defaultSkin;
    this.refillAllAmmo(p);

    if (p.id === this.net.localPlayerId) {
      this.controller.yaw = sp.yaw;
      this.controller.pitch = 0;
      this.controller.isScoped = false;
      this.controller.boltCyclingUntil = 0;
      this.controller.reloadingUntil = 0;
      this.killcamUntil = 0;
    }
  }

  private refillAllAmmo(p: PlayerState): void {
    const ids = Object.values(p.slots).filter(Boolean) as WeaponId[];
    for (const id of ids) {
      const w = getWeaponDef(id);
      p.ammoInMag[id] = w.magSize;
      p.ammoReserve[id] = w.reserveAmmo;
    }
  }

  // ==================== COMBAT, WEAPONS & PROJECTILES ====================

  private handleLocalFire(intent: PlayerFireIntent): void {
    const lp = this.getLocalPlayer();
    if (!lp.alive || this.match.phase !== 'playing') return;

    // Firing cancels TDM/Sniper 3s Spawn Shield immediately!
    if (lp.spawnShieldUntil > Date.now()) {
      lp.spawnShieldUntil = 0;
    }

    const skin = getSkinDef(intent.skinId);
    const w = getWeaponDef(intent.weaponId);

    // Local instant audiovisual feedback!
    sfx.playWeaponFire(intent.weaponId, intent.skinId, 0);
    if (w.category !== 'melee' && w.category !== 'grenade' && intent.weaponId !== 'throwing_knife') {
      this.controller.triggerMuzzleFlash(skin.muzzleColor);
      const rightDir = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      this.effects.spawnShellCasing(this.controller.getEjectionWorldPos(), rightDir);
    }
    if (w.category === 'grenade') {
      sfx.announce('Fire in the hole!', false);
    }

    if (this.isHostOrSolo()) {
      this.resolveFireAuthoritative(lp, intent);
    } else {
      this.net.sendToHost({
        type: 'client_fire',
        playerId: lp.id,
        ox: intent.origin.x,
        oy: intent.origin.y,
        oz: intent.origin.z,
        dx: intent.dir.x,
        dy: intent.dir.y,
        dz: intent.dir.z,
        weaponId: intent.weaponId,
        skinId: intent.skinId,
        spreadRad: intent.spreadRad,
        heavyMelee: intent.heavyMelee,
      });
    }
  }

  private resolveFireAuthoritative(shooter: PlayerState, intent: PlayerFireIntent): void {
    if (!shooter.alive || this.match.phase !== 'playing') return;
    if (shooter.spawnShieldUntil > Date.now()) shooter.spawnShieldUntil = 0;

    const w = getWeaponDef(intent.weaponId);
    const skin = getSkinDef(intent.skinId);

    // 1) Projectile Weapons: M67 Grenade / Crossbow / Throwing Knife!
    if (w.isProjectile) {
      const spd = w.projectileSpeed ?? 22;
      const proj: ActiveProjectile = {
        id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: w.isProjectile,
        x: intent.origin.x + intent.dir.x * 0.5,
        y: intent.origin.y + intent.dir.y * 0.5,
        z: intent.origin.z + intent.dir.z * 0.5,
        vx: intent.dir.x * spd,
        vy: intent.dir.y * spd + (w.isProjectile === 'grenade' ? 4.2 : w.isProjectile === 'throwing_knife' ? 2.4 : 0.4),
        vz: intent.dir.z * spd,
        ownerId: shooter.id,
        skinId: intent.skinId,
        createdAt: Date.now(),
        fuseSec: w.isProjectile === 'grenade' ? 2.3 : 3.2,
        bounces: 0,
      };
      this.projectiles.push(proj);
      return;
    }

    // 2) Hitscan / Melee / Shotgun Pellets
    const all = this.getAllPlayers();
    const muzzleFrom =
      shooter.id === this.net.localPlayerId
        ? this.controller.getMuzzleWorldPos()
        : intent.origin.clone().addScaledVector(intent.dir, 0.55);

    const pellets = w.pellets;
    for (let i = 0; i < pellets; i++) {
      const rayDir = intent.dir.clone();
      if (intent.spreadRad > 0) {
        rayDir.x += (Math.random() - 0.5) * intent.spreadRad * 2;
        rayDir.y += (Math.random() - 0.5) * intent.spreadRad * 2;
        rayDir.z += (Math.random() - 0.5) * intent.spreadRad * 2;
        rayDir.normalize();
      }

      const maxRange = w.category === 'melee' ? w.meleeRange ?? 2.6 : w.range;
      const hit = castCombatRay(
        intent.origin,
        rayDir,
        maxRange,
        shooter.id,
        shooter.team,
        this.currentMap,
        this.glassTiles,
        this.mysteryBoxes,
        all
      );

      const endPt = hit ? hit.point : intent.origin.clone().addScaledVector(rayDir, Math.min(90, maxRange));

      if (w.category !== 'melee') {
        const tracer: TracerEvent = {
          fromX: muzzleFrom.x,
          fromY: muzzleFrom.y,
          fromZ: muzzleFrom.z,
          toX: endPt.x,
          toY: endPt.y,
          toZ: endPt.z,
          color: skin.tracerColor,
          skinId: intent.skinId,
          weaponId: intent.weaponId,
          shooterId: shooter.id,
          hitPoint: hit
            ? {
                x: hit.point.x,
                y: hit.point.y,
                z: hit.point.z,
                nx: hit.normal.x,
                ny: hit.normal.y,
                nz: hit.normal.z,
                surface: hit.kind === 'player' ? 'player' : hit.kind === 'glass' ? 'glass' : 'wall',
              }
            : undefined,
        };
        this.effects.spawnTracer(tracer);
        this.net.broadcast({ type: 'tracer', event: tracer });
      }

      if (!hit) continue;

      if (hit.kind === 'glass' && hit.glassId !== undefined) {
        this.damageGlassTile(hit.glassId, w.glassDamage, shooter.id);
      } else if (hit.kind === 'mystery_box' && hit.mysteryBoxId) {
        this.claimMysteryBox(hit.mysteryBoxId, shooter);
      } else if (hit.kind === 'player' && hit.playerId) {
        const victim = this.players.get(hit.playerId);
        if (victim && victim.alive) {
          let dmg =
            hit.hitZone === 'head'
              ? w.damageHead
              : hit.hitZone === 'torso'
              ? w.damageTorso
              : w.damageLimb;
          if (w.category === 'melee') {
            if (intent.heavyMelee && w.meleeHeavyDamage) {
              dmg = w.meleeHeavyDamage;
            }
            // Authentic SF2 Melee Backstab: striking enemy from behind is an instant kill!
            const vFwdX = -Math.sin(victim.yaw);
            const vFwdZ = -Math.cos(victim.yaw);
            const toVx = victim.x - shooter.x;
            const toVz = victim.z - shooter.z;
            const toLen = Math.max(0.001, Math.hypot(toVx, toVz));
            const backDot = (toVx / toLen) * vFwdX + (toVz / toLen) * vFwdZ;
            if (backDot > 0.45) {
              dmg = 220;
            }
          }
          const isHs = hit.hitZone === 'head';
          if (this.rules.hardcoreMode) {
            dmg = 999; // Official SF2 Hardcore Variant: 1-hit kill with any weapon!
          }
          if (this.rules.headshotOnly && !isHs && w.category !== 'melee') {
            dmg = 0; // Headshot-Only rule!
          }
          if (dmg > 0) {
            this.applyPlayerDamage(
              victim,
              shooter,
              dmg,
              intent.weaponId,
              intent.skinId,
              isHs ? 'headshot' : w.category === 'melee' ? 'melee' : 'normal'
            );
          }
        }
      }
    }
  }

  private damageGlassTile(tileId: number, dmg: number, attackerId: string | null): void {
    const tile = this.glassTiles[tileId];
    if (!tile || tile.broken) return;
    const prevStage = tile.hp / tile.maxHp <= 0.38 ? 2 : tile.hp / tile.maxHp <= 0.72 ? 1 : 0;
    tile.hp -= dmg;
    if (attackerId) {
      tile.lastAttackerId = attackerId;
      tile.lastAttackTime = Date.now();
    }

    const lp = this.getLocalPlayer();
    const dist = Math.hypot(tile.x - lp.x, tile.y - lp.y, tile.z - lp.z);

    if (tile.hp <= 0) {
      tile.hp = 0;
      tile.broken = true;
      sfx.playGlassShatter(dist);
      this.net.broadcast({ type: 'sfx_event', kind: 'glass_shatter', x: tile.x, y: tile.y, z: tile.z });
    } else {
      const nextStage = tile.hp / tile.maxHp <= 0.38 ? 2 : tile.hp / tile.maxHp <= 0.72 ? 1 : 0;
      if (nextStage > prevStage || dmg >= 15) {
        sfx.playGlassCrack(nextStage === 2 ? 2 : 1, dist);
        this.net.broadcast({
          type: 'sfx_event',
          kind: 'glass_crack',
          x: tile.x,
          y: tile.y,
          z: tile.z,
          extra: String(nextStage === 2 ? 2 : 1),
        });
      }
    }
  }

  private claimMysteryBox(boxId: string, player: PlayerState): void {
    const mb = this.mysteryBoxes.find((m) => m.id === boxId);
    if (!mb || !mb.active) return;
    mb.active = false;
    mb.respawnAt = Date.now() + this.rules.mysteryBoxIntervalSec * 1000;

    const reward: WeaponId = MYSTERY_REWARDS[Math.floor(Math.random() * MYSTERY_REWARDS.length)];
    const w = getWeaponDef(reward);
    player.slots[w.slot] = reward;
    player.ammoInMag[reward] = w.magSize;
    player.ammoReserve[reward] = w.reserveAmmo;
    player.activeWeapon = reward;
    player.activeSkin = player.loadout.weaponSkins[reward] ?? player.loadout.defaultSkin;

    if (player.id === this.net.localPlayerId) {
      sfx.playMysteryPickup();
      this.onToast?.(`? 問號箱獲得：${w.zhName}！`, 'gold');
    } else {
      this.net.broadcast({ type: 'sfx_event', kind: 'mystery', x: mb.x, y: mb.y, z: mb.z, extra: player.id });
    }
  }

  private applyPlayerDamage(
    victim: PlayerState,
    attacker: PlayerState | null,
    damage: number,
    weaponId: WeaponId | 'c4' | 'fall' | 'stomp',
    skinId: SkinId,
    killType: KillType
  ): void {
    if (!victim.alive) return;
    // 3s Spawn Shield blocks damage (except abyss fall)
    if (killType !== 'glass_fall' && killType !== 'suicide' && victim.spawnShieldUntil > Date.now()) {
      return;
    }

    victim.hp = Math.max(0, victim.hp - Math.round(damage));
    if (attacker && attacker.id !== victim.id) {
      attacker.stats.damageDealt += Math.round(damage);
    }

    const killed = victim.hp <= 0;
    const isHs = killType === 'headshot';

    if (victim.id === this.net.localPlayerId) {
      this.damageFlashTimer = 0.35;
    }

    // Hitmarker & Headshot metallic "DING!" feedback to shooter!
    if (attacker) {
      if (attacker.id === this.net.localPlayerId) {
        this.triggerLocalHitFeedback(isHs, killed);
      } else if (!attacker.isBot && this.net.role === 'host') {
        this.net.sendToPlayer(attacker.id, {
          type: 'hit_confirm',
          targetPlayerId: victim.id,
          headshot: isHs,
          killed,
          damage,
        });
      }
    }

    if (killed) {
      this.handlePlayerKilled(victim, attacker, weaponId, skinId, killType);
    }
  }

  private triggerLocalHitFeedback(headshot: boolean, killed: boolean): void {
    this.hitmarkerTimer = killed ? 0.28 : 0.16;
    this.hitmarkerHeadshot = headshot;
    this.hitmarkerKill = killed;
    if (headshot) sfx.playHeadshot();
    else sfx.playHitmarker(killed);
  }

  private handlePlayerKilled(
    victim: PlayerState,
    attacker: PlayerState | null,
    weaponId: WeaponId | 'c4' | 'fall' | 'stomp',
    skinId: SkinId,
    killType: KillType
  ): void {
    const mode = getModeDef(this.rules.mode);
    const hadC4 = victim.hasC4;
    victim.alive = false;
    victim.hp = 0;
    victim.hasC4 = false;
    victim.stats.deaths += 1;
    victim.stats.currentStreak = 0;

    // Authentic SF2 Blasting: C4 drops on ground when carrier dies before planting!
    if (mode.usesBomb && hadC4 && !this.match.bomb.planted) {
      this.match.bomb.dropped = true;
      this.match.bomb.dropX = victim.x;
      this.match.bomb.dropY = victim.y;
      this.match.bomb.dropZ = victim.z;
      this.match.bomb.plantingPlayerId = null;
      this.match.bomb.plantProgress = 0;
      this.pushSystemChat(`💣 ${victim.name} 陣亡，C4 已掉落於原地！紅隊隊友靠近即可拾取！`);
      this.showBanner('C4 DROPPED!', 'C4 已掉落！紅隊請前往拾取！', 2200);
    }

    if (mode.allowRespawn) {
      victim.respawnAt = Date.now() + mode.respawnDelayMs;
    }

    if (attacker && attacker.id !== victim.id && attacker.team !== victim.team) {
      attacker.stats.kills += 1;
      attacker.stats.currentStreak += 1;
      if (attacker.stats.currentStreak > attacker.stats.bestStreak) {
        attacker.stats.bestStreak = attacker.stats.currentStreak;
      }
      if (killType === 'headshot') attacker.stats.headshots += 1;
      if (killType === 'glass_fall') attacker.stats.glassFallKills += 1;
      if (killType === 'stomp') attacker.stats.stompKills += 1;

      // Award TDM / Sniper / Knife team points!
      if (!mode.isRoundBased) {
        if (attacker.team === 'alpha') this.match.alphaScore += 1;
        else this.match.bravoScore += 1;
      }

      // Local player XP & streak callouts!
      if (attacker.id === this.net.localPlayerId) {
        this.progress.xp += killType === 'headshot' ? 35 : killType === 'stomp' ? 45 : 25;
        saveProgress(this.progress);
        this.announceStreak(attacker.stats.currentStreak, killType);
      }
    }

    const ev: KillEvent = {
      id: `k_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      killerId: attacker?.id ?? null,
      killerName: attacker?.name ?? '環境',
      killerTeam: attacker?.team ?? null,
      killerCharacter: attacker?.character,
      killerRank: attacker?.rankIndex,
      killerHpRemaining: attacker?.hp,
      victimId: victim.id,
      victimName: victim.name,
      victimTeam: victim.team,
      weaponId,
      skinId,
      killType,
    };
    this.registerKillEvent(ev);
    this.net.broadcast({ type: 'kill', event: ev });

    // Check round or match win!
    this.checkWinConditions();
  }

  private announceStreak(streak: number, killType: KillType): void {
    if (!this.firstBloodAwarded) {
      this.firstBloodAwarded = true;
      sfx.announce('First blood!', true);
      this.showBanner('FIRST BLOOD!', '首殺達成！', 1800);
      return;
    }
    if (killType === 'stomp') {
      sfx.announce('Head stomp!', true);
      this.showBanner('🥾 AERIAL STOMP!', '空中踩頭秒殺！', 1800);
      return;
    }
    if (streak === 2) {
      sfx.announce('Double kill!', true);
      this.showBanner('DOUBLE KILL!', '雙連殺！', 1600);
    } else if (streak === 3) {
      sfx.announce('Multi kill!', true);
      this.showBanner('MULTI KILL!', '三連殺！', 1600);
    } else if (streak === 4) {
      sfx.announce('Unstoppable!', true);
      this.showBanner('UNSTOPPABLE!', '勢不可擋！', 1800);
    } else if (streak >= 5) {
      sfx.announce('Godlike!', true);
      this.showBanner('GODLIKE!', '超神殺戮！', 2000);
    } else if (killType === 'headshot') {
      sfx.announce('Headshot!', false);
    }
  }

  private registerKillEvent(ev: KillEvent): void {
    this.killFeed.unshift(ev);
    if (this.killFeed.length > 6) this.killFeed.pop();

    if (ev.victimId === this.net.localPlayerId) {
      this.lastKillEventOnLocal = ev;
      this.killcamKillerId = ev.killerId;
      this.killcamUntil = Date.now() + 2400;
      this.controller.isScoped = false;
    }
    this.onKillEvent?.(ev);
  }

  private showBanner(text: string, subtext: string, durMs: number): void {
    this.match.bannerText = text;
    this.match.bannerSubtext = subtext;
    this.match.bannerUntil = Date.now() + durMs;
  }

  // ==================== MAIN SIMULATION LOOP ====================

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.5) {
        this.fps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }

      this.update(dt, now);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number, perfNow: number): void {
    const nowMs = Date.now();
    const timeSec = perfNow / 1000;

    updateAnimatedTextures(dt);
    this.effects.update(dt);

    if (this.hitmarkerTimer > 0) this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    if (this.damageFlashTimer > 0) this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);

    // Lobby mode: smooth cinematic 3D map orbit background!
    if (this.match.phase === 'lobby' || this.match.phase === 'match_end') {
      this.controller.viewmodelPivot.visible = false;
      const pc = this.currentMap.previewCamera;
      const radius = Math.hypot(pc.pos[0], pc.pos[2]);
      const ang = timeSec * 0.14;
      this.camera.position.set(Math.cos(ang) * radius, pc.pos[1], Math.sin(ang) * radius);
      this.camera.lookAt(pc.target[0], pc.target[1], pc.target[2]);
      if (this.builtMap) {
        updateMapVisuals(this.builtMap, this.glassTiles, this.bouncePads, this.mysteryBoxes, this.match.bomb, timeSec);
      }
      return;
    }

    const lp = this.getLocalPlayer();
    const isPlaying = this.match.phase === 'playing';

    // 1) Local player controller & physics
    if (lp.alive) {
      const ctrl = this.controller.update(lp, dt, this.settings, this.rules, this.surfaceSoundLocal, isPlaying);
      this.localEHeld = ctrl.eHeld;
      if (isPlaying) {
        const res = stepPlayerPhysics(
          lp,
          dt,
          this.currentMap,
          this.glassTiles,
          this.bouncePads,
          this.getAllPlayers(),
          this.rules.gravityMult
        );
        this.surfaceSoundLocal = res.surfaceSound;
        if (res.standingGlassId !== null && this.glassTiles[res.standingGlassId]) {
          this.glassTiles[res.standingGlassId].stepGlow = 1.0;
        }
        if (res.bouncedPadId) {
          sfx.playBouncePad();
          this.effects.spawnBounceAirflow(lp.x, lp.y, lp.z);
          this.net.broadcast({ type: 'sfx_event', kind: 'bounce', x: lp.x, y: lp.y, z: lp.z });
        }
        if (res.stompedVictimId && this.isHostOrSolo()) {
          const victim = this.players.get(res.stompedVictimId);
          if (victim && victim.alive) {
            sfx.playHeadStomp();
            this.applyPlayerDamage(victim, lp, 999, 'stomp', lp.activeSkin, 'stomp');
          }
        }
      }
    } else if (this.killcamUntil > nowMs && this.killcamKillerId) {
      // Smooth 2.4s Killcam tracking killer — press F to skip just like original SF2!
      this.controller.viewmodelPivot.visible = false;
      if (this.controller.keys.has('KeyF')) {
        this.controller.keys.delete('KeyF');
        this.killcamUntil = 0;
      } else {
        const killer = this.players.get(this.killcamKillerId);
        if (killer) {
          const target = new THREE.Vector3(killer.x, killer.y + 1.35, killer.z);
          this.camera.lookAt(target);
        }
      }
    } else {
      // Spectate alive teammate or map overview when dead in round mode
      this.controller.viewmodelPivot.visible = false;
      const ally = this.getAllPlayers().find((p) => p.alive && p.team === lp.team);
      if (ally) {
        const desired = new THREE.Vector3(
          ally.x + Math.sin(ally.yaw) * 4.2,
          ally.y + 2.8,
          ally.z + Math.cos(ally.yaw) * 4.2
        );
        this.camera.position.lerp(desired, Math.min(1, 6 * dt));
        this.camera.lookAt(ally.x, ally.y + 1.3, ally.z);
      }
    }

    // 2) Host / Solo Authoritative Simulation
    if (this.isHostOrSolo()) {
      this.stepHostSimulation(dt, nowMs, timeSec);
    } else {
      // Client smooth snapshot interpolation for remote players
      for (const p of this.players.values()) {
        if (p.id === lp.id) continue;
        const tgt = this.interpTargets.get(p.id);
        if (tgt) {
          p.x = THREE.MathUtils.lerp(p.x, tgt.x, Math.min(1, 18 * dt));
          p.y = THREE.MathUtils.lerp(p.y, tgt.y, Math.min(1, 18 * dt));
          p.z = THREE.MathUtils.lerp(p.z, tgt.z, Math.min(1, 18 * dt));
          p.yaw = tgt.yaw;
          p.pitch = tgt.pitch;
        }
      }
    }

    // 3) Update 3D Map Visuals (Glass step-glow/cracks/shatter, Bounce Pads, Mystery Boxes, C4)
    if (this.builtMap) {
      updateMapVisuals(
        this.builtMap,
        this.glassTiles,
        this.bouncePads,
        this.mysteryBoxes,
        this.match.bomb,
        timeSec,
        (brokenTile) => {
          this.effects.spawnGlassShatter(brokenTile.x, brokenTile.y, brokenTile.z);
        }
      );
    }

    // 4) Sync 3D Projectiles & Third-Person Character Rigs!
    this.effects.syncProjectiles(this.projectiles);
    this.syncCharacterRigs(timeSec, nowMs);

    // 5) Network 40Hz tick
    if (perfNow - this.lastNetSendAt >= 25) {
      this.lastNetSendAt = perfNow;
      if (this.net.role === 'host') {
        this.broadcastSnapshot();
      } else if (this.net.role === 'client') {
        this.net.sendToHost({
          type: 'client_state',
          playerId: lp.id,
          x: lp.x,
          y: lp.y,
          z: lp.z,
          vx: lp.vx,
          vy: lp.vy,
          vz: lp.vz,
          yaw: lp.yaw,
          pitch: lp.pitch,
          crouching: lp.crouching,
          sprinting: lp.sprinting,
          scoped: lp.scoped,
          grounded: lp.grounded,
          activeWeapon: lp.activeWeapon,
          activeSkin: lp.activeSkin,
          eHeld: this.localEHeld,
        });
      }
    }

    this.onHudUpdate?.();
  }

  private stepHostSimulation(dt: number, nowMs: number, timeSec: number): void {
    const mode = getModeDef(this.rules.mode);

    // Phase transitions
    if (this.match.phase === 'countdown' && nowMs >= this.match.phaseEndsAt) {
      this.match.phase = 'playing';
      const dur = mode.isRoundBased ? this.rules.roundDurationSec : this.rules.tdmDurationSec;
      this.match.phaseEndsAt = nowMs + dur * 1000;
      bgm.setTrack('none'); // Clean tactical gunfire clarity until climax!
      this.showBanner('GO! GO! GO!', '戰鬥開始！', 1400);
    } else if (this.match.phase === 'round_end' && nowMs >= this.match.phaseEndsAt) {
      if (
        this.match.alphaScore >= this.rules.roundWinTarget ||
        this.match.bravoScore >= this.rules.roundWinTarget
      ) {
        this.finishMatch();
      } else {
        // Authentic SF2 Blasting Halftime Attack/Defense Side Switch!
        if (
          mode.usesBomb &&
          this.rules.blastHalftimeSwap &&
          !this.match.halftimeSwapped &&
          this.match.roundNumber >= Math.max(2, this.rules.roundWinTarget - 1)
        ) {
          this.match.halftimeSwapped = true;
          const prevA = this.match.alphaScore;
          this.match.alphaScore = this.match.bravoScore;
          this.match.bravoScore = prevA;
          for (const p of this.players.values()) {
            p.team = p.team === 'alpha' ? 'bravo' : 'alpha';
            this.removePlayerRig(p.id);
          }
          this.pushSystemChat('⇄ 半場攻守互換！紅藍陣營已交換進攻與防守！');
        }
        this.startRound();
      }
      return;
    }

    if (this.match.phase !== 'playing') return;

    // Update Moving Bounce Pads along rails!
    for (const pad of this.bouncePads) {
      const span = (pad.maxPos - pad.minPos) / 2;
      const mid = (pad.maxPos + pad.minPos) / 2;
      const pos = mid + Math.sin(timeSec * (pad.speed / Math.max(1, span)) + pad.phase) * span;
      if (pad.axis === 'x') pad.x = pos;
      else pad.z = pos;
    }

    // Decay Glass Step Glow
    for (const t of this.glassTiles) {
      if (t.stepGlow > 0) t.stepGlow = Math.max(0, t.stepGlow - dt * 1.45);
    }

    // Respawn inactive Mystery Boxes
    for (const mb of this.mysteryBoxes) {
      if (!mb.active && mb.respawnAt > 0 && nowMs >= mb.respawnAt) {
        mb.active = true;
        mb.respawnAt = 0;
      }
    }

    // Step AI Bots & Respawns & Glass Touch Checks
    const all = this.getAllPlayers();
    for (const p of all) {
      // Respawn timer in TDM/Sniper/Knife
      if (!p.alive && mode.allowRespawn && p.respawnAt > 0 && nowMs >= p.respawnAt) {
        this.spawnPlayer(p, Math.floor(Math.random() * 5));
        continue;
      }
      if (!p.alive) continue;

      if (p.isBot) {
        const act = updateBotAI(
          p,
          dt,
          nowMs,
          this.currentMap,
          this.rules,
          all,
          this.glassTiles,
          this.bouncePads,
          this.mysteryBoxes,
          this.match.bomb
        );
        this.remoteEHeld.set(p.id, Boolean(act.holdE));
        const res = stepPlayerPhysics(
          p,
          dt,
          this.currentMap,
          this.glassTiles,
          this.bouncePads,
          all,
          this.rules.gravityMult
        );
        if (res.standingGlassId !== null && this.glassTiles[res.standingGlassId]) {
          this.glassTiles[res.standingGlassId].stepGlow = 1.0;
        }
        if (res.bouncedPadId) {
          this.effects.spawnBounceAirflow(p.x, p.y, p.z);
          this.net.broadcast({ type: 'sfx_event', kind: 'bounce', x: p.x, y: p.y, z: p.z });
        }
        if (res.stompedVictimId) {
          const v = this.players.get(res.stompedVictimId);
          if (v && v.alive) {
            sfx.playHeadStomp();
            this.applyPlayerDamage(v, p, 999, 'stomp', p.activeSkin, 'stomp');
          }
        }
        if (act.fire) {
          const lp = this.getLocalPlayer();
          const dist = Math.hypot(p.x - lp.x, p.y - lp.y, p.z - lp.z);
          sfx.playWeaponFire(act.fire.weaponId, act.fire.skinId, dist);
          this.resolveFireAuthoritative(p, act.fire);
        }
      } else if (p.id !== this.net.localPlayerId) {
        // Remote human: detect standing glass step-glow & authoritative aerial head-stomp!
        for (const t of this.glassTiles) {
          if (t.broken) continue;
          const h = t.size / 2;
          if (Math.abs(p.y - t.y) < 0.65 && Math.abs(p.x - t.x) <= h && Math.abs(p.z - t.z) <= h) {
            t.stepGlow = 1.0;
            break;
          }
        }
        if (p.vy < -4.2) {
          for (const other of all) {
            if (!other.alive || other.id === p.id || other.team === p.team) continue;
            const dx = p.x - other.x;
            const dz = p.z - other.z;
            const headY = other.y + (other.crouching ? 1.24 : 1.78);
            if (dx * dx + dz * dz < 0.85 * 0.85 && p.y >= headY - 0.5 && p.y <= headY + 0.35) {
              sfx.playHeadStomp();
              this.applyPlayerDamage(other, p, 999, 'stomp', p.activeSkin, 'stomp');
              break;
            }
          }
        }
      }

      // Check touching active Mystery Boxes (pick up on contact!)
      for (const mb of this.mysteryBoxes) {
        if (!mb.active) continue;
        if (Math.hypot(p.x - mb.x, p.y + 0.9 - mb.y, p.z - mb.z) < 1.35) {
          this.claimMysteryBox(mb.id, p);
        }
      }

      // Check Abyss Death Line (Y <= -18 in Glass World)!
      if (p.y <= this.currentMap.deathY) {
        // Find who recently shattered glass above this player's fall path!
        let creditAttacker: PlayerState | null = null;
        let bestDist = 7.0;
        for (const t of this.glassTiles) {
          if (!t.broken || !t.lastAttackerId || nowMs - t.lastAttackTime > 7500) continue;
          const d = Math.hypot(t.x - p.x, t.z - p.z);
          if (d < bestDist) {
            const att = this.players.get(t.lastAttackerId);
            if (att && att.team !== p.team) {
              bestDist = d;
              creditAttacker = att;
            }
          }
        }
        this.applyPlayerDamage(
          p,
          creditAttacker,
          9999,
          'fall',
          creditAttacker?.activeSkin ?? 'standard',
          creditAttacker ? 'glass_fall' : 'suicide'
        );
      }
    }

    // Step Projectiles (Grenades, Crossbow Bolts, Throwing Knives!)
    this.stepProjectiles(dt, nowMs, all);

    // Step Blast Mode C4 Planting / Defusing / Countdown!
    if (mode.usesBomb) {
      this.stepBlastBomb(dt, nowMs, all);
    }

    // Sudden Death / Climax BGM & Glass Outer-Ring Collapse (Official SF2 Last 30 seconds!)
    const remSec = Math.max(0, (this.match.phaseEndsAt - nowMs) / 1000);
    if (remSec <= mode.suddenDeathSec && !this.match.suddenDeath) {
      this.match.suddenDeath = true;
      bgm.setTrack('climax');
      if (this.rules.mode === 'glass') {
        this.showBanner('SUDDEN DEATH!', `最後 ${mode.suddenDeathSec} 秒！外圍玻璃逐圈崩塌！`, 2800);
        sfx.announce('Sudden death!', true);
      } else {
        this.showBanner('FINAL COUNTDOWN!', '決勝倒數！', 2000);
      }
      this.lastSuddenDeathStepAt = nowMs;
    }

    if (this.match.suddenDeath && this.rules.mode === 'glass' && nowMs - this.lastSuddenDeathStepAt >= 5800) {
      this.lastSuddenDeathStepAt = nowMs;
      const ring = this.match.suddenDeathRing;
      if (ring < 4) {
        const maxIdx = 9 - ring;
        for (const t of this.glassTiles) {
          if (t.broken) continue;
          if (t.gx === ring || t.gx === maxIdx || t.gz === ring || t.gz === maxIdx) {
            this.damageGlassTile(t.id, t.maxHp + 10, null);
          }
        }
        this.match.suddenDeathRing += 1;
      }
    }

    // Round / Match Timer Expiry
    if (nowMs >= this.match.phaseEndsAt && !(mode.usesBomb && this.match.bomb.planted)) {
      if (mode.isRoundBased) {
        if (mode.usesBomb) {
          this.endRound('bravo', '時間結束 — 藍隊防守成功！');
        } else {
          const aAlive = all.filter((p) => p.alive && p.team === 'alpha').length;
          const bAlive = all.filter((p) => p.alive && p.team === 'bravo').length;
          const win: Team | 'draw' = aAlive > bAlive ? 'alpha' : bAlive > aAlive ? 'bravo' : 'draw';
          this.endRound(win, win === 'draw' ? '回合平手！' : `${win === 'alpha' ? '紅隊' : '藍隊'} 存活勝出！`);
        }
      } else {
        this.finishMatch();
      }
    }
  }

  private stepProjectiles(dt: number, nowMs: number, all: PlayerState[]): void {
    const gravity = 20 * this.rules.gravityMult;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const owner = this.players.get(pr.ownerId) ?? null;

      // Gravity differs by projectile type (crossbow nearly flat!)
      const gFactor = pr.kind === 'crossbow' ? 0.14 : pr.kind === 'throwing_knife' ? 0.62 : 1.0;
      pr.vy -= gravity * gFactor * dt;

      const prevPos = new THREE.Vector3(pr.x, pr.y, pr.z);
      const stepVec = new THREE.Vector3(pr.vx * dt, pr.vy * dt, pr.vz * dt);
      const stepLen = stepVec.length();
      const nextPos = prevPos.clone().add(stepVec);

      // Raycheck along projectile segment
      const hit =
        stepLen > 0.001
          ? castCombatRay(
              prevPos,
              stepVec.clone().normalize(),
              stepLen + 0.12,
              pr.ownerId,
              owner?.team ?? 'alpha',
              this.currentMap,
              this.glassTiles,
              this.mysteryBoxes,
              all
            )
          : null;

      if (pr.kind === 'grenade') {
        if (hit && hit.kind !== 'player') {
          // Bounce off walls/floor/glass!
          if (Math.abs(hit.normal.x) > 0.5) pr.vx *= -0.52;
          if (Math.abs(hit.normal.y) > 0.5) {
            pr.vy *= -0.48;
            pr.vx *= 0.72;
            pr.vz *= 0.72;
          }
          if (Math.abs(hit.normal.z) > 0.5) pr.vz *= -0.52;
          pr.x = hit.point.x + hit.normal.x * 0.12;
          pr.y = hit.point.y + hit.normal.y * 0.12;
          pr.z = hit.point.z + hit.normal.z * 0.12;
          if (pr.bounces < 3) {
            const lp = this.getLocalPlayer();
            sfx.playGrenadeBounce(Math.hypot(pr.x - lp.x, pr.y - lp.y, pr.z - lp.z));
            pr.bounces++;
          }
        } else {
          pr.x = nextPos.x;
          pr.y = nextPos.y;
          pr.z = nextPos.z;
        }

        if ((nowMs - pr.createdAt) / 1000 >= pr.fuseSec) {
          this.detonateExplosion(pr.x, pr.y, pr.z, 5.2, owner, 'm67', pr.skinId, false);
          this.projectiles.splice(i, 1);
        }
      } else {
        // Crossbow Bolt or Throwing Knife — instant impact!
        if (hit) {
          const w = getWeaponDef(pr.kind === 'crossbow' ? 'crossbow' : 'throwing_knife');
          if (hit.kind === 'glass' && hit.glassId !== undefined) {
            this.damageGlassTile(hit.glassId, w.glassDamage, pr.ownerId);
          } else if (hit.kind === 'mystery_box' && hit.mysteryBoxId && owner) {
            this.claimMysteryBox(hit.mysteryBoxId, owner);
          } else if (hit.kind === 'player' && hit.playerId) {
            const v = this.players.get(hit.playerId);
            if (v && v.alive) {
              const dmg =
                hit.hitZone === 'head'
                  ? w.damageHead
                  : hit.hitZone === 'torso'
                  ? w.damageTorso
                  : w.damageLimb;
              this.applyPlayerDamage(
                v,
                owner,
                dmg,
                w.id,
                pr.skinId,
                hit.hitZone === 'head' ? 'headshot' : 'normal'
              );
            }
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        pr.x = nextPos.x;
        pr.y = nextPos.y;
        pr.z = nextPos.z;
        if ((nowMs - pr.createdAt) / 1000 > pr.fuseSec || pr.y < this.currentMap.deathY - 5) {
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private detonateExplosion(
    x: number,
    y: number,
    z: number,
    radius: number,
    attacker: PlayerState | null,
    weaponId: WeaponId | 'c4',
    skinId: SkinId,
    isC4: boolean
  ): void {
    const ev: ExplosionEvent = { x, y, z, radius, isC4 };
    this.effects.spawnExplosion(ev);
    this.net.broadcast({ type: 'explosion', event: ev });

    const lp = this.getLocalPlayer();
    sfx.playExplosion(Math.hypot(x - lp.x, y - lp.y, z - lp.z), isC4);

    // Shatter 3×3 Glass Tiles in blast radius!
    for (const t of this.glassTiles) {
      if (t.broken) continue;
      if (Math.abs(t.y - y) < 3.6 && Math.hypot(t.x - x, t.z - z) <= radius * 0.92) {
        this.damageGlassTile(t.id, 999, attacker?.id ?? null);
      }
    }

    // Damage players in blast radius
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - x, p.y + 0.9 - y, p.z - z);
      if (d < radius) {
        const maxDmg = isC4 ? 260 : 125;
        const dmg = maxDmg * (1 - d / radius);
        if (dmg > 6 && (isC4 || !attacker || p.team !== attacker.team || p.id === attacker.id)) {
          this.applyPlayerDamage(
            p,
            attacker,
            dmg,
            weaponId,
            skinId,
            isC4 ? 'c4' : 'grenade'
          );
        }
      }
    }
  }

  private stepBlastBomb(dt: number, nowMs: number, all: PlayerState[]): void {
    const bomb = this.match.bomb;
    const sites = this.currentMap.bombSites ?? [];

    // 1) Dropped C4 Recovery: alive Alpha teammates walking over dropped C4 automatically pick it up!
    if (bomb.dropped && !bomb.planted) {
      for (const p of all) {
        if (!p.alive || p.team !== 'alpha') continue;
        if (Math.hypot(p.x - bomb.dropX, p.y - bomb.dropY, p.z - bomb.dropZ) <= 1.85) {
          p.hasC4 = true;
          bomb.dropped = false;
          this.pushSystemChat(`💣 ${p.name} 拾取了掉落的 C4！`);
          if (p.id === this.net.localPlayerId) {
            sfx.playMysteryPickup();
            this.onToast?.('💣 已拾取 C4！前往 A / B 點按住 E 安裝！', 'gold');
          }
          break;
        }
      }
    }

    if (!bomb.planted) {
      // Check if Red C4 carrier is inside A or B and holding E (official 3.0s plant)
      let plantingNow: PlayerState | null = null;
      let activeSite: 'A' | 'B' | null = null;
      for (const p of all) {
        if (!p.alive || !p.hasC4) continue;
        const eHeld = p.id === this.net.localPlayerId ? this.localEHeld : Boolean(this.remoteEHeld.get(p.id));
        if (!eHeld) continue;
        for (const s of sites) {
          if (Math.hypot(p.x - s.x, p.z - s.z) <= s.radius) {
            plantingNow = p;
            activeSite = s.id;
            break;
          }
        }
      }
      if (plantingNow && activeSite) {
        // Authentic SF2: stationary while planting C4
        plantingNow.vx = 0;
        plantingNow.vz = 0;
        bomb.plantingPlayerId = plantingNow.id;
        bomb.plantProgress = Math.min(1, bomb.plantProgress + dt / 3.0);
        if (bomb.plantProgress >= 1) {
          bomb.planted = true;
          bomb.dropped = false;
          bomb.site = activeSite;
          bomb.x = plantingNow.x;
          bomb.y = plantingNow.y;
          bomb.z = plantingNow.z;
          bomb.plantTime = nowMs;
          bomb.explodeAt = nowMs + 30000; // Official SF2 Blasting: 30 seconds bomb timer!
          bomb.planterId = plantingNow.id;
          bomb.plantingPlayerId = null;
          bomb.plantProgress = 0;
          plantingNow.hasC4 = false;
          plantingNow.stats.plants += 1;
          sfx.announce('Bomb has been planted!', true);
          this.showBanner(`C4 已安裝於 ${activeSite} 點！`, '30 秒後引爆！藍隊請按住 E 拆除（7 秒）！', 3000);
          this.net.broadcast({ type: 'sfx_event', kind: 'c4_plant', x: bomb.x, y: bomb.y, z: bomb.z, extra: activeSite });
        }
      } else {
        bomb.plantingPlayerId = null;
        bomb.plantProgress = 0;
      }
    } else if (!bomb.defused && !bomb.exploded) {
      const remSec = (bomb.explodeAt - nowMs) / 1000;
      const beepInterval = remSec < 5 ? 250 : remSec < 12 ? 550 : 1000;
      if (nowMs - this.lastC4BeepAt >= beepInterval) {
        this.lastC4BeepAt = nowMs;
        sfx.playC4Beep(remSec < 7);
        this.net.broadcast({ type: 'sfx_event', kind: 'c4_beep', x: bomb.x, y: bomb.y, z: bomb.z });
      }
      if (remSec <= 15 && bgm.getTrack() !== 'climax') {
        bgm.setTrack('climax');
      }

      // Check Blue defender holding E near C4 (Official SF2 Blasting: 7.0s defuse timer!)
      let defuser: PlayerState | null = null;
      for (const p of all) {
        if (!p.alive || p.team !== 'bravo') continue;
        const eHeld = p.id === this.net.localPlayerId ? this.localEHeld : Boolean(this.remoteEHeld.get(p.id));
        if (eHeld && Math.hypot(p.x - bomb.x, p.y - bomb.y, p.z - bomb.z) <= 2.9) {
          defuser = p;
          break;
        }
      }

      if (defuser) {
        defuser.vx = 0;
        defuser.vz = 0;
        bomb.defusingPlayerId = defuser.id;
        bomb.defuseProgress = Math.min(1, bomb.defuseProgress + dt / 7.0);
        if (bomb.defuseProgress >= 1) {
          bomb.defused = true;
          bomb.defusingPlayerId = null;
          defuser.stats.defuses += 1;
          sfx.announce('Bomb has been defused!', true);
          this.endRound('bravo', `${defuser.name} 成功拆除 C4！`);
          return;
        }
      } else {
        bomb.defusingPlayerId = null;
        bomb.defuseProgress = 0;
      }

      if (nowMs >= bomb.explodeAt) {
        bomb.exploded = true;
        const planter = bomb.planterId ? this.players.get(bomb.planterId) ?? null : null;
        this.detonateExplosion(bomb.x, bomb.y, bomb.z, 14, planter, 'c4', 'standard', true);
        this.endRound('alpha', 'C4 引爆成功！紅隊獲勝！');
      }
    }
  }

  private checkWinConditions(): void {
    if (this.match.phase !== 'playing') return;
    const mode = getModeDef(this.rules.mode);
    const all = this.getAllPlayers();

    if (mode.isRoundBased) {
      const alphaAlive = all.filter((p) => p.team === 'alpha' && p.alive).length;
      const bravoAlive = all.filter((p) => p.team === 'bravo' && p.alive).length;
      const alphaTotal = all.filter((p) => p.team === 'alpha').length;
      const bravoTotal = all.filter((p) => p.team === 'bravo').length;

      if (alphaTotal > 0 && bravoTotal > 0) {
        if (bravoAlive === 0) {
          this.endRound('alpha', '藍隊全滅 — 紅隊獲勝！');
        } else if (alphaAlive === 0 && !(mode.usesBomb && this.match.bomb.planted)) {
          this.endRound('bravo', '紅隊全滅 — 藍隊獲勝！');
        }
      }
    } else {
      if (this.match.alphaScore >= this.rules.tdmKillTarget || this.match.bravoScore >= this.rules.tdmKillTarget) {
        this.finishMatch();
      }
    }
  }

  private endRound(winner: Team | 'draw', reason: string): void {
    if (this.match.phase === 'round_end' || this.match.phase === 'match_end') return;
    this.match.phase = 'round_end';
    this.match.phaseEndsAt = Date.now() + 4200;
    if (winner === 'alpha') this.match.alphaScore += 1;
    if (winner === 'bravo') this.match.bravoScore += 1;

    const lp = this.getLocalPlayer();
    const won = winner === lp.team;
    bgm.setTrack(won ? 'victory' : 'defeat');
    this.showBanner(
      winner === 'draw' ? 'ROUND DRAW' : winner === 'alpha' ? 'ALPHA TEAM WINS!' : 'BRAVO TEAM WINS!',
      reason,
      4000
    );
    this.broadcastSnapshot();
  }

  private finishMatch(): void {
    this.match.phase = 'match_end';
    const winner: Team | 'draw' =
      this.match.alphaScore > this.match.bravoScore
        ? 'alpha'
        : this.match.bravoScore > this.match.alphaScore
        ? 'bravo'
        : 'draw';
    this.match.winnerTeam = winner;

    if (document.pointerLockElement) document.exitPointerLock();
    const lp = this.getLocalPlayer();
    bgm.setTrack(winner === lp.team ? 'victory' : 'defeat');
    sfx.announce(winner === lp.team ? 'Mission accomplished!' : 'Mission failed!', true);

    this.broadcastSnapshot();
    this.onMatchEnd?.(winner, this.getAllPlayers());
  }

  // ==================== CHARACTER RIGS ====================

  private syncCharacterRigs(timeSec: number, nowMs: number): void {
    const lpId = this.net.localPlayerId;
    const seen = new Set<string>();

    for (const p of this.players.values()) {
      if (p.id === lpId) continue;
      seen.add(p.id);
      let rig = this.rigs.get(p.id);
      if (!rig || rig.characterId !== p.character || rig.team !== p.team) {
        if (rig) this.scene.remove(rig.root);
        rig = buildCharacterRig(p.character, p.team);
        this.scene.add(rig.root);
        this.rigs.set(p.id, rig);
      }
      setRigWeapon(rig, p.activeWeapon, p.activeSkin);
      rig.root.position.set(p.x, p.y, p.z);
      rig.root.rotation.y = p.yaw;
      const spd = Math.hypot(p.vx, p.vz);
      animateCharacterRig(rig, spd, p.crouching, p.pitch, p.alive, timeSec, p.spawnShieldUntil > nowMs);
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(rig.root);
        this.rigs.delete(id);
      }
    }
  }

  private removePlayerRig(id: string): void {
    const rig = this.rigs.get(id);
    if (rig) {
      this.scene.remove(rig.root);
      this.rigs.delete(id);
    }
  }

  // ==================== NETWORKING & SNAPSHOTS ====================

  private buildSnapshot(): NetSnapshot {
    return {
      tick: ++this.tickCount,
      serverTime: Date.now(),
      rules: this.rules,
      match: this.match,
      players: this.getAllPlayers().map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        isBot: p.isBot,
        isHost: p.isHost,
        pingMs: this.net.getPlayerPing(p.id),
        character: p.character,
        rankIndex: p.rankIndex,
        alive: p.alive,
        hp: p.hp,
        maxHp: p.maxHp,
        spawnShieldUntil: p.spawnShieldUntil,
        respawnAt: p.respawnAt,
        x: p.x,
        y: p.y,
        z: p.z,
        vx: p.vx,
        vy: p.vy,
        vz: p.vz,
        yaw: p.yaw,
        pitch: p.pitch,
        crouching: p.crouching,
        sprinting: p.sprinting,
        scoped: p.scoped,
        activeWeapon: p.activeWeapon,
        activeSkin: p.activeSkin,
        slots: p.slots,
        hasC4: p.hasC4,
        stats: p.stats,
      })),
      glassUpdates:
        this.glassTiles.length > 0
          ? this.glassTiles
              .filter((t) => t.broken || t.hp < t.maxHp || t.stepGlow > 0.04)
              .map((t) => ({ id: t.id, hp: t.hp, broken: t.broken, stepGlow: Math.round(t.stepGlow * 100) / 100 }))
          : undefined,
      mysteryBoxes: this.mysteryBoxes.map((m) => ({ id: m.id, x: m.x, y: m.y, z: m.z, active: m.active })),
      bouncePads: this.bouncePads.map((b) => ({ id: b.id, x: b.x, y: b.y, z: b.z })),
      projectiles: this.projectiles.map((pr) => ({
        id: pr.id,
        kind: pr.kind,
        x: pr.x,
        y: pr.y,
        z: pr.z,
        vx: pr.vx,
        vy: pr.vy,
        vz: pr.vz,
        ownerId: pr.ownerId,
        skinId: pr.skinId,
      })),
    };
  }

  private broadcastSnapshot(): void {
    if (this.net.role !== 'host') return;
    this.net.broadcast({ type: 'snapshot', snapshot: this.buildSnapshot() });
  }

  private applySnapshotOnClient(snap: NetSnapshot): void {
    const prevMap = this.rules.map;
    const prevMode = this.rules.mode;
    const prevPhase = this.match.phase;
    const prevRound = this.match.roundNumber;

    this.rules = snap.rules;
    this.match = snap.match;

    if (this.rules.map !== prevMap || this.rules.mode !== prevMode) {
      this.rebuildMap(this.rules.map);
    }

    // Reset glass tiles cleanly on new round!
    if (this.match.roundNumber !== prevRound) {
      for (const t of this.glassTiles) {
        t.hp = this.rules.glassHp;
        t.maxHp = this.rules.glassHp;
        t.broken = false;
        t.stepGlow = 0;
      }
      bgm.setTrack('countdown');
    }

    if (this.match.suddenDeath && bgm.getTrack() !== 'climax' && this.match.phase === 'playing') {
      bgm.setTrack('climax');
    }
    if (prevPhase !== 'match_end' && this.match.phase === 'match_end') {
      if (document.pointerLockElement) document.exitPointerLock();
      this.onMatchEnd?.(this.match.winnerTeam ?? 'draw', this.getAllPlayers());
    }

    // Sync glass updates
    if (this.glassTiles.length > 0) {
      const updatedIds = new Set<number>();
      if (snap.glassUpdates) {
        for (const u of snap.glassUpdates) {
          updatedIds.add(u.id);
          const t = this.glassTiles[u.id];
          if (t) {
            t.hp = u.hp;
            t.broken = u.broken;
            t.stepGlow = u.stepGlow;
          }
        }
      }
      for (const t of this.glassTiles) {
        if (!updatedIds.has(t.id) && t.stepGlow > 0) {
          t.stepGlow = 0;
        }
      }
    }

    if (snap.mysteryBoxes) {
      for (const mb of snap.mysteryBoxes) {
        const localMb = this.mysteryBoxes.find((m) => m.id === mb.id);
        if (localMb) localMb.active = mb.active;
      }
    }
    if (snap.bouncePads) {
      for (const bp of snap.bouncePads) {
        const localBp = this.bouncePads.find((b) => b.id === bp.id);
        if (localBp) {
          localBp.x = bp.x;
          localBp.y = bp.y;
          localBp.z = bp.z;
        }
      }
    }
    if (snap.projectiles) {
      this.projectiles = snap.projectiles.map((p) => ({ ...p, createdAt: Date.now(), fuseSec: 3, bounces: 0 }));
    }

    // Sync players
    const seenIds = new Set<string>();
    const localId = this.net.localPlayerId;
    for (const sp of snap.players) {
      seenIds.add(sp.id);
      let p = this.players.get(sp.id);
      const wasAlive = p?.alive ?? false;
      if (!p) {
        p = {
          ...sp,
          connected: true,
          grounded: true,
          loadout: { ...this.loadout },
          ammoInMag: {},
          ammoReserve: {},
        };
        this.refillAllAmmo(p);
        this.players.set(sp.id, p);
      }

      p.name = sp.name;
      p.team = sp.team;
      p.isBot = sp.isBot;
      p.isHost = sp.isHost;
      p.pingMs = sp.pingMs;
      p.character = sp.character;
      p.rankIndex = sp.rankIndex;
      p.alive = sp.alive;
      p.hp = sp.hp;
      p.maxHp = sp.maxHp;
      p.spawnShieldUntil = sp.spawnShieldUntil;
      p.respawnAt = sp.respawnAt;
      p.hasC4 = sp.hasC4;
      p.stats = sp.stats;

      if (sp.id === localId) {
        // Authoritative spawn / teleport / weapon grants (e.g. Mystery Box reward!)
        const grantedNewSlot =
          sp.slots[1] !== p.slots[1] ||
          sp.slots[4] !== p.slots[4] ||
          sp.slots[5] !== p.slots[5];
        p.slots = sp.slots;
        if (grantedNewSlot || (!wasAlive && sp.alive) || prevRound !== this.match.roundNumber) {
          p.activeWeapon = sp.activeWeapon;
          p.activeSkin = p.loadout.weaponSkins[sp.activeWeapon] ?? p.loadout.defaultSkin;
          this.refillAllAmmo(p);
        }
        if ((!wasAlive && sp.alive) || prevPhase === 'lobby' || this.match.phase === 'countdown') {
          p.x = sp.x;
          p.y = sp.y;
          p.z = sp.z;
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
          this.controller.yaw = sp.yaw;
          this.controller.pitch = sp.pitch;
        }
      } else {
        p.vx = sp.vx;
        p.vy = sp.vy;
        p.vz = sp.vz;
        p.crouching = sp.crouching;
        p.sprinting = sp.sprinting;
        p.scoped = sp.scoped;
        p.activeWeapon = sp.activeWeapon;
        p.activeSkin = sp.activeSkin;
        this.interpTargets.set(sp.id, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, pitch: sp.pitch });
      }
    }

    for (const id of Array.from(this.players.keys())) {
      if (!seenIds.has(id) && id !== localId) {
        this.removePlayerRig(id);
        this.players.delete(id);
      }
    }

    if (prevPhase !== this.match.phase) {
      this.onLobbyUpdate?.();
    }
  }

  private handlePacket(pkt: NetPacket): void {
    if (this.net.role === 'host') {
      if (pkt.type === 'hello') {
        // Assign joining client to smaller team unless preferred
        const alphaCount = this.getAllPlayers().filter((p) => !p.isBot && p.team === 'alpha').length;
        const bravoCount = this.getAllPlayers().filter((p) => !p.isBot && p.team === 'bravo').length;
        const team: Team = pkt.preferredTeam ?? (alphaCount <= bravoCount ? 'alpha' : 'bravo');
        const mode = getModeDef(this.rules.mode);
        const slots = mode.buildSlots(pkt.loadout, this.rules, team);
        const activeW = mode.getStartWeapon(slots);
        const player: PlayerState = {
          id: pkt.playerId,
          name: pkt.name || '連線隊員',
          team,
          isBot: false,
          isHost: false,
          connected: true,
          pingMs: 12,
          character: pkt.character,
          rankIndex: pkt.rankIndex,
          loadout: pkt.loadout,
          alive: false,
          hp: this.rules.maxHp,
          maxHp: this.rules.maxHp,
          spawnShieldUntil: 0,
          respawnAt: 0,
          x: 0,
          y: 16,
          z: 16,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: 0,
          pitch: 0,
          crouching: false,
          sprinting: false,
          scoped: false,
          grounded: true,
          activeWeapon: activeW,
          activeSkin: pkt.loadout.weaponSkins[activeW] ?? pkt.loadout.defaultSkin,
          slots,
          ammoInMag: {},
          ammoReserve: {},
          hasC4: false,
          stats: createEmptyStats(),
        };
        this.refillAllAmmo(player);
        this.players.set(player.id, player);
        if (this.match.phase === 'playing' || this.match.phase === 'countdown') {
          this.spawnPlayer(player, 0);
        }
        this.pushSystemChat(`${player.name} 加入了戰局！`);
        this.net.sendToPlayer(player.id, {
          type: 'welcome',
          assignedId: player.id,
          roomCode: this.net.roomCode,
          rules: this.rules,
          snapshot: this.buildSnapshot(),
        });
        this.broadcastSnapshot();
        this.onLobbyUpdate?.();
      } else if (pkt.type === 'client_state') {
        const p = this.players.get(pkt.playerId);
        if (p && p.alive) {
          p.x = pkt.x;
          p.y = pkt.y;
          p.z = pkt.z;
          p.vx = pkt.vx;
          p.vy = pkt.vy;
          p.vz = pkt.vz;
          p.yaw = pkt.yaw;
          p.pitch = pkt.pitch;
          p.crouching = pkt.crouching;
          p.sprinting = pkt.sprinting;
          p.scoped = pkt.scoped;
          p.grounded = pkt.grounded;
          p.activeWeapon = pkt.activeWeapon;
          p.activeSkin = pkt.activeSkin;
          this.remoteEHeld.set(pkt.playerId, pkt.eHeld);
        }
      } else if (pkt.type === 'client_fire') {
        const p = this.players.get(pkt.playerId);
        if (p && p.alive) {
          const lp = this.getLocalPlayer();
          sfx.playWeaponFire(pkt.weaponId, pkt.skinId, Math.hypot(p.x - lp.x, p.y - lp.y, p.z - lp.z));
          this.resolveFireAuthoritative(p, {
            origin: new THREE.Vector3(pkt.ox, pkt.oy, pkt.oz),
            dir: new THREE.Vector3(pkt.dx, pkt.dy, pkt.dz),
            weaponId: pkt.weaponId,
            skinId: pkt.skinId,
            spreadRad: pkt.spreadRad,
            heavyMelee: pkt.heavyMelee,
          });
        }
      } else if (pkt.type === 'client_cosmetics') {
        const p = this.players.get(pkt.playerId);
        if (p) {
          p.name = pkt.name;
          p.character = pkt.character;
          p.rankIndex = pkt.rankIndex;
          p.loadout = pkt.loadout;
          if (pkt.team && this.match.phase === 'lobby') p.team = pkt.team;
          p.activeSkin = p.loadout.weaponSkins[p.activeWeapon] ?? p.loadout.defaultSkin;
          this.broadcastSnapshot();
          this.onLobbyUpdate?.();
        }
      } else if (pkt.type === 'chat') {
        this.pushChat(pkt.message);
        this.net.broadcast(pkt);
      }
      return;
    }

    // Client handling
    if (pkt.type === 'welcome') {
      this.applySnapshotOnClient(pkt.snapshot);
      this.onLobbyUpdate?.();
    } else if (pkt.type === 'snapshot') {
      this.applySnapshotOnClient(pkt.snapshot);
    } else if (pkt.type === 'rules_update') {
      const prevMap = this.rules.map;
      this.rules = pkt.rules;
      if (this.rules.map !== prevMap) this.rebuildMap(this.rules.map);
      this.onLobbyUpdate?.();
    } else if (pkt.type === 'start_match') {
      this.rebuildMap(this.rules.map);
      bgm.setTrack('countdown');
      sfx.announce('Mission start!', true);
      this.onLobbyUpdate?.();
    } else if (pkt.type === 'return_lobby') {
      this.returnToLobby(true);
    } else if (pkt.type === 'tracer') {
      if (pkt.event.shooterId !== this.net.localPlayerId) {
        const lp = this.getLocalPlayer();
        const dist = Math.hypot(pkt.event.fromX - lp.x, pkt.event.fromY - lp.y, pkt.event.fromZ - lp.z);
        sfx.playWeaponFire(pkt.event.weaponId, pkt.event.skinId, dist);
      }
      this.effects.spawnTracer(pkt.event);
    } else if (pkt.type === 'explosion') {
      this.effects.spawnExplosion(pkt.event);
      const lp = this.getLocalPlayer();
      sfx.playExplosion(Math.hypot(pkt.event.x - lp.x, pkt.event.y - lp.y, pkt.event.z - lp.z), pkt.event.isC4);
    } else if (pkt.type === 'kill') {
      this.registerKillEvent(pkt.event);
    } else if (pkt.type === 'hit_confirm') {
      this.triggerLocalHitFeedback(pkt.headshot, pkt.killed);
    } else if (pkt.type === 'sfx_event') {
      const lp = this.getLocalPlayer();
      const dist = Math.hypot(pkt.x - lp.x, pkt.y - lp.y, pkt.z - lp.z);
      if (pkt.kind === 'glass_crack') sfx.playGlassCrack(pkt.extra === '2' ? 2 : 1, dist);
      else if (pkt.kind === 'glass_shatter') sfx.playGlassShatter(dist);
      else if (pkt.kind === 'bounce') {
        sfx.playBouncePad();
        this.effects.spawnBounceAirflow(pkt.x, pkt.y, pkt.z);
      } else if (pkt.kind === 'mystery' && pkt.extra === this.net.localPlayerId) {
        sfx.playMysteryPickup();
      } else if (pkt.kind === 'c4_plant') {
        sfx.announce('Bomb has been planted!', true);
      } else if (pkt.kind === 'c4_beep') {
        sfx.playC4Beep(false);
      }
    } else if (pkt.type === 'chat') {
      this.pushChat(pkt.message);
      if (pkt.message.isRadio) sfx.playRadioSquelch();
    }
  }

  // ==================== CHAT ====================

  public sendChat(text: string, isRadio = false): void {
    const clean = text.trim();
    if (!clean) return;
    const lp = this.getLocalPlayer();
    const msg: ChatMessage = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      senderName: lp.name,
      senderTeam: lp.team,
      text: clean,
      isRadio,
      timestamp: Date.now(),
    };
    this.pushChat(msg);
    if (this.net.role === 'host') this.net.broadcast({ type: 'chat', message: msg });
    else if (this.net.role === 'client') this.net.sendToHost({ type: 'chat', message: msg });
  }

  public pushSystemChat(text: string): void {
    this.pushChat({
      id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      senderName: '系統',
      senderTeam: null,
      text,
      isSystem: true,
      timestamp: Date.now(),
    });
  }

  private pushChat(msg: ChatMessage): void {
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 24) this.chatMessages.shift();
    this.onChatUpdate?.();
  }
}
