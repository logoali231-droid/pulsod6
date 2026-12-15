import type { Character, ModuleKey, PainelState, Relogio } from '../types';
import { uid, clamp } from './dice';

export const BASE_ATIVOS: { key: keyof PainelState['base']['ativos']; name: string; hint: string }[] = [
  { key: 'defesa', name: 'Defesa', hint: 'protege o refúgio' },
  { key: 'recurso', name: 'Recurso', hint: 'o que a base produz' },
  { key: 'oficina', name: 'Oficina', hint: 'crafting e reparo' },
  { key: 'alcance', name: 'Alcance', hint: 'até onde a base age' },
];

export const DOMINIO_ATIVOS: { key: keyof PainelState['dominio']['ativos']; name: string; hint: string }[] = [
  { key: 'agentes', name: 'Agentes', hint: 'quem executa' },
  { key: 'bens', name: 'Bens', hint: 'posses e terrenos' },
  { key: 'influencia', name: 'Influência', hint: 'contatos e fama' },
  { key: 'recursos', name: 'Recursos', hint: 'dinheiro e suprimento' },
];

export const DOMINIO_ACOES = ['Expandir', 'Consolidar', 'Diplomar', 'Atacar', 'Defender', 'Recrutar'];

export const ZONAS = ['Colado', 'Perto', 'Longe', 'Fugiu'];

export function emptyPainel(): PainelState {
  return {
    base: { ativos: { defesa: 0, recurso: 0, oficina: 0, alcance: 0 }, fila: [] },
    dominio: { ativos: { agentes: 0, bens: 0, influencia: 0, recursos: 0 }, periodo: [] },
    veiculo: { nome: '', integridade: 0, blindagem: 0, zona: 0 },
    pistas: [],
    relogios: [],
    receitas: [],
    comida: 0,
  };
}

/** Ativos totais que a Base pode ter: nível + 1. */
export function baseAtivosTotal(c: Character): number {
  return clamp((c.moduleValues?.base ?? 0) + 1, 1, 5);
}

export function baseAtivosUsados(c: Character): number {
  const a = c.paineis.base.ativos;
  return a.defesa + a.recurso + a.oficina + a.alcance;
}

/** Relógios de 0 a 6 que pertencem a um módulo. */
export function clocksFor(c: Character, key: ModuleKey): Relogio[] {
  return (c.paineis.relogios ?? []).filter((r) => r.module === key);
}

export const CLOCK_DEFAULT: Partial<Record<ModuleKey, string>> = {
  investigacao: 'Mistério principal',
  espionagem: 'Alarme',
  fluxo: 'Tensão da jornada',
};

/** Garante o relógio padrão do módulo quando ele é ligado. */
export function withDefaultClock(c: Character, key: ModuleKey): Relogio[] {
  const list = c.paineis.relogios ?? [];
  const def = CLOCK_DEFAULT[key];
  if (!def || list.some((r) => r.module === key)) return list;
  return [...list, { id: uid('clk'), module: key, name: def, value: 0 }];
}

/** Ações do Domínio ainda disponíveis no Período (a organização tem 1 por Período). */
export function dominioAcoesLivres(c: Character): string[] {
  const usadas = c.paineis.dominio.periodo ?? [];
  return DOMINIO_ACOES.filter((a) => !usadas.includes(a));
}
