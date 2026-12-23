export type AttrKey = 'corpo' | 'agilidade' | 'mente' | 'presenca';

export interface Attrs {
  corpo: number;
  agilidade: number;
  mente: number;
  presenca: number;
}

export interface SkillDef {
  key: string;
  name: string;
  attr: AttrKey;
}

export interface CustomField {
  id: string;
  label: string;
  value: string;
}

/**
 * Módulo criado pelo mestre (homebrew). A chave evita colisão com os
 * módulos oficiais e serve de id na ficha e na editação.
 */
export interface CustomModule {
  key: string;
  name: string;
  icon?: string;
  summary: string;
  rules: string[];
  /**
   * Opcional: chip de valor na ficha (ex.: nível de um módulo homebrew).
   */
  value?: CustomModuleValue;
}

export interface CustomModuleValue {
  label: string;
  max: number;
  hint?: (c: Character) => string;
}

export type CustomModuleDef = CustomModule;

export function isCustomModule(m: unknown): m is CustomModule {
  return typeof m === 'object' && m !== null && typeof (m as any).key === 'string' && Array.isArray((m as any).rules);
}

export interface Specialization {
  id: string;
  /** Perícia em que a especialização vale (+1 dado quando aplicável). */
  skill: string;
  name: string;
}

export interface Loaco {
  id: string;
  name: string;
  /** Nível do Laço (0–3). Sobe por eventos na ficção, não por sessão. */
  value: number;
  /** Pontos gastáveis deste Laço; teto = nível. Recupera 1 por sessão. */
  points?: number;
}

export interface Implante {
  id: string;
  name: string;
  /** 1 ou 2 (upgrade custa 3 XP). */
  nivel: number;
  /** Custo da tabela do Módulo 2: espaços ocupados… */
  espacos: number;
  /** …ou perda de Presença (0 ou 1), conforme a tabela. */
  presenca: number;
}

export interface Contrato {
  id: string;
  texto: string;
  /** 'simples' = Laço 1; 'garantia' = Ativo empenhado. */
  tipo: 'simples' | 'garantia';
  garantia: string;
  quebrado: boolean;
}

export interface SheetTemplate {
  id: string;
  name: string;
  fields: { id: string; label: string }[];
}

export interface AtivosBase {
  defesa: number;
  recurso: number;
  oficina: number;
  alcance: number;
}

export interface AtivosDominio {
  agentes: number;
  bens: number;
  influencia: number;
  recursos: number;
}

export interface BaseState {
  ativos: AtivosBase;
  fila: { id: string; label: string; done: boolean }[];
}

export interface DominioState {
  ativos: AtivosDominio;
  /** Ações já usadas neste Período (6 no total). */
  periodo: string[];
}

export interface VeiculoState {
  nome: string;
  integridade: number;
  integridadeMax: number;
  /** 1–4 (Módulo 11). */
  blindagem: number;
  /** Soma ao Conduzir do piloto (montaria ágil: +1). */
  manobrabilidade: number;
  /** 0 Colado, 1 Perto, 2 Longe, 3 Fugiu. */
  zona: number;
}

export interface Pista {
  id: string;
  text: string;
  achada: boolean;
  /** Conclusão que a pista sustenta (Regra dos Três: 3 por conclusão). */
  conclusao?: string;
}

export interface Relogio {
  id: string;
  /** Módulo dono do relógio (investigacao, espionagem, fluxo). */
  module: ModuleKey;
  name: string;
  /** 0 a 6. */
  value: number;
}

export interface PainelState {
  base: BaseState;
  dominio: DominioState;
  veiculo: VeiculoState;
  pistas: Pista[];
  relogios: Relogio[];
  receitas: string[];
  /** Reserva de comida: 0 = +1 Fadiga por dia. */
  comida: number;
}

/**
 * Estado da mesa/grupo (não de um personagem): recursos que os livros tratam
 * como do grupo — Reserva de comida, Estoque, relógios, Base, Domínio,
 * veículo, pistas e contratos. Persistido em `pulso.party.v1`; na primeira
 * abertura é semeado a partir dos painéis antigos das fichas.
 */
export interface PartyState {
  /** Reserva de comida do grupo (0–4). 0 = +1 Fadiga/dia. */
  comida: number;
  /** Estoque de suprimentos do grupo (0–4, Módulo 10). */
  estoque: number;
  relogios: Relogio[];
  pistas: Pista[];
  base: BaseState & { nivel: number };
  dominio: DominioState & { poder: number };
  veiculo: VeiculoState;
  contratos: Contrato[];
  /** Módulos ligados na mesa (escolha de cenário), além dos da ficha. */
  modules: Partial<Record<ModuleKey, boolean>>;
  /** Regras opcionais do core ligadas na mesa. */
  sucessoParcial: boolean;
  criticoSeis: boolean;
}

export type ModuleKey =
  | 'magia'
  | 'cibernetica'
  | 'sanidade'
  | 'lacos'
  | 'culinaria'
  | 'base'
  | 'dominio'
  | 'fluxo'
  | 'negociacao'
  | 'sobrevivencia'
  | 'veiculos'
  | 'poderes'
  | 'investigacao'
  | 'espionagem'
  | 'sangue';

