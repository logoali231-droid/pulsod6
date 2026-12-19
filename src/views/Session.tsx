import { useEffect, useRef, useState } from 'react';
import type { Character, PartyState } from '../types';
import { usePersistentState } from '../lib/store';
import { clamp, uid } from '../lib/dice';
import { applyDamage, estadoCharacter, vitMax, defesa, vontade } from '../lib/rules';
import { INTERLUDIO } from '../components/ModulePanels';
import { mesh } from '../lib/lan';
import type { LanMessage, MeshState } from '../lib/lan';

interface Props {
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
  narrator: boolean;
  setNarrator: (v: boolean) => void;
  party: PartyState;
  setParty: React.Dispatch<React.SetStateAction<PartyState>>;
}

interface Message {
  id: string;
  author: string;
  text: string;
  at: number;
}

/** Valida o payload de um snapshot LAN antes de oferecer a substituição (#149). */
function validarSnapshot(raw: unknown): Character[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 100) return null;
  for (const f of raw as Record<string, unknown>[]) {
    if (!f || typeof f !== 'object') return null;
    if (typeof f.id !== 'string' || typeof f.name !== 'string') return null;
    const attrs = f.attrs as Record<string, unknown> | undefined;
    if (!attrs || typeof attrs.corpo !== 'number' || typeof attrs.agilidade !== 'number') return null;
    if (typeof f.vit !== 'number') return null;
  }
  return raw as Character[];
}

