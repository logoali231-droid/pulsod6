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
import { applyTheme } from './lib/theme';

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

  useEffect(() => {
    try {
      const raw = localStorage.getItem('pulso.theme');
      applyTheme(raw ? (JSON.parse(raw) as string) : 'Cyberpunk');
    } catch {
      applyTheme('Cyberpunk');
    }
    localStorage.setItem('pulso.lastSeen', String(Date.now()));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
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

