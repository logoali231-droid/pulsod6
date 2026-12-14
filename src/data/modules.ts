import type { Character, ModuleKey } from '../types';
import { implantLimit } from '../lib/rules';

export type { ModuleKey };

export interface ModuleDef {
  key: ModuleKey;
  n: number;
  name: string;
  icon: string;
  summary: string;
  rules: string[];
  value?: {
    label: string;
    max: number;
    hint: (c: Character) => string;
  };
}

export const MODULES: ModuleDef[] = [
  {
    key: 'magia',
    n: 1,
    name: 'Magia e Oculto',
    icon: '🔮',
    summary: 'Conjurar sem mana, pagando com risco.',
    rules: [
      'Pilha = Mente + Mística. Em combate custa 1 ação; fora dele é ritual (teste prolongado).',
      'Escala: 1 sucesso percebe o oculto, 3 dá dano direto, 5+ abre portais.',
      'Falha crítica cobra preço: 1d3 de Vitalidade, eco distorcido ou +1 Estresse.',
    ],
    value: {
      label: 'Mística',
      max: 5,
      hint: (c) => `pilha ${c.attrs.mente + (c.moduleValues?.magia ?? 0)}d6`,
    },
  },
  {
    key: 'cibernetica',
    n: 2,
    name: 'Cibernética e Hackeamento',
    icon: '🦾',
    summary: 'Implantes, limite pelo corpo e invasão de sistemas.',
    rules: [
      'Limite de implantes = Corpo − 1.',
      'Cada implante custa 1–2 espaços de inventário ou −1 Presença.',
      'Hackear usa Tecnologia: teste oposto, teste prolongado ou contra a Riqueza do alvo.',
    ],
    value: {
      label: 'Implantes',
      max: 10,
      hint: (c) => `limite ${implantLimit(c)}`,
    },
  },
  {
    key: 'sanidade',
    n: 3,
    name: 'Sanidade, Horror e Traumas',
    icon: '🧠',
    summary: 'Estresse de 0 a 5, fobias e colapso.',
    rules: [
      'Presença de algo terrível pede teste de Vontade: Estranho 1 até Cósmico 5.',
      'Falhar dá +1 Estresse (+2 na falha crítica).',
      'Estresse 2: −1 dado em tudo. Estresse 5: colapso por 1 cena.',
    ],
  },
  {
    key: 'lacos',
    n: 4,
    name: 'Relacionamentos e Laços',
    icon: '🤝',
    summary: 'Vínculos que salvam a pele do grupo.',
    rules: [
      'Cada Laço vale 0–3. Total máximo = Presença + 1.',
      'Gastar 1 ponto dá Apoio (+1 dado), Presença Protetora (medo sem rolar) ou Sacrifício (metade do dano).',
      'Recupera 1 ponto por sessão ou por descanso longo com aquele aliado.',
    ],
  },
  {
    key: 'culinaria',
    n: 5,
    name: 'Culinária, Alquimia e Sustento',
    icon: '🍲',
    summary: 'Comida, elixires e o preço da fome.',
    rules: [
      'Cozinhar usa Sobrevivência e elixires usam Medicina, dificuldade 2–4.',
      'Sucesso remove 1 Fadiga. 3+ excedentes dão +1 dado de Vigor.',
      'Falha crítica intoxica: −1 Corpo por 1 Período.',
    ],
    value: {
      label: 'Elixires',
      max: 5,
      hint: () => 'cada um ocupa 1 espaço',
    },
  },
  {
    key: 'base',
    n: 6,
    name: 'Base e Crafting',
    icon: '🏠',
    summary: 'Refúgio com nível, ativos e oficina.',
    rules: [
      'Base tem Nível 0–3 e 4 ativos: Defesa, Recurso, Oficina e Alcance (0–4).',
      'A base rola 3 dados + o nível do ativo, com 1 ação por Período.',
      'Crafting usa Tecnologia, dificuldade 2–5. 3+ excedentes dão +1 qualidade.',
    ],
    value: {
      label: 'Nível',
      max: 3,
      hint: () => 'ativos até o nível + 1',
    },
  },
  {
    key: 'dominio',
    n: 7,
    name: 'Domínio e Organização',
    icon: '👑',
    summary: 'Comandar uma facção, guilda ou reino.',
    rules: [
      'Organização tem Nível de Poder 0–4 e rola o Poder como pilha.',
      'Ativos: Agentes, Bens, Influência e Recursos (0–4).',
      'Ações: Expandir, Consolidar, Diplomar, Atacar, Defender, Recrutar.',
    ],
    value: {
      label: 'Poder',
      max: 4,
      hint: () => 'ação normal pede 2 sucessos',
    },
  },
  {
    key: 'fluxo',
    n: 8,
    name: 'Fluxo do Jogo: Encontros e Intervalos',
    icon: '🎬',
    summary: 'Interlúdios, encontro em 3d6 e relógio de tensão.',
    rules: [
      'Intervalo: role 1d6 e faça a pergunta do clima da jornada.',
      'Encontro surpresa: 3d6 para o quê, a ameaça e a complicação.',
      'Relógio de 0 a 6: falha crítica marca 2, 3+ excedentes apagam 1.',
    ],
    value: {
      label: 'Relógio',
      max: 6,
      hint: () => 'cheio = o evento ruim acontece',
    },
  },
  {
    key: 'negociacao',
    n: 9,
    name: 'Negociação, Diplomacia e Negócios',
    icon: '💼',
    summary: 'Riqueza como alavancagem, contratos e aquisições.',
    rules: [
      'Suborno com 1 nível de Riqueza temporária dá +2 dados no teste social.',
      'Riqueza maior que a do NPC dá +1 dado de graça. Baixar 1 nível compra um sucesso automático.',
      'Quebrar um contrato custa o Laço e rende uma Marca.',
    ],
  },
  {
    key: 'sobrevivencia',
    n: 10,
    name: 'Sobrevivência e Escassez',
    icon: '🏜️',
    summary: 'Sem dinheiro: estoque, clima e doença.',
    rules: [
      'Riqueza é ignorada. Tudo vira Estoque (0–4), que cai 1 por dia de viagem.',
      'Clima pede teste de Vigor: ameno 1 até letal 4. Falha dá 1 Fadiga.',
      'Sem Estoque não há descanso: a Fadiga não sai.',
    ],
    value: {
      label: 'Estoque',
      max: 4,
      hint: () => 'gasto por dia de viagem',
    },
  },
  {
    key: 'veiculos',
    n: 11,
    name: 'Veículos e Combate Veicular',
    icon: '🚀',
    summary: 'Naves, carros e montarias com regras próprias.',
    rules: [
      'Veículo tem Integridade (3–20), Blindagem (1–4) e Manobrabilidade.',
      'Perseguição em zonas: Colado, Perto, Longe e Fugiu, com teste oposto de Conduzir.',
      'Integridade 0: o veículo para, e o piloto toma metade do dano.',
    ],
    value: {
      label: 'Integridade',
      max: 20,
      hint: () => 'carro 3, nave 20',
    },
  },
  {
    key: 'poderes',
    n: 12,
    name: 'Poderes Sobre-humanos e Mutações',
    icon: '⚡',
    summary: 'Voar, ler mentes e pagar o preço.',
    rules: [
      'Pilha = atributo base (Corpo ou Mente) + Foco. Custa 1 ação.',
      'Escala de 1 (truque) a 5+ (divino).',
      'Falhar custa 1 Fadiga ou 1 Estresse. A cada 2 níveis, escolha uma mutação.',
    ],
    value: {
      label: 'Foco',
      max: 5,
      hint: (c) => `pilha ${Math.max(c.attrs.corpo, c.attrs.mente) + (c.moduleValues?.poderes ?? 0)}d6`,
    },
  },
  {
    key: 'investigacao',
    n: 13,
    name: 'Investigação e Mistério',
    icon: '🔍',
    summary: 'Regra dos três, pistas e o quadro de dedução.',
    rules: [
      'Três pistas para cada conclusão importante.',
      'Falha ainda entrega a pista, mas com uma complicação.',
      '3+ excedentes dão um detalhe extra. Eureka: gaste 1 Vontade ou ganhe 1 Estresse.',
    ],
    value: {
      label: 'Pistas',
      max: 6,
      hint: () => 'anote as pistas na ficha',
    },
  },
  {
    key: 'espionagem',
    n: 14,
    name: 'Espionagem, Infiltração e Furto',
    icon: '🕵️',
    summary: 'Relógio de alarme, disfarces e extração.',
    rules: [
      'Cada falha soma 1 no Relógio de Alarme (0–6). Ao 6, vem o lockdown.',
      'Disfarce: Presença + Enganação contra a Percepção do guarda. Item real dá +2 dados.',
      'Arrombar ou hackear pede 3 sucessos. 3+ excedentes: sem rastros.',
    ],
    value: {
      label: 'Alarme',
      max: 6,
      hint: () => '6 = fuga forçada',
    },
  },
  {
    key: 'sangue',
    n: 15,
    name: 'Magia de Sangue e Corrupção',
    icon: '🩸',
    summary: 'A magia funciona sempre. O preço é o corpo.',
    rules: [
      'Conjura sem rolar: paga 1d3 de Vitalidade, 1 Estresse ou 1 Corrupção.',
      'Corrupção 1–2: +1 de dano ou cura. Corrupção 3–4: magias proibidas e −1 em testes sociais.',
      'Corrupção 5: o personagem vira NPC vilão.',
    ],
    value: {
      label: 'Corrupção',
      max: 5,
      hint: () => 'nunca desce sozinha',
    },
  },
];

export function moduleDef(key: ModuleKey): ModuleDef | undefined {
  return MODULES.find((m) => m.key === key);
}

export function isModuleOn(c: Character, key: ModuleKey): boolean {
  return c.modules?.[key] === true;
}

export function moduleValue(c: Character, key: ModuleKey): number {
  return c.moduleValues?.[key] ?? 0;
}

export function activeModules(c: Character): ModuleDef[] {
  return MODULES.filter((m) => isModuleOn(c, m.key));
}

/** Chips curtos para o cartão e o topo da ficha. */
export function moduleChips(c: Character): { key: ModuleKey; icon: string; text: string }[] {
  return activeModules(c).map((m) => {
    let text = `${m.n}. ${m.name}`;
    if (m.key === 'sanidade') text = `Sanidade · Estresse ${c.estresse}`;
    else if (m.value) {
      const v = moduleValue(c, m.key);
      if (v > 0) text = `${m.name} ${v}`;
    }
    return { key: m.key, icon: m.icon, text };
  });
}
