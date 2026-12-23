import type { Character } from '../types';
import { SKILLS } from '../data/rules';

export const SPECIALIZATION_MAX = 2;
export const CREATION_ATTR_POINTS = 8;
export const CREATION_SKILL_POINTS = 10;
export const CREATION_SKILL_MAX = 3;
export const CREATION_FREE_TRAITS = 3;
export const TRAITS_CAP = 5;
export const DISADVANTAGE_MAX = 3;

export function vitMax(c: Character): number {
  return c.vitMaxOverride ?? 5 + (c.attrs.corpo ?? 2) * 2;
}

/**
 * Defesa passiva. O §12 (criação) anuncia a "fórmula corrigida"
 * 2 + (Agilidade ÷ 2); §18.4/ficha trazem a antiga (= Agilidade).
 * Adotada a corrigida em todo o app — ver docs/DECISOES-AUDITORIA.md #3.
 * Caído/Morrendo/Morto: Defesa 0 (§19).
 */
export function defesa(c: Character, bonus = 0): number {
  if (c.morto || c.vit <= 0) return 0;
  return 2 + Math.floor((c.attrs.agilidade ?? 2) / 2) + bonus;
}

export function iniciativa(c: Character): number {
  return c.attrs.agilidade + c.attrs.mente;
}

export function vontade(c: Character): number {
  return c.attrs.presenca + c.attrs.mente;
}

export function espacosTotal(c: Character): number {
  // Mochila: ocupa 1 espaço e dá +2 de capacidade (§20).
  const mochilas = (c.items ?? []).filter((i) => /mochila/i.test(i.name)).length;
  return c.attrs.corpo + 3 + mochilas * 2;
}

export function espacosUsados(c: Character): number {
  const pos = (n: number) => Math.max(0, Number(n) || 0);
  return (
    pos(c.weaponEspacos) +
    pos(c.armorEspacos) +
    (c.items ?? []).reduce((sum, i) => sum + pos(i.spaces), 0) +
    (c.implantes ?? []).reduce((sum, i) => sum + pos(i.espacos), 0) +
    (c.elixires ?? []).length
  );
}

/** Sobrecarga (§20): 1 além = −1 dado físico; 2+ além = −2 e sem correr. */
export function sobrecarga(c: Character): { excesso: number; penalidade: number } {
  const excesso = Math.max(0, espacosUsados(c) - espacosTotal(c));
  return { excesso, penalidade: excesso === 0 ? 0 : excesso === 1 ? -1 : -2 };
}

export type Estado = 'Ileso' | 'Ferido' | 'Grave' | 'Caído' | 'Morrendo' | 'Morto';

export function estado(vit: number, max: number, morrendo: boolean, morto = false): Estado {
  if (morto) return 'Morto';
  if (vit <= 0) return morrendo ? 'Morrendo' : 'Caído';
  if (vit <= 2) return 'Grave';
  if (vit <= Math.floor(max / 2)) return 'Ferido';
  return 'Ileso';
}

export function estadoCharacter(c: Character): Estado {
  return estado(c.vit, vitMax(c), c.morrendo, c.morto);
}

export function specializationsFor(c: Character, skillKey: string) {
  return (c.specializations ?? []).filter((s) => s.skill === skillKey);
}

/** +1 dado quando a especialização se aplica (Corebook §15). */
export function skillPoolWith(
  c: Character,
  skillKey: string,
  applySpecialization: boolean
): number {
  const valida = specializationsFor(c, skillKey).some((s) => s.name.trim().length > 0);
  return skillPool(c, skillKey) + (applySpecialization && valida ? 1 : 0);
}

/** Limite de implantes = Corpo − 1 + vantagens “Corpo Cibernético”. */
export function implantLimit(c: Character): number {
  const bonus = c.advantages.filter((a) => /corpo cibern/i.test(a)).length;
  return Math.max(0, c.attrs.corpo - 1 + bonus);
}

/** Teto humano dos atributos e perícias (Corebook §23). */
export const ATTR_MAX = 5;
export const SKILL_MAX = 5;

/** Custo em XP para subir um atributo a partir do valor atual (Corebook §23). */
export function attrXpCost(current: number): number {
  // 1→2 não está na tabela do livro; adotado 4 XP (ver DECISOES #24).
  if (current <= 1) return 4;
  if (current === 2) return 6;
  if (current === 3) return 8;
  if (current === 4) return 12;
  // Acima do teto humano (só com Poderes Sobre-humanos): 16, 20, 24…
  return 12 + (current - 4) * 4;
}

