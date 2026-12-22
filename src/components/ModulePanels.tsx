import { useState } from 'react';
import type { Character, ModuleKey, PartyState } from '../types';
import { clamp, rollPool, uid } from '../lib/dice';
import type { PoolResult } from '../lib/dice';
import { BASE_ATIVOS, DOMINIO_ACOES, DOMINIO_ATIVOS, ZONAS, baseAtivoTeto } from '../lib/paineis';
import { applyDamage, penalidades, skillPool, somaPenalidades, vitMax } from '../lib/rules';
import type { CustomModule } from '../types';
import { useCustomModules } from '../lib/customModules';

interface Props {
  char: Character;
  moduleKey: ModuleKey;
  onChange: (patch: Partial<Character>) => void;
  party: PartyState;
  setParty: React.Dispatch<React.SetStateAction<PartyState>>;
}

/**
 * Painéis dos módulos. Base, Domínio, Veículo, pistas, relógios, Estoque,
 * comida e contratos são do GRUPO (party), não da ficha (#52/#57/#134).
 * O que é do personagem (elixires, corrupção, poderes, doença) fica na ficha.
 */
export default function ModulePanels({ char, moduleKey, onChange, party, setParty }: Props) {
  const [custom] = useCustomModules();
  const customDef = custom.find((m) => m.key === moduleKey);
  const patchParty = (p: Partial<PartyState>) => setParty((prev) => ({ ...prev, ...p }));
  
  switch (moduleKey) {
    case 'base':
      return <BasePanel char={char} onChange={onChange} party={party} patchParty={patchParty} />;
    case 'dominio':
      return <DominioPanel char={char} party={party} patchParty={patchParty} />;
    case 'veiculos':
      return <VeiculoPanel char={char} party={party} patchParty={patchParty} />;
    case 'investigacao':
      return (
        <>
          <PistasPanel char={char} onChange={onChange} party={party} patchParty={patchParty} />
          <Clocks moduleKey={moduleKey} party={party} patchParty={patchParty} />
        </>
      );
    case 'espionagem':
      return (
        <>
          <AbordagemPanel char={char} party={party} patchParty={patchParty} />
          <Clocks moduleKey={moduleKey} party={party} patchParty={patchParty} />
        </>
      );
    case 'fluxo':
      return (
        <>
          <InterludioPanel />
          <Clocks moduleKey={moduleKey} party={party} patchParty={patchParty} />
        </>
      );
    case 'culinaria':
      return <CozinhaPanel char={char} onChange={onChange} party={party} patchParty={patchParty} />;
    case 'sobrevivencia':
      return <SobrevivenciaPanel char={char} onChange={onChange} party={party} patchParty={patchParty} />;
    case 'negociacao':
      return <NegociacaoPanel char={char} onChange={onChange} party={party} patchParty={patchParty} />;
    case 'sangue':
      return <SanguePanel char={char} onChange={onChange} party={party} patchParty={patchParty} />;
    case 'poderes':
      return <PoderesPanel char={char} onChange={onChange} />;
    default:
      if (customDef) return (
        <CustomModulePanel def={customDef} char={char} onChange={onChange} party={party} setParty={setParty} />
      );
      return customDef ? (
        <CustomModulePanel def={customDef} char={char} onChange={onChange} party={party} setParty={setParty} />
      ) : null;
  }
}

type PatchParty = (p: Partial<PartyState>) => void;

function Stepper({
  value,
  min = 0,
  max,
  onChange,
  width,
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (v: number) => void;
  width?: number;
}) {
  return (
    <div className="stepper">
      <button onClick={() => onChange(clamp(value - 1, min, max))}>−</button>
      <span className="val" style={width ? { minWidth: width } : undefined}>
        {value}
      </span>
      <button onClick={() => onChange(clamp(value + 1, min, max))}>+</button>
    </div>
  );
}

function RollOut({ r, dif }: { r: PoolResult; dif: number }) {
  const exc = r.successes - dif;
  return (
    <div className="hint-box" style={{ marginTop: 8 }}>
      🎲 {r.faces.join(' · ')} — <strong>{r.successes} sucesso(s)</strong> contra Dif {dif}:{' '}
      {r.critFail ? 'falha crítica!' : exc >= 0 ? `sucesso${exc > 0 ? ` com ${exc} excedente(s)` : ''}` : 'falha'}
      {r.minimo && ' (Regra do Mínimo: só o 6 conta)'}
      {r.autoSuccesses > 0 && ` · ${r.autoSuccesses} automático(s)`}
    </div>
  );
}


