import type { CompendiumEntry, Character, Enemy, Encounter, Archetype, ModuleKey } from '../types';
import { ARCHETYPES, TRICKS, WEAKNESSES, NAME_PARTS } from './rules';
import { uid, clamp } from '../lib/dice';
import { emptyPainel } from '../lib/paineis';

let seq = 0;
const e = (
  name: string,
  category: CompendiumEntry['category'],
  tags: string[],
  text: string
): CompendiumEntry => ({
  id: `core_${category}_${++seq}`,
  name,
  category,
  tags,
  text,
  custom: false,
});

export const DEFAULT_ENTRIES: CompendiumEntry[] = [
  // Magias
  e('Detecção', 'Magia', ['1 sucesso', 'ação'], 'Sucessos 1. Sente a presença de magia, armadilhas ou criaturas ocultas em Perto.'),
  e('Escudo Arcano', 'Magia', ['2 sucessos', 'ação'], '+2 de Defesa para si ou para um aliado até o próximo turno.'),
  e('Luz / Ilusão Menor', 'Magia', ['2 sucessos', 'ação'], 'Cria uma imagem do tamanho de uma pessoa ou ilumina uma zona (Longe).'),
  e('Bola de Fogo', 'Magia', ['3 sucessos', 'dano', 'área'], 'Dano 3 (base) + sucessos excedentes em todos na mesma zona. Alvos podem gastar a ação em Defesa Ativa (Acrobacia, Dif 2) para sofrer metade.'),
  e('Cura', 'Magia', ['3 sucessos', 'ritual'], 'Recupera 3 (base) + sucessos excedentes de Vitalidade. Fora de combate exige teste prolongado.'),
  e('Invisibilidade', 'Magia', ['3 sucessos'], '+2 dados em Furtividade. Quebra se o alvo atacar.'),
  e('Controle Mental', 'Magia', ['4 sucessos'], 'O alvo fica Enfeitiçado (atitude muda 2 passos) por 1 cena. Resiste com Vontade.'),
  e('Teleporte', 'Magia', ['5 sucessos'], 'Move-se para outra zona em Perto sem gastar movimento.'),

  // Implantes
  e('Olho Biônico', 'Implante', ['1 espaço'], '+1 dado em Percepção. Visão no escuro.'),
  e('Braço Hidráulico', 'Implante', ['1 espaço', '−1 Presença'], '+1 dado em Luta. Dano desarmado vira 2 (leve).'),
  e('Subderme', 'Implante', ['2 espaços'], 'Redução de Dano 1. Não acumula com armadura física.'),
  e('Interface Neural', 'Implante', ['−1 Presença'], 'Permite hackear sem cabo. +1 dado em Tecnologia.'),
  e('Reflexo Booster', 'Implante', ['−1 Presença'], '+2 de Iniciativa. 1x/combate age antes do primeiro turno mesmo perdendo a iniciativa.'),
  e('Pulmão Sintético', 'Implante', ['1 espaço'], 'Imune a gases e venenos. Aguenta o dobro do tempo sem ar.'),
  e('Pernas de Fibra', 'Implante', ['2 espaços'], '+1 dado em Acrobacia. Salto vertical dobra a altura.'),

  // Armas
  e('Soco / desarmado', 'Arma', ['dano 1'], 'Dano base 1. Zona: corpo a corpo.'),
  e('Faca / arma leve', 'Arma', ['dano 2'], 'Dano base 2. Zona: corpo a corpo.'),
  e('Espada / pistola', 'Arma', ['dano 3'], 'Dano base 3. Espada em corpo a corpo, pistola em Perto.'),
  e('Rifle / machado', 'Arma', ['dano 4'], 'Dano base 4. Rifle em Longe, machado em corpo a corpo.'),
  e('Arma pesada / explosivo', 'Arma', ['dano 5'], 'Dano base 5. Ocupa mais espaço e chama atenção.'),

  // Armaduras
  e('Sem armadura', 'Armadura', ['redução 0'], 'Nenhuma redução de dano.'),
  e('Couro / colete', 'Armadura', ['redução 1', '1 espaço'], 'Redução 1. Leve e discreta.'),
  e('Malha / kevlar', 'Armadura', ['redução 2'], 'Redução 2. Uso cotidiano em zonas perigosas.'),
  e('Placas / tático', 'Armadura', ['redução 3'], 'Redução 3. Pesada, visível, respeitável.'),
  e('Armadura pesada', 'Armadura', ['redução 4+'], 'Redução 4 ou mais. Ocupa 2 espaços e limita mobilidade.'),

  // Itens
  e('Arma de Qualidade', 'Item', ['acesso 3', '2 espaços'], '+1 de Dano. Exemplo: Espada Rúnica.'),
  e('Armadura de Qualidade', 'Item', ['acesso 3', '2 espaços'], '+1 de Redução.'),
  e('Item Tático (óculos/alvo)', 'Item', ['acesso 2', '1 espaço'], 'Truque: Mirar (+2 dados no próximo ataque).'),
  e('Artefato Mágico', 'Item', ['acesso 4', '2 espaços'], 'Truque: Sopro de Fogo (Dano 3 em área, 1x por combate).'),
  e('Implante Raro', 'Item', ['acesso 3', '1 espaço'], 'Truque: Blindagem Reativa (+2 de Defesa no primeiro ataque).'),
  e('Poção de Cura', 'Item', ['consumível', '1 espaço'], 'Recupera 3 de Vitalidade. Destruída após o uso.'),
  e('Estímulo de Combate', 'Item', ['consumível', '1 espaço'], '+2 dados em uma rolagem de ataque.'),
  e('Granada', 'Item', ['consumível', '1 espaço'], 'Dano 4 em todos na mesma zona.'),
  e('Kit de Ferramentas Avançado', 'Item', ['1 espaço'], 'Remove a penalidade de improviso em reparos.'),

  // Inimigos
  e('Horda', 'Inimigo', ['ameaça ½', 'pool 2', 'def 1', 'vit 3'], 'Multidão ou enxame. Duas hordas = Ameaça 1. Não conta sozinha em encontro médio.'),
  e('Capanga', 'Inimigo', ['ameaça 1', 'pool 3', 'def 2', 'vit 5'], 'Obstáculo comum. Use 3 a 4 contra o grupo. Truques: 1.'),
  e('Elite', 'Inimigo', ['ameaça 2', 'pool 5', 'def 3', 'vit 9'], 'Tenente. Use 1 ou 2 contra o grupo. Exige tática. Truques: 2.'),
  e('Chefe', 'Inimigo', ['ameaça 3', 'pool 7', 'def 4', 'vit 14'], 'Vilão do arco. Luta longa. Truques: 3.'),
  e('Lendário', 'Inimigo', ['ameaça 4', 'pool 8', 'def 5', 'vit 20'], 'Boss de campanha. Age duas vezes por rodada. Só morre por dano real. Truques: 4.'),
  e('Ataque em grupo', 'Regra', ['inimigos', 'combate'], 'Quando 2+ inimigos atacam o mesmo alvo na mesma rodada: +1 dado. Com 4+: +2 dados. O perigo é o cerco, não o inimigo sozinho.'),

  // Truques
  ...TRICKS.map((t) => e(t.split(':')[0], 'Truque', ['inimigo'], t)),

  // Regras
  e('Dificuldades', 'Regra', ['teste', 'alvo'], 'Rotina 1 · Média 2 · Difícil 3 · Muito Difícil 4 · Heroico 5 · Sobre-humano 6+. O narrador diz a dificuldade antes da rolagem.'),
  e('Resolução básica', 'Regra', ['pilha', 'd6'], 'Pilha = Atributo + Perícia + Especialização + modificadores. Cada 4–6 é 1 sucesso. Compare com a dificuldade. Nunca role sem risco.'),
  e('Regra do mínimo', 'Regra', ['pilha'], 'A pilha nunca zera: mínimo 1 dado, e só o 6 conta.'),
  e('Limites do pool', 'Regra', ['pilha'], 'Mínimo 1, máximo 12 dados. Acima de 12, cada 2 dados extras viram 1 sucesso automático.'),
  e('Críticos', 'Regra', ['sucesso', 'falha'], 'Sucesso crítico (opcional): 6 = 2 sucessos. Falha crítica: teste falha E pelo menos dois dados mostram 1.'),
  e('Sucesso parcial', 'Regra', ['opcional'], 'Falha por 1 sucesso = sucesso com complicação. Use em investigação, negociação e infiltração. Não use em combate direto.'),
  e('Trabalho em equipe', 'Regra', ['ajuda'], 'O líder rola o teste. Cada ajudante rola só o Atributo contra Dif 2 e dá +1 dado ao líder (máx +2 dados).'),
  e('Setor de empilhamento', 'Regra', ['modificador'], 'Tipos diferentes coexistem. Mesmo tipo e mesmo sinal: vale o maior. Sinais opostos: cancelamento parcial. Fonte duplicada: só uma vale.'),
  e('Combate — ordem', 'Regra', ['rodada'], 'Iniciativa fixa = Agi + Men, do maior para o menor. Cada rodada: 1 ação + 1 movimento. Zonas: corpo a corpo, perto, longe.'),
  e('Dano e cura', 'Regra', ['vit'], 'Dano final = (dano da arma + sucessos excedentes) − redução (mín. 0). Vitalidade nunca fica negativa.'),
  e('Estados', 'Regra', ['vit'], 'Ileso (Vit > Máx/2) · Ferido (2 < Vit ≤ Máx/2, −1 dado) · Grave (0 < Vit ≤ 2, −2 dados) · Caído (Vit 0) · Morrendo (Vit 0 + dano novo, rola Vigor 3 por turno) · Morto (golpe único).'),
  e('Estabilização', 'Regra', ['cura'], 'Medicina (Dif 2), improviso (Dif 3) ou mágica (Dif 3) aplicam a condição Estabilizado. Perde ao sofrer dano ≥ 1 ou após 1 dia sem cura.'),
  e('Recuperação', 'Regra', ['descanso'], 'Descanso curto (1 cena): 1 Vitalidade. Longo (1 noite): Corpo em Vitalidade. Total (1 dia): metade da máxima.'),
  e('Morte instantânea', 'Regra', ['dano'], 'Golpe único mata se o dano final ≥ Vit Máx + Vit atual (alvo com Vit > 0), ou ≥ Vit Máx (alvo em 0). Não é acumulativa.'),
  e('Fadiga', 'Regra', ['viagem'], '0–3. 1 = −1 dado de Corpo · 2 = −1 dado em tudo · 3 = −2 dados e sem correr. Descanso longo remove 1.'),
  e('Estresse', 'Regra', ['sanidade'], '0–5. 1 = −1 social · 2 = −1 em tudo · 3 = fobia ativa · 4 = −2 em tudo e alucinações · 5 = colapso por 1 cena.'),
  e('Interação social', 'Regra', ['atitude'], 'Amistoso Dif 1 · Neutro Dif 2 · Hostil Dif 3. Sucesso sobe 1 passo; 3+ excedentes sobem 2; falha crítica desce 1. Máx 2 passos por cena por NPC.'),
  e('Duelo de argumentos', 'Regra', ['social'], 'Resistência Social = Vontade (PCs). A margem de sucessos reduz a Resistência. Chegou a 0, perdeu o duelo. Alavanca dá +2 dados.'),
  e('Progressão', 'Regra', ['xp'], 'XP por sessão (máx 3). Perícia +1 = 2 XP · Vantagem nova = 3 XP · Remover desvantagem = 3 XP · Atributo 2→3 = 6 XP · 3→4 = 8 XP · 4→5 = 12 XP.'),
  e('Riqueza', 'Regra', ['equipamento'], '0 Miserável · 1 Pobre · 2 Médio · 3 Rico · 4 Abastado. Acesso ≤ Riqueza é automático; Acesso = Riqueza + 1 exige teste (Pre + Saber, Dif 2).'),
  e('Inventário', 'Regra', ['carga'], 'Espaços = Corpo + 3. Arma pequena 1, média 2, pesada 3; armadura leve 1, pesada 2; kit 1. Sobrecarga: −1 dado em Agi/Corpo.'),
  e('Calibragem de encontro', 'Regra', ['mestre'], 'Some a Ameaça de todos os inimigos. Trivial = N/2 · Fácil = N − 1 · Médio = N · Difícil = N + 2 · Letal = N + 4 · Terror = N + 6.'),
  e('Gerador de inimigo (3d6)', 'Regra', ['mestre', 'sorteio'], '1º dado: tipo de desafio (1–2 combate, 3–4 ambiente, 5–6 social). 2º dado: dificuldade. 3º dado: arquétipo (1–2 capanga, 3–4 elite, 5–6 chefe).'),
  e('Zonas e armas', 'Regra', ['combate'], 'Usar arma 1 zona além da ideal: −1 dado. Duas zonas: −2 dados. Sair de corpo a corpo exige Acrobacia/Furtividade (2).'),
  e('Ações táticas', 'Regra', ['combate'], 'Defender totalmente: +2 Defesa · Mirar: +2 dados no próximo ataque · Ajudar: Dif 2 = +1 dado a um aliado · Mover: 1 zona.'),
];

