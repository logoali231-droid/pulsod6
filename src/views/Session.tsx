import { useEffect, useRef, useState } from 'react';
import type { Character } from '../types';
import { usePersistentState } from '../lib/store';
import { clamp, uid } from '../lib/dice';
import { estadoCharacter, vitMax, defesa, vontade } from '../lib/rules';

interface Props {
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
}

interface Message {
  id: string;
  author: string;
  text: string;
  at: number;
}

export default function Session({ chars, setChars }: Props) {
  const [author, setAuthor] = usePersistentState('pulso.session.author', 'Narrador');
  const [messages, setMessages] = usePersistentState<Message[]>('pulso.session.log', []);
  const [draft, setDraft] = useState('');
  const [online, setOnline] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);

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

  const party = chars.filter((c) => c.inParty);

  function send() {
    const text = draft.trim();
    if (!text) return;
    const msg: Message = { id: uid('msg'), author: author || 'Anônimo', text, at: Date.now() };
    setMessages((prev) => [...prev, msg]);
    channel.current?.postMessage(msg);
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

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Sessão ao vivo</h2>
          <p>
            Painel do grupo com vitalidade, estado e recursos. O mural é compartilhado entre as abas
            abertas neste navegador e fica salvo no aparelho — bom para projetar a mesa.
          </p>
        </div>
        <div className="row">
          <span className="chip" style={{ color: online ? 'var(--green)' : 'var(--muted)' }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: online ? 'var(--green)' : 'var(--muted)', display: 'inline-block' }} />
            {online ? 'mural local ativo' : 'mural só neste aparelho'}
          </span>
          <button className="btn sm" onClick={reloadFromStorage}>
            Atualizar do aparelho
          </button>
        </div>
      </div>

      <div className="grid g2">
        <div>
          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Grupo ({party.length})</h3>
              <span className="tiny muted">use “Aparece na sessão” na ficha</span>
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
                      <div className="init" style={{ fontSize: 15 }}>
                        {c.vit}
                        <small>/{max}</small>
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
                          <span className="chip">Def {defesa(c)}</span>
                          <span className="chip">Von {vontade(c)}</span>
                          {c.fadiga > 0 && <span className="tag">Fadiga {c.fadiga}</span>}
                          {c.estresse > 0 && <span className="tag">Estresse {c.estresse}</span>}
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
              {messages.length === 0 && <div>Sem mensagens. Avise dano, condições ou o foco da cena.</div>}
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
            <h3>Sobre a conexão</h3>
            <div className="small muted" style={{ lineHeight: 1.6 }}>
              <div>• O app funciona 100% offline e salva tudo neste aparelho.</div>
              <div>• O mural sincroniza entre abas do mesmo navegador. Para sincronizar entre celulares e notebooks é preciso um servidor de sessão.</div>
              <div>• Quadro branco de iniciativa: use a aba Combate e espelhe a tela na TV.</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
