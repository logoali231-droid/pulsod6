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

export interface Specialization {
  id: string;
  /** Perícia em que a especialização vale (+1 dado quando aplicável). */
  skill: string;
  name: string;
}

export interface Loaco {
  id: string;
  name: string;
  value: number;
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
  blindagem: number;
  /** 0 Colado, 1 Perto, 2 Longe, 3 Fugiu. */
  zona: number;
}

export interface Pista {
  id: string;
  text: string;
  achada: boolean;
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
  trick: string;
  weakness: string;
  desc: string;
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
  isPC: boolean;
  characterId?: string;
  info: string;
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
  | 'Regra';

export interface CompendiumEntry {
  id: string;
  name: string;
  category: EntryCategory;
  tags: string[];
  text: string;
  custom: boolean;
}
