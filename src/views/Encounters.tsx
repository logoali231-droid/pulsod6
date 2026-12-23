import { useState } from 'react';
import type { Character, CompendiumEntry, Encounter, Enemy } from '../types';
import { ENCOUNTER_DIFFICULTIES, SETTINGS, COMPLICATIONS, ARCHETYPES, TRICKS } from '../data/rules';
import { buildEnemy, generateEncounter, targetThreat } from '../data/compendium';
import { clamp, uid } from '../lib/dice';

/**
 * Encontros (auditoria #43–46, #91–92): usa o gerador do lote B, mostra
 * truques[]/fraqueza opcional/redução/especialidade, ajustes de antagonista
 * na UI, tipo de encontro + 3 atos editáveis (complicação = Ato 2, campo do
 * narrador), ameaça real recalculada vs alvo com aviso.
 * Defensivo: encontros/inimigos salvos antigos sem os campos novos ganham
 * defaults na leitura.
 */

const TIPOS: { nome: string; desc: string }[] = [
  { nome: 'Combate', desc: 'Ataque vs Defesa; dura 3–6 rodadas.' },
  { nome: 'Perseguição', desc: 'Testes prolongados opostos; acumula 5 marcadores para fugir.' },
  { nome: 'Negociação', desc: 'Regras sociais; NPC precisa subir 2 passos de atitude.' },
  { nome: 'Exploração', desc: 'Série de 3–5 testes; falhas geram Fadiga ou combate.' },
  { nome: 'Puzzle', desc: 'Teste prolongado (Dif total 6–10); cada falha = 1 rodada perdida.' },
];

/** 5 encontros prontos citados no livro (VI-B); gerados com tipo/dificuldade. */
const PRONTOS: { nome: string; tipo: string; dificuldade: string; cenario: string }[] = [
  { nome: 'Emboscada de bandidos', tipo: 'Combate', dificuldade: 'Médio', cenario: 'Fantasia' },
  { nome: 'Invasão de servidor', tipo: 'Puzzle', dificuldade: 'Difícil', cenario: 'Cyberpunk' },
  { nome: 'Culto no porão', tipo: 'Combate', dificuldade: 'Difícil', cenario: 'Terror' },
  { nome: 'Travessia pós-apoc', tipo: 'Exploração', dificuldade: 'Médio', cenario: 'Pós-Apocalíptico' },
  { nome: 'Perseguição de carro', tipo: 'Perseguição', dificuldade: 'Médio', cenario: 'Cyberpunk' },
];

function normalizeEnemy(raw: Enemy): Enemy {
  const r = raw as Partial<Enemy> & Enemy;
  const tricks = r.tricks && r.tricks.length ? r.tricks : r.trick ? [r.trick] : [];
  return {
    ...r,
    id: r.id ?? uid('enemy'),
    name: r.name ?? 'Inimigo',
    archetype: r.archetype ?? 'Capanga',
    subtype: r.subtype ?? '',
    pool: clamp(Math.floor(r.pool ?? 3), 1, 12),
    defesa: clamp(Math.floor(r.defesa ?? 2), 0, 8),
    vitMax: clamp(Math.floor(r.vitMax ?? r.vit ?? 5), 1, 40),
    vit: clamp(Math.floor(r.vit ?? r.vitMax ?? 5), 0, clamp(Math.floor(r.vitMax ?? r.vit ?? 5), 1, 40)),
    ameaca: Math.max(0, r.ameaca ?? 1),
    tricks,
    trick: tricks[0] ?? '',
    weakness: r.weakness ?? '',
    reducao: clamp(Math.floor(r.reducao ?? 0), 0, 6),
    especialidade: r.especialidade ?? '',
    desc: r.desc ?? '',
    magias: Array.isArray(r.magias) ? r.magias.filter((x): x is string => typeof x === 'string') : [],
  };
}

