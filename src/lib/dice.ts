export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export interface PoolResult {
  faces: number[];
  successes: number;
  ones: number;
  critFail: boolean;
  crit: boolean;
}

export interface PoolOptions {
  critSix?: boolean;
  autoSuccesses?: number;
}

/** Rola uma pilha de d6. 4-6 = 1 sucesso. Opcional: 6 = 2 sucessos. */
export function rollPool(pool: number, opts: PoolOptions = {}): PoolResult {
  const n = clamp(Math.floor(pool), 0, 40);
  const faces = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
  let successes = 0;
  for (const f of faces) {
    if (f >= 4) successes += 1;
    if (opts.critSix && f === 6) successes += 1;
  }
  const ones = faces.filter((f) => f === 1).length;
  successes += opts.autoSuccesses ?? 0;
  return {
    faces,
    successes,
    ones,
    critFail: successes === 0 && ones >= 2,
    crit: faces.some((f) => f === 6),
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
}

/** Aceita fórmulas como "2d6+3", "1d20 + 4", "3d6-1d4+2". */
export function rollFormula(expression: string): FormulaResult {
  const clean = expression.replace(/\s+/g, '').toLowerCase();
  if (!clean) throw new Error('Fórmula vazia');
  const parts = clean.match(/[+-]?[^+-]+/g) ?? [];
  const terms: FormulaTerm[] = [];
  let total = 0;
  for (const raw of parts) {
    const sign: 1 | -1 = raw.startsWith('-') ? -1 : 1;
    const body = raw.replace(/^[+-]/, '');
    const dice = body.match(/^(\d*)d(\d+)$/);
    if (dice) {
      const count = clamp(parseInt(dice[1] || '1', 10), 1, 60);
      const sides = clamp(parseInt(dice[2], 10), 2, 1000);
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
  return { terms, total, expression: clean };
}

export const DIFICULDADES = [
  { nome: 'Rotina', alvo: 1 },
  { nome: 'Média', alvo: 2 },
  { nome: 'Difícil', alvo: 3 },
  { nome: 'Muito Difícil', alvo: 4 },
  { nome: 'Heroico', alvo: 5 },
  { nome: 'Sobre-humano', alvo: 6 },
];
