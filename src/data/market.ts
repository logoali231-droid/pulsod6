/**
 * Mercado, tesouro e Riqueza Temporária — Corebook §20/§20.1.
 *
 * Degraus de aquisição (§20): Acesso ≤ Riqueza−2 automático;
 * Acesso = Riqueza−1 ou Riqueza automático (1× — adotado: 1 item daquele
 * degrau por Período, DECISOES #8); Acesso = Riqueza+1 teste
 * (Presença + Saber, Dif 2); Acesso ≥ Riqueza+2 fora do alcance.
 * A vantagem Recursos soma +1 na Riqueza base efetiva.
 *
 * O catálogo só traz itens com base nos livros: tabela de itens de tesouro
 * (§20.1, com Acesso/espaços) e consumíveis (§20.1, 1 espaço, sem Acesso
 * declarado — `acesso: null`, o narrador define). Nada de moeda: tesouro é
 * Riqueza Temporária 1–4 conforme a fonte.
 */

export interface MarketItem {
  name: string;
  /** null = o livro não declara Acesso (consumíveis); narrador define. */
  acesso: number | null;
  spaces: number;
  note: string;
  categoria: 'qualidade' | 'tatico' | 'artefato' | 'implante' | 'consumivel';
}

export const MARKET: MarketItem[] = [
  // Tabela de Itens de Tesouro (§20.1)
  { name: 'Arma de Qualidade', acesso: 3, spaces: 2, note: '+1 Dano (ex.: Espada Rúnica). Qualidade também pode ser −1 espaço ocupado', categoria: 'qualidade' },
  { name: 'Armadura de Qualidade', acesso: 3, spaces: 2, note: '+1 Redução', categoria: 'qualidade' },
  { name: 'Item Tático (óculos/alvo)', acesso: 2, spaces: 1, note: 'Truque: Mirar (+2 dados no próximo ataque)', categoria: 'tatico' },
  { name: 'Artefato Mágico', acesso: 4, spaces: 2, note: 'Truque: Sopro de Fogo (Dano 3 em área, 1×/combate)', categoria: 'artefato' },
  { name: 'Implante Raro', acesso: 3, spaces: 1, note: 'Truque: Blindagem Reativa (+2 Defesa no primeiro ataque)', categoria: 'implante' },
  // Consumíveis (§20.1): 1 espaço, destruídos após o uso, sem Acesso no livro
  { name: 'Poção de Cura', acesso: null, spaces: 1, note: 'Recupera 3 de Vitalidade', categoria: 'consumivel' },
  { name: 'Estímulo de Combate', acesso: null, spaces: 1, note: '+2 dados numa rolagem de ataque', categoria: 'consumivel' },
  { name: 'Granada', acesso: null, spaces: 1, note: 'Dano 4 em todos na mesma zona', categoria: 'consumivel' },
  { name: 'Kit de Ferramentas Avançado', acesso: null, spaces: 1, note: 'Remove a penalidade de improviso', categoria: 'consumivel' },
];

export type AcessoDegrau = 'automatico' | 'automatico-uma-vez' | 'teste' | 'fora' | 'indefinido';

/** Riqueza base efetiva: base + 1 se tiver a vantagem Recursos (teto 4). */
export function riquezaEfetiva(riquezaBase: number, vantagens: string[] = []): number {
  const recursos = vantagens.some((v) => v.trim().toLowerCase() === 'recursos') ? 1 : 0;
  return Math.min(4, Math.max(0, Math.floor(riquezaBase) || 0) + recursos);
}

export function acessoPorRiqueza(riqueza: number, acesso: number): AcessoDegrau {
  if (acesso <= riqueza - 2) return 'automatico';
  if (acesso <= riqueza) return 'automatico-uma-vez';
  if (acesso === riqueza + 1) return 'teste';
  return 'fora';
}

export function acessoDegrau(riqueza: number, item: MarketItem): AcessoDegrau {
  if (item.acesso === null) return 'indefinido';
  return acessoPorRiqueza(riqueza, item.acesso);
}

export function acessoTexto(
  riqueza: number,
  item: MarketItem,
  opts: { vantagens?: string[]; jaUsouUmaVez?: boolean } = {}
): string {
  const efetiva = riquezaEfetiva(riqueza, opts.vantagens);
  switch (acessoDegrau(efetiva, item)) {
    case 'automatico':
      return 'automático';
    case 'automatico-uma-vez':
      return opts.jaUsouUmaVez
        ? 'automático (1×/Período já usado)'
        : 'automático (1×/Período)';
    case 'teste':
      return 'teste Presença + Saber (Dif 2)';
    case 'fora':
      return 'fora de alcance';
    default:
      return 'sem Acesso no livro — narrador define';
  }
}