function normalizeEncounter(raw: Encounter): Encounter {
  const r = raw as Partial<Encounter> & Encounter;
  const enemies = (r.enemies ?? []).map(normalizeEnemy);
  const atos = {
    ato1: r.atos?.ato1 ?? '',
    ato2: r.atos?.ato2 ?? r.complication ?? '',
    ato3: r.atos?.ato3 ?? '',
  };
  return {
    ...r,
    id: r.id ?? uid('enc'),
    name: r.name ?? 'Encontro',
    difficulty: r.difficulty ?? 'Médio',
    target: Math.max(0, r.target ?? 0),
    threat: ameacaReal(enemies),
    enemies,
    objective: r.objective ?? '',
    obstacle: r.obstacle ?? '',
    consequence: r.consequence ?? '',
    complication: atos.ato2,
    tipo: TIPOS.some((t) => t.nome === r.tipo) ? (r.tipo as string) : 'Combate',
    atos,
    createdAt: r.createdAt ?? Date.now(),
  };
}

function ameacaReal(enemies: Enemy[]): number {
  return Math.round(enemies.reduce((s, e) => s + (e.ameaca || 0), 0) * 2) / 2;
}

const AJUSTE_MUITOS = 'Ajuste: Muitos (3+) — +1 ataque, −1 Defesa';
const AJUSTE_SOZINHO = 'Ajuste: Sozinho — +1 Vit, +1 Defesa';
const AJUSTE_ARMA = 'Ajuste: Arma melhor — +1 dano';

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
  const [tipo, setTipo] = useState('Combate');
  const [openId, setOpenId] = useState<string | null>(null);
  const [quickArchetype, setQuickArchetype] = useState('Capanga');
  const [quickEnemy, setQuickEnemy] = useState<Enemy | null>(null);
  const [addArchetype, setAddArchetype] = useState('Capanga');

  const preview = targetThreat(pcCount, difficulty);
  const lista = encounters.map(normalizeEncounter);
  const opened = lista.find((e) => e.id === openId) ?? null;

  function create(nome?: string, tipoEnc?: string, dif?: string, cenario?: string) {
    const enc = generateEncounter(pcCount, dif ?? difficulty, cenario ?? setting, nome);
    // Objetivo e complicação são do narrador (Ato 2): não sorteia sozinho.
    const pronto = normalizeEncounter({
      ...enc,
      tipo: tipoEnc ?? tipo,
      objective: enc.objective ?? '',
      // Preserva a sugestão de Ato 2 do gerador (rotulada como sugestão);
      // objetivo/obstáculo/consequência continuam campos do narrador.
      complication: enc.complication ?? '',
      atos: enc.atos ?? { ato1: '', ato2: enc.complication ?? '', ato3: '' },
    });
    setEncounters((prev) => [pronto, ...prev.map(normalizeEncounter)]);
    setOpenId(pronto.id);
  }

  function update(id: string, patch: Partial<Encounter>) {
    setEncounters((prev) =>
      prev.map((raw) => {
        const e = normalizeEncounter(raw);
        if (e.id !== id) return e;
        const next = { ...e, ...patch };
        next.enemies = next.enemies.map(normalizeEnemy);
        next.threat = ameacaReal(next.enemies);
        next.complication = next.atos.ato2;
        return next;
      })
    );
  }

  function updateEnemy(enc: Encounter, enemyId: string, patch: Partial<Enemy>) {
    update(enc.id, {
      enemies: enc.enemies.map((en) => (en.id === enemyId ? normalizeEnemy({ ...en, ...patch }) : en)),
    });
  }

  function remove(id: string) {
    if (!confirm('Apagar este encontro?')) return;
    setEncounters((prev) => prev.filter((e) => e.id !== id));
  }

  function quickGenerate() {
    const arch = ARCHETYPES.find((a) => a.nome === quickArchetype);
    if (!arch) return;
    setQuickEnemy(normalizeEnemy(buildEnemy(arch.nome as Enemy['archetype'], { setting })));
  }

  function addQuickTo(enc: Encounter) {
    if (!quickEnemy) return;
    update(enc.id, { enemies: [...enc.enemies, { ...quickEnemy, id: uid('enemy') }] });
  }

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Gerador de encontros</h2>
          <p>
            Ameaça total = soma das ameaças (recalculada dos inimigos, não do alvo). Médio = número
            de PCs. Truques por arquétipo (Horda 0 … Lendário 4), fraqueza opcional, nunca todos
            iguais; Horda entra no mínimo em dupla quando usada.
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
              {ENCOUNTER_DIFFICULTIES.map((d) => <option key={d.nome}>{d.nome}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Cenário</span>
            <select className="select" value={setting} onChange={(ev) => setSetting(ev.target.value)}>
              {SETTINGS.filter((s) => s !== 'Genérico').map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Tipo de encontro</span>
            <select className="select" value={tipo} onChange={(ev) => setTipo(ev.target.value)}>
              {TIPOS.map((t) => <option key={t.nome}>{t.nome}</option>)}
            </select>
            <span className="tiny muted">{TIPOS.find((t) => t.nome === tipo)?.desc}</span>
          </label>
        </div>
        <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="small muted">
            Ameaça alvo: <strong>{preview}</strong> · {ENCOUNTER_DIFFICULTIES.find((d) => d.nome === difficulty)?.desc}
          </span>
          <button className="btn primary" onClick={() => create()}>⚡ Gerar encontro</button>
        </div>
        <div className="tiny muted" style={{ margin: '12px 0 6px' }}>Encontros prontos do livro</div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {PRONTOS.map((p) => (
            <button key={p.nome} className="chip" onClick={() => create(p.nome, p.tipo, p.dificuldade, p.cenario)}>
              {p.nome} · {p.tipo} {p.dificuldade}
            </button>
          ))}
        </div>
      </div>

      <div className="panel">
        <h3>Gerador rápido de inimigo</h3>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <select className="select" style={{ width: 160 }} value={quickArchetype} onChange={(ev) => setQuickArchetype(ev.target.value)}>
            {ARCHETYPES.map((a) => <option key={a.nome}>{a.nome}</option>)}
          </select>
          <button className="btn" onClick={quickGenerate}>🎲 Sortear statblock</button>
          {quickEnemy && (
            <button className="btn sm" disabled={!opened} onClick={() => opened && addQuickTo(opened)}>
              + No encontro aberto
            </button>
          )}
        </div>
        {quickEnemy && (
          <div style={{ marginTop: 12 }}>
            <EnemyCard enemy={quickEnemy} entries={entries} onChange={(patch) => setQuickEnemy(normalizeEnemy({ ...quickEnemy, ...patch }))} />
            <CompendiumPeek entries={entries} enemy={quickEnemy} />
          </div>
        )}
      </div>

      <div className="panel">
        <h3>Encontros salvos ({lista.length})</h3>
        {lista.length === 0 ? (
          <div className="empty">Nenhum encontro. Gere um acima.</div>
        ) : (
          <div className="grid" style={{ gap: 8 }}>
            {lista.map((enc) => {
              const abaixo = enc.threat < enc.target;
              const acima = enc.threat > enc.target;
              return (
                <div key={enc.id} className="entry">
                  <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <h4>{enc.name}</h4>
                      <div className="tiny muted">
                        {enc.tipo} · {enc.difficulty} · ameaça real {enc.threat} / alvo {enc.target} · {enc.enemies.length} inimigo(s)
                        {abaixo && <span style={{ color: 'var(--red)' }}> · ⚠️ abaixo do alvo — encontro mais fraco que o pedido</span>}
                        {acima && <span> · acima do alvo</span>}
                      </div>
                    </div>
                    <div className="row">
                      <button className="btn sm" onClick={() => setOpenId(openId === enc.id ? null : enc.id)}>
                        {openId === enc.id ? 'Fechar' : 'Abrir'}
                      </button>
                      <button className="btn sm primary" onClick={() => onSendToCombat(enc)}>⚔️ Combate</button>
                      <button className="btn sm danger" onClick={() => remove(enc.id)}>✕</button>
                    </div>
                  </div>

                  {openId === enc.id && (
                    <div style={{ marginTop: 12 }}>
                      <div className="grid g2" style={{ gap: 8 }}>
                        <label className="field"><span>Nome</span>
                          <input className="input" value={enc.name} onChange={(ev) => update(enc.id, { name: ev.target.value })} />
                        </label>
                        <label className="field"><span>Tipo</span>
                          <select className="select" value={enc.tipo} onChange={(ev) => update(enc.id, { tipo: ev.target.value })}>
                            {TIPOS.map((t) => <option key={t.nome}>{t.nome}</option>)}
                          </select>
                          <span className="tiny muted">{TIPOS.find((t) => t.nome === enc.tipo)?.desc}</span>
                        </label>
                        <label className="field"><span>Ameaça alvo</span>
                          <input className="input" type="number" min={0} max={30} step={0.5} value={enc.target}
                            onChange={(ev) => update(enc.id, { target: clamp(Number(ev.target.value) || 0, 0, 30) })} />
                        </label>
                        <div className="field"><span>Ameaça real</span>
                          <div className="stat">
                            <div className="v" style={{ fontSize: 18, color: abaixo ? 'var(--red)' : undefined }}>{enc.threat}</div>
                            <div className="tiny muted">{abaixo ? `⚠️ ${enc.target - enc.threat} abaixo do alvo` : acima ? `${enc.threat - enc.target} acima do alvo` : 'no alvo'}</div>
                          </div>
                        </div>
                      </div>

                      <div className="grid" style={{ gap: 8, marginTop: 10 }}>
                        {enc.enemies.map((en) => (
                          <EnemyCard
                            key={en.id}
                            enemy={en}
                            entries={entries}
                            onChange={(patch) => updateEnemy(enc, en.id, patch)}
                            onRemove={() => update(enc.id, { enemies: enc.enemies.filter((x) => x.id !== en.id) })}
                            onDuplicate={() => update(enc.id, { enemies: [...enc.enemies, { ...en, id: uid('enemy') }] })}
                          />
                        ))}
                        {enc.enemies.length === 0 && <div className="empty">Sem inimigos — encontro de {enc.tipo.toLowerCase()} pode viver só dos atos.</div>}
                      </div>

                      <div className="row" style={{ marginTop: 10, flexWrap: 'wrap', gap: 6 }}>
                        <select className="select" style={{ width: 150 }} value={addArchetype} onChange={(ev) => setAddArchetype(ev.target.value)}>
                          {ARCHETYPES.map((a) => <option key={a.nome}>{a.nome}</option>)}
                        </select>
                        <button className="btn sm" onClick={() => update(enc.id, { enemies: [...enc.enemies, normalizeEnemy(buildEnemy(addArchetype as Enemy['archetype'], { setting }))] })}>
                          + Adicionar inimigo
                        </button>
                        <button className="btn sm ghost" onClick={() => update(enc.id, { enemies: [...enc.enemies, normalizeEnemy(buildEnemy('Capanga', { setting }))] })}>
                          + Capanga (reforço)
                        </button>
                      </div>

                      <h4 style={{ margin: '16px 0 8px' }}>Estrutura em 3 atos</h4>
                      <div className="grid" style={{ gap: 8 }}>
                        <label className="field"><span>Ato 1 · Abertura (escolha tática importante)</span>
                          <input className="input" value={enc.atos.ato1} placeholder="Como a cena abre?"
                            onChange={(ev) => update(enc.id, { atos: { ...enc.atos, ato1: ev.target.value } })} />
                        </label>
                        <label className="field"><span>Ato 2 · Escalada (complicação)</span>
                          <div className="row">
                            <input className="input grow" value={enc.atos.ato2} placeholder="Complicação do narrador — entra na escalada"
                              onChange={(ev) => update(enc.id, { atos: { ...enc.atos, ato2: ev.target.value } })} />
                            <button className="btn sm ghost" onClick={() => update(enc.id, { atos: { ...enc.atos, ato2: COMPLICATIONS[Math.floor(Math.random() * COMPLICATIONS.length)] } })}>
                              🎲 Sortear
                            </button>
                          </div>
                        </label>
                        <label className="field"><span>Ato 3 · Clímax (resolução e escolha moral)</span>
                          <input className="input" value={enc.atos.ato3} placeholder="Como fecha? Se chegar a 6 rodadas, force o clímax."
                            onChange={(ev) => update(enc.id, { atos: { ...enc.atos, ato3: ev.target.value } })} />
                        </label>
                      </div>

                      <div className="grid g2" style={{ marginTop: 12 }}>
                        <label className="field"><span>Objetivo (o que os PCs querem)</span>
                          <input className="input" value={enc.objective} placeholder="Campo do narrador"
                            onChange={(ev) => update(enc.id, { objective: ev.target.value })} />
                        </label>
                        <label className="field"><span>Obstáculo (o que impede)</span>
                          <input className="input" value={enc.obstacle} placeholder="O que impede o grupo?"
                            onChange={(ev) => update(enc.id, { obstacle: ev.target.value })} />
                        </label>
                        <label className="field"><span>Consequência da falha</span>
                          <input className="input" value={enc.consequence} placeholder="O que acontece se falharem?"
                            onChange={(ev) => update(enc.id, { consequence: ev.target.value })} />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

function EnemyCard({
  enemy, entries, onChange, onRemove, onDuplicate,
}: {
  enemy: Enemy;
  entries?: CompendiumEntry[];
  onChange: (patch: Partial<Enemy>) => void;
  onRemove?: () => void;
  onDuplicate?: () => void;
}) {
  const en = normalizeEnemy(enemy);
  const num = (v: string, min: number, max: number) => clamp(Math.floor(Number(v) || 0), min, max);
  const tem = (marcador: string) => en.tricks.includes(marcador);

  function toggleAjuste(marcador: string, aplicar: (e: Enemy, ligado: boolean) => Partial<Enemy>) {
    const ligado = !tem(marcador);
    const tricks = ligado ? [...en.tricks, marcador] : en.tricks.filter((t) => t !== marcador);
    onChange({ ...aplicar(en, ligado), tricks, trick: tricks[0] ?? '' });
  }

  return (
    <div className="stat" style={{ textAlign: 'left' }}>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
        <div>
          <strong>{en.name}</strong>{' '}
          <span className="tiny muted">{en.archetype}{en.subtype ? ` · ${en.subtype}` : ''} · ameaça {en.ameaca}</span>
        </div>
        <div className="row">
          {onDuplicate && <button className="btn sm ghost" onClick={onDuplicate}>Duplicar</button>}
          {onRemove && <button className="btn sm danger" onClick={onRemove}>✕</button>}
        </div>
      </div>
      <div className="small" style={{ lineHeight: 1.7, marginTop: 4 }}>
        Pool {en.pool} · Defesa {en.defesa} · Vit {en.vitMax} · Redução {en.reducao}
        <br />
        Truques ({en.tricks.length}): {en.tricks.length ? en.tricks.join(' · ') : 'nenhum'}
        <br />
        Fraqueza: {en.weakness ? `${en.weakness} (descoberta = +1 dado para os PCs)` : 'nenhuma (opcional)'}
        {en.especialidade && <><br />Especialidade: {en.especialidade} (+1 dado nessa área)</>}
        {(en.magias ?? []).length > 0 && <><br />Magias: {(en.magias ?? []).join(' · ')}</>}
        {en.desc && <><br /><span className="muted">{en.desc}</span></>}
      </div>
      <div className="grid g3" style={{ gap: 6, marginTop: 8 }}>
        <label className="field"><span>Pool (2–8)</span>
          <input className="input" type="number" min={2} max={8} value={en.pool} onChange={(ev) => onChange({ pool: num(ev.target.value, 2, 8) })} />
        </label>
        <label className="field"><span>Defesa (1–6)</span>
          <input className="input" type="number" min={1} max={6} value={en.defesa} onChange={(ev) => onChange({ defesa: num(ev.target.value, 1, 6) })} />
        </label>
        <label className="field"><span>Vit (3–20)</span>
          <input className="input" type="number" min={3} max={20} value={en.vitMax} onChange={(ev) => { const v = num(ev.target.value, 3, 20); onChange({ vitMax: v, vit: v }); }} />
        </label>
        <label className="field"><span>Ameaça</span>
          <input className="input" type="number" min={0} max={10} step={0.5} value={en.ameaca} onChange={(ev) => onChange({ ameaca: clamp(Number(ev.target.value) || 0, 0, 10) })} />
        </label>
        <label className="field"><span>Armadura (redução 0–3)</span>
          <input className="input" type="number" min={0} max={3} value={en.reducao} onChange={(ev) => onChange({ reducao: num(ev.target.value, 0, 3) })} />
        </label>
        <label className="field"><span>Especialidade (+1 dado)</span>
          <input className="input" value={en.especialidade} placeholder="ex.: Furtividade" onChange={(ev) => onChange({ especialidade: ev.target.value })} />
        </label>
      </div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
        <span className="tiny muted">Ajustes:</span>
        <button className="chip" onClick={() => onChange({ ameaca: Math.max(0, en.ameaca - 1) })}>Fraco (−1 ameaça)</button>
        <button className="chip" onClick={() => onChange({ ameaca: en.ameaca + 1 })}>Reforçado (+1 ameaça)</button>
        <button className={`chip ${tem(AJUSTE_ARMA) ? 'active' : ''}`} onClick={() => toggleAjuste(AJUSTE_ARMA, () => ({}))}>
          {tem(AJUSTE_ARMA) ? '✓ ' : ''}Arma melhor (+1 dano)
        </button>
        <button className={`chip ${tem(AJUSTE_MUITOS) ? 'active' : ''}`}
          onClick={() => toggleAjuste(AJUSTE_MUITOS, (e, ligado) => ({
            pool: clamp(e.pool + (ligado ? 1 : -1), 1, 12),
            defesa: clamp(e.defesa + (ligado ? -1 : 1), 0, 8),
          }))}>
          {tem(AJUSTE_MUITOS) ? '✓ ' : ''}Muitos 3+ (+1 ataque/−1 Def)
        </button>
        <button className={`chip ${tem(AJUSTE_SOZINHO) ? 'active' : ''}`}
          onClick={() => toggleAjuste(AJUSTE_SOZINHO, (e, ligado) => ({
            vitMax: clamp(e.vitMax + (ligado ? 1 : -1), 1, 40),
            vit: clamp(e.vit + (ligado ? 1 : -1), 0, 40),
            defesa: clamp(e.defesa + (ligado ? 1 : -1), 0, 8),
          }))}>
          {tem(AJUSTE_SOZINHO) ? '✓ ' : ''}Sozinho (+1 Vit/+1 Def)
        </button>
      </div>
      {entries && entries.some((e) => e.category === 'Magia') && (
        <div style={{ marginTop: 8 }}>
          <span className="tiny muted">Magias conhecidas (aparecem no painel de magia do combate):</span>
          <div className="row" style={{ gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
            {entries.filter((e) => e.category === 'Magia').map((m) => {
              const on = (en.magias ?? []).includes(m.name);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`chip ${on ? 'active' : ''}`}
                  onClick={() =>
                    onChange({
                      magias: on ? (en.magias ?? []).filter((x) => x !== m.name) : [...(en.magias ?? []), m.name],
                    })
                  }
                >
                  {on ? '✓ ' : ''}{m.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function CompendiumPeek({ entries, enemy }: { entries: CompendiumEntry[]; enemy: Enemy }) {
  const en = normalizeEnemy(enemy);
  const match = entries.find((x) => x.category === 'Inimigo' && x.name === en.archetype);
  const trickEntries = en.tricks
    .map((t) => entries.find((x) => x.category === 'Truque' && t.startsWith(x.name)))
    .filter(Boolean) as CompendiumEntry[];
  return (
    <div className="tiny muted" style={{ lineHeight: 1.6, marginTop: 8 }}>
      {match && <div>Arquétipo: {match.text}</div>}
      {trickEntries.map((t) => <div key={t.id}>Truque {t.name}: {t.text}</div>)}
      <div>{TRICKS.length} truques no catálogo do livro.</div>
    </div>
  );
}