export interface CreationCheck {
  label: string;
  ok: boolean;
  detail: string;
}

/** Conferência da criação em 10 minutos (Corebook §12). */
export function creationChecks(c: Character): CreationCheck[] {
  const attrSpent = attrPointsSpent(c);
  const skillSpent = skillPointsSpent(c);
  const maiorPericia = Math.max(0, ...Object.values(c.skills).map((v) => Number(v) || 0));
  const vantagensPermitidas = Math.min(
    TRAITS_CAP,
    CREATION_FREE_TRAITS + c.disadvantages.length
  );
  return [
    { label: 'Atributos', ok: attrSpent <= CREATION_ATTR_POINTS, detail: `${attrSpent} de ${CREATION_ATTR_POINTS} pontos` },
    { label: 'Perícias', ok: skillSpent <= CREATION_SKILL_POINTS, detail: `${skillSpent} de ${CREATION_SKILL_POINTS} pontos` },
    { label: 'Perícia na criação', ok: maiorPericia <= CREATION_SKILL_MAX, detail: `maior nível ${maiorPericia} (máx. ${CREATION_SKILL_MAX})` },
    { label: 'Vantagens', ok: c.advantages.length <= vantagensPermitidas, detail: `${c.advantages.length} de ${vantagensPermitidas} permitidas` },
    { label: 'Desvantagens', ok: c.disadvantages.length <= DISADVANTAGE_MAX, detail: `${c.disadvantages.length} de ${DISADVANTAGE_MAX}` },
    { label: 'Especializações', ok: (c.specializations?.length ?? 0) <= SPECIALIZATION_MAX, detail: `${c.specializations?.length ?? 0} de ${SPECIALIZATION_MAX}` },
  ];
}

export function skillPool(c: Character, skillKey: string): number {
  const skill = SKILLS.find((s) => s.key === skillKey);
  if (!skill) return 1;
  const attr = c.attrs[skill.attr] ?? 1;
  const level = c.skills[skillKey] ?? 0;
  return Math.max(1, attr + level);
}

export function attrCost(v: number): number {
  if (v <= 2) return 0;
  if (v === 3) return 1;
  if (v === 4) return 3;
  return 6;
}

export function attrPointsSpent(c: Character): number {
  return (
    attrCost(c.attrs.corpo) +
    attrCost(c.attrs.agilidade) +
    attrCost(c.attrs.mente) +
    attrCost(c.attrs.presenca)
  );
}

export function skillPointsSpent(c: Character): number {
  return Object.values(c.skills).reduce((a, b) => a + (Number(b) || 0), 0);
}

/** Sequência de dano do Corebook §19.1: dano final, vitalidade e estado. */
export function applyDamage(
  vit: number,
  max: number,
  danoBruto: number,
  reducao: number,
  jaMorrendo: boolean
): { vit: number; morrendo: boolean; morto: boolean; danoFinal: number; nota: string } {
  const danoFinal = Math.max(0, danoBruto - Math.max(0, reducao));
  const limiarMorte = vit > 0 ? max + vit : max;
  if (danoFinal >= limiarMorte && danoFinal > 0) {
    return { vit: 0, morrendo: false, morto: true, danoFinal, nota: 'Morte instantânea (dano ≥ limiar)' };
  }
  if (vit > 0) {
    const nova = Math.max(0, vit - danoFinal);
    if (nova === 0) {
      return {
        vit: 0,
        morrendo: jaMorrendo,
        morto: false,
        danoFinal,
        nota: 'Vitalidade em 0: Caído',
      };
    }
    return { vit: nova, morrendo: false, morto: false, danoFinal, nota: '' };
  }
  // já em 0
  if (danoFinal >= 1) {
    return { vit: 0, morrendo: true, morto: false, danoFinal, nota: 'Já em 0 e sofreu dano: Morrendo' };
  }
  return { vit: 0, morrendo: jaMorrendo, morto: false, danoFinal, nota: '' };
}

export const CONDITIONS = [
  'Estabilizado',
  'Inconsciente',
  'Enfeitiçado',
  'Invisível',
  'Sobrecarregado',
  'Doente',
  'Fobia Ativa',
  'Marca',
];

