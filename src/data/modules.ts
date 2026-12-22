import type { Character, CustomModule, ModuleKey, PartyState } from '../types';
import { cenarioDef } from '../data/rules';
import type { CustomModuleValue } from '../types';

export type { ModuleKey, CustomModule, CustomModuleDef } from '../types';

export interface ModuleDef {
  key: ModuleKey;
  n: number;
  name: string;
  icon: string;
  summary: string;
  rules: string[];
  /**
   * Valor guardado na ficha (moduleValues). Só existe onde o número é do
   * personagem: Mística, Foco e Corrupção. Relógio, Integridade, Pistas,
   * Alarme, Estoque, Reserva, Nível da Base e Poder do Domínio são estado
   * da mesa (PartyState) ou listas da ficha (implantes/elixires) — não têm
   * `value` aqui para o chip nunca mostrar número velho (auditoria #128).
   */
  value?: CustomModuleValue;
}

const MODULES_DATA: ModuleDef[] = [
  {
    key: 'magia',
    n: 1,
    name: 'Magia e Oculto',
    icon: '🔮',
    summary: 'Conjurar sem mana, pagando com risco.',
    rules: [
      'Pilha = Mente + Mística. Em combate custa 1 ação; fora dele, magias utilitárias, curas complexas e invocações são teste prolongado (ritual).',
      'Magias prontas custam o que diz o grimório: Detecção 1, Escudo Arcano 2, Luz/Ilusão Menor 2, Bola de Fogo 3, Cura 3, Invisibilidade 3, Controle Mental 4, Teleporte 5. A escala de efeitos (1 percebe o oculto … 5+ portais/clima) é guia para criar magias novas, não substitui o grimório.',
      'Magia de área não rola contra a Defesa: atinge todos na zona (Corpo a Corpo, no caso da Bola de Fogo: dano 3 + excedentes). O alvo pode gastar a ação em Defesa Ativa (Acrobacia, Dif 2) e sofrer só metade do dano, arredondado para baixo.',
      'Falha crítica de magia (zero sucessos nos dados e pelo menos dois 1s) cobra um preço: 1d3 de Vitalidade, Eco Distorcido (a magia funciona com efeito colateral: alvo errado, barulho, atenção) ou +1 Estresse (se Sanidade estiver ligada).',
      'Evolução: Mística +1 por 2 XP, ritual novo por 3 XP, Foco Arcano por 3 XP (ignora o −2 do estado Grave ao conjurar).',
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
      'Limite de implantes = Corpo − 1 (a vantagem Corpo Cibernético soma +1 por compra, 4 XP).',
      'O custo de cada implante é o da tabela, não uma escolha livre: Olho Biônico 1 espaço; Braço Hidráulico 1 espaço ou −1 Presença (única escolha da tabela); Subderme 2 espaços; Interface Neural −1 Presença; Reflexo Booster −1 Presença; Pulmão Sintético 1 espaço; Pernas de Fibra 2 espaços.',
      'Todo implante dá +1 dado passivo numa perícia ou um truque. Redução de implante não acumula com armadura física: vale só a maior.',
      'Hackear usa Tecnologia (Mente): invadir drone/rede simples é teste oposto de Tecnologia (vencendo, o drone ataca os inimigos por 1 turno ou você acessa a rede); abrir porta blindada/sistema complexo é teste prolongado (Dificuldade Total 5, limite de 3 rolagens); apagar rastros é Tecnologia contra a Riqueza da corporação.',
      'Falha no hack emite alerta: a segurança envia reforços (gatilho de combate ou perseguição).',
      'Evolução: expandir o chassi 4 XP (+1 no limite), upgrade de implante 3 XP (Nível 1 → 2), Estabilizador Psicológico 5 XP (recupera 1 Presença perdida).',
    ],
  },
  {
    key: 'sanidade',
    n: 3,
    name: 'Sanidade, Horror e Traumas',
    icon: '🧠',
    summary: 'Estresse de 0 a 5, fobias e colapso.',
    rules: [
      'Presenciar algo terrível pede teste de Vontade (Presença + Mente): Estranho Dif 1, Assustador 2, Perturbador 3, Insuportável 4, Cósmico 5. Falhar dá +1 Estresse (+2 na falha crítica).',
      'Faixas de Estresse (os efeitos se sobrepõem entre escopos): 1 Abalado = −1 dado em testes sociais; 2 Nervoso = −1 dado em tudo; 3 Fobia Ativa = o narrador escolhe/sorteia uma fobia e encarar o gatilho pede Vontade (3) ou fugir/paralisar; 4 À Beira do Abismo = −2 dados em tudo e alucinações leves; 5 Colapso = catatônico, pânico total ou desmaio por 1 cena.',
      'O −1 social da faixa 1 soma com o −1 em tudo das faixas 2–3 (social fica −2) e com o −2 em tudo da faixa 4 (social fica −3); o −2 substitui o −1 em tudo, não soma com ele.',
      'Recuperação: descanso seguro de 1 dia (lugar 100% seguro) remove 1 Estresse; gastar 1 ponto de Laço numa conversa íntima remove 1; tratamento (Medicina/Empatia, Dif 3, 1×/dia) remove 2. Magia/tecnologia pode suprimir, com preço depois.',
      'Trauma permanente: chegar a Estresse 5 e falhar nos testes de recuperação por 3 sessões seguidas enraíza uma desvantagem permanente (fobia etc.). Só sai com 5 XP e justificativa narrativa forte.',
    ],
  },
  {
    key: 'lacos',
    n: 4,
    name: 'Relacionamentos e Laços',
    icon: '🤝',
    summary: 'Vínculos que salvam a pele do grupo.',
    rules: [
      'Cada Laço (com PC ou NPC) vale 0–3; o total máximo de Laços é Presença + 1. Laço sobe e desce por eventos na ficção (salvar a vida, cumprir promessa, trauma junto; traição, abandono), nunca por XP nem por fim de sessão.',
      'Cada Laço tem pontos próprios, com teto igual ao nível do Laço. Gastar 1 ponto não baixa o nível.',
      'Apoio: o aliado ganha +1 dado em qualquer teste; pode ser declarado depois da rolagem, antes do resultado.',
      'Presença Protetora (exige Laço 2+): resistir a medo ou intimidação sem rolar.',
      'Sacrifício: você absorve metade do dano destinado ao aliado, arredondado para cima (dano 5: você toma 3, o aliado toma 2).',
      'Recupera 1 ponto de cada Laço no início da sessão e 1 após descanso longo interagindo com aquele aliado.',
      'Laço 3 (Irmãos de Armas): 1×/sessão o aliado pode aparecer na cena atual sem justificativa prévia, pronto para agir.',
    ],
  },
  {
    key: 'culinaria',
    n: 5,
    name: 'Culinária, Alquimia e Sustento',
    icon: '🍲',
    summary: 'Comida, elixires e o preço da fome.',
    rules: [
      'Preparo: Sobrevivência (comida) ou Medicina (elixir; Tecnologia em cenário moderno), Dif 2 ingredientes comuns, 3 raros, 4 lendários, em 1 turno de exploração (~10 min). A mesma Dif 2–4 vale para elixires.',
      'Refeição com sucesso remove 1 Fadiga do grupo; 3+ excedentes dão também +1 dado em Vigor até o próximo descanso. Falha crítica intoxica: −1 dado em Corpo por 1 Período para quem comeu.',
      'Elixires ocupam 1 espaço cada e são destruídos no uso: Poção de Cura (recupera 3 de Vitalidade), Foco Mental (+2 dados num teste de Mente), Fúria (+1 dano, −1 Defesa por 1 cena) e Antídoto (remove veneno/intoxicação).',
      'Reserva de comida é do grupo (painel da mesa), de 0 a 4: cada dia de viagem consome 1; Reserva 0 = todos ganham +1 Fadiga por dia até conseguir comida; sucesso em Sobrevivência no ermo recupera 1.',
      'Com Base (Módulo 6), dá para estocar elixires na base: no máximo o Nível da Base (0–3) ao mesmo tempo.',
    ],
  },
  {
    key: 'base',
    n: 6,
    name: 'Base e Crafting',
    icon: '🏠',
    summary: 'Refúgio do grupo, com nível, ativos e oficina.',
    rules: [
      'A Base é gerenciada pelo grupo (painel da mesa), não por personagem. Nível 0 acampamento, 1 cabana/nave pequena, 2 forte/sede de guilda, 3 castelo/estação espacial. O nível inicial vem da ficção (0–3).',
      'Ativos Defesa, Recurso, Oficina e Alcance (0–4). O nível sobe o teto de cada ativo (nível + 1): Base nível 3 pode ter 4/4/4/4 — não é um orçamento total.',
      '1 ação da Base por Período (4–6h). A Base rola 3 dados + o nível do ativo usado: Construir (3 + Oficina; Dif 2 para +1 num ativo, Dif 3 para +1 no Nível), Produzir (3 + Recurso; gera recursos/itens em massa), Defender (3 + Defesa; repele ataque) e Recrutar (3 + Alcance; repõe guardas/moradores).',
      'Crafting: Tecnologia, Dif 2 comum, 3 incomum, 4 raro, 5 único; tempo de 1 Período a 1 Jornada; materiais narrativos (ou 1 ponto de Recurso da Base). Falha perde tempo e materiais; 3+ excedentes dão +1 de qualidade (+1 dano, −1 espaço ou um truque).',
      'A Base sobe de nível com 3 XP do grupo ou com uma missão épica (ex.: conquistar um castelo).',
    ],
  },
  {
    key: 'dominio',
    n: 7,
    name: 'Domínio e Organização',
    icon: '👑',
    summary: 'Comandar uma facção, guilda ou reino.',
    rules: [
      'A organização é do grupo (painel da mesa). Nível de Poder 0–4 (0 gangue/loja falida, 1 guilda local/vila, 2 ordem regional/condado, 3 reino/multinacional, 4 império). Ativos Agentes, Bens, Influência e Recursos (0–4).',
      '1 ação de Domínio por Período — não uma de cada. A organização rola o Nível de Poder como pilha: Dif 2 ação normal, Dif 3 contra resistência, Dif 4 ação ambiciosa.',
      'Expandir: +1 num ativo ou sobe o Poder se a ficção justificar. Consolidar: protege 1 ativo de cair neste Período. Diplomar: abre/melhora relação (muda a Atitude). Atacar: enfraquece/toma ativo rival. Defender: repele ataque/sabotagem. Recrutar: repõe Agentes perdidos.',
      'Líder competente: quem lidera com Persuasão ou Saber ≥ 3 concede +1 dado à rolagem da organização. Diplomacia pode usar o Duelo de Argumentos.',
      'O Poder sobe por Expandir na ficção ou por 4 XP — e a compra com XP concede +1 num ativo. Crise: falhar em Defender ou sofrer ataque massivo pode custar 1 ponto de ativo; perder 3+ ativos em pouco tempo derruba o Poder em 1; Poder 0 por 3 Períodos seguidos dissolve a organização.',
    ],
  },
  {
    key: 'fluxo',
    n: 8,
    name: 'Fluxo do Jogo: Encontros e Intervalos',
    icon: '🎬',
    summary: 'Interlúdios, encontro em 3d6 e relógio de tensão.',
    rules: [
      'Interlúdio: cada Jornada ou Período de viagem/descanso, o narrador pode rolar 1d6 pelo clima e fazer a pergunta da tabela: 1 Tranquilo (recupera 1 Fadiga/Estresse), 2 Clima Hostil (Vigor Dif 2 ou Fadiga), 3 Rastros (investigar Percepção ou ignorar), 4 Viajantes (role a Atitude), 5 Beleza/Descoberta, 6 Perigo Iminente (Furtividade ou Iniciativa). Só quando o ritmo pede.',
      'Encontro surpresa (3d6): dado 1 = o quê (1–2 combate, 3–4 desafio ambiental, 5–6 interação social); dado 2 = ameaça (1–2 Fácil N−1, 3–4 Médio N, 5–6 Difícil N+2); dado 3 = complicação (1 presos no local, 2 alguém se machuca, 3 perderam um item, 4 prazo, 5 o inimigo sabe algo, 6 ambiente mudando).',
      'Relógio de Eventos (0–6, painel da mesa): marca 1 a cada ação dos jogadores (ou a cada Período em viagem); falha crítica marca 2; sucesso com 3+ excedentes apaga 1. Cheio (6), o evento ruim acontece.',
    ],
  },
  {
    key: 'negociacao',
    n: 9,
    name: 'Negociação, Diplomacia e Negócios',
    icon: '💼',
    summary: 'Riqueza como alavancagem, contratos e aquisições.',
    rules: [
      'Suborno: oferecer 1 nível de Riqueza Temporária dá +2 dados no teste social. Estilo de vida: Riqueza base maior que a do NPC dá +1 dado em Persuasão/Intimidação contra ele. Baixar 1 nível de Riqueza (base ou temporária) compra 1 sucesso automático na negociação.',
      'Contrato simples funciona como um Laço 1 com o NPC/facção; quebrar perde o Laço e rende uma Marca (−1 em testes sociais até ser limpa na ficção). Contrato de garantia empenha um ativo (item raro, refém, território): quem trai perde o ativo para o outro lado.',
      'Aquisição hostil: Duelo de Argumentos contra o líder da organização; cada nível de Riqueza Temporária gasto compra 1 sucesso automático contra a Resistência Social dele. Resistência em 0: ele vende, renuncia ou se junta ao grupo.',
      'Duelo de Negócios: Resistência Social Capanga 3, Elite 5, Chefe 8 (+2 se for Tubarão dos Negócios). Alavancas são dossiês, monopólios e ações da empresa; cada margem de sucesso extrai uma concessão (desconto, acesso, um soldado a mais).',
      'Falência: falha crítica numa negociação perde o acordo, derruba a Riqueza base em 1 nível e rende a desvantagem Marca.',
    ],
  },
  {
    key: 'sobrevivencia',
    n: 10,
    name: 'Sobrevivência e Escassez',
    icon: '🏜️',
    summary: 'Sem dinheiro: estoque do grupo, clima e doença.',
    rules: [
      'Riqueza base e temporária são ignoradas. O recurso é o Estoque do grupo (painel da mesa), de 0 a 4; campanha de escassez começa com Estoque 2.',
      'Abastecimento (rio, caça, saque) +1 Estoque. Consumo diário: cada dia de viagem gasta 1; Estoque 0 no consumo = +1 Fadiga para o grupo.',
      'Gasto Arriscado: só com Estoque 1, ao precisar de munição pesada/curativo, role 1d6 — 1–2 o Estoque zera e algo quebra; 3+ o item dura.',
      'Clima 1×/dia ou Período: Vigor contra Amena 1, Adversa 2, Extrema 3, Letal 4. Falha = +1 Fadiga; já em Fadiga 3, perde 1 de Vitalidade por falha. Construir abrigo e gastar 1 Estoque torna o teste do dia sucesso automático.',
      'Descanso Seguro para remover 1 Fadiga exige gastar 1 Estoque e estar em local protegido do clima; sem Estoque, o descanso não remove Fadiga (pode até adicionar).',
      'Exploração: Caçar/Coletar é teste prolongado de Sobrevivência (Dif 2, até 2 rolagens, 2+ sucessos somados) e recupera 1 de Estoque; Mapear/Rastrear (Dif 2) evita se perder ou ser emboscado e dá +1 dado em Iniciativa se houver combate.',
      'Doença/veneno: falha crítica em combate ou mordida pede Vigor (Dif 3); falhar contrai doença — perde 1d3 de Vitalidade a cada descanso longo até Medicina (Dif 3) ou gastar 1 Estoque.',
      'Munição: zero sucessos e pelo menos um 1 num ataque à distância = sem munição; recarregar custa 1 Estoque. Arma improvisada causa dano 1–2 e quebra na falha crítica.',
      'Sobrevivência ativa: Caçar/Coletar é teste prolongado de Sobrevivência (Dif 2, 2 rolagens) e recupera 1 Estoque; Mapear/Rastrear (Sobrevivência Dif 2) evita se perder/emboscada e dá +1 dado de Iniciativa se houver combate.',
    ],
  },
  {
    key: 'veiculos',
    n: 11,
    name: 'Veículos e Combate Veicular',
    icon: '🚀',
    summary: 'Naves, carros e montarias com regras próprias.',
    rules: [
      'Veículo (painel da mesa) tem Integridade 5 (carro comum) a 20 (nave/tanque), Blindagem 1–4 (redução de dano) e Manobrabilidade (bônus ao Conduzir: esportivo +2, caminhão 0, montaria ágil +1).',
      'Pilotar: Agilidade + Conduzir + Manobrabilidade. Atirar de dentro em movimento rápido/terreno acidentado: −2 dados, salvo torre estabilizada.',
      'Defesa do veículo em movimento = 3 + Manobrabilidade; o piloto pode rolar Conduzir como Defesa ativa. Dano no veículo = dano da arma + excedentes − Blindagem.',
      'Integridade 0: o veículo quebra e para (cai/derrapa). Piloto e passageiros sofrem metade do dano que destruiu o veículo (também em acerto crítico).',
      'Perseguição em zonas Colado → Perto → Longe → Fugiu, com teste oposto de Conduzir a cada rodada: quem vence escolhe Aproximar (um passo para Colado), Escapar (um passo para Fugiu; chegou, acabou), Ponto Cego (+2 dados ao atirador no próximo turno) ou Aríete (vai a Colado e causa dano 4 + margem no veículo inimigo).',
      'Manobras: Desviar de Obstáculo (Dif 3; falhar = dano 3 no veículo e perda de controle), Salto/Acrobacia (Dif 4; falhar cai para Colado ou bate), Tiro de Precisão (dificuldade do ataque +2; acertar tira 1 de Manobrabilidade ou para o veículo).',
      'Montarias são veículos vivos: Integridade é a Vitalidade do animal, ágeis dão +1 de Manobrabilidade e o animal pode atacar por conta própria (regras de NPC) enquanto o piloto age.',
    ],
  },
  {
    key: 'poderes',
    n: 12,
    name: 'Poderes Sobre-humanos e Mutações',
    icon: '⚡',
    summary: 'Voar, ler mentes e pagar o preço.',
    rules: [
      'Pilha = atributo base do poder (Corpo ou Mente, definido pelo narrador para o personagem) + Foco. Custa 1 ação em combate.',
      'Falhar ou forçar o limite custa 1 Fadiga ou 1 Estresse, conforme a natureza do poder. Em Fadiga 3 ou Estresse 5, não dá para usar poderes.',
      'Escala de sucessos: 1 truque (sentidos aguçados, falar com animais), 2 aprimorado (escalar paredes, ler emoções), 3 sobre-humano (voo em Perto, rajada dano 3, telecinesia de um carro), 4 lendário (teleporte, ler mentes, regeneração), 5+ divino (clima, parar o tempo, desintegrar).',
      'Poderes prontos: Rajada de Energia (nível 3, dano 3 + excedentes; falhar sofre 1d3 de Vitalidade), Voo (nível 3, qualquer zona; falhar cai), Regeneração (nível 4, 1 ação recupera 3 + excedentes), Telecinesia (nível 3, objetos do tamanho de uma pessoa; com 4 sucessos arremessa causando dano 3).',
      'Mutação obrigatória a cada 2 níveis de Foco comprados (não conta no teto de desvantagens da criação): física (pele escamada, olhos brilhantes, braço deformado) ou mental (sussurros, frieza, sede de energia).',
      'Evolução: nível de Foco por 2 XP, poder novo por 3 XP.',
      'Sobre-humano na mesa: com este módulo ligado, atributos e perícias não têm o teto humano 5 — a ficha e a loja deixam passar de 5 (atributo acima de 5 custa 16, 20, 24… XP).',
    ],
    value: {
      label: 'Foco',
      max: 5,
      hint: (c) =>
        `pilha ${c.attrs[c.poderAttr ?? 'mente'] + (c.moduleValues?.poderes ?? 0)}d6 (${c.poderAttr === 'corpo' ? 'Corpo' : 'Mente'} + Foco)`,
    },
  },
  {
    key: 'investigacao',
    n: 13,
    name: 'Investigação e Mistério',
    icon: '🔍',
    summary: 'Regra dos três, pistas e o quadro de dedução.',
    rules: [
      'Regra dos Três é preparo do narrador: 3 pistas preparadas para cada conclusão importante — não é meta de coleta dos jogadores.',
      'Coleta (Percepção, Empatia, Tecnologia…): sucesso acha a pista principal; 3+ excedentes acham também um detalhe extra; falha ainda entrega a pista, mas com complicação (tempo passa, alarme, suspeito percebe, +1 Fadiga/Estresse).',
      'Quadro de Dedução: os jogadores apresentam a teoria ligando as pistas e o narrador julga se está correta e quão correta — sem rolagem. Certa: revela o próximo passo. Com furo: o narrador aponta a contradição e voltam a investigar.',
      'Eureka: grupo travado há mais de 15 minutos pode ganhar +1 Estresse (ou gastar 1 ponto de Laço) para receber uma dica direta e óbvia do narrador.',
      'Interrogatório usa o Duelo de Argumentos: Resistência Social do NPC 3 (capanga), 5 (elite) ou 8 (vilão); cada margem é dano social e, ao zerar, ele confessa/entrega a informação.',
      'Relógio do mistério (0–6, painel da mesa): avança 1 por Período de investigação; cheio, o vilão foge, surge nova vítima ou o grupo é emboscado.',
    ],
  },
  {
    key: 'espionagem',
    n: 14,
    name: 'Espionagem, Infiltração e Furto',
    icon: '🕵️',
    summary: 'Relógio de alarme, disfarces e extração.',
    rules: [
      'Relógio de Alarme (0–6, painel da mesa): cada falha ou barulho soma 1; no 6, lockdown total e fuga (combate ou perseguição).',
      'Abordagem: cada obstáculo pede Agilidade + Furtividade. Sucesso passa despercebido; falha não é visto, mas +1 no Alarme; falha crítica é visto e a guarda investiga; excedentes acham rota alternativa, chave ou brecha.',
      'Legenda (disfarce): diga quem está fingindo ser e role Presença + Enganação em teste oposto contra a Percepção do guarda — uma porta só. A qualidade do disfarce vira modificador de −2 a +2 (item real, como crachá roubado ou senha do dia: +2). Perder soma +1 no Alarme.',
      'Golpe (roubar/hackear/arrombar/sabotar): Dif 3. Sucesso consegue; 0 excedentes = com barulho (+1 Alarme); 1–2 excedentes = limpo; 3+ excedentes = sem rastros.',
      'Distração: Presença + Enganação ou Atirar (Dif 2) concede +2 dados ao teste de Furtividade do aliado em outra área.',
      'Extração: Alarme 0–3 fuga limpa; Alarme 4 fuga tensa (teste); Alarme 5–6 fuga suja, acionando perseguição (sem veículo, Acrobacia contra a guarda).',
    ],
  },
  {
    key: 'sangue',
    n: 15,
    name: 'Magia de Sangue e Corrupção',
    icon: '🩸',
    summary: 'A magia funciona sempre. O preço é o corpo.',
    rules: [
      'Conjura sem rolar: a magia sempre funciona com efeito máximo. Feitiços prontos têm custo fixo; magia improvisada escolhe o pagamento: Sangue (1d3 de Vitalidade, sem redução de armadura), Mente (+1 Estresse) ou Alma (+1 Corrupção).',
      'Feitiços prontos: Raio de Sangue (2 Vitalidade; dano 4 num alvo em Perto), Drenar Vida (1 Estresse; dano 3 no alvo e cura 3 em você), Pacto Sombrio (1 Corrupção; invoca criatura como um Capanga por 1 cena), Maldição da Agonia (2 Corrupção; alvo −2 dados em tudo por 1 dia, resiste com Vontade Dif 3).',
      'Corrupção 0–5, nunca desce sozinha: 1–2 sinais visíveis (pele pálida, olhos estranhos, animais nervosos) e magias causam +1 de dano ou curam +1 — esse +1 soma também nos feitiços prontos; 3–4 −1 dado em testes sociais, uma fobia leve e acesso a magias proibidas (voar, mortos-vivos, drenar vida); 5 o personagem vira NPC vilão do narrador.',
      'Purgação (−1 Corrupção): ritual de purificação (teste prolongado de Mística ou Medicina, Dif 3, 3 rolagens) + gastar 1 Estoque + 1 dia inteiro de repouso sem usar magia.',
    ],
    value: {
      label: 'Corrupção',
      max: 5,
      hint: () => 'nunca desce sozinha; purgação no resumo',
    },
  },
];

