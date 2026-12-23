import { useEffect, useMemo, useState } from 'react';
import type { Character, CompendiumEntry, ModuleKey } from '../types';
import * as rulesData from '../data/rules';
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
  VANTAGENS_CONHECIDAS,
  attrCost,
  attrPointsSpent,
  creationChecks,
  defesa,
  espacosTotal,
  iniciativa,
  skillPointsSpent,
  temVantagem,
  vitMax,
  vontade,
} from '../lib/rules';
import { clamp, uid } from '../lib/dice';
import { creationModulesFor, MODULES, type ModuleDef } from '../data/modules';
import type { CustomModule } from '../types';
import { moduleBadge, useCustomModules } from '../lib/customModules';

const STEPS = ['Conceito', 'Atributos', 'Perícias', 'Traços', 'Kit', 'Revisão'];
const SABER_AREAS = ['Ciências', 'Humanas', 'Técnica'];
/** Riqueza base padrão da criação (§12, passo 6): 2 = Médio. */
const RIQUEZA_PADRAO = 2;

type TrocaKit = 'nenhuma' | 'arma' | 'armadura';

interface PacoteCenario {
  modulos: ModuleKey[];
  riqueza?: number;
  descricao?: string;
  renomear?: Record<string, string>;
}

/**
 * Pacote de cenário (módulos ligados) exportado pelo lote B como CENARIOS em
 * data/rules. Aceita mapa por nome do cenário ou lista de pacotes, com os
 * módulos como lista de chaves ou mapa ligado/desligado. Sem o export,
 * devolve null e a criação segue sem aplicar pacote.
 */
function pacoteDoCenario(setting: string): PacoteCenario | null {
  const raw = (rulesData as { CENARIOS?: unknown }).CENARIOS;
  if (!raw) return null;
  let pacote: Record<string, unknown> | undefined;
  if (Array.isArray(raw)) {
    pacote = raw.find((p) => {
      if (!p || typeof p !== 'object') return false;
      const o = p as Record<string, unknown>;
      return [o.nome, o.name, o.setting, o.cenario, o.key, o.id].includes(setting);
    }) as Record<string, unknown> | undefined;
  } else if (typeof raw === 'object') {
    pacote = (raw as Record<string, unknown>)[setting] as Record<string, unknown> | undefined;
  }
  if (!pacote || typeof pacote !== 'object') return null;
  const bruto = pacote.modulos ?? pacote.modules ?? pacote.ligados ?? [];
  const normaliza = (nome: string): ModuleKey | null => {
    const chave = nome
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '');
    const mapa: Record<string, ModuleKey> = {
      magia: 'magia',
      cibernetica: 'cibernetica',
      cyber: 'cibernetica',
      sanidade: 'sanidade',
      lacos: 'lacos',
      culinaria: 'culinaria',
      base: 'base',
      dominio: 'dominio',
      fluxo: 'fluxo',
      negociacao: 'negociacao',
      sobrevivencia: 'sobrevivencia',
      veiculos: 'veiculos',
      poderes: 'poderes',
      investigacao: 'investigacao',
      espionagem: 'espionagem',
      sangue: 'sangue',
      magiadesangue: 'sangue',
    };
    return mapa[chave] ?? null;
  };
  let modulos: ModuleKey[] = [];
  if (Array.isArray(bruto)) {
    modulos = bruto
      .filter((m): m is string => typeof m === 'string')
      .map(normaliza)
      .filter((m): m is ModuleKey => m !== null);
  } else if (bruto && typeof bruto === 'object') {
    modulos = Object.entries(bruto as Record<string, unknown>)
      .filter(([, ligado]) => ligado === true)
      .map(([key]) => normaliza(key))
      .filter((m): m is ModuleKey => m !== null);
  }
  const riquezaBruta = pacote.riqueza ?? pacote.wealth;
  const regras = Array.isArray(pacote.regrasEspeciais)
    ? pacote.regrasEspeciais.filter((r): r is string => typeof r === 'string')
    : [];
  return {
    modulos,
    riqueza:
      typeof riquezaBruta === 'number'
        ? clamp(riquezaBruta, 0, 4)
        : regras.some((r) => /riqueza zerada/i.test(r))
          ? 0
          : undefined,
    descricao:
      typeof pacote.descricao === 'string' ? pacote.descricao : regras.join(' ') || undefined,
    renomear:
      pacote.renomear && typeof pacote.renomear === 'object'
        ? (pacote.renomear as Record<string, string>)
        : undefined,
  };
}

