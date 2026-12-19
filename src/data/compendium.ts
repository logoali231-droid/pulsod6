import type {
  CompendiumEntry,
  Character,
  Enemy,
  Encounter,
  Archetype,
  ModuleKey,
  Implante,
  PainelState,
} from '../types';
import {
  ARCHETYPES,
  TRICKS,
  WEAKNESSES,
  FRAQUEZA_DESCOBERTA,
  NAME_PARTS,
  AJUSTES_ANTAGONISTA,
  COMPLICATIONS,
  ESCALAS_INIMIGO,
} from './rules';
import { uid, clamp } from '../lib/dice';
import { emptyPainel } from '../lib/paineis';
import { VANTAGENS_CONHECIDAS } from '../lib/rules';

/** Id estável por slug do nome (merge de padrões novos preserva custom). */
export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const e = (
  name: string,
  category: CompendiumEntry['category'],
  tags: string[],
  text: string,
  fields?: CompendiumEntry['fields']
): CompendiumEntry => ({
  id: `${slugify(category)}-${slugify(name)}`,
  name,
  category,
  tags,
  text,
  custom: false,
  ...(fields ? { fields } : {}),
});

/** Implantes prontos do Módulo 2: a tabela manda no custo (DECISOES #10c). */
export interface ImplanteDef {
  name: string;
  efeito: string;
  /** Espaços ocupados conforme a tabela (0 quando o custo é Presença). */
  espacos: number;
  /** Perda de Presença conforme a tabela (0 ou 1). */
  presenca: number;
  custoTexto: string;
  /** Só o Braço Hidráulico oferece escolha na tabela. */
  escolha?: boolean;
}

export const IMPLANTES: ImplanteDef[] = [
  { name: 'Olho Biônico', efeito: '+1 dado em Percepção. Visão no escuro.', espacos: 1, presenca: 0, custoTexto: '1 espaço' },
  { name: 'Braço Hidráulico', efeito: '+1 dado em Luta. Dano desarmado vira 2 (leve).', espacos: 1, presenca: 0, custoTexto: '1 espaço ou −1 Presença', escolha: true },
  { name: 'Subderme', efeito: 'Redução de Dano 1. Não acumula com armadura física (vale só a maior redução).', espacos: 2, presenca: 0, custoTexto: '2 espaços' },
  { name: 'Interface Neural', efeito: 'Permite hackear sem cabo. +1 dado em Tecnologia.', espacos: 0, presenca: 1, custoTexto: '−1 Presença' },
  { name: 'Reflexo Booster', efeito: '+2 Iniciativa. 1×/combate age antes do primeiro turno mesmo perdendo a iniciativa.', espacos: 0, presenca: 1, custoTexto: '−1 Presença' },
  { name: 'Pulmão Sintético', efeito: 'Imune a gases e venenos. Aguenta o dobro do tempo sem ar.', espacos: 1, presenca: 0, custoTexto: '1 espaço' },
  { name: 'Pernas de Fibra', efeito: '+1 dado em Acrobacia. Salto vertical dobra a altura.', espacos: 2, presenca: 0, custoTexto: '2 espaços' },
];

