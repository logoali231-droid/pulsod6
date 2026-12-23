import type { Character, CompendiumEntry } from '../types';
import { rollPool, type PoolResult } from './dice';
import { penalidades } from './rules';

/** Campos estruturados de uma magia do compêndio (padrão ou homebrew). */
export interface QuickSpell {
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

export function quickSpell(e: CompendiumEntry): QuickSpell {
  const f = e.fields ?? {};
  const n = (k: string, d: number) =>
    typeof f[k] === 'number' && Number.isFinite(f[k] as number) ? (f[k] as number) : d;
  const s = (k: string, d: string) => (typeof f[k] === 'string' ? (f[k] as string) : d);
  const b = (k: string, d: boolean) => (typeof f[k] === 'boolean' ? (f[k] as boolean) : d);
  return {
    cost: Math.max(1, Math.floor(n('sucessos', 1))),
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

export interface QuickCast {
  info: QuickSpell;
  pool: number;
  detalhe: string;
  roll: PoolResult;
  ok: boolean;
  excedentes: number;
}

/** Rola a conjuração de um personagem: Mente + Mística, com penalidades. */
export function castSpell(char: Character, e: CompendiumEntry): QuickCast {
  const info = quickSpell(e);
  const mistica = char.moduleValues?.magia ?? 0;
  const base = (char.attrs.mente ?? 1) + mistica;
  const pens = penalidades(char, { attr: 'mente' });
  const soma = pens.reduce((a, p) => a + p.valor, 0);
  const pool = Math.max(1, base + soma);
  const roll = rollPool(pool);
  return {
    info,
    pool,
    detalhe: `Mente ${char.attrs.mente ?? 1} + Mística ${mistica}${pens.map((p) => ` · ${p.label} ${p.valor}`).join('')}`,
    roll,
    ok: roll.successes >= info.cost,
    excedentes: Math.max(0, roll.successes - info.cost),
  };
}