export interface Carteira {
  wealth: number;
  wealthTemp: number;
  advantages?: string[];
}

export interface CompraResultado {
  ok: boolean;
  /** True quando a compra depende do teste Presença + Saber (Dif 2). */
  precisaTeste: boolean;
  degrau: AcessoDegrau;
  fonte: 'base' | 'temporaria';
  /** Novos valores para a UI aplicar na ficha (só mudam se ok e sem teste pendente). */
  efeito: { wealth: number; wealthTemp: number };
  mensagem: string;
}

/**
 * Comprar com Riqueza base ou Temporária (§20/§20.1). Não altera nada:
 * devolve o efeito para a UI aplicar. Gastar tesouro consome o nível
 * inteiro gasto (wealthTemp vai a 0 — DECISOES #16); comprar pela base
 * não baixa a Riqueza (é estilo de vida, não moeda).
 */
export function comprar(
  item: MarketItem,
  carteira: Carteira,
  opts: { fonte?: 'base' | 'temporaria' | 'auto'; jaUsouUmaVez?: boolean } = {}
): CompraResultado {
  const wealth = Math.min(4, Math.max(0, Math.floor(carteira.wealth) || 0));
  const wealthTemp = Math.min(4, Math.max(0, Math.floor(carteira.wealthTemp) || 0));
  const baseEfetiva = riquezaEfetiva(wealth, carteira.advantages);
  const degrauBase = acessoDegrau(baseEfetiva, item);
  const degrauTemp = acessoDegrau(wealthTemp, item);

  let fonte: 'base' | 'temporaria' = opts.fonte === 'temporaria' ? 'temporaria' : 'base';
  if ((opts.fonte ?? 'auto') === 'auto') {
    // Base automática não queima tesouro; se a base só alcança com teste
    // (ou não alcança) e o tesouro compra direto, usa o tesouro (§20.1:
    // base 2 + tesouro 3 compra Acesso 3 sem teste).
    const baseDireta =
      degrauBase === 'automatico' || (degrauBase === 'automatico-uma-vez' && !opts.jaUsouUmaVez);
    const tempDireta = degrauTemp === 'automatico' || degrauTemp === 'automatico-uma-vez';
    fonte = !baseDireta && tempDireta && wealthTemp > 0 ? 'temporaria' : 'base';
  }
  const degrau = fonte === 'base' ? degrauBase : degrauTemp;
  const semMudanca = { wealth, wealthTemp };

  if (degrau === 'indefinido') {
    return {
      ok: false,
      precisaTeste: false,
      degrau,
      fonte,
      efeito: semMudanca,
      mensagem: `${item.name} não tem Acesso declarado no livro: o narrador define se dá para conseguir.`,
    };
  }
  if (degrau === 'fora') {
    return {
      ok: false,
      precisaTeste: false,
      degrau,
      fonte,
      efeito: semMudanca,
      mensagem:
        fonte === 'temporaria'
          ? `Tesouro de nível ${wealthTemp} não alcança Acesso ${item.acesso}.`
          : `Acesso ${item.acesso} está fora do alcance da Riqueza ${baseEfetiva}.`,
    };
  }
  if (degrau === 'automatico-uma-vez' && fonte === 'base' && opts.jaUsouUmaVez) {
    return {
      ok: false,
      precisaTeste: false,
      degrau,
      fonte,
      efeito: semMudanca,
      mensagem: 'O automático (1×/Período) deste degrau já foi usado neste Período.',
    };
  }

  const efeito =
    fonte === 'temporaria' ? { wealth, wealthTemp: 0 } : semMudanca;
  const precisaTeste = degrau === 'teste';
  return {
    ok: true,
    precisaTeste,
    degrau,
    fonte,
    efeito,
    mensagem: precisaTeste
      ? `Teste de Presença + Saber (Dif 2) para conseguir ${item.name}; se passar, aplique o efeito.`
      : fonte === 'temporaria'
        ? `${item.name} comprado com o tesouro (Riqueza Temporária ${wealthTemp} gasta por inteiro).`
        : `${item.name} adquirido ${degrau === 'automatico' ? 'automaticamente' : 'no automático (1×/Período)'}.`,
  };
}

