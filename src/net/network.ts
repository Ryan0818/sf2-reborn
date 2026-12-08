import Peer, { DataConnection } from 'peerjs';
import {
  CharacterId,
  ChatMessage,
  ExplosionEvent,
  GameRules,
  KillEvent,
  LoadoutConfig,
  NetSnapshot,
  SkinId,
  Team,
  TracerEvent,
  WeaponId,
} from '../types';

export type NetRole = 'solo' | 'host' | 'client';
export type TransportMode = 'offline' | 'webrtc' | 'local_relay';

export type NetPacket =
  | {
      type: 'hello';
      playerId: string;
      name: string;
      character: CharacterId;
      rankIndex: number;
      loadout: LoadoutConfig;
      preferredTeam?: Team;
    }
  | {
      type: 'welcome';
      assignedId: string;
      roomCode: string;
      rules: GameRules;
      snapshot: NetSnapshot;
    }
  | {
      type: 'snapshot';
      snapshot: NetSnapshot;
    }
  | {
      type: 'client_state';
      playerId: string;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
      pitch: number;
      crouching: boolean;
      sprinting: boolean;
      scoped: boolean;
      grounded: boolean;
      activeWeapon: WeaponId;
      activeSkin: SkinId;
      eHeld: boolean;
    }
  | {
      type: 'client_fire';
      playerId: string;
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
      weaponId: WeaponId;
      skinId: SkinId;
      spreadRad: number;
      heavyMelee?: boolean;
    }
  | {
      type: 'client_cosmetics';
      playerId: string;
      name: string;
      character: CharacterId;
      rankIndex: number;
      loadout: LoadoutConfig;
      team?: Team;
    }
  | {
      type: 'tracer';
      event: TracerEvent;
    }
  | {
      type: 'explosion';
      event: ExplosionEvent;
    }
  | {
      type: 'kill';
      event: KillEvent;
    }
  | {
      type: 'hit_confirm';
      targetPlayerId: string;
      headshot: boolean;
      killed: boolean;
      damage: number;
    }
  | {
      type: 'sfx_event';
      kind: 'glass_crack' | 'glass_shatter' | 'bounce' | 'stomp' | 'mystery' | 'c4_plant' | 'c4_defuse' | 'c4_beep';
      x: number;
      y: number;
      z: number;
      extra?: string;
    }
  | {
      type: 'chat';
      message: ChatMessage;
    }
  | {
      type: 'rules_update';
      rules: GameRules;
    }
  | {
      type: 'start_match';
    }
  | {
      type: 'return_lobby';
    }
  | {
      type: 'ping';
      t: number;
      fromId: string;
    }
  | {
      type: 'pong';
      t: number;
      toId: string;
    };

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export function generateRoomCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `SF2-${digits}`;
}

function toPeerId(roomCode: string): string {
  const clean = roomCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return `sf2reborn-${clean}`;
}

export class NetworkManager {
  public role: NetRole = 'solo';
  public transport: TransportMode = 'offline';
  public roomCode = '';
  public localPlayerId = `p_${Math.random().toString(36).slice(2, 9)}`;
  public pingMs = 0;
  public statusText = '離線單機 / 準備連線';

  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private clientConns = new Map<string, DataConnection>(); // peerId -> conn
  private peerToPlayerId = new Map<string, string>();
  private playerPingMap = new Map<string, number>();

  // Local same-browser BroadcastChannel fallback (seamless when PeerJS broker is blocked or offline!)
  private bc: BroadcastChannel | null = null;
  private bcClients = new Set<string>();
  private pingTimerId: number | null = null;

  public onPacket?: (packet: NetPacket, fromPeerOrId: string) => void;
  public onPeerDisconnected?: (playerId: string) => void;
  public onStatusChange?: (status: string, transport: TransportMode) => void;

  public getInviteUrl(): string {
    if (!this.roomCode) return window.location.href;
    const u = new URL(window.location.href);
    u.searchParams.set('room', this.roomCode);
    return u.toString();
  }

  public getPlayerPing(playerId: string): number {
    if (playerId === this.localPlayerId) return this.pingMs;
    return this.playerPingMap.get(playerId) ?? 0;
  }

