import { useState } from 'react';
import type { Character, ModuleKey, PainelState } from '../types';
import { moduleValue } from '../data/modules';
import { clamp, uid } from '../lib/dice';
import { BASE_ATIVOS, DOMINIO_ACOES, DOMINIO_ATIVOS, ZONAS, baseAtivosTotal, baseAtivosUsados } from '../lib/paineis';

interface Props {
  char: Character;
  moduleKey: ModuleKey;
  onChange: (patch: Partial<Character>) => void;
}

/** Painéis dos módulos que precisam de mais de um número. */
export default function ModulePanels({ char, moduleKey, onChange }: Props) {
  const paineis: PainelState = char.paineis;
  const patch = (p: Partial<PainelState>) => onChange({ paineis: { ...paineis, ...p } });

  switch (moduleKey) {
    case 'base':
      return <BasePanel char={char} paineis={paineis} patch={patch} />;
    case 'dominio':
      return <DominioPanel paineis={paineis} patch={patch} />;
    case 'veiculos':
      return <VeiculoPanel paineis={paineis} patch={patch} />;
    case 'investigacao':
      return (
        <>
          <PistasPanel paineis={paineis} patch={patch} />
          <Clocks char={char} moduleKey={moduleKey} paineis={paineis} patch={patch} />
        </>
      );
    case 'espionagem':
    case 'fluxo':
      return <Clocks char={char} moduleKey={moduleKey} paineis={paineis} patch={patch} />;
    case 'culinaria':
      return <CozinhaPanel paineis={paineis} patch={patch} />;
    default:
      return null;
  }
}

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

