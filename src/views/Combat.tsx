import { useState } from 'react';
import type { Character, Combat, Combatant, CompendiumEntry } from '../types';
import { SKILLS } from '../data/rules';
import {
  CONDITIONS, applyDamage, defesa, estado, iniciativa, penalidades, skillPoolWith,
  somaPenalidades, temVantagem, vitMax, vontade,
} from '../lib/rules';
import { clamp, rollPool, uid } from '../lib/dice';

/**
 * Combate com ataque ligado (auditoria #38, #40, #84–85, #124, #150–151):
 * pool contra Defesa, excedentes no dano, redução uma vez (maior fonte),
 * zonas, Defesa Ativa, ações táticas, 1 ação + 1 movimento, Caído/Morrendo
 * com teste do turno e sincronização vit/condições/morto com a ficha.
 * Combates salvos antigos são normalizados na leitura (campos novos com
 * default, condições legadas Morrendo/Morto viram campos).
 */

const ZONAS = ['Corpo a Corpo', 'Perto', 'Longe'];

/** Converte a duração da magia em rodadas de combate (0 = até remover). */
function duracaoEmRodadas(dur: string): number {
  if (dur === '1 turno') return 1;
  if (dur === '1 cena') return 5;
  return 0;
}

/** Desempate de iniciativa e dívida de ação não têm campo no tipo: vão no info. */
interface Tie { reflexos: boolean; agi: number; dado: number; divida: number }
function parseTie(info: string): Tie {
  const m = /\|tie:([01]),(\d+),(\d+),(\d+)\s*$/.exec(info ?? '');
  if (!m) return { reflexos: false, agi: 0, dado: 0, divida: 0 };
  return { reflexos: m[1] === '1', agi: Number(m[2]), dado: Number(m[3]), divida: Number(m[4]) };
}
function withTie(info: string, tie: Tie): string {
  const base = (info ?? '').replace(/\s*\|tie:[01],\d+,\d+,\d+\s*$/, '');
  return `${base} |tie:${tie.reflexos ? 1 : 0},${tie.agi},${tie.dado},${tie.divida}`;
}
function infoLimpa(info: string): string {
  return (info ?? '').replace(/\s*\|tie:[01],\d+,\d+,\d+\s*$/, '');
}

function normalizeCombatant(raw: Combatant): Combatant {
  const r = raw as Partial<Combatant> & Combatant;
  const legacy = r.conditions ?? [];
  const morrendo = r.morrendo ?? legacy.includes('Morrendo');
  const morto = r.morto ?? legacy.includes('Morto');
  const estabilizado = r.estabilizado ?? legacy.includes('Estabilizado');
  const inconsciente = r.inconsciente ?? legacy.includes('Inconsciente');
  const conditions = legacy.filter((c) => CONDITIONS.includes(c));
  if (estabilizado && !conditions.includes('Estabilizado')) conditions.push('Estabilizado');
  if (inconsciente && !conditions.includes('Inconsciente')) conditions.push('Inconsciente');
  const acoesPorRodada = clamp(Math.floor(r.acoesPorRodada ?? 1), 1, 4);
  const timersRaw = r.conditionTimers && typeof r.conditionTimers === 'object' ? r.conditionTimers : {};
  const conditionTimers: Record<string, number> = {};
  for (const [cond, left] of Object.entries(timersRaw)) {
    if (conditions.includes(cond) && typeof left === 'number' && Number.isFinite(left) && left > 0) {
      conditionTimers[cond] = Math.floor(left);
    }
  }
  return {
    ...r,
    name: r.name ?? 'Combatente',
    init: clamp(Math.floor(r.init ?? 0), -5, 20),
    vitMax: clamp(Math.floor(r.vitMax ?? r.vit ?? 5), 1, 60),
    vit: morto ? 0 : clamp(Math.floor(r.vit ?? 0), 0, clamp(Math.floor(r.vitMax ?? r.vit ?? 5), 1, 60)),
    defesa: clamp(Math.floor(r.defesa ?? 2), 0, 12),
    pool: clamp(Math.floor(r.pool ?? 3), 0, 16),
    ameaca: Math.max(0, r.ameaca ?? 0),
    reducao: clamp(Math.floor(r.reducao ?? 0), 0, 8),
    conditions,
    conditionTimers,
    magias: Array.isArray(r.magias) ? r.magias.filter((x): x is string => typeof x === 'string') : [],
    isPC: !!r.isPC,
    info: r.info ?? '',
    zona: ZONAS.includes(r.zona ?? '') ? (r.zona as string) : 'Perto',
    acaoUsada: !!r.acaoUsada,
    movimentoUsado: !!r.movimentoUsado,
    bonusDefesa: clamp(Math.floor(r.bonusDefesa ?? 0), -4, 6),
    bonusAtaque: clamp(Math.floor(r.bonusAtaque ?? 0), -4, 6),
    estabilizado,
    inconsciente,
    morrendo: morto ? false : morrendo,
    morto,
    acoesPorRodada,
    acoesRestantes: clamp(Math.floor(r.acoesRestantes ?? acoesPorRodada), 0, acoesPorRodada),
  };
}

function sortCombatants(list: Combatant[]): Combatant[] {
  return [...list].sort((a, b) => {
    if (b.init !== a.init) return b.init - a.init;
    const ta = parseTie(a.info);
    const tb = parseTie(b.info);
    if (ta.reflexos !== tb.reflexos) return ta.reflexos ? -1 : 1;
    if (tb.agi !== ta.agi) return tb.agi - ta.agi;
    const dado = (cb: Combatant, t: Tie) =>
      t.dado || 1 + (Array.from(cb.id).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 6);
    return dado(b, tb) - dado(a, ta);
  });
}

function normalizeCombat(c: Combat): Combat {
  const seenChar = new Set<string>();
  const seenEnemy = new Set<string>();
  const list = (c.combatants ?? []).map(normalizeCombatant).filter((cb) => {
    if (cb.characterId) {
      if (seenChar.has(cb.characterId)) return false;
      seenChar.add(cb.characterId);
    }
    if (cb.enemyId) {
      if (seenEnemy.has(cb.enemyId)) return false;
      seenEnemy.add(cb.enemyId);
    }
    return true;
  });
  const sorted = sortCombatants(list);
  return {
    ...c,
    round: Math.max(1, Math.floor(c.round ?? 1)),
    turn: clamp(Math.floor(c.turn ?? 0), 0, Math.max(0, sorted.length - 1)),
    combatants: sorted,
    log: c.log ?? [],
  };
}

function estadoCb(cb: Combatant) {
  return estado(cb.vit, cb.vitMax, cb.morrendo, cb.morto);
}

interface SpellInfo {
  cost: number;
  action: string;
  type: string;
  damage: number;
  heal: number;
  zone: string;
  duration: string;
  resist: string;
  area: boolean;
  effect: string;
}

/** Lê os campos estruturados de uma magia do compêndio (padrão ou homebrew). */
function spellInfo(e: CompendiumEntry): SpellInfo {
  const f = e.fields ?? {};
  const n = (k: string, d: number) =>
    typeof f[k] === 'number' && Number.isFinite(f[k] as number) ? (f[k] as number) : d;
  const s = (k: string, d: string) => (typeof f[k] === 'string' ? (f[k] as string) : d);
  const b = (k: string, d: boolean) => (typeof f[k] === 'boolean' ? (f[k] as boolean) : d);
  return {
    cost: clamp(Math.floor(n('sucessos', 1)), 1, 8),
    action: s('acaoMagia', 'Ação em combate'),
    type: s('magiaTipo', 'Outro'),
    damage: Math.max(0, Math.floor(n('magiaDano', 0))),
    heal: Math.max(0, Math.floor(n('magiaCura', 0))),
    zone: s('magiaZona', 'Perto'),
    duration: s('magiaDuracao', 'Imediato'),
    resist: s('magiaResistencia', 'Nenhuma'),
    area: b('areaMagia', false),
    effect: s('efeitoMagia', e.text),
  };
}

interface Props {
  combat: Combat | null;
  setCombat: React.Dispatch<React.SetStateAction<Combat | null>>;
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
  entries: CompendiumEntry[];
  narrator: boolean;
  setNarrator: (v: boolean) => void;
}