const NOME_MODULO: Record<ModuleKey, string> = {
  magia: 'Magia',
  cibernetica: 'Cibernética',
  sanidade: 'Sanidade',
  lacos: 'Laços',
  culinaria: 'Culinária',
  base: 'Base',
  dominio: 'Domínio',
  fluxo: 'Fluxo',
  negociacao: 'Negociação',
  sobrevivencia: 'Sobrevivência',
  veiculos: 'Veículos',
  poderes: 'Poderes',
  investigacao: 'Investigação',
  espionagem: 'Espionagem',
  sangue: 'Magia de Sangue',
};

const nomeModulo = (m: ModuleKey) => NOME_MODULO[m] ?? m;

interface Props {
  onCreate: (c: Character) => void;
  onCancel: () => void;
  entries?: CompendiumEntry[];
}

export default function GuidedCreate({ onCreate, onCancel, entries = [] }: Props) {
  const catalogoVantagens = [
    ...VANTAGENS_CONHECIDAS,
    ...entries
      .filter((e) => e.category === 'Vantagem')
      .map((e) => ({ nome: e.name, efeito: e.text })),
  ].filter((v, i, arr) => arr.findIndex((x) => x.nome.trim().toLowerCase() === v.nome.trim().toLowerCase()) === i);
  const [step, setStep] = useState(0);

  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (ev.key === 'Escape') onCancel();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const [custom] = useCustomModules();
  const modulosTodos: (ModuleDef | CustomModule)[] = [...MODULES, ...custom];
  const [char, setChar] = useState<Character>(() => {
    const c = newCharacter({ name: '', concept: '', vit: 9, wealth: RIQUEZA_PADRAO });
    return { ...c, modules: creationModulesFor(c.setting) };
  });
  const [advDraft, setAdvDraft] = useState('');
  const [disDraft, setDisDraft] = useState('');
  // Kit de Conceito (§12, passo 6)
  const [armaNome, setArmaNome] = useState('');
  const [armaDano, setArmaDano] = useState(3);
  const [armaEspacos, setArmaEspacos] = useState(1);
  const [armaduraNome, setArmaduraNome] = useState('');
  const [armaduraReducao, setArmaduraReducao] = useState(1);
  const [armaduraEspacos, setArmaduraEspacos] = useState(1);
  const [kitNome, setKitNome] = useState('Kit de Ferramentas');
  const [narrativos, setNarrativos] = useState('');
  const [troca, setTroca] = useState<TrocaKit>('nenhuma');
  const [trocaAcesso, setTrocaAcesso] = useState(3);

  const attrSpent = attrPointsSpent(char);
  const skillSpent = skillPointsSpent(char);
  const checks = useMemo(() => creationChecks(char), [char]);
  const vantagensPermitidas = Math.min(TRAITS_CAP, CREATION_FREE_TRAITS + char.disadvantages.length);
  const pacote = pacoteDoCenario(char.setting);

  // Riqueza final: padrão 2 (ou a do pacote de cenário, ex.: Pós-Apoc zerada),
  // +1 da vantagem Recursos, menos a troca por item melhor (Acesso 3 baixa 1,
  // Acesso 4 baixa 2 — o livro manda trocar a Riqueza pelo item, sem dar a conta).
  const riquezaBase = pacote?.riqueza ?? RIQUEZA_PADRAO;
  const custoTroca = troca === 'nenhuma' ? 0 : trocaAcesso - 2;
  const riquezaFinal = clamp(
    riquezaBase + (temVantagem(char, 'Recursos') ? 1 : 0) - custoTroca,
    0,
    4
  );
  // Item melhor (Acesso 3+) é item de qualidade: +1 de dano/redução e 2 espaços.
  const danoFinal = armaDano + (troca === 'arma' ? 1 : 0);
  const reducaoFinal = armaduraReducao + (troca === 'armadura' ? 1 : 0);
  const espacosArmaFinal = troca === 'arma' ? Math.max(2, armaEspacos) : armaEspacos;
  const espacosArmaduraFinal = troca === 'armadura' ? Math.max(2, armaduraEspacos) : armaduraEspacos;
  const cargaKit = espacosArmaFinal + espacosArmaduraFinal + 1;
  const capacidade = espacosTotal(char);

  const specsInvalidas = char.specializations.filter(
    (s) => !s.name.trim() || (char.skills[s.skill] ?? 0) < 1
  );
  const kitIncompleto = !armaNome.trim() || !armaduraNome.trim() || !kitNome.trim();
  const bloqueado = checks.some((c) => !c.ok) || specsInvalidas.length > 0 || kitIncompleto;

  function patch(p: Partial<Character>) {
    setChar((prev) => ({ ...prev, ...p }));
  }

  function setSetting(setting: string) {
    const novoPacote = pacoteDoCenario(setting);
    if (novoPacote) {
      const modules: Partial<Record<ModuleKey, boolean>> = {};
      for (const m of novoPacote.modulos) modules[m] = true;
      patch({ setting, modules });
    } else {
      patch({ setting });
    }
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

  function addAdvantage(name: string) {
    const nome = name.trim();
    if (!nome || char.advantages.length >= vantagensPermitidas) return;
    if (char.advantages.some((v) => v.trim().toLowerCase() === nome.toLowerCase())) return;
    patch({ advantages: [...char.advantages, nome] });
  }

  function addTrait(kind: 'advantages' | 'disadvantages') {
    if (kind === 'advantages') {
      addAdvantage(advDraft);
      setAdvDraft('');
      return;
    }
    const name = disDraft.trim();
    if (!name || char.disadvantages.length >= DISADVANTAGE_MAX) return;
    patch({ disadvantages: [...char.disadvantages, name] });
    setDisDraft('');
  }

  function removeTrait(kind: 'advantages' | 'disadvantages', index: number) {
    patch({ [kind]: char[kind].filter((_, i) => i !== index) } as Partial<Character>);
  }

  function finish() {
    const nome = char.name.trim() || 'Novo personagem';
    const itensNarrativos = narrativos
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
      .map((name) => ({ id: uid('item'), name, spaces: 0 }));
    const disadvantageKinds: Character['disadvantageKinds'] = {};
    for (const d of char.disadvantages) disadvantageKinds[d] = 'criacao';
    onCreate({
      ...char,
      name: nome,
      concept: char.concept.trim(),
      vit: vitMax(char),
      wealth: riquezaFinal,
      wealthTemp: char.wealthTemp ?? 0,
      saberArea: char.saberArea ?? '',
      morto: char.morto ?? false,
      doente: char.doente ?? false,
      marca: char.marca ?? false,
      fobia: char.fobia ?? '',
      atitude: char.atitude ?? '',
      resistenciaSocial: char.resistenciaSocial ?? null,
      zona: char.zona || 'Perto',
      poderes: char.poderes ?? [],
      poderAttr: char.poderAttr ?? 'mente',
      implantes: char.implantes ?? [],
      elixires: char.elixires ?? [],
      disadvantageKinds,
      weapon: armaNome.trim(),
      weaponDano: danoFinal,
      weaponEspacos: espacosArmaFinal,
      armor: armaduraNome.trim(),
      armorReducao: reducaoFinal,
      armorEspacos: espacosArmaduraFinal,
      items: [
        { id: uid('item'), name: kitNome.trim() || 'Kit de Ferramentas', spaces: 1 },
        ...itensNarrativos,
      ],
    });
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
          <button className="btn sm ghost" onClick={onCancel} aria-label="Fechar criação guiada">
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
                <select className="select" value={char.setting} onChange={(ev) => setSetting(ev.target.value)}>
                  {SETTINGS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Riqueza base</span>
                <div className="seg">
                  {[0, 1, 2, 3, 4].map((w) => (
                    <button key={w} className={riquezaFinal === w ? 'active' : ''} disabled>
                      {w}
                    </button>
                  ))}
                </div>
              </label>
            </div>
            <div className="hint-box">
              O Pulso d6 não usa moedas iniciais. A Riqueza base padrão é {RIQUEZA_PADRAO} (“Médio”)
              {pacote?.riqueza !== undefined && `; neste cenário o pacote manda ${pacote.riqueza}`}.
              A vantagem Recursos soma +1 e, no passo Kit, dá para trocar Riqueza por um item
              melhor. Riqueza final agora: <strong>{riquezaFinal}</strong>.
              {pacote && pacote.modulos.length > 0 && (
                <>
                  {' '}
                  Pacote do cenário liga os módulos: {pacote.modulos.map(nomeModulo).join(', ')}.
                </>
              )}
              {pacote?.descricao && <> {pacote.descricao}</>}
              {pacote?.renomear && Object.keys(pacote.renomear).length > 0 && (
                <>
                  {' '}
                  Renomear perícias:{' '}
                  {Object.entries(pacote.renomear)
                    .map(([de, para]) => `${SKILLS.find((sk) => sk.key === de)?.name ?? de}→${para}`)
                    .join(', ')}
                  .
                </>
              )}
            </div>

            {/* Módulos da ficha: edita antes de criar. O cenário já liga alguns; mude aqui. */}
            <div className="panel" style={{ marginTop: 14 }}>
              <div className="row between" style={{ marginBottom: 6 }}>
                <h3>Módulos desta ficha</h3>
                <span className="tiny muted">
                  O cenário já liga alguns. Mude aqui antes de criar — o que não ligar desaparece da ficha.
                </span>
              </div>
              <div className="module-picker">
                {modulosTodos.map((m) => {
                  const km = m.key as ModuleKey;
                  const checado: Partial<Record<ModuleKey, boolean>> = {}; void checado;
                  const on = char.modules?.[km] ?? false;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      className={`quick-mod ${on ? 'on' : ''}`}
                      role="switch"
                      aria-checked={on}
                      aria-label={`${on ? 'Desligar' : 'Ligar'} ${m.name} nesta ficha`}
                      onClick={() => patch({ modules: { ...char.modules, [km]: !on } })}
                    >
                      <span className="module-n">{moduleBadge(m)}</span>
                      <span className="quick-mod-ico" aria-hidden="true">{m.icon}</span>
                      <span className="quick-mod-text">
                        <span className="quick-mod-name">{m.name.split(':')[0]}</span>
                      </span>
                      <span className={`switch sm ${on ? 'on' : ''}`} aria-hidden="true"><span className="knob" /></span>
                    </button>
                  );
                })}
              </div>
              <div className="tiny muted" style={{ marginTop: 8, lineHeight: 1.6 }}>
                Cibernética traz Implantes e Perda de Humanidade; Sobrevivência traz Estoque do grupo (Riqueza fica de lado); Sanidade traz Estresse; Laços traz pontos de vínculo; Magia traz Mística e Grimório; Magia de Sangue traz Corrupção; Base, Domínio e Veículos trazem os painéis do grupo; Investigação e Espionagem trazem pistas e o relógio de Alarme; Fluxo traz o relógio de Tensão.
              </div>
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
              Defesa = 2 + (Agilidade ÷ 2, arredondando para baixo): agora <strong>{defesa(char)}</strong>.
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
            <label className="field" style={{ marginTop: 12 }}>
              <span>Área do Saber (ficha §38)</span>
              <select
                className="select"
                value={char.saberArea ?? ''}
                onChange={(ev) => patch({ saberArea: ev.target.value })}
              >
                <option value="">— escolher —</option>
                {SABER_AREAS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            {(char.skills.saber ?? 0) > 0 && !(char.saberArea ?? '') && (
              <div className="hint-box">Você tem Saber: escolha a área (Ciências, Humanas ou Técnica).</div>
            )}
          </div>
        )}

        {step === 3 && (
          <div>
            <div className="tiny muted" style={{ marginBottom: 8, lineHeight: 1.55 }}>
              3 vantagens grátis. Cada desvantagem dá +1 ponto de vantagem (teto {TRAITS_CAP}). Máximo{' '}
              {DISADVANTAGE_MAX} desvantagens — atenção: a 3ª desvantagem não rende vantagem, porque
              3 grátis + 2 já batem no teto de {TRAITS_CAP}.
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
            <div className="tiny muted" style={{ marginBottom: 6 }}>
              Vantagens nomeadas nos livros (o catálogo dos §§16–17 não existe no corebook):
            </div>
            <div className="row" style={{ gap: 5, marginBottom: 8 }}>
              {catalogoVantagens.map((v) => {
                const jaTem = temVantagem(char, v.nome);
                return (
                  <button
                    key={v.nome}
                    className={`chip ${jaTem ? 'active' : ''}`}
                    title={v.efeito}
                    disabled={jaTem || char.advantages.length >= vantagensPermitidas}
                    onClick={() => addAdvantage(v.nome)}
                  >
                    {v.nome}
                  </button>
                );
              })}
            </div>
            <ul className="list-reset">
              {catalogoVantagens.filter((v) => temVantagem(char, v.nome)).map((v) => (
                <li key={v.nome} className="tiny muted">
                  <strong>{v.nome}:</strong> {v.efeito}
                </li>
              ))}
            </ul>
            <form
              className="row"
              onSubmit={(ev) => {
                ev.preventDefault();
                addTrait('advantages');
              }}
            >
              <input
                className="input grow"
                placeholder="Vantagem livre (combine com o narrador)"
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
            {char.disadvantages.length === 2 && (
              <div className="hint-box">
                Você já tem 2 desvantagens: suas vantagens já estão no teto de {TRAITS_CAP}. Uma 3ª
                desvantagem é permitida, mas não rende ponto de vantagem — pegue só pela história.
              </div>
            )}
            {char.disadvantages.length >= 3 && (
              <div className="hint-box">
                3 desvantagens: a terceira não rendeu vantagem (teto de {TRAITS_CAP} já atingido com
                as duas primeiras). Se foi sem querer, remova uma.
              </div>
            )}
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
              <span className="tiny muted">Especializações (+1 dado quando aplicável; exige nome e perícia 1+)</span>
              <span className="badge-count">
                {char.specializations.length} / {SPECIALIZATION_MAX}
              </span>
            </div>
            <ul className="list-reset">
              {char.specializations.map((s) => {
                const invalida = !s.name.trim() || (char.skills[s.skill] ?? 0) < 1;
                return (
                  <li key={s.id}>
                    <input
                      className="input grow"
                      value={s.name}
                      placeholder="Nome da especialização (ex: Pistolas)"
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
                          {sk.name} ({char.skills[sk.key] ?? 0})
                        </option>
                      ))}
                    </select>
                    <button
                      className="btn sm ghost"
                      onClick={() => patch({ specializations: char.specializations.filter((x) => x.id !== s.id) })}
                    >
                      ✕
                    </button>
                    {invalida && (
                      <span className="tiny muted">
                        {!s.name.trim() ? 'sem nome não vale' : 'perícia precisa ser 1+'}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {char.specializations.length < SPECIALIZATION_MAX &&
              (SKILLS.some((sk) => (char.skills[sk.key] ?? 0) >= 1) ? (
                <button
                  className="btn sm"
                  onClick={() =>
                    patch({
                      specializations: [
                        ...char.specializations,
                        {
                          id: uid('spec'),
                          skill: SKILLS.find((sk) => (char.skills[sk.key] ?? 0) >= 1)?.key ?? SKILLS[0].key,
                          name: '',
                        },
                      ],
                    })
                  }
                >
                  + Especialização
                </button>
              ) : (
                <span className="tiny muted">Suba uma perícia a 1+ no passo anterior para especializar.</span>
              ))}
          </div>
        )}

        {step === 4 && (
          <div>
            <div className="tiny muted" style={{ marginBottom: 10, lineHeight: 1.55 }}>
              Kit de Conceito (§12, passo 6): sem moedas iniciais — escolha 1 arma de Acesso 2
              (dano 2 ou 3), 1 armadura de Acesso 2 (redução 1 ou 2) e 1 kit de 1 espaço,
              coerentes com o conceito.
            </div>
            <div className="grid g2">
              <label className="field">
                <span>Arma (Acesso {troca === 'arma' ? trocaAcesso : 2})</span>
                <input
                  className="input"
                  value={armaNome}
                  placeholder="Espada, pistola, rifle simples…"
                  onChange={(ev) => setArmaNome(ev.target.value)}
                />
              </label>
              <label className="field">
                <span>Dano base{troca === 'arma' ? ` (qualidade: ${danoFinal})` : ''}</span>
                <div className="seg">
                  {[2, 3].map((d) => (
                    <button key={d} className={armaDano === d ? 'active' : ''} onClick={() => setArmaDano(d)}>
                      {d}
                    </button>
                  ))}
                </div>
              </label>
              <label className="field">
                <span>Armadura (Acesso {troca === 'armadura' ? trocaAcesso : 2})</span>
                <input
                  className="input"
                  value={armaduraNome}
                  placeholder="Colete de couro, jaqueta reforçada…"
                  onChange={(ev) => setArmaduraNome(ev.target.value)}
                />
              </label>
              <label className="field">
                <span>Redução{troca === 'armadura' ? ` (qualidade: ${reducaoFinal})` : ''}</span>
                <div className="seg">
                  {[1, 2].map((r) => (
                    <button key={r} className={armaduraReducao === r ? 'active' : ''} onClick={() => setArmaduraReducao(r)}>
                      {r}
                    </button>
                  ))}
                </div>
              </label>
              <label className="field">
                <span>Kit (1 espaço)</span>
                <input
                  className="input"
                  value={kitNome}
                  placeholder="Kit médico, mecânico, de arrombamento…"
                  onChange={(ev) => setKitNome(ev.target.value)}
                />
              </label>
              <label className="field">
                <span>Itens narrativos (sem espaço, separe com vírgula)</span>
                <input
                  className="input"
                  value={narrativos}
                  placeholder="Roupas, cantil, isqueiro"
                  onChange={(ev) => setNarrativos(ev.target.value)}
                />
              </label>
            </div>
            <div className="row" style={{ gap: 16, marginTop: 6 }}>
              <span className="small muted">
                Espaços da arma{' '}
                <span className="stepper">
                  <button onClick={() => setArmaEspacos(clamp(armaEspacos - 1, 1, 3))}>−</button>
                  <span className="val">{espacosArmaFinal}</span>
                  <button onClick={() => setArmaEspacos(clamp(armaEspacos + 1, 1, 3))}>+</button>
                </span>
              </span>
              <span className="small muted">
                Espaços da armadura{' '}
                <span className="stepper">
                  <button onClick={() => setArmaduraEspacos(clamp(armaduraEspacos - 1, 1, 2))}>−</button>
                  <span className="val">{espacosArmaduraFinal}</span>
                  <button onClick={() => setArmaduraEspacos(clamp(armaduraEspacos + 1, 1, 2))}>+</button>
                </span>
              </span>
            </div>

            <div className="row between" style={{ margin: '14px 0 6px' }}>
              <span className="tiny muted">Item melhor? Troque Riqueza por ele (o narrador tem a palavra final)</span>
            </div>
            <div className="row" style={{ gap: 5 }}>
              {(
                [
                  ['nenhuma', 'Nenhuma troca'],
                  ['arma', 'Arma melhor'],
                  ['armadura', 'Armadura melhor'],
                ] as [TrocaKit, string][]
              ).map(([key, label]) => (
                <button key={key} className={`chip ${troca === key ? 'active' : ''}`} onClick={() => setTroca(key)}>
                  {label}
                </button>
              ))}
              {troca !== 'nenhuma' && (
                <span className="seg">
                  {[3, 4].map((a) => (
                    <button key={a} className={trocaAcesso === a ? 'active' : ''} onClick={() => setTrocaAcesso(a)}>
                      Acesso {a}
                    </button>
                  ))}
                </span>
              )}
            </div>
            <div className="hint-box">
              Riqueza final: <strong>{riquezaFinal}</strong> (base {riquezaBase}
              {temVantagem(char, 'Recursos') ? ' +1 Recursos' : ''}
              {custoTroca > 0 ? ` −${custoTroca} da troca por item Acesso ${trocaAcesso}` : ''}).
              {troca !== 'nenhuma' &&
                ' Item de qualidade: +1 de dano/redução e 2 espaços, como o nobre falido da Espada Rúnica.'}{' '}
              Carga do kit: {cargaKit} de {capacidade} espaços (Corpo + 3).
              {cargaKit > capacidade && ' Passou do limite: você começa Sobrecarregado.'}
            </div>
          </div>
        )}

        {step === 5 && (
          <div>
            <div className="grid g2" style={{ gap: 8 }}>
              <div className="stat">
                <div className="k">Vitalidade máx</div>
                <div className="v">{vitMax(char)}</div>
              </div>
              <div className="stat">
                <div className="k">Defesa · 2 + (Agi ÷ 2)</div>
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
                <div className="k">Riqueza base</div>
                <div className="v">{riquezaFinal}</div>
              </div>
              <div className="stat">
                <div className="k">Espaços</div>
                <div className="v">
                  {cargaKit}/{capacidade}
                </div>
              </div>
            </div>

            <div className="hint-box">
              Kit: {armaNome.trim() || '—'} (dano {danoFinal}) · {armaduraNome.trim() || '—'} (redução{' '}
              {reducaoFinal}) · {kitNome.trim() || '—'} (1 espaço).
              {(char.saberArea ?? '') && <> Área do Saber: {char.saberArea}.</>}
              {pacote && pacote.modulos.length > 0 && (
                <> Módulos do cenário ligados: {pacote.modulos.map(nomeModulo).join(', ')}.</>
              )}
            </div>

            <ul className="check-list">
              {checks.map((c) => (
                <li key={c.label} className={c.ok ? 'ok' : 'bad'}>
                  <span>{c.ok ? '✓' : '✕'}</span>
                  <strong>{c.label}</strong>
                  <span className="tiny muted">{c.detail}</span>
                </li>
              ))}
              <li className={specsInvalidas.length === 0 ? 'ok' : 'bad'}>
                <span>{specsInvalidas.length === 0 ? '✓' : '✕'}</span>
                <strong>Especializações válidas</strong>
                <span className="tiny muted">
                  {specsInvalidas.length === 0
                    ? 'nome + perícia 1+'
                    : `${specsInvalidas.length} sem nome ou com perícia 0`}
                </span>
              </li>
              <li className={!kitIncompleto ? 'ok' : 'bad'}>
                <span>{!kitIncompleto ? '✓' : '✕'}</span>
                <strong>Kit de Conceito</strong>
                <span className="tiny muted">
                  {kitIncompleto ? 'nomeie arma, armadura e kit no passo Kit' : 'arma, armadura e kit nomeados'}
                </span>
              </li>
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
