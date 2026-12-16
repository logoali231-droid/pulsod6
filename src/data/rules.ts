import type { SkillDef, Archetype, ModuleKey } from '../types';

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

/** Áreas do Saber da ficha oficial (§38). */
export const SABER_AREAS = ['Ciências', 'Humanas', 'Técnica'] as const;

/* ------------------------------------------------------------------ */
/* Antagonistas (Parte VI-B — manda sobre o §35, ver DECISOES #7)      */
/* ------------------------------------------------------------------ */

export interface SubtipoDef {
  nome: string;
  /** Modificadores numéricos diretos do livro. */
  mods: Partial<Record<'pool' | 'defesa' | 'vit', number>>;
  /** Efeito que não é número de pool/defesa/vit (ex.: +1 só em Ajudar). */
  nota?: string;
  /** Truque nomeado do subtipo (Dragão/Imperador/Horror). */
  truqueNomeado?: string;
}

export interface ArchetypeDef {
  nome: Archetype;
  pool: number;
  defesa: number;
  vit: number;
  ameaca: number;
  /** Quantidade de truques do arquétipo (Horda 0 … Lendário 4). */
  truques: number;
  uso: string;
  subtipos: SubtipoDef[];
}

export const ARCHETYPES: ArchetypeDef[] = [
  {
    nome: 'Horda',
    pool: 2,
    defesa: 1,
    vit: 3,
    ameaca: 0.5,
    truques: 0,
    uso: 'Multidão, enxame, lacaios fracos (4–6 inimigos num statblock só)',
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
      // Comandante NÃO é +1 de pool geral: é +1 só em testes de Ajudar.
      { nome: 'Comandante', mods: {}, nota: '+1 Pool em testes de Ajudar' },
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
      // Mago/Mercador não mexem em pool/defesa/vit: o bônus é de escopo.
      { nome: 'Mago', mods: {}, nota: '+1 Mística' },
      { nome: 'Mercador', mods: {}, nota: '+2 Presença efetiva em testes sociais' },
    ],
  },
  {
    nome: 'Lendário',
    pool: 8,
    defesa: 5,
    vit: 20,
    ameaca: 4,
    truques: 4,
    uso: 'Boss final de campanha: deuses, IAs, dragões antigos. Age 2×/rodada; não morre por falha crítica comum, só por dano real',
    subtipos: [
      { nome: 'Dragão', mods: { vit: 2, defesa: 1 }, truqueNomeado: 'Sopro' },
      { nome: 'Imperador', mods: { pool: 1 }, truqueNomeado: 'Comando' },
      { nome: 'Horror', mods: { pool: 1 }, truqueNomeado: 'Presença' },
    ],
  },
];

/** Escalas dos 4 números do inimigo (VI-B). */
export const ESCALAS_INIMIGO = {
  pool: { min: 2, max: 8 },
  defesa: { min: 1, max: 6 },
  vit: { min: 3, max: 20 },
  ameaca: { min: 0.5, max: 4 },
} as const;

/** Truques da VI-B, sem restrições inventadas (auditoria #45/#155). */
export const TRICKS = [
  'Forte: +2 dano crítico',
  'Rápido: age 2× por rodada',
  'Resistente: rerrola Vigor',
  'Tático: +1 aliados',
  'Aterrorizante: Vontade (2) ou −1 dado',
  'Furtivo: +2 Furtividade',
  'Imune a X: escolha um tipo de dano ou efeito',
  'Regenera: 2 de Vitalidade por rodada',
  'Invoca: 1 capanga por cena',
  'Blindado: +1 Redução',
];

/** Fraquezas da VI-B (4; "Lento" não é do livro). Fraqueza é opcional. */
export const WEAKNESSES = [
  'Covarde: foge se Vit ≤ metade',
  'Honrado: não ataca caídos',
  'Ganancioso: aceita suborno',
  'Arrogante: Defesa −1 se não foi atingido no turno anterior',
];

