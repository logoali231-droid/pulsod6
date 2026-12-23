import { useMemo, useState } from 'react';
import type { Archetype, Character, CompendiumEntry } from '../types';
import { castSpell, type QuickCast } from '../lib/magic';
import { uid, clamp } from '../lib/dice';
import { DEFAULT_ENTRIES, targetThreat } from '../data/compendium';
import * as compendiumData from '../data/compendium';
import * as rulesData from '../data/rules';
import {
  ARCHETYPES,
  TRICKS,
  WEAKNESSES,
  FRAQUEZA_DESCOBERTA,
  ESCALAS_INIMIGO,
  ENCOUNTER_DIFFICULTIES,
  gerarInimigoCore3d6,
} from '../data/rules';
import { acessoPorRiqueza } from '../data/market';

const CATEGORIES: CompendiumEntry['category'][] = [
  'Magia',
  'Implante',
  'Arma',
  'Armadura',
  'Item',
  'Inimigo',
  'Truque',
  'Vantagem',
  'Regra',
];

interface Props {
  entries: CompendiumEntry[];
  setEntries: React.Dispatch<React.SetStateAction<CompendiumEntry[]>>;
  chars?: Character[];
}

type Origem = 'Todos' | 'Padrão' | 'Homebrew';

interface RolagemGerador {
  titulo: string;
  dados: number[];
  resultado: string;
}

const d6 = () => 1 + Math.floor(Math.random() * 6);

const ZONAS_ARMA = ['Corpo a Corpo', 'Perto', 'Longe'];
const ESPACOS_ARMA: { valor: number; rotulo: string }[] = [
  { valor: 1, rotulo: 'Pequena (1 espaço)' },
  { valor: 2, rotulo: 'Média (2 espaços)' },
  { valor: 3, rotulo: 'Pesada (3 espaços)' },
];
const DANOS_BASE = [
  { valor: 1, rotulo: '1 · Soco / desarmado' },
  { valor: 2, rotulo: '2 · Faca / arma leve' },
  { valor: 3, rotulo: '3 · Espada / pistola' },
  { valor: 4, rotulo: '4 · Rifle / machado' },
  { valor: 5, rotulo: '5 · Pesada / explosivo' },
];
const QUALIDADES = [
  { valor: 'nenhuma', rotulo: 'Nenhuma' },
  { valor: 'dano', rotulo: 'Qualidade: +1 dano' },
  { valor: 'espaco', rotulo: 'Qualidade: −1 espaço' },
];
const TIPOS_ITEM = [
  'Item comum / tesouro',
  'Arma de qualidade',
  'Armadura de qualidade',
  'Item tático',
  'Artefato mágico',
  'Implante raro',
  'Consumível',
  'Outro',
];
const SUCESSOS_MAGIA: Record<number, string> = {
  1: 'perceber o oculto / ler aura / truque menor',
  2: 'ilusão leve / telecinesia fraca / escudo',
  3: 'dano direto / controle leve / invisibilidade',
  4: 'teleporte curto / cura grave / maldição',
  5: 'ritual grande / clima / portais',
};
const TIPOS_MAGIA = [
  'Dano',
  'Cura',
  'Controle',
  'Ilusão',
  'Escudo',
  'Invisibilidade',
  'Teleporte',
  'Percepção',
  'Outro',
];
const ACOES_MAGIA = ['Ação em combate', 'Ritual', 'Ação / Ritual'];
const ZONAS_MAGIA = ['Pessoal', 'Corpo a Corpo', 'Perto', 'Longe', 'Zona'];
const DURACOES_MAGIA = ['Imediato', '1 turno', '1 cena', '1 dia', 'Permanente'];
const RESISTENCIAS_MAGIA = ['Nenhuma', 'Vontade', 'Vigor', 'Acrobacia (Dif 2)'];
const REGRA_MODULOS = [
  'Núcleo',
  'Módulo 1 — Magia',
  'Módulo 2 — Cibernética',
  'Módulo 3 — Sanidade',
  'Módulo 4 — Laços',
  'Módulo 5 — Culinária',
  'Módulo 6 — Base',
  'Módulo 7 — Domínio',
  'Módulo 8 — Fluxo',
  'Módulo 9 — Negociação',
  'Módulo 10 — Sobrevivência',
  'Módulo 11 — Veículos',
  'Módulo 12 — Poderes',
  'Módulo 13 — Investigação',
  'Módulo 14 — Espionagem',
  'Módulo 15 — Sangue',
];

interface GrimorioPreset {
  nome: string;
  sucessos: number;
  acao: string;
  area: boolean;
  tipo: string;
  dano: number;
  cura: number;
  zona: string;
  duracao: string;
  resistencia: string;
  efeito: string;
}

const GRIMORIO_PRESETS: GrimorioPreset[] = [
  {
    nome: 'Detecção', sucessos: 1, acao: 'Ação em combate', area: false, tipo: 'Percepção',
    dano: 0, cura: 0, zona: 'Perto', duracao: 'Imediato', resistencia: 'Nenhuma',
    efeito: 'Sente a presença de magia, armadilhas ou criaturas ocultas em Perto.',
  },
  {
    nome: 'Escudo Arcano', sucessos: 2, acao: 'Ação em combate', area: false, tipo: 'Escudo',
    dano: 0, cura: 0, zona: 'Perto', duracao: '1 turno', resistencia: 'Nenhuma',
    efeito: '+2 Defesa para si ou para um aliado até o próximo turno.',
  },
  {
    nome: 'Luz / Ilusão Menor', sucessos: 2, acao: 'Ação em combate', area: false, tipo: 'Ilusão',
    dano: 0, cura: 0, zona: 'Longe', duracao: '1 cena', resistencia: 'Nenhuma',
    efeito: 'Cria uma imagem do tamanho de uma pessoa ou ilumina uma zona (Longe).',
  },
  {
    nome: 'Bola de Fogo', sucessos: 3, acao: 'Ação em combate', area: true, tipo: 'Dano',
    dano: 3, cura: 0, zona: 'Zona', duracao: 'Imediato', resistencia: 'Acrobacia (Dif 2)',
    efeito: 'Dano 3 (base) + sucessos excedentes em todos numa zona (Corpo a Corpo).',
  },
  {
    nome: 'Cura', sucessos: 3, acao: 'Ritual', area: false, tipo: 'Cura',
    dano: 0, cura: 3, zona: 'Pessoal', duracao: 'Imediato', resistencia: 'Nenhuma',
    efeito: 'Recupera 3 (base) + sucessos excedentes de Vitalidade. Fora de combate exige teste prolongado.',
  },
  {
    nome: 'Invisibilidade', sucessos: 3, acao: 'Ação em combate', area: false, tipo: 'Invisibilidade',
    dano: 0, cura: 0, zona: 'Pessoal', duracao: '1 cena', resistencia: 'Nenhuma',
    efeito: '+2 dados em Furtividade. Quebra se o alvo atacar.',
  },
  {
    nome: 'Controle Mental', sucessos: 4, acao: 'Ação em combate', area: false, tipo: 'Controle',
    dano: 0, cura: 0, zona: 'Perto', duracao: '1 cena', resistencia: 'Vontade',
    efeito: 'O alvo fica Enfeitiçado (atitude muda 2 passos) por 1 cena. Resiste com Vontade.',
  },
  {
    nome: 'Teleporte', sucessos: 5, acao: 'Ação em combate', area: false, tipo: 'Teleporte',
    dano: 0, cura: 0, zona: 'Perto', duracao: 'Imediato', resistencia: 'Nenhuma',
    efeito: 'Move-se para outra zona em Perto sem gastar movimento.',
  },
];

