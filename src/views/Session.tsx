import { useEffect, useRef, useState } from 'react';
import type { Character } from '../types';
import { usePersistentState } from '../lib/store';
import { clamp, uid } from '../lib/dice';
import { estadoCharacter, vitMax, defesa, vontade } from '../lib/rules';
import { mesh } from '../lib/lan';
import type { LanMessage, MeshState } from '../lib/lan';

interface Props {
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
  narrator: boolean;
  setNarrator: (v: boolean) => void;
}

interface Message {
  id: string;
  author: string;
  text: string;
  at: number;
}

export default function Session({ chars, setChars, narrator, setNarrator }: Props) {
  const [author, setAuthor] = usePersistentState('pulso.session.author', 'Narrador');
  const [messages, setMessages] = usePersistentState<Message[]>('pulso.session.log', []);
  const [draft, setDraft] = useState('');
  const [online, setOnline] = useState(false);
  const [lan, setLan] = useState<MeshState>(mesh.state);
  const [offer, setOffer] = useState('');
  const [answerIn, setAnswerIn] = useState('');
  const [joinIn, setJoinIn] = useState('');
  const [myAnswer, setMyAnswer] = useState('');
  const [erro, setErro] = useState('');
  const channel = useRef<BroadcastChannel | null>(null);

  // Abas do mesmo navegador.
  useEffect(() => {
    if (!('BroadcastChannel' in window)) return;
    const ch = new BroadcastChannel('pulso-d6-sessao');
    channel.current = ch;
    setOnline(true);
    ch.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as Message;
      if (!msg || !msg.id) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };
    return () => {
      ch.close();
      channel.current = null;
    };
  }, [setMessages]);

  // Canal direto entre aparelhos na mesma rede.
  useEffect(() => {
    const offState = mesh.subscribe(setLan);
    const offMsg = mesh.onMessage((msg: LanMessage) => {
      if (msg.type === 'snapshot') {
        setChars(msg.chars);
        push({ id: uid('msg'), author: msg.author, text: 'enviou as fichas atualizadas.', at: Date.now() });
        return;
      }
      if (msg.type === 'roll') {
        push({
          id: msg.id,
          author: msg.author,
          text: `🎲 ${msg.label}: ${msg.detail}`,
          at: msg.at,
        });
        return;
      }
      push(msg as Message);
    });
    return () => {
      offState();
      offMsg();
    };
  }, [setChars]);

  const party = chars.filter((c) => c.inParty);

  function push(msg: Message) {
    setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
  }

  function send() {
    const text = draft.trim();
    if (!text) return;
    const msg: Message = { id: uid('msg'), author: author || 'Anônimo', text, at: Date.now() };
    setMessages((prev) => [...prev, msg]);
    channel.current?.postMessage(msg);
    mesh.send({ type: 'chat', ...msg });
    setDraft('');
  }

  function patchChar(id: string, patch: Partial<Character>) {
    setChars((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  function reloadFromStorage() {
    try {
      const raw = localStorage.getItem('pulso.characters.v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as Character[];
      setChars(parsed);
    } catch {
      /* ignora */
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setErro('código copiado');
    } catch {
      setErro('selecione e copie o código à mão');
    }
  }

  async function criarMesa() {
    setErro('');
    try {
      setOffer(await mesh.createRoom());
    } catch {
      setErro('não foi possível criar o convite neste navegador');
    }
  }

  async function entrarNaMesa() {
    setErro('');
    try {
      setMyAnswer(await mesh.joinRoom(joinIn));
    } catch {
      setErro('código inválido. Peça o convite de novo e cole inteiro.');
    }
  }

  async function conectarResposta() {
    setErro('');
    try {
      await mesh.acceptAnswer(answerIn);
    } catch {
      setErro('resposta inválida. Peça o código de volta e cole inteiro.');
    }
  }

  const lanChip =
    lan.status === 'connected'
      ? { text: 'ligado direto', color: 'var(--green)' }
      : lan.status === 'waiting'
        ? { text: 'esperando o outro lado', color: 'var(--accent)' }
        : lan.status === 'error'
          ? { text: 'falhou: mesma rede?', color: 'var(--red)' }
          : { text: 'desligado', color: 'var(--muted)' };

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Sessão ao vivo</h2>
          <p>
            Painel do grupo com vitalidade e estado. O mural funciona entre abas do mesmo navegador e,
            entre aparelhos na mesma rede, por conexão direta. Nenhum servidor no meio.
          </p>
        </div>
        <div className="row">
          <span className="chip" style={{ color: online ? 'var(--green)' : 'var(--muted)' }}>
            {online ? 'abas ligadas' : 'abas desligadas'}
          </span>
          <button className="btn sm" onClick={reloadFromStorage}>
            Atualizar do aparelho
          </button>
          <button className={`btn sm ${narrator ? 'primary' : ''}`} onClick={() => setNarrator(!narrator)}>
            {narrator ? '👁️ Modo narrador ligado' : '👁️ Modo narrador'}
          </button>
        </div>
      </div>

      <div className="grid g2">
        <div>
          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Grupo ({party.length})</h3>
              <span className="tiny muted">
                {narrator ? 'números escondidos' : 'use “Aparece na sessão” na ficha'}
              </span>
            </div>
            {party.length === 0 ? (
              <div className="empty" style={{ marginTop: 12 }}>
                Nenhum personagem marcado. Abra uma ficha e ligue “Aparece na sessão”.
              </div>
            ) : (
              <div className="grid" style={{ gap: 10, marginTop: 12 }}>
                {party.map((c) => {
                  const max = vitMax(c);
                  const pct = clamp((c.vit / Math.max(1, max)) * 100, 0, 100);
                  const estado = estadoCharacter(c);
                  return (
                    <div key={c.id} className="combatant">
                      <div className="init" style={{ fontSize: narrator ? 12 : 15 }}>
                        {narrator ? estado : <>{c.vit}<small>/{max}</small></>}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="row between" style={{ gap: 8 }}>
                          <strong style={{ fontSize: 14 }}>{c.name}</strong>
                          <span className={`pill ${estado}`}>{estado}</span>
                        </div>
                        <div className="bar" style={{ margin: '6px 0' }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              background: pct <= 25 ? 'var(--red)' : pct <= 50 ? 'var(--accent)' : 'var(--green)',
                            }}
                          />
                        </div>
                        <div className="row" style={{ gap: 4 }}>
                          {!narrator && <span className="chip">Def {defesa(c)}</span>}
                          {!narrator && <span className="chip">Von {vontade(c)}</span>}
                          {c.fadiga > 0 && <span className="tag">Fadiga {narrator ? '' : c.fadiga}</span>}
                          {c.estresse > 0 && <span className="tag">Estresse {narrator ? '' : c.estresse}</span>}
                          {c.estabilizado && <span className="tag">Estabilizado</span>}
                        </div>
                      </div>
                      <div className="controls row" style={{ gap: 4 }}>
                        <button className="btn sm" onClick={() => patchChar(c.id, { vit: clamp(c.vit - 1, 0, max) })}>
                          −1
                        </button>
                        <button className="btn sm" onClick={() => patchChar(c.id, { vit: clamp(c.vit + 1, 0, max) })}>
                          +1
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="panel">
            <h3>Quem está na mesa</h3>
            <ul className="list-reset">
              {chars.map((c) => (
                <li key={c.id}>
                  <label className="row grow small" style={{ gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={c.inParty}
                      onChange={(ev) => patchChar(c.id, { inParty: ev.target.checked })}
                    />
                    {c.name} <span className="tiny muted">{c.npc ? '· NPC' : ''}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Mesa na mesma rede</h3>
              <span className="chip" style={{ color: lanChip.color }}>
                {lanChip.text}
              </span>
            </div>
            <div className="tiny muted" style={{ margin: '6px 0 12px' }}>
              Sem servidor: os aparelhos trocam um código de convite uma vez e depois falam direto.
              Todos precisam estar no mesmo Wi-Fi.
            </div>

            {(lan.status === 'off' || lan.status === 'error') && (
              <div className="grid g2" style={{ gap: 10 }}>
                <div>
                  <div className="small" style={{ marginBottom: 6 }}>
                    Narrador: abre a mesa
                  </div>
                  <button className="btn primary" onClick={criarMesa}>
                    Criar convite
                  </button>
                </div>
                <div>
                  <div className="small" style={{ marginBottom: 6 }}>
                    Jogador: entra com o convite
                  </div>
                  <textarea
                    className="textarea"
                    style={{ minHeight: 60 }}
                    placeholder="Cole o código do narrador"
                    value={joinIn}
                    onChange={(ev) => setJoinIn(ev.target.value)}
                  />
                  <button className="btn" disabled={!joinIn.trim()} onClick={entrarNaMesa}>
                    Responder convite
                  </button>
                </div>
              </div>
            )}

            {myAnswer && (
              <div style={{ marginTop: 12 }}>
                <div className="small">Mande este código de volta para o narrador:</div>
                <textarea className="textarea" readOnly value={myAnswer} style={{ minHeight: 70 }} />
                <button className="btn sm" onClick={() => void copy(myAnswer)}>
                  Copiar resposta
                </button>
              </div>
            )}

            {offer && (
              <div style={{ marginTop: 12 }}>
                <div className="small">1. Envie este convite para o jogador:</div>
                <textarea className="textarea" readOnly value={offer} style={{ minHeight: 70 }} />
                <button className="btn sm" onClick={() => void copy(offer)}>
                  Copiar convite
                </button>
                <div className="small" style={{ marginTop: 10 }}>
                  2. Cole a resposta que ele devolver:
                </div>
                <textarea
                  className="textarea"
                  placeholder="Código de resposta"
                  value={answerIn}
                  onChange={(ev) => setAnswerIn(ev.target.value)}
                  style={{ minHeight: 60 }}
                />
                <div className="row">
                  <button className="btn primary" disabled={!answerIn.trim()} onClick={conectarResposta}>
                    Conectar
                  </button>
                  <button className="btn sm ghost" onClick={() => { mesh.close(); setOffer(''); setAnswerIn(''); }}>
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {lan.status === 'connected' && (
              <div className="row" style={{ marginTop: 12 }}>
                <button
                  className="btn primary sm"
                  onClick={() =>
                    mesh.send({ type: 'snapshot', id: uid('snap'), author: author || 'Narrador', chars, at: Date.now() })
                  }
                >
                  Enviar fichas
                </button>
                <button className="btn sm ghost" onClick={() => mesh.close()}>
                  Desligar
                </button>
              </div>
            )}

            {erro && <div className="tiny" style={{ color: 'var(--accent)', marginTop: 8 }}>{erro}</div>}
            {lan.status !== 'off' && (
              <button
                className="btn sm ghost"
                style={{ marginTop: 8 }}
                onClick={() => {
                  mesh.close();
                  setOffer('');
                  setAnswerIn('');
                  setJoinIn('');
                  setMyAnswer('');
                  setErro('');
                }}
              >
                Recomeçar conexão
              </button>
            )}
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Mural da sessão</h3>
              {messages.length > 0 && (
                <button className="btn sm ghost" onClick={() => setMessages([])}>
                  Limpar
                </button>
              )}
            </div>
            <div className="log" style={{ marginTop: 10, minHeight: 120 }}>
              {messages.length === 0 && <div>Sem mensagens. Avise dano, condições ou o rolo do dado.</div>}
              {messages.map((m) => (
                <div key={m.id}>
                  <strong style={{ color: 'var(--accent)' }}>{m.author}</strong>{' '}
                  <span className="tiny muted">
                    {new Date(m.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <div>{m.text}</div>
                </div>
              ))}
            </div>
            <label className="field" style={{ marginTop: 10 }}>
              <span>Seu nome</span>
              <input className="input" value={author} onChange={(ev) => setAuthor(ev.target.value)} />
            </label>
            <form
              className="row"
              onSubmit={(ev) => {
                ev.preventDefault();
                send();
              }}
            >
              <input
                className="input grow"
                placeholder="Mensagem para a mesa…"
                value={draft}
                onChange={(ev) => setDraft(ev.target.value)}
              />
              <button className="btn primary" type="submit">
                Enviar
              </button>
            </form>
          </div>

          <div className="panel">
            <h3>Modo narrador</h3>
            <div className="small muted" style={{ lineHeight: 1.6 }}>
              Ligado, a mesa mostra só o estado: “Ferido”, “Grave”, “Caído”. Os números ficam na sua
              ficha e no quadro de iniciativa. Útil para projetar a tela sem entregar a conta.
            </div>
          </div>

          <div className="panel">
            <h3>Sobre a conexão</h3>
            <div className="small muted" style={{ lineHeight: 1.6 }}>
              <div>• Offline por padrão: tudo fica neste aparelho.</div>
              <div>• Mesmo navegador: o mural sincroniza entre abas sozinho.</div>
              <div>• Mesma rede: use o convite acima. É conexão direta, sem servidor.</div>
              <div>• Redes com isolamento de clientes bloqueiam a ligação. Nesse caso, exporte o JSON na aba Mesa.</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
