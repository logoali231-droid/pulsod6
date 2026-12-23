import { useMemo, useState } from 'react';
import type { Character, CompendiumEntry, Implante, PartyState } from '../types';
import { SKILLS, ATTRS, ATTR_NAMES, SETTINGS, cenarioDef } from '../data/rules';
import { IMPLANTES, newCharacter } from '../data/compendium';
import type { ImplanteDef } from '../data/compendium';
import { MODULES, activeModulesFor, isModuleOn, moduleChips, moduleValue } from '../data/modules';
import type { ModuleDef } from '../data/modules';
import type { ModuleKey } from '../data/modules';
import type { CustomModule } from '../types';
import { moduleBadge, useCustomModules } from '../lib/customModules';
import { MARKET, comprar, investir, riquezaEfetiva, vender } from '../data/market';
import type { MarketItem } from '../data/market';
import { clamp, rollPool, uid } from '../lib/dice';
import type { PoolResult } from '../lib/dice';
import { castSpell, type QuickCast } from '../lib/magic';
import GuidedCreate from '../components/GuidedCreate';
import ModulePanels from '../components/ModulePanels';
import { withDefaultClock } from '../lib/paineis';
import {
  SPECIALIZATION_MAX,
  TRAITS_CAP,
  VANTAGENS_CONHECIDAS,
  applyDamage,
  attrPointsSpent,
  attrXpCost,
  creationChecks,
  defesa,
  espacosTotal,
  espacosUsados,
  estadoCharacter,
  implantLimit,
  iniciativa,
  lacosLimite,
  penalidades,
  skillPointsSpent,
  skillPool,
  sobrecarga,
  somaPenalidades,
  temVantagem,
  vitMax,
  vontade,
} from '../lib/rules';

interface Props {
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
  entries: CompendiumEntry[];
  onStartCombat: (c: Character) => void;
  party: PartyState;
  setParty: React.Dispatch<React.SetStateAction<PartyState>>;
}

/** Módulos com painel completo (grupo ou personagem) dentro da ficha. */
const PANEL_MODULES: ModuleKey[] = [
  'base', 'dominio', 'veiculos', 'culinaria', 'investigacao', 'espionagem', 'fluxo',
  'negociacao', 'sobrevivencia', 'poderes', 'sangue',
];

const num = (v: string, min: number, max: number) => clamp(Math.floor(Number(v) || 0), min, max);

/** Catálogo único: vantagens nomeadas nos livros + vantagens homebrew do compêndio. */
function catalogoVantagens(entries: CompendiumEntry[]) {
  return [
    ...VANTAGENS_CONHECIDAS,
    ...entries
      .filter((e) => e.category === 'Vantagem')
      .map((e) => ({ nome: e.name, efeito: e.text })),
  ].filter((v, i, arr) => arr.findIndex((x) => x.nome.trim().toLowerCase() === v.nome.trim().toLowerCase()) === i);
}

