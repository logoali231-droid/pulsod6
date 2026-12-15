import { useMemo, useState } from 'react';
import type { Character } from '../types';
import { SKILLS, ATTRS, ATTR_NAMES, SETTINGS } from '../data/rules';
import { newCharacter } from '../data/compendium';
import { MODULES, activeModules, isModuleOn, moduleChips, moduleValue } from '../data/modules';
import type { ModuleKey } from '../data/modules';
import { uid, clamp } from '../lib/dice';
import GuidedCreate from '../components/GuidedCreate';
import ModulePanels from '../components/ModulePanels';
import { withDefaultClock } from '../lib/paineis';
import {
  SPECIALIZATION_MAX,
  TRAITS_CAP,
  applyDamage,
  attrPointsSpent,
  attrXpCost,
  defesa,
  estadoCharacter,
  espacosTotal,
  espacosUsados,
  iniciativa,
  skillPointsSpent,
  skillPool,
  vitMax,
  vontade,
} from '../lib/rules';

interface Props {
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
  onStartCombat: (c: Character) => void;
}

/** Módulos que trocam o número solto por um painel completo. */
const PANEL_MODULES: ModuleKey[] = ['base', 'dominio', 'veiculos', 'culinaria', 'investigacao', 'espionagem', 'fluxo'];

