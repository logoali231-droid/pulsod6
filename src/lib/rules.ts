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

export function defesa(c: Character): number {
  return c.attrs.agilidade;
}

export function iniciativa(c: Character): number {
  return c.attrs.agilidade + c.attrs.mente;
}

export function vontade(c: Character): number {
  return c.attrs.presenca + c.attrs.mente;
}

export function espacosTotal(c: Character): number {
  return c.attrs.corpo + 3;
}

export function espacosUsados(c: Character): number {
  return (
    (c.weaponEspacos || 0) +
    (c.armorEspacos || 0) +
    c.items.reduce((sum, i) => sum + (Number(i.spaces) || 0), 0)
  );
}

export type Estado = 'Ileso' | 'Ferido' | 'Grave' | 'Caído' | 'Morrendo' | 'Morto';

export function estado(vit: number, max: number, morrendo: boolean): Estado {
  if (vit <= 0) return morrendo ? 'Morrendo' : 'Caído';
  if (vit <= 2) return 'Grave';
  if (vit <= Math.floor(max / 2)) return 'Ferido';
  return 'Ileso';
}

export function estadoCharacter(c: Character): Estado {
  return estado(c.vit, vitMax(c), c.morrendo);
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
  return skillPool(c, skillKey) + (applySpecialization && specializationsFor(c, skillKey).length ? 1 : 0);
}

/** Limite de implantes = Corpo − 1 + vantagens “Corpo Cibernético”. */
export function implantLimit(c: Character): number {
  const bonus = c.advantages.filter((a) => /corpo cibern/i.test(a)).length;
  return Math.max(0, c.attrs.corpo - 1 + bonus);
}

/** Custo em XP para subir um atributo a partir do valor atual (Corebook §23). */
export function attrXpCost(current: number): number {
  if (current <= 2) return 6;
  if (current === 3) return 8;
  if (current === 4) return 12;
  return 0;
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
  'Amedrontado',
  'Atordoado',
  'Sangrando',
  'Sobrecarregado',
  'Fadiga',
];