export const DEFAULT_ENTRIES: CompendiumEntry[] = [
  // Magias do grimório (custos do grimório mandam; escala é guia — DECISOES #10a)
  e('Detecção', 'Magia', ['1 sucesso', 'ação', 'percepção'],
    'Pilha Mente + Mística · Sucessos 1: perceber o oculto / ler aura / truque menor · Ação em combate · Alcance Perto · Duração imediato · Sente a presença de magia, armadilhas ou criaturas ocultas em Perto.',
    { sucessos: 1, acaoMagia: 'Ação em combate', magiaTipo: 'Percepção', magiaDano: 0, magiaCura: 0, magiaZona: 'Perto', magiaDuracao: 'Imediato', magiaResistencia: 'Nenhuma', areaMagia: false, efeitoMagia: 'Sente a presença de magia, armadilhas ou criaturas ocultas em Perto.' }),
  e('Escudo Arcano', 'Magia', ['2 sucessos', 'ação', 'escudo'],
    'Pilha Mente + Mística · Sucessos 2: ilusão leve / telecinesia fraca / escudo · Ação em combate · Alcance Perto · Duração 1 turno · +2 Defesa para si ou para um aliado até o próximo turno.',
    { sucessos: 2, acaoMagia: 'Ação em combate', magiaTipo: 'Escudo', magiaDano: 0, magiaCura: 0, magiaZona: 'Perto', magiaDuracao: '1 turno', magiaResistencia: 'Nenhuma', areaMagia: false, efeitoMagia: '+2 Defesa para si ou para um aliado até o próximo turno.' }),
  e('Luz / Ilusão Menor', 'Magia', ['2 sucessos', 'ação', 'ilusão'],
    'Pilha Mente + Mística · Sucessos 2: ilusão leve / telecinesia fraca / escudo · Ação em combate · Alcance Longe · Duração 1 cena · Cria uma imagem do tamanho de uma pessoa ou ilumina uma zona (Longe).',
    { sucessos: 2, acaoMagia: 'Ação em combate', magiaTipo: 'Ilusão', magiaDano: 0, magiaCura: 0, magiaZona: 'Longe', magiaDuracao: '1 cena', magiaResistencia: 'Nenhuma', areaMagia: false, efeitoMagia: 'Cria uma imagem do tamanho de uma pessoa ou ilumina uma zona (Longe).' }),
  e('Bola de Fogo', 'Magia', ['3 sucessos', 'dano 3', 'área'],
    'Pilha Mente + Mística · Sucessos 3: dano direto / controle leve / invisibilidade · Ação em combate · Alcance Zona (Corpo a Corpo) · Dano 3 + sucessos excedentes em todos na zona · Área: não rola contra Defesa; alvo gasta a ação em Acrobacia (Dif 2) para sofrer metade do dano, arredondado para baixo.',
    { sucessos: 3, acaoMagia: 'Ação em combate', magiaTipo: 'Dano', magiaDano: 3, magiaCura: 0, magiaZona: 'Zona', magiaDuracao: 'Imediato', magiaResistencia: 'Acrobacia (Dif 2)', areaMagia: true, efeitoMagia: 'Dano 3 (base) + sucessos excedentes em todos numa zona (Corpo a Corpo).' }),
  e('Cura', 'Magia', ['3 sucessos', 'cura 3', 'ritual'],
    'Pilha Mente + Mística · Sucessos 3: dano direto / controle leve / invisibilidade · Ação em combate ou ritual (fora de combate exige teste prolongado) · Cura 3 + sucessos excedentes de Vitalidade.',
    { sucessos: 3, acaoMagia: 'Ação / Ritual', magiaTipo: 'Cura', magiaDano: 0, magiaCura: 3, magiaZona: 'Pessoal', magiaDuracao: 'Imediato', magiaResistencia: 'Nenhuma', areaMagia: false, efeitoMagia: 'Recupera 3 (base) + sucessos excedentes de Vitalidade. Fora de combate exige teste prolongado.' }),
  e('Invisibilidade', 'Magia', ['3 sucessos', 'ação', 'invisibilidade'],
    'Pilha Mente + Mística · Sucessos 3: dano direto / controle leve / invisibilidade · Ação em combate · Alcance Pessoal · Duração 1 cena · +2 dados em Furtividade. Quebra se o alvo atacar.',
    { sucessos: 3, acaoMagia: 'Ação em combate', magiaTipo: 'Invisibilidade', magiaDano: 0, magiaCura: 0, magiaZona: 'Pessoal', magiaDuracao: '1 cena', magiaResistencia: 'Nenhuma', areaMagia: false, efeitoMagia: '+2 dados em Furtividade. Quebra se o alvo atacar.' }),
  e('Controle Mental', 'Magia', ['4 sucessos', 'ação', 'controle'],
    'Pilha Mente + Mística · Sucessos 4: teleporte curto / cura grave / maldição · Ação em combate · Alcance Perto · Duração 1 cena · Resistência Vontade · O alvo fica Enfeitiçado (atitude muda 2 passos) por 1 cena.',
    { sucessos: 4, acaoMagia: 'Ação em combate', magiaTipo: 'Controle', magiaDano: 0, magiaCura: 0, magiaZona: 'Perto', magiaDuracao: '1 cena', magiaResistencia: 'Vontade', areaMagia: false, efeitoMagia: 'O alvo fica Enfeitiçado (atitude muda 2 passos) por 1 cena. Resiste com Vontade.' }),
  e('Teleporte', 'Magia', ['5 sucessos', 'ação', 'teleporte'],
    'Pilha Mente + Mística · Sucessos 5+: ritual grande / clima / portais · Ação em combate · Alcance Perto · Move-se para outra zona em Perto sem gastar movimento.',
    { sucessos: 5, acaoMagia: 'Ação em combate', magiaTipo: 'Teleporte', magiaDano: 0, magiaCura: 0, magiaZona: 'Perto', magiaDuracao: 'Imediato', magiaResistencia: 'Nenhuma', areaMagia: false, efeitoMagia: 'Move-se para outra zona em Perto sem gastar movimento.' }),
  e('Escala de magia (criar magias)', 'Regra', ['magia', 'módulo 1'], 'Pilha Mente + Mística. Sucessos 1: perceber o oculto / ler aura / truque menor; 2: ilusão leve / telecinesia fraca / escudo; 3: dano direto / controle leve / invisibilidade; 4: teleporte curto / cura grave / maldição; 5+: ritual grande / clima / portais. Nas magias prontas, quem manda é o custo do grimório.'),
  e('Falha crítica de magia', 'Regra', ['magia', 'módulo 1'], 'Zero sucessos nos dados e pelo menos dois 1s: Fadiga Mística — perde 1d3 de Vitalidade ou ganha +1 Estresse.'),
  e('Conjuração', 'Regra', ['magia', 'módulo 1'], 'Pilha = Mente + Mística, sem mana: o custo é o risco e o tempo. Em combate gasta 1 ação; fora dele, magias utilitárias, curas complexas e invocações são teste prolongado. Magias de área não rolam contra a Defesa; o alvo gasta a ação em Acrobacia (Dif 2) para sofrer metade do dano. Evolução: Mística 2 XP, ritual novo 3 XP, Foco Arcano 3 XP (ignora o −2 de Grave ao conjurar).'),

  // Implantes (da tabela do Módulo 2)
  ...IMPLANTES.map((i) =>
    e(i.name, 'Implante', [i.custoTexto], `${i.efeito} Custo da tabela: ${i.custoTexto}.`)
  ),
  e('Limite e evolução de implantes', 'Regra', ['cibernética', 'módulo 2'], 'Limite = Corpo − 1 implantes. O custo de cada um é o da tabela (só o Braço Hidráulico escolhe entre 1 espaço e −1 Presença). Evolução: expandir o chassi 4 XP (+1 no limite, vantagem Corpo Cibernético), upgrade 3 XP (Nível 1 → 2), Estabilizador Psicológico 5 XP (recupera 1 Presença).'),
  e('Hackeamento', 'Regra', ['cibernética', 'módulo 2'], 'Tecnologia (Mente). Invadir drone/rede simples: teste oposto de Tecnologia — vencendo, o drone ataca os inimigos por 1 turno ou você acessa a rede. Porta blindada/sistema complexo: teste prolongado (Dificuldade Total 5, limite de 3 rolagens). Apagar rastros: Tecnologia contra a Riqueza da corporação. Falha emite alerta e a segurança envia reforços (combate ou perseguição).'),

  // Armas e armaduras (§19: dano/redução e zonas ideais do §18.3)
  e('Soco / desarmado', 'Arma', ['dano 1', 'corpo a corpo'], 'Dano base 1 · Zona ideal: Corpo a Corpo · Espaços: 0 (desarmado). −1 dado por zona além da ideal.',
    { danoBase: 1, zonaIdeal: 'Corpo a Corpo', espacosArma: 1, acessoArma: 1, qualidade: 'nenhuma', tatico: false, truqueItem: '', armaDesc: 'Desarmado; ocupa 0 espaços.' }),
  e('Faca / arma leve', 'Arma', ['dano 2', 'corpo a corpo'], 'Dano base 2 · Zona ideal: Corpo a Corpo · Espaços: 1 (pequena). −1 dado por zona além da ideal.',
    { danoBase: 2, zonaIdeal: 'Corpo a Corpo', espacosArma: 1, acessoArma: 1, qualidade: 'nenhuma', tatico: false, truqueItem: '', armaDesc: '' }),
  e('Espada', 'Arma', ['dano 3', 'corpo a corpo'], 'Dano base 3 · Zona ideal: Corpo a Corpo · Espaços: 2 (média). −1 dado por zona além da ideal.',
    { danoBase: 3, zonaIdeal: 'Corpo a Corpo', espacosArma: 2, acessoArma: 2, qualidade: 'nenhuma', tatico: false, truqueItem: '', armaDesc: '' }),
  e('Pistola', 'Arma', ['dano 3', 'perto'], 'Dano base 3 · Zona ideal: Perto · Espaços: 1 (pequena). −1 dado por zona além da ideal.',
    { danoBase: 3, zonaIdeal: 'Perto', espacosArma: 1, acessoArma: 2, qualidade: 'nenhuma', tatico: false, truqueItem: '', armaDesc: '' }),
  e('Machado', 'Arma', ['dano 4', 'corpo a corpo'], 'Dano base 4 · Zona ideal: Corpo a Corpo · Espaços: 2 (média). −1 dado por zona além da ideal.',
    { danoBase: 4, zonaIdeal: 'Corpo a Corpo', espacosArma: 2, acessoArma: 2, qualidade: 'nenhuma', tatico: false, truqueItem: '', armaDesc: '' }),
  e('Rifle', 'Arma', ['dano 4', 'longe'], 'Dano base 4 · Zona ideal: Longe · Espaços: 2 (média). −1 dado por zona além da ideal.',
    { danoBase: 4, zonaIdeal: 'Longe', espacosArma: 2, acessoArma: 3, qualidade: 'nenhuma', tatico: false, truqueItem: '', armaDesc: '' }),
  e('Arma pesada / explosivo', 'Arma', ['dano 5', 'longe'], 'Dano base 5 · Zona ideal: Longe · Espaços: 3 (pesada). −1 dado por zona além da ideal.',
    { danoBase: 5, zonaIdeal: 'Longe', espacosArma: 3, acessoArma: 3, qualidade: 'nenhuma', tatico: false, truqueItem: '', armaDesc: '' }),
  e('Armas: dano, zona, espaços, acesso e qualidade', 'Regra', ['arma', 'equipamento'], 'Dano base: 1 Soco · 2 Faca/leve · 3 Espada/pistola · 4 Rifle/machado · 5 Pesada/explosivo. Zona ideal: Corpo a Corpo / Perto / Longe; −1 dado por zona além da ideal. Espaços: pequena 1 · média 2 · pesada 3. Acesso pela Riqueza: ≤ Riqueza−2 automático; = Riqueza−1 ou Riqueza 1× grátis; = Riqueza+1 teste Presença+Saber Dif 2; ≥ Riqueza+2 fora do alcance. Qualidade: +1 dano ou −1 espaço. Item tático/artefato concede um truque.'),
  e('Itens: tipo, espaços, acesso, redução e consumível', 'Regra', ['item', 'equipamento'], 'Item tem tipo, espaços (1–3), acesso pela Riqueza, redução (armadura/escudo) e pode ser consumível: ocupa 1 espaço e acaba no uso. Ex.: poção de cura recupera 3 de Vitalidade; granada causa Dano 4 em todos na mesma zona.'),
  e('Sem armadura', 'Armadura', ['redução 0'], 'Nenhuma redução de dano.'),
  e('Couro / colete', 'Armadura', ['redução 1'], 'Redução 1.'),
  e('Malha / kevlar', 'Armadura', ['redução 2'], 'Redução 2.'),
  e('Placas / tático', 'Armadura', ['redução 3'], 'Redução 3.'),
  e('Armadura pesada', 'Armadura', ['redução 4+'], 'Redução 4 ou mais. Reduções de fontes diferentes não acumulam: vale só a maior.'),

  // Itens de tesouro e consumíveis (§20.1)
  e('Arma de Qualidade', 'Item', ['acesso 3', '2 espaços'], '+1 de Dano (ex.: Espada Rúnica). Qualidade também pode ser −1 espaço ocupado.'),
  e('Armadura de Qualidade', 'Item', ['acesso 3', '2 espaços'], '+1 de Redução.'),
  e('Item Tático (óculos/alvo)', 'Item', ['acesso 2', '1 espaço'], 'Truque: Mirar (+2 dados no próximo ataque).'),
  e('Artefato Mágico', 'Item', ['acesso 4', '2 espaços'], 'Truque: Sopro de Fogo (Dano 3 em área, 1× por combate).'),
  e('Implante Raro', 'Item', ['acesso 3', '1 espaço'], 'Truque: Blindagem Reativa (+2 de Defesa no primeiro ataque).'),
  e('Poção de Cura', 'Item', ['consumível', '1 espaço'], 'Recupera 3 de Vitalidade. Destruída após o uso.'),
  e('Estímulo de Combate', 'Item', ['consumível', '1 espaço'], '+2 dados numa rolagem de ataque. Destruído após o uso.'),
  e('Granada', 'Item', ['consumível', '1 espaço'], 'Dano 4 em todos na mesma zona. Destruída após o uso.'),
  e('Kit de Ferramentas Avançado', 'Item', ['consumível', '1 espaço'], 'Remove a penalidade de improviso.'),

  // Inimigos (VI-B)
  e('Horda', 'Inimigo', ['ameaça ½', 'pool 2', 'def 1', 'vit 3', 'truques 0'], 'Multidão ou enxame (4–6 inimigos num statblock). Duas hordas = Ameaça 1; uma horda não conta sozinha para encontro médio — precisa de pelo menos 2. Subtipos: Enxame (+1 Pool, −1 Vit), Multidão (+1 Vit, −1 Pool).'),
  e('Capanga', 'Inimigo', ['ameaça 1', 'pool 3', 'def 2', 'vit 5', 'truques 1'], 'Obstáculo comum. Subtipos: Bruto (+1 Pool, −1 Def), Astuto (+1 Def, −1 Pool), Resistente (+2 Vit, −1 Pool).'),
  e('Elite', 'Inimigo', ['ameaça 2', 'pool 5', 'def 3', 'vit 9', 'truques 2'], 'Tenente, desafio real. Subtipos: Assassino (+1 Pool, −1 Vit), Muralha (+1 Def, +1 Vit, −1 Pool), Comandante (+1 Pool em testes de Ajudar).'),
  e('Chefe', 'Inimigo', ['ameaça 3', 'pool 7', 'def 4', 'vit 14', 'truques 3'], 'Vilão do arco. Subtipos: General (+1 Pool), Mago (+1 Mística), Mercador (+2 Presença efetiva em testes sociais).'),
  e('Lendário', 'Inimigo', ['ameaça 4', 'pool 8', 'def 5', 'vit 20', 'truques 4'], 'Boss de campanha. Age 2× por rodada e não morre por falha crítica comum — só por dano real (a crítica só o deixa exposto). Subtipos: Dragão (+2 Vit, +1 Def, truque Sopro), Imperador (+1 Pool, truque Comando), Horror (+1 Pool, truque Presença).'),
  e('Ajustes de antagonista', 'Regra', ['inimigos', 'mestre'], 'Fraco −1 Ameaça · Reforçado +1 Ameaça · Armadura 1–3 (redução) · Arma melhor +1 dano · Muitos (3+) +1 ataque e −1 Defesa · Sozinho +1 Vit e +1 Defesa. Especialidade opcional: +1 dado numa área (o NPC rola só o pool em qualquer teste). Escalas: Pool 2–8, Defesa 1–6, Vit 3–20, Ameaça ½–4.'),
  e('Fraquezas de inimigo', 'Regra', ['inimigos'], `Fraqueza é opcional. ${WEAKNESSES.join(' · ')}. ${FRAQUEZA_DESCOBERTA}`),

  // Truques
  ...TRICKS.map((t) => e(t.split(':')[0], 'Truque', ['inimigo'], t)),

  // Vantagens nomeadas nos livros (catálogo padrão; homebrew de Vantagem fica junto)
  ...VANTAGENS_CONHECIDAS.map((v) =>
    e(v.nome, 'Vantagem', ['livro'], `Efeito: ${v.efeito} · Custo: 1 ponto na criação · 3 XP na evolução`, {
      vantagemEfeito: v.efeito,
      vantagemCusto: '1 ponto na criação · 3 XP na evolução',
    })
  ),

  // Regras do núcleo
  e('Dificuldades', 'Regra', ['teste', 'alvo'], 'Rotina 1 · Média 2 · Difícil 3 · Muito Difícil 4 · Heroico 5 · Sobre-humano 6+. O narrador diz a dificuldade antes da rolagem. Nunca role sem risco.'),
  e('Resolução básica', 'Regra', ['pilha', 'd6'], 'Pilha = Atributo + Perícia + Especialização (+1 quando se aplica) + modificadores. Cada 4–6 é 1 sucesso; excedentes = sucessos − exigido (negativo vira 0).'),
  e('Regra do mínimo', 'Regra', ['pilha'], 'A pilha nunca zera: mínimo 1 dado, e só o 6 conta.'),
  e('Limites do pool', 'Regra', ['pilha'], 'Mínimo 1, máximo 12 dados rolados. Acima de 12, cada 2 dados extras viram 1 sucesso automático.'),
  e('Críticos', 'Regra', ['sucesso', 'falha'], 'Sucesso crítico é opcional: se a mesa ligar, 6 = 2 sucessos. Falha crítica: zero sucessos nos dados e pelo menos dois 1s (sucessos automáticos não apagam a crítica). Consequência: teste normal complicação imediata; prolongado perde 1 sucesso acumulado; oposto perde a disputa e dá vantagem narrativa ao defensor.'),
  e('Sucesso parcial', 'Regra', ['opcional'], 'Regra opcional da mesa: falhar por 1 sucesso vira sucesso com complicação (custo do narrador). Usar em investigação, negociação e infiltração. Não usar em combate direto nem em resistências.'),
  e('Oposição', 'Regra', ['teste'], 'Ambos rolam; mais sucessos vence e o empate é do defensor. Não se subtraem pilhas; a diferença (margem) só conta quando uma regra exige.'),
  e('Trabalho em equipe', 'Regra', ['ajuda'], 'O líder rola Atributo + Perícia. Cada ajudante rola só o Atributo contra Dif 2 e, com 2+ sucessos, dá +1 dado ao líder — exceção ao empilhamento: até +2 dados no total. Em combate, Ajudar segue a mesma regra (+1 por aliado, teto +2). Mutirão em prolongado: opção A líder com bônus dos ajudantes; opção B todos rolam a pilha cheia e somam, mas zero sucessos de alguém gasta a tentativa e falha crítica subtrai 1 acumulado.'),
  e('Empilhamento de modificadores', 'Regra', ['modificador'], 'Tipos diferentes coexistem. Mesmo tipo e mesmo sinal: só o maior vale (+2 e +2 = +2). Mesmo tipo, sinais opostos: cancelamento parcial (+2 e −1 = +1 líquido). Fonte duplicada: só uma vale. Tipos: dados (pilha), sucessos automáticos (resultado), Defesa (alvo do atacante), Vontade (pilha e alvo mental), Vitalidade (teto), Iniciativa (ordem) e Dificuldade (exigência).'),
  e('Teste prolongado', 'Regra', ['teste'], 'Dificuldade Total de sucessos acumulados, limite de rolagens e tempo por rolagem. Zero sucessos gasta uma tentativa; falha crítica perde 1 sucesso acumulado. Ex.: porta blindada Dificuldade Total 5, limite de 3 rolagens.'),
  e('Combate — ordem e zonas', 'Regra', ['rodada'], 'Iniciativa fixa = Agilidade + Mente, maior para menor; empate: Reflexos Rápidos, depois maior Agilidade, depois 1d6. Cada rodada: 1 ação + 1 movimento. Zonas Corpo a Corpo / Perto / Longe; mover 1 zona = 1 movimento. Arma 1 zona além da ideal: −1 dado; 2 além: −2. Sair de Corpo a Corpo pede Acrobacia/Furtividade (Dif 2); falhar dá ataque livre.'),
  e('Ataque e Defesa', 'Regra', ['combate'], 'Defesa passiva = 2 + (Agilidade ÷ 2, arredondado para baixo), mais cobertura e vantagens; Caído/Morrendo/Morto tem Defesa 0. O atacante rola Atributo + Perícia e acerta com sucessos ≥ Defesa; excedentes somam no dano. Defesa Ativa (opcional): gasta a ação do próximo turno e rola Acrobacia ou Luta — defensor ≥ atacante erra o ataque; atacante maior acerta com excedentes = diferença. Empate é do defensor.'),
  e('Ações táticas', 'Regra', ['combate'], 'Defender Totalmente: +2 Defesa · Mirar: +2 dados no próximo ataque · Ajudar: Dif 2 = +1 dado a um aliado (até +2 com dois aliados) · Mover: 1 zona (2 com ação + movimento).'),
  e('Dano e cura', 'Regra', ['vit'], 'Dano bruto = dano da arma + excedentes. Dano final = bruto − redução (mín. 0); reduções de fontes diferentes não acumulam. Dano igual à Vit atual derruba para Caído; dano novo em Caído vira Morrendo. Vitalidade nunca fica negativa.'),
  e('Estados', 'Regra', ['vit'], 'Ileso (Vit > Máx/2) · Ferido (2 < Vit ≤ Máx/2, −1 dado em tudo) · Grave (0 < Vit ≤ 2, −2 dados, sem correr) · Caído (Vit 0, Defesa 0, Vontade Dif 2 por turno ou fica inconsciente) · Morrendo (Vit 0 + dano novo, Vigor Dif 3 por turno ou morre) · Morto (só por morte instantânea).'),
  e('Estabilização', 'Regra', ['cura'], 'Medicina (Dif 2, com perícia), improviso (Dif 3, material mínimo) ou mágica (Dif 3) aplicam Estabilizado: para de rolar Vigor, permanece inconsciente e não morre por tempo. Perde a estabilização ao sofrer dano ≥ 1 ou após 1 dia sem cura. Inconsciência por Vontade falhada não estabiliza.'),
  e('Recuperação e procedimentos', 'Regra', ['descanso'], 'Descanso curto (1 cena): 1 Vitalidade. Longo (1 noite): Corpo em Vitalidade e remove 1 Fadiga. Total (1 dia): metade da Vitalidade máxima. Primeiros socorros (1 ação, Dif 2): estabiliza. Tratamento (10 min, Dif 3): cura 2 + excedentes, 1× por ferimento. Cirurgia (1 hora, Dif 4): cura 5 + excedentes.'),
  e('Morte instantânea', 'Regra', ['dano'], 'Um golpe único mata se o dano final ≥ Vit Máx + Vit atual (alvo com Vit > 0) ou ≥ Vit Máx (alvo em 0). Não é acumulativa: vários golpes pequenos nunca matam instantaneamente.'),
  e('Fadiga', 'Regra', ['viagem'], '0–3. 1 = −1 dado de Corpo · 2 = −1 dado em tudo · 3 = −2 dados e sem correr. Descanso longo remove 1.'),
  e('Exploração e viagem', 'Regra', ['viagem'], '1 rolagem de perigo por dia (Vigor ou Sobrevivência): Amena Dif 1, Adversa 2, Extrema 3, Letal 4. Falha +1 Fadiga, falha crítica +2. Escalas de tempo: Cena, Turno de Exploração (10 min), Período (4–6h), Jornada (1 dia).'),
  e('Estresse', 'Regra', ['sanidade', 'módulo 3'], '0–5, efeitos sobrepostos: 1 = −1 social · 2 = −1 em tudo · 3 = fobia ativa (Vontade Dif 3 diante do gatilho) · 4 = −2 em tudo e alucinações · 5 = colapso por 1 cena. O −1 social soma com o de tudo; o −2 substitui o −1 em tudo. Recuperação: descanso seguro 1 dia −1, ponto de Laço −1, tratamento Dif 3 −2 (1×/dia).'),
  e('Interação social', 'Regra', ['atitude'], 'Atitude Hostil/Neutro/Amistoso (extremos Aliado/Inimigo Jurado só por evento). Dif para mover: Amistoso 1, Neutro 2, Hostil 3. Sucesso sobe 1 passo, 3+ excedentes sobem 2, falha não muda nada, falha crítica desce 1. Limite de 2 passos por cena por NPC e precisa de alavanca. Intimidação move por medo: se a ameaça cai, volta 1 passo. Falha crítica social: boato, aliado perdido, preço sobe, informação errada, inimigo ganha vantagem ou Marca.'),
  e('Duelo de argumentos', 'Regra', ['social'], 'Resistência Social do PC = Vontade (Presença + Mente); do NPC: Capanga/Plebeu 3, Elite/Nobre menor 5, Chefe/Rei/Mente Brilhante 8. O NPC rola só o pool dele (Capanga 3, Elite 5, Chefe 7). A cada rodada ambos rolam (Presença + perícia social ou Mente + Saber/Tecnologia); a margem de sucessos é dano social na Resistência do perdedor; empate ninguém perde. Resistência em 0 cede algo significativo. Alavanca (prova, segredo, lógica impecável) dá +2 dados; alavanca irrefutável pode dar +1 ou +2 sucessos automáticos. Recupera após uma cena de descanso. Intimidação em combate causa dano social: Resistência em 0 foge ou se rende.'),
  e('Progressão', 'Regra', ['xp'], 'XP no fim da sessão, 3 gatilhos de 1 XP (comparecer, avançar o objetivo, interpretação/uso de desvantagem), máximo 3 por sessão. Custos: perícia +1 = 2 XP (máx. 5) · vantagem nova = 3 XP (máx. 5) · remover desvantagem = 3 XP (trauma de Sanidade = 5 XP) · atributo 1→2 = 4 XP, 2→3 = 6, 3→4 = 8, 4→5 = 12 (teto humano 5). Com o módulo Poderes Sobre-humanos ligado não há teto: atributo e perícia passam de 5 (atributo 5→6 = 16 XP, 6→7 = 20, 7→8 = 24…). Treino opcional: justificar o uso/treino na ficção.'),
  e('Riqueza e mercado', 'Regra', ['equipamento'], 'Riqueza 0 Miserável · 1 Pobre · 2 Médio (padrão) · 3 Rico · 4 Abastado; vantagem Recursos +1. Aquisição: Acesso ≤ Riqueza−2 automático; Acesso = Riqueza−1 ou Riqueza automático (1 item daquele degrau por Período); Acesso = Riqueza+1 teste Presença + Saber (Dif 2); Acesso ≥ Riqueza+2 fora do alcance.'),
  e('Riqueza Temporária, investir e vender', 'Regra', ['equipamento', 'tesouro'], 'Tesouro é Riqueza Temporária (bandidos 1, cofre de dragão 3, montanha de ouro 4), sem contar moedas. Gastar o tesouro consome o nível inteiro gasto e compra item do Acesso dele. Investir: juntar tesouros cuja soma alcança o próximo nível e gastar todos sobe a Riqueza base em 1. Vender item de Acesso 3+ rende +1 de Riqueza Temporária (ou troca por item do mesmo Acesso); Acesso 1–2 é só troco narrativo. Baixar 1 nível de Riqueza compra 1 sucesso automático numa negociação.'),
  e('Inventário e sobrecarga', 'Regra', ['carga'], 'Espaços = Corpo + 3. Arma pequena 1, média 2, pesada 3; armadura leve 1, pesada 2; kit 1; mochila ocupa 1 e dá +2 de capacidade; implantes e elixires ocupam o espaço da tabela. Passar do limite: 1 além = −1 dado em testes físicos (Agilidade/Corpo); 2+ além = −2 dados e sem correr.'),
  e('Kit de Conceito (criação)', 'Regra', ['criação'], 'Equipamento inicial sem rolar: 1 arma de Acesso 2 coerente com o conceito (dano 2 ou 3), 1 armadura de Acesso 2 (redução 1 ou 2), 1 kit de 1 espaço e itens narrativos grátis. Item melhor (Acesso 3–4) pode trocar a Riqueza base, com aval do narrador. Em escassez (Módulo 10), o grupo começa com Estoque 2.'),
  e('Calibragem de encontro', 'Regra', ['mestre'], 'Ameaça Total = soma das Ameaças. Para N PCs: Trivial N/2 · Fácil N−1 · Médio N · Difícil N+2 · Letal N+4 · Terror N+6. Ex.: 4 PCs no Médio (Ameaça 4) = 4 Capangas, 2 Elites ou 1 Chefe + 1 Capanga. Variedade: nunca todos do mesmo tipo sem ajustar a ameaça. Todo encontro tem objetivo, obstáculo e consequência.'),
  e('Tipos de encontro e 3 atos', 'Regra', ['mestre'], 'Combate (ataque contra Defesa, 3–6 rodadas), Perseguição (prolongados opostos, 5 marcadores para fugir), Negociação (subir 2 passos de atitude), Exploração (3–5 testes, falhas geram Fadiga/combate) e Puzzle (prolongado Dif Total 6–10). Atos: 1 Abertura (escolha tática), 2 Escalada (complicação 1d6: Reforço, Terreno, Refém, Objetivo muda, Ambiente, Aliado do inimigo), 3 Clímax (resolução e escolha moral).'),
  e('Gerador de inimigo do core (3d6)', 'Regra', ['mestre', 'sorteio'], '1º dado: arquétipo (1–2 Capanga, 3–4 Elite, 5 Chefe, 6 Horda). 2º dado: subtipo. 3º dado: truque. É diferente do gerador de encontro do Módulo 8.'),
  e('Cenários', 'Regra', ['cenário'], 'Fantasia liga Magia, Culinária, Base e Laços (Tecnologia→Ofícios, Conduzir→Montaria, Atirar→Arremesso, Medicina→Curandeirismo). Cyberpunk liga Cibernética, Base (nave) e Domínio (Conduzir→Pilotar). Terror liga Magia só por rituais, Sanidade e Laços (Tecnologia→Arqueologia/Ocultismo; Estresse sem Laço leva 2 dias). Pós-Apocalíptico liga Culinária, Base e Laços, com Riqueza zerada e escambo por teste oposto (Tecnologia→Gambiarra, Medicina→Remédio de Sucata).'),

  // Módulos 3–7
  e('Sanidade e trauma', 'Regra', ['módulo 3'], 'Presenciar horror pede Vontade: Estranho Dif 1, Assustador 2, Perturbador 3, Insuportável 4, Cósmico 5; falhar +1 Estresse (+2 na crítica). Trauma: Estresse 5 e falhar na recuperação por 3 sessões seguidas cria desvantagem permanente, removível por 5 XP com justificativa forte.'),
  e('Laços: gastos', 'Regra', ['módulo 4'], 'Cada Laço 0–3 (total máximo Presença + 1), pontos próprios com teto igual ao nível; gastar não baixa o nível. Apoio +1 dado (pode declarar após a rolagem), Presença Protetora exige Laço 2+ (resiste a medo sem rolar), Sacrifício absorve metade do dano do aliado arredondado para cima. Recupera 1 ponto por sessão e 1 por descanso longo com o aliado. Laço 3 aparece na cena 1×/sessão.'),
  e('Culinária e elixires', 'Regra', ['módulo 5'], 'Sobrevivência (comida) ou Medicina (elixir), Dif 2–4 pelos ingredientes, 1 turno de exploração. Sucesso remove 1 Fadiga do grupo; 3+ excedentes +1 dado em Vigor até o próximo descanso; falha crítica intoxica (−1 dado em Corpo por 1 Período). Elixires (1 espaço): Cura 3, Foco Mental +2 num teste de Mente, Fúria +1 dano/−1 Defesa por 1 cena, Antídoto remove veneno/intoxicação. Reserva do grupo 0–4, −1/dia de viagem, 0 = +1 Fadiga/dia.'),
  e('Base: ações e crafting', 'Regra', ['módulo 6'], 'Base do grupo, Nível 0–3, ativos Defesa/Recurso/Oficina/Alcance com teto nível+1 cada. 1 ação por Período rolando 3 + ativo: Construir (Oficina; Dif 2 ativo, Dif 3 nível), Produzir (Recurso), Defender (Defesa), Recrutar (Alcance). Crafting Tecnologia Dif 2–5, 1 Período a 1 Jornada; 3+ excedentes +1 qualidade. Sobe de nível com 3 XP do grupo ou missão épica.'),
  e('Domínio: ações e crise', 'Regra', ['módulo 7'], 'Organização do grupo, Poder 0–4, ativos Agentes/Bens/Influência/Recursos 0–4. 1 ação por Período rolando o Poder: Dif 2 normal, 3 contra resistência, 4 ambiciosa. Expandir, Consolidar, Diplomar, Atacar, Defender, Recrutar. Líder com Persuasão ou Saber ≥ 3 dá +1 dado. Poder sobe por Expandir ou 4 XP (que concede +1 num ativo). Perder 3+ ativos derruba o Poder; Poder 0 por 3 Períodos dissolve.'),

  // Módulo 8 — Fluxo
  e('Interlúdio (1d6)', 'Regra', ['módulo 8', 'interlúdio'], '1 Tranquilo: conversa na fogueira, recupera 1 Fadiga/Estresse. 2 Clima Hostil: Vigor Dif 2 ou Fadiga. 3 Rastros: investigar (Percepção) ou ignorar. 4 Viajantes: NPC cruza o caminho, role a Atitude. 5 Beleza/Descoberta: paisagem ou item fascinante. 6 Perigo Iminente: predador/patrulha se aproxima, Furtividade ou Iniciativa. Role só quando o ritmo pede.'),
  e('Gerador de encontro do Módulo 8 (3d6)', 'Regra', ['módulo 8', 'sorteio'], 'Dado 1 (o quê): 1–2 combate, 3–4 desafio ambiental, 5–6 interação social. Dado 2 (ameaça): 1–2 Fácil (N−1), 3–4 Médio (N), 5–6 Difícil (N+2). Dado 3 (complicação): 1 presos no local, 2 alguém se machuca, 3 perderam um item, 4 prazo, 5 o inimigo sabe algo, 6 ambiente mudando.'),
  e('Relógio de Eventos', 'Regra', ['módulo 8', 'relógio'], 'Relógio 0–6 do grupo: marca 1 a cada ação dos jogadores (ou Período em viagem), falha crítica marca 2, sucesso com 3+ excedentes apaga 1. No 6, o evento ruim acontece (bomba explode, guarda chega, vítima morre).'),

  // Módulo 9 — Negociação
  e('Alavancagem de negociação', 'Regra', ['módulo 9'], 'Suborno com 1 nível de Riqueza Temporária: +2 dados sociais. Riqueza base maior que a do NPC: +1 dado em Persuasão/Intimidação. Baixar 1 nível de Riqueza (base ou temporária): compra 1 sucesso automático.'),
  e('Contratos', 'Regra', ['módulo 9'], 'Contrato simples = Laço 1 com o NPC/facção; quebrar perde o Laço e rende Marca (−1 social até limpar na ficção). Contrato de garantia empenha um ativo (item raro, refém, território): quem trai perde o ativo para o outro lado.'),
  e('Aquisição hostil e Duelo de Negócios', 'Regra', ['módulo 9'], 'Duelo de Argumentos contra o líder; cada nível de Riqueza Temporária gasto compra 1 sucesso automático contra a Resistência Social dele (Capanga 3, Elite 5, Chefe 8, +2 Tubarão dos Negócios). Alavancas: dossiês, monopólios, ações. Cada margem extrai uma concessão. Resistência em 0: vende, renuncia ou se junta ao grupo.'),
  e('Falência', 'Regra', ['módulo 9'], 'Falha crítica em negociação: perde o acordo, Riqueza base cai 1 nível e ganha a desvantagem Marca (credores ou a lei no encalço).'),

  // Módulo 10 — Sobrevivência
  e('Estoque e abastecimento', 'Regra', ['módulo 10'], 'Estoque do grupo 0–4 substitui a Riqueza; escassez começa com 2. Achar água/caça/saque +1; cada dia de viagem −1; Estoque 0 no consumo = +1 Fadiga para o grupo. Gasto Arriscado só com Estoque 1: role 1d6, 1–2 zera e algo quebra, 3+ o item dura.'),
  e('Clima, abrigo e descanso seguro', 'Regra', ['módulo 10'], 'Clima 1×/dia ou Período: Vigor contra Amena 1, Adversa 2, Extrema 3, Letal 4. Falha +1 Fadiga; em Fadiga 3 perde 1 de Vitalidade por falha. Abrigo + 1 Estoque = sucesso automático no clima do dia. Remover 1 Fadiga exige Descanso Seguro: 1 Estoque + local protegido; sem Estoque, descanso não remove Fadiga.'),
  e('Doenças e venenos', 'Regra', ['módulo 10'], 'Falha crítica em combate ou mordida: Vigor Dif 3. Falhar contrai doença/infecção: perde 1d3 de Vitalidade a cada descanso longo até Medicina Dif 3 ou gastar 1 Estoque (antídoto/remédio).'),
  e('Munição e armas improvisadas', 'Regra', ['módulo 10'], 'Zero sucessos e pelo menos um 1 num ataque à distância = sem munição (gatilho diferente da falha crítica); recarregar custa 1 Estoque ou troca para corpo a corpo. Arma improvisada: dano 1–2 e quebra na falha crítica.'),
  e('Sobrevivência ativa', 'Regra', ['módulo 10'], 'Caçar/Coletar: teste prolongado de Sobrevivência (Dif 2, 2 rolagens), sucesso recupera 1 Estoque. Mapear/Rastrear: Sobrevivência Dif 2 evita se perder/emboscada e dá +1 dado de Iniciativa se houver combate.'),

  // Módulo 11 — Veículos
  e('Veículo: atributos e dano', 'Regra', ['módulo 11'], 'Integridade 5 (carro) a 20 (nave/tanque), Blindagem 1–4, Manobrabilidade soma ao Conduzir (esportivo +2, caminhão 0). Defesa em movimento = 3 + Manobrabilidade (piloto pode rolar Conduzir como Defesa ativa). Dano = arma + excedentes − Blindagem. Integridade 0 quebra; piloto e passageiros sofrem metade do dano destruidor. Atirar em movimento rápido: −2 dados sem torre estabilizada.'),
  e('Perseguição e manobras', 'Regra', ['módulo 11'], 'Zonas Colado → Perto → Longe → Fugiu; teste oposto de Conduzir por rodada e o vencedor escolhe: Aproximar (para Colado), Escapar (para Fugiu), Ponto Cego (+2 ao atirador no próximo turno) ou Aríete (Colado, dano 4 + margem). Manobras: Desviar Dif 3 (falhar: dano 3 e perde controle), Salto Dif 4, Tiro de Precisão (+2 na dificuldade; tira 1 de Manobrabilidade ou para o veículo).'),
  e('Montarias', 'Regra', ['módulo 11'], 'Veículos vivos: Integridade é a Vitalidade do animal, ágeis dão +1 de Manobrabilidade e o animal ataca por conta própria (regras de NPC) enquanto o piloto age.'),

  // Módulo 12 — Poderes
  e('Poderes: custo e escala', 'Regra', ['módulo 12'], 'Pilha = atributo base (Corpo ou Mente, definido pelo narrador) + Foco, 1 ação. Falhar ou forçar custa 1 Fadiga ou 1 Estresse; Fadiga 3 ou Estresse 5 impede usar. Escala: 1 truque, 2 aprimorado, 3 sobre-humano (voo em Perto, rajada dano 3, telecinesia de carro), 4 lendário (teleporte, ler mentes, regeneração), 5+ divino. Foco 2 XP/nível, poder novo 3 XP.'),
  e('Poderes prontos', 'Regra', ['módulo 12'], 'Rajada de Energia (nível 3): dano 3 + excedentes; falhar sofre 1d3 de Vitalidade. Voo (nível 3): qualquer zona; falhar cai. Regeneração (nível 4): 1 ação recupera 3 + excedentes. Telecinesia (nível 3): move objetos do tamanho de uma pessoa; com 4 sucessos arremessa causando dano 3.'),
  e('Mutações', 'Regra', ['módulo 12'], 'A cada 2 níveis de Foco comprados, 1 mutação obrigatória (não conta no teto de desvantagens da criação): física (pele escamada, olhos brilhantes, braço deformado) ou mental (sussurros, frieza emocional, sede de energia).'),

  // Módulo 13 — Investigação
  e('Regra dos Três e coleta de pistas', 'Regra', ['módulo 13'], 'O narrador prepara 3 pistas por conclusão importante. Coleta: sucesso acha a pista; 3+ excedentes acham detalhe extra; falha ainda entrega a pista com complicação (tempo, alarme, suspeito percebe, Fadiga/Estresse).'),
  e('Quadro de Dedução e Eureka', 'Regra', ['módulo 13'], 'Os jogadores apresentam a teoria e o narrador julga se está correta e quão correta, sem rolagem: certa revela o próximo passo, com furo aponta a contradição. Eureka: travado há 15+ minutos, +1 Estresse (ou 1 ponto de Laço) por uma dica direta.'),
  e('Interrogatório e relógio do mistério', 'Regra', ['módulo 13'], 'Interrogatório é Duelo de Argumentos: Resistência Social 3/5/8, margem é dano social, zero confessa. Relógio do mistério 0–6 avança 1 por Período de investigação; cheio, o vilão foge, surge nova vítima ou há emboscada.'),

  // Módulo 14 — Espionagem
  e('Abordagem e Alarme', 'Regra', ['módulo 14'], 'Cada obstáculo: Agilidade + Furtividade. Sucesso passa; falha +1 no Relógio de Alarme sem ser visto; falha crítica é visto; excedentes acham rota/chave/brecha. Alarme 6 = lockdown e fuga.'),
  e('Legenda, Golpe e distrações', 'Regra', ['módulo 14'], 'Legenda: Presença + Enganação oposto à Percepção do guarda, com modificador −2 a +2 pela qualidade do disfarce (item real +2); perder +1 Alarme. Golpe Dif 3: sucesso consegue, 0 excedentes com barulho (+1 Alarme), 1–2 limpo, 3+ sem rastros. Distração Presença + Enganação/Atirar Dif 2 dá +2 à Furtividade do aliado.'),
  e('Extração', 'Regra', ['módulo 14'], 'Alarme 0–3 fuga limpa; 4 fuga tensa (teste); 5–6 fuga suja com perseguição (sem veículo, Acrobacia contra a guarda).'),

  // Módulo 15 — Sangue
  e('Magia de Sangue: custo', 'Regra', ['módulo 15'], 'Sem rolar: sempre funciona com efeito máximo. Feitiços prontos têm custo fixo; improvisada escolhe Sangue (1d3 Vitalidade sem redução), Mente (+1 Estresse) ou Alma (+1 Corrupção).'),
  e('Raio de Sangue', 'Magia', ['sangue', '2 Vitalidade'], 'Custo fixo 2 de Vitalidade. Dano 4 direto num alvo em Perto.'),
  e('Drenar Vida', 'Magia', ['sangue', '1 Estresse'], 'Custo fixo 1 Estresse. Dano 3 no alvo e cura 3 da sua Vitalidade.'),
  e('Pacto Sombrio', 'Magia', ['sangue', '1 Corrupção'], 'Custo fixo 1 Corrupção. Invoca criatura das sombras (como um Capanga) que luta por você por 1 cena.'),
  e('Maldição da Agonia', 'Magia', ['sangue', '2 Corrupção'], 'Custo fixo 2 Corrupção. Alvo sofre −2 dados em todos os testes por 1 dia (resiste com Vontade Dif 3).'),
  e('Corrupção e purgação', 'Regra', ['módulo 15'], 'Corrupção 0–5 nunca desce sozinha: 1–2 sinais visíveis e +1 dano/cura nas magias (soma também nos feitiços prontos); 3–4 −1 social, fobia leve e magias proibidas; 5 vira NPC vilão. Purgação (−1): ritual prolongado de Mística/Medicina Dif 3 em 3 rolagens + 1 Estoque + 1 dia de repouso sem magia.'),
];