export const MODULES: ModuleDef[] = MODULES_DATA;

export function moduleDef(key: ModuleKey): ModuleDef | undefined {
  return MODULES.find((m) => m.key === key);
}

export function isModuleOn(c: Character, key: ModuleKey): boolean {
  return c.modules?.[key] === true;
}

export function isModuleActive(
  c: Character,
  partyModules: Partial<Record<ModuleKey, boolean>> | undefined,
  key: ModuleKey
): boolean {
  return isModuleOn(c, key) || partyModules?.[key] === true;
}

/** Módulos que o cenário do livro já liga na criação. */
export function creationModulesFor(setting: string): Partial<Record<ModuleKey, boolean>> {
  const cen = cenarioDef(setting);
  const out: Partial<Record<ModuleKey, boolean>> = {};
  if (cen) for (const k of cen.modulos) out[k] = true;
  return out;
}

/**
 * Módulos ativos nesta ficha ou na mesa. Os homebrew vêm como CustomModule
 * e são chamados pela própria lista salva, porque a função não pode usar hooks.
 * A tela passa a lista do hook useCustomModules (ver activeModulesForView).
 */
export function activeModulesFor(
  c: Character,
  partyModules: Partial<Record<ModuleKey, boolean>> | undefined,
  custom: CustomModule[] = []
): (ModuleDef | CustomModule)[] {
  const official = MODULES.filter((m) => isModuleActive(c, partyModules, m.key));
  const ligadas = custom.filter((m) => (c.modules as Partial<Record<string, boolean>>)[m.key] === true);
  return [...official, ...ligadas];
}