function baixarMural(nome: string, corpo: string) {
  const url = URL.createObjectURL(new Blob([corpo], { type: 'text/markdown' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Session({ chars, setChars, narrator, setNarrator, party, setParty }: Props) {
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
  const [pendente, setPendente] = useState<{ author: string; chars: Character[] } | null>(null);
  const [interludio, setInterludio] = useState<number | null>(null);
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
        // Nunca substituir sem confirmação: valida e espera o usuário (#149).
        const validas = validarSnapshot(msg.chars);
        if (!validas) {
          push({ id: uid('msg'), author: 'Sistema', text: `snapshot de ${msg.author} recusado: payload inválido.`, at: Date.now() });
          return;
        }
        setPendente({ author: msg.author, chars: validas });
        return;
      }
      if (msg.type === 'roll') {
        const m: Message = { id: msg.id, author: msg.author, text: `🎲 ${msg.label}: ${msg.detail}`, at: msg.at };
        push(m);
        // Outras abas do mesmo navegador também veem o que chegou pela rede.
        channel.current?.postMessage(m);
        return;
      }
      const m: Message = { id: msg.id, author: msg.author, text: msg.text, at: msg.at };
      push(m);
      channel.current?.postMessage(m);
    });
    return () => {
      offState();
      offMsg();
    };
    // push é estável o bastante para este efeito (usa setMessages funcional).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Depois de conectar (ou fechar), o código de resposta já cumpriu a função.
  useEffect(() => {
    if (lan.status === 'connected' || lan.status === 'closed') setMyAnswer('');
  }, [lan.status]);

  const grupo = chars.filter((c) => c.inParty);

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

  function exportarMural() {
    const linhas = messages.map((m) => `**${m.author}** · ${new Date(m.at).toLocaleString('pt-BR')}\n\n${m.text}`);
    const corpo = `# Mural da sessão · Pulso d6\n\n${linhas.join('\n\n') || '(sem mensagens)'}\n`;
    baixarMural(`pulso-d6-mural-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.md`, corpo);
  }

  function patchChar(id: string, patch: Partial<Character>) {
    setChars((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  /** −1 passa pela sequência de dano; +1 é cura com clamp e não revive Morto (#40). */
  function ajustarVit(c: Character, delta: number) {
    if (c.morto) return;
    if (delta < 0) {
      const r = applyDamage(c.vit, vitMax(c), 1, c.armorReducao, c.morrendo);
      patchChar(c.id, {
        vit: r.vit,
        morrendo: r.morrendo,
        morto: r.morto,
        estabilizado: r.danoFinal > 0 && c.vit <= 0 ? false : c.estabilizado,
        inconsciente: r.vit <= 0 ? true : c.inconsciente,
      });
    } else {
      const vit = clamp(c.vit + 1, 0, vitMax(c));
      patchChar(c.id, { vit, morrendo: vit > 0 ? false : c.morrendo });
    }
  }

  function reloadFromStorage() {
    try {
      const raw = localStorage.getItem('pulso.characters.v1');
      if (!raw) return;
      const parsed = validarSnapshot(JSON.parse(raw));
      if (!parsed) {
        setErro('fichas salvas inválidas; nada foi recarregado');
        return;
      }
      if (!confirm(`Recarregar ${parsed.length} ficha(s) do aparelho e substituir as atuais na tela?`)) return;
      setChars(parsed);
    } catch {
      setErro('não foi possível ler as fichas salvas');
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

  async function compartilhar(text: string, title: string) {
    const nav = navigator as Navigator & { share?: (data: { title?: string; text?: string }) => Promise<void> };
    if (typeof nav.share !== 'function') {
      await copy(text);
      return;
    }
    try {
      await nav.share({ title, text });
      setErro('código compartilhado');
    } catch {
      /* o usuário fechou o compartilhamento */
    }
  }

  async function criarMesa() {
    setErro('');
    setAnswerIn('');
    try {
      setOffer(await mesh.createRoom());
    } catch (err) {
      setErro(
        err instanceof Error && err.message.includes('endereço local')
          ? err.message
          : 'não foi possível criar o convite neste navegador'
      );
    }
  }

  function cancelarConvite() {
    mesh.cancelInvite();
    setOffer('');
    setAnswerIn('');
    setJoinIn('');
    setMyAnswer('');
    setErro('');
  }

  async function entrarNaMesa() {
    setErro('');
    setMyAnswer('');
    try {
      setMyAnswer(await mesh.joinRoom(joinIn));
    } catch (err) {
      setErro(
        err instanceof Error && err.message.includes('endereço local')
          ? err.message
          : 'código inválido. Peça o convite de novo e cole inteiro.'
      );
    }
  }

  async function conectarResposta() {
    setErro('');
    try {
      await mesh.acceptAnswer(answerIn);
      setOffer('');
      setAnswerIn('');
    } catch {
      if (!mesh.state.pending) {
        setOffer('');
        setAnswerIn('');
        setErro('não conectou. Crie outro convite e peça uma resposta nova.');
      } else {
        setErro('resposta inválida. Confira o código e cole inteiro.');
      }
    }
  }

  const podeCompartilhar =
    typeof navigator !== 'undefined' &&
    typeof (navigator as Navigator & { share?: unknown }).share === 'function';

  const lanChip =
    lan.status === 'connected'
      ? { text: `ligado direto · ${lan.peers} na mesa`, color: 'var(--green)' }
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
            Painel do grupo com vitalidade, estado e os recursos da mesa. O mural funciona entre abas do mesmo navegador e,
            entre aparelhos na mesma rede, por conexão direta. Nenhum servidor no meio.
          </p>
        </div>
        <div className="row">
          <span className="chip" style={{ color: online ? 'var(--green)' : 'var(--muted)' }}>
            {online ? 'mural local ativo' : 'mural local indisponível'}
          </span>
          <button className="btn sm" onClick={reloadFromStorage}>
            Atualizar do aparelho
          </button>
          <button className={`btn sm ${narrator ? 'primary' : ''}`} onClick={() => setNarrator(!narrator)}>
            {narrator ? '👁️ Modo narrador ligado' : '👁️ Modo narrador'}
          </button>
        </div>
      </div>

      {pendente && (
        <div className="hint-box" style={{ marginBottom: 14 }}>
          <strong>{pendente.author} enviou {pendente.chars.length} ficha(s)</strong> ({pendente.chars.map((c) => c.name).join(', ')}).
          Substituir as {chars.length} ficha(s) atuais por essas? Nada muda até você confirmar.
          <div className="row" style={{ marginTop: 8 }}>
            <button
              className="btn sm primary"
              onClick={() => {
                setChars(pendente.chars);
                push({ id: uid('msg'), author: pendente.author, text: 'enviou as fichas atualizadas (aceitas).', at: Date.now() });
                setPendente(null);
              }}
            >
              Substituir fichas
            </button>
            <button className="btn sm ghost" onClick={() => setPendente(null)}>
              Recusar
            </button>
          </div>
        </div>
      )}

      <div className="grid g2">
        <div>
          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Grupo ({grupo.length})</h3>
              <span className="tiny muted">{narrator ? 'números escondidos' : 'use “Aparece na sessão” na ficha'}</span>
            </div>
            {grupo.length === 0 ? (
              <div className="empty" style={{ marginTop: 12 }}>
                Nenhum personagem marcado. Abra uma ficha e ligue “Aparece na sessão”.
              </div>
            ) : (
              <div className="grid" style={{ gap: 10, marginTop: 12 }}>
                {grupo.map((c) => {
                  const max = vitMax(c);
                  const pct = clamp((c.vit / Math.max(1, max)) * 100, 0, 100);
                  const estado = estadoCharacter(c);
                  return (
                    <div key={c.id} className="combatant">
                      <div className="init" style={{ fontSize: narrator ? 12 : 15 }}>
                        {narrator ? estado : <>{c.vit}<small style={{ display: 'inline', fontSize: '0.65em' }}>/{max}</small></>}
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
                        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                          {!narrator && <span className="chip">Def {defesa(c)}</span>}
                          {!narrator && <span className="chip">Von {vontade(c)}</span>}
                          {c.fadiga > 0 && <span className="tag">Fadiga {narrator ? '' : c.fadiga}</span>}
                          {c.estresse > 0 && <span className="tag">Estresse {narrator ? '' : c.estresse}</span>}
                          {c.estabilizado && <span className="tag">Estabilizado</span>}
                          {c.doente && <span className="tag">Doente</span>}
                          {c.marca && <span className="tag">Marca</span>}
                        </div>
                      </div>
                      <div className="controls row" style={{ gap: 4 }}>
                        <button className="btn sm" disabled={c.morto} title="Dano 1 pela sequência (com redução)" onClick={() => ajustarVit(c, -1)}>
                          −1
                        </button>
                        <button className="btn sm" disabled={c.morto} title="Cura 1" onClick={() => ajustarVit(c, 1)}>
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
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Recursos da mesa</h3>
              <button className="btn sm" onClick={() => setInterludio(1 + Math.floor(Math.random() * 6))}>
                🎲 Interlúdio 1d6
              </button>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <span className="chip">🍲 Reserva de comida {party.comida}/4</span>
              <span className="chip">🎒 Estoque {party.estoque}/4</span>
              <span className="chip">🏠 Base nível {party.base.nivel}</span>
              <span className="chip">👑 Domínio Poder {party.dominio.poder}</span>
              <span className="chip">
                🚀 {party.veiculo.nome || 'Veículo'} {party.veiculo.integridade}/{party.veiculo.integridadeMax ?? 5}
              </span>
            </div>
            <div className="row" style={{ gap: 6, marginTop: 10 }}>
              <button className="btn sm ghost" onClick={() => setParty((p) => ({ ...p, comida: clamp(p.comida - 1, 0, 4) }))}>−1 comida</button>
              <button className="btn sm ghost" onClick={() => setParty((p) => ({ ...p, comida: clamp(p.comida + 1, 0, 4) }))}>+1 comida</button>
              <button className="btn sm ghost" onClick={() => setParty((p) => ({ ...p, estoque: clamp(p.estoque - 1, 0, 4) }))}>−1 Estoque</button>
              <button className="btn sm ghost" onClick={() => setParty((p) => ({ ...p, estoque: clamp(p.estoque + 1, 0, 4) }))}>+1 Estoque</button>
            </div>
            {party.relogios.length > 0 && (
              <div className="grid" style={{ gap: 8, marginTop: 12 }}>
                {party.relogios.map((r) => (
                  <div key={r.id} className="sub-row">
                    <span className="small grow">
                      {r.name} <span className="tiny muted">({r.module})</span>
                      {r.value >= 6 && <span style={{ color: 'var(--red)' }}> ⚠️ cheio: o evento acontece!</span>}
                    </span>
                    <div className="clock-pips" role="group" aria-label={r.name}>
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <button
                          key={n}
                          className={n <= r.value ? 'on' : ''}
                          aria-label={`Marcar ${n}`}
                          onClick={() =>
                            setParty((p) => ({
                              ...p,
                              relogios: p.relogios.map((x) => (x.id === r.id ? { ...x, value: r.value === n ? n - 1 : n } : x)),
                            }))
                          }
                        />
                      ))}
                    </div>
                    <span className={`pill ${r.value >= 6 ? 'Caído' : r.value >= 4 ? 'Grave' : 'Ileso'}`}>{r.value}/6</span>
                  </div>
                ))}
              </div>
            )}
            {interludio && (
              <div className="hint-box" style={{ marginTop: 10 }}>
                <strong>Interlúdio {interludio} · {INTERLUDIO[interludio - 1].clima}</strong>
                <div className="small" style={{ marginTop: 4 }}>{INTERLUDIO[interludio - 1].pergunta}</div>
              </div>
            )}
          </div>

          <div className="panel">
            <h3>Quem está na mesa</h3>
            <ul className="list-reset">
              {chars.map((c) => (
                <li key={c.id}>
                  <label className="row grow small" style={{ gap: 6 }}>
                    <input type="checkbox" checked={c.inParty} onChange={(ev) => patchChar(c.id, { inParty: ev.target.checked })} />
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
              Sem servidor: os aparelhos no mesmo Wi-Fi trocam um código de convite uma vez e depois falam direto por WebRTC, sem internet.
              Evite Wi-Fi de hotel/escola (que isola aparelhos) e desligue VPN. O narrador liga vários jogadores e repassa as mensagens.
              Fichas recebidas só substituem as suas com a sua confirmação.
              {lan.note && <> · {lan.note}</>}
            </div>

            {(lan.status === 'off' || lan.status === 'error' || lan.status === 'closed') && (
              <div className="grid g2" style={{ gap: 10 }}>
                <div>
                  <div className="small" style={{ marginBottom: 6 }}>Narrador: abre a mesa</div>
                  <button className="btn primary" onClick={criarMesa}>Criar convite</button>
                </div>
                <div>
                  <div className="small" style={{ marginBottom: 6 }}>Jogador: entra com o convite</div>
                  <textarea
                    className="textarea"
                    style={{ minHeight: 60 }}
                    placeholder="Cole o código do narrador"
                    value={joinIn}
                    onChange={(ev) => setJoinIn(ev.target.value)}
                  />
                  <button className="btn" disabled={!joinIn.trim()} onClick={entrarNaMesa}>Responder convite</button>
                </div>
              </div>
            )}

            {myAnswer && lan.status !== 'connected' && (
              <div style={{ marginTop: 12 }}>
                <div className="small">Mande este código de volta para o narrador:</div>
                <textarea className="textarea" readOnly value={myAnswer} style={{ minHeight: 70 }} />
                <div className="row">
                  <button className="btn sm" onClick={() => void copy(myAnswer)}>Copiar resposta</button>
                  {podeCompartilhar && (
                    <button className="btn sm" onClick={() => void compartilhar(myAnswer, 'Resposta Pulso d6')}>
                      Compartilhar
                    </button>
                  )}
                  <button className="btn sm ghost" onClick={cancelarConvite}>Cancelar</button>
                </div>
              </div>
            )}

            {offer && (
              <div style={{ marginTop: 12 }}>
                <div className="small">1. Envie este convite para o jogador:</div>
                <textarea className="textarea" readOnly value={offer} style={{ minHeight: 70 }} />
                <div className="row">
                  <button className="btn sm" onClick={() => void copy(offer)}>Copiar convite</button>
                  {podeCompartilhar && (
                    <button className="btn sm" onClick={() => void compartilhar(offer, 'Convite Pulso d6')}>
                      Compartilhar
                    </button>
                  )}
                </div>
                <div className="small" style={{ marginTop: 10 }}>2. Cole a resposta que ele devolver:</div>
                <textarea
                  className="textarea"
                  placeholder="Código de resposta"
                  value={answerIn}
                  onChange={(ev) => setAnswerIn(ev.target.value)}
                  style={{ minHeight: 60 }}
                />
                <div className="row">
                  <button className="btn primary" disabled={!answerIn.trim()} onClick={conectarResposta}>Conectar</button>
                  <button className="btn sm ghost" onClick={cancelarConvite}>Cancelar</button>
                </div>
              </div>
            )}

            {lan.status === 'connected' && (
              <div className="row" style={{ marginTop: 12 }}>
                <span className="chip">{lan.peers} dispositivo(s) na mesa</span>
                <button
                  className="btn primary sm"
                  onClick={() => mesh.send({ type: 'snapshot', id: uid('snap'), author: author || 'Narrador', chars, at: Date.now() })}
                >
                  Enviar fichas
                </button>
                {lan.role === 'host' && !offer && (
                  <button className="btn sm" onClick={criarMesa}>
                    + Novo convite
                  </button>
                )}
                <button
                  className="btn sm ghost"
                  onClick={() => {
                    mesh.close();
                    setOffer('');
                    setAnswerIn('');
                    setJoinIn('');
                    setMyAnswer('');
                    setErro('');
                  }}
                >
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
                <>
                  <button className="btn sm" onClick={exportarMural}>⬇️ Exportar .md</button>
                  <button className="btn sm ghost" onClick={() => { if (confirm('Limpar o mural da sessão? Isso apaga as mensagens deste aparelho.')) setMessages([]); }}>Limpar</button>
                </>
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
              <input className="input grow" placeholder="Mensagem para a mesa…" value={draft} onChange={(ev) => setDraft(ev.target.value)} />
              <button className="btn primary" type="submit">Enviar</button>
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
