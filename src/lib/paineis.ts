import type { Character, ModuleKey, PainelState, PartyState, Relogio, VeiculoState } from '../types';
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
    veiculo: { nome: '', integridade: 5, integridadeMax: 5, blindagem: 1, manobrabilidade: 0, zona: 1 },
    pistas: [],
    relogios: [],
    receitas: [],
    comida: 0,
  };
}

/**
 * Teto de CADA ativo da Base: nível + 1 (Módulo 6). Nível 3 permite
 * 4/4/4/4 — não é um orçamento total (ver DECISOES #53).
 */
export function baseAtivoTeto(nivel: number): number {
  return clamp(nivel + 1, 1, 4);
}

/** Legado: teto por ativo a partir da ficha antiga. */
export function baseAtivosTotal(c: Character): number {
  return baseAtivoTeto(c.moduleValues?.base ?? 0);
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
  return usadas.length >= 1 ? [] : DOMINIO_ACOES;
}

export function emptyParty(): PartyState {
  const painel = emptyPainel();
  return {
    comida: 0,
    estoque: 2,
    relogios: [],
    pistas: [],
    base: { ...painel.base, nivel: 0 },
    dominio: { ...painel.dominio, poder: 0 },
    veiculo: painel.veiculo,
    contratos: [],
    modules: {},
    sucessoParcial: false,
    criticoSeis: false,
  };
}

const num = (v: unknown, min: number, max: number, padrao: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(Math.floor(v), min, max) : padrao;

/**
 * Normaliza o estado da mesa e, se ele ainda não existir, semeia a partir
 * dos painéis antigos das fichas (maior valor encontrado), sem apagar nada
 * das fichas — a migração é só leitura.
 */
export function migrateParty(raw: PartyState | null | undefined, chars: Character[]): PartyState {
  const base = emptyParty();
  if (raw && typeof raw === 'object') {
    return {
      ...base,
      ...raw,
      comida: num(raw.comida, 0, 4, 0),
      estoque: num(raw.estoque, 0, 4, 2),
      relogios: Array.isArray(raw.relogios) ? raw.relogios : [],
      pistas: Array.isArray(raw.pistas) ? raw.pistas : [],
      contratos: Array.isArray(raw.contratos) ? raw.contratos : [],
      base: { ...base.base, ...(raw.base ?? {}), nivel: num(raw.base?.nivel, 0, 3, 0) },
      dominio: { ...base.dominio, ...(raw.dominio ?? {}), poder: num(raw.dominio?.poder, 0, 4, 0) },
      veiculo: { ...base.veiculo, ...(raw.veiculo ?? {}) } as VeiculoState,
      modules: raw.modules ?? {},
    };
  }
  const party = emptyParty();
  const partyChars = chars.filter((c) => !c.npc);
  const fonte = partyChars.length ? partyChars : chars;
  party.comida = clamp(Math.max(0, ...fonte.map((c) => c.paineis?.comida ?? 0)), 0, 4);
  party.estoque = clamp(
    Math.max(0, ...fonte.map((c) => c.moduleValues?.sobrevivencia ?? 0)) || 2,
    0,
    4
  );
  const relogios = new Map<string, Relogio>();
  for (const c of fonte)
    for (const r of c.paineis?.relogios ?? []) {
      const atual = relogios.get(r.module);
      if (!atual || r.value > atual.value) relogios.set(r.module, r);
    }
  party.relogios = [...relogios.values()];
  party.pistas = fonte.flatMap((c) => c.paineis?.pistas ?? []);
  const comBase = fonte.reduce<Character | null>(
    (melhor, c) =>
      (c.moduleValues?.base ?? 0) > (melhor?.moduleValues?.base ?? -1) ? c : melhor,
    null
  );
  if (comBase) {
    party.base = { ...comBase.paineis.base, nivel: clamp(comBase.moduleValues?.base ?? 0, 0, 3) };
  }
  const comDominio = fonte.reduce<Character | null>(
    (melhor, c) =>
      (c.moduleValues?.dominio ?? 0) > (melhor?.moduleValues?.dominio ?? -1) ? c : melhor,
    null
  );
  if (comDominio) {
    party.dominio = {
      ...comDominio.paineis.dominio,
      poder: clamp(comDominio.moduleValues?.dominio ?? 0, 0, 4),
    };
  }
  const comVeiculo = fonte.find((c) => c.paineis?.veiculo?.nome);
  if (comVeiculo) party.veiculo = { ...base.veiculo, ...comVeiculo.paineis.veiculo };
  return party;
}
