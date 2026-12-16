import type { Character, PartyState } from '../types';

/**
 * Mesa na mesma rede, sem servidor.
 *
 * Usa WebRTC só com candidatos locais (sem STUN/TURN), então os dois aparelhos
 * precisam estar na mesma rede Wi-Fi. A troca inicial é feita à mão: um lado cria
 * um código e o outro devolve outro código. Depois disso o dado vai direto de um
 * aparelho para o outro.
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

export interface MeshState {
  status: 'off' | 'waiting' | 'connected' | 'closed' | 'error';
  role: 'host' | 'guest' | null;
  note: string;
}

function encode(desc: RTCSessionDescription) {
  const json = JSON.stringify({ type: desc.type, sdp: desc.sdp });
  return btoa(unescape(encodeURIComponent(json)));
}

function decode(code: string): RTCSessionDescriptionInit {
  const json = decodeURIComponent(escape(atob(code.trim())));
  const parsed = JSON.parse(json) as RTCSessionDescriptionInit;
  if (!parsed.type || !parsed.sdp) throw new Error('código inválido');
  return parsed;
}

function waitIce(pc: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(finish, 3500);
  });
}

class Mesh {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private listeners = new Set<(s: MeshState) => void>();
  private inbox = new Set<(m: LanMessage) => void>();
  state: MeshState = { status: 'off', role: null, note: '' };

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

  private newPc() {
    // Sem servidor de sinalização e sem STUN: só endereços da rede local.
    const pc = new RTCPeerConnection({ iceServers: [] });
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') this.set({ status: 'connected', note: 'ligado direto' });
      if (pc.connectionState === 'failed') this.set({ status: 'error', note: 'não conectou: confira se é a mesma rede' });
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
        this.set({ status: 'closed', note: 'conexão encerrada' });
      }
    };
    this.pc = pc;
    return pc;
  }

  private bindDc(dc: RTCDataChannel) {
    this.dc = dc;
    dc.onopen = () => this.set({ status: 'connected', note: 'ligado direto' });
    dc.onclose = () => this.set({ status: 'closed', note: 'conexão encerrada' });
    dc.onmessage = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(String(ev.data)) as LanMessage;
        if (!msg || !msg.type) return;
        this.inbox.forEach((fn) => fn(msg));
      } catch {
        /* mensagem estranha: ignora */
      }
    };
  }

  /** Narrador: cria o convite. Devolve o código para o jogador colar. */
  async createRoom(): Promise<string> {
    this.close();
    const pc = this.newPc();
    this.set({ role: 'host', status: 'waiting', note: 'convite criado, esperando o outro lado' });
    this.bindDc(pc.createDataChannel('mesa', { ordered: true }));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIce(pc);
    return encode(pc.localDescription as RTCSessionDescription);
  }

  /** Jogador: entra com o convite. Devolve o código de resposta. */
  async joinRoom(offerCode: string): Promise<string> {
    this.close();
    const pc = this.newPc();
    this.set({ role: 'guest', status: 'waiting', note: 'respondendo ao convite' });
    pc.ondatachannel = (ev) => this.bindDc(ev.channel);
    await pc.setRemoteDescription(decode(offerCode));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitIce(pc);
    return encode(pc.localDescription as RTCSessionDescription);
  }

  /** Narrador: cola a resposta do jogador e fecha a conexão. */
  async acceptAnswer(answerCode: string) {
    if (!this.pc) throw new Error('crie o convite primeiro');
    await this.pc.setRemoteDescription(decode(answerCode));
    this.set({ note: 'resposta recebida, conectando…' });
  }

  send(msg: LanMessage) {
    if (this.dc && this.dc.readyState === 'open') {
      this.dc.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  get connected() {
    return this.state.status === 'connected';
  }

  close() {
    try {
      this.dc?.close();
    } catch {
      /* ignora */
    }
    try {
      this.pc?.close();
    } catch {
      /* ignora */
    }
    this.dc = null;
    this.pc = null;
    this.set({ status: 'off', role: null, note: '' });
  }
}

/** Instância única: a mesa inteira usa o mesmo canal. */
export const mesh = new Mesh();