/** Inimigo a partir do arquétipo + subtipo (Parte VI-B). */
export function buildEnemy(
  archetype: Archetype,
  opts: { name?: string; setting?: string; trick?: string; weakness?: string; seedSubtype?: number; reduction?: number } = {}
): Enemy {
  const base = ARCHETYPES.find((a) => a.nome === archetype) ?? ARCHETYPES[1];
  const subIndex = opts.seedSubtype ?? Math.floor(Math.random() * base.subtipos.length);
  const sub = base.subtipos[subIndex];
  const mods = sub.mods;
  const pool = clamp(base.pool + (mods.pool ?? 0), 1, 10);
  const defesa = clamp(base.defesa + (mods.defesa ?? 0), 1, 6);
  const vit = clamp(base.vit + (mods.vit ?? 0), 1, 30);

  let setting = opts.setting ?? 'Genérico';
  if (!NAME_PARTS[setting]) setting = 'Genérico';
  const parts = NAME_PARTS[setting];
  const autoName = `${parts.prefix[Math.floor(Math.random() * parts.prefix.length)]} ${parts.noun[Math.floor(Math.random() * parts.noun.length)]}`;

  return {
    id: uid('enemy'),
    name: opts.name ?? autoName,
    archetype,
    subtype: sub.nome,
    pool,
    defesa,
    vit,
    vitMax: vit,
    ameaca: base.ameaca,
    trick: opts.trick ?? TRICKS[Math.floor(Math.random() * TRICKS.length)],
    weakness: opts.weakness ?? WEAKNESSES[Math.floor(Math.random() * WEAKNESSES.length)],
    desc: `${sub.nome} ${archetype.toLowerCase()} · Pool ${pool} · Defesa ${defesa} · Vitalidade ${vit}`,
  };
}

