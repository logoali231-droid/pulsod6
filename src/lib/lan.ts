import type { Character, PartyState } from '../types';
import { uid } from './dice';

/**
 * Mesa na mesma rede, sem servidor.
 *
 * Usa WebRTC só com candidatos locais (sem STUN/TURN), então os aparelhos
 * precisam estar na mesma rede Wi-Fi. A troca inicial é feita à mão: o
 * narrador cria um convite e o jogador devolve um código de resposta.
 * O narrador (host) aceita vários jogadores e repassa as mensagens entre eles
 * (relay), sem devolver ao remetente. O mural entre abas usa BroadcastChannel.
 */

export type LanMessage =
  | { type: 'chat'; id: string; author: string; text: string; at: number }
  | { type: 'roll'; id: string; author: string; label: string; detail: string; ok: boolean; at: number }
  | {
      type: 'snapshot';
      id: string;
      author: string;
      chars: Character[];
      /** Estado da mesa; opcional para compatibilidade com versões antigas. */
      party?: PartyState;
      at: number;
    };

interface PeersControl {
  type: 'peers';
  count: number;
  at: number;
}

type WireMessage = LanMessage | PeersControl;

export interface MeshState {
  status: 'off' | 'waiting' | 'connected' | 'closed' | 'error';
  role: 'host' | 'guest' | null;
  note: string;
  /** Total de dispositivos na mesa (o host conta a si mesmo). */
  peers: number;
  /** Existe um convite/resposta aguardando troca manual. */
  pending: boolean;
}

interface CodePayload {
  type: string;
  sdp: string;
  /** Id estável do jogador, para o host não duplicar conexão. */
  peerId?: string;
}

interface HostPeer {
  id: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
}

interface GuestConn {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
}

function encode(desc: RTCSessionDescription, peerId?: string): string {
  const payload: CodePayload = {
    type: desc.type,
    sdp: desc.sdp ?? '',
    ...(peerId ? { peerId } : {}),
  };
  return btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
}

function decode(code: string): CodePayload {
  // Aceita código com quebras de linha/espaços vindos de mensageiros.
  const clean = code.replace(/\s+/g, '');
  const json = decodeURIComponent(escape(atob(clean)));
  const parsed = JSON.parse(json) as Partial<CodePayload>;
  if (!parsed.type || !parsed.sdp) throw new Error('código inválido');
  return {
    type: parsed.type,
    sdp: parsed.sdp,
    peerId: typeof parsed.peerId === 'string' ? parsed.peerId : undefined,
  };
}

function parseWire(data: unknown): WireMessage | null {
  try {
    const msg = JSON.parse(String(data)) as WireMessage;
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return null;
    return msg;
  } catch {
    return null;
  }
}

/** Sem STUN/TURN, o SDP precisa ter ao menos um candidato local (Wi-Fi). */
function temCandidatoLocal(desc: RTCSessionDescription | null): boolean {
  return !!desc?.sdp && /(^|\r?\n)a=candidate:/.test(desc.sdp);
}

function isLanMessage(msg: WireMessage): msg is LanMessage {
  if (msg.type === 'chat') {
    return typeof msg.id === 'string' && typeof msg.author === 'string' && typeof msg.text === 'string';
  }
  if (msg.type === 'roll') {
    return (
      typeof msg.id === 'string' &&
      typeof msg.author === 'string' &&
      typeof msg.label === 'string' &&
      typeof msg.detail === 'string'
    );
  }
  if (msg.type === 'snapshot') {
    return typeof msg.id === 'string' && typeof msg.author === 'string' && Array.isArray(msg.chars);
  }
  return false;
}

function closePc(pc: RTCPeerConnection | null, dc: RTCDataChannel | null) {
  if (dc) {
    dc.onopen = null;
    dc.onclose = null;
    dc.onmessage = null;
    try {
      dc.close();
    } catch {
      /* ignora */
    }
  }
  if (pc) {
    pc.onconnectionstatechange = null;
    pc.ondatachannel = null;
    pc.onicecandidate = null;
    try {
      pc.close();
    } catch {
      /* ignora */
    }
  }
}