/** Regra que acompanha a tabela de fraquezas (auditoria #136). */
export const FRAQUEZA_DESCOBERTA = 'Fraqueza descoberta = +1 dado para os PCs.';

/**
 * Ajustes de antagonista (§35) e especialidade (VI-B), como dados para a UI
 * aplicar em buildEnemy via `ajustes: [id, …]` (auditoria #91).
 */
export interface AjusteAntagonista {
  id: string;
  nome: string;
  descricao: string;
  ameacaDelta?: number;
  defesaDelta?: number;
  vitDelta?: number;
  /** Redução de dano concedida (armadura 1–3). */
  reducao?: number;
  /** Bônus de dano da arma (sem campo próprio no Enemy: vai para a descrição). */
  danoBonus?: number;
}

export const AJUSTES_ANTAGONISTA: AjusteAntagonista[] = [
  { id: 'fraco', nome: 'Fraco', descricao: '−1 Ameaça', ameacaDelta: -1 },
  { id: 'reforcado', nome: 'Reforçado', descricao: '+1 Ameaça', ameacaDelta: 1 },
  { id: 'armadura-1', nome: 'Armadura 1', descricao: 'Redução 1', reducao: 1 },
  { id: 'armadura-2', nome: 'Armadura 2', descricao: 'Redução 2', reducao: 2 },
  { id: 'armadura-3', nome: 'Armadura 3', descricao: 'Redução 3', reducao: 3 },
  { id: 'arma-melhor', nome: 'Arma melhor', descricao: '+1 dano', danoBonus: 1 },
  { id: 'muitos', nome: 'Muitos (3+)', descricao: '+1 ataque, −1 Defesa', defesaDelta: -1 },
  { id: 'sozinho', nome: 'Sozinho', descricao: '+1 Vit, +1 Defesa', vitDelta: 1, defesaDelta: 1 },
];

/** Especialidade opcional do NPC: +1 dado numa área (ex.: "Furtivo: +1 em Furtividade"). */
export const ESPECIALIDADE_NOTA =
  'O NPC rola só o pool em qualquer teste; a especialidade opcional dá +1 dado numa área específica.';

/* ------------------------------------------------------------------ */
/* Encontros (VI-B)                                                    */
/* ------------------------------------------------------------------ */

export const ENCOUNTER_DIFFICULTIES = [
  { nome: 'Trivial', offset: 'half', desc: 'Metade dos PCs (N/2)' },
  { nome: 'Fácil', offset: -1, desc: 'N − 1' },
  { nome: 'Médio', offset: 0, desc: 'N' },
  { nome: 'Difícil', offset: 2, desc: 'N + 2' },
  { nome: 'Letal', offset: 4, desc: 'N + 4' },
  { nome: 'Terror', offset: 6, desc: 'N + 6 (boss de campanha)' },
];

/** Complicações do Ato 2 (VI-B): só os nomes são do livro. */
export const COMPLICATIONS = [
  'Reforço',
  'Terreno',
  'Refém',
  'Objetivo muda',
  'Ambiente',
  'Aliado do inimigo',
];

/**
 * Objetivos NÃO são sorteados no livro (objetivo/obstáculo/consequência são
 * do narrador). Lista mantida só como sugestão marcada do app (#137).
 */
export const ENCOUNTER_GOAL_SUGGESTIONS = [
  'Atravessar a zona antes que o portão feche',
  'Proteger o NPC que carrega o HD roubado',
  'Extrair a informação sem alertar a guarda',
  'Sobreviver até a chegada do resgate',
  'Tomar o terminal antes dos reforços',
];

/** @deprecated Sugestões marcadas; não sortear como objetivo do encontro. */
export const ENCOUNTER_GOALS = ENCOUNTER_GOAL_SUGGESTIONS.map((g) => `Sugestão: ${g}`);

