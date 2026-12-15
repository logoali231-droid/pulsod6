import { useEffect, useState } from 'react';
import type { Character, Combat, CompendiumEntry, Encounter } from './types';
import { usePersistentState } from './lib/store';
import { DEFAULT_ENTRIES, demoCharacter, migrateCharacter } from './data/compendium';
import Sheets from './views/Sheets';
import CombatView from './views/Combat';
import Encounters from './views/Encounters';
import Compendium from './views/Compendium';
import Dice from './views/Dice';
import Session from './views/Session';
import Mesa from './views/Mesa';
import InstallApp from './components/InstallApp';
import ErrorBoundary from './components/ErrorBoundary';
import { applyTheme } from './lib/theme';
import { defesa, iniciativa, vitMax } from './lib/rules';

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

export default function App() {
  const [tab, setTab] = useState<Tab>('fichas');
  const [chars, setChars] = usePersistentState<Character[]>(
    'pulso.characters.v1',
    [demoCharacter()],
    (list) => list.map(migrateCharacter)
  );
  const [combat, setCombat] = usePersistentState<Combat | null>('pulso.combat.v1', null);
  const [encounters, setEncounters] = usePersistentState<Encounter[]>('pulso.encounters.v1', []);
  const [entries, setEntries] = usePersistentState<CompendiumEntry[]>('pulso.compendium.v1', DEFAULT_ENTRIES);
  const [narrator, setNarrator] = usePersistentState<boolean>('pulso.narrator', false);
  const [storageFull, setStorageFull] = useState(false);

  useEffect(() => {
    function onFull() {
      setStorageFull(true);
    }
    window.addEventListener('pulso:storage-full', onFull);
    return () => window.removeEventListener('pulso:storage-full', onFull);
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
      <aside className="sidebar">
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

      <main className="main">
        <header className="mobile-head">
          <img src="./icon-192.png" alt="" width={30} height={30} />
          <div className="mobile-brand">
            <strong>PULSO d6</strong>
            <span>{TABS.find((t) => t.key === tab)?.label}</span>
          </div>
        </header>
        <InstallApp />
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
        <ErrorBoundary key={tab}>
        {tab === 'fichas' && (
          <Sheets
            chars={chars}
            setChars={setChars}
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
        {tab === 'compendio' && <Compendium entries={entries} setEntries={setEntries} />}
        {tab === 'dados' && <Dice chars={chars} />}
        {tab === 'sessao' && (
          <Session chars={chars} setChars={setChars} narrator={narrator} setNarrator={setNarrator} />
        )}
        {tab === 'mesa' && <Mesa chars={chars} setChars={setChars} />}
        </ErrorBoundary>
      </main>

      <nav className="mobile-nav">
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
        pool: Math.max(1, c.attrs.corpo + (c.skills.luta ?? 0)),
        ameaca: 0,
        reducao: c.armorReducao,
        conditions: [],
        isPC: !c.npc,
        characterId: c.id,
        info: c.npc ? `NPC · Defesa ${defesa(c)}` : `PC · Defesa ${defesa(c)}`,
      },
    ],
  };
}

function combatFromEncounter(enc: Encounter): Combat {
  const combatants = enc.enemies.map((en, i) => ({
    id: `cb_${Date.now()}_${i}`,
    name: en.name,
    // Iniciativa é Agi + Men; inimigo não tem atributos, então usa en.init se existir, senão o pool como aproximação.
    init: en.init ?? en.pool,
    vit: en.vit,
    vitMax: en.vitMax,
    defesa: en.defesa,
    pool: en.pool,
    ameaca: en.ameaca,
    reducao: 0,
    conditions: [] as string[],
    isPC: false,
    info: `${en.subtype} · Pool ${en.pool} · Def ${en.defesa} · Ameaça ${en.ameaca}`,
  }));

  return {
    id: `combat_${Date.now()}`,
    name: enc.name,
    round: 1,
    turn: 0,
    log: [`Encontro "${enc.name}" iniciado. Ameaça total ${enc.threat}.`],
    combatants,
  };
}