const THREAT_COST: Record<Archetype, number> = {
  Horda: 0.5,
  Capanga: 1,
  Elite: 2,
  Chefe: 3,
  Lendário: 4,
};

export function targetThreat(pcCount: number, difficultyName: string): number {
  const n = Math.max(1, pcCount);
  switch (difficultyName) {
    case 'Trivial':
      return Math.max(0.5, Math.round((n / 2) * 2) / 2);
    case 'Fácil':
      return Math.max(0.5, n - 1);
    case 'Médio':
      return n;
    case 'Difícil':
      return n + 2;
    case 'Letal':
      return n + 4;
    case 'Terror':
      return n + 6;
    default:
      return n;
  }
}

export function generateEncounter(
  pcCount: number,
  difficulty: string,
  setting: string,
  name?: string
): Encounter {
  const target = targetThreat(pcCount, difficulty);
  let remaining = target;
  const enemies: Enemy[] = [];
  const counts: Record<string, number> = {};

  // Ordem: usa o maior arquétipo que caiba, com variedade.
  const order: Archetype[] =
    difficulty === 'Terror' || difficulty === 'Letal'
      ? ['Lendário', 'Chefe', 'Elite', 'Capanga', 'Horda']
      : ['Chefe', 'Lendário', 'Elite', 'Capanga', 'Horda'];

  let guard = 0;
  while (remaining > 0 && guard++ < 30) {
    const options = order.filter(
      (a) => THREAT_COST[a] <= remaining && (counts[a] ?? 0) < (a === 'Horda' ? 4 : 2)
    );
    if (!options.length) {
      if (remaining >= 0.5) {
        remaining -= 0.5;
        enemies.push(buildEnemy('Horda', { setting }));
        counts.Horda = (counts.Horda ?? 0) + 1;
        continue;
      }
      break;
    }
    // favorece o topo da lista sem ser determinístico
    const pick = options[Math.random() < 0.72 ? 0 : Math.floor(Math.random() * options.length)];
    enemies.push(buildEnemy(pick as Archetype, { setting }));
    counts[pick] = (counts[pick] ?? 0) + 1;
    remaining = Math.round((remaining - THREAT_COST[pick]) * 2) / 2;
  }

  // Regra de variedade: nunca todos iguais.
  if (enemies.length >= 3 && new Set(enemies.map((x) => x.archetype)).size === 1) {
    enemies[enemies.length - 1] = buildEnemy('Horda', { setting });
  }

  const threat = enemies.reduce((sum, x) => sum + x.ameaca, 0);

  return {
    id: uid('enc'),
    name: name?.trim() || `Encontro ${difficulty} · ${setting}`,
    difficulty,
    target,
    threat,
    enemies,
    objective: '',
    obstacle: '',
    consequence: '',
    complication: '',
    createdAt: Date.now(),
  };
}