export default function Sheets({ chars, setChars, entries, onStartCombat, party, setParty }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const selected = chars.find((c) => c.id === selectedId) ?? null;

  const filtered = useMemo(
    () => chars.filter((c) => `${c.name} ${c.concept} ${c.setting}`.toLowerCase().includes(query.toLowerCase())),
    [chars, query]
  );

  function addCharacter() {
    const c = newCharacter({ name: 'Novo personagem', vit: 9 });
    setChars((prev) => [...prev, c]);
    setSelectedId(c.id);
  }

  function duplicate(c: Character) {
    const copy: Character = {
      ...c,
      id: uid('pc'),
      name: `${c.name} (cópia)`,
      items: c.items.map((i) => ({ ...i, id: uid('item') })),
      lacos: c.lacos.map((l) => ({ ...l, id: uid('laco') })),
      implantes: (c.implantes ?? []).map((i) => ({ ...i, id: uid('imp') })),
    };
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
        entries={entries}
        party={party}
        setParty={setParty}
        onBack={() => setSelectedId(null)}
        onDuplicate={() => duplicate(selected)}
        onRemove={() => remove(selected.id)}
        onStartCombat={() => onStartCombat(selected)}
        onChange={(patch) => setChars((prev) => prev.map((c) => (c.id === selected.id ? { ...c, ...patch } : c)))}
      />
    );
  }

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Fichas de personagem</h2>
          <p>
            Ficha do Pulso d6 com editor livre: os orçamentos da criação aparecem como avisos, sem travar a mesa.
            NPCs e PCs ficam no mesmo lugar.
          </p>
        </div>
        <div className="row">
          <button className="btn" onClick={addCharacter}>Em branco</button>
          <button className="btn primary" onClick={() => setCreating(true)}>+ Nova ficha em 10 minutos</button>
        </div>
      </div>

      {creating && (
        <GuidedCreate
          entries={entries}
          onCreate={(c) => {
            setChars((prev) => [...prev, c]);
            setCreating(false);
            setSelectedId(c.id);
          }}
          onCancel={() => setCreating(false)}
        />
      )}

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
                  <span>Vit {c.vit}/{max}</span>
                  <span>{c.setting}</span>
                </div>
                <div className="row" style={{ marginTop: 10, gap: 5 }}>
                  {c.npc && <span className="tag">NPC</span>}
                  {c.inParty && !c.npc && <span className="tag">No grupo</span>}
                  <span className="chip">Def {defesa(c)}</span>
                  <span className="chip">{c.xp} XP</span>
                </div>
                <div className="row module-chips">
                  {moduleChips(c, party).length === 0 && <span className="tiny muted">Sem módulos ativos</span>}
                  {moduleChips(c, party).slice(0, 3).map((chip) => (
                    <span key={chip.key} className="chip module-chip">{chip.icon} {chip.text}</span>
                  ))}
                  {moduleChips(c, party).length > 3 && <span className="chip">+{moduleChips(c, party).length - 3}</span>}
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
  entries,
  party,
  setParty,
}: {
  char: Character;
  onChange: (patch: Partial<Character>) => void;
  onBack: () => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onStartCombat: () => void;
  entries: CompendiumEntry[];
  party: PartyState;
  setParty: React.Dispatch<React.SetStateAction<PartyState>>;
}) {
  const [danoBruto, setDanoBruto] = useState(3);
  const [cura, setCura] = useState(2);
  const [nota, setNota] = useState('');
  const [medRoll, setMedRoll] = useState<{ r: PoolResult; dif: number; tipo: string } | null>(null);
  const [tratamentoUsado, setTratamentoUsado] = useState(false);
  const [magiaRapidaId, setMagiaRapidaId] = useState('');
  const [magiaRapidaRes, setMagiaRapidaRes] = useState<{ nome: string; info: QuickCast['info']; cast: QuickCast } | null>(null);
  const [modulosAbertos, setModulosAbertos] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 640
  );
  const max = vitMax(char);
  const estado = estadoCharacter(char);
  const attrSpent = attrPointsSpent(char);
  const skillSpent = skillPointsSpent(char);
  const usados = espacosUsados(char);
  const total = espacosTotal(char);
  const sc = sobrecarga(char);
  const mochilas = char.items.filter((i) => /mochila/i.test(i.name)).length;
  const checks = creationChecks(char);
  const avisos = checks.filter((c) => !c.ok);
  const [custom] = useCustomModules();
  const modulosTodos: (ModuleDef | CustomModule)[] = [...MODULES, ...custom];
  const sobrevivenciaOn = party.modules?.sobrevivencia === true || isModuleOn(char, 'sobrevivencia');
  const lacosOn = party.modules?.lacos === true || isModuleOn(char, 'lacos');
  const sanidadeOn = party.modules?.sanidade === true || isModuleOn(char, 'sanidade');
  const poderesOn = party.modules?.poderes === true || isModuleOn(char, 'poderes');
  const attrMax = poderesOn ? 20 : 5;
  const skillMax = poderesOn ? 20 : 5;
  const modulosAtivos = activeModulesFor(char, party.modules, custom);
  const magiasCompendio = useMemo(() => entries.filter((e) => e.category === 'Magia'), [entries]);
  const magiaOn = party.modules?.magia === true || isModuleOn(char, 'magia');

  async function compartilharFicha() {
    const linhas = [
      `FICHA · ${char.name}`,
      char.concept ? `Conceito: ${char.concept}` : '',
      char.setting ? `Cenário: ${char.setting}` : '',
      `Vitalidade ${char.vit}/${max} · ${estado}`,
      `Atributos: Corpo ${char.attrs.corpo}, Agilidade ${char.attrs.agilidade}, Mente ${char.attrs.mente}, Presença ${char.attrs.presenca}`,
      `Defesa ${defesa(char)} · Iniciativa ${iniciativa(char)} · Vontade ${vontade(char)}`,
      char.weapon ? `Arma: ${char.weapon} (dano ${char.weaponDano ?? 0})` : '',
      char.armor ? `Armadura: ${char.armor} (redução ${char.armorReducao ?? 0})` : '',
      char.advantages.length ? `Vantagens: ${char.advantages.join('; ')}` : '',
      char.disadvantages.length ? `Desvantagens: ${char.disadvantages.join('; ')}` : '',
      (char.rituals ?? []).length ? `Rituais: ${char.rituals.join('; ')}` : '',
      char.notes ? `Anotações: ${char.notes}` : '',
    ].filter(Boolean);
    const texto = linhas.join('\n');
    const nav = navigator as Navigator & { share?: (data: { title?: string; text?: string }) => Promise<void> };
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: `Pulso d6 — ${char.name}`, text: texto });
        setNota('Ficha compartilhada.');
        return;
      } catch {
        /* usuário cancelou ou share falhou: tenta copiar */
      }
    }
    try {
      await navigator.clipboard.writeText(texto);
      setNota('Resumo da ficha copiado. Cole onde quiser. Para PDF, use “🖨️ PDF”.');
    } catch {
      setNota('Não deu para compartilhar nem copiar neste aparelho. Use “🖨️ PDF”.');
    }
  }

  function setAttr(key: keyof Character['attrs'], value: number) {
    const novo = clamp(value, 1, attrMax);
    const attrs = { ...char.attrs, [key]: novo };
    const patch: Partial<Character> = { attrs };
    if (key === 'corpo' && char.vitMaxOverride == null) {
      // Vit atual acompanha a máxima nova, sem passar dela (#152).
      const novoMax = 5 + novo * 2;
      patch.vit = clamp(char.vit + (novoMax - max), 0, novoMax);
      if (patch.vit !== char.vit + (novoMax - max)) setNota('Vitalidade ajustada ao novo máximo (Corpo mudou).');
    }
    onChange(patch);
  }

  function toggleModule(key: ModuleKey) {
    const next = !isModuleOn(char, key);
    onChange({
      modules: { ...char.modules, [key]: next },
      ...(next ? { paineis: { ...char.paineis, relogios: withDefaultClock(char, key) } } : {}),
    });
    if (next && (key === 'investigacao' || key === 'espionagem' || key === 'fluxo')) {
      // Relógio padrão nasce no estado do grupo (#134).
      const nomes: Partial<Record<ModuleKey, string>> = {
        investigacao: 'Mistério principal',
        espionagem: 'Alarme',
        fluxo: 'Tensão da jornada',
      };
      setParty((p) =>
        p.relogios.some((r) => r.module === key)
          ? p
          : { ...p, relogios: [...p.relogios, { id: uid('clk'), module: key, name: nomes[key] ?? 'Relógio', value: 0 }] }
      );
    }
  }

  const specs = char.specializations ?? [];

  function aplicarDano(bruto: number) {
    if (char.morto) {
      setNota('Morto é permanente na ficha: desmarque “Morto” só se a ficção reverter.');
      return;
    }
    const r = applyDamage(char.vit, max, clamp(bruto, 0, 99), char.armorReducao, char.morrendo);
    onChange({
      vit: r.vit,
      morrendo: r.morrendo,
      morto: r.morto,
      estabilizado: r.danoFinal > 0 && char.vit <= 0 ? false : char.estabilizado,
      inconsciente: r.vit <= 0 ? true : char.inconsciente,
    });
    setTratamentoUsado(false);
    setNota(
      r.morto
        ? `☠️ Morte instantânea (dano final ${r.danoFinal}). Morto gravado na ficha.`
        : `Dano final ${r.danoFinal} (bruto ${clamp(bruto, 0, 99)} − redução ${char.armorReducao}). ${r.nota}`
    );
  }

  function aplicarCura(qtd: number) {
    if (char.morto) {
      setNota('Cura não revive Morto.');
      return;
    }
    const v = clamp(qtd, 0, 99);
    const vit = clamp(char.vit + v, 0, max);
    onChange({ vit, morrendo: vit > 0 ? false : char.morrendo, inconsciente: vit > 0 ? false : char.inconsciente });
    setNota(`Cura ${v}: Vitalidade ${char.vit} → ${vit} (máx ${max}).`);
  }

  function medicina(tipo: 'socorros' | 'tratamento' | 'cirurgia') {
    const dif = tipo === 'socorros' ? 2 : tipo === 'tratamento' ? 3 : 4;
    const r = rollPool(skillPool(char, 'medicina') + somaPenalidades(char, { attr: 'mente' }));
    setMedRoll({ r, dif, tipo });
    if (r.successes < dif) return;
    const exc = r.successes - dif;
    if (tipo === 'socorros') {
      onChange({ estabilizado: true });
      setNota('Primeiros socorros: Estabilizado aplicado (para de rolar Vigor; continua Morrendo se estava).');
    } else if (tipo === 'tratamento') {
      setTratamentoUsado(true);
      aplicarCura(2 + exc);
    } else {
      aplicarCura(5 + exc);
    }
  }

  return (
    <>
      <div className="view-head">
        <div className="row" style={{ gap: 10 }}>
          <button className="btn ghost sm" onClick={onBack} aria-label="Voltar para a lista de fichas">← Fichas</button>
          <div>
            <h2 style={{ marginBottom: 0 }}>{char.name}</h2>
            <span className="tiny muted">
              {char.npc ? 'NPC · ' : ''}{estado} · Vit {char.vit}/{max}
            </span>
            <div className="row module-chips" style={{ marginTop: 6 }}>
              {moduleChips(char, party, custom).map((chip) => (
                <span key={chip.key} className="chip module-chip">{chip.icon} {chip.text}</span>
              ))}
            </div>
          </div>
        </div>
        <div className="row">
          <button
            className="btn sm"
            onClick={() => document.getElementById('progresso-xp')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            ⭐ XP / evolução
          </button>
          <button className="btn sm" onClick={onStartCombat}>⚔️ Combate</button>
          <button className="btn sm" onClick={() => window.print()}>🖨️ PDF</button>
          <button className="btn sm" onClick={() => void compartilharFicha()} title="Compartilhar o resumo da ficha">📤 Compartilhar</button>
          <button className="btn sm" onClick={onDuplicate}>Duplicar</button>
          <button className="btn danger sm" onClick={onRemove}>Apagar</button>
        </div>
      </div>

      {nota && <div className="hint-box" style={{ marginBottom: 14 }}>{nota}</div>}

      <div className="panel module-quick" id="modulos-cenario">
        <div className="row between module-quick-head" style={{ gap: 8 }}>
          <div className="grow">
            <h3 style={{ marginBottom: 2 }}>Módulos do cenário</h3>
            <span className="tiny muted">
              {modulosAtivos.length} de {modulosTodos.length} ativos · ligue aquí só nesta ficha, ou na aba Mesa para valer no grupo todo
            </span>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {modulosAtivos.length > 0 && (
              <button
                className="btn sm ghost"
                onClick={() => document.getElementById('paineis-modulos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              >
                Abrir painéis ↓
              </button>
            )}
            <button
              className="btn sm ghost quick-toggle"
              aria-expanded={modulosAbertos}
              aria-controls="module-quick-grid"
              onClick={() => setModulosAbertos((v) => !v)}
            >
              {modulosAbertos ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
        </div>
        {modulosAtivos.length > 0 && (
          <div className="row module-chips" style={{ marginTop: 8 }}>
            {moduleChips(char, party, custom).map((chip) => (
              <span key={chip.key} className="chip module-chip">{chip.icon} {chip.text}</span>
            ))}
          </div>
        )}
        {modulosAbertos && (
          <div className="module-quick-grid" id="module-quick-grid">
            {modulosTodos.map((m) => {
              const km = m.key as ModuleKey;
              const naFicha = isModuleOn(char, km);
              const naMesa = party.modules?.[km] === true;
              const on = naFicha || naMesa;
              return (
                <button
                  key={m.key}
                  type="button"
                  className={`quick-mod ${on ? 'on' : ''}`}
                  role="switch"
                  aria-checked={naFicha}
                  aria-label={`${naFicha ? 'Desligar' : 'Ligar'} módulo ${m.name} nesta ficha`}
                  title={`${m.name} — ${m.summary}`}
                  onClick={() => toggleModule(km)}
                >
                  <span className="module-n">{moduleBadge(m)}</span>
                  <span className="quick-mod-ico" aria-hidden="true">{m.icon}</span>
                  <span className="quick-mod-text">
                    <span className="quick-mod-name">{m.name.split(':')[0]}</span>
                    <span className={`quick-mod-sub ${on ? (naMesa && naFicha ? 'both' : naMesa ? 'mesa' : 'ficha') : ''}`}>
                      {naMesa && naFicha ? 'Mesa + ficha' : naMesa ? 'Na mesa' : naFicha ? 'Nesta ficha' : 'Desligado'}
                    </span>
                  </span>
                  <span className={`switch sm ${naFicha ? 'on' : ''}`} aria-hidden="true"><span className="knob" /></span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {magiaOn && magiasCompendio.length > 0 && (
        <div className="panel" id="conjuracao-rapida">
          <h3>Conjuração rápida</h3>
          <div className="tiny muted" style={{ marginBottom: 8 }}>
            Pilha Mente + Mística com as penalidades da ficha. Em combate, use a aba Combate para gastar ação, alcance e alvos.
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 190 }}
              value={magiaRapidaId || magiasCompendio[0].id}
              onChange={(ev) => {
                setMagiaRapidaId(ev.target.value);
                setMagiaRapidaRes(null);
              }}
              aria-label="Escolher magia para conjurar"
            >
              {magiasCompendio.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <button
              className="btn sm primary"
              onClick={() => {
                const e = magiasCompendio.find((m) => m.id === (magiaRapidaId || magiasCompendio[0].id)) ?? magiasCompendio[0];
                const cast = castSpell(char, e);
                setMagiaRapidaRes({ nome: e.name, info: cast.info, cast });
              }}
            >
              🎲 Conjurar
            </button>
          </div>
          {magiaRapidaRes && (
            <div className="hint-box" style={{ marginTop: 10 }} role="status">
              <div className="small">
                <strong>{magiaRapidaRes.nome}</strong> · Sucessos {magiaRapidaRes.info.cost} · {magiaRapidaRes.info.action}
              </div>
              <div className="small" style={{ marginTop: 4 }}>
                {char.name}: {magiaRapidaRes.cast.detalhe} = {magiaRapidaRes.cast.pool}d6: {magiaRapidaRes.cast.roll.faces.join(' ')} ={' '}
                <strong>{magiaRapidaRes.cast.roll.successes}</strong> sucesso(s) ·{' '}
                {magiaRapidaRes.cast.ok
                  ? `funcionou com ${magiaRapidaRes.cast.excedentes} excedente(s).`
                  : 'falhou.'}
              </div>
              {magiaRapidaRes.cast.roll.critFail && (
                <div className="small" style={{ color: 'var(--red)', marginTop: 4 }}>
                  Falha crítica de magia: Fadiga Mística — perca 1d3 de Vitalidade ou ganhe +1 Estresse.
                </div>
              )}
              {magiaRapidaRes.cast.ok && (
                <div className="small" style={{ marginTop: 4 }}>
                  {magiaRapidaRes.info.effect}
                  {magiaRapidaRes.info.damage > 0 && ` · Dano base ${magiaRapidaRes.info.damage} + ${magiaRapidaRes.cast.excedentes} excedente(s)`}
                  {magiaRapidaRes.info.heal > 0 && ` · Cura base ${magiaRapidaRes.info.heal} + ${magiaRapidaRes.cast.excedentes} excedente(s)`}
                  <br />
                  Alcance: {magiaRapidaRes.info.zone} · Duração: {magiaRapidaRes.info.duration}
                  {magiaRapidaRes.info.resist !== 'Nenhuma' && ` · Resistência: ${magiaRapidaRes.info.resist}`}
                  {magiaRapidaRes.info.area && ' · Área: alvos rolam Acrobacia Dif 2 para metade'}.
                  {magiaRapidaRes.info.heal > 0 && (
                    <div style={{ marginTop: 6 }}>
                      <button
                        className="btn sm"
                        onClick={() => aplicarCura(magiaRapidaRes.info.heal + magiaRapidaRes.cast.excedentes)}
                      >
                        ✚ Aplicar cura em {char.name} ({magiaRapidaRes.info.heal + magiaRapidaRes.cast.excedentes})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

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
                <select className="select" value={char.setting} onChange={(ev) => onChange({ setting: ev.target.value })}>
                  {SETTINGS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Área do Saber</span>
                <select className="select" value={char.saberArea ?? ''} onChange={(ev) => onChange({ saberArea: ev.target.value })}>
                  <option value="">—</option>
                  <option>Ciências</option>
                  <option>Humanas</option>
                  <option>Técnica</option>
                </select>
              </label>
            </div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button
                className="btn sm"
                disabled={!cenarioDef(char.setting)}
                onClick={() => {
                  const cen = cenarioDef(char.setting);
                  if (!cen) return;
                  setParty((p) => ({
                    ...p,
                    modules: { ...p.modules, ...Object.fromEntries(cen.modulos.map((k) => [k, true])) },
                  }));
                  const renomes = Object.entries(cen.renomear)
                    .map(([k, v]) => `${SKILLS.find((sk) => sk.key === k)?.name ?? k} → ${v}`)
                    .join(' · ');
                  setNota(
                    `Pacote ${cen.nome} aplicado na mesa: ${cen.modulos.join(', ')}.` +
                      (renomes ? ` Renomear: ${renomes}.` : '') +
                      (cen.regrasEspeciais.length ? ` ${cen.regrasEspeciais.join(' ')}` : '')
                  );
                }}
              >
                Aplicar pacote de módulos do cenário na mesa
              </button>
              <span className="tiny muted">
                {cenarioDef(char.setting)
                  ? `“Ligados” de ${char.setting}: ${cenarioDef(char.setting)!.modulos.join(', ')}`
                  : 'Cenário sem pacote no livro (Genérico).'}
              </span>
            </div>
            {!sobrevivenciaOn ? (
              <div className="grid g2" style={{ marginTop: 10 }}>
                <div className="field">
                  <span>Riqueza base{temVantagem(char, 'Recursos') ? ` (Recursos: efetiva ${riquezaEfetiva(char.wealth, char.advantages)})` : ''}</span>
                  <div className="seg">
                    {[0, 1, 2, 3, 4].map((w) => (
                      <button key={w} className={char.wealth === w ? 'active' : ''} onClick={() => onChange({ wealth: w })}>
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span>Riqueza Temporária (tesouro gastável)</span>
                  <div className="seg">
                    {[0, 1, 2, 3, 4].map((w) => (
                      <button key={w} className={(char.wealthTemp ?? 0) === w ? 'active' : ''} onClick={() => onChange({ wealthTemp: w })}>
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="tiny muted" style={{ marginTop: 10 }}>
                Sobrevivência ligada: Riqueza é ignorada — o recurso é o Estoque do grupo ({party.estoque}/4).
              </div>
            )}
            <div className="grid g2" style={{ marginTop: 6 }}>
              <label className="field">
                <span>Atitude (NPC)</span>
                <input
                  className="input"
                  placeholder="Ex: Hostil, Neutro, Aliado"
                  value={char.atitude ?? ''}
                  onChange={(ev) => onChange({ atitude: ev.target.value })}
                />
              </label>
              <label className="field">
                <span>Resistência Social (NPC)</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={20}
                  placeholder="Capanga 3 · Elite 5 · Chefe 8"
                  value={char.resistenciaSocial ?? ''}
                  onChange={(ev) =>
                    onChange({ resistenciaSocial: ev.target.value === '' ? null : num(ev.target.value, 0, 20) })
                  }
                />
              </label>
              <label className="field">
                <span>Zona</span>
                <select className="select" value={char.zona ?? ''} onChange={(ev) => onChange({ zona: ev.target.value })}>
                  <option value="">—</option>
                  <option>Colado</option>
                  <option>Perto</option>
                  <option>Longe</option>
                </select>
              </label>
              <label className="field">
                <span>Fobia</span>
                <input
                  className="input"
                  placeholder="Ex: escuridão, sangue"
                  value={char.fobia ?? ''}
                  onChange={(ev) => onChange({ fobia: ev.target.value })}
                />
              </label>
            </div>
            <div className="row small" style={{ flexWrap: 'wrap' }}>
              <label className="row" style={{ gap: 5 }}>
                <input type="checkbox" checked={char.npc} onChange={(ev) => onChange({ npc: ev.target.checked })} /> É NPC
              </label>
              <label className="row" style={{ gap: 5 }}>
                <input type="checkbox" checked={char.inParty} onChange={(ev) => onChange({ inParty: ev.target.checked })} /> Aparece na sessão
              </label>
              <label className="row" style={{ gap: 5 }}>
                <input type="checkbox" checked={!!char.morto} onChange={(ev) => onChange({ morto: ev.target.checked, morrendo: ev.target.checked ? false : char.morrendo })} /> Morto
              </label>
              <label className="row" style={{ gap: 5 }}>
                <input type="checkbox" checked={!!char.doente} onChange={(ev) => onChange({ doente: ev.target.checked })} /> Doente
              </label>
              <label className="row" style={{ gap: 5 }}>
                <input type="checkbox" checked={!!char.marca} onChange={(ev) => onChange({ marca: ev.target.checked })} /> Marca (−1 social)
              </label>
            </div>
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Orçamento da criação (avisos)</h3>
              <span className={`badge-count ${avisos.length ? 'over' : ''}`}>
                {avisos.length ? `${avisos.length} acima do orçamento` : 'dentro do orçamento'}
              </span>
            </div>
            <div className="tiny muted" style={{ margin: '6px 0 10px' }}>
              Editor livre: nada trava, mas o que passa dos tetos da criação (§12) fica sinalizado aqui.
            </div>
            <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              {checks.map((c) => (
                <li key={c.label} style={c.ok ? undefined : { color: 'var(--red)' }}>
                  {c.ok ? '✓' : '⚠️'} {c.label}: {c.detail}
                </li>
              ))}
              {char.disadvantages.length >= 3 && (
                <li style={{ color: 'var(--accent)' }}>
                  ⚠️ A 3ª desvantagem não rende vantagem extra (teto de 5) — o ponto que sobra não tem destino no livro.
                </li>
              )}
              {(char.lacos?.length ?? 0) > lacosLimite(char) && (
                <li style={{ color: 'var(--red)' }}>⚠️ Laços acima do limite (Presença + 1 = {lacosLimite(char)}).</li>
              )}
              {(char.implantes?.length ?? 0) > implantLimit(char) && (
                <li style={{ color: 'var(--red)' }}>⚠️ Implantes acima do limite ({implantLimit(char)}).</li>
              )}
            </ul>
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Atributos</h3>
              <span className="tiny muted">{attrSpent} pts de criação (8 no início; acima disso é aviso, não trava)</span>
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
              Custo cumulativo de criação: 2→3 = 1pt · 2→4 = 3pts · 2→5 = 6pts ·{' '}
              {poderesOn ? 'Poderes Sobre-humanos ligado: sem teto (vai até 20)' : 'teto humano 5'}
            </div>
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Perícias</h3>
              <span className="tiny muted">
                {skillSpent} pts de criação (10 no início, máx. 3 na criação){poderesOn ? ' · sem teto de perícia' : ''}
              </span>
            </div>
            <div className="grid g2" style={{ marginTop: 12, gap: '4px 18px' }}>
              {SKILLS.map((s) => {
                const lvl = char.skills[s.key] ?? 0;
                return (
                  <div key={s.key} className="row between" style={{ padding: '3px 0' }}>
                    <span className="small">
                      {s.name} <span className="tiny muted">({ATTR_NAMES[s.attr].slice(0, 3)})</span>
                      {s.key === 'saber' && char.saberArea && <span className="tiny muted"> · {char.saberArea}</span>}
                    </span>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="tiny muted">{skillPool(char, s.key)}d</span>
                      <div className="stepper">
                        <button onClick={() => onChange({ skills: { ...char.skills, [s.key]: clamp(lvl - 1, 0, skillMax) } })}>−</button>
                        <span className="val">{lvl}</span>
                        <button onClick={() => onChange({ skills: { ...char.skills, [s.key]: clamp(lvl + 1, 0, skillMax) } })}>+</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="row between" style={{ marginTop: 14, marginBottom: 6 }}>
              <div>
                <div className="tiny muted">Especializações · +1 dado quando aplicável · teto {SPECIALIZATION_MAX}, gratuita</div>
                <div className="tiny muted">Só vale com nome preenchido e perícia ≥ 1.</div>
              </div>
              <span className="badge-count">{specs.length} / {SPECIALIZATION_MAX}</span>
            </div>
            <ul className="list-reset">
              {specs.map((s) => {
                const valida = s.name.trim().length > 0 && (char.skills[s.skill] ?? 0) >= 1;
                return (
                  <li key={s.id}>
                    <input
                      className="input grow"
                      placeholder="Área de domínio (obrigatório)"
                      value={s.name}
                      onChange={(ev) =>
                        onChange({ specializations: specs.map((x) => (x.id === s.id ? { ...x, name: ev.target.value } : x)) })
                      }
                    />
                    <select
                      className="select"
                      style={{ width: 132 }}
                      value={s.skill}
                      onChange={(ev) =>
                        onChange({ specializations: specs.map((x) => (x.id === s.id ? { ...x, skill: ev.target.value } : x)) })
                      }
                    >
                      {SKILLS.map((sk) => (
                        <option key={sk.key} value={sk.key}>{sk.name} ({char.skills[sk.key] ?? 0})</option>
                      ))}
                    </select>
                    <span className={`pill ${valida ? 'Ileso' : 'Grave'}`}>{valida ? '+1 vale' : 'não vale'}</span>
                    <button className="btn sm ghost" onClick={() => onChange({ specializations: specs.filter((x) => x.id !== s.id) })}>✕</button>
                  </li>
                );
              })}
            </ul>
            <button
              className="btn sm"
              disabled={specs.length >= SPECIALIZATION_MAX}
              onClick={() => onChange({ specializations: [...specs, { id: uid('spec'), skill: 'luta', name: '' }] })}
            >
              + Especialização
            </button>
          </div>

          <VantagensPanel char={char} onChange={onChange} entries={entries} />
        </div>

        <div>
          <div className="panel">
            <h3>Derivados</h3>
            <div className="grid g2" style={{ gap: 8 }}>
              <div className="stat"><div className="k">Vitalidade máx</div><div className="v">{max}</div></div>
              <div className="stat">
                <div className="k">Defesa (2 + Agi÷2)</div>
                <div className="v">{defesa(char)}</div>
              </div>
              <div className="stat"><div className="k">Iniciativa</div><div className="v">{iniciativa(char)}</div></div>
              <div className="stat"><div className="k">Vontade</div><div className="v">{vontade(char)}</div></div>
              <div className="stat">
                <div className="k">Espaços</div>
                <div className="v">
                  {usados}/{total}
                  {sc.excesso > 0 && <small style={{ color: 'var(--red)' }}> sobrecarga {sc.penalidade}</small>}
                </div>
              </div>
              <div className="stat">
                <div className="k">Condição</div>
                <div className="v" style={{ fontSize: 15 }}>
                  {estado}
                  {char.estabilizado && <small> · estabilizado</small>}
                  {char.doente && <small> · doente</small>}
                </div>
              </div>
            </div>
            <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
              <label className="field" style={{ marginBottom: 0 }}>
                <span>Vit máxima manual (override)</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={60}
                  style={{ width: 100 }}
                  placeholder={String(5 + char.attrs.corpo * 2)}
                  value={char.vitMaxOverride ?? ''}
                  onChange={(ev) =>
                    onChange({ vitMaxOverride: ev.target.value === '' ? null : num(ev.target.value, 1, 60) })
                  }
                />
              </label>
              <span className="tiny muted">vazio = 5 + Corpo×2 · penalidades na pilha: {penalidades(char, { social: true }).map((p) => `${p.label} ${p.valor}`).join(' · ') || 'nenhuma'}</span>
            </div>
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Vitalidade e estados</h3>
              <span className={`pill ${estado}`}>{estado}</span>
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <div className="stepper">
                <button title="Dano 1 pela sequência (com redução)" onClick={() => aplicarDano(1)}>−</button>
                <span className="val" style={{ minWidth: 46 }}>{char.vit}</span>
                <button title="Cura 1 (clamp no máximo)" onClick={() => aplicarCura(1)}>+</button>
              </div>
              <span className="muted small">de {max} · ±1 passa pela regra, não fura</span>
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <input
                className="input"
                type="number"
                min={0}
                max={99}
                style={{ width: 78 }}
                value={danoBruto}
                onChange={(ev) => setDanoBruto(num(ev.target.value, 0, 99))}
              />
              <span className="tiny muted">dano bruto</span>
              <button className="btn sm" onClick={() => aplicarDano(danoBruto)}>Aplicar dano</button>
              <span className="tiny muted">− redução {char.armorReducao} · morte instantânea persiste</span>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <input
                className="input"
                type="number"
                min={0}
                max={99}
                style={{ width: 78 }}
                value={cura}
                onChange={(ev) => setCura(num(ev.target.value, 0, 99))}
              />
              <span className="tiny muted">cura (nunca negativa)</span>
              <button className="btn sm" onClick={() => aplicarCura(cura)}>Curar</button>
            </div>
            <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
              Medicina de {char.name} ({skillPool(char, 'medicina')}d6): primeiros socorros Dif 2 estabiliza ·
              tratamento Dif 3 cura 2+excedentes (1× por ferimento) · cirurgia Dif 4 cura 5+excedentes
            </div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button className="btn sm" onClick={() => medicina('socorros')}>Primeiros socorros</button>
              <button className="btn sm" disabled={tratamentoUsado} onClick={() => medicina('tratamento')}>
                Tratamento{tratamentoUsado ? ' (já usado neste ferimento)' : ''}
              </button>
              <button className="btn sm" onClick={() => medicina('cirurgia')}>Cirurgia</button>
            </div>
            {medRoll && (
              <div className="hint-box" style={{ marginTop: 8 }}>
                🎲 {medRoll.tipo}: {medRoll.r.faces.join(' · ')} — {medRoll.r.successes} sucesso(s) contra Dif {medRoll.dif}
                {medRoll.r.critFail ? ' · falha crítica' : medRoll.r.successes >= medRoll.dif ? ' · sucesso' : ' · falha'}
              </div>
            )}
            <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
              <label className="row small" style={{ gap: 5 }}>
                <input type="checkbox" checked={char.estabilizado} onChange={(ev) => onChange({ estabilizado: ev.target.checked })} /> Estabilizado
              </label>
              <label className="row small" style={{ gap: 5 }}>
                <input type="checkbox" checked={char.inconsciente} onChange={(ev) => onChange({ inconsciente: ev.target.checked })} /> Inconsciente
              </label>
              <label className="row small" style={{ gap: 5 }}>
                <input type="checkbox" checked={char.morrendo} onChange={(ev) => onChange({ morrendo: ev.target.checked })} /> Morrendo
              </label>
            </div>

            <div className="grid g2" style={{ marginTop: 14 }}>
              <div>
                <div className="tiny muted" style={{ marginBottom: 6 }}>Fadiga (0–3) · 1: −1 Corpo · 2: −1 tudo · 3: −2, sem correr</div>
                <div className="seg">
                  {[0, 1, 2, 3].map((n) => (
                    <button key={n} className={char.fadiga === n ? 'active' : ''} onClick={() => onChange({ fadiga: n })}>{n}</button>
                  ))}
                </div>
              </div>
              <div>
                <div className="tiny muted" style={{ marginBottom: 6 }}>Estresse (0–5)</div>
                <div className="seg">
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <button key={n} className={char.estresse === n ? 'active' : ''} onClick={() => onChange({ estresse: n })}>{n}</button>
                  ))}
                </div>
              </div>
            </div>
            {sanidadeOn && <EstressePanel char={char} onChange={onChange} setNota={setNota} />}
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
                  <input className="input" type="number" min={0} max={20} value={char.weaponDano} onChange={(ev) => onChange({ weaponDano: num(ev.target.value, 0, 20) })} />
                  <input className="input" type="number" min={0} max={10} value={char.weaponEspacos} onChange={(ev) => onChange({ weaponEspacos: num(ev.target.value, 0, 10) })} />
                </div>
              </label>
              <label className="field">
                <span>Armadura</span>
                <input className="input" value={char.armor} onChange={(ev) => onChange({ armor: ev.target.value })} />
              </label>
              <label className="field">
                <span>Redução / espaços</span>
                <div className="row">
                  <input className="input" type="number" min={0} max={10} value={char.armorReducao} onChange={(ev) => onChange({ armorReducao: num(ev.target.value, 0, 10) })} />
                  <input className="input" type="number" min={0} max={10} value={char.armorEspacos} onChange={(ev) => onChange({ armorEspacos: num(ev.target.value, 0, 10) })} />
                </div>
              </label>
            </div>

            <div className="tiny muted" style={{ margin: '4px 0 6px' }}>
              Outros itens · capacidade Corpo + 3{mochilas > 0 ? ` + ${mochilas * 2} da(s) mochila(s) (cada uma ocupa 1 e dá +2)` : ' · mochila ocupa 1 e dá +2'}
              {(char.implantes?.length ?? 0) > 0 && ' · implantes e elixires contam nos espaços'}
            </div>
            <ul className="list-reset">
              {char.items.map((it) => (
                <li key={it.id}>
                  <input
                    className="input grow"
                    value={it.name}
                    onChange={(ev) => onChange({ items: char.items.map((x) => (x.id === it.id ? { ...x, name: ev.target.value } : x)) })}
                  />
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={10}
                    style={{ width: 64 }}
                    value={it.spaces}
                    onChange={(ev) => onChange({ items: char.items.map((x) => (x.id === it.id ? { ...x, spaces: num(ev.target.value, 0, 10) } : x)) })}
                  />
                  <button className="btn sm ghost" onClick={() => onChange({ items: char.items.filter((x) => x.id !== it.id) })}>✕</button>
                </li>
              ))}
            </ul>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn sm" onClick={() => onChange({ items: [...char.items, { id: uid('item'), name: 'Novo item', spaces: 1 }] })}>+ Item</button>
              <button className="btn sm" onClick={() => onChange({ items: [...char.items, { id: uid('item'), name: 'Mochila', spaces: 1 }] })}>+ Mochila (+2 capacidade)</button>
            </div>
            {sc.excesso > 0 && (
              <div className="tiny" style={{ color: 'var(--red)', marginTop: 8 }}>
                Sobrecarga: {sc.excesso} espaço(s) além — {sc.penalidade} dado(s) em testes físicos
                {sc.excesso >= 2 ? ' e sem correr' : ''}.
              </div>
            )}
          </div>

          <MercadoPanel char={char} onChange={onChange} setNota={setNota} escondido={sobrevivenciaOn} />

        </div>
      </div>

      {modulosAtivos.length > 0 && (
        <div className="panel" id="paineis-modulos">
          <div className="row between" style={{ marginBottom: 4 }}>
            <h3 style={{ marginBottom: 0 }}>Painéis dos módulos ativos</h3>
            <button
              className="btn sm ghost"
              onClick={() => document.getElementById('modulos-cenario')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              ↑ Toggles
            </button>
          </div>
          <div className="tiny muted" style={{ marginBottom: 12 }}>
            Painéis de grupo (Base, Domínio, Veículo, pistas, relógios, Estoque, comida, contratos) leem o estado da mesa.
          </div>
          <div className="module-panels-grid">
            {modulosAtivos.map((m) => {
              const km = m.key as ModuleKey;
              const naFicha = isModuleOn(char, km);
              const naMesa = party.modules?.[km] === true;
              return (
                <div key={m.key} id={`mod-${m.key}`} className="module on">
                  <div className="module-head">
                    <div className="grow">
                      <div className="module-title">
                        <span className="module-n">{moduleBadge(m)}</span>
                        <span className="module-ico">{m.icon}</span>
                        <strong>{m.name}</strong>
                        <span className={`pill ${naMesa && naFicha ? 'Ileso' : 'Ferido'}`}>
                          {naMesa && naFicha ? 'Mesa + ficha' : naMesa ? 'Na mesa' : 'Na ficha'}
                        </span>
                      </div>
                      <div className="tiny muted">{m.summary}</div>
                    </div>
                  </div>
                  <div className="module-body">
                    <ModuleBody char={char} onChange={onChange} moduleKey={km} party={party} setParty={setParty} setNota={setNota} />
                    {!m.key.startsWith('custom:') && (
                      <ol className="module-rules">
                        {m.rules.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid g2">
        {lacosOn ? (
          <LacosPanel char={char} onChange={onChange} setNota={setNota} />
        ) : (
          <div className="panel">
            <h3>Laços</h3>
            <div className="tiny muted">
              Módulo de Laços desligado na mesa e nesta ficha — ligue um dos dois para usar vínculos e pontos.
              {char.lacos.length > 0 && ` (${char.lacos.length} Laço(s) guardado(s) na ficha.)`}
            </div>
          </div>
        )}

        <div className="panel">
          <h3>Campos personalizados</h3>
          <div className="tiny muted" style={{ marginBottom: 8 }}>
            Crie o campo que o seu sistema precisa. Ex: “Fome”, “Sorte”, “Dívida”.
          </div>
          <ul className="list-reset">
            {char.custom.map((f) => (
              <li key={f.id}>
                <input
                  className="input"
                  style={{ width: 130 }}
                  value={f.label}
                  onChange={(ev) => onChange({ custom: char.custom.map((x) => (x.id === f.id ? { ...x, label: ev.target.value } : x)) })}
                />
                <input
                  className="input grow"
                  value={f.value}
                  onChange={(ev) => onChange({ custom: char.custom.map((x) => (x.id === f.id ? { ...x, value: ev.target.value } : x)) })}
                />
                <button className="btn sm ghost" onClick={() => onChange({ custom: char.custom.filter((x) => x.id !== f.id) })}>✕</button>
              </li>
            ))}
          </ul>
          <button className="btn sm" onClick={() => onChange({ custom: [...char.custom, { id: uid('field'), label: 'Campo', value: '' }] })}>
            + Campo
          </button>
        </div>
      </div>

      <ProgressoPanel char={char} entries={entries} onChange={onChange} party={party} setParty={setParty} setNota={setNota} />
    </>
  );
}

/* ---------------- Vantagens / desvantagens ---------------- */

function VantagensPanel({
  char,
  onChange,
  entries,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  entries: CompendiumEntry[];
}) {
  const [livre, setLivre] = useState('');
  const [novaDis, setNovaDis] = useState('');
  const kinds = char.disadvantageKinds ?? {};
  const catalogo = catalogoVantagens(entries);

  function addVantagem(nome: string) {
    // Recursos soma +1 na Riqueza efetiva (riquezaEfetiva), sem mexer na base.
    onChange({ advantages: [...char.advantages, nome] });
  }

  return (
    <div className="panel">
      <h3>Vantagens e desvantagens</h3>
      <div className="tiny muted" style={{ marginBottom: 6 }}>
        Vantagens ({char.advantages.length} / {TRAITS_CAP} no teto) · catálogo dos livros + vantagens do compêndio + texto livre
      </div>
      <div className="row" style={{ gap: 5, marginBottom: 8, flexWrap: 'wrap' }}>
        {char.advantages.length === 0 && <span className="tiny muted">nenhuma</span>}
        {char.advantages.map((v, i) => (
          <span key={`${v}-${i}`} className="tag" title={catalogo.find((k) => k.nome === v)?.efeito ?? 'efeito da mesa'}>
            {v}
            <button
              className="btn sm ghost"
              style={{ padding: 0, border: 0, color: 'inherit' }}
              onClick={() => onChange({ advantages: char.advantages.filter((_, idx) => idx !== i) })}
            >
              ✕
            </button>
          </span>
        ))}
      </div>
      <div className="grid" style={{ gap: 6, marginBottom: 10 }}>
        {catalogo.map((v) => (
          <div key={v.nome} className="sub-row">
            <div>
              <div className="small">{v.nome}{temVantagem(char, v.nome) ? ' ✓' : ''}</div>
              <div className="tiny muted">{v.efeito}</div>
            </div>
            <button className="btn sm" onClick={() => addVantagem(v.nome)}>+ anotar</button>
          </div>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!livre.trim()) return;
          addVantagem(livre.trim());
          setLivre('');
        }}
      >
        <input className="input grow" placeholder="Vantagem livre (efeito da mesa)" value={livre} onChange={(ev) => setLivre(ev.target.value)} />
        <button className="btn sm" type="submit">+</button>
      </form>
      <div className="tiny muted" style={{ margin: '6px 0 14px' }}>
        “Anotar” é edição livre (criação/ficção); comprar com XP é na loja, respeitando o teto de {TRAITS_CAP}.
      </div>

      <div className="tiny muted" style={{ marginBottom: 6 }}>
        Desvantagens ({char.disadvantages.length} / 3 na criação) · tipo define o custo de remoção (trauma = 5 XP, demais = 3 XP)
      </div>
      <ul className="list-reset">
        {char.disadvantages.map((d, i) => (
          <li key={`${d}-${i}`}>
            <span className="grow small">{d}</span>
            <select
              className="select"
              style={{ width: 140 }}
              value={kinds[d] ?? 'criacao'}
              onChange={(ev) =>
                onChange({ disadvantageKinds: { ...kinds, [d]: ev.target.value as Character['disadvantageKinds'][string] } })
              }
            >
              <option value="criacao">Criação</option>
              <option value="adquirida">Adquirida</option>
              <option value="temporaria">Temporária</option>
              <option value="trauma">Trauma (5 XP)</option>
            </select>
            <button className="btn sm ghost" onClick={() => onChange({ disadvantages: char.disadvantages.filter((_, idx) => idx !== i) })}>✕</button>
          </li>
        ))}
      </ul>
      <form
        className="row"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!novaDis.trim()) return;
          onChange({ disadvantages: [...char.disadvantages, novaDis.trim()] });
          setNovaDis('');
        }}
      >
        <input className="input grow" placeholder="Ex: Dívida com a Helix" value={novaDis} onChange={(ev) => setNovaDis(ev.target.value)} />
        <button className="btn sm" type="submit">+</button>
      </form>
    </div>
  );
}

/* ---------------- Estresse (Sanidade) ---------------- */

const FAIXAS_ESTRESSE = [
  '0 · estável',
  '1 Abalado · −1 em testes sociais',
  '2 Nervoso · −1 em tudo (soma com o −1 social)',
  '3 Fobia Ativa · −1 em tudo; diante do gatilho, Vontade Dif 3 ou foge/paralisa',
  '4 À Beira do Abismo · −2 em tudo, alucinações leves',
  '5 Colapso · catatônico/pânico/desmaio por 1 cena',
];

function EstressePanel({
  char,
  onChange,
  setNota,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  setNota: (s: string) => void;
}) {
  const [horrorDif, setHorrorDif] = useState(2);
  const [roll, setRoll] = useState<PoolResult | null>(null);
  const [tratamentoDia, setTratamentoDia] = useState(false);
  const laço = char.lacos.find((l) => (l.points ?? l.value) > 0);

  return (
    <div style={{ marginTop: 12 }}>
      <div className="tiny muted" style={{ lineHeight: 1.6 }}>
        {FAIXAS_ESTRESSE[clamp(char.estresse, 0, 5)]}
        {char.estresse >= 3 && char.fobia && ` · fobia: ${char.fobia}`}
        {char.estresse >= 3 && !char.fobia && ' · anote a fobia no campo Fobia'}
      </div>
      <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
        <select className="select" style={{ width: 190 }} value={horrorDif} onChange={(ev) => setHorrorDif(Number(ev.target.value))}>
          <option value={1}>Horror Estranho · Dif 1</option>
          <option value={2}>Assustador · Dif 2</option>
          <option value={3}>Perturbador · Dif 3</option>
          <option value={4}>Insuportável · Dif 4</option>
          <option value={5}>Cósmico · Dif 5</option>
        </select>
        <button
          className="btn sm"
          onClick={() => {
            const r = rollPool(vontade(char) + somaPenalidades(char));
            setRoll(r);
            if (r.successes < horrorDif) {
              const ganho = r.critFail ? 2 : 1;
              onChange({ estresse: clamp(char.estresse + ganho, 0, 5) });
              setNota(`Teste de Vontade falhou: +${ganho} Estresse.`);
            }
          }}
        >
          Teste de Vontade ({vontade(char)}d6)
        </button>
      </div>
      {roll && (
        <div className="hint-box" style={{ marginTop: 8 }}>
          🎲 {roll.faces.join(' · ')} — {roll.successes} sucesso(s) contra Dif {horrorDif}
          {roll.critFail ? ' · falha crítica (+2 Estresse)' : roll.successes >= horrorDif ? ' · resistiu' : ' · falhou (+1 Estresse)'}
        </div>
      )}
      <div className="tiny muted" style={{ margin: '10px 0 6px' }}>Recuperação</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sm" disabled={char.estresse <= 0} onClick={() => onChange({ estresse: char.estresse - 1 })}>
          Descanso seguro 1 dia (−1)
        </button>
        <button
          className="btn sm"
          disabled={char.estresse <= 0 || tratamentoDia}
          onClick={() => {
            const pool = Math.max(skillPool(char, 'medicina'), skillPool(char, 'empatia'));
            const r = rollPool(pool + somaPenalidades(char));
            setRoll(r);
            setTratamentoDia(true);
            if (r.successes >= 3) {
              onChange({ estresse: clamp(char.estresse - 2, 0, 5) });
              setNota('Tratamento (Dif 3): −2 Estresse. Uma vez por dia.');
            } else {
              setNota('Tratamento falhou (Dif 3). Uma vez por dia.');
            }
          }}
        >
          Tratamento Dif 3 (−2){tratamentoDia ? ' · já hoje' : ''}
        </button>
        <button
          className="btn sm"
          disabled={char.estresse <= 0 || !laço}
          onClick={() =>
            laço &&
            onChange({
              estresse: char.estresse - 1,
              lacos: char.lacos.map((l) => (l.id === laço.id ? { ...l, points: (l.points ?? l.value) - 1 } : l)),
            })
          }
        >
          Conversa íntima: gastar 1 ponto de Laço (−1)
        </button>
        <button
          className="btn sm ghost"
          disabled={char.estresse < 5}
          onClick={() => {
            const nome = char.fobia ? `Fobia: ${char.fobia}` : 'Trauma permanente';
            onChange({
              disadvantages: [...char.disadvantages, nome],
              disadvantageKinds: { ...(char.disadvantageKinds ?? {}), [nome]: 'trauma' },
            });
            setNota('Trauma registrado como desvantagem (remove por 5 XP + justificativa forte). Regra: Estresse 5 + 3 sessões falhando na recuperação.');
          }}
        >
          Registrar trauma (Estresse 5 + 3 sessões)
        </button>
      </div>
    </div>
  );
}

/* ---------------- Mercado na ficha ---------------- */

function MercadoPanel({
  char,
  onChange,
  setNota,
  escondido,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  setNota: (s: string) => void;
  escondido: boolean;
}) {
  const [usadosPeriodo, setUsadosPeriodo] = useState<number[]>([]);
  const [venderIdx, setVenderIdx] = useState(0);
  const [venderAcesso, setVenderAcesso] = useState(3);
  const temp = char.wealthTemp ?? 0;
  const efetiva = riquezaEfetiva(char.wealth, char.advantages);
  if (escondido) return null;

  function tentarComprar(m: MarketItem, fonte: 'base' | 'temporaria') {
    const r = comprar(
      m,
      { wealth: char.wealth, wealthTemp: temp, advantages: char.advantages },
      { fonte, jaUsouUmaVez: m.acesso !== null && usadosPeriodo.includes(m.acesso) }
    );
    if (!r.ok) {
      setNota(r.mensagem);
      return;
    }
    if (r.precisaTeste) {
      const roll = rollPool(char.attrs.presenca + (char.skills.saber ?? 0) + somaPenalidades(char, { social: true }));
      if (roll.successes < 2) {
        setNota(`Teste Presença + Saber: ${roll.faces.join(' · ')} = ${roll.successes} sucesso(s) < Dif 2. Não conseguiu ${m.name}.`);
        return;
      }
      setNota(`Teste Presença + Saber: ${roll.faces.join(' · ')} = ${roll.successes} sucesso(s) ≥ Dif 2. ${r.mensagem}`);
    } else {
      setNota(r.mensagem);
    }
    if (r.degrau === 'automatico-uma-vez' && fonte === 'base' && m.acesso !== null)
      setUsadosPeriodo([...usadosPeriodo, m.acesso]);
    onChange({
      wealth: r.efeito.wealth,
      wealthTemp: r.efeito.wealthTemp,
      items: [...char.items, { id: uid('item'), name: m.name, spaces: m.spaces }],
    });
  }

  return (
    <div className="panel">
      <div className="row between">
        <h3 style={{ marginBottom: 0 }}>Mercado de {char.name}</h3>
        <span className="tiny muted">base {char.wealth} (efetiva {efetiva}) · temporária {temp}</span>
      </div>
      <div className="tiny muted" style={{ margin: '6px 0 10px' }}>
        Acesso ≤ Riqueza − 2 automático · Riqueza − 1/Riqueza automático 1× por Período (por degrau) ·
        Riqueza + 1 teste Presença + Saber Dif 2 · tesouro gasto consome o nível inteiro.
        Consumível sem Acesso no livro: o narrador define.
      </div>
      <div className="market">
        {MARKET.map((m) => (
          <div key={m.name} className="market-row">
            <div className="grow">
              <div className="small">{m.name}</div>
              <div className="tiny muted">
                {m.note} · {m.spaces} espaço(s) · {m.acesso !== null ? `Acesso ${m.acesso}` : 'sem Acesso no livro'}
              </div>
            </div>
            <button className="btn sm" disabled={m.acesso === null} onClick={() => tentarComprar(m, 'base')}>
              Comprar (base)
            </button>
            <button
              className="btn sm ghost"
              disabled={m.acesso === null || temp < 1}
              title="Gasta a Riqueza Temporária por inteiro"
              onClick={() => tentarComprar(m, 'temporaria')}
            >
              c/ temporária
            </button>
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
        <button className="btn sm ghost" disabled={!usadosPeriodo.length} onClick={() => setUsadosPeriodo([])}>
          Novo Período (libera o automático 1×)
        </button>
        <button
          className="btn sm"
          onClick={() => {
            const r = investir({ wealth: char.wealth, wealthTemp: temp, advantages: char.advantages });
            if (r.ok) onChange({ wealth: r.efeito.wealth, wealthTemp: r.efeito.wealthTemp });
            setNota(r.mensagem);
          }}
        >
          Investir tesouro (sobe a base)
        </button>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
        <span className="tiny muted">Vender/trocar</span>
        <select className="select" style={{ width: 170 }} value={venderIdx} onChange={(ev) => setVenderIdx(Number(ev.target.value))}>
          {char.items.length === 0 && <option value={0}>sem itens</option>}
          {char.items.map((it, i) => (
            <option key={it.id} value={i}>{it.name}</option>
          ))}
        </select>
        <select className="select" style={{ width: 110 }} value={venderAcesso} onChange={(ev) => setVenderAcesso(Number(ev.target.value))}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>Acesso {n}</option>
          ))}
        </select>
        <button
          className="btn sm"
          disabled={!char.items.length}
          onClick={() => {
            const it = char.items[venderIdx];
            if (!it) return;
            const r = vender(
              { name: it.name, acesso: venderAcesso, spaces: it.spaces, note: '', categoria: 'qualidade' },
              { wealth: char.wealth, wealthTemp: temp, advantages: char.advantages }
            );
            onChange({
              items: char.items.filter((_, i) => i !== venderIdx),
              wealth: r.efeito.wealth,
              wealthTemp: r.efeito.wealthTemp,
            });
            setNota(r.mensagem);
          }}
        >
          Vender
        </button>
      </div>
    </div>
  );
}

/* ---------------- Corpo dos módulos na ficha ---------------- */

function ModuleBody({
  char,
  onChange,
  moduleKey,
  party,
  setParty,
  setNota,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  moduleKey: ModuleKey;
  party: PartyState;
  setParty: React.Dispatch<React.SetStateAction<PartyState>>;
  setNota: (s: string) => void;
}) {
  if (PANEL_MODULES.includes(moduleKey) || (moduleKey as string).startsWith('custom:')) {
    return <ModulePanels char={char} moduleKey={moduleKey} onChange={onChange} party={party} setParty={setParty} />;
  }
  if (moduleKey === 'magia') {
    const mistica = moduleValue(char, 'magia');
    return (
      <div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="small">Mística {mistica} · pilha {char.attrs.mente + mistica}d6</span>
          <span className="tiny muted">sobe pela loja de XP (2 XP/nível) — não é stepper grátis · ritual novo 3 XP · Foco Arcano/Mente Afiada 3 XP</span>
        </div>
        <div className="row" style={{ gap: 5, marginTop: 8, flexWrap: 'wrap' }}>
          <span className="tiny muted">Rituais:</span>
          {(char.rituals ?? []).length === 0 && <span className="tiny muted">nenhum (compre na loja)</span>}
          {(char.rituals ?? []).map((r, i) => (
            <span key={`${r}-${i}`} className="tag">
              🔮 {r}
              <button
                style={{ background: 'none', border: 0, color: 'inherit', padding: 0 }}
                onClick={() => onChange({ rituals: (char.rituals ?? []).filter((_, idx) => idx !== i) })}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (moduleKey === 'cibernetica') {
    return <ImplantesPanel char={char} onChange={onChange} setNota={setNota} />;
  }
  if (moduleKey === 'lacos') {
    return <div className="tiny muted">Laços e pontos ficam no painel “Laços” abaixo (limite Presença + 1 = {lacosLimite(char)}).</div>;
  }
  if (moduleKey === 'sanidade') {
    return (
      <div className="tiny muted">
        Estresse {char.estresse}/5 — faixas, teste de Vontade e recuperação ficam em “Vitalidade e estados”.
      </div>
    );
  }
  return null;
}

function ImplantesPanel({
  char,
  onChange,
  setNota,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  setNota: (s: string) => void;
}) {
  const implantes = char.implantes ?? [];
  const limite = implantLimit(char);

  function instalar(t: ImplanteDef, pagarPresenca: boolean) {
    if (implantes.length >= limite) {
      setNota(`Limite de implantes atingido (${limite} = Corpo − 1 + Corpo Cibernético). Expanda o chassi por 4 XP na loja.`);
      return;
    }
    const novo: Implante = {
      id: uid('imp'),
      name: t.name,
      nivel: 1,
      espacos: pagarPresenca ? 0 : t.espacos,
      presenca: pagarPresenca ? 1 : t.presenca,
    };
    const lista = [...implantes, novo];
    onChange({
      implantes: lista,
      moduleValues: { ...char.moduleValues, cibernetica: lista.length },
      attrs: novo.presenca ? { ...char.attrs, presenca: clamp(char.attrs.presenca - 1, 1, 5) } : char.attrs,
    });
    setNota(
      `${t.name} instalado: ${novo.espacos ? `${novo.espacos} espaço(s)` : '−1 Presença'} (custo da tabela).`
    );
  }

  function remover(imp: Implante) {
    const lista = implantes.filter((i) => i.id !== imp.id);
    onChange({
      implantes: lista,
      moduleValues: { ...char.moduleValues, cibernetica: lista.length },
      attrs: imp.presenca ? { ...char.attrs, presenca: clamp(char.attrs.presenca + imp.presenca, 1, 5) } : char.attrs,
    });
  }

  return (
    <div>
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="tiny muted">Implantes instalados · limite Corpo − 1 + Corpo Cibernético</span>
        <span className={`badge-count ${implantes.length >= limite ? 'over' : ''}`}>{implantes.length} / {limite}</span>
      </div>
      <ul className="list-reset">
        {implantes.map((imp) => (
          <li key={imp.id}>
            <input
              className="input grow"
              value={imp.name}
              onChange={(ev) => onChange({ implantes: implantes.map((x) => (x.id === imp.id ? { ...x, name: ev.target.value } : x)) })}
            />
            <span className="tiny muted">
              Nv {imp.nivel} · {imp.espacos ? `${imp.espacos} esp.` : ''}{imp.presenca ? ' −1 Presença' : ''}
            </span>
            <button className="btn sm ghost" onClick={() => remover(imp)}>✕</button>
          </li>
        ))}
      </ul>
      <div className="grid" style={{ gap: 6, marginTop: 8 }}>
        {IMPLANTES.map((t) => (
          <div key={t.name} className="sub-row">
            <div>
              <div className="small">{t.name}</div>
              <div className="tiny muted">
                {t.efeito} · custo da tabela: {t.custoTexto}
              </div>
            </div>
            <div className="row" style={{ gap: 5 }}>
              {t.escolha ? (
                <>
                  <button className="btn sm" disabled={implantes.length >= limite} onClick={() => instalar(t, false)}>1 esp.</button>
                  <button className="btn sm" disabled={implantes.length >= limite} onClick={() => instalar(t, true)}>−1 Pre</button>
                </>
              ) : (
                <button className="btn sm" disabled={implantes.length >= limite} onClick={() => instalar(t, t.presenca > 0)}>
                  Instalar
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="tiny muted" style={{ marginTop: 6 }}>
        Upgrade para Nível 2 custa 3 XP (loja) · chassi +1 limite custa 4 XP, recomprável · estabilizador 5 XP devolve 1 Presença.
      </div>
    </div>
  );
}

/* ---------------- Laços ---------------- */

function LacosPanel({
  char,
  onChange,
  setNota,
}: {
  char: Character;
  onChange: (p: Partial<Character>) => void;
  setNota: (s: string) => void;
}) {
  const limite = lacosLimite(char);
  const [danoSacrificio, setDanoSacrificio] = useState(5);
  const [apareceu, setApareceu] = useState<string[]>([]);
  const [registro, setRegistro] = useState('');

  function gastar(id: string, efeito: string) {
    const l = char.lacos.find((x) => x.id === id);
    if (!l || (l.points ?? l.value) <= 0) return;
    onChange({ lacos: char.lacos.map((x) => (x.id === id ? { ...x, points: (x.points ?? x.value) - 1 } : x)) });
    setRegistro(`1 ponto do Laço com ${l.name} gasto: ${efeito}`);
  }

  return (
    <div className="panel">
      <div className="row between">
        <h3 style={{ marginBottom: 0 }}>Laços</h3>
        <span className={`badge-count ${char.lacos.length >= limite ? 'over' : ''}`}>
          {char.lacos.length} / {limite} (Presença + 1)
        </span>
      </div>
      <div className="tiny muted" style={{ margin: '6px 0 10px', lineHeight: 1.6 }}>
        Nível 0–3 sobe por eventos na ficção (não por sessão nem XP). Cada Laço tem pontos próprios, teto = nível;
        gastar não baixa o nível. Recupera 1 ponto por sessão ou descanso longo com o aliado.
      </div>
      <ul className="list-reset">
        {char.lacos.map((l) => {
          const pontos = l.points ?? l.value;
          return (
            <li key={l.id} style={{ flexWrap: 'wrap' }}>
              <input
                className="input grow"
                value={l.name}
                onChange={(ev) => onChange({ lacos: char.lacos.map((x) => (x.id === l.id ? { ...x, name: ev.target.value } : x)) })}
              />
              <span className="tiny muted">nível</span>
              <div className="stepper">
                <button
                  onClick={() =>
                    onChange({
                      lacos: char.lacos.map((x) =>
                        x.id === l.id ? { ...x, value: clamp(x.value - 1, 0, 3), points: clamp(pontos, 0, clamp(x.value - 1, 0, 3)) } : x
                      ),
                    })
                  }
                >
                  −
                </button>
                <span className="val">{l.value}</span>
                <button
                  onClick={() =>
                    onChange({ lacos: char.lacos.map((x) => (x.id === l.id ? { ...x, value: clamp(x.value + 1, 0, 3) } : x)) })
                  }
                >
                  +
                </button>
              </div>
              <span className="tiny muted">pontos {pontos}/{l.value}</span>
              <div className="stepper">
                <button onClick={() => onChange({ lacos: char.lacos.map((x) => (x.id === l.id ? { ...x, points: clamp(pontos - 1, 0, l.value) } : x)) })}>−</button>
                <span className="val">{pontos}</span>
                <button onClick={() => onChange({ lacos: char.lacos.map((x) => (x.id === l.id ? { ...x, points: clamp(pontos + 1, 0, l.value) } : x)) })}>+</button>
              </div>
              <button className="btn sm ghost" onClick={() => onChange({ lacos: char.lacos.filter((x) => x.id !== l.id) })}>✕</button>
              <div className="row" style={{ gap: 5, width: '100%', flexWrap: 'wrap' }}>
                <button
                  className="btn sm"
                  disabled={pontos <= 0}
                  onClick={() => gastar(l.id, 'Apoio — +1 dado ao aliado (pode declarar depois da rolagem, antes do resultado).')}
                >
                  Apoio +1 dado
                </button>
                <button
                  className="btn sm"
                  disabled={pontos <= 0 || l.value < 2}
                  title={l.value < 2 ? 'Exige Laço 2+' : undefined}
                  onClick={() => gastar(l.id, 'Presença Protetora — resiste a medo/intimidação sem rolar.')}
                >
                  Presença Protetora{l.value < 2 ? ' (exige Laço 2+)' : ''}
                </button>
                <button
                  className="btn sm"
                  disabled={pontos <= 0 || char.morto}
                  onClick={() => {
                    const metade = Math.ceil(clamp(danoSacrificio, 0, 99) / 2);
                    const r = applyDamage(char.vit, vitMax(char), metade, char.armorReducao, char.morrendo);
                    gastar(l.id, `Sacrifício — absorve metade de ${clamp(danoSacrificio, 0, 99)} = ${metade} (para cima); o aliado toma o resto.`);
                    onChange({ vit: r.vit, morrendo: r.morrendo, morto: char.morto || r.morto });
                  }}
                >
                  Sacrifício (metade de {clamp(danoSacrificio, 0, 99)})
                </button>
                {l.value >= 3 && (
                  <button
                    className="btn sm"
                    disabled={apareceu.includes(l.id)}
                    onClick={() => {
                      setApareceu([...apareceu, l.id]);
                      setRegistro(`${l.name} (Laço 3) aparece na cena sem justificativa — 1× por sessão.`);
                    }}
                  >
                    {apareceu.includes(l.id) ? 'Já apareceu nesta sessão' : 'Laço 3: aparecer na cena'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          className="btn sm"
          disabled={char.lacos.length >= limite}
          onClick={() => onChange({ lacos: [...char.lacos, { id: uid('laco'), name: 'Novo laço', value: 1, points: 1 }] })}
        >
          + Laço{char.lacos.length >= limite ? ' (limite atingido)' : ''}
        </button>
        <span className="tiny muted">dano do Sacrifício</span>
        <input
          className="input"
          type="number"
          min={0}
          max={99}
          style={{ width: 70 }}
          value={danoSacrificio}
          onChange={(ev) => setDanoSacrificio(num(ev.target.value, 0, 99))}
        />
        <span className="tiny muted">temporários (ficção)</span>
        <div className="stepper">
          <button onClick={() => onChange({ lacosTemp: clamp(char.lacosTemp - 1, 0, 10) })}>−</button>
          <span className="val">{char.lacosTemp}</span>
          <button onClick={() => onChange({ lacosTemp: clamp(char.lacosTemp + 1, 0, 10) })}>+</button>
        </div>
      </div>
      {registro && <div className="hint-box" style={{ marginTop: 10 }}>{registro}</div>}
      <div className="tiny muted" style={{ marginTop: 8 }}>
        Fim de sessão e descanso longo (aba Mesa) recuperam 1 ponto de cada Laço automaticamente.
      </div>
    </div>
  );
}

/* ---------------- Progresso: gatilhos + loja de XP ---------------- */

function ProgressoPanel({
  char,
  entries,
  onChange,
  party,
  setParty,
  setNota,
}: {
  char: Character;
  entries: CompendiumEntry[];
  onChange: (p: Partial<Character>) => void;
  party: PartyState;
  setParty: React.Dispatch<React.SetStateAction<PartyState>>;
  setNota: (s: string) => void;
}) {
  const [gatilhos, setGatilhos] = useState([false, false, false]);
  const [xpSkill, setXpSkill] = useState(SKILLS[0].key);
  const [xpAttr, setXpAttr] = useState<keyof Character['attrs']>('corpo');
  const [xpAdv, setXpAdv] = useState('');
  const [xpDis, setXpDis] = useState(0);
  const [xpRitual, setXpRitual] = useState('');
  const [xpPoder, setXpPoder] = useState('');
  const [xpImplante, setXpImplante] = useState('');
  const [dominioAtivo, setDominioAtivo] = useState<'agentes' | 'bens' | 'influencia' | 'recursos'>('agentes');

  const catalogo = catalogoVantagens(entries);
  const custoAtributo = attrXpCost(char.attrs[xpAttr]);
  const nivelPericia = char.skills[xpSkill] ?? 0;
  const tetoVantagens = char.advantages.length >= TRAITS_CAP;
  const disIdx = Math.min(xpDis, Math.max(0, char.disadvantages.length - 1));
  const disNome = char.disadvantages[disIdx];
  const disCusto = disNome && (char.disadvantageKinds ?? {})[disNome] === 'trauma' ? 5 : 3;
  const implanteAlvo = (char.implantes ?? []).find((i) => i.id === xpImplante) ?? (char.implantes ?? []).find((i) => i.nivel < 2);
  const efeitoAdv = catalogo.find((v) => v.nome.trim().toLowerCase() === xpAdv.trim().toLowerCase())?.efeito;

  function spend(cost: number, p: Partial<Character>): boolean {
    if (char.xp < cost) return false;
    onChange({ ...p, xp: char.xp - cost });
    return true;
  }
  function comprarVantagem(nome: string, cost: number, extra: Partial<Character> = {}) {
    const limpo = nome.trim();
    if (!limpo) return;
    if (limpo.toLowerCase() !== 'corpo cibernético' && temVantagem(char, limpo)) {
      setNota(`${limpo} já está na ficha. Só Corpo Cibernético é recompravel (Módulo 2).`);
      return;
    }
    if (tetoVantagens) {
      setNota(`Teto de ${TRAITS_CAP} vantagens atingido: a loja não fura o teto.`);
      return;
    }
    if (spend(cost, { ...extra, advantages: [...char.advantages, limpo] }))
      setNota(`${limpo} comprada por ${cost} XP.`);
  }

  function removerDesvantagem() {
    if (!disNome || char.xp < disCusto) return;
    const kinds = { ...(char.disadvantageKinds ?? {}) };
    if (!char.disadvantages.some((d, i) => i !== disIdx && d === disNome)) delete kinds[disNome];
    onChange({
      disadvantages: char.disadvantages.filter((_, i) => i !== disIdx),
      disadvantageKinds: kinds,
      xp: char.xp - disCusto,
    });
    setNota(`${disNome} removida por ${disCusto} XP (justificativa narrativa registrada nas notas).`);
  }

  const magiaOn = party.modules?.magia === true || isModuleOn(char, 'magia');
  const ciberOn = party.modules?.cibernetica === true || isModuleOn(char, 'cibernetica');
  const baseOn = party.modules?.base === true || isModuleOn(char, 'base');
  const dominioOn = party.modules?.dominio === true || isModuleOn(char, 'dominio');
  const poderesOn = party.modules?.poderes === true || isModuleOn(char, 'poderes');

  return (
    <>
      <div className="panel" id="progresso-xp">
        <div className="row between">
          <h3 style={{ marginBottom: 0 }}>Progresso e evolução</h3>
          <span className="badge-count">{char.xp} XP disponível</span>
        </div>
        <div className="tiny muted" style={{ margin: '4px 0 10px' }}>
          Sem “subir de nível” automático: você ganha até 3 XP por sessão e compra melhorias na loja abaixo.
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <label className="field" style={{ marginBottom: 0 }}>
            <span>XP disponível</span>
            <input
              className="input"
              type="number"
              min={0}
              max={999}
              style={{ width: 90 }}
              value={char.xp}
              onChange={(ev) => onChange({ xp: num(ev.target.value, 0, 999) })}
            />
          </label>
          <label className="field" style={{ marginBottom: 0 }}>
            <span>Sessões</span>
            <input
              className="input"
              type="number"
              min={0}
              max={999}
              style={{ width: 90 }}
              value={char.sessions}
              onChange={(ev) => onChange({ sessions: num(ev.target.value, 0, 999) })}
            />
          </label>
        </div>
        <div className="tiny muted" style={{ margin: '12px 0 6px' }}>
          XP da sessão por gatilhos (máx. 3/sessão) — aplicar soma o XP e conta a sessão
        </div>
        <div className="check-list">
          {['Compareceu a sessão inteira', 'Avançou o objetivo/trama', 'Boa interpretação ou usou uma Desvantagem'].map((label, i) => (
            <label key={label} className="row small" style={{ gap: 5 }}>
              <input
                type="checkbox"
                checked={gatilhos[i]}
                onChange={(ev) => setGatilhos(gatilhos.map((g, idx) => (idx === i ? ev.target.checked : g)))}
              />
              {label} (+1 XP)
            </label>
          ))}
        </div>
        <button
          className="btn sm primary"
          style={{ marginTop: 8 }}
          onClick={() => {
            const xp = gatilhos.filter(Boolean).length;
            onChange({ xp: char.xp + xp, sessions: char.sessions + 1 });
            setGatilhos([false, false, false]);
            setNota(`Sessão contada: +${xp} XP pelos gatilhos (máx. 3).`);
          }}
        >
          Aplicar XP da sessão
        </button>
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
          Tabela do livro: Perícia +1 2 XP (máx. 5) · Vantagem 3 XP (máx. {TRAITS_CAP}) · remover desvantagem 3 XP (trauma 5 XP) ·
          Atributo 2→3 6 XP · 3→4 8 XP · 4→5 12 XP (teto 5). Comprar desconta o XP e já aplica a mudança.
          {poderesOn && (
            <span style={{ color: 'var(--accent)' }}>
              {' '}Poderes Sobre-humanos ligado: atributos e perícias sem teto (atributo acima de 5: 16, 20, 24… XP).
            </span>
          )}
        </div>

        <div className="xp-row">
          <div className="grow">
            <strong>Perícia +1</strong>
            <div className="tiny muted">
              2 XP · nível atual {nivelPericia} {poderesOn ? '(sem teto)' : 'de 5'}
            </div>
          </div>
          <select className="select" style={{ width: 148 }} value={xpSkill} onChange={(ev) => setXpSkill(ev.target.value)}>
            {SKILLS.map((s) => (
              <option key={s.key} value={s.key}>{s.name} ({char.skills[s.key] ?? 0})</option>
            ))}
          </select>
          <button
            className="btn sm"
            disabled={char.xp < 2 || (!poderesOn && nivelPericia >= 5)}
            onClick={() => spend(2, { skills: { ...char.skills, [xpSkill]: nivelPericia + 1 } })}
          >
            2 XP
          </button>
        </div>

        <div className="xp-row">
          <div className="grow">
            <strong>Atributo +1</strong>
            <div className="tiny muted">
              {!(poderesOn && char.attrs[xpAttr] >= 20) ? custoAtributo : '—'} XP · {char.attrs[xpAttr]} → {char.attrs[xpAttr] + 1}
              {char.attrs[xpAttr] === 1 ? ' (1→2 = 4 XP)' : ''}
              {!poderesOn && char.attrs[xpAttr] >= 5 ? ' (teto humano 5)' : ''}
            </div>
          </div>
          <select className="select" style={{ width: 148 }} value={xpAttr} onChange={(ev) => setXpAttr(ev.target.value as keyof Character['attrs'])}>
            {ATTRS.map((a) => (
              <option key={a.key} value={a.key}>{a.name} ({char.attrs[a.key]})</option>
            ))}
          </select>
          <button
            className="btn sm"
            disabled={custoAtributo === 0 || char.xp < custoAtributo || (!poderesOn && char.attrs[xpAttr] >= 5) || char.attrs[xpAttr] >= 20}
            onClick={() => {
              const attrs = { ...char.attrs, [xpAttr]: char.attrs[xpAttr] + 1 };
              const patch: Partial<Character> = { attrs };
              if (xpAttr === 'corpo' && char.vitMaxOverride == null) {
                const novoMax = 5 + attrs.corpo * 2;
                patch.vit = clamp(char.vit + (novoMax - vitMax(char)), 0, novoMax);
              }
              spend(custoAtributo, patch);
            }}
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
            list="xp-adv-list"
            value={xpAdv}
            onChange={(ev) => setXpAdv(ev.target.value)}
          />
          <datalist id="xp-adv-list">
            {catalogo.map((v) => (
              <option key={v.nome} value={v.nome} />
            ))}
          </datalist>
          <button
            className="btn sm"
            disabled={char.xp < 3 || tetoVantagens || !xpAdv.trim()}
            onClick={() => {
              comprarVantagem(xpAdv.trim(), 3);
              setXpAdv('');
            }}
          >
            3 XP
          </button>
        </div>
        {efeitoAdv && (
          <div className="tiny muted" style={{ margin: '-6px 0 10px' }}>
            {xpAdv.trim()}: {efeitoAdv}
          </div>
        )}

        <div className="xp-row">
          <div className="grow">
            <strong>Remover desvantagem</strong>
            <div className="tiny muted">{disCusto} XP{disCusto === 5 ? ' (trauma)' : ''} · exige justificativa narrativa</div>
          </div>
          <select className="select" style={{ width: 148 }} value={disIdx} onChange={(ev) => setXpDis(Number(ev.target.value))}>
            {char.disadvantages.length === 0 && <option value={0}>nenhuma</option>}
            {char.disadvantages.map((d, i) => (
              <option key={`${d}-${i}`} value={i}>{d}</option>
            ))}
          </select>
          <button
            className="btn sm"
            disabled={char.xp < disCusto || !char.disadvantages.length}
            onClick={removerDesvantagem}
          >
            {disCusto} XP
          </button>
        </div>

        {(magiaOn || ciberOn || baseOn || dominioOn || poderesOn) && (
          <div className="tiny muted" style={{ margin: '14px 0 6px' }}>Módulos ligados (mesa ou ficha)</div>
        )}

        {magiaOn && (
          <>
            <div className="xp-row">
              <div className="grow">
                <strong>Mística +1</strong>
                <div className="tiny muted">2 XP · nível {moduleValue(char, 'magia')} de 5</div>
              </div>
              <button
                className="btn sm"
                disabled={char.xp < 2 || moduleValue(char, 'magia') >= 5}
                onClick={() => spend(2, { moduleValues: { ...char.moduleValues, magia: moduleValue(char, 'magia') + 1 } })}
              >
                2 XP
              </button>
            </div>
            <div className="xp-row">
              <div className="grow">
                <strong>Novo ritual</strong>
                <div className="tiny muted">3 XP · {(char.rituals ?? []).length} conhecido(s)</div>
              </div>
              <input className="input" style={{ width: 148 }} placeholder="Ex: Invisibilidade" value={xpRitual} onChange={(ev) => setXpRitual(ev.target.value)} />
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
            <div className="xp-row">
              <div className="grow">
                <strong>Foco Arcano</strong>
                <div className="tiny muted">3 XP · ignora o −2 do Grave ao conjurar</div>
              </div>
              <button className="btn sm" disabled={char.xp < 3 || tetoVantagens || temVantagem(char, 'Foco Arcano')} onClick={() => comprarVantagem('Foco Arcano', 3)}>
                {temVantagem(char, 'Foco Arcano') ? 'já tem' : '3 XP'}
              </button>
            </div>
            <div className="xp-row">
              <div className="grow">
                <strong>Mente Afiada</strong>
                <div className="tiny muted">3 XP · ignora o −2 do estado Grave</div>
              </div>
              <button className="btn sm" disabled={char.xp < 3 || tetoVantagens || temVantagem(char, 'Mente Afiada')} onClick={() => comprarVantagem('Mente Afiada', 3)}>
                {temVantagem(char, 'Mente Afiada') ? 'já tem' : '3 XP'}
              </button>
            </div>
          </>
        )}

        {ciberOn && (
          <>
            <div className="xp-row">
              <div className="grow">
                <strong>Expandir o chassi</strong>
                <div className="tiny muted">4 XP · “Corpo Cibernético” +1 limite (recomprável) · limite atual {implantLimit(char)}</div>
              </div>
              <button className="btn sm" disabled={char.xp < 4 || tetoVantagens} onClick={() => comprarVantagem('Corpo Cibernético', 4)}>
                4 XP
              </button>
            </div>
            <div className="xp-row">
              <div className="grow">
                <strong>Upgrade de implante</strong>
                <div className="tiny muted">3 XP · Nível 1 → 2 (ganha Truque/efeito maior)</div>
              </div>
              <select className="select" style={{ width: 148 }} value={implanteAlvo?.id ?? ''} onChange={(ev) => setXpImplante(ev.target.value)}>
                {(char.implantes ?? []).filter((i) => i.nivel < 2).length === 0 && <option value="">nenhum Nv 1</option>}
                {(char.implantes ?? []).filter((i) => i.nivel < 2).map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </select>
              <button
                className="btn sm"
                disabled={char.xp < 3 || !implanteAlvo}
                onClick={() =>
                  implanteAlvo &&
                  spend(3, {
                    implantes: (char.implantes ?? []).map((i) =>
                      i.id === implanteAlvo.id ? { ...i, nivel: 2, name: i.name.replace(/ Nv2$/, '') + ' Nv2' } : i
                    ),
                  })
                }
              >
                3 XP
              </button>
            </div>
            <div className="xp-row">
              <div className="grow">
                <strong>Estabilizador Psicológico</strong>
                <div className="tiny muted">5 XP · devolve 1 ponto de Presença perdido para implantes</div>
              </div>
              <button
                className="btn sm"
                disabled={char.xp < 5 || tetoVantagens || temVantagem(char, 'Estabilizador Psicológico')}
                onClick={() =>
                  comprarVantagem('Estabilizador Psicológico', 5, {
                    attrs: { ...char.attrs, presenca: clamp(char.attrs.presenca + 1, 1, 5) },
                  })
                }
              >
                {temVantagem(char, 'Estabilizador Psicológico') ? 'já tem' : '5 XP'}
              </button>
            </div>
          </>
        )}

        {poderesOn && (
          <>
            <div className="xp-row">
              <div className="grow">
                <strong>Foco +1</strong>
                <div className="tiny muted">2 XP · nível {moduleValue(char, 'poderes')} de 5 · mutação a cada 2 níveis</div>
              </div>
              <button
                className="btn sm"
                disabled={char.xp < 2 || moduleValue(char, 'poderes') >= 5}
                onClick={() => spend(2, { moduleValues: { ...char.moduleValues, poderes: moduleValue(char, 'poderes') + 1 } })}
              >
                2 XP
              </button>
            </div>
            <div className="xp-row">
              <div className="grow">
                <strong>Poder novo</strong>
                <div className="tiny muted">3 XP · {(char.poderes ?? []).length} conhecido(s)</div>
              </div>
              <input className="input" style={{ width: 148 }} placeholder="Ex: Voo" value={xpPoder} onChange={(ev) => setXpPoder(ev.target.value)} />
              <button
                className="btn sm"
                disabled={char.xp < 3 || !xpPoder.trim()}
                onClick={() => {
                  if (spend(3, { poderes: [...(char.poderes ?? []), xpPoder.trim()] })) setXpPoder('');
                }}
              >
                3 XP
              </button>
            </div>
          </>
        )}

        {baseOn && (
          <div className="xp-row">
            <div className="grow">
              <strong>Subir a Base do grupo</strong>
              <div className="tiny muted">3 XP do grupo · nível {party.base.nivel} de 3 (ou missão épica, no painel)</div>
            </div>
            <button
              className="btn sm"
              disabled={char.xp < 3 || party.base.nivel >= 3}
              onClick={() => {
                if (spend(3, {})) setParty((p) => ({ ...p, base: { ...p.base, nivel: clamp(p.base.nivel + 1, 0, 3) } }));
              }}
            >
              3 XP
            </button>
          </div>
        )}

        {dominioOn && (
          <div className="xp-row">
            <div className="grow">
              <strong>Subir o Poder do Domínio</strong>
              <div className="tiny muted">4 XP · Poder {party.dominio.poder} de 4 · concede +1 num Ativo</div>
            </div>
            <select
              className="select"
              style={{ width: 120 }}
              value={dominioAtivo}
              onChange={(ev) => setDominioAtivo(ev.target.value as typeof dominioAtivo)}
            >
              <option value="agentes">Agentes +1</option>
              <option value="bens">Bens +1</option>
              <option value="influencia">Influência +1</option>
              <option value="recursos">Recursos +1</option>
            </select>
            <button
              className="btn sm"
              disabled={char.xp < 4 || party.dominio.poder >= 4}
              onClick={() => {
                if (spend(4, {}))
                  setParty((p) => ({
                    ...p,
                    dominio: {
                      ...p.dominio,
                      poder: clamp(p.dominio.poder + 1, 0, 4),
                      ativos: { ...p.dominio.ativos, [dominioAtivo]: clamp(p.dominio.ativos[dominioAtivo] + 1, 0, 4) },
                    },
                  }));
              }}
            >
              4 XP
            </button>
          </div>
        )}

        <div className="tiny muted" style={{ marginTop: 14, lineHeight: 1.6 }}>
          Opcional do livro: <strong>XP por combate</strong> — Capanga 0 · Elite +1 · Chefe +2, 1× por antagonista por sessão.
          <br />
          Opcional: <strong>regra do treino</strong> — para subir Perícia ou Atributo, use a perícia na sessão ou narre o treino no descanso.
        </div>
      </div>
    </>
  );
}