  public async hostRoom(customCode?: string): Promise<string> {
    this.disconnect();
    this.role = 'host';
    this.roomCode = (customCode || generateRoomCode()).toUpperCase();
    this.pingMs = 0;
    this.setStatus(`正在建立跨網房間 ${this.roomCode}...`, 'offline');

    // Always open same-browser BroadcastChannel listener as bonus instant local bridge!
    this.setupLocalRelayHost(this.roomCode);

    // Primary: PeerJS WebRTC cloud signaling with multi-STUN!
    const peerId = toPeerId(this.roomCode);
    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('PeerJS broker timeout')), 6500);
        const peer = new Peer(peerId, {
          debug: 0,
          config: { iceServers: ICE_SERVERS },
        });
        this.peer = peer;

        peer.on('open', () => {
          clearTimeout(timeout);
          this.setStatus(`房主已就緒（WebRTC 跨網直連）`, 'webrtc');
          resolve();
        });

        peer.on('connection', (conn) => {
          this.registerClientConn(conn);
        });

        peer.on('error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });
    } catch {
      // Fallback cleanly to local relay while keeping room playable!
      this.setStatus(`房主已就緒（本機跨分頁直連模式）`, 'local_relay');
    }

    this.startPingLoop();
    return this.roomCode;
  }

  public async joinRoom(
    code: string,
    helloInfo: {
      name: string;
      character: CharacterId;
      rankIndex: number;
      loadout: LoadoutConfig;
      preferredTeam?: Team;
    }
  ): Promise<boolean> {
    this.disconnect();
    this.role = 'client';
    this.roomCode = code.trim().toUpperCase();
    if (!this.roomCode.startsWith('SF2-') && /^\d{4}$/.test(this.roomCode)) {
      this.roomCode = `SF2-${this.roomCode}`;
    }
    this.setStatus(`正在連線至房間 ${this.roomCode}...`, 'offline');

    const helloPacket: NetPacket = {
      type: 'hello',
      playerId: this.localPlayerId,
      ...helloInfo,
    };

    // Attempt 1: Quick same-browser local relay handshake (150ms check so dual-tab is instant if same browser!)
    const localConnected = await this.tryJoinLocalRelay(this.roomCode, helloPacket);
    if (localConnected) {
      this.setStatus(`已連線房間 ${this.roomCode}（本機跨分頁通道）`, 'local_relay');
      this.startPingLoop();
      return true;
    }

    // Attempt 2: Real Cross-Network PeerJS WebRTC P2P connection!
    const hostPeerId = toPeerId(this.roomCode);
    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('WebRTC connection timeout')), 9000);
        const peer = new Peer({
          debug: 0,
          config: { iceServers: ICE_SERVERS },
        });
        this.peer = peer;

        peer.on('open', () => {
          const conn = peer.connect(hostPeerId, { reliable: true });
          this.hostConn = conn;
          conn.on('open', () => {
            clearTimeout(timeout);
            this.setStatus(`已連線房間 ${this.roomCode}（WebRTC 跨網 P2P）`, 'webrtc');
            conn.send(helloPacket);
            resolve();
          });
          conn.on('data', (data) => {
            this.handleIncoming(data as NetPacket, hostPeerId);
          });
          conn.on('close', () => {
            this.setStatus('與房主斷線', 'offline');
            this.onPeerDisconnected?.('host');
          });
          conn.on('error', (err) => {
            clearTimeout(timeout);
            reject(err);
          });
        });

        peer.on('error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      this.startPingLoop();
      return true;
    } catch {
      this.setStatus(`找不到房間 ${this.roomCode} 或網路無法穿透`, 'offline');
      this.disconnect();
      return false;
    }
  }

  private setupLocalRelayHost(roomCode: string): void {
    if (typeof BroadcastChannel === 'undefined') return;
    this.bc = new BroadcastChannel(`sf2reborn_room_${roomCode}`);
    this.bc.onmessage = (ev) => {
      const msg = ev.data as { from: string; to?: string; packet: NetPacket };
      if (!msg || msg.from === this.localPlayerId) return;
      if (msg.to && msg.to !== 'host' && msg.to !== this.localPlayerId) return;
      if (msg.packet.type === 'hello') {
        this.bcClients.add(msg.packet.playerId);
      }
      this.handleIncoming(msg.packet, msg.from);
    };
  }

  private tryJoinLocalRelay(roomCode: string, helloPacket: NetPacket): Promise<boolean> {
    if (typeof BroadcastChannel === 'undefined') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      const ch = new BroadcastChannel(`sf2reborn_room_${roomCode}`);
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          ch.close();
          resolve(false);
        }
      }, 450);

      ch.onmessage = (ev) => {
        const msg = ev.data as { from: string; to?: string; packet: NetPacket };
        if (!msg || msg.from === this.localPlayerId) return;
        if (msg.to && msg.to !== this.localPlayerId) return;
        if (!settled && msg.packet.type === 'welcome') {
          settled = true;
          clearTimeout(timer);
          this.bc = ch;
          this.handleIncoming(msg.packet, msg.from);
          resolve(true);
        } else if (settled) {
          this.handleIncoming(msg.packet, msg.from);
        }
      };

      ch.postMessage({ from: this.localPlayerId, to: 'host', packet: helloPacket });
    });
  }

  private registerClientConn(conn: DataConnection): void {
    conn.on('open', () => {
      this.clientConns.set(conn.peer, conn);
    });
    conn.on('data', (data) => {
      const pkt = data as NetPacket;
      if (pkt.type === 'hello') {
        this.peerToPlayerId.set(conn.peer, pkt.playerId);
      }
      this.handleIncoming(pkt, conn.peer);
    });
    conn.on('close', () => {
      const pid = this.peerToPlayerId.get(conn.peer);
      this.clientConns.delete(conn.peer);
      this.peerToPlayerId.delete(conn.peer);
      if (pid) this.onPeerDisconnected?.(pid);
    });
  }

  private handleIncoming(pkt: NetPacket, from: string): void {
    if (pkt.type === 'ping') {
      const pong: NetPacket = { type: 'pong', t: pkt.t, toId: pkt.fromId };
      if (this.role === 'host') {
        this.sendToPlayer(pkt.fromId, pong);
      } else {
        this.sendToHost(pong);
      }
      return;
    }
    if (pkt.type === 'pong') {
      const rtt = Math.max(1, Math.round(performance.now() - pkt.t));
      if (this.role === 'client') {
        this.pingMs = rtt;
      } else {
        this.playerPingMap.set(pkt.toId, rtt);
      }
      return;
    }
    this.onPacket?.(pkt, from);
  }

  public sendToHost(packet: NetPacket): void {
    if (this.role !== 'client') return;
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(packet);
    } else if (this.bc) {
      this.bc.postMessage({ from: this.localPlayerId, to: 'host', packet });
    }
  }

  public sendToPlayer(playerId: string, packet: NetPacket): void {
    if (this.role !== 'host') return;
    for (const [peerId, pid] of this.peerToPlayerId.entries()) {
      if (pid === playerId) {
        const c = this.clientConns.get(peerId);
        if (c && c.open) c.send(packet);
      }
    }
    if (this.bc && this.bcClients.has(playerId)) {
      this.bc.postMessage({ from: this.localPlayerId, to: playerId, packet });
    }
  }

  public broadcast(packet: NetPacket): void {
    if (this.role !== 'host') return;
    for (const c of this.clientConns.values()) {
      if (c.open) c.send(packet);
    }
    if (this.bc && this.bcClients.size > 0) {
      this.bc.postMessage({ from: this.localPlayerId, packet });
    }
  }

  private startPingLoop(): void {
    if (this.pingTimerId !== null) clearInterval(this.pingTimerId);
    this.pingTimerId = window.setInterval(() => {
      if (this.role === 'client') {
        this.sendToHost({ type: 'ping', t: performance.now(), fromId: this.localPlayerId });
      }
    }, 1500);
  }

  private setStatus(text: string, mode: TransportMode): void {
    this.statusText = text;
    this.transport = mode;
    this.onStatusChange?.(text, mode);
  }

  public disconnect(): void {
    if (this.pingTimerId !== null) {
      clearInterval(this.pingTimerId);
      this.pingTimerId = null;
    }
    for (const c of this.clientConns.values()) {
      try { c.close(); } catch { /* ignore */ }
    }
    this.clientConns.clear();
    this.peerToPlayerId.clear();
    this.bcClients.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch { /* ignore */ }
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch { /* ignore */ }
      this.peer = null;
    }
    if (this.bc) {
      try { this.bc.close(); } catch { /* ignore */ }
      this.bc = null;
    }
    this.role = 'solo';
    this.transport = 'offline';
    this.pingMs = 0;
  }
}
