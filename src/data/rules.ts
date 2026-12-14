import type { SkillDef, Archetype } from '../types';

export const ATTRS = [
  { key: 'corpo', name: 'Corpo', hint: 'Força, vigor, resistência' },
  { key: 'agilidade', name: 'Agilidade', hint: 'Reflexo, precisão, furtividade' },
  { key: 'mente', name: 'Mente', hint: 'Raciocínio, percepção, técnica' },
  { key: 'presenca', name: 'Presença', hint: 'Carisma, vontade, comando' },
] as const;

export const SKILLS: SkillDef[] = [
  { key: 'luta', name: 'Luta', attr: 'corpo' },
  { key: 'vigor', name: 'Vigor', attr: 'corpo' },
  { key: 'atirar', name: 'Atirar', attr: 'agilidade' },
  { key: 'acrobacia', name: 'Acrobacia', attr: 'agilidade' },
  { key: 'furtividade', name: 'Furtividade', attr: 'agilidade' },
  { key: 'conduzir', name: 'Conduzir', attr: 'agilidade' },
  { key: 'percepcao', name: 'Percepção', attr: 'mente' },
  { key: 'saber', name: 'Saber', attr: 'mente' },
  { key: 'tecnologia', name: 'Tecnologia', attr: 'mente' },
  { key: 'medicina', name: 'Medicina', attr: 'mente' },
  { key: 'sobrevivencia', name: 'Sobrevivência', attr: 'mente' },
  { key: 'persuasao', name: 'Persuasão', attr: 'presenca' },
  { key: 'enganacao', name: 'Enganação', attr: 'presenca' },
  { key: 'intimidacao', name: 'Intimidação', attr: 'presenca' },
  { key: 'empatia', name: 'Empatia', attr: 'presenca' },
];

export const ATTR_NAMES: Record<string, string> = {
  corpo: 'Corpo',
  agilidade: 'Agilidade',
  mente: 'Mente',
  presenca: 'Presença',
};

export const ARCHETYPES: {
  nome: Archetype;
  pool: number;
  defesa: number;
  vit: number;
  ameaca: number;
  truques: number;
  uso: string;
  subtipos: { nome: string; mods: Partial<Record<'pool' | 'defesa' | 'vit', number>> }[];
}[] = [
  {
    nome: 'Horda',
    pool: 2,
    defesa: 1,
    vit: 3,
    ameaca: 0.5,
    truques: 0,
    uso: 'Multidão, enxame, lacaios fracos',
    subtipos: [
      { nome: 'Enxame', mods: { pool: 1, vit: -1 } },
      { nome: 'Multidão', mods: { vit: 1, pool: -1 } },
    ],
  },
  {
    nome: 'Capanga',
    pool: 3,
    defesa: 2,
    vit: 5,
    ameaca: 1,
    truques: 1,
    uso: 'Obstáculo comum: guardas, bandidos, lacaios',
    subtipos: [
      { nome: 'Bruto', mods: { pool: 1, defesa: -1 } },
      { nome: 'Astuto', mods: { defesa: 1, pool: -1 } },
      { nome: 'Resistente', mods: { vit: 2, pool: -1 } },
    ],
  },
  {
    nome: 'Elite',
    pool: 5,
    defesa: 3,
    vit: 9,
    ameaca: 2,
    truques: 2,
    uso: 'Tenente: guarda-costas, caçador de recompensas',
    subtipos: [
      { nome: 'Assassino', mods: { pool: 1, vit: -1 } },
      { nome: 'Muralha', mods: { defesa: 1, vit: 1, pool: -1 } },
      { nome: 'Comandante', mods: { pool: 1 } },
    ],
  },
  {
    nome: 'Chefe',
    pool: 7,
    defesa: 4,
    vit: 14,
    ameaca: 3,
    truques: 3,
    uso: 'Clímax do arco: vilão, dragão, executivo',
    subtipos: [
      { nome: 'General', mods: { pool: 1 } },
      { nome: 'Mago', mods: { pool: 1 } },
      { nome: 'Mercador', mods: { defesa: -1, vit: 2 } },
    ],
  },
  {
    nome: 'Lendário',
    pool: 8,
    defesa: 5,
    vit: 20,
    ameaca: 4,
    truques: 4,
    uso: 'Boss final de campanha: deuses, IAs, dragões antigos',
    subtipos: [
      { nome: 'Dragão', mods: { vit: 2, defesa: 1 } },
      { nome: 'Imperador', mods: { pool: 1 } },
      { nome: 'Horror', mods: { pool: 1 } },
    ],
  },
];