/** Os 5 tipos de encontro da VI-B, com a mecânica de cada um (#92). */
export const ENCOUNTER_TYPES = [
  { nome: 'Combate', mecanica: 'Ataque contra Defesa. Dura 3–6 rodadas.' },
  { nome: 'Perseguição', mecanica: 'Testes prolongados opostos (Acrobacia/Conduzir). Acumula 5 marcadores para fugir.' },
  { nome: 'Negociação', mecanica: 'Regras sociais: o NPC precisa subir 2 passos de atitude.' },
  { nome: 'Exploração', mecanica: 'Série de 3–5 testes; falhas geram Fadiga ou combate.' },
  { nome: 'Puzzle', mecanica: 'Teste prolongado (Dificuldade Total 6–10); cada falha perde 1 rodada.' },
];

/** Estrutura em 3 atos (VI-B). Complicação entra no Ato 2, na hora. */
export const ENCOUNTER_ACTS = [
  { ato: 1, nome: 'Abertura', descricao: 'Escolha tática importante.' },
  { ato: 2, nome: 'Escalada', descricao: 'Complicação dinâmica (role 1d6 na tabela de complicações).' },
  { ato: 3, nome: 'Clímax', descricao: 'Resolução e escolha moral. Se chegar a 6 rodadas sem resolução, force a Escalada ou o Clímax.' },
];

/** Nomes citados na VI-B (os números dos prontos não estão no extrato). */
export const STATBLOCKS_CITADOS = [
  'Bandido',
  'Soldado real',
  'Mago renegado',
  'Chefe de guerra',
  'Dragão jovem',
  'Capanga de rua',
  'Executor corporativo',
  'Executivo corrupto',
  'Cultista',
  'Horror cósmico',
];

export const ENCONTROS_PRONTOS_CITADOS = [
  'Emboscada de bandidos',
  'Invasão de servidor',
  'Culto no porão',
  'Travessia pós-apoc',
  'Perseguição de carro',
];

/** Resistência Social de NPC por importância (§22.2) e pool que ele rola. */
export const RESISTENCIA_SOCIAL_NPC = [
  { importancia: 'Capanga / Plebeu', resistencia: 3, pool: 3 },
  { importancia: 'Elite / Nobre menor', resistencia: 5, pool: 5 },
  { importancia: 'Chefe / Rei / Mente Brilhante', resistencia: 8, pool: 7 },
];

/** Atitudes e dificuldade para mover 1 passo (§22). */
export const ATITUDES = [
  { nome: 'Inimigo Jurado', dificuldade: null as number | null, nota: 'Extremo, só por evento' },
  { nome: 'Hostil', dificuldade: 3, nota: '' },
  { nome: 'Neutro', dificuldade: 2, nota: '' },
  { nome: 'Amistoso', dificuldade: 1, nota: '' },
  { nome: 'Aliado', dificuldade: null as number | null, nota: 'Extremo, só por evento' },
];

/* ------------------------------------------------------------------ */
/* Cenários (§§31–34): pacotes seguem o texto "Ligados" (DECISOES #9)  */
/* ------------------------------------------------------------------ */

/** Cenários dos livros. "Genérico" não é cenário do livro (#139). */
export const SETTINGS_LIVRO = ['Fantasia', 'Cyberpunk', 'Terror', 'Pós-Apocalíptico'];

/** Compatibilidade: fichas antigas com 'Genérico' continuam aceitas. */
export const SETTINGS = [...SETTINGS_LIVRO, 'Genérico'];

export interface CenarioDef {
  nome: string;
  /** Módulos ligados pelo texto "Ligados" do cenário. */
  modulos: ModuleKey[];
  /** Perícias renomeadas no cenário: chave da perícia → nome no cenário. */
  renomear: Partial<Record<string, string>>;
  regrasEspeciais: string[];
  /** Riqueza base inicial imposta pelo cenário, quando houver (Pós-Apoc: 0). */
  riqueza?: number;
}