/**
 * Coleta ICE completa: espera `icegatheringstatechange === complete` ou o
 * candidato nulo final; antes ficava só no estado e podia cortar candidatos.
 */
function waitIce(pc: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer !== undefined) clearTimeout(timer);
      pc.removeEventListener('icecandidate', onCandidate);
      pc.removeEventListener('icegatheringstatechange', onState);
      resolve();
    };
    const onCandidate = (ev: RTCPeerConnectionIceEvent) => {
      if (!ev.candidate) finish();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    pc.addEventListener('icecandidate', onCandidate);
    pc.addEventListener('icegatheringstatechange', onState);
    // Alguns navegadores não disparam o candidato nulo; o timeout evita travar.
    timer = setTimeout(finish, 4000);
  });
}

class Mesh {
  private listeners = new Set<(s: MeshState) => void>();
  private inbox = new Set<(m: LanMessage) => void>();
  private role: 'host' | 'guest' | null = null;
  private hostPeers = new Map<string, HostPeer>();
  private pendingOffer: HostPeer | null = null;
  private guest: GuestConn | null = null;
  /** Id do jogador nesta aba: reconectar não cria um "jogador repetido". */
  private clientId = uid('peer');
  state: MeshState = { status: 'off', role: null, note: '', peers: 0, pending: false };