export const TRICKS = [
  'Forte: +2 de dano em acertos críticos',
  'Rápido: age 2x por rodada',
  'Resistente: rerrola 1 dado falho em testes de Vigor',
  'Tático: aliados adjacentes ganham +1 dado de ataque',
  'Aterrorizante: Vontade (2) ou −1 dado no primeiro turno',
  'Furtivo: +2 dados em Furtividade',
  'Imune a X: escolha um tipo de dano ou efeito',
  'Regenera: recupera 2 de Vitalidade por rodada (fora de combate)',
  'Invoca: chama 1 capanga por cena',
  'Blindado: +1 de Redução',
];

export const WEAKNESSES = [
  'Covarde: foge se a Vitalidade cair à metade',
  'Honrado: não ataca personagens caídos',
  'Ganancioso: aceita suborno',
  'Arrogante: −1 de Defesa se não foi atingido no turno anterior',
  'Lento: perde 1 dado em perseguições',
];

export const ENCOUNTER_DIFFICULTIES = [
  { nome: 'Trivial', offset: 'half', desc: 'Metade dos PCs' },
  { nome: 'Fácil', offset: -1, desc: 'N − 1' },
  { nome: 'Médio', offset: 0, desc: 'N' },
  { nome: 'Difícil', offset: 2, desc: 'N + 2' },
  { nome: 'Letal', offset: 4, desc: 'N + 4' },
  { nome: 'Terror', offset: 6, desc: 'N + 6 (boss de campanha)' },
];

export const COMPLICATIONS = [
  'Reforço: mais inimigos chegam na rodada 3',
  'Terreno: cobertura muda a cada rodada',
  'Refém: alguém importante está em perigo',
  'Objetivo muda: o que os PCs queriam começa a sumir',
  'Ambiente: fumaça, escuridão, chão instável',
  'Aliado do inimigo: um NPC querido está do outro lado',
];

export const ENCOUNTER_GOALS = [
  'Atravessar a zona antes que o portão feche',
  'Proteger o NPC que carrega o HD roubado',
  'Extrair a informação sem alertar a guarda',
  'Sobreviver até a chegada do resgate',
  'Tomar o terminal antes dos reforços',
];

export const SETTINGS = ['Fantasia', 'Cyberpunk', 'Terror', 'Pós-Apocalíptico', 'Genérico'];

export const NAME_PARTS: Record<string, { prefix: string[]; noun: string[] }> = {
  Fantasia: {
    prefix: ['Bandido', 'Soldado real', 'Mago renegado', 'Chefe de guerra', 'Dragão jovem', 'Cultista'],
    noun: ['da estrada', 'da torre quebrada', 'do vale cinza', 'das cinzas', 'do juramento', 'do sino'],
  },
  Cyberpunk: {
    prefix: ['Capanga de rua', 'Executor corporativo', 'Executivo corrupto', 'Drone de segurança'],
    noun: ['do setor 7', 'da Helix', 'do porto orbital', 'da zona morta'],
  },
  Terror: {
    prefix: ['Cultista', 'Horror', 'Médium', 'Espectro'],
    noun: ['do porão', 'da capela', 'da maré negra', 'do arquivo'],
  },
  'Pós-Apocalíptico': {
    prefix: ['Saqueador', 'Miliciano', 'Mutante', 'Chefe de comboio'],
    noun: ['da rodovia', 'do silo', 'das dunas', 'do acampamento'],
  },
  Genérico: {
    prefix: ['Capanga', 'Elite', 'Chefe', 'Horda'],
    noun: ['de rua', 'do porto', 'da guilda', 'da fronteira'],
  },
};