export const CENARIOS: CenarioDef[] = [
  {
    nome: 'Fantasia',
    modulos: ['magia', 'culinaria', 'base', 'lacos'],
    renomear: {
      tecnologia: 'Ofícios',
      conduzir: 'Montaria',
      atirar: 'Arremesso',
      medicina: 'Curandeirismo',
    },
    regrasEspeciais: [],
  },
  {
    nome: 'Cyberpunk',
    // "Ligados 25, 27 (nave), 30" — sem Laços, apesar da tabela-resumo.
    modulos: ['cibernetica', 'base', 'dominio'],
    renomear: { conduzir: 'Pilotar' },
    regrasEspeciais: ['Base é a nave do grupo.'],
  },
  {
    nome: 'Terror',
    modulos: ['magia', 'sanidade', 'lacos'],
    renomear: { tecnologia: 'Arqueologia/Ocultismo' },
    regrasEspeciais: [
      'Magia só por rituais.',
      'Estresse sem Laço para apoiar: recuperação leva 2 dias.',
    ],
  },
  {
    nome: 'Pós-Apocalíptico',
    modulos: ['culinaria', 'base', 'lacos'],
    renomear: { tecnologia: 'Gambiarra', medicina: 'Remédio de Sucata' },
    riqueza: 0,
    regrasEspeciais: [
      'Riqueza zerada: escambo por teste oposto.',
      'Para escassez completa, ligue também o Módulo 10 (Estoque do grupo, começa em 2).',
    ],
  },
];

export function cenarioDef(nome: string): CenarioDef | undefined {
  return CENARIOS.find((c) => c.nome === nome);
}

/* ------------------------------------------------------------------ */
/* Módulo 8: interlúdio 1d6 e gerador 3d6; core: gerador 3d6 (VI-B)    */
/* ------------------------------------------------------------------ */

export interface InterludioDef {
  d6: number;
  clima: string;
  pergunta: string;
  efeito: string;
}

/** Tabela de Interlúdio do Módulo 8 (#105). */
export const INTERLUDE_TABLE: InterludioDef[] = [
  {
    d6: 1,
    clima: 'Tranquilo',
    pergunta: 'O caminho está limpo. O que vocês conversam na fogueira?',
    efeito: 'Recupera 1 Fadiga/Estresse.',
  },
  {
    d6: 2,
    clima: 'Clima Hostil',
    pergunta: 'Chove forte / faz um calor insuportável. Quem falha no teste de Vigor (Dif 2) ganha Fadiga.',
    efeito: 'Vigor Dif 2 ou +1 Fadiga.',
  },
  {
    d6: 3,
    clima: 'Rastros',
    pergunta: 'Vocês veem pegadas ou destroços. Querem investigar (Percepção) ou ignorar?',
    efeito: 'Percepção para investigar; a Dif é do narrador.',
  },
  {
    d6: 4,
    clima: 'Viajantes',
    pergunta: 'Um NPC ou grupo cruza o caminho. É amigável, precisando de ajuda ou suspeito?',
    efeito: 'Role a Atitude do NPC.',
  },
  {
    d6: 5,
    clima: 'Beleza / Descoberta',
    pergunta: 'Vocês encontram uma paisagem deslumbrante ou um item inútil, mas fascinante. Quem fica maravilhado?',
    efeito: 'Cena de respiro, sem custo.',
  },
  {
    d6: 6,
    clima: 'Perigo Iminente',
    pergunta: 'Um predador, deslizamento ou patrulha inimiga se aproxima. Teste de Furtividade ou Iniciativa.',
    efeito: 'Furtividade ou Iniciativa; a Dif é do narrador.',
  },
];

const d6 = () => 1 + Math.floor(Math.random() * 6);
const clampDie = (v: number) => Math.min(6, Math.max(1, Math.floor(v) || 1));

export function rolarInterludio(dado: number = d6()): InterludioDef {
  return INTERLUDE_TABLE[clampDie(dado) - 1];
}