export interface VendaResultado {
  efeito: { wealth: number; wealthTemp: number };
  mensagem: string;
}

/**
 * Vender/trocar (§20.1 + DECISOES #8): item de Acesso 3+ rende +1 de
 * Riqueza Temporária; Acesso 1–2 é só troco narrativo (não vira Rico
 * vendendo espadas comuns). A UI remove o item do inventário.
 */
export function vender(item: MarketItem, carteira: Carteira): VendaResultado {
  const wealth = Math.min(4, Math.max(0, Math.floor(carteira.wealth) || 0));
  const wealthTemp = Math.min(4, Math.max(0, Math.floor(carteira.wealthTemp) || 0));
  if (item.acesso !== null && item.acesso >= 3) {
    return {
      efeito: { wealth, wealthTemp: Math.min(4, wealthTemp + 1) },
      mensagem: `${item.name} (Acesso ${item.acesso}) vendido: +1 de Riqueza Temporária.`,
    };
  }
  return {
    efeito: { wealth, wealthTemp },
    mensagem: `${item.name} só dá troco narrativo (Acesso ${item.acesso ?? 'não declarado'} não vira Riqueza).`,
  };
}

/**
 * Investir tesouro para subir a Riqueza base (§20.1 + DECISOES #8):
 * juntar tesouros cuja soma alcança o próximo nível e gastar todos sobe
 * a base em 1. Aqui wealthTemp é a soma guardada.
 */
export function investir(carteira: Carteira): { ok: boolean; efeito: { wealth: number; wealthTemp: number }; mensagem: string } {
  const wealth = Math.min(4, Math.max(0, Math.floor(carteira.wealth) || 0));
  const wealthTemp = Math.min(4, Math.max(0, Math.floor(carteira.wealthTemp) || 0));
  if (wealth >= 4) {
    return { ok: false, efeito: { wealth, wealthTemp }, mensagem: 'Riqueza base já está no teto (4 Abastado).' };
  }
  if (wealthTemp < wealth + 1) {
    return {
      ok: false,
      efeito: { wealth, wealthTemp },
      mensagem: `Para subir de ${wealth} para ${wealth + 1} é preciso juntar tesouros somando ${wealth + 1} (guardado: ${wealthTemp}).`,
    };
  }
  return {
    ok: true,
    efeito: { wealth: wealth + 1, wealthTemp: 0 },
    mensagem: `Tesouro investido: Riqueza base sobe para ${wealth + 1}.`,
  };
}

/** Fontes de tesouro e o nível de Riqueza Temporária de cada uma (§20.1). */
export const TESOURO_FONTES = [
  { fonte: 'bandidos', rotulo: 'Bando de bandidos', riquezaTemp: 1 },
  { fonte: 'bau', rotulo: 'Baú / cofre pequeno (sugestão do app)', riquezaTemp: 2 },
  { fonte: 'cofre-dragao', rotulo: 'Cofre de dragão', riquezaTemp: 3 },
  { fonte: 'montanha-ouro', rotulo: 'Montanha de ouro do dragão', riquezaTemp: 4 },
] as const;

export type TesouroFonte = (typeof TESOURO_FONTES)[number]['fonte'];

export interface LootResultado {
  titulo: string;
  detalhe: string;
  /** Nível de Riqueza Temporária a somar/guardar (1–4). */
  riquezaTemp: number;
  /** Item da tabela que pode acompanhar o tesouro, se o narrador quiser. */
  item?: MarketItem;
}

/**
 * Tesouro conforme a fonte — o narrador define o valor (§20.1); isto só
 * sugere a partir dos exemplos do livro. Sem moeda e sem níveis acima de 4.
 */
export function rollLoot(fonte: TesouroFonte = 'bandidos'): LootResultado {
  const def = TESOURO_FONTES.find((f) => f.fonte === fonte) ?? TESOURO_FONTES[0];
  const item = MARKET[Math.floor(Math.random() * MARKET.length)];
  return {
    titulo: `Tesouro: Riqueza Temporária ${def.riquezaTemp}`,
    detalhe: `${def.rotulo}. Guarde como Riqueza Temporária ${def.riquezaTemp} (gastar consome o nível inteiro; juntar tesouros pode investir e subir a base). Item que pode acompanhar: ${item.name} — ${item.note} (${item.spaces} espaço(s)${item.acesso !== null ? `, Acesso ${item.acesso}` : ''}).`,
    riquezaTemp: def.riquezaTemp,
    item,
  };
}