export default function CombatView({ combat, setCombat, chars, setChars, entries, narrator, setNarrator }: Props) {
  const [board, setBoard] = useState(false);
  const [name, setName] = useState('');
  const [init, setInit] = useState(2);
  const [vit, setVit] = useState(5);
  const [def, setDef] = useState(2);
  const [pool, setPool] = useState(3);
  const [reducao, setReducao] = useState(0);
  const [manualZona, setManualZona] = useState('Perto');
  const [manualAcoes, setManualAcoes] = useState(1);
  const [aviso, setAviso] = useState('');
  // Painel de ataque
  const [atkId, setAtkId] = useState('');
  const [alvoId, setAlvoId] = useState('');
  const [skillKey, setSkillKey] = useState('luta');
  const [armaDano, setArmaDano] = useState(3);
  const [zonaIdeal, setZonaIdeal] = useState('Corpo a Corpo');
  const [cobertura, setCobertura] = useState(0);
  const [reducaoExtra, setReducaoExtra] = useState(0);
  const [defesaAtiva, setDefesaAtiva] = useState<'nao' | 'oposta' | 'area'>('nao');
  const [defSkill, setDefSkill] = useState('acrobacia');
  const [difArea, setDifArea] = useState(3);
  const [ajudarAlvoId, setAjudarAlvoId] = useState('');
  const [moverZona, setMoverZona] = useState('Perto');
  // Painel de magia
  const [magiaId, setMagiaId] = useState('');
  const [magiaAtorId, setMagiaAtorId] = useState('');
  const [magiaAlvoId, setMagiaAlvoId] = useState('');
  const [magiaBusca, setMagiaBusca] = useState('');
  const [critPay, setCritPay] = useState<'vit' | 'estresse'>('vit');
  const [condDur, setCondDur] = useState(0);
  const [undoStack, setUndoStack] = useState<Combat[]>([]);

  const view = combat ? normalizeCombat(combat) : null;
  const num = (v: string, min: number, max: number) => clamp(Math.floor(Number(v) || 0), min, max);

  function syncList(list: Combatant[]) {
    setChars((prev) =>
      prev.map((c) => {
        const cb = list.find((x) => x.characterId === c.id);
        if (!cb) return c;
        return {
          ...c,
          vit: clamp(cb.vit, 0, cb.vitMax),
          morrendo: cb.morrendo,
          estabilizado: cb.estabilizado,
          inconsciente: cb.inconsciente,
          morto: cb.morto,
          zona: cb.zona,
          marca: cb.conditions.includes('Marca'),
          doente: cb.conditions.includes('Doente'),
        };
      })
    );
  }

  /** Grava lista normalizada/ordenada + log e sincroniza fichas ligadas. */
  function commit(list: Combatant[], logs: string[] = [], extra: Partial<Combat> = {}) {
    if (!view) return;
    setUndoStack((prev) => [...prev.slice(-11), view]);
    const sorted = sortCombatants(list.map(normalizeCombatant));
    setCombat({
      ...view,
      ...extra,
      combatants: sorted,
      turn: clamp(extra.turn ?? view.turn, 0, Math.max(0, sorted.length - 1)),
      log: [...view.log, ...logs],
    });
    syncList(sorted);
  }

  function patchCb(id: string, obj: Partial<Combatant>, logs: string[] = []) {
    if (!view) return;
    commit(view.combatants.map((x) => (x.id === id ? { ...x, ...obj } : x)), logs);
  }

  function charOf(cb: Combatant): Character | null {
    return cb.characterId ? chars.find((c) => c.id === cb.characterId) ?? null : null;
  }

  function defesaEfetiva(cb: Combatant, cob = 0): number {
    if (cb.morto || cb.vit <= 0) return 0; // Caído/Morrendo/Morto: Defesa 0
    const c = charOf(cb);
    const base = c ? 2 + Math.floor((c.attrs.agilidade ?? 2) / 2) : cb.defesa;
    return Math.max(0, base + cb.bonusDefesa + cob);
  }

  /** Pool de uma perícia: ficha (com penalidades) ou pool do inimigo. */
  function poolPericia(cb: Combatant, key: string): { pool: number; detalhe: string } {
    const c = charOf(cb);
    const sk = SKILLS.find((s) => s.key === key);
    if (c && sk) {
      const base = skillPoolWith(c, key, false);
      const pens = penalidades(c, { attr: sk.attr, social: sk.attr === 'presenca' });
      const soma = pens.reduce((a, p) => a + p.valor, 0);
      return {
        pool: base + soma,
        detalhe: `${sk.name} ${base}${pens.map((p) => ` · ${p.label} ${p.valor}`).join('')}`,
      };
    }
    return { pool: cb.pool, detalhe: `pool ${cb.pool}` };
  }

  /** Pilha de conjuração: Mente + Mística (ficha ligada) ou pool do inimigo. */
  function poolMagia(cb: Combatant): { pool: number; detalhe: string } {
    const c = charOf(cb);
    if (c) {
      const mistica = c.moduleValues?.magia ?? 0;
      const base = (c.attrs.mente ?? 1) + mistica;
      const pens = penalidades(c, { attr: 'mente' });
      const soma = pens.reduce((a, p) => a + p.valor, 0);
      return {
        pool: Math.max(1, base + soma),
        detalhe: `Mente ${c.attrs.mente ?? 1} + Mística ${mistica}${pens.map((p) => ` · ${p.label} ${p.valor}`).join('')}`,
      };
    }
    return { pool: cb.pool, detalhe: `pool ${cb.pool}` };
  }

  /** Resistência de vontade (ficha: Presença + Mente, com penalidades). */
  function poolVontade(cb: Combatant): { pool: number; detalhe: string } {
    const c = charOf(cb);
    if (c) {
      const base = vontade(c);
      const pens = penalidades(c, {});
      const soma = pens.reduce((a, p) => a + p.valor, 0);
      return {
        pool: Math.max(1, base + soma),
        detalhe: `Vontade ${base}${pens.map((p) => ` · ${p.label} ${p.valor}`).join('')}`,
      };
    }
    return { pool: cb.pool, detalhe: `pool ${cb.pool}` };
  }

  function createEmpty() {
    setUndoStack([]);
    setCombat({ id: uid('combat'), name: 'Novo combate', round: 1, turn: 0, combatants: [], log: [] });
  }

  function desfazer() {
    if (!view || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setCombat(prev);
    syncList(prev.combatants);
    setAviso('Última ação desfeita.');
  }

  function addCombatant(cb: Combatant) {
    if (!view) return;
    if (cb.characterId && view.combatants.some((x) => x.characterId === cb.characterId)) {
      setAviso(`${cb.name} já está neste combate — mesma ficha não entra 2×.`);
      return;
    }
    if (cb.enemyId && view.combatants.some((x) => x.enemyId === cb.enemyId)) {
      setAviso(`${cb.name} já está neste combate — mesmo inimigo não entra 2×.`);
      return;
    }
    setAviso('');
    commit([...view.combatants, cb], [`${cb.name} entrou (iniciativa ${cb.init}, zona ${cb.zona}).`]);
  }

  function baseCombatant(partial: Partial<Combatant> & Pick<Combatant, 'name' | 'init' | 'vit' | 'vitMax' | 'defesa' | 'pool'>): Combatant {
    const acoes = partial.acoesPorRodada ?? 1;
    return normalizeCombatant({
      id: uid('cb'), ameaca: 0, reducao: 0, conditions: [], isPC: false, info: '',
      zona: 'Perto', acaoUsada: false, movimentoUsado: false, bonusDefesa: 0, bonusAtaque: 0,
      estabilizado: false, inconsciente: false, morrendo: false, morto: false,
      acoesPorRodada: acoes, acoesRestantes: acoes, ...partial,
    } as Combatant);
  }

  function addManual() {
    if (!view || !name.trim()) return;
    const tie: Tie = { reflexos: false, agi: 0, dado: 1 + Math.floor(Math.random() * 6), divida: 0 };
    addCombatant(baseCombatant({
      name: name.trim(), init: clamp(init, -5, 20), vit: clamp(vit, 1, 60), vitMax: clamp(vit, 1, 60),
      defesa: clamp(def, 0, 12), pool: clamp(pool, 0, 16), reducao: clamp(reducao, 0, 8),
      zona: manualZona, acoesPorRodada: manualAcoes,
      info: withTie(`Pool ${pool} · Def ${def}${manualAcoes > 1 ? ' · age 2×/rodada' : ''}`, tie),
    }));
    setName('');
  }

  function importCharacter(c: Character) {
    const tie: Tie = {
      reflexos: temVantagem(c, 'Reflexos Rápidos'),
      agi: c.attrs.agilidade ?? 0,
      dado: 1 + Math.floor(Math.random() * 6),
      divida: 0,
    };
    const conditions: string[] = [];
    if (c.estabilizado) conditions.push('Estabilizado');
    if (c.inconsciente) conditions.push('Inconsciente');
    if (c.marca) conditions.push('Marca');
    if (c.doente) conditions.push('Doente');
    addCombatant(baseCombatant({
      name: c.name, init: iniciativa(c), vit: c.vit, vitMax: vitMax(c), defesa: defesa(c),
      pool: Math.max(1, c.attrs.corpo + (c.skills.luta ?? 0)), reducao: c.armorReducao ?? 0,
      conditions, isPC: !c.npc, characterId: c.id, zona: ZONAS.includes(c.zona) ? c.zona : 'Perto',
      estabilizado: !!c.estabilizado, inconsciente: !!c.inconsciente, morrendo: !!c.morrendo, morto: !!c.morto,
      info: withTie(`${c.npc ? 'NPC' : 'PC'} · Def ${defesa(c)} · ${c.weapon || 'sem arma'} (dano ${c.weaponDano ?? 0})`, tie),
    }));
  }

  /** Aplica dano bruto com redução (uma vez) e devolve combatente + log. */
  function danoEm(cb: Combatant, bruto: number, reducaoAplicada: number): { cb: Combatant; log: string } {
    const result = applyDamage(cb.vit, cb.vitMax, Math.max(0, bruto), Math.max(0, reducaoAplicada), cb.morrendo);
    const perdeEstab = result.danoFinal >= 1; // dano final 0 NÃO tira estabilização (#40)
    const estabilizado = perdeEstab ? false : cb.estabilizado;
    const conditions = cb.conditions.filter((x) => x !== 'Estabilizado' && x !== 'Inconsciente');
    if (estabilizado) conditions.push('Estabilizado');
    if (cb.inconsciente || result.vit === 0) conditions.push('Inconsciente');
    const updated: Combatant = {
      ...cb, vit: result.vit, morrendo: result.morto ? false : result.morrendo,
      morto: cb.morto || result.morto, estabilizado,
      inconsciente: cb.inconsciente || result.vit === 0, conditions,
    };
    const log = `${cb.name} sofre ${result.danoFinal} de dano final (bruto ${Math.max(0, bruto)} − redução ${Math.max(0, reducaoAplicada)}). Vit ${result.vit}/${cb.vitMax} · ${estadoCb(updated)}.${result.nota ? ` ${result.nota}.` : ''}${perdeEstab && cb.estabilizado ? ' Perdeu a estabilização.' : ''}${result.danoFinal === 0 && cb.estabilizado ? ' Dano 0: mantém estabilização.' : ''}${updated.morto ? ' MORTO.' : ''}`;
    return { cb: updated, log };
  }

  function applyDamagePrompt(cb: Combatant) {
    const raw = prompt(`Dano bruto em ${cb.name} (redução ${cb.reducao} aplicada uma vez):`, '3');
    if (raw === null) return;
    const bruto = clamp(Math.floor(Number(raw) || 0), 0, 60);
    const { cb: updated, log } = danoEm(cb, bruto, cb.reducao);
    patchCb(cb.id, updated, [log]);
  }

  function healPrompt(cb: Combatant) {
    if (cb.morto) { setAviso(`${cb.name} está Morto — cura não traz de volta. Desmarque Morto se o narrador decidir.`); return; }
    const raw = prompt(`Cura em ${cb.name}:`, '2');
    if (raw === null) return;
    const cura = clamp(Math.floor(Number(raw) || 0), 0, 60);
    const novaVit = clamp(cb.vit + cura, 0, cb.vitMax);
    patchCb(cb.id, { vit: novaVit, morrendo: novaVit > 0 ? false : cb.morrendo },
      [`${cb.name} recupera ${cura} de Vitalidade → ${novaVit}/${cb.vitMax}${novaVit > 0 && cb.morrendo ? ' (sai de Morrendo)' : ''}.`]);
  }

  function changeVit(cb: Combatant, delta: number) {
    if (cb.morto && delta > 0) { setAviso(`${cb.name} está Morto e persiste assim até o narrador desmarcar.`); return; }
    const next = clamp(cb.vit + delta, 0, cb.vitMax);
    patchCb(cb.id, { vit: next, morrendo: next > 0 ? false : cb.morrendo });
  }

  function toggleCondition(cb: Combatant, cond: string, add: boolean, rounds = 0) {
    const conditions = add
      ? Array.from(new Set([...cb.conditions, cond]))
      : cb.conditions.filter((x) => x !== cond);
    const conditionTimers = { ...(cb.conditionTimers ?? {}) };
    if (add && rounds > 0) conditionTimers[cond] = rounds;
    else delete conditionTimers[cond];
    patchCb(cb.id, {
      conditions,
      conditionTimers,
      estabilizado: conditions.includes('Estabilizado'),
      inconsciente: conditions.includes('Inconsciente'),
    });
  }

  /** Início do turno: renova ação/movimento, expira Defender Totalmente, cobra dívida. */
  function startTurn(list: Combatant[], idx: number, round: number): { list: Combatant[]; logs: string[] } {
    const cb = list[idx];
    if (!cb) return { list, logs: [] };
    const tie = parseTie(cb.info);
    const acoes = Math.max(0, cb.acoesPorRodada - tie.divida);
    const updated: Combatant = {
      ...cb, acoesRestantes: acoes, acaoUsada: acoes === 0, movimentoUsado: false,
      bonusDefesa: 0, info: withTie(cb.info, { ...tie, divida: 0 }),
    };
    const logs = [`Turno de ${cb.name} (rodada ${round}).`];
    if (tie.divida > 0) logs.push(`${cb.name} gastou a ação na Defesa Ativa: restam ${acoes} ação(ões) neste turno.`);
    const est = estadoCb(cb);
    if (est === 'Caído') logs.push(`${cb.name} está Caído (Defesa 0): rola Vontade Dif 2 no início do turno ou fica inconsciente.`);
    if (est === 'Morrendo' && !cb.estabilizado) logs.push(`${cb.name} está Morrendo: rola Vigor Dif 3 neste turno ou morre.`);
    if (est === 'Morrendo' && cb.estabilizado) logs.push(`${cb.name} está Morrendo mas estabilizado: não rola Vigor; estabilização expira após 1 dia sem cura.`);
    return { list: list.map((x, i) => (i === idx ? updated : x)), logs };
  }

  function nextTurn() {
    if (!view || !view.combatants.length) return;
    const list = view.combatants;
    let idx = view.turn;
    let round = view.round;
    for (let step = 0; step < list.length; step++) {
      idx += 1;
      if (idx >= list.length) { idx = 0; round += 1; }
      if (!list[idx].morto) break;
      if (step === list.length - 1) { setAviso('Todos mortos: ninguém tem turno.'); return; }
    }
    const logs: string[] = [];
    if (round !== view.round) logs.push(`— Rodada ${round} —`);
    let baseList = list;
    const condLogs: string[] = [];
    if (round !== view.round) {
      const delta = round - view.round;
      baseList = list.map((cb) => {
        const timers = { ...(cb.conditionTimers ?? {}) };
        let conditions = cb.conditions;
        for (const [cond, left] of Object.entries(timers)) {
          const restam = left - delta;
          if (restam <= 0) {
            delete timers[cond];
            conditions = conditions.filter((c) => c !== cond);
            condLogs.push(`${cb.name}: condição “${cond}” expirou (rodada ${round}).`);
          } else {
            timers[cond] = restam;
          }
        }
        return { ...cb, conditions, conditionTimers: timers, estabilizado: conditions.includes('Estabilizado'), inconsciente: conditions.includes('Inconsciente') };
      });
    }
    const started = startTurn(baseList, idx, round);
    commit(started.list, [...logs, ...condLogs, ...started.logs], { turn: idx, round });
  }

  function prevTurn() {
    if (!view || !view.combatants.length) return;
    const turn = view.turn === 0 ? view.combatants.length - 1 : view.turn - 1;
    const round = view.turn === 0 ? Math.max(1, view.round - 1) : view.round;
    commit(view.combatants, [`Voltou para o turno de ${view.combatants[turn].name}.`], { turn, round });
  }

  /** Teste do turno de Caído (Vontade Dif 2) / Morrendo (Vigor Dif 3). */
  function testeDoTurno(cb: Combatant) {
    if (!view) return;
    const est = estadoCb(cb);
    const c = charOf(cb);
    if (est === 'Caído') {
      const base = c ? vontade(c) + somaPenalidades(c, {}) : cb.pool;
      const r = rollPool(base);
      const ok = r.successes >= 2;
      const conditions = ok ? cb.conditions.filter((x) => x !== 'Inconsciente') : Array.from(new Set([...cb.conditions, 'Inconsciente']));
      patchCb(cb.id, { inconsciente: !ok, conditions },
        [`${cb.name} rola Vontade (${base}d6: ${r.faces.join(' ')}) = ${r.successes} contra Dif 2: ${ok ? 'permanece consciente, ainda Caído.' : 'fica inconsciente (continua Caído, sem estabilização).'}`]);
    } else if (est === 'Morrendo' && !cb.estabilizado) {
      const base = c ? skillPoolWith(c, 'vigor', false) + somaPenalidades(c, { attr: 'corpo' }) : cb.pool;
      const r = rollPool(base);
      const ok = r.successes >= 3;
      patchCb(cb.id, ok ? {} : { morto: true, morrendo: false, vit: 0 },
        [`${cb.name} rola Vigor (${base}d6: ${r.faces.join(' ')}) = ${r.successes} contra Dif 3: ${ok ? 'aguenta mais um turno.' : 'MORRE.'}`]);
    }
  }

  if (!view) {
    return (
      <>
        <div className="view-head">
          <div>
            <h2>Combate e iniciativa</h2>
            <p>
              Ataque ligado à Defesa, zonas, ações táticas e testes de Caído/Morrendo. Ordem:
              iniciativa (Agi + Men); empate por Reflexos Rápidos, depois Agilidade, depois 1d6.
            </p>
          </div>
          <button className="btn primary" onClick={createEmpty}>+ Novo combate</button>
        </div>
        <div className="empty">Nenhum combate ativo. Crie um combate vazio, puxe um encontro do gerador ou use “⚔️ Combate” dentro de uma ficha.</div>
      </>
    );
  }

  const list = view.combatants;
  const active = list[view.turn] ?? null;
  const activeId = active?.id;
  const totalThreat = list.reduce((sum, c) => sum + (c.ameaca || 0), 0);
  const atk = list.find((x) => x.id === atkId) ?? active;
  const alvo = list.find((x) => x.id === alvoId && x.id !== atk?.id) ?? list.find((x) => x.id !== atk?.id) ?? null;
  const magias = entries.filter((e) => e.category === 'Magia');
  const buscaMagia = magiaBusca.trim().toLowerCase();
  const magiasVisiveis = buscaMagia ? magias.filter((e) => e.name.toLowerCase().includes(buscaMagia)) : magias;
  const magia = magiasVisiveis.find((e) => e.id === magiaId) ?? magiasVisiveis[0] ?? magias.find((e) => e.id === magiaId) ?? null;
  const magiaInfo = magia ? spellInfo(magia) : null;
  const conjurador = list.find((x) => x.id === magiaAtorId) ?? active ?? atk;
  const magiaAlvo = list.find((x) => x.id === magiaAlvoId) ?? alvo ?? conjurador;
  const magiaPoolInfo = conjurador ? poolMagia(conjurador) : { pool: 0, detalhe: '' };
  const magiaAlcance = (() => {
    if (!magia || !magiaInfo || !conjurador || !magiaAlvo) return { ok: true, motivo: '' };
    const z = magiaInfo.zone;
    const dist = Math.abs(ZONAS.indexOf(conjurador.zona) - ZONAS.indexOf(magiaAlvo.zona));
    if (z === 'Pessoal' && magiaAlvo.id !== conjurador.id)
      return { ok: false, motivo: `${magia.name} é Pessoal: escolha o próprio conjurador como alvo.` };
    if (z === 'Corpo a Corpo' && dist > 0)
      return { ok: false, motivo: `${magia.name} é Corpo a Corpo: ${magiaAlvo.name} está a ${dist} zona(s) de ${conjurador.name}.` };
    if (z === 'Perto' && dist > 1)
      return { ok: false, motivo: `${magia.name} alcança Perto: ${magiaAlvo.name} está a ${dist} zona(s) de ${conjurador.name}.` };
    return { ok: true, motivo: '' };
  })();

  const zonaDist = atk && alvo ? Math.abs(ZONAS.indexOf(atk.zona) - ZONAS.indexOf(alvo.zona)) : 0;
  const zonaPen = -Math.abs(zonaDist - ZONAS.indexOf(zonaIdeal));
  const atkPoolInfo = atk ? poolPericia(atk, skillKey) : { pool: 0, detalhe: '' };
  const atkPoolFinal = atk ? atkPoolInfo.pool + atk.bonusAtaque + zonaPen : 0;
  const defesaAlvo = alvo ? defesaEfetiva(alvo, cobertura) : 0;
  const reducaoAplicada = alvo ? Math.max(alvo.reducao, clamp(reducaoExtra, 0, 8)) : 0;

  function gastarAcao(cb: Combatant): Combatant | null {
    if (cb.morto || cb.vit <= 0) { setAviso(`${cb.name} está ${estadoCb(cb)} e não age.`); return null; }
    if (cb.acoesRestantes <= 0) { setAviso(`${cb.name} já gastou a(s) ação(ões) deste turno (1 ação + 1 movimento; Lendário tem 2 ações).`); return null; }
    const restantes = cb.acoesRestantes - 1;
    return { ...cb, acoesRestantes: restantes, acaoUsada: restantes <= 0 };
  }

  function executarAtaque() {
    if (!atk || !alvo) return;
    const atkApos = gastarAcao(atk);
    if (!atkApos) return;
    setAviso('');
    const r = rollPool(atkPoolFinal);
    const logs: string[] = [];
    let acerta = false;
    let excedentes = 0;
    let alvoAtual = alvo;
    let metade = false;
    const municao = skillKey === 'atirar' && r.rolledSuccesses === 0 && r.ones >= 1;

    if (defesaAtiva === 'oposta') {
      const defInfo = poolPericia(alvo, defSkill);
      const rd = rollPool(defInfo.pool);
      acerta = r.successes > rd.successes;
      excedentes = Math.max(0, r.successes - rd.successes);
      const tie = parseTie(alvo.info);
      alvoAtual = { ...alvo, info: withTie(alvo.info, { ...tie, divida: tie.divida + 1 }) };
      logs.push(`${atk.name} ataca ${alvo.name} (${atkPoolInfo.detalhe}${atk.bonusAtaque ? ` · bônus ${atk.bonusAtaque}` : ''}${zonaPen ? ` · zona ${zonaPen}` : ''} = ${atkPoolFinal}d6: ${r.faces.join(' ')}) = ${r.successes}. Defesa Ativa de ${alvo.name} (${defInfo.detalhe} = ${defInfo.pool}d6: ${rd.faces.join(' ')}) = ${rd.successes} — empate é do defensor; gasta a ação do próximo turno. ${acerta ? `Acerta com ${excedentes} excedente(s).` : 'Erra.'}`);
    } else if (defesaAtiva === 'area') {
      acerta = r.successes >= difArea;
      excedentes = Math.max(0, r.successes - difArea);
      if (acerta) {
        const defInfo = poolPericia(alvo, 'acrobacia');
        const rd = rollPool(defInfo.pool);
        metade = rd.successes >= 2;
        logs.push(`${atk.name} atinge a zona de ${alvo.name} (${atkPoolFinal}d6: ${r.faces.join(' ')}) = ${r.successes} contra Dif ${difArea}: ${excedentes} excedente(s). ${alvo.name} gasta a ação em Defesa Ativa de área (Acrobacia ${defInfo.pool}d6: ${rd.faces.join(' ')}) = ${rd.successes} contra Dif 2: ${metade ? 'metade do dano (arredondado para baixo).' : 'dano cheio.'}`);
        const tie = parseTie(alvo.info);
        alvoAtual = { ...alvo, info: withTie(alvo.info, { ...tie, divida: tie.divida + 1 }) };
      } else {
        logs.push(`${atk.name} tenta atingir a zona de ${alvo.name} (${atkPoolFinal}d6: ${r.faces.join(' ')}) = ${r.successes} contra Dif ${difArea}: falha.`);
      }
    } else {
      acerta = r.successes >= defesaAlvo;
      excedentes = Math.max(0, r.successes - defesaAlvo);
      logs.push(`${atk.name} ataca ${alvo.name} (${atkPoolInfo.detalhe}${atk.bonusAtaque ? ` · bônus ${atk.bonusAtaque}` : ''}${zonaPen ? ` · fora da zona ideal ${zonaPen}` : ''} = ${atkPoolFinal}d6: ${r.faces.join(' ')}${r.minimo ? ' · Regra do Mínimo' : ''}${r.autoSuccesses ? ` · +${r.autoSuccesses} automático(s)` : ''}) = ${r.successes} contra Defesa ${defesaAlvo}${cobertura ? ` (cobertura +${cobertura})` : ''}${alvo.bonusDefesa ? ` (bônus +${alvo.bonusDefesa})` : ''}: ${acerta ? `acerta com ${excedentes} excedente(s).` : 'erra.'}`);
    }
    if (r.critFail) logs.push(`Falha crítica de ${atk.name}: complicação séria (arma cai, turno perdido…).`);
    if (municao) logs.push(`${atk.name} ficou sem munição (zero sucessos + um 1 à distância): recarregar custa 1 de Estoque.`);

    let alvoFinal = alvoAtual;
    if (acerta) {
      const brutoCheio = clamp(armaDano, 0, 10) + excedentes;
      const bruto = metade ? Math.floor(brutoCheio / 2) : brutoCheio;
      const { cb: machucado, log } = danoEm(alvoAtual, bruto, reducaoAplicada);
      alvoFinal = machucado;
      logs.push(`Dano: arma ${clamp(armaDano, 0, 10)} + ${excedentes} excedente(s) = ${brutoCheio}${metade ? ` → metade ${bruto}` : ''}; redução aplicada uma vez (maior fonte: ${reducaoAplicada}). ${log}`);
    }
    const atkFinal: Combatant = { ...atkApos, bonusAtaque: 0 };
    commit(list.map((x) => (x.id === atk.id ? atkFinal : x.id === alvo.id ? alvoFinal : x)), logs);
  }

  function executarMagia() {
    if (!conjurador || !magia || !magiaInfo || !magiaAlvo) return;
    if (magiaInfo.action === 'Ritual') {
      setAviso(`${magia.name} é só ritual: use fora de combate (teste prolongado).`);
      return;
    }
    if (!magiaAlcance.ok) {
      setAviso(magiaAlcance.motivo);
      return;
    }
    const ator = conjurador;
    const apos = gastarAcao(ator);
    if (!apos) return;
    setAviso('');
    const info = magiaInfo;
    const pi = poolMagia(ator);
    const r = rollPool(pi.pool);
    const ok = r.successes >= info.cost;
    const excedentes = Math.max(0, r.successes - info.cost);
    const logs: string[] = [];
    logs.push(
      `${ator.name} conjura ${magia.name} (${pi.detalhe} = ${pi.pool}d6: ${r.faces.join(' ')}${r.minimo ? ' · Regra do Mínimo' : ''}) = ${r.successes} contra Sucessos ${info.cost}${ok ? ` com ${excedentes} excedente(s).` : ': falha.'}`
    );
    let next = list.map((x) => (x.id === ator.id ? { ...apos } : x));
    const replaceCb = (id: string, obj: Combatant) => {
      next = next.map((x) => (x.id === id ? obj : x));
    };
    const getCb = (id: string) => next.find((x) => x.id === id) ?? null;

    if (r.critFail) {
      if (critPay === 'vit') {
        const atual = getCb(ator.id);
        if (atual) {
          const d3 = 1 + Math.floor(Math.random() * 3);
          const { cb: machucado, log } = danoEm(atual, d3, 0);
          replaceCb(ator.id, machucado);
          logs.push(`Falha crítica de magia: Fadiga Mística — ${ator.name} perde ${d3} de Vitalidade (1d3). ${log}`);
        }
      } else {
        const c = charOf(ator);
        if (c) {
          setChars((prev) =>
            prev.map((x) => (x.id === c.id ? { ...x, estresse: clamp((x.estresse ?? 0) + 1, 0, 5) } : x))
          );
        }
        logs.push(
          `Falha crítica de magia: Fadiga Mística — ${ator.name} ganha +1 Estresse${c ? '' : ' (ficha não ligada: marque na ficha)'}.`
        );
      }
    }

    if (ok) {
      const tipo = info.type;
      if (tipo === 'Dano') {
        if (info.damage <= 0) {
          logs.push(`${magia.name}: dano base 0 definido no compêndio.`);
        } else if (info.area) {
          const zona = magiaAlvo.zona;
          const brutoCheio = info.damage + excedentes;
          const alvosArea = next.filter((x) => x.zona === zona && x.id !== ator.id && !x.morto);
          logs.push(
            `Área em ${zona} (todos, exceto ${ator.name}): dano ${brutoCheio} = base ${info.damage} + ${excedentes} excedente(s).`
          );
          if (alvosArea.length === 0) logs.push('Ninguém na zona.');
          for (const alvoArea of alvosArea) {
            const poolAcro = poolPericia(alvoArea, 'acrobacia');
            const rd = rollPool(poolAcro.pool);
            const metade = rd.successes >= 2;
            const tie = parseTie(alvoArea.info);
            const comDivida: Combatant = {
              ...alvoArea,
              info: withTie(alvoArea.info, { ...tie, divida: tie.divida + 1 }),
            };
            const bruto = metade ? Math.floor(brutoCheio / 2) : brutoCheio;
            const { cb: machucado, log } = danoEm(comDivida, bruto, alvoArea.reducao);
            replaceCb(alvoArea.id, machucado);
            logs.push(
              `${alvoArea.name} tenta Defesa Ativa (Acrobacia ${poolAcro.pool}d6: ${rd.faces.join(' ')}) = ${rd.successes} contra Dif 2: ${metade ? `metade do dano (${bruto})` : `dano cheio (${bruto})`} · gasta a ação do próximo turno. ${log}`
            );
          }
        } else {
          const def = defesaEfetiva(magiaAlvo, cobertura);
          const limiar = Math.max(info.cost, def);
          const acerta = r.successes >= limiar;
          const excDano = Math.max(0, r.successes - limiar);
          if (!acerta) {
            logs.push(
              `${magiaAlvo.name} resiste: ${r.successes} sucesso(s) contra Defesa ${def} e Sucessos ${info.cost} (precisa de ${limiar}).`
            );
          } else {
            const bruto = info.damage + excDano;
            const atual = getCb(magiaAlvo.id);
            if (atual) {
              const { cb: machucado, log } = danoEm(atual, bruto, atual.reducao);
              replaceCb(atual.id, machucado);
              logs.push(`Dano: base ${info.damage} + ${excDano} excedente(s) = ${bruto}; redução ${atual.reducao}. ${log}`);
            }
          }
        }
      } else if (tipo === 'Cura') {
        const atual = getCb(magiaAlvo.id);
        if (atual && atual.morto) {
          logs.push(`${atual.name} está Morto — cura não traz de volta.`);
        } else if (atual) {
          const cura = info.heal + excedentes;
          const nova = clamp(atual.vit + cura, 0, atual.vitMax);
          const curado: Combatant = { ...atual, vit: nova, morrendo: nova > 0 ? false : atual.morrendo };
          replaceCb(atual.id, curado);
          logs.push(
            `${atual.name} recupera ${cura} de Vitalidade (base ${info.heal} + ${excedentes}) → ${nova}/${atual.vitMax}${nova > 0 && atual.morrendo ? ' (sai de Morrendo)' : ''}.`
          );
        }
      } else if (tipo === 'Escudo') {
        const atual = getCb(magiaAlvo.id);
        if (atual) {
          const bonus = Math.min(6, atual.bonusDefesa + 2);
          replaceCb(atual.id, { ...atual, bonusDefesa: bonus });
          logs.push(`${atual.name} ganha +2 Defesa (${magia.name}) até o próximo turno (total +${bonus}).`);
        }
      } else if (tipo === 'Controle') {
        const atual = getCb(magiaAlvo.id);
        if (atual) {
          const res =
            info.resist === 'Vontade'
              ? poolVontade(atual)
              : info.resist === 'Vigor'
                ? poolPericia(atual, 'vigor')
                : info.resist.includes('Acrobacia')
                  ? poolPericia(atual, 'acrobacia')
                  : null;
          let resistiu = false;
          if (res && info.resist !== 'Nenhuma') {
            const rd = rollPool(res.pool);
            resistiu = rd.successes >= r.successes;
            logs.push(
              `${atual.name} resiste (${res.detalhe} = ${res.pool}d6: ${rd.faces.join(' ')}) = ${rd.successes} contra ${r.successes}: ${resistiu ? 'resistiu.' : 'falhou.'}`
            );
          }
          if (!resistiu) {
            const conditions = Array.from(new Set([...atual.conditions, 'Enfeitiçado']));
            const conditionTimers = { ...(atual.conditionTimers ?? {}) };
            const rounds = duracaoEmRodadas(info.duration);
            if (rounds > 0) conditionTimers['Enfeitiçado'] = rounds;
            replaceCb(atual.id, { ...atual, conditions, conditionTimers });
            logs.push(
              `${atual.name} fica Enfeitiçado por ${rounds > 0 ? `${rounds} rodada(s)` : '1 cena'} (${info.effect}).`
            );
          }
        }
      } else if (tipo === 'Invisibilidade') {
        const atual = getCb(magiaAlvo.id);
        if (atual) {
          const conditions = Array.from(new Set([...atual.conditions, 'Invisível']));
          const conditionTimers = { ...(atual.conditionTimers ?? {}) };
          const rounds = duracaoEmRodadas(info.duration);
          if (rounds > 0) conditionTimers['Invisível'] = rounds;
          replaceCb(atual.id, { ...atual, conditions, conditionTimers });
          logs.push(
            `${atual.name} fica Invisível por ${rounds > 0 ? `${rounds} rodada(s)` : '1 cena'}: +2 dados em Furtividade; quebra se atacar.`
          );
        }
      } else if (tipo === 'Teleporte') {
        const atual = getCb(ator.id);
        if (atual) {
          const passos = ZONAS.indexOf(magiaAlvo.zona) - ZONAS.indexOf(atual.zona);
          if (passos === 0) {
            logs.push(`${atual.name} já está em ${atual.zona}.`);
          } else {
            const novaZona = ZONAS[clamp(ZONAS.indexOf(atual.zona) + Math.sign(passos), 0, ZONAS.length - 1)];
            replaceCb(atual.id, { ...atual, zona: novaZona });
            logs.push(`${atual.name} teleporta para ${novaZona} sem gastar movimento.`);
          }
        }
      } else {
        logs.push(`${magia.name}: ${info.effect}`);
      }
    }

    commit(next, logs);
  }

  function acaoTatica(tipo: 'defender' | 'mirar' | 'ajudar' | 'mover' | 'sair') {
    if (!active) return;
    if (tipo === 'mover') {
      const dist = Math.abs(ZONAS.indexOf(moverZona) - ZONAS.indexOf(active.zona));
      if (dist === 0) { setAviso(`${active.name} já está em ${moverZona}.`); return; }
      if (active.movimentoUsado) { setAviso(`${active.name} já usou o movimento deste turno.`); return; }
      if (dist === 2) {
        const apos = gastarAcao(active);
        if (!apos) return;
        patchCb(active.id, { ...apos, zona: moverZona, movimentoUsado: true },
          [`${active.name} move 2 zonas (${active.zona} → ${moverZona}) gastando ação + movimento.`]);
      } else {
        patchCb(active.id, { zona: moverZona, movimentoUsado: true },
          [`${active.name} move 1 zona (${active.zona} → ${moverZona}) com o movimento.`]);
      }
      setAviso('');
      return;
    }
    if (tipo === 'sair') {
      if (active.zona !== 'Corpo a Corpo') { setAviso(`${active.name} não está em Corpo a Corpo.`); return; }
      if (active.movimentoUsado) { setAviso(`${active.name} já usou o movimento deste turno.`); return; }
      const info = poolPericia(active, 'acrobacia');
      const r = rollPool(info.pool);
      const ok = r.successes >= 2;
      patchCb(active.id, ok ? { zona: 'Perto', movimentoUsado: true } : { movimentoUsado: true },
        [`${active.name} tenta sair de Corpo a Corpo (Acrobacia/Furtividade ${info.pool}d6: ${r.faces.join(' ')}) = ${r.successes} contra Dif 2: ${ok ? 'sai para Perto.' : 'falha — ataque livre do oponente (narrador resolve).'}`]);
      setAviso('');
      return;
    }
    const apos = gastarAcao(active);
    if (!apos) return;
    setAviso('');
    if (tipo === 'defender') {
      patchCb(active.id, { ...apos, bonusDefesa: 2 }, [`${active.name} Defende Totalmente: +2 Defesa até o próximo turno.`]);
    } else if (tipo === 'mirar') {
      patchCb(active.id, { ...apos, bonusAtaque: 2 }, [`${active.name} Mira: +2 dados no próximo ataque.`]);
    } else if (tipo === 'ajudar') {
      const aliado = list.find((x) => x.id === ajudarAlvoId && x.id !== active.id) ?? list.find((x) => x.id !== active.id);
      if (!aliado) { setAviso('Sem aliado para ajudar.'); return; }
      const info = poolPericia(active, skillKey);
      const r = rollPool(info.pool);
      const ok = r.successes >= 2;
      const novoBonus = ok ? Math.min(2, aliado.bonusAtaque + 1) : aliado.bonusAtaque;
      commit(
        list.map((x) => (x.id === active.id ? apos : x.id === aliado.id ? { ...x, bonusAtaque: novoBonus } : x)),
        [`${active.name} Ajuda ${aliado.name} (${info.detalhe} = ${info.pool}d6: ${r.faces.join(' ')}) = ${r.successes} contra Dif 2: ${ok ? `+1 dado ao próximo ataque de ${aliado.name} (total +${novoBonus}, teto +2).` : 'sem efeito.'}${r.critFail ? ' Falha crítica: preço narrativo.' : ''}`]
      );
    }
  }

  return (
    <>
      <div className="view-head">
        <div>
          <h2>{view.name}</h2>
          <p>
            Rodada {view.round} · turno {list.length ? view.turn + 1 : 0} de {list.length} · ameaça
            total {totalThreat} · 1 ação + 1 movimento por turno (Lendário: 2 ações)
          </p>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => setBoard(true)}>📺 Projetar na TV</button>
          <button className={`btn ${narrator ? 'primary' : ''}`} onClick={() => setNarrator(!narrator)}>
            {narrator ? '👁️ Narrador ligado' : '👁️ Narrador'}
          </button>
          <button className="btn" onClick={prevTurn}>← Turno</button>
          <button className="btn" disabled={undoStack.length === 0} onClick={desfazer}>↶ Desfazer</button>
          <button className="btn primary" onClick={nextTurn}>Próximo turno →</button>
          <button className="btn danger sm" onClick={() => { if (confirm('Encerrar e limpar este combate?')) setCombat(null); }}>Encerrar</button>
        </div>
      </div>
      {aviso && <div className="hint-box small" style={{ marginBottom: 10 }} role="status" aria-live="polite">⚠️ {aviso}</div>}

      <div className="grid g2">
        <div>
          <div className="panel">
            <h3>Combatentes</h3>
            {list.length === 0 ? (
              <div className="empty">Adicione personagens abaixo.</div>
            ) : (
              <div className="grid" style={{ gap: 8 }}>
                {list.map((cb, i) => {
                  const pct = clamp((cb.vit / Math.max(1, cb.vitMax)) * 100, 0, 100);
                  const est = estadoCb(cb);
                  const tie = parseTie(cb.info);
                  return (
                    <div key={cb.id} className={`combatant ${cb.id === activeId ? 'active' : ''}`}>
                      <div className="init">{cb.init}<small>{cb.id === activeId ? 'VEZ' : `#${i + 1}`}</small></div>
                      <div style={{ minWidth: 0 }}>
                        <div className="row between" style={{ gap: 8 }}>
                          <input
                            className="input"
                            style={{ padding: '5px 8px', border: 0, background: 'transparent', fontSize: 16 }}
                            value={cb.name}
                            onChange={(ev) => setCombat({ ...view, combatants: list.map((x) => (x.id === cb.id ? { ...x, name: ev.target.value } : x)) })}
                          />
                          <span className={`pill ${est}`}>{narrator ? est : `${cb.vit}/${cb.vitMax}`}</span>
                        </div>
                        <div className="bar" style={{ margin: '4px 0 6px' }}>
                          <div style={{ width: `${pct}%`, background: pct <= 25 ? 'var(--red)' : pct <= 50 ? 'var(--accent)' : 'var(--green)' }} />
                        </div>
                        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                          <span className="chip">Def {defesaEfetiva(cb)}{cb.vit <= 0 || cb.morto ? ' (Caído/Morto)' : cb.bonusDefesa ? ` (+${cb.bonusDefesa})` : ''}</span>
                          <span className="chip">Pool {cb.pool}</span>
                          {cb.reducao > 0 && <span className="chip">Red {cb.reducao}</span>}
                          <span className="chip">{cb.zona}</span>
                          <span className="chip">ações {cb.acoesRestantes}/{cb.acoesPorRodada}{cb.movimentoUsado ? ' · mov. usado' : ' · mov. livre'}</span>
                          {cb.bonusAtaque !== 0 && <span className="chip">próx. ataque {cb.bonusAtaque > 0 ? '+' : ''}{cb.bonusAtaque}</span>}
                          {tie.reflexos && <span className="chip">Reflexos Rápidos</span>}
                          {cb.conditions.map((cond) => {
                            const restam = cb.conditionTimers?.[cond] ?? 0;
                            return (
                              <span key={cond} className="tag" title={restam > 0 ? `Expira em ${restam} rodada(s)` : 'Até remover'}>
                                {cond}{restam > 0 ? ` · ${restam}r` : ''}
                                <button aria-label={`Remover condição ${cond}`} style={{ background: 'none', border: 0, color: 'inherit', padding: 0 }} onClick={() => toggleCondition(cb, cond, false)}>✕</button>
                              </span>
                            );
                          })}
                        </div>
                        <div className="tiny muted" style={{ marginTop: 4 }}>{infoLimpa(cb.info)}</div>
                        {(est === 'Caído' || (est === 'Morrendo' && !cb.estabilizado)) && (
                          <button className="btn sm primary" style={{ marginTop: 6 }} onClick={() => testeDoTurno(cb)}>
                            🎲 {est === 'Caído' ? 'Rolar Vontade Dif 2 (Caído)' : 'Rolar Vigor Dif 3 (Morrendo) ou morre'}
                          </button>
                        )}
                        {cb.estabilizado && (
                          <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={() => toggleCondition(cb, 'Estabilizado', false)}>
                            Expirar estabilização (1 dia sem cura)
                          </button>
                        )}
                      </div>
                      <div className="controls row" style={{ gap: 4, flexWrap: 'wrap' }}>
                        <button className="btn sm" onClick={() => changeVit(cb, -1)}>−1</button>
                        <button className="btn sm" onClick={() => applyDamagePrompt(cb)}>🩸 Dano</button>
                        <button className="btn sm" onClick={() => changeVit(cb, 1)}>+1</button>
                        <button className="btn sm" onClick={() => healPrompt(cb)}>✚ Curar</button>
                        <select className="input" style={{ width: 128, padding: '6px 8px', fontSize: 13.5 }} value={cb.zona} onChange={(ev) => patchCb(cb.id, { zona: ev.target.value }, [`${cb.name} agora está em ${ev.target.value}.`])}>
                          {ZONAS.map((z) => <option key={z}>{z}</option>)}
                        </select>
                        <select className="input" style={{ width: 100, padding: '6px 8px', fontSize: 13.5 }} value={condDur} onChange={(ev) => setCondDur(Number(ev.target.value))} title="Duração da condição escolhida">
                          <option value={0}>até remover</option>
                          <option value={1}>1 rodada</option>
                          <option value={2}>2 rodadas</option>
                          <option value={3}>3 rodadas</option>
                          <option value={5}>5 rodadas</option>
                        </select>
                        <select className="input" style={{ width: 104, padding: '6px 8px', fontSize: 13.5 }} value="" onChange={(ev) => { if (ev.target.value) toggleCondition(cb, ev.target.value, true, condDur); }}>
                          <option value="">status…</option>
                          {CONDITIONS.filter((c) => !cb.conditions.includes(c)).map((cond) => <option key={cond}>{cond}</option>)}
                        </select>
                        <button className="btn sm ghost" onClick={() => patchCb(cb.id, cb.morto ? { morto: false, vit: 0, morrendo: true } : { morto: true, morrendo: false, vit: 0 }, [cb.morto ? `${cb.name} desmarcado como Morto pelo narrador (volta Morrendo).` : `${cb.name} marcado como Morto.`])}>
                          {cb.morto ? 'Desmarcar Morto' : 'Marcar Morto'}
                        </button>
                        <button className="btn sm ghost" onClick={() => commit(list.filter((x) => x.id !== cb.id), [`${cb.name} saiu do combate.`], { turn: 0 })}>✕</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="panel">
            <h3>Adicionar combatente</h3>
            <div className="grid g2" style={{ gap: 8 }}>
              <label className="field"><span>Nome</span><input className="input" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Goblin 1" /></label>
              <label className="field"><span>Iniciativa / Pool</span>
                <div className="row">
                  <input className="input" type="number" min={-5} max={20} value={init} onChange={(ev) => setInit(num(ev.target.value, -5, 20))} />
                  <input className="input" type="number" min={0} max={16} value={pool} onChange={(ev) => setPool(num(ev.target.value, 0, 16))} />
                </div>
              </label>
              <label className="field"><span>Vitalidade</span><input className="input" type="number" min={1} max={60} value={vit} onChange={(ev) => setVit(num(ev.target.value, 1, 60))} /></label>
              <label className="field"><span>Defesa / Redução</span>
                <div className="row">
                  <input className="input" type="number" min={0} max={12} value={def} onChange={(ev) => setDef(num(ev.target.value, 0, 12))} />
                  <input className="input" type="number" min={0} max={8} value={reducao} onChange={(ev) => setReducao(num(ev.target.value, 0, 8))} />
                </div>
              </label>
              <label className="field"><span>Zona</span>
                <select className="select" value={manualZona} onChange={(ev) => setManualZona(ev.target.value)}>{ZONAS.map((z) => <option key={z}>{z}</option>)}</select>
              </label>
              <label className="field"><span>Ações por rodada</span>
                <select className="select" value={manualAcoes} onChange={(ev) => setManualAcoes(Number(ev.target.value))}>
                  <option value={1}>1 (normal)</option>
                  <option value={2}>2 (Lendário / Rápido)</option>
                </select>
              </label>
            </div>
            <button className="btn" onClick={addManual}>+ Adicionar</button>
            {chars.length > 0 && (
              <>
                <div className="tiny muted" style={{ margin: '12px 0 6px' }}>Puxar da ficha (vit/condições/morto sincronizam de volta)</div>
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {chars.map((c) => {
                    const ja = list.some((x) => x.characterId === c.id);
                    return (
                      <button key={c.id} className="chip" disabled={ja} onClick={() => importCharacter(c)}>
                        {ja ? `✓ ${c.name} já em combate` : `+ ${c.name}`}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        <div>
          <div className="panel">
            <h3>Ataque ligado</h3>
            {list.length < 2 ? (
              <div className="empty">Adicione pelo menos 2 combatentes para atacar.</div>
            ) : (
              <>
                <div className="grid g2" style={{ gap: 8 }}>
                  <label className="field"><span>Atacante</span>
                    <select className="select" value={atk?.id ?? ''} onChange={(ev) => {
                      setAtkId(ev.target.value);
                      const cb = list.find((x) => x.id === ev.target.value);
                      const c = cb ? charOf(cb) : null;
                      if (c) setArmaDano(clamp(c.weaponDano ?? 2, 0, 10));
                    }}>
                      {list.map((cb) => <option key={cb.id} value={cb.id}>{cb.name}{cb.id === activeId ? ' (vez)' : ''}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Alvo</span>
                    <select className="select" value={alvo?.id ?? ''} onChange={(ev) => setAlvoId(ev.target.value)}>
                      {list.filter((cb) => cb.id !== atk?.id).map((cb) => <option key={cb.id} value={cb.id}>{cb.name} · Def {defesaEfetiva(cb)} · {cb.zona}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Perícia do ataque</span>
                    <select className="select" value={skillKey} onChange={(ev) => {
                      setSkillKey(ev.target.value);
                      if (ev.target.value === 'luta') setZonaIdeal('Corpo a Corpo');
                      if (ev.target.value === 'atirar') setZonaIdeal('Perto');
                    }}>
                      {SKILLS.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Dano da arma</span>
                    <input className="input" type="number" min={0} max={10} value={armaDano} onChange={(ev) => setArmaDano(num(ev.target.value, 0, 10))} />
                  </label>
                  <label className="field"><span>Zona ideal da arma</span>
                    <select className="select" value={zonaIdeal} onChange={(ev) => setZonaIdeal(ev.target.value)}>{ZONAS.map((z) => <option key={z}>{z}</option>)}</select>
                  </label>
                  <label className="field"><span>Cobertura do alvo</span>
                    <select className="select" value={cobertura} onChange={(ev) => setCobertura(Number(ev.target.value))}>
                      <option value={0}>Sem cobertura (+0 Defesa)</option>
                      <option value={1}>Cobertura leve (+1 Defesa)</option>
                      <option value={2}>Cobertura pesada (+2 Defesa)</option>
                    </select>
                  </label>
                  <label className="field"><span>Outra redução (implante/magia)</span>
                    <input className="input" type="number" min={0} max={8} value={reducaoExtra} onChange={(ev) => setReducaoExtra(num(ev.target.value, 0, 8))} />
                  </label>
                  <label className="field"><span>Defesa Ativa do alvo</span>
                    <select className="select" value={defesaAtiva} onChange={(ev) => setDefesaAtiva(ev.target.value as typeof defesaAtiva)}>
                      <option value="nao">Não (Defesa passiva)</option>
                      <option value="oposta">Oposta — Acrobacia/Luta, empate do defensor</option>
                      <option value="area">Área — Acrobacia Dif 2 = metade do dano</option>
                    </select>
                  </label>
                  {defesaAtiva === 'oposta' && (
                    <label className="field"><span>Perícia da Defesa Ativa</span>
                      <select className="select" value={defSkill} onChange={(ev) => setDefSkill(ev.target.value)}>
                        <option value="acrobacia">Acrobacia</option>
                        <option value="luta">Luta</option>
                      </select>
                    </label>
                  )}
                  {defesaAtiva === 'area' && (
                    <label className="field"><span>Dificuldade da área (conjuração)</span>
                      <input className="input" type="number" min={1} max={8} value={difArea} onChange={(ev) => setDifArea(num(ev.target.value, 1, 8))} />
                    </label>
                  )}
                </div>
                <div className="stat" style={{ margin: '8px 0' }}>
                  <div className="k">Conta</div>
                  <div className="small" style={{ lineHeight: 1.7 }}>
                    {atk?.name}: {atkPoolInfo.detalhe}
                    {atk && atk.bonusAtaque !== 0 ? ` · bônus ${atk.bonusAtaque > 0 ? '+' : ''}${atk.bonusAtaque}` : ''}
                    {zonaPen !== 0 ? ` · fora da zona ideal ${zonaPen}` : ''} = <strong>{atkPoolFinal}d6</strong>
                    {defesaAtiva === 'nao' && <> contra Defesa <strong>{defesaAlvo}</strong></>}
                    {defesaAtiva === 'area' && <> contra Dif <strong>{difArea}</strong> (área não rola contra Defesa)</>}
                    {defesaAtiva === 'oposta' && <> contra a Defesa Ativa de {alvo?.name}</>}
                    <br />Dano se acertar: arma {armaDano} + excedentes − redução {reducaoAplicada} (maior fonte, uma vez).
                    {atk ? ` Ações restantes de ${atk.name}: ${atk.acoesRestantes}.` : ''}
                  </div>
                </div>
                <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} onClick={executarAtaque}>
                  ⚔️ Atacar (gasta 1 ação)
                </button>
              </>
            )}
          </div>

          <div className="panel">
            <h3>Magia (conjuração)</h3>
            {magias.length === 0 ? (
              <div className="empty">Nenhuma magia no compêndio. Crie magias na aba Compêndio (categoria Magia).</div>
            ) : list.length === 0 ? (
              <div className="empty">Adicione combatentes para conjurar.</div>
            ) : (
              <>
                <div className="grid g2" style={{ gap: 8 }}>
                  <label className="field"><span>Conjurador</span>
                    <select className="select" value={conjurador?.id ?? ''} onChange={(ev) => setMagiaAtorId(ev.target.value)}>
                      {list.map((cb) => <option key={cb.id} value={cb.id}>{cb.name}{cb.id === activeId ? ' (vez)' : ''}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Buscar magia</span>
                    <input
                      className="input"
                      value={magiaBusca}
                      placeholder="Ex: fogo, cura, escudo…"
                      onChange={(ev) => setMagiaBusca(ev.target.value)}
                    />
                  </label>
                  <label className="field"><span>Magia (compêndio)</span>
                    <select className="select" value={magia?.id ?? ''} onChange={(ev) => setMagiaId(ev.target.value)}>
                      {magiasVisiveis.length === 0 && <option value="">Nenhuma magia encontrada</option>}
                      {magiasVisiveis.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Alvo da magia</span>
                    <select className="select" value={magiaAlvo?.id ?? ''} onChange={(ev) => setMagiaAlvoId(ev.target.value)}>
                      {list.map((cb) => <option key={cb.id} value={cb.id}>{cb.name} · Def {defesaEfetiva(cb)} · {cb.zona} · Vit {cb.vit}/{cb.vitMax}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Falha crítica paga com</span>
                    <select className="select" value={critPay} onChange={(ev) => setCritPay(ev.target.value as 'vit' | 'estresse')}>
                      <option value="vit">1d3 de Vitalidade</option>
                      <option value="estresse">+1 Estresse</option>
                    </select>
                  </label>
                </div>
                {conjurador && (conjurador.magias ?? []).length > 0 && (
                  <div className="row" style={{ gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                    <span className="tiny muted">Magias de {conjurador.name}:</span>
                    {(conjurador.magias ?? []).map((nome) => {
                      const e = magias.find((m) => m.name.toLowerCase() === nome.toLowerCase());
                      if (!e) return null;
                      return (
                        <button
                          key={nome}
                          type="button"
                          className={`chip ${magia?.id === e.id ? 'active' : ''}`}
                          onClick={() => {
                            setMagiaId(e.id);
                            setMagiaBusca('');
                          }}
                        >
                          {e.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                {magia && magiaInfo && (
                  <div className="stat" style={{ margin: '8px 0' }}>
                    <div className="k">{magia.name} · Sucessos {magiaInfo.cost} · {magiaInfo.type}</div>
                    <div className="small" style={{ lineHeight: 1.6 }}>
                      {magiaInfo.effect}
                      <br />
                      Ação: {magiaInfo.action} · Alcance: {magiaInfo.zone} · Duração: {magiaInfo.duration}
                      {magiaInfo.resist !== 'Nenhuma' ? ` · Resistência: ${magiaInfo.resist}` : ''}
                      {magiaInfo.damage > 0 ? ` · Dano base ${magiaInfo.damage} + excedentes` : ''}
                      {magiaInfo.heal > 0 ? ` · Cura base ${magiaInfo.heal} + excedentes` : ''}
                      <br />
                      {conjurador ? `${conjurador.name}: ${magiaPoolInfo.detalhe} = ${magiaPoolInfo.pool}d6 contra Sucessos ${magiaInfo.cost}. Ações restantes: ${conjurador.acoesRestantes}.` : ''}
                      {magiaInfo.area ? ' Área: atinge todos na zona do alvo (exceto o conjurador); cada alvo rola Acrobacia Dif 2 para metade do dano.' : ''}
                    </div>
                  </div>
                )}
                {magiaInfo?.action === 'Ritual' && (
                  <div className="hint-box small" style={{ marginBottom: 8 }}>Esta magia é só ritual: use fora de combate (teste prolongado).</div>
                )}
                {magia && magiaInfo && !magiaAlcance.ok && (
                  <div className="hint-box small" style={{ marginBottom: 8 }}>⚠️ {magiaAlcance.motivo}</div>
                )}
                <button
                  className="btn primary"
                  style={{ width: '100%', justifyContent: 'center' }}
                  disabled={!magia || !magiaInfo || magiaInfo.action === 'Ritual' || !conjurador || !magiaAlcance.ok}
                  onClick={executarMagia}
                >
                  ✨ Conjurar {magia?.name ?? 'magia'} (gasta 1 ação)
                </button>
              </>
            )}
          </div>

          <div className="panel">
            <h3>Ações táticas {active ? `· vez de ${active.name}` : ''}</h3>
            {!active ? (
              <div className="empty">Sem combatentes.</div>
            ) : (
              <>
                <div className="tiny muted" style={{ marginBottom: 8 }}>
                  Ações restantes {active.acoesRestantes}/{active.acoesPorRodada} · movimento {active.movimentoUsado ? 'usado' : 'livre'} · zona {active.zona}
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <button className="btn sm" onClick={() => acaoTatica('defender')}>🛡️ Defender Totalmente (+2 Defesa)</button>
                  <button className="btn sm" onClick={() => acaoTatica('mirar')}>🎯 Mirar (+2 próx. ataque)</button>
                  <button className="btn sm" onClick={() => acaoTatica('sair')}>🏃 Sair de Corpo a Corpo (Dif 2)</button>
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  <select className="select" style={{ width: 170 }} value={ajudarAlvoId} onChange={(ev) => setAjudarAlvoId(ev.target.value)}>
                    <option value="">Aliado a ajudar…</option>
                    {list.filter((cb) => cb.id !== active.id).map((cb) => <option key={cb.id} value={cb.id}>{cb.name}</option>)}
                  </select>
                  <button className="btn sm" onClick={() => acaoTatica('ajudar')}>🤝 Ajudar (Dif 2, +1 até +2)</button>
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  <select className="select" style={{ width: 170 }} value={moverZona} onChange={(ev) => setMoverZona(ev.target.value)}>
                    {ZONAS.map((z) => <option key={z}>{z}</option>)}
                  </select>
                  <button className="btn sm" onClick={() => acaoTatica('mover')}>↔️ Mover zona</button>
                  <span className="tiny muted">1 zona = movimento · 2 zonas = ação + movimento</span>
                </div>
              </>
            )}
          </div>

          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Registro</h3>
              <span className="tiny muted">{view.log.length} eventos</span>
            </div>
            <div className="log" style={{ marginTop: 10 }}>
              {[...view.log].slice(-60).reverse().map((line, i) => <div key={i}>{line}</div>)}
            </div>
            <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setCombat({ ...view, log: [] })}>Limpar registro</button>
          </div>

          <div className="panel">
            <h3>Ajuda rápida</h3>
            <div className="small muted" style={{ lineHeight: 1.6 }}>
              <div>• Ataque: sucessos ≥ Defesa acerta; excedentes somam ao dano da arma.</div>
              <div>• Magia: pilha Mente + Mística; precisa dos Sucessos da magia. Dano de área atinge todos na zona (exceto o conjurador) e cada alvo rola Acrobacia Dif 2 para metade. Falha crítica = Fadiga Mística.</div>
              <div>• Dano final = arma + excedentes − redução (maior fonte, uma vez; mín. 0).</div>
              <div>• Arma fora da zona ideal: −1 dado por zona de distância.</div>
              <div>• Defesa Ativa gasta a ação do próximo turno; empate é do defensor. Em área, Acrobacia Dif 2 = metade do dano.</div>
              <div>• Caído: Defesa 0, Vontade Dif 2/turno ou inconsciente.</div>
              <div>• Morrendo: Vigor Dif 3/turno ou morre; estabilizado para o teste e expira em 1 dia sem cura; dano final 0 não tira a estabilização.</div>
              <div>• Sem bônus de ataque em grupo: ajudar é ação tática (+1 por aliado, teto +2).</div>
            </div>
          </div>
        </div>
      </div>

      {board && (
        <div className="board">
          <div className="board-head">
            <div>
              <div className="tiny muted">{view.name}</div>
              <div className="board-round">Rodada {view.round}</div>
            </div>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => setNarrator(!narrator)}>{narrator ? '👁️ Estados' : '👁️ Números'}</button>
              <button className="btn" onClick={prevTurn}>←</button>
              <button className="btn primary" onClick={nextTurn}>Próximo turno →</button>
              <button className="btn" onClick={() => {
                if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
                else void document.exitFullscreen();
              }}>⛶ Tela cheia</button>
              <button className="btn ghost" onClick={() => setBoard(false)}>Fechar</button>
            </div>
          </div>
          {list.length === 0 ? (
            <div className="empty">Nenhum combatente. Adicione na aba Combate.</div>
          ) : (
            <div className="board-grid">
              {list.map((cb) => {
                const est = estadoCb(cb);
                const pct = clamp((cb.vit / Math.max(1, cb.vitMax)) * 100, 0, 100);
                return (
                  <div key={cb.id} className={`board-card ${cb.id === activeId ? 'active' : ''} ${est}`}>
                    <div className="board-name">{cb.name}</div>
                    <div className="board-vit">{narrator ? est : <>{cb.vit}<small>/{cb.vitMax}</small></>}</div>
                    <div className="bar big"><div style={{ width: `${pct}%`, background: pct <= 25 ? 'var(--red)' : pct <= 50 ? 'var(--accent)' : 'var(--green)' }} /></div>
                    <div className="tiny muted">{cb.zona} · Def {defesaEfetiva(cb)}</div>
                    <div className="board-cond">
                      {cb.conditions.length === 0 ? <span className="tiny muted">sem condição</span> : cb.conditions.map((c) => <span key={c} className="tag">{c}</span>)}
                    </div>
                    {cb.id === activeId && <div className="board-turn">VEZ</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}