/** Gerador de encontro surpresa do Módulo 8 (3d6) — não é o do core (#58). */
export const GERADOR_MODULO8 = {
  tipo: [
    { dados: '1–2', resultado: 'Combate' },
    { dados: '3–4', resultado: 'Desafio Ambiental' },
    { dados: '5–6', resultado: 'Interação Social' },
  ],
  ameaca: [
    { dados: '1–2', resultado: 'Fácil (Ameaça N−1)' },
    { dados: '3–4', resultado: 'Médio (Ameaça N)' },
    { dados: '5–6', resultado: 'Difícil (Ameaça N+2)' },
  ],
  complicacao: [
    'Presos no local',
    'Alguém se machuca',
    'Perderam um item',
    'Ação tem prazo (ex.: 3 turnos)',
    'O inimigo sabe algo que os jogadores querem',
    'O ambiente está mudando',
  ],
};

export interface EncontroModulo8 {
  dados: [number, number, number];
  tipo: string;
  ameaca: string;
  /** Dificuldade equivalente para generateEncounter/targetThreat. */
  dificuldade: 'Fácil' | 'Médio' | 'Difícil';
  complicacao: string;
}

export function gerarEncontroModulo8(dados: [number, number, number] = [d6(), d6(), d6()]): EncontroModulo8 {
  const [a, b, c] = dados.map(clampDie) as [number, number, number];
  const tipo = a <= 2 ? 'Combate' : a <= 4 ? 'Desafio Ambiental' : 'Interação Social';
  const dificuldade = b <= 2 ? 'Fácil' : b <= 4 ? 'Médio' : 'Difícil';
  const ameaca = GERADOR_MODULO8.ameaca[b <= 2 ? 0 : b <= 4 ? 1 : 2].resultado;
  return { dados: [a, b, c], tipo, ameaca, dificuldade, complicacao: GERADOR_MODULO8.complicacao[c - 1] };
}

/**
 * Gerador de inimigo em 30s do core (VI-B): 1º dado arquétipo, 2º subtipo,
 * 3º truque. Diferente do gerador 3d6 do Módulo 8 (#58).
 */
export const GERADOR_CORE_3D6 = {
  arquetipo: [
    { dados: '1–2', resultado: 'Capanga' as Archetype },
    { dados: '3–4', resultado: 'Elite' as Archetype },
    { dados: '5', resultado: 'Chefe' as Archetype },
    { dados: '6', resultado: 'Horda' as Archetype },
  ],
  subtipo: '2º dado escolhe o subtipo do arquétipo (na ordem da tabela, repetindo se passar).',
  truque: '3º dado escolhe o truque (na ordem da lista de truques, repetindo se passar).',
};

export interface InimigoCore3d6 {
  dados: [number, number, number];
  archetype: Archetype;
  /** Índice do subtipo dentro do arquétipo (para buildEnemy seedSubtype). */
  seedSubtype: number;
  subtipo: string;
  trick: string;
}

export function gerarInimigoCore3d6(dados: [number, number, number] = [d6(), d6(), d6()]): InimigoCore3d6 {
  const [a, b, c] = dados.map(clampDie) as [number, number, number];
  const archetype: Archetype = a <= 2 ? 'Capanga' : a <= 4 ? 'Elite' : a === 5 ? 'Chefe' : 'Horda';
  const def = ARCHETYPES.find((x) => x.nome === archetype) ?? ARCHETYPES[1];
  const seedSubtype = (b - 1) % def.subtipos.length;
  return {
    dados: [a, b, c],
    archetype,
    seedSubtype,
    subtipo: def.subtipos[seedSubtype].nome,
    trick: TRICKS[(c - 1) % TRICKS.length],
  };
}

/**
 * Nomes sorteados para inimigos: ferramenta do app, sem fonte nos livros
 * (#140). 'Genérico' existe só para fichas/encontros antigos.
 */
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