export interface Character {
  id: string;
  name: string;
  concept: string;
  setting: string;
  wealth: number;
  /** Riqueza Temporária (tesouro gastável, §20.1). */
  wealthTemp: number;
  /** Área do Saber: Ciências, Humanas ou Técnica (ficha §38). */
  saberArea: string;
  npc: boolean;
  inParty: boolean;
  templateId: string;
  attrs: Attrs;
  skills: Record<string, number>;
  advantages: string[];
  disadvantages: string[];
  vit: number;
  vitMaxOverride: number | null;
  fadiga: number;
  estresse: number;
  estabilizado: boolean;
  inconsciente: boolean;
  morrendo: boolean;
  morto: boolean;
  doente: boolean;
  /** Marca social (contrato quebrado/falência): −1 em testes sociais até ser limpa na ficção. */
  marca: boolean;
  fobia: string;
  /** Atitude e Resistência Social quando a ficha é um NPC (§22). */
  atitude: string;
  resistenciaSocial: number | null;
  zona: string;
  weapon: string;
  weaponDano: number;
  weaponEspacos: number;
  armor: string;
  armorReducao: number;
  armorEspacos: number;
  items: { id: string; name: string; spaces: number }[];
  /** Até 2 áreas de domínio que dão +1 dado quando aplicáveis. */
  specializations: Specialization[];
  lacos: Loaco[];
  lacosTemp: number;
  /** Rituais conhecidos, comprados com XP no módulo de Magia. */
  rituals: string[];
  /** Poderes conhecidos (Módulo 12) e atributo base do Foco. */
  poderes: string[];
  poderAttr: 'corpo' | 'mente';
  /** Implantes instalados (Módulo 2); o contador antigo vira esta lista. */
  implantes: Implante[];
  /** Elixires carregados (Módulo 5), 1 espaço cada. */
  elixires: string[];
  /** Tipo de cada desvantagem, para custo de remoção (trauma = 5 XP). */
  disadvantageKinds: Record<string, 'criacao' | 'adquirida' | 'temporaria' | 'trauma'>;
  /** Painéis com mais de um número: Base, Domínio, Veículo, pistas, relógios, cozinha. */
  paineis: PainelState;
  /** Módulos opcionais ligados neste personagem. */
  modules: Partial<Record<ModuleKey, boolean>>;
  /** Valor de cada módulo ligado (Mística, Implantes, Nível, Estoque…). */
  moduleValues: Partial<Record<ModuleKey, number>>;
  custom: CustomField[];
  xp: number;
  sessions: number;
  notes: string;
}

export type Archetype = 'Horda' | 'Capanga' | 'Elite' | 'Chefe' | 'Lendário';

export interface Enemy {
  id: string;
  name: string;
  archetype: Archetype;
  subtype: string;
  pool: number;
  /** Iniciativa própria. Inimigo não tem atributos; sem este campo o combate usa o pool como aproximação. */
  init?: number;
  defesa: number;
  vit: number;
  vitMax: number;
  ameaca: number;
  /** Truques conforme o arquétipo (Horda 0 … Lendário 4). */
  tricks: string[];
  /** Legado: primeiro truque, para encontros salvos antigos. */
  trick: string;
  /** Fraqueza é opcional no livro; '' = nenhuma. */
  weakness: string;
  reducao: number;
  especialidade: string;
  desc: string;
  /** Nomes das magias do compêndio que este inimigo conhece. */
  magias?: string[];
}

export interface Encounter {
  id: string;
  name: string;
  difficulty: string;
  target: number;
  threat: number;
  enemies: Enemy[];
  objective: string;
  obstacle: string;
  consequence: string;
  complication: string;
  tipo: string;
  atos: { ato1: string; ato2: string; ato3: string };
  createdAt: number;
}

export interface Combatant {
  id: string;
  name: string;
  init: number;
  vit: number;
  vitMax: number;
  defesa: number;
  pool: number;
  ameaca: number;
  reducao: number;
  conditions: string[];
  /** Rodadas restantes de cada condição (ausente = até remover). */
  conditionTimers?: Record<string, number>;
  /** Magias conhecidas (inimigos configurados no encontro). */
  magias?: string[];
  isPC: boolean;
  characterId?: string;
  info: string;
  zona: string;
  acaoUsada: boolean;
  movimentoUsado: boolean;
  /** Bônus temporários: Defender Totalmente/Escudo Arcano e Mirar/Ajudar. */
  bonusDefesa: number;
  bonusAtaque: number;
  estabilizado: boolean;
  inconsciente: boolean;
  morrendo: boolean;
  morto: boolean;
  /** Id do inimigo de origem, para não importar a mesma ficha 2×. */
  enemyId?: string;
  /** Ações por rodada (Lendário: 2). */
  acoesPorRodada: number;
  acoesRestantes: number;
}

export interface Combat {
  id: string;
  name: string;
  round: number;
  turn: number;
  combatants: Combatant[];
  log: string[];
}



export type EntryCategory =
  | 'Magia'
  | 'Implante'
  | 'Arma'
  | 'Armadura'
  | 'Item'
  | 'Inimigo'
  | 'Truque'
  | 'Vantagem'
  | 'Regra';

export interface CompendiumEntry {
  id: string;
  name: string;
  category: EntryCategory;
  tags: string[];
  text: string;
  custom: boolean;
  /** Campos estruturados do homebrew para reabrir o formulário; o texto salvo continua em `text`. */
  fields?: Record<string, string | number | boolean | string[]>;
}
