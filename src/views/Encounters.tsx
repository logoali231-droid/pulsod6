import { useState } from 'react';
import type { Character, CompendiumEntry, Encounter, Enemy } from '../types';
import { ENCOUNTER_DIFFICULTIES, SETTINGS, COMPLICATIONS, ENCOUNTER_GOALS, ARCHETYPES, TRICKS } from '../data/rules';
import { buildEnemy, generateEncounter, targetThreat } from '../data/compendium';
import { clamp, uid } from '../lib/dice';

interface Props {
  encounters: Encounter[];
  setEncounters: React.Dispatch<React.SetStateAction<Encounter[]>>;
  chars: Character[];
  entries: CompendiumEntry[];
  onSendToCombat: (enc: Encounter) => void;
}

export default function Encounters({ encounters, setEncounters, chars, entries, onSendToCombat }: Props) {
  const pcs = chars.filter((c) => !c.npc).length || 4;
  const [pcCount, setPcCount] = useState(pcs);
  const [difficulty, setDifficulty] = useState('Médio');
  const [setting, setSetting] = useState('Fantasia');
  const [openId, setOpenId] = useState<string | null>(null);
  const [quickArchetype, setQuickArchetype] = useState('Capanga');
  const [quickEnemy, setQuickEnemy] = useState<Enemy | null>(null);

  const preview = targetThreat(pcCount, difficulty);

  function create() {
    const enc = generateEncounter(pcCount, difficulty, setting);
    enc.complication = COMPLICATIONS[Math.floor(Math.random() * COMPLICATIONS.length)];
    enc.objective = ENCOUNTER_GOALS[Math.floor(Math.random() * ENCOUNTER_GOALS.length)];
    setEncounters((prev) => [enc, ...prev]);
    setOpenId(enc.id);
  }

  function update(id: string, patch: Partial<Encounter>) {
    setEncounters((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function remove(id: string) {
    if (!confirm('Apagar este encontro?')) return;
    setEncounters((prev) => prev.filter((e) => e.id !== id));
  }

  function quickGenerate() {
    const arch = ARCHETYPES.find((a) => a.nome === quickArchetype);
    if (!arch) return;
    setQuickEnemy(buildEnemy(arch.nome as Enemy['archetype'], { setting }));
  }

  function addQuickTo(enc: Encounter) {
    if (!quickEnemy) return;
    update(enc.id, {
      enemies: [...enc.enemies, { ...quickEnemy, id: uid('enemy') }],
      threat: enc.threat + quickEnemy.ameaca,
    });
  }

  const opened = encounters.find((e) => e.id === openId) ?? null;

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Gerador de encontros</h2>
          <p>
            Ameaça total = soma das ameaças. Médio = número de PCs. O gerador respeita a calibragem
            do Pulso d6 e evita todos os inimigos iguais.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="grid g3">
          <label className="field">
            <span>Número de PCs</span>
            <div className="stepper">
              <button onClick={() => setPcCount(clamp(pcCount - 1, 1, 12))}>−</button>
              <span className="val">{pcCount}</span>
              <button onClick={() => setPcCount(clamp(pcCount + 1, 1, 12))}>+</button>
            </div>
          </label>
          <label className="field">
            <span>Dificuldade</span>
            <select className="select" value={difficulty} onChange={(ev) => setDifficulty(ev.target.value)}>
              {ENCOUNTER_DIFFICULTIES.map((d) => (
                <option key={d.nome}>{d.nome}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Cenário</span>
            <select className="select" value={setting} onChange={(ev) => setSetting(ev.target.value)}>
              {SETTINGS.filter((s) => s !== 'Genérico').map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="row between">
          <span className="small muted">
            Ameaça alvo: <strong>{preview}</strong> ·{' '}
            {ENCOUNTER_DIFFICULTIES.find((d) => d.nome === difficulty)?.desc}
          </span>
          <button className="btn primary" onClick={create}>
            ⚡ Gerar encontro
          </button>
        </div>
      </div>

      <div className="panel">
        <h3>Gerador rápido de inimigo</h3>
        <div className="row">
          <select className="select" style={{ width: 160 }} value={quickArchetype} onChange={(ev) => setQuickArchetype(ev.target.value)}>
            {ARCHETYPES.map((a) => (
              <option key={a.nome}>{a.nome}</option>
            ))}
          </select>
          <button className="btn" onClick={quickGenerate}>
            🎲 Sortear statblock
          </button>
          {quickEnemy && (
            <button className="btn sm" onClick={() => addQuickTo(opened ?? { ...newEmptyEncounter() } as Encounter)} disabled={!opened}>
              + No encontro aberto
            </button>
          )}
        </div>
        {quickEnemy && (
          <div className="grid g2" style={{ marginTop: 12 }}>
            <div className="stat">
              <div className="k">{quickEnemy.archetype} · {quickEnemy.subtype}</div>
              <div className="v" style={{ fontSize: 15 }}>{quickEnemy.name}</div>
            </div>
            <div className="stat">
              <div className="k">Números</div>
              <div className="small">
                Pool {quickEnemy.pool} · Defesa {quickEnemy.defesa} · Vit {quickEnemy.vitMax} · Ameaça {quickEnemy.ameaca}
              </div>
            </div>
            <div className="stat">
              <div className="k">Truque</div>
              <div className="small">{quickEnemy.trick}</div>
            </div>
            <div className="stat">
              <div className="k">Fraqueza</div>
              <div className="small">{quickEnemy.weakness}</div>
            </div>
            <div className="row" style={{ gridColumn: '1 / -1' }}>
              <CompendiumPeek entries={entries} enemy={quickEnemy} />
            </div>
          </div>
        )}
      </div>

      <div className="panel">
        <h3>Encontros salvos ({encounters.length})</h3>
        {encounters.length === 0 ? (
          <div className="empty">Nenhum encontro. Gere um acima.</div>
        ) : (
          <div className="grid" style={{ gap: 8 }}>
            {encounters.map((enc) => (
              <div key={enc.id} className="entry">
                <div className="row between">
                  <div>
                    <h4>{enc.name}</h4>
                    <div className="tiny muted">
                      {enc.difficulty} · ameaça {enc.threat}/{enc.target} · {enc.enemies.length} inimigos
                    </div>
                  </div>
                  <div className="row">
                    <button className="btn sm" onClick={() => setOpenId(openId === enc.id ? null : enc.id)}>
                      {openId === enc.id ? 'Fechar' : 'Abrir'}
                    </button>
                    <button className="btn sm primary" onClick={() => onSendToCombat(enc)}>
                      ⚔️ Combate
                    </button>
                    <button className="btn sm danger" onClick={() => remove(enc.id)}>
                      ✕
                    </button>
                  </div>
                </div>

                {openId === enc.id && (
                  <div style={{ marginTop: 12 }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Inimigo</th>
                          <th>Pool</th>
                          <th>Def</th>
                          <th>Vit</th>
                          <th>Am.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {enc.enemies.map((en) => (
                          <tr key={en.id}>
                            <td>
                              {en.name} <span className="tiny muted">· {en.subtype}</span>
                            </td>
                            <td>{en.pool}</td>
                            <td>{en.defesa}</td>
                            <td>{en.vitMax}</td>
                            <td>{en.ameaca}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="grid g2" style={{ marginTop: 12 }}>
                      <label className="field">
                        <span>Objetivo</span>
                        <input
                          className="input"
                          value={enc.objective}
                          onChange={(ev) => update(enc.id, { objective: ev.target.value })}
                        />
                      </label>
                      <label className="field">
                        <span>Obstáculo</span>
                        <input
                          className="input"
                          value={enc.obstacle}
                          onChange={(ev) => update(enc.id, { obstacle: ev.target.value })}
                          placeholder="O que impede o grupo?"
                        />
                      </label>
                      <label className="field">
                        <span>Consequência da falha</span>
                        <input
                          className="input"
                          value={enc.consequence}
                          onChange={(ev) => update(enc.id, { consequence: ev.target.value })}
                          placeholder="O que acontece se falharem?"
                        />
                      </label>
                      <label className="field">
                        <span>Complicação (Ato 2)</span>
                        <input
                          className="input"
                          value={enc.complication}
                          onChange={(ev) => update(enc.id, { complication: ev.target.value })}
                        />
                      </label>
                    </div>

                    <div className="row" style={{ marginTop: 6 }}>
                      <button
                        className="btn sm"
                        onClick={() => {
                          const sub = enc.enemies.length
                            ? enc.enemies[enc.enemies.length - 1].archetype
                            : 'Capanga';
                          const en = buildEnemy(sub as Enemy['archetype'], { setting: enc.name.includes('Cyber') ? 'Cyberpunk' : 'Genérico' });
                          update(enc.id, { enemies: [...enc.enemies, en], threat: enc.threat + en.ameaca });
                        }}
                      >
                        + Reforço
                      </button>
                      <button
                        className="btn sm ghost"
                        onClick={() => {
                          const en1 = buildEnemy('Capanga', { setting: 'Genérico' });
                          update(enc.id, { enemies: [...enc.enemies, en1], threat: enc.threat + en1.ameaca });
                        }}
                      >
                        + Capanga
                      </button>
                      <button
                        className="btn sm ghost"
                        onClick={() => update(enc.id, { complication: COMPLICATIONS[Math.floor(Math.random() * COMPLICATIONS.length)] })}
                      >
                        🎲 Sortear complicação
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function newEmptyEncounter(): Encounter {
  return {
    id: uid('enc'),
    name: 'Encontro',
    difficulty: 'Médio',
    target: 4,
    threat: 0,
    enemies: [],
    objective: '',
    obstacle: '',
    consequence: '',
    complication: '',
    createdAt: Date.now(),
  };
}

function CompendiumPeek({ entries, enemy }: { entries: CompendiumEntry[]; enemy: Enemy }) {
  const trick = entries.find((x) => x.category === 'Truque' && enemy.trick.startsWith(x.name));
  const match = entries.find((x) => x.category === 'Inimigo' && x.name === enemy.archetype);
  return (
    <div className="tiny muted" style={{ lineHeight: 1.6 }}>
      {match && <div>Arquétipo: {match.text}</div>}
      {trick && <div>Truque: {trick.text}</div>}
      <div>{TRICKS.length} truques disponíveis no compêndio.</div>
    </div>
  );
}
