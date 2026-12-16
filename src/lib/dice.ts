export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export interface PoolResult {
  faces: number[];
  successes: number;
  /** Sucessos vindos dos dados (sem automáticos). */
  rolledSuccesses: number;
  /** Sucessos automáticos: campo manual + conversão de pool acima de 12. */
  autoSuccesses: number;
  ones: number;
  critFail: boolean;
  crit: boolean;
  /** Pilha final caiu na Regra do Mínimo: 1 dado, só o 6 conta. */
  minimo: boolean;
  /** Dados efetivamente rolados (teto 12). */
  dadosRolados: number;
}

export interface PoolOptions {
  critSix?: boolean;
  autoSuccesses?: number;
}

/** Como uma pilha vira dados + automáticos (core §§10–11, Regra do Mínimo). */
export function poolBreakdown(pool: number): { dados: number; automaticos: number; minimo: boolean } {
  const n = Math.floor(pool);
  if (n <= 1) return { dados: 1, automaticos: 0, minimo: true };
  if (n > 12) return { dados: 12, automaticos: Math.floor((n - 12) / 2), minimo: false };
  return { dados: n, automaticos: 0, minimo: false };
}

/**
 * Rola uma pilha de d6. 4–6 = 1 sucesso (opcional: 6 = 2).
 * Pilha final ≤ 1: Regra do Mínimo — 1 dado, só o 6 conta.
 * Acima de 12: rola 12 e cada 2 dados extras viram 1 sucesso automático.
 * Falha crítica: zero sucessos nos dados E dois ou mais 1s
 * (sucessos automáticos não apagam a crítica — ver docs/DECISOES-AUDITORIA.md).
 */
export function rollPool(pool: number, opts: PoolOptions = {}): PoolResult {
  const { dados, automaticos, minimo } = poolBreakdown(pool);
  const faces = Array.from({ length: dados }, () => 1 + Math.floor(Math.random() * 6));
  let rolled = 0;
  for (const f of faces) {
    if (minimo) {
      if (f === 6) rolled += 1;
    } else if (f >= 4) {
      rolled += 1;
      if (opts.critSix && f === 6) rolled += 1;
    }
  }
  const ones = faces.filter((f) => f === 1).length;
  const auto = automaticos + Math.max(0, Math.floor(opts.autoSuccesses ?? 0));
  return {
    faces,
    successes: rolled + auto,
    rolledSuccesses: rolled,
    autoSuccesses: auto,
    ones,
    critFail: rolled === 0 && ones >= 2,
    crit: !!opts.critSix && faces.some((f) => f === 6),
    minimo,
    dadosRolados: dados,
  };
}

export interface FormulaTerm {
  kind: 'dice' | 'const';
  count?: number;
  sides?: number;
  value: number;
  sign: 1 | -1;
  faces: number[];
}

export interface FormulaResult {
  terms: FormulaTerm[];
  total: number;
  expression: string;
  /** Limites aplicados (ex.: pediu 100d6, rolou 60) — nunca em silêncio. */
  avisos: string[];
}

/** Aceita fórmulas como "2d6+3", "1d20 + 4", "3d6-1d4+2". */
export function rollFormula(expression: string): FormulaResult {
  const clean = expression.replace(/\s+/g, '').toLowerCase();
  if (!clean) throw new Error('Fórmula vazia');
  const parts = clean.match(/[+-]?[^+-]+/g) ?? [];
  const terms: FormulaTerm[] = [];
  const avisos: string[] = [];
  let total = 0;
  for (const raw of parts) {
    const sign: 1 | -1 = raw.startsWith('-') ? -1 : 1;
    const body = raw.replace(/^[+-]/, '');
    const dice = body.match(/^(\d*)d(\d+)$/);
    if (dice) {
      const pedido = parseInt(dice[1] || '1', 10);
      const ladosPedido = parseInt(dice[2], 10);
      const count = clamp(pedido, 1, 60);
      const sides = clamp(ladosPedido, 2, 1000);
      if (count !== pedido) avisos.push(`${pedido}d${ladosPedido}: limitado a ${count} dados.`);
      if (sides !== ladosPedido) avisos.push(`d${ladosPedido}: limitado a d${sides}.`);
      const faces = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
      const sum = faces.reduce((a, b) => a + b, 0);
      terms.push({ kind: 'dice', count, sides, value: sum, sign, faces });
      total += sum * sign;
    } else if (/^\d+$/.test(body)) {
      const value = parseInt(body, 10);
      terms.push({ kind: 'const', value, sign, faces: [] });
      total += value * sign;
    } else {
      throw new Error(`Termo inválido: ${body}`);
    }
  }
  return { terms, total, expression: clean, avisos };
}

export const DIFICULDADES = [
  { nome: 'Rotina', alvo: 1 },
  { nome: 'Média', alvo: 2 },
  { nome: 'Difícil', alvo: 3 },
  { nome: 'Muito Difícil', alvo: 4 },
  { nome: 'Heroico', alvo: 5 },
  { nome: 'Sobre-humano', alvo: 6 },
  { nome: 'Sobre-humano+', alvo: 7 },
  { nome: 'Sobre-humano++', alvo: 8 },
];