interface HomebrewForm {
  name: string;
  category: CompendiumEntry['category'];
  tags: string;
  // Inimigo
  archetype: Archetype;
  subtype: string;
  pool: number;
  defesa: number;
  vit: number;
  ameaca: number;
  inimigoDano: number;
  inimigoReducao: number;
  tricks: string[];
  truqueCustom: string;
  weakness: string;
  inimigoDesc: string;
  // Arma
  danoBase: number;
  zonaIdeal: string;
  espacosArma: number;
  acessoArma: number;
  qualidade: string;
  tatico: boolean;
  truqueItem: string;
  armaDesc: string;
  // Item
  itemTipo: string;
  itemEspacos: number;
  itemAcesso: number;
  reducao: number;
  consumivel: boolean;
  itemDesc: string;
  riqueza: number;
  // Magia
  sucessos: number;
  acaoMagia: string;
  magiaTipo: string;
  magiaDano: number;
  magiaCura: number;
  magiaZona: string;
  magiaDuracao: string;
  magiaResistencia: string;
  areaMagia: boolean;
  efeitoMagia: string;
  // Regra
  regraDescricao: string;
  regraEfeito: string;
  regraModulo: string;
  // Vantagem
  vantagemEfeito: string;
  vantagemCusto: string;
  // Genérico
  texto: string;
}

function blankForm(category: CompendiumEntry['category']): HomebrewForm {
  return {
    name: '',
    category,
    tags: '',
    archetype: 'Capanga',
    subtype: '',
    pool: 3,
    defesa: 2,
    vit: 5,
    ameaca: 1,
    inimigoDano: 2,
    inimigoReducao: 0,
    tricks: [],
    truqueCustom: '',
    weakness: '',
    inimigoDesc: '',
    danoBase: 3,
    zonaIdeal: 'Corpo a Corpo',
    espacosArma: 2,
    acessoArma: 2,
    qualidade: 'nenhuma',
    tatico: false,
    truqueItem: '',
    armaDesc: '',
    itemTipo: 'Item comum / tesouro',
    itemEspacos: 1,
    itemAcesso: 2,
    reducao: 0,
    consumivel: false,
    itemDesc: '',
    riqueza: 2,
    sucessos: 3,
    acaoMagia: 'Ação em combate',
    magiaTipo: 'Dano',
    magiaDano: 3,
    magiaCura: 0,
    magiaZona: 'Perto',
    magiaDuracao: 'Imediato',
    magiaResistencia: 'Nenhuma',
    areaMagia: false,
    efeitoMagia: '',
    regraDescricao: '',
    regraEfeito: '',
    regraModulo: 'Núcleo',
    vantagemEfeito: '',
    vantagemCusto: '1 ponto na criação · 3 XP na evolução',
    texto: '',
  };
}

function enemyStats(archetype: Archetype, subtype: string) {
  const base = ARCHETYPES.find((a) => a.nome === archetype) ?? ARCHETYPES[1];
  const sub = base.subtipos.find((s) => s.nome === subtype);
  const mods = sub?.mods ?? {};
  return {
    pool: clamp(base.pool + (mods.pool ?? 0), ESCALAS_INIMIGO.pool.min, ESCALAS_INIMIGO.pool.max),
    defesa: clamp(base.defesa + (mods.defesa ?? 0), ESCALAS_INIMIGO.defesa.min, ESCALAS_INIMIGO.defesa.max),
    vit: clamp(base.vit + (mods.vit ?? 0), ESCALAS_INIMIGO.vit.min, ESCALAS_INIMIGO.vit.max),
    ameaca: clamp(base.ameaca, ESCALAS_INIMIGO.ameaca.min, ESCALAS_INIMIGO.ameaca.max),
    nota: sub?.nota,
  };
}

function acessoTextoRiqueza(riqueza: number, acesso: number): string {
  switch (acessoPorRiqueza(riqueza, acesso)) {
    case 'automatico':
      return 'automático (Acesso ≤ Riqueza−2)';
    case 'automatico-uma-vez':
      return 'automático 1× grátis (Acesso = Riqueza−1 ou Riqueza)';
    case 'teste':
      return 'teste Presença + Saber (Dif 2) (Acesso = Riqueza+1)';
    default:
      return 'fora do alcance (Acesso ≥ Riqueza+2)';
  }
}

const fStr = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
const fNum = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const fBool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const fList = (v: unknown, fallback: string[]) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : fallback;

function formFromEntry(entry: CompendiumEntry): HomebrewForm {
  const f = blankForm(entry.category);
  f.name = entry.name;
  f.tags = entry.tags.join(', ');
  const d = entry.fields;
  if (d) {
    f.archetype = (['Horda', 'Capanga', 'Elite', 'Chefe', 'Lendário'].includes(fStr(d.archetype, ''))
      ? fStr(d.archetype, f.archetype)
      : f.archetype) as Archetype;
    f.subtype = fStr(d.subtype, f.subtype);
    f.pool = fNum(d.pool, f.pool);
    f.defesa = fNum(d.defesa, f.defesa);
    f.vit = fNum(d.vit, f.vit);
    f.ameaca = fNum(d.ameaca, f.ameaca);
    f.inimigoDano = fNum(d.inimigoDano, f.inimigoDano);
    f.inimigoReducao = fNum(d.inimigoReducao, f.inimigoReducao);
    f.tricks = fList(d.tricks, f.tricks);
    f.truqueCustom = fStr(d.truqueCustom, f.truqueCustom);
    f.weakness = fStr(d.weakness, f.weakness);
    f.inimigoDesc = fStr(d.inimigoDesc, f.inimigoDesc);
    f.danoBase = fNum(d.danoBase, f.danoBase);
    f.zonaIdeal = fStr(d.zonaIdeal, f.zonaIdeal);
    f.espacosArma = fNum(d.espacosArma, f.espacosArma);
    f.acessoArma = fNum(d.acessoArma, f.acessoArma);
    f.qualidade = fStr(d.qualidade, f.qualidade);
    f.tatico = fBool(d.tatico, f.tatico);
    f.truqueItem = fStr(d.truqueItem, f.truqueItem);
    f.armaDesc = fStr(d.armaDesc, f.armaDesc);
    f.itemTipo = fStr(d.itemTipo, f.itemTipo);
    f.itemEspacos = fNum(d.itemEspacos, f.itemEspacos);
    f.itemAcesso = fNum(d.itemAcesso, f.itemAcesso);
    f.reducao = fNum(d.reducao, f.reducao);
    f.consumivel = fBool(d.consumivel, f.consumivel);
    f.itemDesc = fStr(d.itemDesc, f.itemDesc);
    f.riqueza = fNum(d.riqueza, f.riqueza);
    f.sucessos = fNum(d.sucessos, f.sucessos);
    f.acaoMagia = fStr(d.acaoMagia, f.acaoMagia);
    f.magiaTipo = fStr(d.magiaTipo, f.magiaTipo);
    f.magiaDano = fNum(d.magiaDano, f.magiaDano);
    f.magiaCura = fNum(d.magiaCura, f.magiaCura);
    f.magiaZona = fStr(d.magiaZona, f.magiaZona);
    f.magiaDuracao = fStr(d.magiaDuracao, f.magiaDuracao);
    f.magiaResistencia = fStr(d.magiaResistencia, f.magiaResistencia);
    f.areaMagia = fBool(d.areaMagia, f.areaMagia);
    f.efeitoMagia = fStr(d.efeitoMagia, f.efeitoMagia);
    f.regraDescricao = fStr(d.regraDescricao, f.regraDescricao);
    f.regraEfeito = fStr(d.regraEfeito, f.regraEfeito);
    f.regraModulo = fStr(d.regraModulo, f.regraModulo);
    f.vantagemEfeito = fStr(d.vantagemEfeito, f.vantagemEfeito);
    f.vantagemCusto = fStr(d.vantagemCusto, f.vantagemCusto);
    f.texto = fStr(d.texto, f.texto);
  } else {
    // Homebrew antigo sem campos: preserva o texto no campo principal da categoria.
    if (entry.category === 'Inimigo') f.inimigoDesc = entry.text;
    else if (entry.category === 'Arma') f.armaDesc = entry.text;
    else if (entry.category === 'Item') f.itemDesc = entry.text;
    else if (entry.category === 'Magia') f.efeitoMagia = entry.text;
    else if (entry.category === 'Regra') f.regraEfeito = entry.text;
    else if (entry.category === 'Vantagem') f.vantagemEfeito = entry.text;
    else f.texto = entry.text;
  }
  return f;
}