export function newCharacter(partial: Partial<Character> = {}): Character {
  return {
    id: uid('pc'),
    name: 'Novo personagem',
    concept: '',
    setting: 'Genérico',
    wealth: 2,
    npc: false,
    inParty: true,
    templateId: 'pulso',
    attrs: { corpo: 2, agilidade: 2, mente: 2, presenca: 2 },
    skills: {},
    advantages: [],
    disadvantages: [],
    vit: 9,
    vitMaxOverride: null,
    fadiga: 0,
    estresse: 0,
    estabilizado: false,
    inconsciente: false,
    morrendo: false,
    weapon: '',
    weaponDano: 0,
    weaponEspacos: 0,
    armor: '',
    armorReducao: 0,
    armorEspacos: 0,
    items: [],
    specializations: [],
    lacos: [],
    lacosTemp: 0,
    rituals: [],
    paineis: emptyPainel(),
    modules: {},
    moduleValues: {},
    custom: [],
    xp: 0,
    sessions: 0,
    notes: '',
    ...partial,
  };
}

/** Liga os módulos antigos (5 fixos) no formato novo de 15 módulos. */
export function migrateCharacter(raw: Character): Character {
  const paineis = raw.paineis
    ? {
        ...emptyPainel(),
        ...raw.paineis,
        base: { ...emptyPainel().base, ...(raw.paineis.base ?? {}) },
        dominio: { ...emptyPainel().dominio, ...(raw.paineis.dominio ?? {}) },
        veiculo: { ...emptyPainel().veiculo, ...(raw.paineis.veiculo ?? {}) },
        pistas: raw.paineis.pistas ?? [],
        relogios: raw.paineis.relogios ?? [],
        receitas: raw.paineis.receitas ?? [],
        comida: raw.paineis.comida ?? 0,
      }
    : emptyPainel();

  const base: Character = {
    ...raw,
    specializations: raw.specializations ?? [],
    rituals: raw.rituals ?? [],
    paineis,
  };
  const legacy = (raw.modules ?? {}) as unknown as Record<string, unknown>;
  const novos: Partial<Record<ModuleKey, boolean>> = {};
  const valores: Partial<Record<ModuleKey, number>> = {};

  const ON: Record<string, ModuleKey> = {
    magia: 'magia',
    cyber: 'cibernetica',
    sanidade: 'sanidade',
    base: 'base',
    dominio: 'dominio',
  };
  const VAL: Record<string, ModuleKey> = {
    mistica: 'magia',
    implantes: 'cibernetica',
    baseNivel: 'base',
    dominioNivel: 'dominio',
  };

  const temAntigo = [...Object.keys(ON), ...Object.keys(VAL)].some((k) => k in legacy);
  if (!temAntigo) {
    return { ...base, modules: raw.modules ?? {}, moduleValues: raw.moduleValues ?? {} };
  }

  for (const [antigo, key] of Object.entries(ON)) {
    if (legacy[antigo] === true) novos[key] = true;
  }
  for (const [antigo, key] of Object.entries(VAL)) {
    const v = legacy[antigo];
    if (typeof v === 'number' && v > 0) valores[key] = v;
  }

  // Módulos que já existiam guardavam só um número: leva esse valor para o painel novo.
  const migrado: Character = { ...base, modules: novos, moduleValues: { ...valores, ...(raw.moduleValues ?? {}) } };
  const veiculo = { ...migrado.paineis.veiculo, integridade: migrado.moduleValues.veiculos ?? migrado.paineis.veiculo.integridade };
  const relogios = migrado.paineis.relogios.length
    ? migrado.paineis.relogios
    : ([
        ['fluxo', 'Relógio de tensão'],
        ['espionagem', 'Alarme'],
        ['investigacao', 'Mistério principal'],
      ] as const)
        .filter(([key]) => migrado.moduleValues[key as ModuleKey] !== undefined)
        .map(([key, name]) => ({ id: uid('clk'), module: key, name, value: migrado.moduleValues[key as ModuleKey] ?? 0 }));
  return { ...migrado, paineis: { ...migrado.paineis, veiculo, relogios } };
}