function BasePanel({
  char,
  paineis,
  patch,
}: {
  char: Character;
  paineis: PainelState;
  patch: (p: Partial<PainelState>) => void;
}) {
  const nivel = moduleValue(char, 'base');
  const budget = baseAtivosTotal(char);
  const usados = baseAtivosUsados(char);
  const cheio = usados >= budget;

  function setAtivo(key: keyof PainelState['base']['ativos'], value: number) {
    patch({ base: { ...paineis.base, ativos: { ...paineis.base.ativos, [key]: value } } });
  }

  return (
    <div className="module-panel">
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="tiny muted">Ativos: {usados} de {budget} (nível {nivel} + 1)</span>
        <span className={`badge-count ${cheio ? 'over' : ''}`}>{cheio ? 'sem pontos livres' : `${budget - usados} livre(s)`}</span>
      </div>
      <div className="sub-grid">
        {BASE_ATIVOS.map((a) => (
          <div key={a.key} className="sub-row">
            <div>
              <div className="small">{a.name}</div>
              <div className="tiny muted">{a.hint}</div>
            </div>
            <Stepper
              value={paineis.base.ativos[a.key]}
              max={budget}
              onChange={(v) => {
                const gasto = usados - paineis.base.ativos[a.key];
                setAtivo(a.key, Math.min(v, budget - gasto));
              }}
            />
          </div>
        ))}
      </div>

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Fila de produção · 1 ação por Período
      </div>
      <ul className="list-reset">
        {paineis.base.fila.map((item) => (
          <li key={item.id}>
            <label className="row grow small" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={item.done}
                onChange={(ev) =>
                  patch({
                    base: {
                      ...paineis.base,
                      fila: paineis.base.fila.map((x) => (x.id === item.id ? { ...x, done: ev.target.checked } : x)),
                    },
                  })
                }
              />
              <input
                className="input grow"
                value={item.label}
                style={item.done ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}
                onChange={(ev) =>
                  patch({
                    base: {
                      ...paineis.base,
                      fila: paineis.base.fila.map((x) => (x.id === item.id ? { ...x, label: ev.target.value } : x)),
                    },
                  })
                }
              />
            </label>
            <button
              className="btn sm ghost"
              onClick={() => patch({ base: { ...paineis.base, fila: paineis.base.fila.filter((x) => x.id !== item.id) } })}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button
        className="btn sm"
        onClick={() =>
          patch({ base: { ...paineis.base, fila: [...paineis.base.fila, { id: uid('job'), label: 'Reparar o gerador', done: false }] } })
        }
      >
        + Produção
      </button>
    </div>
  );
}

function DominioPanel({ paineis, patch }: { paineis: PainelState; patch: (p: Partial<PainelState>) => void }) {
  const usadas = paineis.dominio.periodo;
  return (
    <div className="module-panel">
      <div className="sub-grid">
        {DOMINIO_ATIVOS.map((a) => (
          <div key={a.key} className="sub-row">
            <div>
              <div className="small">{a.name}</div>
              <div className="tiny muted">{a.hint}</div>
            </div>
            <Stepper
              value={paineis.dominio.ativos[a.key]}
              max={4}
              onChange={(v) =>
                patch({ dominio: { ...paineis.dominio, ativos: { ...paineis.dominio.ativos, [a.key]: v } } })
              }
            />
          </div>
        ))}
      </div>

      <div className="row between" style={{ margin: '12px 0 6px' }}>
        <span className="tiny muted">Ações do Período · {usadas.length} de {DOMINIO_ACOES.length} usadas</span>
        <button
          className="btn sm ghost"
          onClick={() => patch({ dominio: { ...paineis.dominio, periodo: [] } })}
          disabled={usadas.length === 0}
        >
          Novo Período
        </button>
      </div>
      <div className="row" style={{ gap: 5 }}>
        {DOMINIO_ACOES.map((a) => {
          const on = usadas.includes(a);
          return (
            <button
              key={a}
              className={`chip ${on ? 'active' : ''}`}
              onClick={() =>
                patch({
                  dominio: { ...paineis.dominio, periodo: on ? usadas.filter((x) => x !== a) : [...usadas, a] },
                })
              }
            >
              {on ? '✓ ' : ''}
              {a}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function VeiculoPanel({ paineis, patch }: { paineis: PainelState; patch: (p: Partial<PainelState>) => void }) {
  const v = paineis.veiculo;
  return (
    <div className="module-panel">
      <label className="field">
        <span>Veículo</span>
        <input
          className="input"
          value={v.nome}
          placeholder="Ex: Carro blindado, nave, montaria"
          onChange={(ev) => patch({ veiculo: { ...v, nome: ev.target.value } })}
        />
      </label>
      <div className="sub-grid">
        <div className="sub-row">
          <div>
            <div className="small">Integridade</div>
            <div className="tiny muted">0 = parado</div>
          </div>
          <Stepper value={v.integridade} max={20} width={34} onChange={(n) => patch({ veiculo: { ...v, integridade: n } })} />
        </div>
        <div className="sub-row">
          <div>
            <div className="small">Blindagem</div>
            <div className="tiny muted">redução do veículo</div>
          </div>
          <Stepper value={v.blindagem} max={4} onChange={(n) => patch({ veiculo: { ...v, blindagem: n } })} />
        </div>
      </div>

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Perseguição · zona atual
      </div>
      <div className="seg">
        {ZONAS.map((z, i) => (
          <button
            key={z}
            className={v.zona === i ? 'active' : ''}
            onClick={() => patch({ veiculo: { ...v, zona: i } })}
          >
            {z}
          </button>
        ))}
      </div>
      <div className="tiny muted" style={{ marginTop: 8 }}>
        Colado: corpo a corpo · Perto: alcance médio · Longe: tiro longo · Fugiu: fora da cena.
        Teste oposto de Conduzir muda a zona.
      </div>
    </div>
  );
}

function PistasPanel({ paineis, patch }: { paineis: PainelState; patch: (p: Partial<PainelState>) => void }) {
  const [draft, setDraft] = useState('');
  const achadas = paineis.pistas.filter((p) => p.achada).length;

  function add() {
    if (!draft.trim()) return;
    patch({ pistas: [...paineis.pistas, { id: uid('pista'), text: draft.trim(), achada: true }] });
    setDraft('');
  }

  return (
    <div className="module-panel">
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="tiny muted">Quadro de pistas · a regra dos três</span>
        <span className={`badge-count ${achadas >= 3 ? '' : 'over'}`}>{achadas}/3 achadas</span>
      </div>
      <ul className="list-reset">
        {paineis.pistas.map((p) => (
          <li key={p.id}>
            <label className="row grow small" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={p.achada}
                onChange={(ev) =>
                  patch({ pistas: paineis.pistas.map((x) => (x.id === p.id ? { ...x, achada: ev.target.checked } : x)) })
                }
              />
              <input
                className="input grow"
                value={p.text}
                style={p.achada ? undefined : { opacity: 0.6 }}
                onChange={(ev) =>
                  patch({ pistas: paineis.pistas.map((x) => (x.id === p.id ? { ...x, text: ev.target.value } : x)) })
                }
              />
            </label>
            <button
              className="btn sm ghost"
              onClick={() => patch({ pistas: paineis.pistas.filter((x) => x.id !== p.id) })}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form
        className="row"
        onSubmit={(ev) => {
          ev.preventDefault();
          add();
        }}
      >
        <input
          className="input grow"
          placeholder="Pista encontrada…"
          value={draft}
          onChange={(ev) => setDraft(ev.target.value)}
        />
        <button className="btn sm" type="submit">
          +
        </button>
      </form>
    </div>
  );
}

function Clocks({
  char,
  moduleKey,
  paineis,
  patch,
}: {
  char: Character;
  moduleKey: ModuleKey;
  paineis: PainelState;
  patch: (p: Partial<PainelState>) => void;
}) {
  const clocks = paineis.relogios.filter((r) => r.module === moduleKey);

  function setClock(id: string, value: number) {
    patch({
      relogios: paineis.relogios.map((r) => (r.id === id ? { ...r, value: clamp(value, 0, 6) } : r)),
    });
  }

  return (
    <div className="module-panel">
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="tiny muted">Relógios de 0 a 6 · cheio = o evento ruim acontece</span>
        <button
          className="btn sm"
          onClick={() =>
            patch({
              relogios: [
                ...paineis.relogios,
                { id: uid('clk'), module: moduleKey, name: char.name ? 'Novo relógio' : 'Novo relógio', value: 0 },
              ],
            })
          }
        >
          + Relógio
        </button>
      </div>
      {clocks.length === 0 && <div className="tiny muted">Nenhum relógio. Crie um para marcar o avanço do perigo.</div>}
      <div className="grid" style={{ gap: 8 }}>
        {clocks.map((r) => (
          <div key={r.id} className="sub-row">
            <input
              className="input grow"
              value={r.name}
              onChange={(ev) =>
                patch({ relogios: paineis.relogios.map((x) => (x.id === r.id ? { ...x, name: ev.target.value } : x)) })
              }
            />
            <ClockPips value={r.value} onClick={(v) => setClock(r.id, v)} />
            <span className={`pill ${r.value >= 6 ? 'Caído' : r.value >= 4 ? 'Grave' : 'Ileso'}`}>{r.value}/6</span>
            <button
              className="btn sm ghost"
              onClick={() => patch({ relogios: paineis.relogios.filter((x) => x.id !== r.id) })}
            >
              ✕
            </button>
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
        <button
          key={n}
          className={n <= value ? 'on' : ''}
          aria-label={`Marcar ${n}`}
          onClick={() => onClick(value === n ? n - 1 : n)}
        />
      ))}
    </div>
  );
}

function CozinhaPanel({ paineis, patch }: { paineis: PainelState; patch: (p: Partial<PainelState>) => void }) {
  const [draft, setDraft] = useState('');
  return (
    <div className="module-panel">
      <div className="sub-row">
        <div>
          <div className="small">Reserva de comida</div>
          <div className="tiny muted">
            {paineis.comida === 0 ? 'Sem reserva: +1 Fadiga por dia até cozinhar' : '1 reserva alimenta o grupo por 1 dia'}
          </div>
        </div>
        <Stepper value={paineis.comida} max={10} onChange={(n) => patch({ comida: n })} />
      </div>
      {paineis.comida === 0 && <div className="tiny" style={{ color: 'var(--red)', marginTop: 6 }}>Fome: +1 Fadiga por dia.</div>}

      <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
        Receitas conhecidas · {paineis.receitas.length}
      </div>
      <div className="row" style={{ gap: 5 }}>
        {paineis.receitas.length === 0 && <span className="tiny muted">nenhuma ainda</span>}
        {paineis.receitas.map((r, i) => (
          <span key={`${r}-${i}`} className="tag">
            🍲 {r}
            <button
              style={{ background: 'none', border: 0, color: 'inherit', padding: 0 }}
              onClick={() => patch({ receitas: paineis.receitas.filter((_, idx) => idx !== i) })}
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
          patch({ receitas: [...paineis.receitas, draft.trim()] });
          setDraft('');
        }}
      >
        <input
          className="input grow"
          placeholder="Ex: Ensopado de raiz (+1 Vigor)"
          value={draft}
          onChange={(ev) => setDraft(ev.target.value)}
        />
        <button className="btn sm" type="submit">
          +
        </button>
      </form>
    </div>
  );
}