function buildEnemyText(f: HomebrewForm): string {
  const allTricks = [...f.tricks, f.truqueCustom.trim()].filter(Boolean);
  const base = ARCHETYPES.find((a) => a.nome === f.archetype);
  const sub = base?.subtipos.find((s) => s.nome === f.subtype);
  return [
    `Arquétipo: ${f.archetype}${f.subtype ? ` (${f.subtype})` : ''}`,
    `Pool ${f.pool} · Defesa ${f.defesa} · Vitalidade ${f.vit} · Ameaça ${f.ameaca}`,
    `Dano do ataque ${f.inimigoDano}${f.inimigoReducao > 0 ? ` · Redução ${f.inimigoReducao}` : ''}`,
    `Truques (${allTricks.length}): ${allTricks.length ? allTricks.join('; ') : 'nenhum'}`,
    f.weakness
      ? `Fraqueza: ${f.weakness} (descoberta = +1 dado aos PCs)`
      : 'Fraqueza: nenhuma (opcional)',
    sub?.nota ? `Subtipo: ${sub.nota}` : '',
    f.archetype === 'Lendário'
      ? 'Lendário: age 2× por rodada e é imune a falha crítica comum (só cai por dano real).'
      : '',
    f.inimigoDesc.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
}

function buildWeaponText(f: HomebrewForm): string {
  const danoFinal = f.danoBase + (f.qualidade === 'dano' ? 1 : 0);
  const espacosFinal = Math.max(0, f.espacosArma - (f.qualidade === 'espaco' ? 1 : 0));
  return [
    `Dano base ${f.danoBase}${f.qualidade === 'dano' ? ` (+1 qualidade = ${danoFinal})` : ''}. Zona ideal: ${f.zonaIdeal}; −1 dado por zona além da ideal.`,
    `Espaços: ${espacosFinal}${f.qualidade === 'espaco' ? ` (${f.espacosArma} −1 qualidade)` : ''}.`,
    `Acesso ${f.acessoArma} com Riqueza ${f.riqueza}: ${acessoTextoRiqueza(f.riqueza, f.acessoArma)}.`,
    f.qualidade !== 'nenhuma'
      ? `Qualidade: ${f.qualidade === 'dano' ? '+1 dano' : '−1 espaço ocupado'}.`
      : '',
    f.tatico ? `Item tático/artefato: Truque: ${f.truqueItem.trim() || '(definir)'}.` : '',
    f.armaDesc.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
}

function buildItemText(f: HomebrewForm): string {
  const espacos = f.consumivel ? 1 : f.itemEspacos;
  return [
    `Tipo: ${f.itemTipo}.`,
    `Espaços: ${espacos}.`,
    `Acesso ${f.itemAcesso} com Riqueza ${f.riqueza}: ${acessoTextoRiqueza(f.riqueza, f.itemAcesso)}.`,
    `Redução: ${f.reducao}.`,
    f.consumivel ? 'Consumível: ocupa 1 espaço e acaba no uso.' : '',
    f.itemDesc.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
}

function buildSpellText(f: HomebrewForm): string {
  const sucLabel = f.sucessos >= 5 ? '5+' : String(f.sucessos);
  const numeros = [
    f.magiaDano > 0 ? `Dano base ${f.magiaDano} + sucessos excedentes` : '',
    f.magiaCura > 0 ? `Cura base ${f.magiaCura} + sucessos excedentes` : '',
  ].filter(Boolean);
  return [
    'Pilha Mente + Mística.',
    `Sucessos ${sucLabel}: ${SUCESSOS_MAGIA[f.sucessos] ?? ''}.`,
    `Efeito: ${f.magiaTipo}${numeros.length ? ` · ${numeros.join(' · ')}` : ''}.`,
    `Alcance: ${f.magiaZona} · Duração: ${f.magiaDuracao}${f.magiaResistencia !== 'Nenhuma' ? ` · Resistência: ${f.magiaResistencia}` : ''}.`,
    f.acaoMagia === 'Ritual'
      ? 'Ritual (fora de combate, teste prolongado).'
      : f.acaoMagia === 'Ação / Ritual'
        ? 'Ação em combate ou ritual (fora de combate, teste prolongado).'
        : 'Ação em combate.',
    f.areaMagia
      ? 'Área: não rola contra a Defesa; o alvo gasta a ação em Acrobacia (Dif 2) para sofrer metade do dano.'
      : '',
    'Falha crítica: Fadiga Mística — 1d3 de Vitalidade ou +1 Estresse.',
    f.efeitoMagia.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
}

function buildRuleText(f: HomebrewForm): string {
  return [
    f.regraDescricao.trim() ? `Descrição: ${f.regraDescricao.trim()}` : '',
    f.regraEfeito.trim() ? `Efeito: ${f.regraEfeito.trim()}` : '',
    f.regraModulo.trim() ? `Módulo: ${f.regraModulo.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function buildAdvantageText(f: HomebrewForm): string {
  return [
    f.vantagemEfeito.trim() ? `Efeito: ${f.vantagemEfeito.trim()}` : '',
    f.vantagemCusto.trim() ? `Custo: ${f.vantagemCusto.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function buildEntry(f: HomebrewForm, id: string): CompendiumEntry {
  const autoTags: string[] = [];
  let text = '';
  switch (f.category) {
    case 'Inimigo':
      text = buildEnemyText(f);
      autoTags.push(f.archetype, `pool ${f.pool}`, `defesa ${f.defesa}`, `vit ${f.vit}`, `ameaça ${f.ameaca}`, `dano ${f.inimigoDano}`);
      break;
    case 'Arma': {
      text = buildWeaponText(f);
      const danoFinal = f.danoBase + (f.qualidade === 'dano' ? 1 : 0);
      const espacosFinal = Math.max(0, f.espacosArma - (f.qualidade === 'espaco' ? 1 : 0));
      autoTags.push(`dano ${danoFinal}`, `zona ${f.zonaIdeal}`, `${espacosFinal} espaço(s)`, `acesso ${f.acessoArma}`);
      if (f.tatico) autoTags.push('item tático/artefato');
      break;
    }
    case 'Item': {
      text = buildItemText(f);
      const espacos = f.consumivel ? 1 : f.itemEspacos;
      autoTags.push(f.itemTipo, `${espacos} espaço(s)`, `acesso ${f.itemAcesso}`);
      if (f.reducao > 0) autoTags.push(`redução ${f.reducao}`);
      if (f.consumivel) autoTags.push('consumível');
      break;
    }
    case 'Magia': {
      text = buildSpellText(f);
      autoTags.push(
        `${f.sucessos >= 5 ? '5+' : f.sucessos} sucesso(s)`,
        f.magiaTipo.toLowerCase(),
        f.acaoMagia === 'Ritual' ? 'ritual' : f.acaoMagia === 'Ação / Ritual' ? 'ação/ritual' : 'ação'
      );
      if (f.magiaDano > 0) autoTags.push(`dano ${f.magiaDano}`);
      if (f.magiaCura > 0) autoTags.push(`cura ${f.magiaCura}`);
      if (f.areaMagia) autoTags.push('área');
      break;
    }
    case 'Regra':
      text = buildRuleText(f);
      autoTags.push(f.regraModulo.toLowerCase());
      break;
    case 'Vantagem':
      text = buildAdvantageText(f);
      autoTags.push('vantagem');
      break;
    default:
      text = f.texto.trim();
      autoTags.push(f.category.toLowerCase());
  }
  const manualTags = f.tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const tags = [...new Set([...manualTags, ...autoTags.filter(Boolean)])];
  const fields: Record<string, string | number | boolean | string[]> = {};
  for (const [k, v] of Object.entries(f)) {
    if (v === undefined || v === null) continue;
    fields[k] = v as string | number | boolean | string[];
  }
  return {
    id,
    name: f.name.trim(),
    category: f.category,
    tags,
    text,
    custom: true,
    fields,
  };
}

/** Texto legível de um valor de tabela exportado pelo lote B. */
function textoDaTabela(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'string') return valor;
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor);
  if (Array.isArray(valor)) return valor.map(textoDaTabela).filter(Boolean).join(' · ');
  if (typeof valor === 'object') {
    return Object.entries(valor as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${textoDaTabela(v)}`)
      .join(' · ');
  }
  return String(valor);
}

interface GeradoresLivro {
  rolarInterludio?: (dado: number) => unknown;
  gerarEncontroModulo8?: (dados: [number, number, number]) => unknown;
  gerarInimigoCore3d6?: (dados: [number, number, number]) => unknown;
}

function consultarGeradorConhecido(titulo: string, dados: number[]): string {
  const g = rulesData as unknown as GeradoresLivro;
  try {
    if (/Interlúdio/.test(titulo) && g.rolarInterludio) {
      const r = g.rolarInterludio(dados[0]) as { clima?: string; pergunta?: string; efeito?: string };
      return [r.clima, r.pergunta, r.efeito].filter(Boolean).join(' — ') || textoDaTabela(r);
    }
    if (/Módulo 8/.test(titulo) && g.gerarEncontroModulo8) {
      const r = g.gerarEncontroModulo8(dados as [number, number, number]) as {
        tipo?: string;
        ameaca?: string;
        complicacao?: string;
      };
      return [r.tipo, r.ameaca, r.complicacao && `complicação: ${r.complicacao}`]
        .filter(Boolean)
        .join(' · ') || textoDaTabela(r);
    }
    if (/core/.test(titulo) && g.gerarInimigoCore3d6) {
      const r = g.gerarInimigoCore3d6(dados as [number, number, number]) as {
        archetype?: string;
        subtipo?: string;
        trick?: string;
      };
      return [r.archetype, r.subtipo, r.trick].filter(Boolean).join(' · ') || textoDaTabela(r);
    }
  } catch {
    /* cai para a consulta genérica */
  }
  return '';
}

function consultarTabela(padrao: RegExp, dados: number[]): string {
  const fontes = [compendiumData, rulesData] as unknown as Record<string, unknown>[];
  for (const fonte of fontes) {
    for (const [nome, valor] of Object.entries(fonte)) {
      if (!padrao.test(nome)) continue;
      try {
        if (typeof valor === 'function') {
          const fn = valor as (...args: unknown[]) => unknown;
          const saida = fn(...dados);
          const texto = textoDaTabela(saida);
          if (texto) return texto;
          continue;
        }
        if (Array.isArray(valor)) {
          if (valor.length && valor.every((v) => Array.isArray(v))) {
            const partes = dados.map((d, i) => {
              const lista = valor[i] as unknown[] | undefined;
              return lista ? textoDaTabela(lista[d - 1]) : '';
            });
            const texto = partes.filter(Boolean).join(' · ');
            if (texto) return texto;
          } else if (dados.length === 1) {
            const texto = textoDaTabela(valor[dados[0] - 1]);
            if (texto) return texto;
          }
          continue;
        }
        if (valor && typeof valor === 'object' && dados.length === 1) {
          const mapa = valor as Record<string, unknown>;
          const texto = textoDaTabela(mapa[String(dados[0])] ?? mapa[dados[0] - 1]);
          if (texto) return texto;
        }
      } catch {
        /* export em formato inesperado: segue para a busca no compêndio */
      }
    }
  }
  return '';
}

function AmeacaTotal() {
  const [n, setN] = useState(4);
  return (
    <div className="hint-box" style={{ marginTop: 12 }}>
      <div className="row between" style={{ gap: 8 }}>
        <strong>Ameaça Total para N PCs</strong>
        <span className="row" style={{ gap: 6 }}>
          <span className="small muted">N =</span>
          <div className="stepper">
            <button type="button" onClick={() => setN((v) => clamp(v - 1, 1, 12))}>−</button>
            <span className="val">{n}</span>
            <button type="button" onClick={() => setN((v) => clamp(v + 1, 1, 12))}>+</button>
          </div>
        </span>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        {ENCOUNTER_DIFFICULTIES.map((d) => (
          <span key={d.nome} className="tag" title={d.desc}>
            {d.nome}: <strong>{targetThreat(n, d.nome)}</strong>
          </span>
        ))}
      </div>
      <div className="tiny muted" style={{ marginTop: 6 }}>
        Trivial N/2 · Fácil N−1 · Médio N · Difícil N+2 · Letal N+4 · Terror N+6. Ameaça Total = soma das Ameaças dos inimigos.
      </div>
    </div>
  );
}

export default function Compendium({ entries, setEntries, chars = [] }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Todos');
  const [origem, setOrigem] = useState<Origem>('Todos');
  const [tagFiltro, setTagFiltro] = useState('');
  const [ordem, setOrdem] = useState<'padrao' | 'nome' | 'categoria'>('padrao');
  const [form, setForm] = useState<HomebrewForm>(() => blankForm('Magia'));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [erroForm, setErroForm] = useState('');
  const [rolagem, setRolagem] = useState<RolagemGerador | null>(null);
  const [conjuroId, setConjuroId] = useState<string | null>(null);
  const [conjuroCharId, setConjuroCharId] = useState('');
  const [conjuroRes, setConjuroRes] = useState<{ nome: string; charNome: string; cast: QuickCast } | null>(null);

  const todasTags = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) for (const t of e.tags) if (t.trim()) set.add(t);
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const lista = entries.filter((e) => {
      const inCat = category === 'Todos' || e.category === category;
      const inOrigem = origem === 'Todos' || (origem === 'Homebrew' ? e.custom : !e.custom);
      const inTag = !tagFiltro || e.tags.includes(tagFiltro);
      const inQuery = !q || `${e.name} ${e.text} ${e.tags.join(' ')}`.toLowerCase().includes(q);
      return inCat && inOrigem && inTag && inQuery;
    });
    if (ordem === 'nome') return [...lista].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    if (ordem === 'categoria')
      return [...lista].sort(
        (a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name, 'pt-BR')
      );
    return lista;
  }, [entries, query, category, origem, tagFiltro, ordem]);

  const temFiltro = query.trim() !== '' || category !== 'Todos' || origem !== 'Todos' || tagFiltro !== '' || ordem !== 'padrao';

  function limparFiltros() {
    setQuery('');
    setCategory('Todos');
    setOrigem('Todos');
    setTagFiltro('');
    setOrdem('padrao');
  }

  /** Valida o formulário de homebrew antes de salvar. */
  function validarForm(): string {
    const nome = form.name.trim();
    if (nome.length < 2) return 'Dê ao homebrew um nome com pelo menos 2 caracteres.';
    if (nome.length > 80) return 'Use um nome com no máximo 80 caracteres.';
    const repetida = entries.some(
      (e) => e.id !== editingId && e.category === form.category && e.name.trim().toLowerCase() === nome.toLowerCase()
    );
    if (repetida) return `Já existe um homebrew “${nome}” na categoria ${form.category}. Mude o nome ou edite a entrada existente.`;
    if (form.category === 'Magia' && !form.efeitoMagia.trim()) return 'Escreva o efeito da magia (o que ela faz na mesa).';
    if (form.category === 'Regra' && !form.regraEfeito.trim()) return 'Escreva o efeito da regra.';
    if (form.category === 'Vantagem' && !form.vantagemEfeito.trim()) return 'Escreva o efeito da vantagem.';
    if (form.category === 'Inimigo' && (form.pool < 1 || form.vit < 1)) return 'Inimigo precisa de Pool e Vitalidade maiores que zero.';
    if (form.category === 'Arma' && form.danoBase < 0) return 'O dano da arma não pode ser negativo.';
    return '';
  }

  const customCount = entries.filter((e) => e.custom).length;
  const padroesDesatualizados = useMemo(() => {
    const porId = new Map(entries.map((e) => [e.id, e]));
    return DEFAULT_ENTRIES.some((padrao) => {
      const atual = porId.get(padrao.id);
      return !atual || (!atual.custom && (atual.text !== padrao.text || atual.name !== padrao.name));
    });
  }, [entries]);

  function patchForm(p: Partial<HomebrewForm>) {
    setForm((prev) => ({ ...prev, ...p }));
  }

  function save(entry: CompendiumEntry) {
    setEntries((prev) => {
      const exists = prev.some((x) => x.id === entry.id);
      return exists ? prev.map((x) => (x.id === entry.id ? entry : x)) : [entry, ...prev];
    });
    setEditingId(null);
    setShowForm(false);
    setErroForm('');
  }

  function salvarForm() {
    const erro = validarForm();
    if (erro) {
      setErroForm(erro);
      return;
    }
    setErroForm('');
    save(buildEntry(form, editingId ?? uid('home')));
  }

  function startNew(cat: CompendiumEntry['category'] = 'Magia') {
    setEditingId(null);
    setForm(blankForm(cat));
    setErroForm('');
    setShowForm(true);
  }

  function editar(entry: CompendiumEntry) {
    setEditingId(entry.id);
    setForm(formFromEntry(entry));
    setErroForm('');
    setShowForm(true);
  }

  function duplicar(entry: CompendiumEntry) {
    setEditingId(null);
    setForm({ ...formFromEntry(entry), name: `${entry.name} (minha versão)` });
    setErroForm('');
    setShowForm(true);
  }

  function remove(entry: CompendiumEntry) {
    if (!confirm(`Apagar “${entry.name}”?`)) return;
    setEntries((prev) => prev.filter((x) => x.id !== entry.id));
  }

  function restaurarPadroes() {
    if (
      !confirm(
        'Restaurar as entradas padrão do livro? As padrão voltam ao texto atual; seu homebrew é preservado.'
      )
    )
      return;
    setEntries((prev) => {
      const custom = prev.filter((e) => e.custom);
      const idsCustom = new Set(custom.map((e) => e.id));
      return [...custom, ...DEFAULT_ENTRIES.filter((e) => !idsCustom.has(e.id))];
    });
  }

  function rolarGerador(titulo: string, quantidade: number, padrao: RegExp, busca: string) {
    const dados = Array.from({ length: quantidade }, d6);
    const resultado = consultarGeradorConhecido(titulo, dados) || consultarTabela(padrao, dados);
    setRolagem({ titulo, dados, resultado });
    if (!resultado) {
      setCategory('Todos');
      setOrigem('Todos');
      setQuery(busca);
    }
  }

  function aplicarArquetipo(archetype: Archetype, subtype = '') {
    const stats = enemyStats(archetype, subtype);
    const base = ARCHETYPES.find((a) => a.nome === archetype);
    patchForm({
      archetype,
      subtype,
      pool: stats.pool,
      defesa: stats.defesa,
      vit: stats.vit,
      ameaca: stats.ameaca,
      inimigoDesc: form.inimigoDesc.trim()
        ? form.inimigoDesc
        : `${base?.uso ?? ''}${stats.nota ? ` · ${stats.nota}` : ''}`,
    });
  }

  function gerarInimigoNoForm() {
    const dados: [number, number, number] = [d6(), d6(), d6()];
    const r = gerarInimigoCore3d6(dados);
    const stats = enemyStats(r.archetype, r.subtipo);
    const base = ARCHETYPES.find((a) => a.nome === r.archetype);
    setForm((prev) => ({
      ...prev,
      name: prev.name.trim() || `${r.archetype} ${r.subtipo}`,
      archetype: r.archetype,
      subtype: r.subtipo,
      pool: stats.pool,
      defesa: stats.defesa,
      vit: stats.vit,
      ameaca: stats.ameaca,
      tricks: [r.trick],
      inimigoDesc: prev.inimigoDesc.trim()
        ? prev.inimigoDesc
        : `${base?.uso ?? ''}${stats.nota ? ` · ${stats.nota}` : ''}`,
    }));
    setRolagem({
      titulo: 'Gerador de inimigo — core (3d6)',
      dados,
      resultado: `${r.archetype} · ${r.subtipo} · truque: ${r.trick.split(':')[0]}`,
    });
  }

  function aplicarGrimorio(nome: string) {
    const p = GRIMORIO_PRESETS.find((x) => x.nome === nome);
    if (!p) return;
    patchForm({
      name: p.nome,
      sucessos: p.sucessos,
      acaoMagia: p.acao,
      areaMagia: p.area,
      magiaTipo: p.tipo,
      magiaDano: p.dano,
      magiaCura: p.cura,
      magiaZona: p.zona,
      magiaDuracao: p.duracao,
      magiaResistencia: p.resistencia,
      efeitoMagia: p.efeito,
    });
  }

  const counts = CATEGORIES.map((c) => ({ c, n: entries.filter((e) => e.category === c).length }));
  const archetypeDef = ARCHETYPES.find((a) => a.nome === form.archetype) ?? ARCHETYPES[1];
  const armaDanoFinal = form.danoBase + (form.qualidade === 'dano' ? 1 : 0);
  const armaEspacosFinal = Math.max(0, form.espacosArma - (form.qualidade === 'espaco' ? 1 : 0));

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Compêndio e homebrew</h2>
          <p>
            Consulta rápida das regras, magias, implantes, itens, vantagens e inimigos. Entradas{' '}
            <strong>padrão do livro</strong> se atualizam sozinhas a cada abertura; o seu{' '}
            <strong>homebrew</strong> fica salvo neste aparelho e entra nas buscas.
          </p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={restaurarPadroes}>
            Restaurar padrões
          </button>
          <button className="btn primary" onClick={() => startNew('Magia')}>
            + Criar homebrew
          </button>
        </div>
      </div>

      {padroesDesatualizados && (
        <div className="hint-box" role="status">
          Há entradas padrão novas ou corrigidas nos livros que ainda não estão aqui.{' '}
          <button className="btn sm" onClick={restaurarPadroes}>
            Restaurar padrões agora
          </button>{' '}
          (seu homebrew é preservado).
        </div>
      )}

      <div className="panel">
        <h3>Geradores do livro</h3>
        <p className="small muted">
          Interlúdio (Módulo 8): 1d6 define o clima do intervalo. Encontro rápido (Módulo 8) e
          inimigo em 30s (core): 3d6 cruzados nas tabelas do livro.
        </p>
        <div className="row">
          <button
            className="btn"
            onClick={() => rolarGerador('Interlúdio (1d6)', 1, /interlud/i, 'interlúdio')}
          >
            🎲 Interlúdio 1d6
          </button>
          <button
            className="btn"
            onClick={() =>
              rolarGerador('Encontro rápido — Módulo 8 (3d6)', 3, /(encontro|gerador).*3d6|3d6.*(encontro|gerador)/i, 'gerador')
            }
          >
            🎲 Encontro 3d6 (Módulo 8)
          </button>
          <button
            className="btn"
            onClick={() =>
              rolarGerador('Gerador de inimigo — core (3d6)', 3, /(inimigo|antagonista).*3d6|3d6.*(inimigo|antagonista)/i, 'gerador de inimigo')
            }
          >
            🎲 Inimigo 3d6 (core)
          </button>
        </div>
        {rolagem && (
          <div className="hint-box" role="status">
            <strong>{rolagem.titulo}:</strong> {rolagem.dados.join(' · ')}
            {rolagem.resultado ? (
              <> — {rolagem.resultado}</>
            ) : (
              <> — cruze os dados na tabela da entrada abaixo.</>
            )}
          </div>
        )}
        <AmeacaTotal />
      </div>

      <input
        className="input"
        placeholder="Buscar magia, item, truque, regra…"
        value={query}
        onChange={(ev) => setQuery(ev.target.value)}
        style={{ marginBottom: 10 }}
        aria-label="Buscar no compêndio"
      />

      <div className="row" style={{ marginBottom: 8 }}>
        {(['Todos', 'Padrão', 'Homebrew'] as Origem[]).map((o) => (
          <button key={o} className={`chip ${origem === o ? 'active' : ''}`} onClick={() => setOrigem(o)}>
            {o === 'Todos'
              ? `Todas (${entries.length})`
              : o === 'Padrão'
                ? `Padrão do livro (${entries.length - customCount})`
                : `Homebrew (${customCount})`}
          </button>
        ))}
      </div>

      <div className="row" style={{ marginBottom: 8 }}>
        <button className={`chip ${category === 'Todos' ? 'active' : ''}`} onClick={() => setCategory('Todos')}>
          Todos ({entries.length})
        </button>
        {counts.map(({ c, n }) => (
          <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
            {c}s ({n})
          </button>
        ))}
      </div>

      <div className="row" style={{ marginBottom: 14, gap: 8, alignItems: 'center' }}>
        <select
          className="select"
          style={{ width: 'auto', minWidth: 150 }}
          value={tagFiltro}
          onChange={(ev) => setTagFiltro(ev.target.value)}
          aria-label="Filtrar por etiqueta"
        >
          <option value="">Todas as etiquetas</option>
          {todasTags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          className="select"
          style={{ width: 'auto', minWidth: 150 }}
          value={ordem}
          onChange={(ev) => setOrdem(ev.target.value as typeof ordem)}
          aria-label="Ordenar resultado"
        >
          <option value="padrao">Ordem do livro</option>
          <option value="nome">Nome (A–Z)</option>
          <option value="categoria">Categoria</option>
        </select>
        <span className="tiny muted" role="status">
          {filtered.length} de {entries.length} entrada(s)
        </span>
        {temFiltro && (
          <button className="btn sm ghost" onClick={limparFiltros}>
            Limpar filtros
          </button>
        )}
      </div>

      {showForm && (
        <div className="panel" style={{ borderColor: 'var(--accent)' }}>
          <h3>{editingId ? 'Editar entrada homebrew' : 'Nova entrada homebrew'}</h3>
          {erroForm && (
            <div className="hint-box small" role="alert" style={{ color: 'var(--red)', borderColor: 'var(--red)' }}>
              {erroForm}
            </div>
          )}
          <div className="grid g2">
            <label className="field">
              <span>Nome</span>
              <input
                className="input"
                value={form.name}
                onChange={(ev) => patchForm({ name: ev.target.value })}
                placeholder="Ex: Lâmina de Sal"
              />
            </label>
            <label className="field">
              <span>Categoria</span>
              <select
                className="select"
                value={form.category}
                onChange={(ev) => {
                  const cat = ev.target.value as CompendiumEntry['category'];
                  setForm((prev) => ({ ...blankForm(cat), name: prev.name, tags: prev.tags }));
                  setErroForm('');
                }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>

          {form.category === 'Inimigo' && (
            <>
              <div className="grid g2">
                <label className="field">
                  <span>Arquétipo (valores fixos)</span>
                  <select
                    className="select"
                    value={form.archetype}
                    onChange={(ev) => aplicarArquetipo(ev.target.value as Archetype, '')}
                  >
                    {ARCHETYPES.map((a) => (
                      <option key={a.nome} value={a.nome}>
                        {a.nome} · {a.pool}/{a.defesa}/{a.vit}/{a.ameaca === 0.5 ? '½' : a.ameaca}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Subtipo (ajustes)</span>
                  <select
                    className="select"
                    value={form.subtype}
                    onChange={(ev) => aplicarArquetipo(form.archetype, ev.target.value)}
                  >
                    <option value="">Nenhum (base)</option>
                    {archetypeDef.subtipos.map((s) => (
                      <option key={s.nome} value={s.nome}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="tiny muted" style={{ margin: '-4px 0 10px', lineHeight: 1.5 }}>
                Horda 2/1/3/½ · Capanga 3/2/5/1 · Elite 5/3/9/2 · Chefe 7/4/14/3 · Lendário 8/5/20/4
                (ação extra, imune a falha crítica).
                {form.subtype && (
                  <>
                    {' '}Subtipos: Horda Enxame +1 Pool/−1 Vit · Capanga Bruto +1 Pool/−1 Def ·
                    Elite Muralha +1 Def/+1 Vit/−1 Pool · Chefe Mago +1 Mística etc.
                  </>
                )}
              </div>
              <div className="grid g3">
                <label className="field">
                  <span>Pool (2–8)</span>
                  <input className="input" type="number" min={2} max={8} value={form.pool}
                    onChange={(ev) => patchForm({ pool: clamp(Math.floor(Number(ev.target.value) || 0), ESCALAS_INIMIGO.pool.min, ESCALAS_INIMIGO.pool.max) })} />
                </label>
                <label className="field">
                  <span>Defesa (1–6)</span>
                  <input className="input" type="number" min={1} max={6} value={form.defesa}
                    onChange={(ev) => patchForm({ defesa: clamp(Math.floor(Number(ev.target.value) || 0), ESCALAS_INIMIGO.defesa.min, ESCALAS_INIMIGO.defesa.max) })} />
                </label>
                <label className="field">
                  <span>Vitalidade (3–20)</span>
                  <input className="input" type="number" min={3} max={20} value={form.vit}
                    onChange={(ev) => patchForm({ vit: clamp(Math.floor(Number(ev.target.value) || 0), ESCALAS_INIMIGO.vit.min, ESCALAS_INIMIGO.vit.max) })} />
                </label>
                <label className="field">
                  <span>Ameaça (½–4)</span>
                  <input className="input" type="number" min={0.5} max={4} step={0.5} value={form.ameaca}
                    onChange={(ev) => patchForm({ ameaca: clamp(Math.round((Number(ev.target.value) || 0) * 2) / 2, ESCALAS_INIMIGO.ameaca.min, ESCALAS_INIMIGO.ameaca.max) })} />
                </label>
                <label className="field">
                  <span>Dano do ataque (0–5)</span>
                  <input className="input" type="number" min={0} max={5} value={form.inimigoDano}
                    onChange={(ev) => patchForm({ inimigoDano: clamp(Math.floor(Number(ev.target.value) || 0), 0, 5) })} />
                </label>
                <label className="field">
                  <span>Redução / armadura (0–4)</span>
                  <input className="input" type="number" min={0} max={4} value={form.inimigoReducao}
                    onChange={(ev) => patchForm({ inimigoReducao: clamp(Math.floor(Number(ev.target.value) || 0), 0, 4) })} />
                </label>
              </div>
              <div className="row" style={{ marginBottom: 10 }}>
                <button type="button" className="btn sm" onClick={gerarInimigoNoForm}>
                  🎲 Gerador 3d6 (1–2 Capanga · 3–4 Elite · 5 Chefe · 6 Horda)
                </button>
                {archetypeDef.subtipos.length > 0 && (
                  <span className="tiny muted">
                    {archetypeDef.subtipos
                      .map((s) => `${s.nome}: ${s.nota ?? Object.entries(s.mods).map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${k}`).join(', ')}`)
                      .join(' · ')}
                  </span>
                )}
              </div>
              <div className="field">
                <span>Truques (máx. do arquétipo: Horda 0 · Capanga 1 · Elite 2 · Chefe 3 · Lendário 4)</span>
                <div className="row" style={{ gap: 6 }}>
                  {TRICKS.map((t) => {
                    const nome = t.split(':')[0];
                    const ativo = form.tricks.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        className={`chip ${ativo ? 'active' : ''}`}
                        title={t}
                        onClick={() =>
                          patchForm({
                            tricks: ativo ? form.tricks.filter((x) => x !== t) : [...form.tricks, t],
                          })
                        }
                      >
                        {ativo ? '✓ ' : ''}{nome}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid g2">
                <label className="field">
                  <span>Truque personalizado (opcional)</span>
                  <input className="input" value={form.truqueCustom} placeholder="Ex: Sopro de Fogo"
                    onChange={(ev) => patchForm({ truqueCustom: ev.target.value })} />
                </label>
                <label className="field">
                  <span>Fraqueza (opcional)</span>
                  <select className="select" value={form.weakness} onChange={(ev) => patchForm({ weakness: ev.target.value })}>
                    <option value="">Nenhuma</option>
                    {WEAKNESSES.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="tiny muted" style={{ margin: '-4px 0 10px' }}>{FRAQUEZA_DESCOBERTA}</div>
              <label className="field">
                <span>Descrição</span>
                <textarea className="textarea" value={form.inimigoDesc} placeholder="Conceito, tática, aparência…"
                  onChange={(ev) => patchForm({ inimigoDesc: ev.target.value })} />
              </label>
            </>
          )}

          {form.category === 'Arma' && (
            <>
              <div className="grid g2">
                <label className="field">
                  <span>Dano base (1–5)</span>
                  <select className="select" value={form.danoBase} onChange={(ev) => patchForm({ danoBase: Number(ev.target.value) })}>
                    {DANOS_BASE.map((d) => (
                      <option key={d.valor} value={d.valor}>{d.rotulo}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Zona ideal</span>
                  <select className="select" value={form.zonaIdeal} onChange={(ev) => patchForm({ zonaIdeal: ev.target.value })}>
                    {ZONAS_ARMA.map((z) => <option key={z}>{z}</option>)}
                  </select>
                  <span className="tiny muted">−1 dado por zona além da ideal.</span>
                </label>
                <label className="field">
                  <span>Espaços</span>
                  <select className="select" value={form.espacosArma} onChange={(ev) => patchForm({ espacosArma: Number(ev.target.value) })}>
                    {ESPACOS_ARMA.map((e) => <option key={e.valor} value={e.valor}>{e.rotulo}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Qualidade</span>
                  <select className="select" value={form.qualidade} onChange={(ev) => patchForm({ qualidade: ev.target.value })}>
                    {QUALIDADES.map((q) => <option key={q.valor} value={q.valor}>{q.rotulo}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Acesso (1–4)</span>
                  <input className="input" type="number" min={1} max={4} value={form.acessoArma}
                    onChange={(ev) => patchForm({ acessoArma: clamp(Math.floor(Number(ev.target.value) || 1), 1, 4) })} />
                </label>
                <label className="field">
                  <span>Riqueza para consultar (0–4)</span>
                  <input className="input" type="number" min={0} max={4} value={form.riqueza}
                    onChange={(ev) => patchForm({ riqueza: clamp(Math.floor(Number(ev.target.value) || 0), 0, 4) })} />
                </label>
              </div>
              <div className="hint-box" style={{ marginTop: 0 }}>
                Dano final <strong>{armaDanoFinal}</strong> · espaços <strong>{armaEspacosFinal}</strong> ·
                acesso: <strong>{acessoTextoRiqueza(form.riqueza, form.acessoArma)}</strong>.
                Regra: Acesso ≤ Riqueza−2 automático · Acesso = Riqueza−1 ou Riqueza automático 1× grátis ·
                Acesso = Riqueza+1 teste Presença+Saber Dif 2 · Acesso ≥ Riqueza+2 fora do alcance.
              </div>
              <label className="row small" style={{ gap: 6, margin: '8px 0' }}>
                <input type="checkbox" checked={form.tatico} onChange={(ev) => patchForm({ tatico: ev.target.checked })} />
                Item tático / artefato (concede um truque)
              </label>
              {form.tatico && (
                <label className="field">
                  <span>Truque concedido</span>
                  <input className="input" value={form.truqueItem} placeholder="Ex: Sopro de Fogo (Dano 3 em área, 1×/combate)"
                    onChange={(ev) => patchForm({ truqueItem: ev.target.value })} />
                </label>
              )}
              <label className="field">
                <span>Descrição / observações</span>
                <textarea className="textarea" value={form.armaDesc} onChange={(ev) => patchForm({ armaDesc: ev.target.value })} />
              </label>
            </>
          )}

          {form.category === 'Item' && (
            <>
              <div className="grid g2">
                <label className="field">
                  <span>Tipo</span>
                  <select className="select" value={form.itemTipo} onChange={(ev) => patchForm({ itemTipo: ev.target.value })}>
                    {TIPOS_ITEM.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Espaços{form.consumivel ? ' (consumível = 1 fixo)' : ''}</span>
                  <select className="select" value={form.consumivel ? 1 : form.itemEspacos} disabled={form.consumivel}
                    onChange={(ev) => patchForm({ itemEspacos: Number(ev.target.value) })}>
                    {[1, 2, 3].map((n) => <option key={n} value={n}>{n} espaço(s)</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Acesso (1–4)</span>
                  <input className="input" type="number" min={1} max={4} value={form.itemAcesso}
                    onChange={(ev) => patchForm({ itemAcesso: clamp(Math.floor(Number(ev.target.value) || 1), 1, 4) })} />
                </label>
                <label className="field">
                  <span>Riqueza para consultar (0–4)</span>
                  <input className="input" type="number" min={0} max={4} value={form.riqueza}
                    onChange={(ev) => patchForm({ riqueza: clamp(Math.floor(Number(ev.target.value) || 0), 0, 4) })} />
                </label>
                <label className="field">
                  <span>Redução (0–5)</span>
                  <input className="input" type="number" min={0} max={5} value={form.reducao}
                    onChange={(ev) => patchForm({ reducao: clamp(Math.floor(Number(ev.target.value) || 0), 0, 5) })} />
                </label>
                <label className="row small" style={{ gap: 6, alignSelf: 'end', paddingBottom: 12 }}>
                  <input type="checkbox" checked={form.consumivel}
                    onChange={(ev) => patchForm({ consumivel: ev.target.checked, itemEspacos: ev.target.checked ? 1 : form.itemEspacos })} />
                  Consumível (1 espaço e acaba no uso)
                </label>
              </div>
              <div className="hint-box" style={{ marginTop: 0 }}>
                Acesso: <strong>{acessoTextoRiqueza(form.riqueza, form.itemAcesso)}</strong>.
              </div>
              <label className="field" style={{ marginTop: 10 }}>
                <span>Efeito / descrição</span>
                <textarea className="textarea" value={form.itemDesc} onChange={(ev) => patchForm({ itemDesc: ev.target.value })} />
              </label>
            </>
          )}

          {form.category === 'Magia' && (
            <>
              <label className="field">
                <span>Modelo do grimório pronto (preenche abaixo)</span>
                <select className="select" value="" onChange={(ev) => aplicarGrimorio(ev.target.value)}>
                  <option value="">— escolher magia do grimório —</option>
                  {GRIMORIO_PRESETS.map((g) => (
                    <option key={g.nome} value={g.nome}>
                      {g.nome} · {g.sucessos} sucesso(s)
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid g2">
                <label className="field">
                  <span>Sucessos (escala)</span>
                  <select className="select" value={form.sucessos} onChange={(ev) => patchForm({ sucessos: Number(ev.target.value) })}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n >= 5 ? '5+' : n} — {SUCESSOS_MAGIA[n]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Conjuração</span>
                  <select className="select" value={form.acaoMagia} onChange={(ev) => patchForm({ acaoMagia: ev.target.value })}>
                    {ACOES_MAGIA.map((a) => <option key={a}>{a}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Tipo de efeito</span>
                  <select className="select" value={form.magiaTipo} onChange={(ev) => patchForm({ magiaTipo: ev.target.value })}>
                    {TIPOS_MAGIA.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Alcance / zona</span>
                  <select className="select" value={form.magiaZona} onChange={(ev) => patchForm({ magiaZona: ev.target.value })}>
                    {ZONAS_MAGIA.map((z) => <option key={z}>{z}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Dano base (0 = sem dano)</span>
                  <input className="input" type="number" min={0} max={10} value={form.magiaDano}
                    onChange={(ev) => patchForm({ magiaDano: clamp(Math.floor(Number(ev.target.value) || 0), 0, 10) })} />
                </label>
                <label className="field">
                  <span>Cura base (0 = sem cura)</span>
                  <input className="input" type="number" min={0} max={10} value={form.magiaCura}
                    onChange={(ev) => patchForm({ magiaCura: clamp(Math.floor(Number(ev.target.value) || 0), 0, 10) })} />
                </label>
                <label className="field">
                  <span>Duração</span>
                  <select className="select" value={form.magiaDuracao} onChange={(ev) => patchForm({ magiaDuracao: ev.target.value })}>
                    {DURACOES_MAGIA.map((d) => <option key={d}>{d}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Resistência</span>
                  <select className="select" value={form.magiaResistencia} onChange={(ev) => patchForm({ magiaResistencia: ev.target.value })}>
                    {RESISTENCIAS_MAGIA.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </label>
              </div>
              <label className="row small" style={{ gap: 6, marginBottom: 8 }}>
                <input type="checkbox" checked={form.areaMagia} onChange={(ev) => patchForm({ areaMagia: ev.target.checked })} />
                Magia de área (não rola contra Defesa; alvo gasta ação em Acrobacia Dif 2 para metade)
              </label>
              <label className="field">
                <span>Efeito / descrição</span>
                <textarea className="textarea" value={form.efeitoMagia} placeholder="Descreva o efeito narrativo e alvos…"
                  onChange={(ev) => patchForm({ efeitoMagia: ev.target.value })} />
              </label>
              <div className="hint-box" style={{ marginTop: 0 }}>
                Pilha Mente + Mística · em combate gasta 1 ação; fora de combate vira ritual (teste prolongado) ·
                falha crítica = Fadiga Mística (1d3 de Vitalidade) ou +1 Estresse.
              </div>
            </>
          )}

          {form.category === 'Regra' && (
            <>
              <div className="grid g2">
                <label className="field">
                  <span>Módulo / origem</span>
                  <select className="select" value={form.regraModulo} onChange={(ev) => patchForm({ regraModulo: ev.target.value })}>
                    {REGRA_MODULOS.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Descrição</span>
                  <input className="input" value={form.regraDescricao} placeholder="O que a regra cobre?"
                    onChange={(ev) => patchForm({ regraDescricao: ev.target.value })} />
                </label>
              </div>
              <label className="field">
                <span>Efeito (regra em texto)</span>
                <textarea className="textarea" value={form.regraEfeito} onChange={(ev) => patchForm({ regraEfeito: ev.target.value })} />
              </label>
              <div className="tiny muted" style={{ marginBottom: 8 }}>
                Salva como texto no compêndio: Descrição · Efeito · Módulo.
              </div>
            </>
          )}

          {form.category === 'Vantagem' && (
            <>
              <label className="field">
                <span>Efeito da vantagem</span>
                <textarea className="textarea" value={form.vantagemEfeito} placeholder="Ex: +1 dado em testes de Persuasão quando…"
                  onChange={(ev) => patchForm({ vantagemEfeito: ev.target.value })} />
              </label>
              <label className="field">
                <span>Custo</span>
                <input className="input" value={form.vantagemCusto} onChange={(ev) => patchForm({ vantagemCusto: ev.target.value })} />
              </label>
              <div className="hint-box" style={{ marginTop: 0 }}>
                Vantagens nativas dos livros ficam no catálogo padrão; aqui você cria vantagens do seu cenário/mesa.
              </div>
            </>
          )}

          {!['Inimigo', 'Arma', 'Item', 'Magia', 'Regra', 'Vantagem'].includes(form.category) && (
            <label className="field">
              <span>Texto / efeito</span>
              <textarea
                className="textarea"
                value={form.texto}
                onChange={(ev) => patchForm({ texto: ev.target.value })}
                placeholder="Ex: 3 sucessos · Dano 3 contra criaturas do vazio."
              />
            </label>
          )}

          <label className="field">
            <span>Etiquetas extras (separe com vírgula)</span>
            <input
              className="input"
              value={form.tags}
              onChange={(ev) => patchForm({ tags: ev.target.value })}
              placeholder="dano, área, acesso 3"
            />
          </label>
          {erroForm && !form.name.trim() && (
            <div className="tiny" style={{ color: 'var(--red)' }}>
              O nome é obrigatório para salvar.
            </div>
          )}
          <div className="row">
            <button
              type="button"
              className="btn primary"
              onClick={salvarForm}
              disabled={!form.name.trim()}
            >
              Salvar
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setEditingId(null);
                setShowForm(false);
                setErroForm('');
              }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="grid g2" style={{ marginTop: 14 }}>
        {filtered.length === 0 && <div className="empty">Nada encontrado. Tente outro termo.</div>}
        {filtered.map((entry) => (
          <article key={entry.id} className="entry">
            <div className="row between">
              <h4>
                {entry.name}
                <span className="badge-count" style={{ marginLeft: 6 }}>
                  {entry.custom ? 'homebrew' : 'padrão do livro'}
                </span>
              </h4>
              <div className="row" style={{ gap: 4 }}>
                {entry.custom ? (
                  <>
                    <button className="btn sm ghost" onClick={() => editar(entry)}>
                      Editar
                    </button>
                    <button className="btn sm danger" onClick={() => remove(entry)}>
                      ✕
                    </button>
                  </>
                ) : (
                  <button className="btn sm ghost" onClick={() => duplicar(entry)}>
                    Duplicar como homebrew
                  </button>
                )}
              </div>
            </div>
            <p>{entry.text}</p>
            {entry.category === 'Magia' && chars.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                {conjuroId === entry.id ? (
                  <div className="hint-box" style={{ margin: 0 }}>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <select
                        className="select"
                        style={{ width: 'auto', minWidth: 150 }}
                        value={conjuroCharId || chars[0].id}
                        onChange={(ev) => { setConjuroCharId(ev.target.value); setConjuroRes(null); }}
                        aria-label="Conjurador"
                      >
                        {chars.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      <button
                        className="btn sm primary"
                        onClick={() => {
                          const c = chars.find((x) => x.id === (conjuroCharId || chars[0].id)) ?? chars[0];
                          const cast = castSpell(c, entry);
                          setConjuroRes({ nome: entry.name, charNome: c.name, cast });
                        }}
                      >
                        🎲 Rolar conjuração
                      </button>
                      <button className="btn sm ghost" onClick={() => { setConjuroId(null); setConjuroRes(null); }}>
                        Fechar
                      </button>
                    </div>
                    {conjuroRes && conjuroRes.nome === entry.name && (
                      <div className="small" style={{ marginTop: 8 }}>
                        {conjuroRes.charNome}: {conjuroRes.cast.detalhe} = {conjuroRes.cast.pool}d6:{' '}
                        {conjuroRes.cast.roll.faces.join(' ')} = <strong>{conjuroRes.cast.roll.successes}</strong>{' '}
                        sucesso(s) contra Sucessos {conjuroRes.cast.info.cost}:{' '}
                        {conjuroRes.cast.ok
                          ? `funcionou com ${conjuroRes.cast.excedentes} excedente(s).`
                          : 'falhou.'}
                        {conjuroRes.cast.roll.critFail && (
                          <span style={{ color: 'var(--red)' }}> Falha crítica: Fadiga Mística — 1d3 de Vitalidade ou +1 Estresse.</span>
                        )}
                        {conjuroRes.cast.ok && conjuroRes.cast.info.damage > 0 && (
                          <> Dano base {conjuroRes.cast.info.damage} + {conjuroRes.cast.excedentes} excedente(s).</>
                        )}
                        {conjuroRes.cast.ok && conjuroRes.cast.info.heal > 0 && (
                          <> Cura base {conjuroRes.cast.info.heal} + {conjuroRes.cast.excedentes} excedente(s).</>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    className="btn sm"
                    onClick={() => {
                      setConjuroId(entry.id);
                      setConjuroCharId(chars[0].id);
                      setConjuroRes(null);
                    }}
                  >
                    ✨ Conjurar
                  </button>
                )}
              </div>
            )}
            <div className="tags">
              <span className="chip" style={{ fontSize: 12 }}>
                {entry.category}
              </span>
              {entry.tags.map((t) => (
                <span key={t} className="tag" style={{ fontSize: 12 }}>
                  {t}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
