import { useState } from 'react';
import type { Character, Combat, Combatant } from '../types';
import { CONDITIONS, applyDamage, estado } from '../lib/rules';
import { clamp, uid } from '../lib/dice';

interface Props {
  combat: Combat | null;
  setCombat: React.Dispatch<React.SetStateAction<Combat | null>>;
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
  narrator: boolean;
  setNarrator: (v: boolean) => void;
}

export default function CombatView({ combat, setCombat, chars, setChars, narrator, setNarrator }: Props) {
  const [board, setBoard] = useState(false);
  const [name, setName] = useState('');
  const [init, setInit] = useState(2);
  const [vit, setVit] = useState(5);
  const [def, setDef] = useState(2);
  const [pool, setPool] = useState(3);
  const [reducao, setReducao] = useState(0);

  function createEmpty() {
    setCombat({ id: uid('combat'), name: 'Novo combate', round: 1, turn: 0, combatants: [], log: [] });
  }

  function update(updater: (c: Combat) => Combat) {
    setCombat((prev) => (prev ? updater(prev) : prev));
  }

  function log(text: string) {
    update((c) => ({ ...c, log: [...c.log, text] }));
  }

  function addCombatant(cb: Combatant) {
    update((c) => ({
      ...c,
      combatants: [...c.combatants, cb].sort((a, b) => b.init - a.init),
      log: [...c.log, `${cb.name} entrou (iniciativa ${cb.init}).`],
    }));
  }

  function addManual() {
    if (!combat) return;
    if (!name.trim()) return;
    addCombatant({
      id: uid('cb'),
      name: name.trim(),
      init,
      vit,
      vitMax: vit,
      defesa: def,
      pool,
      ameaca: 0,
      reducao,
      conditions: [],
      isPC: false,
      info: `Pool ${pool} · Def ${def}`,
    });
    setName('');
  }

  function importCharacter(c: Character) {
    const max = c.vitMaxOverride ?? 5 + c.attrs.corpo * 2;
    addCombatant({
      id: uid('cb'),
      name: c.name,
      init: c.attrs.agilidade + c.attrs.mente,
      vit: c.vit,
      vitMax: max,
      defesa: c.attrs.agilidade,
      pool: Math.max(1, c.attrs.corpo + (c.skills.luta ?? 0)),
      ameaca: 0,
      reducao: c.armorReducao,
      conditions: c.estabilizado ? ['Estabilizado'] : [],
      isPC: !c.npc,
      characterId: c.id,
      info: `${c.npc ? 'NPC' : 'PC'} · Def ${c.attrs.agilidade}`,
    });
  }

  function syncCharacter(cb: Combatant) {
    if (!cb.characterId) return;
    setChars((prev) =>
      prev.map((c) =>
        c.id === cb.characterId
          ? {
              ...c,
              vit: clamp(cb.vit, 0, cb.vitMax),
              morrendo: cb.conditions.includes('Morrendo'),
              estabilizado: cb.conditions.includes('Estabilizado'),
            }
          : c
      )
    );
  }

  function changeVit(cb: Combatant, delta: number) {
    const next = clamp(cb.vit + delta, 0, cb.vitMax);
    patch(cb.id, { vit: next });
  }

  function patch(id: string, patchObj: Partial<Combatant>) {
    update((c) => ({
      ...c,
      combatants: c.combatants.map((x) => (x.id === id ? { ...x, ...patchObj } : x)),
    }));
  }

  function applyDamageTo(cb: Combatant, bruto: number) {
    const result = applyDamage(cb.vit, cb.vitMax, bruto, cb.reducao, cb.conditions.includes('Morrendo'));
    const conditions = cb.conditions.filter((x) => x !== 'Estabilizado');
    if (result.morrendo) conditions.push('Morrendo');
    if (result.morto) conditions.push('Morto');
    patch(cb.id, { vit: result.vit, conditions });
    log(
      `${cb.name} sofre ${result.danoFinal} de dano${cb.reducao ? ` (redução ${cb.reducao})` : ''}. Vit ${result.vit}/${cb.vitMax}.${
        result.nota ? ` ${result.nota}.` : ''
      }${result.morto ? ' MORTO.' : ''}`
    );
    const updated = { ...cb, vit: result.vit, conditions };
    syncCharacter(updated);
  }

  function nextTurn() {
    update((c) => {
      if (!c.combatants.length) return c;
      const turn = c.turn + 1;
      if (turn >= c.combatants.length) {
        return { ...c, turn: 0, round: c.round + 1, log: [...c.log, `— Rodada ${c.round + 1} —`] };
      }
      const active = c.combatants[turn];
      return { ...c, turn, log: [...c.log, `Turno de ${active.name}.`] };
    });
  }

  function prevTurn() {
    update((c) => {
      if (!c.combatants.length) return c;
      if (c.turn === 0) {
        return { ...c, turn: Math.max(0, c.combatants.length - 1), round: Math.max(1, c.round - 1) };
      }
      return { ...c, turn: c.turn - 1 };
    });
  }

  if (!combat) {
    return (
      <>
        <div className="view-head">
          <div>
            <h2>Combate e iniciativa</h2>
            <p>
              Rastreie turnos, vitalidade e condições. A ficha do jogador é atualizada quando o
              personagem está ligado a ela. Ordem: iniciativa (Agi + Men), do maior para o menor.
            </p>
          </div>
          <button className="btn primary" onClick={createEmpty}>
            + Novo combate
          </button>
        </div>
        <div className="empty">
          Nenhum combate ativo. Crie um combate vazio, puxe um encontro do gerador ou use “⚔️ Combate”
          dentro de uma ficha.
        </div>
      </>
    );
  }

  const sorted = [...combat.combatants].sort((a, b) => b.init - a.init);
  const activeId = sorted[combat.turn]?.id;
  const totalThreat = sorted.reduce((sum, c) => sum + (c.ameaca || 0), 0);

  return (
    <>
      <div className="view-head">
        <div>
          <h2>{combat.name}</h2>
          <p>
            Rodada {combat.round} · turno {clamp(combat.turn + 1, 1, Math.max(1, sorted.length))} de{' '}
            {sorted.length} · ameaça total {totalThreat}
          </p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setBoard(true)}>
            📺 Projetar na TV
          </button>
          <button className={`btn ${narrator ? 'primary' : ''}`} onClick={() => setNarrator(!narrator)}>
            {narrator ? '👁️ Narrador ligado' : '👁️ Narrador'}
          </button>
          <button className="btn" onClick={prevTurn}>
            ← Turno
          </button>
          <button className="btn primary" onClick={nextTurn}>
            Próximo turno →
          </button>
          <button
            className="btn danger sm"
            onClick={() => {
              if (confirm('Encerrar e limpar este combate?')) setCombat(null);
            }}
          >
            Encerrar
          </button>
        </div>
      </div>

      <div className="grid g2">
        <div>
          <div className="panel">
            <h3>Combatentes</h3>
            {sorted.length === 0 ? (
              <div className="empty">Adicione personagens abaixo.</div>
            ) : (
              <div className="grid" style={{ gap: 8 }}>
                {sorted.map((cb, i) => {
                  const pct = clamp((cb.vit / Math.max(1, cb.vitMax)) * 100, 0, 100);
                  return (
                    <div key={cb.id} className={`combatant ${cb.id === activeId ? 'active' : ''}`}>
                      <div className="init">
                        {cb.init}
                        <small>{cb.id === activeId ? 'VEZ' : `#${i + 1}`}</small>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="row between" style={{ gap: 8 }}>
                          <input
                            className="input"
                            style={{ padding: '5px 8px', border: 0, background: 'transparent', fontSize: 16 }}
                            value={cb.name}
                            onChange={(ev) => patch(cb.id, { name: ev.target.value })}
                          />
                          <span className="tiny muted" style={{ whiteSpace: 'nowrap' }}>
                            {narrator ? estado(cb.vit, cb.vitMax, cb.conditions.includes('Morrendo')) : `${cb.vit}/${cb.vitMax}`}
                          </span>
                        </div>
                        <div className="bar" style={{ margin: '4px 0 6px' }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              background: pct <= 25 ? 'var(--red)' : pct <= 50 ? 'var(--accent)' : 'var(--green)',
                            }}
                          />
                        </div>
                        <div className="row" style={{ gap: 4 }}>
                          <span className="chip">Def {cb.defesa}</span>
                          {cb.reducao > 0 && <span className="chip">Red {cb.reducao}</span>}
                          {cb.conditions.map((cond) => (
                            <span key={cond} className="tag">
                              {cond}
                              <button
                                style={{ background: 'none', border: 0, color: 'inherit', padding: 0 }}
                                onClick={() =>
                                  patch(cb.id, { conditions: cb.conditions.filter((x) => x !== cond) })
                                }
                              >
                                ✕
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="controls row" style={{ gap: 4 }}>
                        <button className="btn sm" onClick={() => changeVit(cb, -1)}>
                          −1
                        </button>
                        <button
                          className="btn sm"
                          onClick={() => {
                            const raw = prompt(`Dano bruto em ${cb.name}:`, '3');
                            if (raw) applyDamageTo(cb, Number(raw) || 0);
                          }}
                        >
                          🩸 Dano
                        </button>
                        <button className="btn sm" onClick={() => changeVit(cb, 1)}>
                          +1
                        </button>
                        <select
                          className="input"
                          style={{ width: 104, padding: '6px 8px', fontSize: 13.5 }}
                          value=""
                          onChange={(ev) => {
                            if (!ev.target.value) return;
                            patch(cb.id, { conditions: [...cb.conditions, ev.target.value] });
                          }}
                        >
                          <option value="">status…</option>
                          {CONDITIONS.map((cond) => (
                            <option key={cond}>{cond}</option>
                          ))}
                        </select>
                        <button
                          className="btn sm ghost"
                          onClick={() => {
                            update((c) => ({
                              ...c,
                              combatants: c.combatants.filter((x) => x.id !== cb.id),
                              turn: 0,
                              log: [...c.log, `${cb.name} saiu do combate.`],
                            }));
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="panel">
            <h3>Adicionar combatente</h3>
            <div className="grid g2" style={{ gap: 8 }}>
              <label className="field">
                <span>Nome</span>
                <input className="input" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Goblin 1" />
              </label>
              <label className="field">
                <span>Iniciativa / Pool</span>
                <div className="row">
                  <input className="input" type="number" value={init} onChange={(ev) => setInit(Number(ev.target.value))} />
                  <input className="input" type="number" value={pool} onChange={(ev) => setPool(Number(ev.target.value))} />
                </div>
              </label>
              <label className="field">
                <span>Vitalidade</span>
                <input className="input" type="number" value={vit} onChange={(ev) => setVit(Number(ev.target.value))} />
              </label>
              <label className="field">
                <span>Defesa / Redução</span>
                <div className="row">
                  <input className="input" type="number" value={def} onChange={(ev) => setDef(Number(ev.target.value))} />
                  <input
                    className="input"
                    type="number"
                    value={reducao}
                    onChange={(ev) => setReducao(Number(ev.target.value))}
                  />
                </div>
              </label>
            </div>
            <button className="btn" onClick={addManual}>
              + Adicionar
            </button>

            {chars.length > 0 && (
              <>
                <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
                  Puxar da ficha
                </div>
                <div className="row">
                  {chars.map((c) => (
                    <button key={c.id} className="chip" onClick={() => importCharacter(c)}>
                      + {c.name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div>
          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Registro</h3>
              <span className="tiny muted">{combat.log.length} eventos</span>
            </div>
            <div className="log" style={{ marginTop: 10 }}>
              {[...combat.log].slice(-60).reverse().map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </div>
            <button
              className="btn sm ghost"
              style={{ marginTop: 8 }}
              onClick={() => update((c) => ({ ...c, log: [] }))}
            >
              Limpar registro
            </button>
          </div>

          <div className="panel">
            <h3>Ajuda rápida</h3>
            <div className="small muted" style={{ lineHeight: 1.6 }}>
              <div>• Ataque: sucessos ≥ Defesa acerta.</div>
              <div>• Dano final = arma + excedentes − redução (mín. 0).</div>
              <div>• 2+ inimigos no mesmo alvo: +1 dado (4+: +2).</div>
              <div>• Caído: rola Vontade (2) no início do turno.</div>
              <div>• Morrendo: rola Vigor (3) por turno ou morre.</div>
              <div>• Estabilizado para o teste de Vigor; perde com dano ≥ 1.</div>
            </div>
          </div>
        </div>
      </div>

      {board && (
        <div className="board">
          <div className="board-head">
            <div>
              <div className="tiny muted">{combat.name}</div>
              <div className="board-round">Rodada {combat.round}</div>
            </div>
            <div className="row">
              <button className="btn" onClick={() => setNarrator(!narrator)}>
                {narrator ? '👁️ Estados' : '👁️ Números'}
              </button>
              <button className="btn" onClick={prevTurn}>
                ←
              </button>
              <button className="btn primary" onClick={nextTurn}>
                Próximo turno →
              </button>
              <button className="btn" onClick={() => {
                if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
                else void document.exitFullscreen();
              }}>
                ⛶ Tela cheia
              </button>
              <button className="btn ghost" onClick={() => setBoard(false)}>
                Fechar
              </button>
            </div>
          </div>
          {sorted.length === 0 ? (
            <div className="empty">Nenhum combatente. Adicione na aba Combate.</div>
          ) : (
            <div className="board-grid">
              {sorted.map((cb) => {
                const est = estado(cb.vit, cb.vitMax, cb.conditions.includes('Morrendo'));
                const pct = clamp((cb.vit / Math.max(1, cb.vitMax)) * 100, 0, 100);
                return (
                  <div key={cb.id} className={`board-card ${cb.id === activeId ? 'active' : ''} ${est}`}>
                    <div className="board-name">{cb.name}</div>
                    <div className="board-vit">
                      {narrator ? est : (
                        <>
                          {cb.vit}
                          <small>/{cb.vitMax}</small>
                        </>
                      )}
                    </div>
                    <div className="bar big">
                      <div
                        style={{
                          width: `${pct}%`,
                          background: pct <= 25 ? 'var(--red)' : pct <= 50 ? 'var(--accent)' : 'var(--green)',
                        }}
                      />
                    </div>
                    <div className="board-cond">
                      {cb.conditions.length === 0 ? <span className="tiny muted">sem condição</span> : cb.conditions.map((c) => <span key={c} className="tag">{c}</span>)}
                    </div>
                    {cb.id === activeId && <div className="board-turn">VEZ</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}
