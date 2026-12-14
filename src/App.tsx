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
import InstallApp from './components/InstallApp';

export type Tab = 'fichas' | 'combate' | 'encontros' | 'compendio' | 'dados' | 'sessao';

const TABS: { key: Tab; label: string; ico: string }[] = [
  { key: 'fichas', label: 'Fichas', ico: '📜' },
  { key: 'combate', label: 'Combate', ico: '⚔️' },
  { key: 'encontros', label: 'Encontros', ico: '🗺️' },
  { key: 'compendio', label: 'Compêndio', ico: '📖' },
  { key: 'dados', label: 'Dados', ico: '🎲' },
  { key: 'sessao', label: 'Sessão', ico: '🛰️' },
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

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [tab]);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">d6</div>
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
          >
            <span className="ico">{t.ico}</span>
            {t.label}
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
        <InstallApp />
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
          <CombatView combat={combat} setCombat={setCombat} chars={chars} setChars={setChars} />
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
        {tab === 'sessao' && <Session chars={chars} setChars={setChars} />}
      </main>

      <nav className="mobile-nav">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={tab === t.key ? 'active' : ''}
            onClick={() => setTab(t.key)}
          >
            <span className="ico">{t.ico}</span>
            {t.label}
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
        init: c.attrs.agilidade + c.attrs.mente,
        vit: c.vit,
        vitMax: c.vitMaxOverride ?? 5 + c.attrs.corpo * 2,
        defesa: c.attrs.agilidade,
        pool: Math.max(1, c.attrs.corpo + (c.skills.luta ?? 0)),
        ameaca: 0,
        reducao: c.armorReducao,
        conditions: [],
        isPC: !c.npc,
        characterId: c.id,
        info: c.npc ? `NPC · Defesa ${c.attrs.agilidade}` : `PC · Defesa ${c.attrs.agilidade}`,
      },
    ],
  };
}

function combatFromEncounter(enc: Encounter): Combat {
  const combatants = enc.enemies.map((en, i) => ({
    id: `cb_${Date.now()}_${i}`,
    name: en.name,
    init: en.pool,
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