function CustomModulePanel({
  def,
  char,
  onChange,
  party,
  setParty,
}: {
  def: CustomModule;
  char: Character;
  onChange: (p: Partial<Character>) => void;
  party: PartyState;
  setParty: React.Dispatch<React.SetStateAction<PartyState>>;
}) {
  // O módulo é do personagem. O party/setParty ficam disponíveis para o
  // mestre estender o módulo com estado de mesa depois.
  void party;
  void setParty;
  const valor = char.moduleValues?.[def.key as ModuleKey] ?? 0;
  const max = def.value?.max ?? 5;
  const hint = typeof def.value?.hint === 'function'
    ? def.value.hint(char)
    : def.value?.hint ??
        "valor guardado na ficha (sugestão).";

  function setVal(v: number) {
    onChange({
      moduleValues: { ...char.moduleValues, [def.key as string]: v },
    });
  }

  return (
    <div className="module-panel">
      <div className="tiny muted" style={{ marginBottom: 6, lineHeight: 1.6 }}>{def.summary}</div>
      {def.value && (
        <div className="sub-row" style={{ marginTop: 6 }}>
          <div>
            <div className="small">{def.value.label} de {char.name}</div>
            <div className="tiny muted">
              {hint || 'valor guardado na ficha'}{' '}
              {valor === 0 ? '· ainda sem valor' : ''}
            </div>
          </div>
          <div className="row" style={{ gap: 5 }}>
            <div className="stepper">
              <button onClick={() => setVal(clamp(valor - 1, 0, max))}>−</button>
              <span className="val">{valor}/{max}</span>
              <button onClick={() => setVal(clamp(valor + 1, 0, max))}>+</button>
            </div>
            <button className="btn sm" onClick={() => setVal(0)}>Zerar</button>
          </div>
        </div>
      )}
      <ul className="module-rules" style={{ marginTop: 8 }}>
        {def.rules.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Base (grupo) ---------------- */

const BASE_ACOES: { nome: string; ativo: keyof PartyState['base']['ativos']; efeito: string }[] = [
  { nome: 'Construir', ativo: 'oficina', efeito: '+1 num Ativo (Dif 2) ou no Nível (Dif 3)' },
  { nome: 'Produzir', ativo: 'recurso', efeito: 'gera recursos/itens em massa' },
  { nome: 'Defender', ativo: 'defesa', efeito: 'repele um ataque à Base' },
  { nome: 'Recrutar', ativo: 'alcance', efeito: 'repõe guardas/moradores' },
];

function BasePanel({
  char,
  onChange,
  party,
  patchParty,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  party: PartyState;
  patchParty: PatchParty;
}) {
  const base = party.base;
  const teto = baseAtivoTeto(base.nivel);
  const [acao, setAcao] = useState(BASE_ACOES[0].nome);
  const [alvo, setAlvo] = useState<'ativo' | 'nivel'>('ativo');
  const [ativoAlvo, setAtivoAlvo] = useState<keyof PartyState['base']['ativos']>('defesa');
  const [usada, setUsada] = useState(false);
  const [roll, setRoll] = useState<PoolResult | null>(null);
  const [craftDif, setCraftDif] = useState(2);
  const [craftNome, setCraftNome] = useState('');
  const [craftRoll, setCraftRoll] = useState<PoolResult | null>(null);
  const def = BASE_ACOES.find((a) => a.nome === acao) ?? BASE_ACOES[0];
  const dif = acao === 'Construir' ? (alvo === 'nivel' ? 3 : 2) : 2;
  const pool = 3 + base.ativos[def.ativo];

  function setAtivo(key: keyof PartyState['base']['ativos'], value: number) {
    patchParty({ base: { ...base, ativos: { ...base.ativos, [key]: clamp(value, 0, teto) } } });
  }

  return (
    <div className="module-panel">
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="tiny muted">Base do grupo · cada Ativo vai até nível + 1 = {teto} (teto por ativo, não orçamento)</span>
        <span className="badge-count">nível {base.nivel}/3</span>
      </div>
      <div className="sub-row">
        <div>
          <div className="small">Nível da Base</div>
          <div className="tiny muted">editável pela ficção (começa onde a história diz); sobe por 3 XP do grupo (loja) ou missão épica</div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Stepper value={base.nivel} max={3} onChange={(n) => patchParty({ base: { ...base, nivel: n } })} />
          <button
            className="btn sm"
            disabled={base.nivel >= 3}
            onClick={() => patchParty({ base: { ...base, nivel: clamp(base.nivel + 1, 0, 3) } })}
          >
            Missão épica +1
          </button>
        </div>
      </div>
      <div className="sub-grid">
        {BASE_ATIVOS.map((a) => (
          <div key={a.key} className="sub-row">
            <div>
              <div className="small">{a.name}</div>
              <div className="tiny muted">
                {a.hint} · teto {teto}
                {base.ativos[a.key] > teto && <span style={{ color: 'var(--red)' }}> · acima do teto!</span>}
              </div>
            </div>
            <Stepper value={base.ativos[a.key]} max={teto} onChange={(v) => setAtivo(a.key, v)} />
          </div>
        ))}
      </div>

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Ação da Base · 1 por Período · rola 3 + Ativo
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <select className="select" style={{ width: 130 }} value={acao} onChange={(ev) => setAcao(ev.target.value)}>
          {BASE_ACOES.map((a) => (
            <option key={a.nome}>{a.nome}</option>
          ))}
        </select>
        {acao === 'Construir' && (
          <>
            <select className="select" style={{ width: 110 }} value={alvo} onChange={(ev) => setAlvo(ev.target.value as 'ativo' | 'nivel')}>
              <option value="ativo">+1 Ativo</option>
              <option value="nivel">+1 Nível</option>
            </select>
            {alvo === 'ativo' && (
              <select
                className="select"
                style={{ width: 120 }}
                value={ativoAlvo}
                onChange={(ev) => setAtivoAlvo(ev.target.value as keyof PartyState['base']['ativos'])}
              >
                {BASE_ATIVOS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
        <button
          className="btn sm primary"
          disabled={usada}
          onClick={() => {
            setRoll(rollPool(pool));
            setUsada(true);
          }}
        >
          Rolar {pool}d6 · Dif {dif}
        </button>
        <button className="btn sm ghost" disabled={!usada} onClick={() => { setUsada(false); setRoll(null); }}>
          Novo Período
        </button>
      </div>
      <div className="tiny muted" style={{ marginTop: 4 }}>{def.efeito}{usada && ' · ação deste Período já usada'}</div>
      {roll && <RollOut r={roll} dif={dif} />}
      {roll && acao === 'Construir' && roll.successes >= dif && (
        <button
          className="btn sm"
          style={{ marginTop: 6 }}
          onClick={() =>
            alvo === 'nivel'
              ? patchParty({ base: { ...base, nivel: clamp(base.nivel + 1, 0, 3) } })
              : setAtivo(ativoAlvo, base.ativos[ativoAlvo] + 1)
          }
        >
          Aplicar: {alvo === 'nivel' ? 'Nível +1' : `${BASE_ATIVOS.find((a) => a.key === ativoAlvo)?.name} +1 (teto ${teto})`}
        </button>
      )}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Crafting · Tecnologia Dif 2 comum / 3 incomum / 4 raro / 5 único · 3+ excedentes = +1 qualidade · tempo 1 Período–1 Jornada
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <input className="input" style={{ width: 160 }} placeholder="Item a criar" value={craftNome} onChange={(ev) => setCraftNome(ev.target.value)} />
        <select className="select" style={{ width: 80 }} value={craftDif} onChange={(ev) => setCraftDif(Number(ev.target.value))}>
          {[2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>Dif {n}</option>
          ))}
        </select>
        <button
          className="btn sm"
          onClick={() => setCraftRoll(rollPool(skillPool(char, 'tecnologia') + somaPenalidades(char, { attr: 'mente' })))}
        >
          Rolar Tecnologia
        </button>
      </div>
      {craftRoll && <RollOut r={craftRoll} dif={craftDif} />}
      {craftRoll && craftRoll.successes >= craftDif && (
        <button
          className="btn sm"
          style={{ marginTop: 6 }}
          onClick={() =>
            onChange({
              items: [
                ...char.items,
                { id: uid('item'), name: `${craftNome.trim() || 'Item criado'}${craftRoll.successes - craftDif >= 3 ? ' (+1 qualidade)' : ''}`, spaces: 1 },
              ],
            })
          }
        >
          Adicionar à ficha de {char.name}
        </button>
      )}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Fila de produção — <em>anotação da mesa, não é regra</em> (a regra é a Ação da Base acima, com teste)
      </div>
      <ul className="list-reset">
        {base.fila.map((item) => (
          <li key={item.id}>
            <label className="row grow small" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={item.done}
                onChange={(ev) =>
                  patchParty({ base: { ...base, fila: base.fila.map((x) => (x.id === item.id ? { ...x, done: ev.target.checked } : x)) } })
                }
              />
              <input
                className="input grow"
                value={item.label}
                style={item.done ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}
                onChange={(ev) =>
                  patchParty({ base: { ...base, fila: base.fila.map((x) => (x.id === item.id ? { ...x, label: ev.target.value } : x)) } })
                }
              />
            </label>
            <button className="btn sm ghost" onClick={() => patchParty({ base: { ...base, fila: base.fila.filter((x) => x.id !== item.id) } })}>
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button className="btn sm" onClick={() => patchParty({ base: { ...base, fila: [...base.fila, { id: uid('job'), label: 'Reparar o gerador', done: false }] } })}>
        + Anotação
      </button>
    </div>
  );
}

/* ---------------- Domínio (grupo) ---------------- */

function DominioPanel({ char, party, patchParty }: { char: Character; party: PartyState; patchParty: PatchParty }) {
  const dom = party.dominio;
  const [acao, setAcao] = useState(DOMINIO_ACOES[0]);
  const [dif, setDif] = useState(2);
  const [roll, setRoll] = useState<PoolResult | null>(null);
  const [ativoAlvo, setAtivoAlvo] = useState<keyof PartyState['dominio']['ativos']>('agentes');
  const lider = (char.skills.persuasao ?? 0) >= 3 || (char.skills.saber ?? 0) >= 3;
  const usada = dom.periodo.length >= 1;
  const zerados = DOMINIO_ATIVOS.filter((a) => dom.ativos[a.key] <= 0).length;

  return (
    <div className="module-panel">
      <div className="sub-row">
        <div>
          <div className="small">Nível de Poder (do grupo)</div>
          <div className="tiny muted">editável pela ficção; sobe por 4 XP + 1 Ativo (loja) ou Expandir justificado</div>
        </div>
        <Stepper value={dom.poder} max={4} onChange={(n) => patchParty({ dominio: { ...dom, poder: n } })} />
      </div>
      <div className="sub-grid">
        {DOMINIO_ATIVOS.map((a) => (
          <div key={a.key} className="sub-row">
            <div>
              <div className="small">{a.name}</div>
              <div className="tiny muted">{a.hint}</div>
            </div>
            <Stepper
              value={dom.ativos[a.key]}
              max={4}
              onChange={(v) => patchParty({ dominio: { ...dom, ativos: { ...dom.ativos, [a.key]: v } } })}
            />
          </div>
        ))}
      </div>

      <div className="row between" style={{ margin: '12px 0 6px' }}>
        <span className="tiny muted">Ação de Domínio · 1 por Período · rola o Poder{lider ? ` +1 (líder ${char.name}: Persuasão/Saber ≥ 3)` : ''}</span>
        <button className="btn sm ghost" disabled={!usada} onClick={() => { patchParty({ dominio: { ...dom, periodo: [] } }); setRoll(null); }}>
          Novo Período
        </button>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <select className="select" style={{ width: 130 }} value={acao} onChange={(ev) => setAcao(ev.target.value)}>
          {DOMINIO_ACOES.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select className="select" style={{ width: 170 }} value={dif} onChange={(ev) => setDif(Number(ev.target.value))}>
          <option value={2}>Dif 2 · normal</option>
          <option value={3}>Dif 3 · contra resistência</option>
          <option value={4}>Dif 4 · ambiciosa</option>
        </select>
        <select
          className="select"
          style={{ width: 120 }}
          value={ativoAlvo}
          onChange={(ev) => setAtivoAlvo(ev.target.value as keyof PartyState['dominio']['ativos'])}
        >
          {DOMINIO_ATIVOS.map((a) => (
            <option key={a.key} value={a.key}>{a.name}</option>
          ))}
        </select>
        <button
          className="btn sm primary"
          disabled={usada}
          onClick={() => {
            setRoll(rollPool(dom.poder + (lider ? 1 : 0)));
            patchParty({ dominio: { ...dom, periodo: [acao] } });
          }}
        >
          Rolar {dom.poder + (lider ? 1 : 0)}d6
        </button>
      </div>
      {usada && <div className="tiny muted" style={{ marginTop: 4 }}>Ação deste Período: {dom.periodo[0]} (a organização age 1× por Período)</div>}
      {dom.poder === 0 && <div className="tiny" style={{ color: 'var(--accent)', marginTop: 4 }}>Poder 0: a pilha cai na Regra do Mínimo (1 dado, só o 6).</div>}
      {roll && <RollOut r={roll} dif={dif} />}
      {roll && roll.successes >= dif && acao === 'Expandir' && (
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <button
            className="btn sm"
            onClick={() => patchParty({ dominio: { ...dom, ativos: { ...dom.ativos, [ativoAlvo]: clamp(dom.ativos[ativoAlvo] + 1, 0, 4) } } })}
          >
            Expandir: {DOMINIO_ATIVOS.find((a) => a.key === ativoAlvo)?.name} +1
          </button>
          <button className="btn sm" onClick={() => patchParty({ dominio: { ...dom, poder: clamp(dom.poder + 1, 0, 4) } })}>
            ou Poder +1 (ficção)
          </button>
        </div>
      )}
      {roll && roll.successes < dif && acao === 'Defender' && (
        <button
          className="btn sm"
          style={{ marginTop: 6 }}
          onClick={() => patchParty({ dominio: { ...dom, ativos: { ...dom.ativos, [ativoAlvo]: clamp(dom.ativos[ativoAlvo] - 1, 0, 4) } } })}
        >
          Crise: perder 1 de {DOMINIO_ATIVOS.find((a) => a.key === ativoAlvo)?.name}
        </button>
      )}

      <div className="tiny muted" style={{ marginTop: 10, lineHeight: 1.6 }}>
        Crise: falhar em Defender ou ataque massivo pode custar 1 Ativo. Perder 3+ Ativos em pouco tempo = Poder −1
        {zerados >= 3 && <span style={{ color: 'var(--red)' }}> — {zerados} Ativos em 0 agora: colapso à vista</span>}.
        Poder 0 por 3 Períodos seguidos = dissolução.
      </div>
      {zerados >= 3 && dom.poder > 0 && (
        <button className="btn sm" style={{ marginTop: 6 }} onClick={() => patchParty({ dominio: { ...dom, poder: dom.poder - 1 } })}>
          Aplicar colapso: Poder −1
        </button>
      )}
    </div>
  );
}

/* ---------------- Veículo (grupo) ---------------- */

function VeiculoPanel({ char, party, patchParty }: { char: Character; party: PartyState; patchParty: PatchParty }) {
  const v = party.veiculo;
  const max = v.integridadeMax ?? 5;
  const [arma, setArma] = useState(3);
  const [exc, setExc] = useState(0);
  const [nota, setNota] = useState('');
  const [manobra, setManobra] = useState<{ r: PoolResult; dif: number; nome: string } | null>(null);
  const danoVeiculo = Math.max(0, clamp(arma, 0, 20) + clamp(exc, 0, 10) - v.blindagem);
  const conduzir = skillPool(char, 'conduzir') + (v.manobrabilidade ?? 0) + somaPenalidades(char, { attr: 'agilidade' });

  function aplicarDanoVeiculo() {
    const nova = clamp(v.integridade - danoVeiculo, 0, max);
    patchParty({ veiculo: { ...v, integridade: nova } });
    setNota(
      nova <= 0 && danoVeiculo > 0
        ? `Integridade 0: veículo parado. Piloto e passageiros sofrem metade do dano destruidor: ${Math.ceil(danoVeiculo / 2)} (para cima).`
        : `Dano aplicado: ${danoVeiculo}.`
    );
  }

  return (
    <div className="module-panel">
      <label className="field">
        <span>Veículo do grupo</span>
        <input className="input" value={v.nome} placeholder="Ex: Carro blindado, nave, montaria" onChange={(ev) => patchParty({ veiculo: { ...v, nome: ev.target.value } })} />
      </label>
      <div className="sub-grid">
        <div className="sub-row">
          <div>
            <div className="small">Integridade</div>
            <div className="tiny muted">0 = parado</div>
          </div>
          <Stepper value={v.integridade} max={max} width={34} onChange={(n) => patchParty({ veiculo: { ...v, integridade: n } })} />
        </div>
        <div className="sub-row">
          <div>
            <div className="small">Integridade máxima</div>
            <div className="tiny muted">carro 5 · nave/tanque até 20</div>
          </div>
          <Stepper
            value={max}
            min={3}
            max={20}
            width={34}
            onChange={(n) => patchParty({ veiculo: { ...v, integridadeMax: n, integridade: clamp(v.integridade, 0, n) } })}
          />
        </div>
        <div className="sub-row">
          <div>
            <div className="small">Blindagem</div>
            <div className="tiny muted">redução do veículo (1–4)</div>
          </div>
          <Stepper value={v.blindagem} min={1} max={4} onChange={(n) => patchParty({ veiculo: { ...v, blindagem: n } })} />
        </div>
        <div className="sub-row">
          <div>
            <div className="small">Manobrabilidade</div>
            <div className="tiny muted">soma ao Conduzir do piloto (montaria ágil +1) · Defesa do veículo = 3 + Manobrabilidade = {3 + (v.manobrabilidade ?? 0)}</div>
          </div>
          <Stepper value={v.manobrabilidade ?? 0} min={-2} max={3} onChange={(n) => patchParty({ veiculo: { ...v, manobrabilidade: n } })} />
        </div>
      </div>

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Dano veicular = arma + excedentes − blindagem · Conduzir de {char.name}: {conduzir}d6 (com Manobrabilidade)
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <input className="input" type="number" min={0} max={20} style={{ width: 70 }} value={arma} onChange={(ev) => setArma(clamp(Number(ev.target.value) || 0, 0, 20))} />
        <span className="tiny muted">arma +</span>
        <input className="input" type="number" min={0} max={10} style={{ width: 70 }} value={exc} onChange={(ev) => setExc(clamp(Number(ev.target.value) || 0, 0, 10))} />
        <span className="tiny muted">excedentes − blindagem {v.blindagem} = <strong>{danoVeiculo}</strong></span>
        <button className="btn sm" onClick={aplicarDanoVeiculo}>Aplicar dano</button>
        <button className="btn sm ghost" onClick={() => patchParty({ veiculo: { ...v, integridade: max } })}>Reparar tudo</button>
      </div>
      {nota && <div className="hint-box" style={{ marginTop: 8 }}>{nota}</div>}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>Perseguição · zona atual (Colado → Perto → Longe → Fugiu)</div>
      <div className="seg">
        {ZONAS.map((z, i) => (
          <button key={z} className={v.zona === i ? 'active' : ''} onClick={() => patchParty({ veiculo: { ...v, zona: i } })}>
            {z}
          </button>
        ))}
      </div>
      <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => patchParty({ veiculo: { ...v, zona: clamp(v.zona - 1, 0, 3) } })}>Aproximar (venceu o oposto)</button>
        <button className="btn sm" onClick={() => patchParty({ veiculo: { ...v, zona: clamp(v.zona + 1, 0, 3) } })}>Escapar</button>
        <button className="btn sm" onClick={() => setManobra({ r: rollPool(conduzir), dif: 3, nome: 'Desviar de obstáculo' })}>Desviar · Dif 3</button>
        <button className="btn sm" onClick={() => setManobra({ r: rollPool(conduzir), dif: 4, nome: 'Salto / acrobacia' })}>Salto · Dif 4</button>
        <button
          className="btn sm"
          onClick={() => patchParty({ veiculo: { ...v, manobrabilidade: clamp((v.manobrabilidade ?? 0) - 1, -2, 3) } })}
        >
          Tiro de precisão sofrido: Manobrabilidade −1
        </button>
      </div>
      {manobra && (
        <>
          <div className="tiny muted" style={{ marginTop: 6 }}>{manobra.nome} — falha no Desviar: veículo toma Dano 3; no Salto: cai para Colado ou bate. Tiro de precisão: Dif do ataque +2.</div>
          <RollOut r={manobra.r} dif={manobra.dif} />
        </>
      )}
      <div className="tiny muted" style={{ marginTop: 8, lineHeight: 1.6 }}>
        Montaria: Integridade é a Vitalidade do animal, Manobrabilidade +1 se ágil, e ela ataca por conta própria
        (regras de NPC) enquanto o piloto age. Atirar de veículo em movimento rápido: −2 dados (torre estabilizada remove).
      </div>
    </div>
  );
}

/* ---------------- Investigação / relógios (grupo) ---------------- */

function PistasPanel({
  char,
  onChange,
  party,
  patchParty,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  party: PartyState;
  patchParty: PatchParty;
}) {
  const [draft, setDraft] = useState('');
  const [conclusao, setConclusao] = useState('');
  const [teoria, setTeoria] = useState('');
  const [veredito, setVeredito] = useState('');
  const grupos = new Map<string, typeof party.pistas>();
  for (const p of party.pistas) {
    const k = p.conclusao?.trim() || 'Sem conclusão';
    grupos.set(k, [...(grupos.get(k) ?? []), p]);
  }
  const laçoComPonto = char.lacos.find((l) => (l.points ?? l.value) > 0);

  return (
    <div className="module-panel">
      <div className="tiny muted" style={{ marginBottom: 6 }}>
        Quadro de pistas do grupo · Regra dos Três: o <em>narrador prepara</em> 3 pistas por conclusão — não é meta dos jogadores.
        Falha ainda entrega a pista, com complicação; 3+ excedentes dão detalhe extra.
      </div>
      {[...grupos.entries()].map(([nome, lista]) => (
        <div key={nome} style={{ marginBottom: 8 }}>
          <div className="small"><strong>{nome}</strong> <span className="tiny muted">({lista.filter((p) => p.achada).length} achada(s) de {lista.length} preparada(s))</span></div>
          <ul className="list-reset">
            {lista.map((p) => (
              <li key={p.id}>
                <label className="row grow small" style={{ gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={p.achada}
                    onChange={(ev) => patchParty({ pistas: party.pistas.map((x) => (x.id === p.id ? { ...x, achada: ev.target.checked } : x)) })}
                  />
                  <input
                    className="input grow"
                    value={p.text}
                    style={p.achada ? undefined : { opacity: 0.6 }}
                    onChange={(ev) => patchParty({ pistas: party.pistas.map((x) => (x.id === p.id ? { ...x, text: ev.target.value } : x)) })}
                  />
                </label>
                <button className="btn sm ghost" onClick={() => patchParty({ pistas: party.pistas.filter((x) => x.id !== p.id) })}>✕</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <form
        className="row"
        style={{ gap: 6, flexWrap: 'wrap' }}
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!draft.trim()) return;
          patchParty({ pistas: [...party.pistas, { id: uid('pista'), text: draft.trim(), achada: true, conclusao: conclusao.trim() || undefined }] });
          setDraft('');
        }}
      >
        <input className="input grow" placeholder="Pista…" value={draft} onChange={(ev) => setDraft(ev.target.value)} />
        <input className="input" style={{ width: 170 }} placeholder="Conclusão que sustenta" value={conclusao} onChange={(ev) => setConclusao(ev.target.value)} />
        <button className="btn sm" type="submit">+</button>
      </form>

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Quadro de Dedução: a teoria é julgada pelo narrador (sem rolagem inventada)
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <input className="input grow" placeholder="Teoria do grupo…" value={teoria} onChange={(ev) => setTeoria(ev.target.value)} />
        <button className="btn sm" onClick={() => setVeredito(`✓ “${teoria}” — o narrador confirma: próximo passo revelado.`)}>Correta</button>
        <button className="btn sm" onClick={() => setVeredito(`✕ “${teoria}” — tem um furo; o narrador aponta a contradição.`)}>Tem furo</button>
      </div>
      {veredito && <div className="hint-box" style={{ marginTop: 8 }}>{veredito}</div>}
      <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
        <span className="tiny muted">Eureka (travados há 15+ min):</span>
        <button className="btn sm" onClick={() => onChange({ estresse: clamp(char.estresse + 1, 0, 5) })}>+1 Estresse em {char.name}</button>
        <button
          className="btn sm"
          disabled={!laçoComPonto}
          onClick={() =>
            laçoComPonto &&
            onChange({ lacos: char.lacos.map((l) => (l.id === laçoComPonto.id ? { ...l, points: (l.points ?? l.value) - 1 } : l)) })
          }
        >
          Gastar 1 ponto de Laço{laçoComPonto ? ` (${laçoComPonto.name})` : ''}
        </button>
      </div>
    </div>
  );
}

function Clocks({ moduleKey, party, patchParty }: { moduleKey: ModuleKey; party: PartyState; patchParty: PatchParty }) {
  const clocks = party.relogios.filter((r) => r.module === moduleKey);
  const setClock = (id: string, value: number) =>
    patchParty({ relogios: party.relogios.map((r) => (r.id === id ? { ...r, value: clamp(value, 0, 6) } : r)) });
  const rotulo =
    moduleKey === 'espionagem' ? 'Relógio de Alarme do grupo · 6 = lockdown, fuga forçada'
    : moduleKey === 'fluxo' ? 'Relógio de Eventos do grupo · 6 = o evento ruim acontece'
    : 'Relógio do grupo · 6 = o vilão foge / a vítima morre';

  return (
    <div className="module-panel">
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="tiny muted">{rotulo}</span>
        <button
          className="btn sm"
          onClick={() => patchParty({ relogios: [...party.relogios, { id: uid('clk'), module: moduleKey, name: 'Novo relógio', value: 0 }] })}
        >
          + Relógio
        </button>
      </div>
      {clocks.length === 0 && <div className="tiny muted">Nenhum relógio. Crie um para marcar o avanço do perigo.</div>}
      <div className="grid" style={{ gap: 8 }}>
        {clocks.map((r) => (
          <div key={r.id}>
            <div className="sub-row">
              <input
                className="input grow"
                value={r.name}
                onChange={(ev) => patchParty({ relogios: party.relogios.map((x) => (x.id === r.id ? { ...x, name: ev.target.value } : x)) })}
              />
              <ClockPips value={r.value} onClick={(v) => setClock(r.id, v)} />
              <span className={`pill ${r.value >= 6 ? 'Caído' : r.value >= 4 ? 'Grave' : 'Ileso'}`}>{r.value}/6</span>
              <button className="btn sm ghost" onClick={() => patchParty({ relogios: party.relogios.filter((x) => x.id !== r.id) })}>✕</button>
            </div>
            <div className="row" style={{ gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
              <button className="btn sm ghost" onClick={() => setClock(r.id, r.value + 1)}>+1 ação/Período/falha</button>
              <button className="btn sm ghost" onClick={() => setClock(r.id, r.value + 2)}>+2 falha crítica</button>
              <button className="btn sm ghost" onClick={() => setClock(r.id, r.value - 1)}>−1 (3+ excedentes)</button>
              {r.value >= 6 && <span className="small" style={{ color: 'var(--red)' }}>⚠️ Relógio cheio: o evento acontece agora!</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ClockPips({ value, onClick }: { value: number; onClick: (v: number) => void }) {
  return (
    <div className="clock-pips" role="group" aria-label="Relógio">
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <button key={n} className={n <= value ? 'on' : ''} aria-label={`Marcar ${n}`} onClick={() => onClick(value === n ? n - 1 : n)} />
      ))}
    </div>
  );
}

function AbordagemPanel({ char, party, patchParty }: { char: Character; party: PartyState; patchParty: PatchParty }) {
  const [dif, setDif] = useState(2);
  const [roll, setRoll] = useState<PoolResult | null>(null);
  const alarme = Math.max(0, ...party.relogios.filter((r) => r.module === 'espionagem').map((r) => r.value));
  const pool = skillPool(char, 'furtividade') + somaPenalidades(char, { attr: 'agilidade' });

  function rolar() {
    const r = rollPool(pool);
    setRoll(r);
    if (r.successes < dif && !r.critFail) {
      const alvo = party.relogios.find((x) => x.module === 'espionagem');
      if (alvo) patchParty({ relogios: party.relogios.map((x) => (x.id === alvo.id ? { ...x, value: clamp(x.value + 1, 0, 6) } : x)) });
    }
  }

  return (
    <div className="module-panel">
      <div className="tiny muted" style={{ marginBottom: 6, lineHeight: 1.6 }}>
        Abordagem: cada obstáculo é um teste de Agilidade + Furtividade. Sucesso passa; falha não é ser visto, mas
        +1 no Alarme (aplicado); falha crítica é ser visto; excedentes acham rota alternativa.
        Legenda: Presença + Enganação contra a Percepção do guarda (item real +2). Golpe Dif 3: sucesso consegue,
        0 excedentes com barulho (+1 Alarme), 1–2 limpo, 3+ sem rastros. Distração Dif 2 dá +2 ao aliado.
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <select className="select" style={{ width: 90 }} value={dif} onChange={(ev) => setDif(Number(ev.target.value))}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>Dif {n}</option>
          ))}
        </select>
        <button className="btn sm primary" onClick={rolar}>Rolar Furtividade de {char.name} ({pool}d6)</button>
        <span className="tiny muted">
          Extração: Alarme {alarme} — {alarme <= 3 ? 'fuga limpa' : alarme === 4 ? 'fuga tensa (teste)' : 'fuga suja (perseguição / Acrobacia)'}
        </span>
      </div>
      {roll && <RollOut r={roll} dif={dif} />}
      {roll && roll.critFail && <div className="small" style={{ color: 'var(--red)', marginTop: 4 }}>Visto! A guarda mais próxima investiga.</div>}
    </div>
  );
}

/* ---------------- Fluxo: interlúdio ---------------- */

export const INTERLUDIO: { clima: string; pergunta: string }[] = [
  { clima: 'Tranquilo', pergunta: '“O caminho está limpo. O que vocês conversam na fogueira?” (Recupera 1 Fadiga/Estresse.)' },
  { clima: 'Clima Hostil', pergunta: '“Chove forte / calor insuportável. Quem falha no Vigor (Dif 2) ganha Fadiga.”' },
  { clima: 'Rastros', pergunta: '“Vocês veem pegadas ou destroços. Investigar (Percepção) ou ignorar?”' },
  { clima: 'Viajantes', pergunta: '“Um NPC ou grupo cruza o caminho. Amigável, precisando de ajuda ou suspeito?” (Role Atitude.)' },
  { clima: 'Beleza / Descoberta', pergunta: '“Uma paisagem deslumbrante ou item inútil, mas fascinante. Quem fica maravilhado?”' },
  { clima: 'Perigo Iminente', pergunta: '“Predador, deslizamento ou patrulha se aproxima. Furtividade ou Iniciativa.”' },
];

function InterludioPanel() {
  const [d6, setD6] = useState<number | null>(null);
  return (
    <div className="module-panel">
      <div className="row between">
        <span className="tiny muted">Interlúdio: 1d6 define o clima do intervalo (viagem, descanso, espera)</span>
        <button className="btn sm primary" onClick={() => setD6(1 + Math.floor(Math.random() * 6))}>🎲 Rolar 1d6</button>
      </div>
      {d6 && (
        <div className="hint-box" style={{ marginTop: 8 }}>
          <strong>{d6} · {INTERLUDIO[d6 - 1].clima}</strong>
          <div className="small" style={{ marginTop: 4 }}>{INTERLUDIO[d6 - 1].pergunta}</div>
        </div>
      )}
      <ul className="small muted" style={{ margin: '10px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
        {INTERLUDIO.map((t, i) => (
          <li key={t.clima}>{i + 1} {t.clima}</li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Culinária / elixires ---------------- */

export const ELIXIRES: { nome: string; efeito: string }[] = [
  { nome: 'Poção de Cura', efeito: 'recupera 3 de Vitalidade' },
  { nome: 'Foco Mental', efeito: '+2 dados num teste mental (Mente)' },
  { nome: 'Fúria', efeito: '+1 de Dano, −1 de Defesa por 1 cena' },
  { nome: 'Antídoto', efeito: 'remove veneno/intoxicação' },
];

function CozinhaPanel({
  char,
  onChange,
  party,
  patchParty,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  party: PartyState;
  patchParty: PatchParty;
}) {
  const [draft, setDraft] = useState('');
  const [dif, setDif] = useState(2);
  const [roll, setRoll] = useState<{ r: PoolResult; tipo: string } | null>(null);
  const [elixirTipo, setElixirTipo] = useState(ELIXIRES[0].nome);
  const receitas = char.paineis.receitas ?? [];
  const elixires = char.elixires ?? [];

  function cozinhar() {
    const r = rollPool(skillPool(char, 'sobrevivencia') + somaPenalidades(char, { attr: 'mente' }));
    setRoll({ r, tipo: 'refeição' });
    if (r.successes >= dif) onChange({ fadiga: clamp(char.fadiga - 1, 0, 3) });
  }
  function prepararElixir() {
    const r = rollPool(skillPool(char, 'medicina') + somaPenalidades(char, { attr: 'mente' }));
    setRoll({ r, tipo: 'elixir' });
    if (r.successes >= dif) {
      const lista = [...elixires, elixirTipo];
      onChange({ elixires: lista, moduleValues: { ...char.moduleValues, culinaria: lista.length } });
    }
  }
  function usarElixir(nome: string, idx: number) {
    const lista = elixires.filter((_, i) => i !== idx);
    const patch: Partial<Character> = { elixires: lista, moduleValues: { ...char.moduleValues, culinaria: lista.length } };
    if (nome === 'Poção de Cura' && !char.morto) {
      patch.vit = clamp(char.vit + 3, 0, vitMax(char));
      if (patch.vit > 0) patch.morrendo = false;
    }
    if (nome === 'Antídoto') patch.doente = false;
    onChange(patch);
  }

  return (
    <div className="module-panel">
      <div className="sub-row">
        <div>
          <div className="small">Reserva de comida do grupo (0–4)</div>
          <div className="tiny muted">{party.comida === 0 ? 'Sem reserva: +1 Fadiga por dia (Novo dia na Mesa)' : '1 reserva alimenta o grupo por 1 dia'}</div>
        </div>
        <Stepper value={party.comida} max={4} onChange={(n) => patchParty({ comida: n })} />
      </div>
      {party.comida === 0 && <div className="tiny" style={{ color: 'var(--red)', marginTop: 6 }}>Fome: +1 Fadiga por dia.</div>}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Cozinhar (Sobrevivência) / preparar elixir (Medicina) · Dif 2 comum, 3 raro, 4 lendário
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <select className="select" style={{ width: 90 }} value={dif} onChange={(ev) => setDif(Number(ev.target.value))}>
          {[2, 3, 4].map((n) => (
            <option key={n} value={n}>Dif {n}</option>
          ))}
        </select>
        <button className="btn sm" onClick={cozinhar}>Cozinhar refeição</button>
        <button
          className="btn sm"
          onClick={() => {
            const r = rollPool(skillPool(char, 'sobrevivencia') + somaPenalidades(char, { attr: 'mente' }));
            setRoll({ r, tipo: 'encontrar comida (Dif 2)' });
            if (r.successes >= 2) patchParty({ comida: clamp(party.comida + 1, 0, 4) });
          }}
        >
          Encontrar comida (+1 Reserva)
        </button>
        <select className="select" style={{ width: 150 }} value={elixirTipo} onChange={(ev) => setElixirTipo(ev.target.value)}>
          {ELIXIRES.map((e) => (
            <option key={e.nome}>{e.nome}</option>
          ))}
        </select>
        <button className="btn sm" onClick={prepararElixir}>Preparar elixir</button>
      </div>
      <div className="tiny muted" style={{ marginTop: 4 }}>
        Refeição: sucesso remove 1 Fadiga (aplicado em {char.name}; o grupo come junto) · 3+ excedentes: +1 dado em Vigor até o próximo descanso · falha crítica: intoxicação (−1 Corpo por 1 Período).
      </div>
      {roll && (
        <>
          <div className="tiny muted" style={{ marginTop: 6 }}>{roll.tipo}</div>
          <RollOut r={roll.r} dif={roll.tipo.startsWith('encontrar') ? 2 : dif} />
        </>
      )}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Elixires de {char.name} · 1 espaço cada · estoque na Base até o nível dela ({party.base.nivel})
      </div>
      <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
        {elixires.length === 0 && <span className="tiny muted">nenhum</span>}
        {elixires.map((e, i) => (
          <span key={`${e}-${i}`} className="tag">
            🧪 {e} <span className="tiny muted">({ELIXIRES.find((x) => x.nome === e)?.efeito ?? 'efeito da mesa'})</span>
            <button className="btn sm ghost" style={{ padding: 0, border: 0 }} onClick={() => usarElixir(e, i)}>usar</button>
          </span>
        ))}
      </div>

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Receitas — <em>anotação da mesa, não é regra</em> (o livro não tem aprendizado de receita) · {receitas.length}
      </div>
      <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
        {receitas.length === 0 && <span className="tiny muted">nenhuma ainda</span>}
        {receitas.map((r, i) => (
          <span key={`${r}-${i}`} className="tag">
            🍲 {r}
            <button
              style={{ background: 'none', border: 0, color: 'inherit', padding: 0 }}
              onClick={() => onChange({ paineis: { ...char.paineis, receitas: receitas.filter((_, idx) => idx !== i) } })}
            >
              ✕
            </button>
          </span>
        ))}
      </div>
      <form
        className="row"
        style={{ marginTop: 8 }}
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!draft.trim()) return;
          onChange({ paineis: { ...char.paineis, receitas: [...receitas, draft.trim()] } });
          setDraft('');
        }}
      >
        <input className="input grow" placeholder="Ex: Ensopado de raiz" value={draft} onChange={(ev) => setDraft(ev.target.value)} />
        <button className="btn sm" type="submit">+</button>
      </form>
    </div>
  );
}

/* ---------------- Sobrevivência (grupo) ---------------- */

function SobrevivenciaPanel({
  char,
  onChange,
  party,
  patchParty,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  party: PartyState;
  patchParty: PatchParty;
}) {
  const [climaDif, setClimaDif] = useState(2);
  const [protegido, setProtegido] = useState(false);
  const [nota, setNota] = useState('');
  const [roll, setRoll] = useState<{ r: PoolResult; dif: number; tipo: string } | null>(null);
  const [hunt, setHunt] = useState<{
    rolagens: PoolResult[];
    total: number;
    fim: 'sucesso' | 'falha' | null;
  } | null>(null);
  const [rastro, setRastro] = useState<PoolResult | null>(null);
  const poolSobrev = skillPool(char, 'sobrevivencia') + somaPenalidades(char, { attr: 'mente' });

  function cacar() {
    if (party.estoque >= 4) {
      setNota('Estoque cheio (4/4): gaste ou use antes de caçar.');
      return;
    }
    const r = rollPool(poolSobrev);
    const anteriores = hunt && hunt.fim === null ? hunt.rolagens : [];
    const rolagens = [...anteriores, r];
    const total = rolagens.reduce((s, x) => s + x.successes, 0);
    const atingiu = total >= 2;
    const acabou = atingiu || rolagens.length >= 2;
    setHunt({ rolagens, total, fim: atingiu ? 'sucesso' : acabou ? 'falha' : null });
    if (atingiu) {
      patchParty({ estoque: clamp(party.estoque + 1, 0, 4) });
      setNota(`Caçada bem-sucedida (${total} sucesso(s) em ${rolagens.length} rolagem(ns)): +1 Estoque do grupo.`);
    } else if (acabou) {
      setNota(`Caçada falhou (${total}/2 sucessos em 2 rolagens): sem Estoque desta vez.`);
    } else {
      setNota(`Primeira rolagem: ${total}/2 sucessos. Faça a 2ª rolagem para fechar o teste prolongado.`);
    }
  }

  function rastrear() {
    const r = rollPool(poolSobrev);
    setRastro(r);
    setNota(
      r.successes >= 2
        ? 'Mapear/Rastrear: sucesso — o grupo não se perde nem é emboscado (+1 dado em Iniciativa se houver combate).'
        : 'Mapear/Rastrear: falhou — risco de o grupo se perder ou ser emboscado.'
    );
  }

  function gastoArriscado() {
    const d6 = 1 + Math.floor(Math.random() * 6);
    if (d6 <= 2) {
      patchParty({ estoque: 0 });
      setNota(`Gasto Arriscado: 1d6 = ${d6} — Estoque zerou e algo quebrou (acabou a água, a arma emperrou).`);
    } else {
      setNota(`Gasto Arriscado: 1d6 = ${d6} — o item dura o suficiente; Estoque continua 1.`);
    }
  }

  function clima() {
    const r = rollPool(skillPool(char, 'vigor') + somaPenalidades(char, { attr: 'corpo' }));
    setRoll({ r, dif: climaDif, tipo: 'clima (Vigor)' });
    if (r.successes < climaDif) {
      if (char.fadiga >= 3) {
        const d = applyDamage(char.vit, vitMax(char), 1, 0, char.morrendo);
        onChange({ vit: d.vit, morrendo: d.morrendo, morto: char.morto || d.morto });
        setNota('Falha no clima com Fadiga 3: perde 1 de Vitalidade (hipotermia/desidratação).');
      } else {
        onChange({ fadiga: clamp(char.fadiga + (r.critFail ? 2 : 1), 0, 3) });
        setNota(`Falha no clima: +${r.critFail ? 2 : 1} Fadiga em ${char.name} (role para cada um do grupo).`);
      }
    }
  }

  return (
    <div className="module-panel">
      <div className="sub-row">
        <div>
          <div className="small">Estoque do grupo (0–4)</div>
          <div className="tiny muted">substitui a Riqueza (ela some da ficha com este módulo na mesa) · campanha de escassez começa com 2</div>
        </div>
        <Stepper value={party.estoque} max={4} onChange={(n) => patchParty({ estoque: n })} />
      </div>
      <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => patchParty({ estoque: clamp(party.estoque + 1, 0, 4) })}>Abastecer +1 (rio, caça, saque)</button>
        <button className="btn sm" disabled={party.estoque <= 0} onClick={() => patchParty({ estoque: party.estoque - 1 })}>Consumir 1 (dia)</button>
        <button className="btn sm" disabled={party.estoque !== 1} onClick={gastoArriscado}>
          Gasto Arriscado (só com Estoque 1)
        </button>
      </div>

      <div className="exploracao">
        <div className="small" style={{ fontWeight: 600 }}>Sobrevivência ativa (exploração)</div>
        <div className="tiny muted">
          O grupo declara o que procura · {char.name} rola Sobrevivência (Mente) com {poolSobrev}d6
        </div>

        <div className="sub-row" style={{ marginTop: 8 }}>
          <div className="grow">
            <div className="small">🎯 Caçar / Coletar</div>
            <div className="tiny muted">
              Teste prolongado · Dif 2 · até 2 rolagens · some os sucessos · 2+ recupera 1 de Estoque
            </div>
          </div>
          <button className="btn sm" disabled={party.estoque >= 4} onClick={cacar}>
            {party.estoque >= 4
              ? 'Estoque cheio (4/4)'
              : hunt && hunt.fim === null
                ? `Rolar 2ª rolagem (${hunt.total}/2)`
                : hunt?.fim === 'falha'
                  ? 'Tentar nova caçada'
                  : 'Caçar/coletar (1ª rolagem)'}
          </button>
        </div>
        {hunt && (
          <div className="hint-box" style={{ marginTop: 8 }}>
            {hunt.rolagens.map((r, i) => (
              <div key={i}>
                🎲 Rolagem {i + 1}/2: {r.faces.join(' · ')} — {r.successes} sucesso(s)
                {r.critFail ? ' · falha crítica' : ''}
                {r.minimo ? ' (Regra do Mínimo: só o 6 conta)' : ''}
              </div>
            ))}
            <div
              style={{
                marginTop: 4,
                color: hunt.fim === 'sucesso' ? 'var(--green)' : hunt.fim === 'falha' ? 'var(--red)' : undefined,
              }}
            >
              {hunt.fim === 'sucesso'
                ? `Total ${hunt.total}/2 — sucesso: +1 Estoque (agora ${party.estoque}/4).`
                : hunt.fim === 'falha'
                  ? `Total ${hunt.total}/2 nas 2 rolagens — sem Estoque desta vez.`
                  : `Total ${hunt.total}/2 — falta a 2ª rolagem (máx. 2 rolagens).`}
            </div>
          </div>
        )}

        <div className="sub-row" style={{ marginTop: 8 }}>
          <div className="grow">
            <div className="small">🧭 Mapear / Rastrear</div>
            <div className="tiny muted">
              Sobrevivência · Dif 2 · sucesso evita se perder ou ser emboscado · +1 dado em Iniciativa se houver combate
            </div>
          </div>
          <button className="btn sm" onClick={rastrear}>Mapear/rastrear (Dif 2)</button>
        </div>
        {rastro && (
          <>
            <RollOut r={rastro} dif={2} />
            <div className="tiny muted" style={{ marginTop: 4 }}>
              {rastro.successes >= 2
                ? 'Sucesso: grupo orientado. Anote +1 dado em Iniciativa se houver combate.'
                : 'Falhou: risco de o grupo se perder ou ser emboscado.'}
            </div>
          </>
        )}
      </div>

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Descanso Seguro: gastar 1 Estoque + local protegido remove 1 Fadiga. Sem Estoque, descanso não remove Fadiga.
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <label className="row small" style={{ gap: 5 }}>
          <input type="checkbox" checked={protegido} onChange={(ev) => setProtegido(ev.target.checked)} />
          Local protegido do clima
        </label>
        <button
          className="btn sm"
          disabled={party.estoque <= 0 || !protegido}
          onClick={() => {
            patchParty({ estoque: party.estoque - 1 });
            onChange({ fadiga: clamp(char.fadiga - 1, 0, 3) });
            setNota(`Descanso Seguro: −1 Estoque, −1 Fadiga em ${char.name} (aplique no grupo na aba Mesa).`);
          }}
        >
          Descanso Seguro (−1 Estoque)
        </button>
      </div>

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>Clima: Vigor contra Dif 1 ameno / 2 adverso / 3 extremo / 4 letal · falha = +1 Fadiga</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <select className="select" style={{ width: 90 }} value={climaDif} onChange={(ev) => setClimaDif(Number(ev.target.value))}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>Dif {n}</option>
          ))}
        </select>
        <button className="btn sm" onClick={clima}>Rolar Vigor de {char.name}</button>
        <button
          className="btn sm"
          disabled={party.estoque <= 0}
          onClick={() => {
            patchParty({ estoque: party.estoque - 1 });
            setNota('Abrigo construído (−1 Estoque): o teste de clima do dia é sucesso automático.');
          }}
        >
          Abrigo (−1 Estoque, sucesso automático)
        </button>
      </div>
      {roll && (
        <>
          <div className="tiny muted" style={{ marginTop: 6 }}>{roll.tipo}</div>
          <RollOut r={roll.r} dif={roll.dif} />
        </>
      )}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Doença/veneno: Vigor Dif 3 ao ser mordido/falha crítica; doente perde 1d3 Vit por descanso longo até Medicina Dif 3 ou 1 Estoque.
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <label className="row small" style={{ gap: 5 }}>
          <input type="checkbox" checked={!!char.doente} onChange={(ev) => onChange({ doente: ev.target.checked })} />
          {char.name} está doente
        </label>
        <button
          className="btn sm"
          disabled={!char.doente}
          onClick={() => {
            const dano = 1 + Math.floor(Math.random() * 3);
            const d = applyDamage(char.vit, vitMax(char), dano, 0, char.morrendo);
            onChange({ vit: d.vit, morrendo: d.morrendo, morto: char.morto || d.morto });
            setNota(`Descanso longo doente: −${dano} Vitalidade (1d3).`);
          }}
        >
          Cobrar 1d3 do descanso longo
        </button>
        <button
          className="btn sm"
          disabled={!char.doente}
          onClick={() => {
            const r = rollPool(skillPool(char, 'medicina') + somaPenalidades(char, { attr: 'mente' }));
            setRoll({ r, dif: 3, tipo: 'tratar doença (Medicina Dif 3)' });
            if (r.successes >= 3) onChange({ doente: false });
          }}
        >
          Tratar (Medicina Dif 3)
        </button>
        <button
          className="btn sm"
          disabled={!char.doente || party.estoque <= 0}
          onClick={() => {
            patchParty({ estoque: party.estoque - 1 });
            onChange({ doente: false });
            setNota('Antídoto/remédio: −1 Estoque, doença curada.');
          }}
        >
          Curar com 1 Estoque
        </button>
      </div>
      {char.doente && <div className="tiny" style={{ color: 'var(--red)', marginTop: 6 }}>⚠️ Lembrete: {char.name} doente perde 1d3 Vit a cada descanso longo.</div>}
      {nota && <div className="hint-box" style={{ marginTop: 8 }}>{nota}</div>}
      <div className="tiny muted" style={{ marginTop: 8 }}>
        Munição: zero sucessos + um “1” num ataque à distância = sem munição; recarregar custa 1 Estoque. Arma improvisada: Dano 1–2, quebra na falha crítica.
      </div>
    </div>
  );
}

/* ---------------- Negociação / contratos ---------------- */

function NegociacaoPanel({
  char,
  onChange,
  party,
  patchParty,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  party: PartyState;
  patchParty: PatchParty;
}) {
  const [npcRiqueza, setNpcRiqueza] = useState(1);
  const [nota, setNota] = useState('');
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState<'simples' | 'garantia'>('simples');
  const [garantia, setGarantia] = useState('');
  const temp = char.wealthTemp ?? 0;

  return (
    <div className="module-panel">
      <div className="tiny muted" style={{ marginBottom: 6 }}>Alavancagem de {char.name} (Riqueza base {char.wealth} · temporária {temp})</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="tiny muted">Riqueza do NPC</span>
        <select className="select" style={{ width: 70 }} value={npcRiqueza} onChange={(ev) => setNpcRiqueza(Number(ev.target.value))}>
          {[0, 1, 2, 3, 4].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <span className={`chip ${char.wealth > npcRiqueza ? 'active' : ''}`}>
          {char.wealth > npcRiqueza ? '+1 dado (riqueza maior, grátis)' : 'sem bônus de status'}
        </span>
        <button
          className="btn sm"
          disabled={temp < 1}
          onClick={() => {
            onChange({ wealthTemp: temp - 1 });
            setNota('Suborno pago: −1 Riqueza Temporária, +2 dados no teste social (some na pilha da aba Dados).');
          }}
        >
          Suborno: −1 temporária, +2 dados
        </button>
        <button
          className="btn sm"
          disabled={temp < 1 && char.wealth < 1}
          onClick={() => {
            if (temp >= 1) onChange({ wealthTemp: temp - 1 });
            else onChange({ wealth: char.wealth - 1 });
            setNota('Sucesso comprado: −1 nível de Riqueza = 1 sucesso automático (o NPC aceita sem rolar).');
          }}
        >
          Comprar sucesso (−1 Riqueza)
        </button>
        <button
          className="btn sm ghost"
          onClick={() => {
            onChange({ wealth: clamp(char.wealth - 1, 0, 4), marca: true });
            setNota('Falência (falha crítica social): Riqueza base −1 e Marca (−1 social até limpar na ficção).');
          }}
        >
          Registrar falência
        </button>
      </div>
      {nota && <div className="hint-box" style={{ marginTop: 8 }}>{nota}</div>}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Contratos do grupo · simples funciona como Laço 1; garantia empenha um Ativo; quebrar perde o Laço e rende Marca
      </div>
      <ul className="list-reset">
        {party.contratos.map((c) => (
          <li key={c.id}>
            <span className="grow small" style={c.quebrado ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>
              {c.texto} <span className="tiny muted">({c.tipo === 'simples' ? 'simples · Laço 1' : `garantia: ${c.garantia || '—'}`})</span>
            </span>
            {!c.quebrado && (
              <button
                className="btn sm ghost"
                onClick={() => {
                  patchParty({ contratos: party.contratos.map((x) => (x.id === c.id ? { ...x, quebrado: true } : x)) });
                  onChange({ marca: true });
                  setNota(`Contrato quebrado por ${char.name}: perde o Laço com a outra parte e ganha Marca.`);
                }}
              >
                Quebrar
              </button>
            )}
            <button className="btn sm ghost" onClick={() => patchParty({ contratos: party.contratos.filter((x) => x.id !== c.id) })}>✕</button>
          </li>
        ))}
      </ul>
      <form
        className="row"
        style={{ gap: 6, flexWrap: 'wrap' }}
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!texto.trim()) return;
          patchParty({ contratos: [...party.contratos, { id: uid('contrato'), texto: texto.trim(), tipo, garantia: garantia.trim(), quebrado: false }] });
          setTexto('');
          setGarantia('');
        }}
      >
        <input className="input grow" placeholder="Contrato/promessa…" value={texto} onChange={(ev) => setTexto(ev.target.value)} />
        <select className="select" style={{ width: 130 }} value={tipo} onChange={(ev) => setTipo(ev.target.value as 'simples' | 'garantia')}>
          <option value="simples">Simples</option>
          <option value="garantia">Garantia</option>
        </select>
        {tipo === 'garantia' && (
          <input className="input" style={{ width: 160 }} placeholder="Ativo empenhado" value={garantia} onChange={(ev) => setGarantia(ev.target.value)} />
        )}
        <button className="btn sm" type="submit">+</button>
      </form>
    </div>
  );
}

/* ---------------- Magia de Sangue ---------------- */

const FEITICOS_SANGUE = [
  { nome: 'Raio de Sangue', custo: '2 Vitalidade', efeito: 'Dano 4 direto em alvo Perto' },
  { nome: 'Drenar Vida', custo: '1 Estresse', efeito: 'Dano 3 no alvo e cura 3 da sua Vitalidade' },
  { nome: 'Pacto Sombrio', custo: '1 Corrupção', efeito: 'invoca criatura das sombras (como Capanga) por 1 cena' },
  { nome: 'Maldição da Agonia', custo: '2 Corrupção', efeito: 'alvo −2 dados em tudo por 1 dia (resiste Vontade 3)' },
];

function SanguePanel({
  char,
  onChange,
  party,
  patchParty,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  party: PartyState;
  patchParty: PatchParty;
}) {
  const corr = char.moduleValues?.sangue ?? 0;
  const [nota, setNota] = useState('');
  const [ritual, setRitual] = useState(false);
  const [repouso, setRepouso] = useState(false);
  const faixa =
    corr === 0 ? '0 · Puro, sem efeitos'
    : corr <= 2 ? '1–2 · pele pálida, olhos estranhos, animais nervosos · magias +1 dano/cura'
    : corr <= 4 ? '3–4 · −1 em testes sociais, fobia leve, magias proibidas liberadas'
    : '5 · Colapso: vira NPC vilão do narrador';

  function pagar(tipo: 'sangue' | 'mente' | 'alma', fixo?: number) {
    if (tipo === 'sangue') {
      const dano = fixo ?? 1 + Math.floor(Math.random() * 3);
      const d = applyDamage(char.vit, vitMax(char), dano, 0, char.morrendo);
      onChange({ vit: d.vit, morrendo: d.morrendo, morto: char.morto || d.morto });
      setNota(`Conjurou pagando sangue: −${dano} Vitalidade (sem redução). A magia funciona, efeito máximo${corr >= 1 && corr <= 2 ? ', +1 dano/cura da Corrupção' : ''}.`);
    } else if (tipo === 'mente') {
      onChange({ estresse: clamp(char.estresse + (fixo ?? 1), 0, 5) });
      setNota('Conjurou pagando com a mente: +1 Estresse. A magia funciona, efeito máximo.');
    } else {
      const nova = clamp(corr + (fixo ?? 1), 0, 5);
      onChange({ moduleValues: { ...char.moduleValues, sangue: nova } });
      setNota(`Conjurou pagando com a alma: Corrupção ${corr} → ${nova}.${nova >= 5 ? ' ⚠️ Corrupção 5: o personagem vira NPC vilão!' : ''}`);
    }
  }

  return (
    <div className="module-panel">
      <div className="sub-row">
        <div>
          <div className="small">Corrupção de {char.name}: {corr}/5</div>
          <div className="tiny muted">{faixa} · nunca desce sozinha (só purgação)</div>
        </div>
        <span className={`pill ${corr >= 5 ? 'Caído' : corr >= 3 ? 'Grave' : 'Ileso'}`}>{corr}/5</span>
      </div>
      {corr >= 5 && <div className="small" style={{ color: 'var(--red)', marginTop: 6 }}>⚠️ Corrupção 5: {char.name} sucumbiu e vira NPC vilão.</div>}
      {corr >= 3 && corr <= 4 && (
        <div className="tiny muted" style={{ marginTop: 4 }}>
          Penalidade social −1 já entra na pilha automática{char.fobia ? ` · fobia: ${char.fobia}` : ' · anote a fobia leve na ficha'}.
        </div>
      )}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>Conjurar (sem rolar, efeito máximo) — escolha o pagamento</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => pagar('sangue')}>🩸 Sangue: 1d3 Vit</button>
        <button className="btn sm" onClick={() => pagar('mente')}>🧠 Mente: +1 Estresse</button>
        <button className="btn sm" disabled={corr >= 5} onClick={() => pagar('alma')}>👁️ Alma: +1 Corrupção</button>
      </div>
      <div className="tiny muted" style={{ margin: '10px 0 6px' }}>Feitiços prontos (custo fixo; o +1 de dano/cura da Corrupção 1–2 soma também neles)</div>
      <div className="grid" style={{ gap: 6 }}>
        {FEITICOS_SANGUE.map((f) => (
          <div key={f.nome} className="sub-row">
            <div>
              <div className="small">{f.nome}</div>
              <div className="tiny muted">{f.efeito} · custo {f.custo}</div>
            </div>
            <button
              className="btn sm"
              onClick={() => {
                if (f.custo.includes('Vitalidade')) pagar('sangue', 2);
                else if (f.custo.includes('Estresse')) pagar('mente', 1);
                else pagar('alma', f.custo.startsWith('2') ? 2 : 1);
              }}
            >
              Conjurar
            </button>
          </div>
        ))}
      </div>
      {nota && <div className="hint-box" style={{ marginTop: 8 }}>{nota}</div>}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Purgação (−1 Corrupção): ritual de purificação (prolongado Mística/Medicina Dif 3, 3 rolagens) + 1 Estoque + 1 dia de repouso sem magia
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <label className="row small" style={{ gap: 5 }}>
          <input type="checkbox" checked={ritual} onChange={(ev) => setRitual(ev.target.checked)} /> Ritual feito
        </label>
        <label className="row small" style={{ gap: 5 }}>
          <input type="checkbox" checked={repouso} onChange={(ev) => setRepouso(ev.target.checked)} /> 1 dia de repouso
        </label>
        <span className="tiny muted">Estoque do grupo: {party.estoque}</span>
        <button
          className="btn sm"
          disabled={!ritual || !repouso || party.estoque < 1 || corr <= 0}
          onClick={() => {
            patchParty({ estoque: party.estoque - 1 });
            onChange({ moduleValues: { ...char.moduleValues, sangue: corr - 1 } });
            setRitual(false);
            setRepouso(false);
            setNota(`Purgação completa: −1 Estoque, Corrupção ${corr} → ${corr - 1}.`);
          }}
        >
          Purgar (−1 Estoque)
        </button>
      </div>
      <div className="tiny muted" style={{ marginTop: 6 }}>Penalidades atuais na pilha: {penalidades(char, { social: true }).map((p) => `${p.label} ${p.valor}`).join(' · ') || 'nenhuma'}</div>
    </div>
  );
}

/* ---------------- Poderes ---------------- */

const ESCALA_PODER = [
  '1 Truque — sentidos aguçados, falar com animais, mudar a cor da pele',
  '2 Aprimorado — escalar paredes, respirar na água, ler emoções, resistir a venenos',
  '3 Sobre-humano — voo (Perto), rajada (Dano 3), telecinesia (mover um carro), super-força',
  '4 Lendário — teleporte, ler mentes, invisibilidade total, regeneração (cura 3/turno)',
  '5+ Divino — clima, parar o tempo, barreiras impenetráveis, desintegrar matéria',
];
const PODERES_PRONTOS = [
  'Rajada de Energia (Nv 3): Dano 3 + excedentes; falha = 1d3 Vit em si',
  'Voo (Nv 3): move para qualquer zona; falha = cai, dano de queda',
  'Regeneração (Nv 4): 1 ação recupera 3 + excedentes de Vit',
  'Telecinesia (Nv 3): move objeto tamanho pessoa; 4 sucessos arremessa (Dano 3)',
];

function PoderesPanel({ char, onChange }: { char: Character; onChange: (p: Partial<Character>) => void }) {
  const foco = char.moduleValues?.poderes ?? 0;
  const attr = char.poderAttr ?? 'mente';
  const [novo, setNovo] = useState('');
  const [roll, setRoll] = useState<PoolResult | null>(null);
  const [dif, setDif] = useState(3);
  const bloqueado = char.fadiga >= 3 || char.estresse >= 5;
  const mutacoes = Math.floor(foco / 2);

  return (
    <div className="module-panel">
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="tiny muted">Atributo base do Foco</span>
        <div className="seg">
          {(['corpo', 'mente'] as const).map((a) => (
            <button key={a} className={attr === a ? 'active' : ''} onClick={() => onChange({ poderAttr: a })}>
              {a === 'corpo' ? 'Corpo' : 'Mente'}
            </button>
          ))}
        </div>
        <span className="tiny muted">Foco {foco} (sobe pela loja: 2 XP/nível) · pilha {char.attrs[attr] + foco}d6 · 1 ação</span>
      </div>
      {mutacoes > 0 && (
        <div className="tiny" style={{ color: 'var(--accent)', marginTop: 6 }}>
          Mutação obrigatória: {mutacoes} (1 a cada 2 níveis de Foco) — anote como desvantagem; não conta no teto da criação.
        </div>
      )}
      <div className="tiny muted" style={{ margin: '10px 0 6px' }}>Poderes conhecidos (novo poder = 3 XP na loja)</div>
      <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
        {(char.poderes ?? []).length === 0 && <span className="tiny muted">nenhum ainda</span>}
        {(char.poderes ?? []).map((p, i) => (
          <span key={`${p}-${i}`} className="tag">
            ⚡ {p}
            <button
              style={{ background: 'none', border: 0, color: 'inherit', padding: 0 }}
              onClick={() => onChange({ poderes: (char.poderes ?? []).filter((_, idx) => idx !== i) })}
            >
              ✕
            </button>
          </span>
        ))}
      </div>
      <form
        className="row"
        style={{ marginTop: 8 }}
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!novo.trim()) return;
          onChange({ poderes: [...(char.poderes ?? []), novo.trim()] });
          setNovo('');
        }}
      >
        <input className="input grow" placeholder="Anotar poder (ficção; comprar é na loja)" value={novo} onChange={(ev) => setNovo(ev.target.value)} />
        <button className="btn sm" type="submit">+</button>
      </form>

      <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
        <select className="select" style={{ width: 90 }} value={dif} onChange={(ev) => setDif(Number(ev.target.value))}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>Dif {n}</option>
          ))}
        </select>
        <button
          className="btn sm primary"
          disabled={bloqueado}
          onClick={() => setRoll(rollPool(char.attrs[attr] + foco + somaPenalidades(char, { attr })))}
        >
          Usar poder ({char.attrs[attr] + foco}d6)
        </button>
        {bloqueado && <span className="tiny" style={{ color: 'var(--red)' }}>Fadiga 3 ou Estresse 5: o corpo desliga, sem poderes.</span>}
      </div>
      {roll && <RollOut r={roll} dif={dif} />}
      {roll && roll.successes < dif && (
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <span className="tiny muted">Falha cobra preço:</span>
          <button className="btn sm" onClick={() => onChange({ fadiga: clamp(char.fadiga + 1, 0, 3) })}>+1 Fadiga</button>
          <button className="btn sm" onClick={() => onChange({ estresse: clamp(char.estresse + 1, 0, 5) })}>+1 Estresse</button>
        </div>
      )}
      <ul className="small muted" style={{ margin: '10px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
        {ESCALA_PODER.map((e) => (
          <li key={e}>{e}</li>
        ))}
        {PODERES_PRONTOS.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </div>
  );
}