/* ------------------------------------------------------------------ */
/* Inimigos e encontros                                                */
/* ------------------------------------------------------------------ */

export interface BuildEnemyOpts {
  name?: string;
  setting?: string;
  /** Truque específico (entra na lista e o resto completa pelo arquétipo). */
  trick?: string;
  /** Lista fechada de truques, sem completar. */
  tricks?: string[];
  /** '' força nenhuma fraqueza; omitido sorteia com ~50% de chance. */
  weakness?: string;
  seedSubtype?: number;
  subtype?: string;
  /** Redução direta (ex.: armadura do ajuste). */
  reduction?: number;
  /** Ids de AJUSTES_ANTAGONISTA (fraco, armadura-2, muitos…). */
  ajustes?: string[];
  especialidade?: string;
}

function sampleDistinct(pool: string[], count: number, exclude: string[] = []): string[] {
  const available = pool.filter((t) => !exclude.includes(t));
  const out: string[] = [];
  while (out.length < count && available.length) {
    const i = Math.floor(Math.random() * available.length);
    out.push(available.splice(i, 1)[0]);
  }
  return out;
}

/**
 * Inimigo a partir do arquétipo + subtipo (Parte VI-B).
 * Truques pela quantidade do arquétipo (Horda 0, Capanga 1, Elite 2,
 * Chefe 3, Lendário 4), sem repetir; truque nomeado do subtipo entra na
 * conta. Fraqueza é opcional (~50%). Números presos às escalas da VI-B
 * (pool 2–8, defesa 1–6, vit 3–20); ajustes podem empurrar defesa/vit,
 * mas continuam presos às escalas.
 */
