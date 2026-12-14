import { useMemo, useState } from 'react';
import type { Character } from '../types';
import { ATTRS, SETTINGS, SKILLS, ATTR_NAMES } from '../data/rules';
import { newCharacter } from '../data/compendium';
import {
  CREATION_ATTR_POINTS,
  CREATION_FREE_TRAITS,
  CREATION_SKILL_MAX,
  CREATION_SKILL_POINTS,
  DISADVANTAGE_MAX,
  SPECIALIZATION_MAX,
  TRAITS_CAP,
  attrCost,
  attrPointsSpent,
  creationChecks,
  defesa,
  iniciativa,
  skillPointsSpent,
  vitMax,
  vontade,
} from '../lib/rules';
import { clamp, uid } from '../lib/dice';

const STEPS = ['Conceito', 'Atributos', 'Perícias', 'Traços', 'Revisão'];

interface Props {
  onCreate: (c: Character) => void;
  onCancel: () => void;
}

export default function GuidedCreate({ onCreate, onCancel }: Props) {
  const [step, setStep] = useState(0);
  const [char, setChar] = useState<Character>(() => newCharacter({ name: '', concept: '', vit: 9 }));
  const [advDraft, setAdvDraft] = useState('');
  const [disDraft, setDisDraft] = useState('');

  const attrSpent = attrPointsSpent(char);
  const skillSpent = skillPointsSpent(char);
  const checks = useMemo(() => creationChecks(char), [char]);
  const vantagensPermitidas = Math.min(TRAITS_CAP, CREATION_FREE_TRAITS + char.disadvantages.length);
  const bloqueado = checks.some((c) => !c.ok);

  function patch(p: Partial<Character>) {
    setChar((prev) => ({ ...prev, ...p }));
  }

  function setAttr(key: keyof Character['attrs'], delta: number) {
    const atual = char.attrs[key];
    const next = clamp(atual + delta, 1, 5);
    if (next === atual) return;
    if (delta > 0) {
      const extra = attrCost(next) - attrCost(atual);
      if (attrSpent + extra > CREATION_ATTR_POINTS) return;
    }
    const attrs = { ...char.attrs, [key]: next };
    patch({ attrs, vit: 5 + attrs.corpo * 2 });
  }

  function setSkill(key: string, delta: number) {
    const atual = char.skills[key] ?? 0;
    const next = clamp(atual + delta, 0, CREATION_SKILL_MAX);
    if (next === atual) return;
    if (delta > 0 && skillSpent + 1 > CREATION_SKILL_POINTS) return;
    patch({ skills: { ...char.skills, [key]: next } });
  }

  function addTrait(kind: 'advantages' | 'disadvantages') {
    const draft = kind === 'advantages' ? advDraft : disDraft;
    const name = draft.trim();
    if (!name) return;
    if (kind === 'advantages' && char.advantages.length >= vantagensPermitidas) return;
    if (kind === 'disadvantages' && char.disadvantages.length >= DISADVANTAGE_MAX) return;
    patch({ [kind]: [...char[kind], name] } as Partial<Character>);
    if (kind === 'advantages') setAdvDraft('');
    else setDisDraft('');
  }

  function removeTrait(kind: 'advantages' | 'disadvantages', index: number) {
    patch({ [kind]: char[kind].filter((_, i) => i !== index) } as Partial<Character>);
  }

  function finish() {
    const nome = char.name.trim() || 'Novo personagem';
    onCreate({ ...char, name: nome, concept: char.concept.trim(), vit: vitMax(char) });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Criação guiada">
      <div className="modal wizard">
        <div className="row between" style={{ marginBottom: 10 }}>
          <div>
            <h3 style={{ marginBottom: 2 }}>Criação em 10 minutos</h3>
            <span className="tiny muted">
              Passo {step + 1} de {STEPS.length} · {STEPS[step]}
            </span>
          </div>
          <button className="btn sm ghost" onClick={onCancel}>
            ✕
          </button>
        </div>

        <div className="wizard-steps">
          {STEPS.map((s, i) => (
            <button
              key={s}
              className={i === step ? 'active' : i < step ? 'done' : ''}
              onClick={() => setStep(i)}
            >
              {i + 1}. {s}
            </button>
          ))}
        </div>

        {step === 0 && (
          <div>
            <label className="field">
              <span>Nome</span>
              <input
                className="input"
                value={char.name}
                placeholder="Kara Vex"
                onChange={(ev) => patch({ name: ev.target.value })}
              />
            </label>
            <label className="field">
              <span>Conceito (uma frase)</span>
              <input
                className="input"
                value={char.concept}
                placeholder="Contrabandista espacial com dívidas e bom coração"
                onChange={(ev) => patch({ concept: ev.target.value })}
              />
            </label>
            <div className="grid g2">
              <label className="field">
                <span>Cenário</span>
                <select className="select" value={char.setting} onChange={(ev) => patch({ setting: ev.target.value })}>
                  {SETTINGS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Riqueza base</span>
                <div className="seg">
                  {[0, 1, 2, 3, 4].map((w) => (
                    <button key={w} className={char.wealth === w ? 'active' : ''} onClick={() => patch({ wealth: w })}>
                      {w}
                    </button>
                  ))}
                </div>
              </label>
            </div>
            <div className="hint-box">
              O Pulso d6 não usa moedas iniciais. A Riqueza base 2 é “Médio”: arma de Acesso 2, armadura de
              Acesso 2 e um kit.
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <div className="row between" style={{ marginBottom: 10 }}>
              <span className="small muted">Cada atributo começa em 2. Custo cumulativo: 2→3 = 1 · 3→4 = 2 · 4→5 = 3.</span>
              <span className={`badge-count ${attrSpent > CREATION_ATTR_POINTS ? 'over' : ''}`}>
                {attrSpent} / {CREATION_ATTR_POINTS} pts
              </span>
            </div>
            <div className="grid" style={{ gap: 8 }}>
              {ATTRS.map((a) => (
                <div key={a.key} className="row between">
                  <div>
                    <div style={{ fontSize: 14 }}>{a.name}</div>
                    <div className="tiny muted">{a.hint}</div>
                  </div>
                  <div className="row" style={{ gap: 10 }}>
                    <div className="stepper">
                      <button onClick={() => setAttr(a.key, -1)} disabled={char.attrs[a.key] <= 1}>
                        −
                      </button>
                      <span className="val">{char.attrs[a.key]}</span>
                      <button
                        onClick={() => setAttr(a.key, 1)}
                        disabled={
                          char.attrs[a.key] >= 5 ||
                          attrSpent + attrCost(char.attrs[a.key] + 1) - attrCost(char.attrs[a.key]) > CREATION_ATTR_POINTS
                        }
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="hint-box">
              Generalista 3/3/3/3 = 4 pts · Equilibrado alto 4/4/3/3 = 8 pts · Especialista 5/3/2/2 = 7 pts.
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="row between" style={{ marginBottom: 10 }}>
              <span className="small muted">Máximo {CREATION_SKILL_MAX} por perícia na criação.</span>
              <span className={`badge-count ${skillSpent > CREATION_SKILL_POINTS ? 'over' : ''}`}>
                {skillSpent} / {CREATION_SKILL_POINTS} pts
              </span>
            </div>
            <div className="grid g2" style={{ gap: '2px 16px' }}>
              {SKILLS.map((s) => {
                const lvl = char.skills[s.key] ?? 0;
                return (
                  <div key={s.key} className="row between" style={{ padding: '3px 0' }}>
                    <span className="small">
                      {s.name} <span className="tiny muted">({ATTR_NAMES[s.attr].slice(0, 3)})</span>
                    </span>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="tiny muted">
                        {char.attrs[s.attr] + lvl}d
                      </span>
                      <div className="stepper">
                        <button onClick={() => setSkill(s.key, -1)} disabled={lvl <= 0}>
                          −
                        </button>
                        <span className="val">{lvl}</span>
                        <button
                          onClick={() => setSkill(s.key, 1)}
                          disabled={lvl >= CREATION_SKILL_MAX || skillSpent >= CREATION_SKILL_POINTS}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="row" style={{ marginTop: 12, gap: 6 }}>
              <span className="tiny muted">pontos livres:</span>
              <strong>{CREATION_SKILL_POINTS - skillSpent}</strong>
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <div className="tiny muted" style={{ marginBottom: 8, lineHeight: 1.55 }}>
              3 vantagens grátis. Cada desvantagem dá +1 ponto de vantagem (teto {TRAITS_CAP}). Máximo{' '}
              {DISADVANTAGE_MAX} desvantagens.
            </div>
            <div className="row between" style={{ marginBottom: 6 }}>
              <span className="tiny muted">Vantagens</span>
              <span className="badge-count">
                {char.advantages.length} / {vantagensPermitidas}
              </span>
            </div>
            <div className="row" style={{ gap: 5, marginBottom: 8 }}>
              {char.advantages.length === 0 && <span className="tiny muted">nenhuma</span>}
              {char.advantages.map((v, i) => (
                <span key={`${v}-${i}`} className="tag">
                  {v}
                  <button className="btn sm ghost" style={{ padding: 0, border: 0, color: 'inherit' }} onClick={() => removeTrait('advantages', i)}>
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <form
              className="row"
              onSubmit={(ev) => {
                ev.preventDefault();
                addTrait('advantages');
              }}
            >
              <input
                className="input grow"
                placeholder="Ex: Reflexos Rápidos"
                value={advDraft}
                onChange={(ev) => setAdvDraft(ev.target.value)}
              />
              <button className="btn sm" type="submit" disabled={char.advantages.length >= vantagensPermitidas}>
                +
              </button>
            </form>

            <div className="row between" style={{ margin: '14px 0 6px' }}>
              <span className="tiny muted">Desvantagens</span>
              <span className="badge-count">
                {char.disadvantages.length} / {DISADVANTAGE_MAX}
              </span>
            </div>
            <div className="row" style={{ gap: 5, marginBottom: 8 }}>
              {char.disadvantages.length === 0 && <span className="tiny muted">nenhuma</span>}
              {char.disadvantages.map((v, i) => (
                <span key={`${v}-${i}`} className="tag">
                  {v}
                  <button className="btn sm ghost" style={{ padding: 0, border: 0, color: 'inherit' }} onClick={() => removeTrait('disadvantages', i)}>
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <form
              className="row"
              onSubmit={(ev) => {
                ev.preventDefault();
                addTrait('disadvantages');
              }}
            >
              <input
                className="input grow"
                placeholder="Ex: Dívida com a Helix"
                value={disDraft}
                onChange={(ev) => setDisDraft(ev.target.value)}
              />
              <button className="btn sm" type="submit" disabled={char.disadvantages.length >= DISADVANTAGE_MAX}>
                +
              </button>
            </form>

            <div className="row between" style={{ margin: '14px 0 6px' }}>
              <span className="tiny muted">Especializações (+1 dado quando aplicável)</span>
              <span className="badge-count">
                {char.specializations.length} / {SPECIALIZATION_MAX}
              </span>
            </div>
            <ul className="list-reset">
              {char.specializations.map((s) => (
                <li key={s.id}>
                  <input
                    className="input grow"
                    value={s.name}
                    placeholder="Pistolas"
                    onChange={(ev) =>
                      patch({
                        specializations: char.specializations.map((x) => (x.id === s.id ? { ...x, name: ev.target.value } : x)),
                      })
                    }
                  />
                  <select
                    className="select"
                    style={{ width: 138 }}
                    value={s.skill}
                    onChange={(ev) =>
                      patch({
                        specializations: char.specializations.map((x) => (x.id === s.id ? { ...x, skill: ev.target.value } : x)),
                      })
                    }
                  >
                    {SKILLS.map((sk) => (
                      <option key={sk.key} value={sk.key}>
                        {sk.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn sm ghost"
                    onClick={() => patch({ specializations: char.specializations.filter((x) => x.id !== s.id) })}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            {char.specializations.length < SPECIALIZATION_MAX && (
              <button
                className="btn sm"
                onClick={() =>
                  patch({
                    specializations: [
                      ...char.specializations,
                      { id: uid('spec'), skill: SKILLS[0].key, name: '' },
                    ],
                  })
                }
              >
                + Especialização
              </button>
            )}
          </div>
        )}

        {step === 4 && (
          <div>
            <div className="grid g2" style={{ gap: 8 }}>
              <div className="stat">
                <div className="k">Vitalidade máx</div>
                <div className="v">{vitMax(char)}</div>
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
            </div>

            <ul className="check-list">
              {checks.map((c) => (
                <li key={c.label} className={c.ok ? 'ok' : 'bad'}>
                  <span>{c.ok ? '✓' : '✕'}</span>
                  <strong>{c.label}</strong>
                  <span className="tiny muted">{c.detail}</span>
                </li>
              ))}
            </ul>

            <div className="hint-box">
              Depois de criar, a ficha abre o editor livre: dá para subir perícia acima de {CREATION_SKILL_MAX} com XP, ligar
              módulos e ajustar equipamento.
            </div>
          </div>
        )}

        <div className="row between" style={{ marginTop: 18 }}>
          <button className="btn ghost" onClick={() => (step === 0 ? onCancel() : setStep(step - 1))}>
            {step === 0 ? 'Cancelar' : '← Voltar'}
          </button>
          {step < STEPS.length - 1 ? (
            <button className="btn primary" onClick={() => setStep(step + 1)}>
              Avançar →
            </button>
          ) : (
            <button className="btn primary" onClick={finish} disabled={bloqueado}>
              Criar ficha
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