/** Vantagens nomeadas nos livros (o catálogo dos §§16–17 não existe no .docx). */
export const VANTAGENS_CONHECIDAS: { nome: string; efeito: string }[] = [
  { nome: 'Reflexos Rápidos', efeito: 'Vence empates de iniciativa (§18.1).' },
  { nome: 'Recursos', efeito: '+1 de Riqueza base (§20).' },
  { nome: 'Versátil', efeito: '+2 dados quando a versatilidade se aplica (§11.3).' },
  { nome: 'Mente Afiada', efeito: 'Ignora a penalidade de −2 do estado Grave (§23.1).' },
  { nome: 'Foco Arcano', efeito: 'Ignora a penalidade de −2 do estado Grave ao conjurar (§23.1).' },
  { nome: 'Corpo Cibernético', efeito: '+1 no limite de implantes; recomprável por 4 XP (Módulo 2).' },
  { nome: 'Estabilizador Psicológico', efeito: 'Recupera 1 ponto de Presença perdido para implantes; 5 XP (Módulo 2).' },
];

export function temVantagem(c: Character, nome: string): boolean {
  return (c.advantages ?? []).some((a) => a.trim().toLowerCase() === nome.toLowerCase());
}

export interface Penalidade {
  label: string;
  valor: number;
}

/**
 * Penalidades automáticas da pilha: estado, Fadiga, Estresse, sobrecarga,
 * Corrupção e Marca. Fontes nomeadas distintas somam; dentro do Estresse,
 * a faixa maior de "tudo" substitui a menor e o −1 social soma por cima
 * (ver docs/DECISOES-AUDITORIA.md #11/#75).
 */
export function penalidades(
  c: Character,
  opts: { attr?: string; social?: boolean } = {}
): Penalidade[] {
  const out: Penalidade[] = [];
  const est = estadoCharacter(c);
  if (est === 'Ferido') out.push({ label: 'Ferido', valor: -1 });
  if (est === 'Grave' && !temVantagem(c, 'Mente Afiada') && !temVantagem(c, 'Foco Arcano'))
    out.push({ label: 'Grave', valor: -2 });
  const fad = c.fadiga ?? 0;
  if (fad === 1 && opts.attr === 'corpo') out.push({ label: 'Fadiga 1 (Corpo)', valor: -1 });
  if (fad === 2) out.push({ label: 'Fadiga 2', valor: -1 });
  if (fad >= 3) out.push({ label: 'Fadiga 3', valor: -2 });
  const str = c.estresse ?? 0;
  if (str >= 1 && opts.social) out.push({ label: 'Estresse (social)', valor: -1 });
  if (str === 2 || str === 3) out.push({ label: 'Estresse', valor: -1 });
  if (str >= 4) out.push({ label: 'Estresse', valor: -2 });
  const fisico = opts.attr === 'corpo' || opts.attr === 'agilidade';
  const sc = sobrecarga(c);
  if (fisico && sc.penalidade !== 0) out.push({ label: 'Sobrecarga', valor: sc.penalidade });
  const corr = c.moduleValues?.sangue ?? 0;
  if (opts.social && corr >= 3 && corr <= 4) out.push({ label: 'Corrupção (social)', valor: -1 });
  if (opts.social && c.marca) out.push({ label: 'Marca', valor: -1 });
  return out;
}

export function somaPenalidades(c: Character, opts: { attr?: string; social?: boolean } = {}): number {
  return penalidades(c, opts).reduce((a, p) => a + p.valor, 0);
}

/** Empilhamento (§11.3): mesmo tipo e sinal, só o maior; opostos cancelam. */
export function empilhar(modificadores: number[]): number {
  const pos = modificadores.filter((m) => m > 0);
  const neg = modificadores.filter((m) => m < 0);
  return (pos.length ? Math.max(...pos) : 0) + (neg.length ? Math.min(...neg) : 0);
}

/** Limite de Laços: total de Laços ≤ Presença + 1 (Módulo 4). */
export function lacosLimite(c: Character): number {
  return (c.attrs.presenca ?? 2) + 1;
}

/** Descanso (§19.8): curto +1 Vit; longo +Corpo Vit e −1 Fadiga; total metade da máxima. */
export function descanso(
  c: Character,
  tipo: 'curto' | 'longo' | 'total'
): { vit: number; fadiga: number } {
  const max = vitMax(c);
  if (tipo === 'curto') return { vit: Math.min(max, c.vit + 1), fadiga: c.fadiga };
  if (tipo === 'longo')
    return { vit: Math.min(max, c.vit + c.attrs.corpo), fadiga: Math.max(0, c.fadiga - 1) };
  return { vit: Math.min(max, c.vit + Math.floor(max / 2)), fadiga: 0 };
}