export default function Sheets({ chars, setChars, onStartCombat }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const selected = chars.find((c) => c.id === selectedId) ?? null;

  const filtered = useMemo(
    () =>
      chars.filter((c) =>
        `${c.name} ${c.concept} ${c.setting}`.toLowerCase().includes(query.toLowerCase())
      ),
    [chars, query]
  );

  function addCharacter() {
    const c = newCharacter({ name: 'Novo personagem', vit: 9 });
    setChars((prev) => [...prev, c]);
    setSelectedId(c.id);
  }

  function addGuided(c: Character) {
    setChars((prev) => [...prev, c]);
    setCreating(false);
    setSelectedId(c.id);
  }

  function duplicate(c: Character) {
    const copy: Character = { ...c, id: uid('pc'), name: `${c.name} (cópia)`, items: c.items.map((i) => ({ ...i, id: uid('item') })) };
    setChars((prev) => [...prev, copy]);
  }

  function remove(id: string) {
    if (!confirm('Apagar esta ficha? Não há como desfazer.')) return;
    setChars((prev) => prev.filter((c) => c.id !== id));
    setSelectedId(null);
  }

  if (selected) {
    return (
      <SheetEditor
        char={selected}
        onBack={() => setSelectedId(null)}
        onDuplicate={() => duplicate(selected)}
        onRemove={() => remove(selected.id)}
        onStartCombat={() => onStartCombat(selected)}
        onChange={(patch) =>
          setChars((prev) => prev.map((c) => (c.id === selected.id ? { ...c, ...patch } : c)))
        }
      />
    );
  }

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Fichas de personagem</h2>
          <p>
            Ficha base do Pulso d6 com campos livres: use os campos personalizados para encaixar
            qualquer sistema ou detalhe da sua mesa. NPCs e PCs ficam no mesmo lugar.
          </p>
        </div>
        <div className="row">
          <button className="btn" onClick={addCharacter}>
            Em branco
          </button>
          <button className="btn primary" onClick={() => setCreating(true)}>
            + Nova ficha em 10 minutos
          </button>
        </div>
      </div>

      {creating && <GuidedCreate onCreate={addGuided} onCancel={() => setCreating(false)} />}

      {chars.length > 0 && (
        <input
          className="input"
          style={{ marginBottom: 14 }}
          placeholder="Buscar por nome, conceito ou cenário…"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
        />
      )}

      {filtered.length === 0 ? (
        <div className="empty">Nenhuma ficha ainda. Crie a primeira em “Nova ficha”.</div>
      ) : (
        <div className="char-grid">
          {filtered.map((c) => {
            const max = vitMax(c);
            const estado = estadoCharacter(c);
            return (
              <button key={c.id} className="char-card" onClick={() => setSelectedId(c.id)}>
                <div className="row between" style={{ marginBottom: 6 }}>
                  <h4>{c.name}</h4>
                  <span className={`pill ${estado}`}>{estado}</span>
                </div>
                <div className="concept">{c.concept || 'Sem conceito definido'}</div>
                <div className="bar" style={{ margin: '10px 0 8px' }}>
                  <div
                    style={{
                      width: `${clamp((c.vit / Math.max(1, max)) * 100, 0, 100)}%`,
                      background: c.vit <= 2 ? 'var(--red)' : 'var(--green)',
                    }}
                  />
                </div>
                <div className="row small muted" style={{ justifyContent: 'space-between' }}>
                  <span>
                    Vit {c.vit}/{max}
                  </span>
                  <span>{c.setting}</span>
                </div>
                <div className="row" style={{ marginTop: 10, gap: 5 }}>
                  {c.npc && <span className="tag">NPC</span>}
                  {c.inParty && !c.npc && <span className="tag">No grupo</span>}
                  <span className="chip">Def {defesa(c)}</span>
                </div>
                <div className="row module-chips">
                  {moduleChips(c).length === 0 && <span className="tiny muted">Sem módulos ligados</span>}
                  {moduleChips(c).slice(0, 3).map((chip) => (
                    <span key={chip.key} className="chip module-chip">
                      {chip.icon} {chip.text}
                    </span>
                  ))}
                  {moduleChips(c).length > 3 && <span className="chip">+{moduleChips(c).length - 3}</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function SheetEditor({
  char,
  onChange,
  onBack,
  onRemove,
  onDuplicate,
  onStartCombat,
}: {
  char: Character;
  onChange: (patch: Partial<Character>) => void;
  onBack: () => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onStartCombat: () => void;
}) {
  const [danoBruto, setDanoBruto] = useState(3);
  const [cura, setCura] = useState(2);
  const [xpSkill, setXpSkill] = useState(SKILLS[0].key);
  const [xpAttr, setXpAttr] = useState<keyof Character['attrs']>('corpo');
  const [xpAdv, setXpAdv] = useState('');
  const [xpDis, setXpDis] = useState(0);
  const [xpRitual, setXpRitual] = useState('');
  const max = vitMax(char);
  const estado = estadoCharacter(char);
  const attrSpent = attrPointsSpent(char);
  const skillSpent = skillPointsSpent(char);
  const usados = espacosUsados(char);
  const total = espacosTotal(char);
  const sobrecarga = usados > total;

  function setAttr(key: keyof Character['attrs'], value: number) {
    onChange({ attrs: { ...char.attrs, [key]: clamp(value, 1, 5) } });
  }

  function setSkill(key: string, value: number) {
    onChange({ skills: { ...char.skills, [key]: clamp(value, 0, 5) } });
  }

  function toggleModule(key: ModuleKey) {
    const next = !isModuleOn(char, key);
    onChange({
      modules: { ...char.modules, [key]: next },
      ...(next ? { paineis: { ...char.paineis, relogios: withDefaultClock(char, key) } } : {}),
    });
  }

  function setModuleValue(key: ModuleKey, value: number) {
    onChange({ moduleValues: { ...char.moduleValues, [key]: value } });
  }

  const specs = char.specializations ?? [];

  function addSpec() {
    if (specs.length >= SPECIALIZATION_MAX) return;
    onChange({ specializations: [...specs, { id: uid('spec'), skill: SKILLS[0].key, name: '' }] });
  }

  function updateSpec(id: string, p: { name?: string; skill?: string }) {
    onChange({ specializations: specs.map((s) => (s.id === id ? { ...s, ...p } : s)) });
  }

  function removeSpec(id: string) {
    onChange({ specializations: specs.filter((s) => s.id !== id) });
  }

  /** Compra da loja de XP: exige saldo e grava o custo junto da mudança. */
  function spend(cost: number, p: Partial<Character>): boolean {
    if (char.xp < cost) return false;
    onChange({ ...p, xp: char.xp - cost });
    return true;
  }

  const custoAtributo = attrXpCost(char.attrs[xpAttr]);
  const nivelPericia = char.skills[xpSkill] ?? 0;
  const baseNivel = moduleValue(char, 'base');
  const dominioNivel = moduleValue(char, 'dominio');
  const temCorpoCibernetico = char.advantages.some((a) => /corpo cibern/i.test(a));
  const temEstabilizador = char.advantages.some((a) => /estabilizador/i.test(a));

  function aplicarDano() {
    const result = applyDamage(char.vit, max, danoBruto, char.armorReducao, char.morrendo);
    onChange({ vit: result.vit, morrendo: result.morrendo });
  }

  return (
    <>
      <div className="view-head">
        <div className="row" style={{ gap: 10 }}>
          <button className="btn ghost sm" onClick={onBack}>
            ← Fichas
          </button>
          <div>
            <h2 style={{ marginBottom: 0 }}>{char.name}</h2>
            <span className="tiny muted">
              {char.npc ? 'NPC · ' : ''}
              {estado} · Vit {char.vit}/{max}
            </span>
            <div className="row module-chips" style={{ marginTop: 6 }}>
              {moduleChips(char).map((chip) => (
                <span key={chip.key} className="chip module-chip">
                  {chip.icon} {chip.text}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="row">
          <button className="btn sm" onClick={onStartCombat}>
            ⚔️ Combate
          </button>
          <button className="btn sm" onClick={() => window.print()}>
            🖨️ PDF
          </button>
          <button className="btn sm" onClick={onDuplicate}>
            Duplicar
          </button>
          <button className="btn danger sm" onClick={onRemove}>
            Apagar
          </button>
        </div>
      </div>

      <div className="grid g2">
        <div>
          <div className="panel">
            <h3>Identificação</h3>
            <label className="field">
              <span>Nome</span>
              <input className="input" value={char.name} onChange={(ev) => onChange({ name: ev.target.value })} />
            </label>
            <label className="field">
              <span>Conceito (uma frase)</span>
              <input
                className="input"
                value={char.concept}
                placeholder="Kara Vex, contrabandista com dívidas e bom coração"
                onChange={(ev) => onChange({ concept: ev.target.value })}
              />
            </label>
            <div className="grid g2">
              <label className="field">
                <span>Cenário</span>
                <select
                  className="select"
                  value={char.setting}
                  onChange={(ev) => onChange({ setting: ev.target.value })}
                >
                  {SETTINGS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <div className="field">
                <span>Riqueza base</span>
                <div className="seg">
                  {[0, 1, 2, 3, 4].map((w) => (
                    <button
                      key={w}
                      className={char.wealth === w ? 'active' : ''}
                      onClick={() => onChange({ wealth: w })}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="row small">
              <label className="row" style={{ gap: 5 }}>
                <input
                  type="checkbox"
                  checked={char.npc}
                  onChange={(ev) => onChange({ npc: ev.target.checked })}
                />
                É NPC
              </label>
              <label className="row" style={{ gap: 5 }}>
                <input
                  type="checkbox"
                  checked={char.inParty}
                  onChange={(ev) => onChange({ inParty: ev.target.checked })}
                />
                Aparece na sessão
              </label>
            </div>
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Atributos</h3>
              <span className="tiny muted">
                {attrSpent} pts de criação (8 no início)
              </span>
            </div>
            <div className="grid" style={{ marginTop: 12, gap: 8 }}>
              {ATTRS.map((a) => {
                const pool = char.attrs[a.key];
                return (
                  <div key={a.key} className="row between">
                    <div>
                      <div style={{ fontSize: 13 }}>{a.name}</div>
                      <div className="tiny muted">{a.hint}</div>
                    </div>
                    <div className="row" style={{ gap: 10 }}>
                      <span className="tiny muted">{pool} dados</span>
                      <div className="stepper">
                        <button onClick={() => setAttr(a.key, pool - 1)}>−</button>
                        <span className="val">{pool}</span>
                        <button onClick={() => setAttr(a.key, pool + 1)}>+</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="tiny muted" style={{ marginTop: 10 }}>
              Custo cumulativo: 2→3 = 1pt · 2→4 = 3pts · 2→5 = 6pts
            </div>
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Perícias</h3>
              <span className="tiny muted">
                {skillSpent} pts de criação (10 no início)
              </span>
            </div>
            <div className="grid g2" style={{ marginTop: 12, gap: '4px 18px' }}>
              {SKILLS.map((s) => {
                const lvl = char.skills[s.key] ?? 0;
                return (
                  <div key={s.key} className="row between" style={{ padding: '3px 0' }}>
                    <span className="small">
                      {s.name} <span className="tiny muted">({ATTR_NAMES[s.attr].slice(0, 3)})</span>
                    </span>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="tiny muted">{skillPool(char, s.key)}d</span>
                      <div className="stepper">
                        <button onClick={() => setSkill(s.key, lvl - 1)}>−</button>
                        <span className="val">{lvl}</span>
                        <button onClick={() => setSkill(s.key, lvl + 1)}>+</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="row between" style={{ marginTop: 14, marginBottom: 6 }}>
              <div>
                <div className="tiny muted">Especializações · +1 dado quando aplicável</div>
                <div className="tiny muted">Área estreita: “Pistolas”, “Arrombamento”, “Rituais antigos”.</div>
              </div>
              <span className="badge-count">
                {specs.length} / {SPECIALIZATION_MAX}
              </span>
            </div>
            <ul className="list-reset">
              {specs.map((s) => (
                <li key={s.id}>
                  <input
                    className="input grow"
                    placeholder="Área de domínio"
                    value={s.name}
                    onChange={(ev) => updateSpec(s.id, { name: ev.target.value })}
                  />
                  <select
                    className="select"
                    style={{ width: 132 }}
                    value={s.skill}
                    onChange={(ev) => updateSpec(s.id, { skill: ev.target.value })}
                  >
                    {SKILLS.map((sk) => (
                      <option key={sk.key} value={sk.key}>
                        {sk.name}
                      </option>
                    ))}
                  </select>
                  <button className="btn sm ghost" onClick={() => removeSpec(s.id)}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <button className="btn sm" onClick={addSpec} disabled={specs.length >= SPECIALIZATION_MAX}>
              + Especialização
            </button>
          </div>

          <div className="panel">
            <h3>Vantagens e desvantagens</h3>
            <StringList
              label={`Vantagens (${char.advantages.length} / 5)`}
              values={char.advantages}
              onChange={(advantages) => onChange({ advantages })}
              placeholder="Ex: Reflexos Rápidos"
            />
            <StringList
              label={`Desvantagens (${char.disadvantages.length} / 3)`}
              values={char.disadvantages}
              onChange={(disadvantages) => onChange({ disadvantages })}
              placeholder="Ex: Dívida com a Helix"
            />
          </div>
        </div>

        <div>
          <div className="panel">
            <h3>Derivados</h3>
            <div className="grid g2" style={{ gap: 8 }}>
              <div className="stat">
                <div className="k">Vitalidade máx</div>
                <div className="v">{max}</div>
              </div>
              <div className="stat">
                <div className="k">Defesa</div>
                <div className="v">{defesa(char)}</div>
              </div>
              <div className="stat">
                <div className="k">Iniciativa</div>
                <div className="v">{iniciativa(char)}</div>
              </div>
              <div className="stat">
                <div className="k">Vontade</div>
                <div className="v">{vontade(char)}</div>
              </div>
              <div className="stat">
                <div className="k">Espaços</div>
                <div className="v">
                  {usados}/{total} {sobrecarga && <small style={{ color: 'var(--red)' }}>sobrecarga</small>}
                </div>
              </div>
              <div className="stat">
                <div className="k">Condição</div>
                <div className="v" style={{ fontSize: 15 }}>
                  {estado}
                  {char.estabilizado && <small> · estabilizado</small>}
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Vitalidade e estados</h3>
              <span className={`pill ${estado}`}>{estado}</span>
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <div className="stepper">
                <button onClick={() => onChange({ vit: clamp(char.vit - 1, 0, max) })}>−</button>
                <span className="val" style={{ minWidth: 46 }}>
                  {char.vit}
                </span>
                <button onClick={() => onChange({ vit: clamp(char.vit + 1, 0, max) })}>+</button>
              </div>
              <span className="muted small">de {max}</span>
              <button className="btn sm ghost" onClick={() => onChange({ vit: max, morrendo: false, estabilizado: false })}>
                Descanso total
              </button>
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <input
                className="input"
                type="number"
                min={0}
                style={{ width: 78 }}
                value={danoBruto}
                onChange={(ev) => setDanoBruto(Number(ev.target.value))}
              />
              <span className="tiny muted">dano bruto</span>
              <button className="btn sm" onClick={aplicarDano}>
                Aplicar dano
              </button>
              <span className="tiny muted">− redução {char.armorReducao}</span>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <input
                className="input"
                type="number"
                min={0}
                style={{ width: 78 }}
                value={cura}
                onChange={(ev) => setCura(Number(ev.target.value))}
              />
              <span className="tiny muted">cura</span>
              <button
                className="btn sm"
                onClick={() =>
                  onChange({
                    vit: clamp(char.vit + cura, 0, max),
                    morrendo: char.vit + cura > 0 ? false : char.morrendo,
                  })
                }
              >
                Curar
              </button>
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <label className="row small" style={{ gap: 5 }}>
                <input
                  type="checkbox"
                  checked={char.estabilizado}
                  onChange={(ev) => onChange({ estabilizado: ev.target.checked })}
                />
                Estabilizado
              </label>
              <label className="row small" style={{ gap: 5 }}>
                <input
                  type="checkbox"
                  checked={char.inconsciente}
                  onChange={(ev) => onChange({ inconsciente: ev.target.checked })}
                />
                Inconsciente
              </label>
              <label className="row small" style={{ gap: 5 }}>
                <input
                  type="checkbox"
                  checked={char.morrendo}
                  onChange={(ev) => onChange({ morrendo: ev.target.checked })}
                />
                Morrendo
              </label>
            </div>

            <div className="grid g2" style={{ marginTop: 14 }}>
              <div>
                <div className="tiny muted" style={{ marginBottom: 6 }}>
                  Fadiga (0–3)
                </div>
                <div className="seg">
                  {[0, 1, 2, 3].map((n) => (
                    <button key={n} className={char.fadiga === n ? 'active' : ''} onClick={() => onChange({ fadiga: n })}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="tiny muted" style={{ marginBottom: 6 }}>
                  Estresse (0–5)
                </div>
                <div className="seg">
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <button key={n} className={char.estresse === n ? 'active' : ''} onClick={() => onChange({ estresse: n })}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <h3>Equipamento</h3>
            <div className="grid g2">
              <label className="field">
                <span>Arma</span>
                <input className="input" value={char.weapon} onChange={(ev) => onChange({ weapon: ev.target.value })} />
              </label>
              <label className="field">
                <span>Dano / espaços</span>
                <div className="row">
                  <input
                    className="input"
                    type="number"
                    value={char.weaponDano}
                    onChange={(ev) => onChange({ weaponDano: Number(ev.target.value) })}
                  />
                  <input
                    className="input"
                    type="number"
                    value={char.weaponEspacos}
                    onChange={(ev) => onChange({ weaponEspacos: Number(ev.target.value) })}
                  />
                </div>
              </label>
              <label className="field">
                <span>Armadura</span>
                <input className="input" value={char.armor} onChange={(ev) => onChange({ armor: ev.target.value })} />
              </label>
              <label className="field">
                <span>Redução / espaços</span>
                <div className="row">
                  <input
                    className="input"
                    type="number"
                    value={char.armorReducao}
                    onChange={(ev) => onChange({ armorReducao: Number(ev.target.value) })}
                  />
                  <input
                    className="input"
                    type="number"
                    value={char.armorEspacos}
                    onChange={(ev) => onChange({ armorEspacos: Number(ev.target.value) })}
                  />
                </div>
              </label>
            </div>

            <div className="tiny muted" style={{ margin: '4px 0 6px' }}>
              Outros itens
            </div>
            <ul className="list-reset">
              {char.items.map((it) => (
                <li key={it.id}>
                  <input
                    className="input grow"
                    value={it.name}
                    onChange={(ev) =>
                      onChange({ items: char.items.map((x) => (x.id === it.id ? { ...x, name: ev.target.value } : x)) })
                    }
                  />
                  <input
                    className="input"
                    type="number"
                    style={{ width: 64 }}
                    value={it.spaces}
                    onChange={(ev) =>
                      onChange({
                        items: char.items.map((x) => (x.id === it.id ? { ...x, spaces: Number(ev.target.value) } : x)),
                      })
                    }
                  />
                  <button
                    className="btn sm ghost"
                    onClick={() => onChange({ items: char.items.filter((x) => x.id !== it.id) })}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <button
              className="btn sm"
              onClick={() => onChange({ items: [...char.items, { id: uid('item'), name: 'Novo item', spaces: 1 }] })}
            >
              + Item
            </button>
            {sobrecarga && (
              <div className="tiny" style={{ color: 'var(--red)', marginTop: 8 }}>
                Sobrecarga: −1 dado em testes de Agilidade e Corpo.
              </div>
            )}
          </div>

          <div className="panel">
            <div className="row between" style={{ marginBottom: 4 }}>
              <h3 style={{ marginBottom: 0 }}>Módulos do cenário</h3>
              <span className="badge-count">
                {activeModules(char).length} / {MODULES.length} ligados
              </span>
            </div>
            <div className="tiny muted" style={{ marginBottom: 12 }}>
              Os 15 módulos são opcionais. Ligue só o que a mesa usa: cada um abre os campos e as regras dele.
            </div>
            <div className="grid" style={{ gap: 10 }}>
              {MODULES.map((m) => {
                const on = isModuleOn(char, m.key);
                const valor = moduleValue(char, m.key);
                return (
                  <div key={m.key} className={`module ${on ? 'on' : ''}`}>
                    <div className="module-head">
                      <div className="grow">
                        <div className="module-title">
                          <span className="module-n">{m.n}</span>
                          <span className="module-ico">{m.icon}</span>
                          <strong>{m.name}</strong>
                          <span className={`pill ${on ? 'Ileso' : 'Caído'}`}>{on ? 'Ativo' : 'Desligado'}</span>
                        </div>
                        <div className="tiny muted">{m.summary}</div>
                      </div>
                      <button
                        className={`switch ${on ? 'on' : ''}`}
                        role="switch"
                        aria-checked={on}
                        aria-label={`${on ? 'Desligar' : 'Ligar'} módulo ${m.name}`}
                        onClick={() => toggleModule(m.key)}
                      >
                        <span className="knob" />
                      </button>
                    </div>

                    {on && (
                      <div className="module-body">
                        {PANEL_MODULES.includes(m.key) ? (
                          <ModulePanels char={char} moduleKey={m.key} onChange={onChange} />
                        ) : m.key === 'sanidade' ? (
                          <div className="row" style={{ gap: 8, marginBottom: 8 }}>
                            <span className="tiny muted">Estresse</span>
                            <div className="stepper">
                              <button onClick={() => onChange({ estresse: clamp(char.estresse - 1, 0, 5) })}>−</button>
                              <span className="val">{char.estresse}</span>
                              <button onClick={() => onChange({ estresse: clamp(char.estresse + 1, 0, 5) })}>+</button>
                            </div>
                            <span className="tiny muted">teste de Vontade {char.attrs.presenca + char.attrs.mente}d6</span>
                          </div>
                        ) : (
                          m.value && (
                            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
                              <span className="tiny muted">{m.value.label}</span>
                              <div className="stepper">
                                <button onClick={() => setModuleValue(m.key, clamp(valor - 1, 0, m.value!.max))}>−</button>
                                <span className="val">{valor}</span>
                                <button onClick={() => setModuleValue(m.key, clamp(valor + 1, 0, m.value!.max))}>+</button>
                              </div>
                              <span className="tiny muted">{m.value.hint(char)}</span>
                            </div>
                          )
                        )}
                        <ul className="module-rules">
                          {m.rules.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="grid g2">
        <div className="panel">
          <h3>Laços</h3>
          <div className="tiny muted" style={{ marginBottom: 8 }}>
            Máximo de laços: Presença + 1 = {char.attrs.presenca + 1} · Pontos temporários: {char.lacosTemp}
          </div>
          <ul className="list-reset">
            {char.lacos.map((l) => (
              <li key={l.id}>
                <input
                  className="input grow"
                  value={l.name}
                  onChange={(ev) =>
                    onChange({ lacos: char.lacos.map((x) => (x.id === l.id ? { ...x, name: ev.target.value } : x)) })
                  }
                />
                <div className="stepper">
                  <button
                    onClick={() =>
                      onChange({
                        lacos: char.lacos.map((x) => (x.id === l.id ? { ...x, value: clamp(x.value - 1, 0, 3) } : x)),
                      })
                    }
                  >
                    −
                  </button>
                  <span className="val">{l.value}</span>
                  <button
                    onClick={() =>
                      onChange({
                        lacos: char.lacos.map((x) => (x.id === l.id ? { ...x, value: clamp(x.value + 1, 0, 3) } : x)),
                      })
                    }
                  >
                    +
                  </button>
                </div>
                <button
                  className="btn sm ghost"
                  onClick={() => onChange({ lacos: char.lacos.filter((x) => x.id !== l.id) })}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <button
              className="btn sm"
              onClick={() => onChange({ lacos: [...char.lacos, { id: uid('laco'), name: 'Novo laço', value: 1 }] })}
            >
              + Laço
            </button>
            <div className="row" style={{ gap: 4 }}>
              <span className="tiny muted">temporários</span>
              <div className="stepper">
                <button onClick={() => onChange({ lacosTemp: clamp(char.lacosTemp - 1, 0, 10) })}>−</button>
                <span className="val">{char.lacosTemp}</span>
                <button onClick={() => onChange({ lacosTemp: clamp(char.lacosTemp + 1, 0, 10) })}>+</button>
              </div>
            </div>
          </div>
        </div>

        <div className="panel">
          <h3>Campos personalizados</h3>
          <div className="tiny muted" style={{ marginBottom: 8 }}>
            Crie o campo que o seu sistema precisa. Ex: “Fome” (Vampiro), “Sorte” (Cyberpunk), “Dívida”.
          </div>
          <ul className="list-reset">
            {char.custom.map((f) => (
              <li key={f.id}>
                <input
                  className="input"
                  style={{ width: 130 }}
                  value={f.label}
                  onChange={(ev) =>
                    onChange({ custom: char.custom.map((x) => (x.id === f.id ? { ...x, label: ev.target.value } : x)) })
                  }
                />
                <input
                  className="input grow"
                  value={f.value}
                  onChange={(ev) =>
                    onChange({ custom: char.custom.map((x) => (x.id === f.id ? { ...x, value: ev.target.value } : x)) })
                  }
                />
                <button className="btn sm ghost" onClick={() => onChange({ custom: char.custom.filter((x) => x.id !== f.id) })}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <button
            className="btn sm"
            onClick={() => onChange({ custom: [...char.custom, { id: uid('field'), label: 'Campo', value: '' }] })}
          >
            + Campo
          </button>
        </div>
      </div>

      <div className="panel">
        <h3>Progresso e notas</h3>
        <div className="row">
          <label className="field" style={{ marginBottom: 0 }}>
            <span>XP</span>
            <input
              className="input"
              type="number"
              style={{ width: 90 }}
              value={char.xp}
              onChange={(ev) => onChange({ xp: Number(ev.target.value) })}
            />
          </label>
          <label className="field" style={{ marginBottom: 0 }}>
            <span>Sessões</span>
            <input
              className="input"
              type="number"
              style={{ width: 90 }}
              value={char.sessions}
              onChange={(ev) => onChange({ sessions: Number(ev.target.value) })}
            />
          </label>
        </div>
        <label className="field" style={{ marginTop: 12 }}>
          <span>Notas</span>
          <textarea
            className="textarea"
            value={char.notes}
            onChange={(ev) => onChange({ notes: ev.target.value })}
            placeholder="História, itens guardados, promessas, pistas…"
          />
        </label>
      </div>

      <div className="panel">
        <div className="row between">
          <h3 style={{ marginBottom: 0 }}>Loja de XP</h3>
          <span className="badge-count">{char.xp} XP disponível</span>
        </div>
        <div className="tiny muted" style={{ margin: '4px 0 12px' }}>
          Custos do Corebook §23. Comprar desconta o XP e já aplica a mudança na ficha.
        </div>

        <div className="xp-row">
          <div className="grow">
            <strong>Perícia +1</strong>
            <div className="tiny muted">2 XP · nível atual {nivelPericia} de 5</div>
          </div>
          <select className="select" style={{ width: 148 }} value={xpSkill} onChange={(ev) => setXpSkill(ev.target.value)}>
            {SKILLS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name} ({(char.skills[s.key] ?? 0)})
              </option>
            ))}
          </select>
          <button
            className="btn sm"
            disabled={char.xp < 2 || nivelPericia >= 5}
            onClick={() => spend(2, { skills: { ...char.skills, [xpSkill]: nivelPericia + 1 } })}
          >
            2 XP
          </button>
        </div>

        <div className="xp-row">
          <div className="grow">
            <strong>Atributo +1</strong>
            <div className="tiny muted">
              {custoAtributo} XP · {char.attrs[xpAttr]} → {char.attrs[xpAttr] + 1}
            </div>
          </div>
          <select
            className="select"
            style={{ width: 148 }}
            value={xpAttr}
            onChange={(ev) => setXpAttr(ev.target.value as keyof Character['attrs'])}
          >
            {ATTRS.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name} ({char.attrs[a.key]})
              </option>
            ))}
          </select>
          <button
            className="btn sm"
            disabled={custoAtributo === 0 || char.xp < custoAtributo}
            onClick={() => spend(custoAtributo, { attrs: { ...char.attrs, [xpAttr]: char.attrs[xpAttr] + 1 } })}
          >
            {custoAtributo} XP
          </button>
        </div>

        <div className="xp-row">
          <div className="grow">
            <strong>Vantagem nova</strong>
            <div className="tiny muted">3 XP · {char.advantages.length} de {TRAITS_CAP} no teto</div>
          </div>
          <input
            className="input"
            style={{ width: 148 }}
            placeholder="Nome da vantagem"
            value={xpAdv}
            onChange={(ev) => setXpAdv(ev.target.value)}
          />
          <button
            className="btn sm"
            disabled={char.xp < 3 || char.advantages.length >= TRAITS_CAP || !xpAdv.trim()}
            onClick={() => {
              if (spend(3, { advantages: [...char.advantages, xpAdv.trim()] })) setXpAdv('');
            }}
          >
            3 XP
          </button>
        </div>

        <div className="xp-row">
          <div className="grow">
            <strong>Remover desvantagem</strong>
            <div className="tiny muted">3 XP · {char.disadvantages.length} ativa(s)</div>
          </div>
          <select className="select" style={{ width: 148 }} value={xpDis} onChange={(ev) => setXpDis(Number(ev.target.value))}>
            {char.disadvantages.length === 0 && <option value={0}>nenhuma</option>}
            {char.disadvantages.map((d, i) => (
              <option key={`${d}-${i}`} value={i}>
                {d}
              </option>
            ))}
          </select>
          <button
            className="btn sm"
            disabled={char.xp < 3 || !char.disadvantages.length}
            onClick={() => spend(3, { disadvantages: char.disadvantages.filter((_, i) => i !== xpDis) })}
          >
            3 XP
          </button>
        </div>

        {(isModuleOn(char, 'magia') || isModuleOn(char, 'cibernetica') || isModuleOn(char, 'base') || isModuleOn(char, 'dominio')) && (
          <div className="tiny muted" style={{ margin: '14px 0 6px' }}>
            Módulos ligados
          </div>
        )}

        {isModuleOn(char, 'magia') && (
          <>
            <div className="xp-row">
              <div className="grow">
                <strong>Mística +1</strong>
                <div className="tiny muted">2 XP · nível {moduleValue(char, 'magia')} de 5</div>
              </div>
              <button
                className="btn sm"
                disabled={char.xp < 2 || moduleValue(char, 'magia') >= 5}
                onClick={() =>
                  spend(2, { moduleValues: { ...char.moduleValues, magia: moduleValue(char, 'magia') + 1 } })
                }
              >
                2 XP
              </button>
            </div>
            <div className="xp-row">
              <div className="grow">
                <strong>Novo ritual</strong>
                <div className="tiny muted">3 XP · {(char.rituals ?? []).length} conhecido(s)</div>
              </div>
              <input
                className="input"
                style={{ width: 148 }}
                placeholder="Ex: Invisibilidade"
                value={xpRitual}
                onChange={(ev) => setXpRitual(ev.target.value)}
              />
              <button
                className="btn sm"
                disabled={char.xp < 3 || !xpRitual.trim()}
                onClick={() => {
                  if (spend(3, { rituals: [...(char.rituals ?? []), xpRitual.trim()] })) setXpRitual('');
                }}
              >
                3 XP
              </button>
            </div>
          </>
        )}

        {isModuleOn(char, 'cibernetica') && (
          <>
            <div className="xp-row">
              <div className="grow">
                <strong>Expandir o chassi</strong>
                <div className="tiny muted">4 XP · vantagem “Corpo Cibernético” (+1 implante)</div>
              </div>
              <button
                className="btn sm"
                disabled={char.xp < 4 || temCorpoCibernetico}
                onClick={() => spend(4, { advantages: [...char.advantages, 'Corpo Cibernético'] })}
              >
                {temCorpoCibernetico ? 'já tem' : '4 XP'}
              </button>
            </div>
            <div className="xp-row">
              <div className="grow">
                <strong>Reduzir a perda de humanidade</strong>
                <div className="tiny muted">5 XP · vantagem “Estabilizador Psicológico”</div>
              </div>
              <button
                className="btn sm"
                disabled={char.xp < 5 || temEstabilizador}
                onClick={() => spend(5, { advantages: [...char.advantages, 'Estabilizador Psicológico'] })}
              >
                {temEstabilizador ? 'já tem' : '5 XP'}
              </button>
            </div>
          </>
        )}

        {isModuleOn(char, 'base') && (
          <div className="xp-row">
            <div className="grow">
              <strong>Subir a Base</strong>
              <div className="tiny muted">3 XP · nível {baseNivel} de 3</div>
            </div>
            <button
              className="btn sm"
              disabled={char.xp < 3 || baseNivel >= 3}
              onClick={() => spend(3, { moduleValues: { ...char.moduleValues, base: baseNivel + 1 } })}
            >
              3 XP
            </button>
          </div>
        )}

        {isModuleOn(char, 'dominio') && (
          <div className="xp-row">
            <div className="grow">
              <strong>Subir o Poder</strong>
              <div className="tiny muted">4 XP · nível {dominioNivel} de 4</div>
            </div>
            <button
              className="btn sm"
              disabled={char.xp < 4 || dominioNivel >= 4}
              onClick={() => spend(4, { moduleValues: { ...char.moduleValues, dominio: dominioNivel + 1 } })}
            >
              4 XP
            </button>
          </div>
        )}

        {(char.rituals ?? []).length > 0 && (
          <div className="row" style={{ gap: 5, marginTop: 12, flexWrap: 'wrap' }}>
            <span className="tiny muted">Rituais:</span>
            {(char.rituals ?? []).map((r) => (
              <span key={r} className="tag">
                🔮 {r}
              </span>
            ))}
          </div>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn sm ghost" onClick={() => onChange({ xp: char.xp + 1 })}>
            +1 XP (recompensa)
          </button>
        </div>
      </div>
    </>
  );
}

function StringList({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  values: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState('');
  return (
    <div style={{ marginBottom: 12 }}>
      <div className="tiny muted" style={{ marginBottom: 6 }}>
        {label}
      </div>
      <div className="row" style={{ gap: 5, marginBottom: 8 }}>
        {values.length === 0 && <span className="tiny muted">nenhum</span>}
        {values.map((v, i) => (
          <span key={`${v}-${i}`} className="tag">
            {v}
            <button
              className="btn sm ghost"
              style={{ padding: 0, border: 0, color: 'inherit' }}
              onClick={() => onChange(values.filter((_, idx) => idx !== i))}
            >
              ✕
            </button>
          </span>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!draft.trim()) return;
          onChange([...values, draft.trim()]);
          setDraft('');
        }}
      >
        <input
          className="input grow"
          style={{ padding: '6px 9px' }}
          placeholder={placeholder}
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
