import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { Character, Combat, Combatant, CompendiumEntry, Encounter, Enemy, PartyState } from './types';
import { usePersistentState } from './lib/store';
import { migrateParty } from './lib/paineis';
import * as compendiumData from './data/compendium';
import { DEFAULT_ENTRIES, demoCharacter, migrateCharacter } from './data/compendium';
import InstallApp from './components/InstallApp';

const Sheets = lazy(() => import('./views/Sheets'));
const CombatView = lazy(() => import('./views/Combat'));
const Encounters = lazy(() => import('./views/Encounters'));
const Compendium = lazy(() => import('./views/Compendium'));
const Dice = lazy(() => import('./views/Dice'));
const Session = lazy(() => import('./views/Session'));
const Mesa = lazy(() => import('./views/Mesa'));
const CustomModules = lazy(() => import('./views/CustomModules'));
import ErrorBoundary from './components/ErrorBoundary';
import { applyTheme } from './lib/theme';
import { useCustomModules } from './lib/customModules';
import { defesa, iniciativa, skillPool, vitMax } from './lib/rules';

export type Tab = 'fichas' | 'combate' | 'encontros' | 'compendio' | 'dados' | 'sessao' | 'mesa';

const TABS: { key: Tab; label: string; ico: string }[] = [
  { key: 'fichas', label: 'Fichas', ico: '📜' },
  { key: 'combate', label: 'Combate', ico: '⚔️' },
  { key: 'encontros', label: 'Encontros', ico: '🗺️' },
  { key: 'compendio', label: 'Compêndio', ico: '📖' },
  { key: 'dados', label: 'Dados', ico: '🎲' },
  { key: 'sessao', label: 'Sessão', ico: '🛰️' },
  { key: 'mesa', label: 'Mesa', ico: '🗂️' },
];

/**
 * O evento de dado corrompido dispara durante a inicialização dos hooks
 * (antes de qualquer useEffect registrar ouvinte), então o ouvinte vive no
 * módulo: ele já existe quando o App monta pela primeira vez.
 */
const corruptSeen = new Set<string>();
if (typeof window !== 'undefined') {
  window.addEventListener('pulso:storage-corrupt', (ev) => {
    const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
    if (key) corruptSeen.add(key);
  });
}

const STORAGE_LABELS: Record<string, string> = {
  'pulso.characters.v1': 'fichas',
  'pulso.party.v1': 'estado da mesa',
  'pulso.combat.v1': 'combate',
  'pulso.encounters.v1': 'encontros',
  'pulso.compendium.v1': 'compêndio',
  'pulso.cronica.v1': 'crônica da campanha',
  'pulso.lore.v1': 'lore do mundo',
  'pulso.session.log': 'mural da sessão',
  'pulso.narrator': 'modo narrador',
  'pulso.theme': 'tema',
};

/** Fichas de exemplo: Kara + Ivo (demoCharacters do lote B); sem o export, só a Kara. */
function fichasDemo(): Character[] {
  const fn = (compendiumData as { demoCharacters?: () => Character[] }).demoCharacters;
  const lista = typeof fn === 'function' ? fn() : null;
  return lista && lista.length ? lista : [demoCharacter()];
}