export function demoCharacter(): Character {
  return newCharacter({
    name: 'Kara Vex',
    concept: 'Contrabandista espacial com dívidas e um coração maior que o bom senso',
    setting: 'Cyberpunk',
    wealth: 2,
    attrs: { corpo: 2, agilidade: 4, mente: 3, presenca: 3 },
    skills: { atirar: 3, furtividade: 2, persuasao: 2, tecnologia: 2, percepcao: 1 },
    advantages: ['Reflexos Rápidos'],
    disadvantages: ['Dívida com a Helix'],
    vit: 9,
    weapon: 'Pistola',
    weaponDano: 3,
    weaponEspacos: 1,
    armor: 'Jaqueta Reforçada',
    armorReducao: 1,
    armorEspacos: 1,
    items: [{ id: uid('item'), name: 'Kit de Arrombamento', spaces: 1 }],
    specializations: [{ id: uid('spec'), skill: 'atirar', name: 'Pistolas' }],
    lacos: [{ id: uid('laco'), name: 'Ivo Sarn', value: 2 }],
    lacosTemp: 1,
    modules: { cibernetica: true },
    moduleValues: { cibernetica: 1 },
    xp: 4,
    sessions: 3,
    notes: 'Exemplo do corebook. Ajuste à vontade.',
  });
}
