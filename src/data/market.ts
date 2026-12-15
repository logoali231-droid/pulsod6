/** Mercado e tesouro — Corebook §20.1. Acesso ≤ Riqueza é automático. */
export interface MarketItem {
  name: string;
  acesso: number;
  spaces: number;
  note: string;
}

export const MARKET: MarketItem[] = [
  { name: 'Faca / arma leve', acesso: 1, spaces: 1, note: 'Dano 2' },
  { name: 'Espada / pistola', acesso: 2, spaces: 1, note: 'Dano 3' },
  { name: 'Rifle / machado', acesso: 3, spaces: 2, note: 'Dano 4' },
  { name: 'Arma pesada / explosivo', acesso: 4, spaces: 3, note: 'Dano 5' },
  { name: 'Couro / colete', acesso: 1, spaces: 1, note: 'Redução 1' },
  { name: 'Malha / kevlar', acesso: 2, spaces: 1, note: 'Redução 2' },
  { name: 'Placas / tático', acesso: 3, spaces: 2, note: 'Redução 3' },
  { name: 'Kit de ferramentas', acesso: 1, spaces: 1, note: 'Sem penalidade de improviso' },
  { name: 'Kit de arrombamento', acesso: 2, spaces: 1, note: '+1 dado em Furto' },
  { name: 'Poção de cura', acesso: 2, spaces: 1, note: 'Cura 3' },
  { name: 'Estímulo de combate', acesso: 2, spaces: 1, note: '+2 dados em 1 ataque' },
  { name: 'Granada', acesso: 2, spaces: 1, note: 'Dano 4 em zona' },
  { name: 'Item de qualidade', acesso: 3, spaces: 2, note: '+1 dano ou +1 redução' },
  { name: 'Implante comum', acesso: 3, spaces: 1, note: '1 espaço ou −1 Presença' },
  { name: 'Artefato / implante raro', acesso: 4, spaces: 2, note: 'Truque próprio' },
];

export function acessoTexto(riqueza: number, item: MarketItem): string {
  if (item.acesso <= riqueza) return 'livre';
  if (item.acesso === riqueza + 1) return 'teste Pre + Saber (Dif 2)';
  return 'fora de alcance';
}

const LOOT_NAMES = [
  'Bolsa de moedas',
  'Documento comprometedor',
  'Kit de primeiros socorros',
  'Mapa rasgado',
  'Chave sem etiqueta',
  'Chip de dados',
  'Frasco sem rótulo',
  'Anel de sinete',
];

/** Sorteio de tesouro: 1d6 define o tipo, 1d6 a quantidade. */
export function rollLoot(riqueza: number): { d6: number; titulo: string; detalhe: string } {
  const d6 = 1 + Math.floor(Math.random() * 6);
  const qtd = 1 + Math.floor(Math.random() * 6);
  const livre = MARKET.filter((m) => m.acesso <= riqueza);
  const acima = MARKET.filter((m) => m.acesso === Math.min(4, riqueza + 1));

  if (d6 === 1) {
    return { d6, titulo: 'Nada de valor', detalhe: 'Só isca ou pista falsa. O narrador pode dar 1 pista grátis.' };
  }
  if (d6 === 2 || d6 === 3) {
    const pick = livre[Math.floor(Math.random() * Math.max(1, livre.length))] ?? MARKET[0];
    return { d6, titulo: pick.name, detalhe: `${pick.note} · ${pick.spaces} espaço(s) · acesso ${pick.acesso} (livre para Riqueza ${riqueza}).` };
  }
  if (d6 === 4) {
    const pick = acima[Math.floor(Math.random() * Math.max(1, acima.length))] ?? MARKET[MARKET.length - 1];
    return {
      d6,
      titulo: pick.name,
      detalhe: `${pick.note} · acesso ${pick.acesso}: teste de Pre + Saber (Dif 2) para conseguir.`,
    };
  }
  if (d6 === 5) {
    return {
      d6,
      titulo: 'Item de qualidade',
      detalhe: `+1 de dano ou +1 de redução em uma peça. Vale ${qtd} × Riqueza ${Math.max(0, riqueza)} em moeda.`,
    };
  }
  return {
    d6,
    titulo: 'Tesouro raro',
    detalhe: `${LOOT_NAMES[Math.floor(Math.random() * LOOT_NAMES.length)]} + artefato de acesso 4. Rende ${qtd} níveis de Riqueza temporária.`,
  };
}