  subscribe(fn: (s: MeshState) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onMessage(fn: (m: LanMessage) => void) {
    this.inbox.add(fn);
    return () => this.inbox.delete(fn);
  }

  private set(patch: Partial<MeshState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
  }

  private deliver(msg: LanMessage) {
    this.inbox.forEach((fn) => fn(msg));
  }

  private newPc(): RTCPeerConnection {
    // Sem servidor de sinalização e sem STUN: só endereços da rede local.
    return new RTCPeerConnection({ iceServers: [] });
  }

  private connectedHostPeers(): HostPeer[] {
    return [...this.hostPeers.values()].filter(
      (p) => p.dc && p.dc.readyState === 'open'
    );
  }

  /** Atualiza estado do host e envia a contagem de dispositivos aos convidados. */
  private syncHost(note?: string) {
    const connected = this.connectedHostPeers();
    const hasPendingInvite = this.pendingOffer !== null;

    let status: MeshState['status'] = 'off';
    let role: MeshState['role'] = null;
    let text = '';

    if (connected.length > 0) {
      status = 'connected';
      role = 'host';
      text = note ?? 'ligado direto';
    } else if (this.hostPeers.size > 0) {
      status = 'waiting';
      role = 'host';
      text = note ?? 'resposta recebida, conectando…';
    } else if (hasPendingInvite) {
      status = 'waiting';
      role = 'host';
      text = note ?? 'convite criado, esperando o outro lado';
    }

    const peerCount = status === 'off' ? 0 : (connected.length > 0 ? connected.length + 1 : 1);
    this.set({
      status,
      role,
      note: text,
      peers: peerCount,
      pending: hasPendingInvite,
    });

    if (connected.length > 0) {
      const control: PeersControl = { type: 'peers', count: connected.length + 1, at: Date.now() };
      const raw = JSON.stringify(control);
      for (const p of connected) {
        try {
          p.dc?.send(raw);
        } catch {
          /* canal fechando */
        }
      }
    }
  }

  private dropHostPeer(peer: HostPeer, note?: string, error = false) {
    if (this.hostPeers.get(peer.id) === peer) this.hostPeers.delete(peer.id);
    closePc(peer.pc, peer.dc);
    this.syncHost(note);
    if (error && this.connectedHostPeers().length === 0) {
      this.set({
        status: 'error',
        role: 'host',
        note: note ?? 'não conectou: confira se é a mesma rede',
        peers: this.hostPeers.size > 0 ? 1 : 0,
      });
    }
  }

  private bindHostPeer(peer: HostPeer) {
    peer.dc!.onopen = () => {
      if (this.pendingOffer === peer) return;
      if (this.hostPeers.get(peer.id) !== peer) return;
      this.syncHost('ligado direto');
    };
    peer.dc!.onclose = () => {
      if (this.pendingOffer === peer) return;
      if (this.hostPeers.get(peer.id) !== peer) return;
      this.dropHostPeer(peer, 'conexão encerrada');
    };
    peer.dc!.onmessage = (ev: MessageEvent) => {
      if (this.hostPeers.get(peer.id) !== peer) return;
      const msg = parseWire(ev.data);
      if (!msg || !isLanMessage(msg)) return;
      // Entrega local (o narrador vê) e repassa aos outros convidados, sem eco.
      this.deliver(msg);
      const raw = JSON.stringify(msg);
      for (const other of this.hostPeers.values()) {
        if (other === peer) continue;
        if (other.dc && other.dc.readyState === 'open') {
          try {
            other.dc.send(raw);
          } catch {
            /* canal fechando */
          }
        }
      }
    };
    peer.pc.onconnectionstatechange = () => {
      if (this.pendingOffer === peer) return;
      if (this.hostPeers.get(peer.id) !== peer) return;
      if (peer.pc.connectionState === 'failed') {
        this.dropHostPeer(peer, 'não conectou: confira se é a mesma rede', true);
      }
    };
  }

  private closeGuest() {
    const g = this.guest;
    this.guest = null;
    if (g) closePc(g.pc, g.dc);
  }

  private cancelPendingOffer() {
    const p = this.pendingOffer;
    this.pendingOffer = null;
    if (p) closePc(p.pc, p.dc);
  }

  /** Narrador: cria um convite novo. Mantém os convidados já conectados. */
  async createRoom(): Promise<string> {
    if (this.role === 'guest') this.close();
    this.role = 'host';
    this.cancelPendingOffer();

    const pc = this.newPc();
    const dc = pc.createDataChannel('mesa', { ordered: true });
    const peer: HostPeer = { id: `pending-${uid('p')}`, pc, dc };
    this.pendingOffer = peer;
    this.bindHostPeer(peer);
    this.syncHost('convite criado, esperando o outro lado');

    try {
      const offer = await pc.createOffer();
      const iceDone = waitIce(pc);
      await pc.setLocalDescription(offer);
      await iceDone;
      if (this.pendingOffer !== peer) throw new Error('convite cancelado');
      const desc = pc.localDescription;
      if (!temCandidatoLocal(desc)) throw new Error('sem endereço local: confira Wi-Fi e VPN');
      return encode(desc as RTCSessionDescription);
    } catch (err) {
      if (this.pendingOffer === peer) {
        this.pendingOffer = null;
        closePc(peer.pc, peer.dc);
        this.syncHost();
      }
      throw err;
    }
  }

  /** Jogador: entra com o convite. Devolve o código de resposta com o id do jogador. */
  async joinRoom(offerCode: string): Promise<string> {
    const payload = decode(offerCode);
    if (payload.type !== 'offer') throw new Error('convite inválido');
    if (this.role === 'host') this.close();
    else this.closeGuest();

    this.role = 'guest';
    const pc = this.newPc();
    const conn: GuestConn = { pc, dc: null };
    this.guest = conn;
    this.set({ role: 'guest', status: 'waiting', peers: 0, pending: true, note: 'respondendo ao convite' });

    pc.ondatachannel = (ev) => {
      if (this.guest !== conn) return;
      const dc = ev.channel;
      conn.dc = dc;
      dc.onopen = () => {
        if (this.guest !== conn) return;
        this.set({
          role: 'guest',
          status: 'connected',
          pending: false,
          peers: Math.max(2, this.state.peers),
          note: 'ligado direto',
        });
      };
      dc.onclose = () => {
        if (this.guest !== conn) return;
        this.closeGuest();
        this.role = null;
        this.set({ role: null, status: 'closed', peers: 0, pending: false, note: 'conexão encerrada' });
      };
      dc.onmessage = (ev: MessageEvent) => {
        if (this.guest !== conn) return;
        const msg = parseWire(ev.data);
        if (!msg) return;
        if (msg.type === 'peers') {
          const count = Math.max(1, Math.floor(Number(msg.count) || 0));
          if (count > 0) this.set({ peers: count });
          return;
        }
        if (isLanMessage(msg)) this.deliver(msg);
      };
    };

    pc.onconnectionstatechange = () => {
      if (this.guest !== conn) return;
      if (pc.connectionState === 'failed') {
        this.closeGuest();
        this.role = null;
        this.set({
          role: null,
          status: 'error',
          peers: 0,
          pending: false,
          note: 'não conectou: confira se é a mesma rede',
        });
      }
    };

    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp });
      const answer = await pc.createAnswer();
      const iceDone = waitIce(pc);
      await pc.setLocalDescription(answer);
      await iceDone;
      if (this.guest !== conn) throw new Error('entrada cancelada');
      const desc = pc.localDescription;
      if (!temCandidatoLocal(desc)) throw new Error('sem endereço local: confira Wi-Fi e VPN');
      return encode(desc as RTCSessionDescription, this.clientId);
    } catch (err) {
      if (this.guest === conn) {
        this.closeGuest();
        this.role = null;
        this.set({ role: null, status: 'error', peers: 0, pending: false, note: 'falha ao responder o convite' });
      }
      throw err;
    }
  }

  /** Narrador: cola a resposta do jogador e conecta. Um jogador repetido substitui o antigo. */
  async acceptAnswer(answerCode: string) {
    if (this.role !== 'host' || !this.pendingOffer) throw new Error('crie o convite primeiro');
    const payload = decode(answerCode);
    if (payload.type !== 'answer') throw new Error('resposta inválida');

    const peer = this.pendingOffer;
    const peerId = payload.peerId?.trim() || uid('peer');
    const antigo = this.hostPeers.get(peerId);
    if (antigo && antigo !== peer) {
      this.hostPeers.delete(peerId);
      closePc(antigo.pc, antigo.dc);
    }
    this.pendingOffer = null;
    peer.id = peerId;
    this.hostPeers.set(peerId, peer);
    this.syncHost('resposta recebida, conectando…');

    try {
      await peer.pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp });
    } catch (err) {
      if (this.hostPeers.get(peerId) === peer) this.hostPeers.delete(peerId);
      closePc(peer.pc, peer.dc);
      this.syncHost();
      throw err;
    }
  }

  send(msg: LanMessage): boolean {
    const raw = JSON.stringify(msg);
    if (this.role === 'host') {
      const targets = this.connectedHostPeers();
      let sent = false;
      for (const p of targets) {
        try {
          p.dc?.send(raw);
          sent = true;
        } catch {
          /* canal fechando */
        }
      }
      return sent;
    }
    if (this.role === 'guest' && this.guest?.dc?.readyState === 'open') {
      try {
        this.guest.dc.send(raw);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  /** Cancela só o convite pendente (mantém convidados já ligados). */
  cancelInvite() {
    if (this.role === 'host') {
      if (this.pendingOffer) {
        this.cancelPendingOffer();
        this.syncHost();
      }
      return;
    }
    this.close();
  }

  close() {
    this.cancelPendingOffer();
    for (const p of this.hostPeers.values()) closePc(p.pc, p.dc);
    this.hostPeers.clear();
    this.closeGuest();
    this.role = null;
    this.set({ status: 'off', role: null, note: '', peers: 0, pending: false });
  }
}

/** Instância única: a mesa inteira usa o mesmo canal. */
export const mesh = new Mesh();
