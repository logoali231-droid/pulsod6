import { useState } from 'react';
import type { Character } from '../types';
import { SKILLS, ATTRS, ATTR_NAMES } from '../data/rules';
import { DIFICULDADES, rollFormula, rollPool, clamp } from '../lib/dice';
import type { PoolResult } from '../lib/dice';
import { attrPointsSpent, skillPoolWith, specializationsFor } from '../lib/rules';
import { mesh } from '../lib/lan';

interface OpposedResult {
  mine: PoolResult;
  theirs: PoolResult;
}

interface TeamResult {
  helpers: { faces: number[]; successes: number; ok: boolean }[];
  bonus: number;
  leader: PoolResult;
}

interface Props {
  chars: Character[];
}

interface HistoryItem {
  id: string;
  label: string;
  detail: string;
  ok?: boolean;
}

export default function Dice({ chars }: Props) {
  const [charId, setCharId] = useState<string>('');
  const [mode, setMode] = useState<'attr' | 'skill'>('skill');
  const [attrKey, setAttrKey] = useState('corpo');
  const [skillKey, setSkillKey] = useState('luta');
  const [pool, setPool] = useState(4);
  const [difficulty, setDifficulty] = useState(2);
  const [critSix, setCritSix] = useState(false);
  const [autoSuccesses, setAutoSuccesses] = useState(0);
  const [result, setResult] = useState<PoolResult | null>(null);
  const [formula, setFormula] = useState('2d6+3');
  const [formulaResult, setFormulaResult] = useState<string | null>(null);
  const [formulaError, setFormulaError] = useState('');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [specOn, setSpecOn] = useState(false);
  const [versusMode, setVersusMode] = useState<'oposto' | 'equipe'>('oposto');
  const [oppMine, setOppMine] = useState(5);
  const [oppTheirs, setOppTheirs] = useState(4);
  const [opposed, setOpposed] = useState<OpposedResult | null>(null);
  const [leaderPool, setLeaderPool] = useState(5);
  const [helperCount, setHelperCount] = useState(1);
  const [helperAttr, setHelperAttr] = useState(3);
  const [team, setTeam] = useState<TeamResult | null>(null);

  const char = chars.find((c) => c.id === charId) ?? null;
  const specs = char ? specializationsFor(char, skillKey) : [];

  function computedPool(): number {
    if (!char) return pool;
    if (mode === 'attr') return char.attrs[attrKey as keyof Character['attrs']];
    return skillPoolWith(char, skillKey, specOn && specs.length > 0);
  }

  function rollOpposed() {
    const mine = rollPool(clamp(oppMine, 1, 12), { critSix });
    const theirs = rollPool(clamp(oppTheirs, 1, 12), { critSix });
    setOpposed({ mine, theirs });
    const mais = mine.successes === theirs.successes ? 'Empate' : mine.successes > theirs.successes ? 'Você vence' : 'O NPC vence';
    push('Teste oposto', `${mine.successes} × ${theirs.successes} sucessos. ${mais}.`, mine.successes > theirs.successes);
  }

  function rollTeam() {
    const helpers = Array.from({ length: clamp(helperCount, 0, 2) }, () => {
      const r = rollPool(clamp(helperAttr, 1, 12));
      return { faces: r.faces, successes: r.successes, ok: r.successes >= 2 };
    });
    const bonus = Math.min(2, helpers.filter((h) => h.ok).length);
    const leader = rollPool(clamp(leaderPool + bonus, 1, 12), { critSix });
    setTeam({ helpers, bonus, leader });
    push(
      'Trabalho em equipe',
      `${helpers.filter((h) => h.ok).length} ajudante(s) passaram → +${bonus} dado(s). Líder: ${leader.successes} sucesso(s) contra ${difficulty}.`,
      leader.successes >= difficulty
    );
  }

  function push(label: string, detail: string, ok?: boolean) {
    const id = `${Date.now()}_${Math.random()}`;
    setHistory((h) => [{ id, label, detail, ok }, ...h].slice(0, 25));
    // Se a mesa estiver ligada na rede, o rolo aparece no mural de todos.
    mesh.send({
      type: 'roll',
      id,
      author: char?.name ?? 'A mesa',
      label,
      detail,
      ok: ok ?? true,
      at: Date.now(),
    });
  }

  function roll() {
    const n = clamp(char ? computedPool() : pool, 1, 12);
    const res = rollPool(n, { critSix, autoSuccesses });
    setResult(res);
    const excedentes = res.successes - difficulty;
    const label = char
      ? mode === 'attr'
        ? `${char.name} · ${ATTR_NAMES[attrKey]}`
        : `${char.name} · ${SKILLS.find((s) => s.key === skillKey)?.name}`
      : `Pilha ${n}d6`;
    let verdict: string;
    if (res.critFail) verdict = 'Falha crítica (dois 1s, zero sucessos)';
    else if (res.successes >= difficulty) verdict = `Sucesso — ${excedentes} excedente(s)`;
    else if (res.successes === difficulty - 1) verdict = 'Falha por 1 (sucesso parcial, se ativo)';
    else verdict = 'Falha';

    push(
      label,
      `${res.faces.join(' ')} → ${res.successes} sucesso(s) contra ${difficulty}. ${verdict}`,
      res.successes >= difficulty
    );
  }

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Rolador de dados</h2>
          <p>
            Pilha de d6 do Pulso d6: cada 4–6 é um sucesso, 6 é crítico. A falha crítica usa a regra
            “zero sucessos e dois 1s”. A especialização soma +1 dado quando se aplica, e aqui você também
            rola contra um NPC ou com o grupo ajudando.
          </p>
        </div>
      </div>

      <div className="grid g2">
        <div>
          <div className="panel">
            <h3>Teste de pilha</h3>
            <label className="field">
              <span>Personagem (opcional)</span>
              <select className="select" value={charId} onChange={(ev) => setCharId(ev.target.value)}>
                <option value="">Sem personagem (pilha manual)</option>
                {chars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            {char ? (
              <>
                <div className="seg" style={{ marginBottom: 10 }}>
                  <button className={mode === 'attr' ? 'active' : ''} onClick={() => setMode('attr')}>
                    Atributo puro
                  </button>
                  <button className={mode === 'skill' ? 'active' : ''} onClick={() => setMode('skill')}>
                    Atributo + perícia
                  </button>
                </div>
                <div className="grid g2">
                  {mode === 'attr' ? (
                    <label className="field">
                      <span>Atributo</span>
                      <select className="select" value={attrKey} onChange={(ev) => setAttrKey(ev.target.value)}>
                        {ATTRS.map((a) => (
                          <option key={a.key} value={a.key}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="field">
                      <span>Perícia</span>
                      <select className="select" value={skillKey} onChange={(ev) => setSkillKey(ev.target.value)}>
                        {SKILLS.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.name} ({ATTR_NAMES[s.attr]})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="field">
                    <span>Pilha</span>
                    <div className="stat">
                      <div className="v">{computedPool()}d6</div>
                      <div className="tiny muted">pontos de atributo gastos: {attrPointsSpent(char)}/8</div>
                    </div>
                  </div>
                </div>
                {mode === 'skill' && specs.length > 0 && (
                  <label className="row small" style={{ gap: 6, marginTop: 4 }}>
                    <input type="checkbox" checked={specOn} onChange={(ev) => setSpecOn(ev.target.checked)} />
                    Especialização aplicável: {specs.map((s) => s.name || 'sem nome').join(', ')} (+1 dado)
                  </label>
                )}
                {mode === 'skill' && specs.length === 0 && (
                  <div className="tiny muted" style={{ marginTop: 4 }}>
                    Sem especialização para esta perícia. Crie até 2 na ficha.
                  </div>
                )}
              </>
            ) : (
              <label className="field">
                <span>Pilha (1–12)</span>
                <div className="stepper">
                  <button onClick={() => setPool(clamp(pool - 1, 1, 12))}>−</button>
                  <span className="val">{pool}</span>
                  <button onClick={() => setPool(clamp(pool + 1, 1, 12))}>+</button>
                </div>
                <div className="tiny muted" style={{ marginTop: 5 }}>
                  Acima de 12: cada 2 dados extras viram 1 sucesso automático (use o campo abaixo).
                </div>
              </label>
            )}

            <div className="grid g2" style={{ marginTop: 10 }}>
              <label className="field">
                <span>Dificuldade</span>
                <select className="select" value={difficulty} onChange={(ev) => setDifficulty(Number(ev.target.value))}>
                  {DIFICULDADES.map((d) => (
                    <option key={d.nome} value={d.alvo}>
                      {d.nome} ({d.alvo})
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Sucessos automáticos</span>
                <input
                  className="input"
                  type="number"
                  value={autoSuccesses}
                  onChange={(ev) => setAutoSuccesses(Number(ev.target.value))}
                />
              </label>
            </div>

            <label className="row small" style={{ gap: 6, marginBottom: 12 }}>
              <input type="checkbox" checked={critSix} onChange={(ev) => setCritSix(ev.target.checked)} />
              Sucesso crítico: 6 vale 2 sucessos
            </label>

            <button className="btn primary" onClick={roll} style={{ width: '100%', justifyContent: 'center' }}>
              🎲 Rolar {char ? computedPool() : pool}d6
            </button>
          </div>

          {result && (
            <div className="panel">
              <div className="row between" style={{ marginBottom: 10 }}>
                <h3 style={{ marginBottom: 0 }}>Resultado</h3>
                <span className="tiny muted">alvo {difficulty}</span>
              </div>
              <div className="row" style={{ gap: 6, marginBottom: 12 }}>
                {result.faces.map((f, i) => (
                  <div
                    key={i}
                    className={`die ${f === 6 ? 'six' : f === 1 ? 'one' : f >= 4 ? 'hit' : ''}`}
                  >
                    {f}
                  </div>
                ))}
              </div>
              <div className="grid g3" style={{ gap: 8 }}>
                <div className="stat">
                  <div className="k">Sucessos</div>
                  <div className="v">{result.successes}</div>
                </div>
                <div className="stat">
                  <div className="k">Excedentes</div>
                  <div className="v" style={{ color: result.successes >= difficulty ? 'var(--green)' : 'var(--muted)' }}>
                    {Math.max(0, result.successes - difficulty)}
                  </div>
                </div>
                <div className="stat">
                  <div className="k">Veredito</div>
                  <div className="v" style={{ fontSize: 14 }}>
                    {result.critFail
                      ? 'Falha crítica'
                      : result.successes >= difficulty
                      ? 'Sucesso'
                      : result.successes === difficulty - 1
                      ? 'Falha por 1'
                      : 'Falha'}
                  </div>
                </div>
              </div>
              {result.ones >= 2 && result.successes === 0 && (
                <p className="small" style={{ color: 'var(--red)', marginBottom: 0 }}>
                  Falha crítica: complicação séria. Em combate, isso pode custar a arma ou o turno.
                </p>
              )}
            </div>
          )}
        </div>

        <div>
          <div className="panel">
            <h3>Fórmula livre</h3>
            <div className="row">
              <input className="input grow" value={formula} onChange={(ev) => setFormula(ev.target.value)} placeholder="2d6+3" />
              <button
                className="btn"
                onClick={() => {
                  try {
                    const res = rollFormula(formula);
                    setFormulaError('');
                    const parts = res.terms.map((t) =>
                      t.kind === 'dice' ? `${t.count}d${t.sides}(${t.faces.join(',')})` : `${t.value}`
                    );
                    setFormulaResult(`${parts.join(' + ')} = ${res.total}`);
                    push('Fórmula', `${formula} → ${res.total}`, true);
                  } catch (err) {
                    setFormulaResult(null);
                    setFormulaError(err instanceof Error ? err.message : 'Fórmula inválida');
                  }
                }}
              >
                🎲 Rolar
              </button>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              {['1d6', '2d6+3', '1d20', '3d6-1', '2d4+1d8+2'].map((f) => (
                <button key={f} className="chip" onClick={() => setFormula(f)}>
                  {f}
                </button>
              ))}
            </div>
            {formulaResult && (
              <div className="stat" style={{ marginTop: 12 }}>
                <div className="k">Total</div>
                <div className="v">{formulaResult}</div>
              </div>
            )}
            {formulaError && <p className="small" style={{ color: 'var(--red)' }}>{formulaError}</p>}
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Histórico</h3>
              {history.length > 0 && (
                <button className="btn sm ghost" onClick={() => setHistory([])}>
                  Limpar
                </button>
              )}
            </div>
            <div className="log" style={{ marginTop: 10 }}>
              {history.length === 0 && <div>Nenhuma rolagem ainda.</div>}
              {history.map((h) => (
                <div key={h.id} style={{ borderLeftColor: h.ok ? 'var(--green)' : 'var(--line)' }}>
                  <strong>{h.label}</strong>
                  <div>{h.detail}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <h3>Tabela de dificuldade</h3>
            <table className="table">
              <tbody>
                {DIFICULDADES.map((d) => (
                  <tr key={d.nome}>
                    <td>{d.nome}</td>
                    <td style={{ textAlign: 'right' }}>{d.alvo} sucesso(s)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h3 style={{ marginBottom: 0 }}>Oposto e em equipe</h3>
          <div className="seg">
            <button className={versusMode === 'oposto' ? 'active' : ''} onClick={() => setVersusMode('oposto')}>
              Teste oposto
            </button>
            <button className={versusMode === 'equipe' ? 'active' : ''} onClick={() => setVersusMode('equipe')}>
              Trabalho em equipe
            </button>
          </div>
        </div>

        {versusMode === 'oposto' ? (
          <>
            <div className="tiny muted" style={{ marginBottom: 10 }}>
              Cada lado rola a própria pilha. Quem tiver mais sucessos vence; a diferença é a margem
              (§7 Oposição).
            </div>
            <div className="grid g3" style={{ gap: 8 }}>
              <label className="field">
                <span>Sua pilha</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={12}
                  value={oppMine}
                  onChange={(ev) => setOppMine(Number(ev.target.value))}
                />
              </label>
              <label className="field">
                <span>Pilha do NPC</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={12}
                  value={oppTheirs}
                  onChange={(ev) => setOppTheirs(Number(ev.target.value))}
                />
              </label>
              <div className="field">
                <span>&nbsp;</span>
                <div className="row">
                  <button className="btn sm ghost" onClick={() => setOppMine(computedPool())}>
                    Usar a minha pilha
                  </button>
                  <button className="btn primary" onClick={rollOpposed}>
                    🎲 Rolar
                  </button>
                </div>
              </div>
            </div>

            {opposed && (
              <div className="grid g2" style={{ gap: 8, marginTop: 10 }}>
                <div className="stat">
                  <div className="k">Você</div>
                  <div className="v">
                    {opposed.mine.successes}{' '}
                    <small>sucesso(s)</small>
                  </div>
                  <div className="tiny muted">{opposed.mine.faces.join(' ')}</div>
                </div>
                <div className="stat">
                  <div className="k">NPC</div>
                  <div className="v">
                    {opposed.theirs.successes} <small>sucesso(s)</small>
                  </div>
                  <div className="tiny muted">{opposed.theirs.faces.join(' ')}</div>
                </div>
                <div className="stat" style={{ gridColumn: '1 / -1' }}>
                  <div className="k">Resultado</div>
                  <div className="v" style={{ fontSize: 15 }}>
                    {opposed.mine.successes === opposed.theirs.successes
                      ? 'Empate: mantém o estado, sem vantagem narrativa.'
                      : opposed.mine.successes > opposed.theirs.successes
                      ? `Você vence por ${opposed.mine.successes - opposed.theirs.successes}.`
                      : `O NPC vence por ${opposed.theirs.successes - opposed.mine.successes}.`}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="tiny muted" style={{ marginBottom: 10 }}>
              O líder rola o teste. Cada ajudante rola só o Atributo contra Dif 2 e dá +1 dado ao líder
              (máx. +2). Falha do ajudante não atrapalha (§11).
            </div>
            <div className="grid g3" style={{ gap: 8 }}>
              <label className="field">
                <span>Pilha do líder</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={12}
                  value={leaderPool}
                  onChange={(ev) => setLeaderPool(Number(ev.target.value))}
                />
              </label>
              <label className="field">
                <span>Ajudantes (0–2)</span>
                <div className="stepper">
                  <button onClick={() => setHelperCount(clamp(helperCount - 1, 0, 2))}>−</button>
                  <span className="val">{helperCount}</span>
                  <button onClick={() => setHelperCount(clamp(helperCount + 1, 0, 2))}>+</button>
                </div>
              </label>
              <label className="field">
                <span>Atributo do ajudante</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={12}
                  value={helperAttr}
                  onChange={(ev) => setHelperAttr(Number(ev.target.value))}
                />
              </label>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn sm ghost" onClick={() => setLeaderPool(computedPool())}>
                Usar a minha pilha
              </button>
              <button className="btn primary" onClick={rollTeam}>
                🎲 Rolar equipe
              </button>
            </div>

            {team && (
              <div className="grid" style={{ gap: 8, marginTop: 10 }}>
                {team.helpers.length === 0 && <div className="tiny muted">Sem ajudantes: o líder rolou sozinho.</div>}
                {team.helpers.map((h, i) => (
                  <div key={i} className="row between">
                    <span className="small">Ajudante {i + 1}</span>
                    <span className="tiny muted">{h.faces.join(' ')}</span>
                    <span className={`pill ${h.ok ? 'Ileso' : 'Caído'}`}>{h.ok ? '+1 dado' : 'sem ajuda'}</span>
                  </div>
                ))}
                <div className="stat">
                  <div className="k">Líder · {clamp(leaderPool + team.bonus, 1, 12)}d6 (+{team.bonus})</div>
                  <div className="v">
                    {team.leader.successes} <small>sucesso(s)</small>
                  </div>
                  <div className="tiny muted">
                    {team.leader.faces.join(' ')} · alvo {difficulty} ·{' '}
                    {team.leader.successes >= difficulty
                      ? `sucesso com ${team.leader.successes - difficulty} excedente(s)`
                      : 'falha'}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