/** Versão com os módulos homebrew do hook (para componentes que já usam). */
export function activeModulesForView(
  c: Character,
  partyModules: Partial<Record<ModuleKey, boolean>> | undefined,
  custom: CustomModule[]
): (ModuleDef | CustomModule)[] {
  return activeModulesFor(c, partyModules, custom);
}

/**
 * Valor legado/de ficha do módulo. Para módulos de mesa (estoque, base,
 * domínio, relógios…) o número atual vive no PartyState; aqui pode restar
 * só o valor antigo da ficha, usado para semear a mesa.
 */
export function moduleValue(c: Character, key: ModuleKey): number {
  return c.moduleValues?.[key] ?? 0;
}

export function activeModules(c: Character): ModuleDef[] {
  return MODULES.filter((m) => isModuleOn(c, m.key));
}

/** Chips curtos do cartão e do topo da ficha, com valores atuais da ficha e da mesa. */
export function moduleChips(
  c: Character,
  party?: PartyState,
  custom: CustomModule[] = []
): { key: string; icon: string; text: string }[] {
  return activeModulesFor(c, party?.modules, custom).map((m) => {
    const key = m.key as ModuleKey;
    const icon = 'icon' in m ? m.icon : undefined;
    let text = `${'n' in m && m.n ? `${m.n}. ` : ''}${m.name}`;
    if (m.key === 'sanidade') text = `Sanidade · Estresse ${c.estresse ?? 0}`;
    else if (m.key === 'cibernetica') text = `Cibernética · ${c.implantes?.length ?? 0} implante(s)`;
    else if (m.key === 'culinaria') text = `Culinária · ${c.elixires?.length ?? 0} elixir(es)`;
    else if (m.key === 'sobrevivencia' && party) text = `Sobrevivência · Estoque ${party.estoque}/4`;
    else if (m.key === 'veiculos' && party) {
      const v = party.veiculo;
      text = `Veículos · ${v.nome || 'sem nome'} · Int ${v.integridade}/${v.integridadeMax ?? 5}`;
    } else if (m.key === 'investigacao' && party) {
      const achadas = party.pistas.filter((p) => p.achada).length;
      text = party.pistas.length
        ? `Investigação · ${achadas}/${party.pistas.length} pista(s) achada(s)`
        : 'Investigação · sem pistas ainda';
    } else if (m.key === 'espionagem' && party) {
      const alarme = Math.max(0, ...party.relogios.filter((r) => r.module === 'espionagem').map((r) => r.value));
      text = `Espionagem · Alarme ${alarme}/6`;
    } else if (m.key === 'fluxo' && party) {
      const tensao = Math.max(0, ...party.relogios.filter((r) => r.module === 'fluxo').map((r) => r.value));
      text = `Fluxo · Tensão ${tensao}/6`;
    } else if (m.key === 'sangue') {
      text = `Magia de Sangue · Corrupção ${moduleValue(c, key)}/${m.value?.max ?? 5}`;
    } else if (m.key === 'sobrevivencia') text = 'Sobrevivência · Estoque do grupo';
    else if (m.key === 'veiculos') text = 'Veículos · painel da mesa';
    else if (m.key === 'investigacao') text = 'Investigação · painel da mesa';
    else if (m.key === 'espionagem') text = 'Espionagem · painel da mesa';
    else if ('value' in m && m.value) text = `${m.name} · ${m.value.label} ${moduleValue(c, key)}`;
    else text = `${m.icon || '🧩'} ${m.name}`;
    return { key: m.key, icon: icon ?? '🧩', text };
  });
}