const num = (v: unknown, padrao: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : padrao;

/** Completa combatentes salvos por versões antigas com os campos novos. */
function migrateCombatant(raw: Combatant): Combatant {
  const conditions = Array.isArray(raw.conditions) ? raw.conditions : [];
  const lendario = /lend[aá]rio/i.test(`${raw.info ?? ''} ${raw.name ?? ''}`);
  const acoesPorRodada = Math.max(1, Math.floor(num(raw.acoesPorRodada, lendario ? 2 : 1)));
  return {
    ...raw,
    init: num(raw.init, 0),
    vit: num(raw.vit, 0),
    vitMax: Math.max(1, num(raw.vitMax, 1)),
    defesa: num(raw.defesa, 0),
    pool: Math.max(1, num(raw.pool, 1)),
    ameaca: num(raw.ameaca, 0),
    reducao: Math.max(0, num(raw.reducao, 0)),
    conditions,
    isPC: Boolean(raw.isPC),
    info: raw.info ?? '',
    zona: raw.zona || 'Perto',
    acaoUsada: raw.acaoUsada ?? false,
    movimentoUsado: raw.movimentoUsado ?? false,
    bonusDefesa: num(raw.bonusDefesa, 0),
    bonusAtaque: num(raw.bonusAtaque, 0),
    estabilizado: raw.estabilizado ?? conditions.includes('Estabilizado'),
    inconsciente: raw.inconsciente ?? conditions.includes('Inconsciente'),
    morrendo: raw.morrendo ?? conditions.includes('Morrendo'),
    morto: raw.morto ?? conditions.includes('Morto'),
    acoesPorRodada,
    acoesRestantes: Math.max(0, Math.floor(num(raw.acoesRestantes, acoesPorRodada))),
  };
}

function migrateCombat(raw: Combat | null): Combat | null {
  if (raw === null) return null;
  if (typeof raw !== 'object' || !Array.isArray(raw.combatants)) {
    // Formato inesperado: trata como corrompido (o store guarda a cópia).
    throw new Error('combate salvo em formato inesperado');
  }
  return {
    ...raw,
    round: Math.max(1, Math.floor(num(raw.round, 1))),
    turn: Math.max(0, Math.floor(num(raw.turn, 0))),
    log: Array.isArray(raw.log) ? raw.log : [],
    combatants: raw.combatants.map(migrateCombatant),
  };
}

function migrateEnemy(raw: Enemy): Enemy {
  const tricks = Array.isArray(raw.tricks) ? raw.tricks : raw.trick ? [raw.trick] : [];
  return {
    ...raw,
    tricks,
    trick: raw.trick ?? tricks[0] ?? '',
    weakness: raw.weakness ?? '',
    reducao: Math.max(0, num(raw.reducao, 0)),
    especialidade: raw.especialidade ?? '',
    desc: raw.desc ?? '',
    magias: Array.isArray(raw.magias) ? raw.magias.filter((x): x is string => typeof x === 'string') : [],
  };
}

function migrateEncounter(raw: Encounter): Encounter {
  return {
    ...raw,
    tipo: raw.tipo ?? '',
    atos: {
      ato1: raw.atos?.ato1 ?? '',
      ato2: raw.atos?.ato2 ?? '',
      ato3: raw.atos?.ato3 ?? '',
    },
    enemies: (Array.isArray(raw.enemies) ? raw.enemies : []).map(migrateEnemy),
  };
}

/**
 * Merge do compêndio (#144): os padrões do livro sempre chegam na versão
 * atual (novos entram, corrigidos substituem, removidos saem) e as entradas
 * homebrew (custom) são preservadas. Uma entrada custom com o mesmo id de um
 * padrão vence o padrão.
 */
export function mergeEntries(saved: CompendiumEntry[]): CompendiumEntry[] {
  if (!Array.isArray(saved)) throw new Error('compêndio salvo em formato inesperado');
  const custom: CompendiumEntry[] = [];
  const vistos = new Set<string>();
  for (const entry of saved) {
    if (!entry || typeof entry !== 'object' || !entry.custom || vistos.has(entry.id)) continue;
    vistos.add(entry.id);
    custom.push({ ...entry, tags: Array.isArray(entry.tags) ? entry.tags : [] });
  }
  const padroes = DEFAULT_ENTRIES.filter((e) => !vistos.has(e.id));
  return [...custom, ...padroes];
}

export default function App() {
  const [tab, setTab] = useState<Tab>('fichas');
  const fichasIniciais = useMemo(fichasDemo, []);
  const [chars, setChars] = usePersistentState<Character[]>(
    'pulso.characters.v1',
    fichasIniciais,
    (list) => {
      if (!Array.isArray(list)) throw new Error('fichas salvas em formato inesperado');
      return list.map(migrateCharacter);
    }
  );
  // Estado da mesa (grupo): na primeira abertura, semeado a partir dos
  // painéis antigos das fichas já lidas acima, sem apagar nada delas.
  // Se já existe no storage, migrateParty só normaliza. O sync entre abas
  // do store vale para esta chave como para as outras (#146).
  // Semeadura única, a partir das fichas lidas na primeira abertura.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const partyInicial = useMemo(() => migrateParty(null, chars), []);
  const [party, setParty] = usePersistentState<PartyState>(
    'pulso.party.v1',
    partyInicial,
    (raw) => migrateParty(raw, chars)
  );
  const [combat, setCombat] = usePersistentState<Combat | null>('pulso.combat.v1', null, migrateCombat);
  const [encounters, setEncounters] = usePersistentState<Encounter[]>(
    'pulso.encounters.v1',
    [],
    (list) => {
      if (!Array.isArray(list)) throw new Error('encontros salvos em formato inesperado');
      return list.map(migrateEncounter);
    }
  );
  const [entries, setEntries] = usePersistentState<CompendiumEntry[]>(
    'pulso.compendium.v1',
    DEFAULT_ENTRIES,
    mergeEntries
  );
  const [narrator, setNarrator] = usePersistentState<boolean>('pulso.narrator', false);
  const [storageFull, setStorageFull] = useState(false);
  const [customModules, setCustomModules] = useCustomModules();
  const [showCustom, setShowCustom] = useState(false);
  const [corruptKeys, setCorruptKeys] = useState<string[]>(() => [...corruptSeen]);

  useEffect(() => {
    function onFull() {
      setStorageFull(true);
    }
    function onCorrupt(ev: Event) {
      const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
      if (!key) return;
      corruptSeen.add(key);
      setCorruptKeys([...corruptSeen]);
    }
    window.addEventListener('pulso:storage-full', onFull);
    window.addEventListener('pulso:storage-corrupt', onCorrupt);
    return () => {
      window.removeEventListener('pulso:storage-full', onFull);
      window.removeEventListener('pulso:storage-corrupt', onCorrupt);
    };
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('pulso.theme');
      applyTheme(raw ? (JSON.parse(raw) as string) : 'Cyberpunk');
    } catch {
      applyTheme('Cyberpunk');
    }
    try {
      localStorage.setItem('pulso.lastSeen', String(Date.now()));
    } catch {
      /* storage cheio ou bloqueado */
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    // Mantém a aba ativa visível quando a barra de abas rola na horizontal.
    document.querySelector('.mobile-nav button.active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [tab]);

  return (
    <div className="app">
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <aside className="sidebar" role="navigation" aria-label="Navegação lateral">
        <div className="brand">
          <img className="brand-mark" src="./icon-192.png" alt="" width={42} height={42} />
          <div>
            <h1>PULSO d6</h1>
            <span>Companheiro de mesa</span>
          </div>
        </div>
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`nav-btn ${tab === t.key ? 'active' : ''}`}
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? 'page' : undefined}
          >
            <span className="ico">{t.ico}</span>
            <span className="lbl">{t.label}</span>
          </button>
        ))}
        <div className="sidebar-foot">
          Tudo fica salvo neste aparelho.
          <br />
          Funciona offline depois do primeiro acesso.
          <br />
          Use “Baixar o app” para instalar.
        </div>
      </aside>

      <main className="main" id="conteudo">
        <header className="mobile-head">
          <img src="./icon-192.png" alt="" width={30} height={30} />
          <div className="mobile-brand">
            <strong>PULSO d6</strong>
            <span>{TABS.find((t) => t.key === tab)?.label}</span>
          </div>
        </header>
        <InstallApp />
        <div className="row module-creator-bar" style={{ marginBottom: 12 }}>
          <button className="btn sm" onClick={() => setShowCustom(true)}>🧩 Criar módulo (homebrew)</button>
          {customModules.length > 0 && (
            <span className="tiny muted">
              {customModules.length} módulo(s) personalizado(s) salvo(s) neste aparelho
            </span>
          )}
        </div>
        {showCustom && (
          <Suspense fallback={<div className="empty">Carregando…</div>}>
          <CustomModules
            chars={customModules}
            setChars={setCustomModules}
            onDelete={(key) => {
              setParty((p) => {
                const modules = { ...(p.modules as Record<string, boolean> | undefined) };
                delete modules[key];
                return { ...p, modules: modules as typeof p.modules };
              });
              setChars((prev) =>
                prev.map((c) => {
                  const modules = { ...(c.modules as Record<string, boolean> | undefined) };
                  const moduleValues = { ...(c.moduleValues as Record<string, number> | undefined) };
                  delete modules[key];
                  delete moduleValues[key];
                  return {
                    ...c,
                    modules: modules as typeof c.modules,
                    moduleValues: moduleValues as typeof c.moduleValues,
                  };
                })
              );
            }}
            onClose={() => setShowCustom(false)}
          />
          </Suspense>
        )}
        {storageFull && (
          <div className="storage-warn" role="alert">
            <span>
              O armazenamento deste aparelho está cheio. As últimas mudanças podem não ter sido
              salvas. Exporte um backup na aba Mesa e libere espaço.
            </span>
            <button className="btn sm ghost" onClick={() => setStorageFull(false)}>
              Ok
            </button>
          </div>
        )}
        {corruptKeys.length > 0 && (
          <div className="storage-warn" role="alert">
            <span>
              Um dado salvo estava corrompido e não pôde ser lido (
              {corruptKeys.map((k) => STORAGE_LABELS[k] ?? k).join(', ')}). O app começou essa
              parte do padrão — para o estado da mesa, semeado das fichas — e guardou uma cópia do
              original neste aparelho (chave “.corrompido”) para resgate. Exporte um backup na aba
              Mesa quando puder.
            </span>
            <button
              className="btn sm ghost"
              onClick={() => {
                corruptSeen.clear();
                setCorruptKeys([]);
              }}
            >
              Ok
            </button>
          </div>
        )}
        <ErrorBoundary key={tab}>
        <Suspense fallback={<div className="empty">Carregando…</div>}>
        {tab === 'fichas' && (
          <Sheets
            chars={chars}
            setChars={setChars}
            entries={entries}
            party={party}
            setParty={setParty}
            onStartCombat={(c) => {
              setCombat(combatFromCharacter(c));
              setTab('combate');
            }}
          />
        )}
        {tab === 'combate' && (
          <CombatView
            combat={combat}
            setCombat={setCombat}
            chars={chars}
            setChars={setChars}
            entries={entries}
            narrator={narrator}
            setNarrator={setNarrator}
          />
        )}
        {tab === 'encontros' && (
          <Encounters
            encounters={encounters}
            setEncounters={setEncounters}
            chars={chars}
            entries={entries}
            onSendToCombat={(enc) => {
              setCombat(combatFromEncounter(enc));
              setTab('combate');
            }}
          />
        )}
        {tab === 'compendio' && <Compendium entries={entries} setEntries={setEntries} chars={chars} />}
        {tab === 'dados' && <Dice chars={chars} party={party} />}
        {tab === 'sessao' && (
          <Session
            chars={chars}
            setChars={setChars}
            party={party}
            setParty={setParty}
            narrator={narrator}
            setNarrator={setNarrator}
          />
        )}
        {tab === 'mesa' && <Mesa chars={chars} setChars={setChars} party={party} setParty={setParty} />}
        </Suspense>
        </ErrorBoundary>
      </main>

      <nav className="mobile-nav" aria-label="Navegação principal">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={tab === t.key ? 'active' : ''}
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? 'page' : undefined}
          >
            <span className="ico">{t.ico}</span>
            <span className="lbl">{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function combatFromCharacter(c: Character): Combat {
  // Pool de ataque pela melhor perícia de ataque da ficha (Luta ou Atirar).
  const poolLuta = skillPool(c, 'luta');
  const poolAtirar = skillPool(c, 'atirar');
  const melhor = poolAtirar > poolLuta ? { nome: 'Atirar', pool: poolAtirar } : { nome: 'Luta', pool: poolLuta };
  const conditions: string[] = [];
  if (c.estabilizado) conditions.push('Estabilizado');
  if (c.inconsciente) conditions.push('Inconsciente');
  if (c.morrendo) conditions.push('Morrendo');
  if (c.morto) conditions.push('Morto');
  if (c.doente) conditions.push('Doente');
  if (c.marca) conditions.push('Marca');
  if (c.fobia) conditions.push('Fobia Ativa');
  const morto = c.morto ?? false;
  return {
    id: `combat_${Date.now()}`,
    name: `Combate · ${c.setting || 'Genérico'}`,
    round: 1,
    turn: 0,
    log: [`${c.name} entrou no combate.`],
    combatants: [
      {
        id: `cb_${Date.now()}`,
        name: c.name,
        init: iniciativa(c),
        vit: c.vit,
        vitMax: vitMax(c),
        defesa: defesa(c),
        pool: Math.max(1, melhor.pool),
        ameaca: 0,
        reducao: Math.max(0, c.armorReducao ?? 0),
        conditions,
        isPC: !c.npc,
        characterId: c.id,
        info: `${c.npc ? 'NPC' : 'PC'} · Defesa ${defesa(c)} · ataque ${melhor.nome} ${melhor.pool}d${
          c.weapon ? ` · ${c.weapon} (dano ${c.weaponDano ?? 0})` : ''
        }`,
        zona: c.zona || 'Perto',
        acaoUsada: false,
        movimentoUsado: false,
        bonusDefesa: 0,
        bonusAtaque: 0,
        estabilizado: c.estabilizado ?? false,
        inconsciente: c.inconsciente ?? false,
        morrendo: c.morrendo ?? false,
        morto,
        acoesPorRodada: 1,
        acoesRestantes: morto ? 0 : 1,
      },
    ],
  };
}

function combatFromEncounter(enc: Encounter): Combat {
  const combatants: Combatant[] = enc.enemies.map((en, i) => {
    const tricks = en.tricks?.length ? en.tricks : en.trick ? [en.trick] : [];
    const acoesPorRodada = en.archetype === 'Lendário' ? 2 : 1;
    const partes = [
      en.archetype,
      en.subtype,
      `Pool ${en.pool}`,
      `Def ${en.defesa}`,
      `Ameaça ${en.ameaca}`,
    ];
    if (en.especialidade) partes.push(`Especialidade: ${en.especialidade}`);
    if (en.magias?.length) partes.push(`Magias: ${en.magias.join(', ')}`);
    if (tricks.length) partes.push(`Truques: ${tricks.join('; ')}`);
    if (en.weakness) partes.push(`Fraqueza: ${en.weakness}`);
    return {
      id: `cb_${Date.now()}_${i}`,
      name: en.name,
      // Iniciativa é Agi + Men; inimigo não tem atributos, então usa en.init se existir, senão o pool como aproximação.
      init: en.init ?? en.pool,
      vit: en.vit,
      vitMax: en.vitMax,
      defesa: en.defesa,
      pool: en.pool,
      ameaca: en.ameaca,
      reducao: Math.max(0, en.reducao ?? 0),
      conditions: [],
      conditionTimers: {},
      magias: en.magias ?? [],
      isPC: false,
      info: partes.filter(Boolean).join(' · '),
      zona: 'Perto',
      acaoUsada: false,
      movimentoUsado: false,
      bonusDefesa: 0,
      bonusAtaque: 0,
      estabilizado: false,
      inconsciente: false,
      morrendo: false,
      morto: false,
      enemyId: en.id,
      acoesPorRodada,
      acoesRestantes: acoesPorRodada,
    };
  });
  // Ordem de iniciativa: maior primeiro (§18.1).
  combatants.sort((a, b) => b.init - a.init);

  return {
    id: `combat_${Date.now()}`,
    name: enc.name,
    round: 1,
    turn: 0,
    log: [`Encontro "${enc.name}" iniciado. Ameaça total ${enc.threat}.`],
    combatants,
  };
}