export function buildEnemy(archetype: Archetype, opts: BuildEnemyOpts = {}): Enemy {
  const base = ARCHETYPES.find((a) => a.nome === archetype) ?? ARCHETYPES[1];
  const sub =
    (opts.subtype ? base.subtipos.find((s) => s.nome === opts.subtype) : undefined) ??
    base.subtipos[
      opts.seedSubtype !== undefined
        ? ((opts.seedSubtype % base.subtipos.length) + base.subtipos.length) % base.subtipos.length
        : Math.floor(Math.random() * base.subtipos.length)
    ];
  const mods = sub.mods;

  let pool = clamp(base.pool + (mods.pool ?? 0), ESCALAS_INIMIGO.pool.min, ESCALAS_INIMIGO.pool.max);
  let defesa = clamp(base.defesa + (mods.defesa ?? 0), ESCALAS_INIMIGO.defesa.min, ESCALAS_INIMIGO.defesa.max);
  let vit = clamp(base.vit + (mods.vit ?? 0), ESCALAS_INIMIGO.vit.min, ESCALAS_INIMIGO.vit.max);
  let ameaca = base.ameaca;
  let reducao = clamp(opts.reduction ?? 0, 0, 4);
  const notas: string[] = [];
  if (sub.nota) notas.push(sub.nota);

  for (const id of opts.ajustes ?? []) {
    const ajuste = AJUSTES_ANTAGONISTA.find((a) => a.id === id);
    if (!ajuste) continue;
    ameaca = Math.max(ESCALAS_INIMIGO.ameaca.min, ameaca + (ajuste.ameacaDelta ?? 0));
    defesa = clamp(defesa + (ajuste.defesaDelta ?? 0), ESCALAS_INIMIGO.defesa.min, ESCALAS_INIMIGO.defesa.max);
    vit = clamp(vit + (ajuste.vitDelta ?? 0), ESCALAS_INIMIGO.vit.min, ESCALAS_INIMIGO.vit.max);
    if (ajuste.reducao !== undefined) reducao = Math.max(reducao, ajuste.reducao);
    notas.push(`${ajuste.nome}: ${ajuste.descricao}`);
  }
  pool = clamp(pool, ESCALAS_INIMIGO.pool.min, ESCALAS_INIMIGO.pool.max);

  // Truques: nomeado do subtipo primeiro, depois o pedido, completando
  // sem repetir até a quantidade do arquétipo.
  let tricks: string[];
  if (opts.tricks) {
    tricks = [...new Set(opts.tricks)];
  } else {
    tricks = [];
    if (sub.truqueNomeado) tricks.push(sub.truqueNomeado);
    if (opts.trick && !tricks.includes(opts.trick)) tricks.push(opts.trick);
    tricks = tricks.slice(0, Math.max(base.truques, tricks.length));
    if (tricks.length < base.truques) {
      tricks.push(...sampleDistinct(TRICKS, base.truques - tricks.length, tricks));
    }
  }

  const weakness =
    opts.weakness !== undefined
      ? opts.weakness
      : Math.random() < 0.5
        ? WEAKNESSES[Math.floor(Math.random() * WEAKNESSES.length)]
        : '';

  let setting = opts.setting ?? 'Genérico';
  if (!NAME_PARTS[setting]) setting = 'Genérico';
  const parts = NAME_PARTS[setting];
  const autoName = `${parts.prefix[Math.floor(Math.random() * parts.prefix.length)]} ${parts.noun[Math.floor(Math.random() * parts.noun.length)]}`;

  const especialidade = opts.especialidade ?? sub.nota ?? '';
  const descParts = [
    `${sub.nome} ${archetype.toLowerCase()} · Pool ${pool} · Defesa ${defesa} · Vitalidade ${vit}`,
    ...(reducao > 0 ? [`Redução ${reducao}`] : []),
    ...notas.filter((n) => n !== especialidade),
  ];

  return {
    id: uid('enemy'),
    name: opts.name ?? autoName,
    archetype,
    subtype: sub.nome,
    pool,
    // O livro não define iniciativa de NPC. Aproximação declarada do app:
    // iniciativa do inimigo = pool (o exemplo do §39 usa o pool do guarda).
    init: pool,
    defesa,
    vit,
    vitMax: vit,
    ameaca,
    tricks,
    trick: tricks[0] ?? '',
    weakness,
    reducao,
    especialidade,
    desc: descParts.join(' · '),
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

/**
 * Composição do encontro pelas contas do livro: ameaça fecha exata no alvo
 * (Médio p/ 4 PCs pode dar 4 Capangas, 2 Elites ou Chefe + Capanga), sem
 * teto de 2 por tipo, Horda nunca sozinha (mínimo 2 quando usada) e
 * variedade sem quebrar a ameaça. Objetivo/obstáculo/consequência ficam
 * vazios para o narrador; a complicação entra só como sugestão de Ato 2.
 */
export function generateEncounter(
  pcCount: number,
  difficulty: string,
  setting: string,
  name?: string
): Encounter {
  const target = targetThreat(pcCount, difficulty);
  const composicao: Archetype[] = [];
  let remaining = target;

  const pesos: Record<string, Partial<Record<Archetype, number>>> = {
    Trivial: { Horda: 3, Capanga: 3, Elite: 1 },
    Fácil: { Horda: 2, Capanga: 4, Elite: 2, Chefe: 1 },
    Médio: { Horda: 1, Capanga: 4, Elite: 3, Chefe: 2 },
    Difícil: { Horda: 1, Capanga: 3, Elite: 4, Chefe: 3, Lendário: 1 },
    Letal: { Capanga: 2, Elite: 3, Chefe: 4, Lendário: 2 },
    Terror: { Capanga: 1, Elite: 2, Chefe: 3, Lendário: 4 },
  };
  const peso = pesos[difficulty] ?? pesos['Médio'];

  // Terror/Letal pedem presença: garante um arquétipo grande se couber.
  if ((difficulty === 'Terror' || difficulty === 'Letal') && remaining >= THREAT_COST['Lendário']) {
    composicao.push('Lendário');
    remaining -= THREAT_COST['Lendário'];
  } else if (difficulty === 'Letal' && remaining >= THREAT_COST['Chefe']) {
    composicao.push('Chefe');
    remaining -= THREAT_COST['Chefe'];
  }

  let guard = 0;
  while (remaining > 0 && guard++ < 60) {
    const options = (Object.keys(THREAT_COST) as Archetype[]).filter((a) => {
      // Horda entra em pares (mínimo 2); exceção: alvo ½ (Trivial p/ 1 PC).
      if (a === 'Horda') return remaining >= 1 || (remaining === 0.5 && composicao.length === 0);
      return THREAT_COST[a] <= remaining;
    });
    if (!options.length) break;
    const totalPeso = options.reduce((s, a) => s + (peso[a] ?? 0), 0);
    let pick: Archetype = options[options.length - 1];
    if (totalPeso > 0) {
      let r = Math.random() * totalPeso;
      for (const a of options) {
        r -= peso[a] ?? 0;
        if (r <= 0) {
          pick = a;
          break;
        }
      }
    }
    if (pick === 'Horda' && remaining >= 1) {
      composicao.push('Horda', 'Horda');
      remaining -= 1;
    } else {
      composicao.push(pick);
      remaining = Math.round((remaining - THREAT_COST[pick]) * 2) / 2;
    }
  }

  // Variedade sem quebrar a ameaça: às vezes troca um par igual por
  // equivalente exato (2 Hordas = Capanga, 2 Capangas = Elite,
  // 2 Elites = Chefe + Capanga). Às vezes mantém a composição homogênea
  // do exemplo do livro (4 Capangas / 2 Elites).
  const trocarPar = (): boolean => {
    const pares: [Archetype, Archetype[]][] = [
      ['Elite', ['Chefe', 'Capanga']],
      ['Capanga', ['Elite']],
      ['Horda', ['Capanga']],
    ];
    for (const [de, para] of pares) {
      const idxs = composicao.map((a, i) => (a === de ? i : -1)).filter((i) => i >= 0);
      // Não deixa uma Horda sozinha ao trocar.
      if (de === 'Horda' && idxs.length % 2 === 1) continue;
      if (idxs.length >= 2) {
        composicao.splice(idxs[1], 1);
        composicao.splice(idxs[0], 1, ...para);
        return true;
      }
    }
    return false;
  };
  if (composicao.length >= 3 && new Set(composicao).size === 1 && Math.random() < 0.6) {
    trocarPar();
  }

  const enemies = composicao.map((a) => buildEnemy(a, { setting }));
  const threat = enemies.reduce((sum, x) => sum + x.ameaca, 0);
  const sugestaoAto2 = `Sugestão (Ato 2): ${COMPLICATIONS[Math.floor(Math.random() * COMPLICATIONS.length)]}`;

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
    complication: sugestaoAto2,
    tipo: 'Combate',
    atos: { ato1: '', ato2: sugestaoAto2, ato3: '' },
    createdAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ */
/* Personagens: novo, migração e exemplos do livro                     */
/* ------------------------------------------------------------------ */

export function newCharacter(partial: Partial<Character> = {}): Character {
  const attrs = { corpo: 2, agilidade: 2, mente: 2, presenca: 2, ...(partial.attrs ?? {}) };
  const base: Character = {
    id: uid('pc'),
    name: 'Novo personagem',
    concept: '',
    setting: 'Fantasia',
    wealth: 2,
    wealthTemp: 0,
    saberArea: '',
    npc: false,
    inParty: true,
    templateId: 'pulso',
    attrs,
    skills: {},
    advantages: [],
    disadvantages: [],
    vit: 5 + attrs.corpo * 2,
    vitMaxOverride: null,
    fadiga: 0,
    estresse: 0,
    estabilizado: false,
    inconsciente: false,
    morrendo: false,
    morto: false,
    doente: false,
    marca: false,
    fobia: '',
    atitude: 'Neutro',
    resistenciaSocial: null,
    zona: 'Perto',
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
    poderes: [],
    poderAttr: 'mente',
    implantes: [],
    elixires: [],
    disadvantageKinds: {},
    paineis: emptyPainel(),
    modules: {},
    moduleValues: {},
    custom: [],
    xp: 0,
    sessions: 0,
    notes: '',
  };
  return {
    ...base,
    ...partial,
    attrs,
    skills: { ...(partial.skills ?? {}) },
    paineis: partial.paineis ?? base.paineis,
    modules: { ...(partial.modules ?? {}) },
    moduleValues: { ...(partial.moduleValues ?? {}) },
  };
}

const MODULE_KEYS: ModuleKey[] = [
  'magia', 'cibernetica', 'sanidade', 'lacos', 'culinaria', 'base', 'dominio',
  'fluxo', 'negociacao', 'sobrevivencia', 'veiculos', 'poderes',
  'investigacao', 'espionagem', 'sangue',
];

const MODULE_VALUE_MAX: Partial<Record<ModuleKey, number>> = {
  magia: 5,
  cibernetica: 10,
  culinaria: 5,
  base: 3,
  dominio: 4,
  fluxo: 6,
  sobrevivencia: 4,
  veiculos: 20,
  poderes: 5,
  investigacao: 12,
  espionagem: 6,
  sangue: 5,
};

const num = (v: unknown, min: number, max: number, padrao: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(Math.floor(v), min, max) : padrao;
const str = (v: unknown, padrao = ''): string => (typeof v === 'string' ? v : padrao);
const bool = (v: unknown): boolean => v === true;
const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

function migratePainel(raw: unknown): PainelState {
  const base = emptyPainel();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, any>;
  const ativos = (obj: any, keys: string[]) =>
    Object.fromEntries(keys.map((k) => [k, num(obj?.[k], 0, 4, 0)]));
  return {
    base: {
      ativos: ativos(r.base?.ativos, ['defesa', 'recurso', 'oficina', 'alcance']) as unknown as PainelState['base']['ativos'],
      fila: Array.isArray(r.base?.fila)
        ? r.base.fila
            .filter((x: any) => x && typeof x === 'object')
            .map((x: any) => ({ id: str(x.id) || uid('fila'), label: str(x.label), done: bool(x.done) }))
        : [],
    },
    dominio: {
      ativos: ativos(r.dominio?.ativos, ['agentes', 'bens', 'influencia', 'recursos']) as unknown as PainelState['dominio']['ativos'],
      periodo: strList(r.dominio?.periodo),
    },
    veiculo: {
      nome: str(r.veiculo?.nome),
      integridade: num(r.veiculo?.integridade, 0, 20, base.veiculo.integridade),
      integridadeMax: num(r.veiculo?.integridadeMax, 1, 20, base.veiculo.integridadeMax),
      blindagem: num(r.veiculo?.blindagem, 1, 4, base.veiculo.blindagem),
      manobrabilidade: num(r.veiculo?.manobrabilidade, -3, 3, 0),
      zona: num(r.veiculo?.zona, 0, 3, base.veiculo.zona),
    },
    pistas: Array.isArray(r.pistas)
      ? r.pistas
          .filter((x: any) => x && typeof x === 'object')
          .map((x: any) => ({
            id: str(x.id) || uid('pista'),
            text: str(x.text),
            achada: bool(x.achada),
            conclusao: str(x.conclusao),
          }))
      : [],
    relogios: Array.isArray(r.relogios)
      ? r.relogios
          .filter((x: any) => x && typeof x === 'object' && MODULE_KEYS.includes(x.module))
          .map((x: any) => ({
            id: str(x.id) || uid('clk'),
            module: x.module as ModuleKey,
            name: str(x.name, 'Relógio'),
            value: num(x.value, 0, 6, 0),
          }))
      : [],
    receitas: strList(r.receitas),
    comida: num(r.comida, 0, 4, 0),
  };
}

/**
 * Normaliza qualquer ficha salva (antiga ou atual): defaults seguros e
 * clamps em todos os campos, módulos legados convertidos, pontos de Laço
 * semeados pelo nível e contador antigo de implantes virando lista.
 * 'Genérico' continua aceito como cenário de fichas antigas.
 */
export function migrateCharacter(rawInput: Character): Character {
  const raw = (rawInput ?? {}) as unknown as Record<string, any>;
  const attrs = {
    corpo: num(raw.attrs?.corpo, 1, 5, 2),
    agilidade: num(raw.attrs?.agilidade, 1, 5, 2),
    mente: num(raw.attrs?.mente, 1, 5, 2),
    presenca: num(raw.attrs?.presenca, 1, 5, 2),
  };
  const vitMaxOverride =
    typeof raw.vitMaxOverride === 'number' && Number.isFinite(raw.vitMaxOverride)
      ? clamp(Math.floor(raw.vitMaxOverride), 1, 40)
      : null;
  const vitMax = vitMaxOverride ?? 5 + attrs.corpo * 2;

  const skills: Record<string, number> = {};
  if (raw.skills && typeof raw.skills === 'object') {
    for (const [k, v] of Object.entries(raw.skills)) skills[k] = num(v, 0, 5, 0);
  }

  // Módulos: formato atual + legado de 5 módulos com valores embutidos.
  const legacy = (raw.modules ?? {}) as Record<string, unknown>;
  const modules: Partial<Record<ModuleKey, boolean>> = {};
  for (const k of MODULE_KEYS) if (legacy[k] === true) modules[k] = true;
  const ON_LEGADO: Record<string, ModuleKey> = {
    cyber: 'cibernetica',
  };
  for (const [antigo, key] of Object.entries(ON_LEGADO)) {
    if (legacy[antigo] === true) modules[key] = true;
  }
  const moduleValues: Partial<Record<ModuleKey, number>> = {};
  const rawValues = (raw.moduleValues ?? {}) as Record<string, unknown>;
  for (const k of MODULE_KEYS) {
    if (typeof rawValues[k] === 'number') {
      moduleValues[k] = num(rawValues[k], 0, MODULE_VALUE_MAX[k] ?? 99, 0);
    }
  }
  const VAL_LEGADO: Record<string, ModuleKey> = {
    mistica: 'magia',
    implantes: 'cibernetica',
    baseNivel: 'base',
    dominioNivel: 'dominio',
  };
  for (const [antigo, key] of Object.entries(VAL_LEGADO)) {
    const v = legacy[antigo];
    if (typeof v === 'number' && moduleValues[key] === undefined) {
      moduleValues[key] = num(v, 0, MODULE_VALUE_MAX[key] ?? 99, 0);
    }
  }

  // Implantes: lista atual normalizada; contador antigo sem lista vira
  // implantes genéricos para não perder o número (contrato do lote B).
  let implantes: Implante[] = Array.isArray(raw.implantes)
    ? raw.implantes
        .filter((x: any) => x && typeof x === 'object')
        .map((x: any) => ({
          id: str(x.id) || uid('implante'),
          name: str(x.name, 'Implante'),
          nivel: num(x.nivel, 1, 2, 1),
          espacos: num(x.espacos, 0, 4, 0),
          presenca: num(x.presenca, 0, 1, 0),
        }))
    : [];
  const contadorLegado = moduleValues.cibernetica ?? 0;
  if (implantes.length === 0 && contadorLegado > 0) {
    implantes = Array.from({ length: contadorLegado }, () => ({
      id: uid('implante'),
      name: 'Implante (legado)',
      nivel: 1,
      espacos: 1,
      presenca: 0,
    }));
  }

  const disadvantageKinds: Character['disadvantageKinds'] = {};
  if (raw.disadvantageKinds && typeof raw.disadvantageKinds === 'object') {
    for (const [k, v] of Object.entries(raw.disadvantageKinds)) {
      if (v === 'criacao' || v === 'adquirida' || v === 'temporaria' || v === 'trauma') {
        disadvantageKinds[k] = v;
      }
    }
  }

  return {
    id: str(raw.id) || uid('pc'),
    name: str(raw.name, 'Novo personagem'),
    concept: str(raw.concept),
    setting: str(raw.setting, 'Fantasia'),
    wealth: num(raw.wealth, 0, 4, 2),
    wealthTemp: num(raw.wealthTemp, 0, 4, 0),
    saberArea: str(raw.saberArea),
    npc: bool(raw.npc),
    inParty: raw.inParty !== false,
    templateId: str(raw.templateId, 'pulso'),
    attrs,
    skills,
    advantages: strList(raw.advantages),
    disadvantages: strList(raw.disadvantages),
    vit: num(raw.vit, 0, vitMax, vitMax),
    vitMaxOverride,
    fadiga: num(raw.fadiga, 0, 3, 0),
    estresse: num(raw.estresse, 0, 5, 0),
    estabilizado: bool(raw.estabilizado),
    inconsciente: bool(raw.inconsciente),
    morrendo: bool(raw.morrendo),
    morto: bool(raw.morto),
    doente: bool(raw.doente),
    marca: bool(raw.marca),
    fobia: str(raw.fobia),
    atitude: str(raw.atitude, 'Neutro'),
    resistenciaSocial:
      typeof raw.resistenciaSocial === 'number' && Number.isFinite(raw.resistenciaSocial)
        ? clamp(Math.floor(raw.resistenciaSocial), 0, 20)
        : null,
    zona: str(raw.zona, 'Perto'),
    weapon: str(raw.weapon),
    weaponDano: num(raw.weaponDano, 0, 6, 0),
    weaponEspacos: num(raw.weaponEspacos, 0, 10, 0),
    armor: str(raw.armor),
    armorReducao: num(raw.armorReducao, 0, 5, 0),
    armorEspacos: num(raw.armorEspacos, 0, 10, 0),
    items: Array.isArray(raw.items)
      ? raw.items
          .filter((x: any) => x && typeof x === 'object')
          .map((x: any) => ({
            id: str(x.id) || uid('item'),
            name: str(x.name),
            spaces: num(x.spaces, 0, 10, 0),
          }))
      : [],
    specializations: Array.isArray(raw.specializations)
      ? raw.specializations
          .filter((x: any) => x && typeof x === 'object')
          .slice(0, 2)
          .map((x: any) => ({
            id: str(x.id) || uid('spec'),
            skill: str(x.skill),
            name: str(x.name),
          }))
      : [],
    lacos: Array.isArray(raw.lacos)
      ? raw.lacos
          .filter((x: any) => x && typeof x === 'object')
          .map((x: any) => {
            const value = num(x.value, 0, 3, 0);
            return {
              id: str(x.id) || uid('laco'),
              name: str(x.name),
              value,
              // Pontos semeados pelo nível quando a ficha antiga não tinha.
              points: num(x.points, 0, value, value),
            };
          })
      : [],
    lacosTemp: num(raw.lacosTemp, 0, 99, 0),
    rituals: strList(raw.rituals),
    poderes: strList(raw.poderes),
    poderAttr: raw.poderAttr === 'corpo' ? 'corpo' : 'mente',
    implantes,
    elixires: strList(raw.elixires),
    disadvantageKinds,
    paineis: migratePainel(raw.paineis),
    modules,
    moduleValues,
    custom: Array.isArray(raw.custom)
      ? raw.custom
          .filter((x: any) => x && typeof x === 'object')
          .map((x: any) => ({
            id: str(x.id) || uid('custom'),
            label: str(x.label),
            value: str(x.value),
          }))
      : [],
    xp: num(raw.xp, 0, 9999, 0),
    sessions: num(raw.sessions, 0, 9999, 0),
    notes: str(raw.notes),
  };
}

/**
 * Personagens do exemplo de jogo (§39) e do exemplo de tesouro (§20.1),
 * só com os números que os livros dão. Kara: Corpo 2 (5 espaços), Agi 4,
 * Men 3, Pre 3, Atirar 3 + especialização Pistolas, Furtividade 2,
 * Enganação 2, Riqueza 2, pistola dano 3. Ivo: Corpo 3 (Vit Máx 11),
 * Agi 2, Men 5, Pre 3, Tecnologia 3, Persuasão 2, Riqueza 3, Laço 2 com Rex.
 */
export function demoCharacters(): Character[] {
  const kara = newCharacter({
    name: 'Kara Vex',
    concept: 'Contrabandista espacial com dívidas e um coração maior que o bom senso',
    setting: 'Cyberpunk',
    wealth: 2,
    attrs: { corpo: 2, agilidade: 4, mente: 3, presenca: 3 },
    skills: { atirar: 3, furtividade: 2, enganacao: 2 },
    vit: 9,
    weapon: 'Pistola',
    weaponDano: 3,
    weaponEspacos: 2,
    specializations: [{ id: uid('spec'), skill: 'atirar', name: 'Pistolas' }],
    notes: 'Exemplo do corebook (§39/§20.1). Campos que o exemplo não cita ficam vazios.',
  });
  const ivo = newCharacter({
    name: 'Ivo Sarn',
    concept: 'Xenobiólogo',
    setting: 'Cyberpunk',
    wealth: 3,
    saberArea: 'Ciências',
    attrs: { corpo: 3, agilidade: 2, mente: 5, presenca: 3 },
    skills: { tecnologia: 3, persuasao: 2 },
    vit: 11,
    lacos: [{ id: uid('laco'), name: 'Rex', value: 2, points: 2 }],
    notes: 'Exemplo do corebook (§39/§20.1): Vit Máx 11 (Corpo 3), Defesa 3 pela fórmula corrigida.',
  });
  return [kara, ivo];
}

export function demoCharacter(): Character {
  return demoCharacters()[0];
}
