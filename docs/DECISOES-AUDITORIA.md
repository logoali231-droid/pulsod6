# Decisões da auditoria livros × app

Em 16/12/2026 o app foi corrigido para ficar fiel aos livros do Pulso d6
(corebook + módulos 1–15), com base numa auditoria regra a regra de 161 itens.
Onde o **livro se contradiz ou não define** (itens 📕 da auditoria), o app
adotou a interpretação abaixo. Todas são reversíveis: cada linha diz onde
mudar. Os números `#n` são os itens da auditoria.

| # | Conflito | Escolha adotada | Motivo | Como reverter |
|---|---|---|---|---|
| 3 | Defesa: `2+(Agi÷2)` (§12) × `Agilidade` (§18.4/ficha) | **`2 + floor(Agi/2)`** em todo o app; Caído/Morrendo/Morto = 0 | O §12 se anuncia como "fórmula corrigida", ou seja, é a intenção mais recente | `defesa()` em `src/lib/rules.ts` |
| 4 | Falha crítica: "teste falha + dois 1s" (§9) × "zero sucessos + dois 1s" (exemplos) | **Zero sucessos nos dados + dois 1s**; sucessos automáticos não apagam a crítica | É a leitura dos exemplos de jogo; automáticos são bônus, não apagam o azar dos dados | `rollPool()` em `src/lib/dice.ts` |
| 10a | Custos de magia: escala × grimório | **Grimório manda** nos custos das magias prontas; escala é guia para criar magias novas | Tabela concreta vence escala genérica | Textos em `src/data/compendium.ts`/`modules.ts` |
| 10c | Custo de implante: escolha livre × tabela | **Tabela manda** em cada implante (espaços ou −1 Presença como está nela) | Senão o implante mais caro sai pelo preço do mais barato | `IMPLANTES` em `src/data/compendium.ts` |
| 10d | Recuperação de Estresse/trauma em 3 versões | Versão do **módulo completo**: descanso seguro −1, tratamento Dif 3 −2, trauma após Estresse 5 + 3 sessões falhando, remoção 5 XP | Módulo completo vence resumo do core | Resumo do módulo 3 + botões na ficha |
| 10e | Elixir sem dificuldade definida | **Mesma Dif da refeição (2–4)**, Medicina | Core §26 já junta os dois no mesmo teste | Resumo do módulo 5 |
| 10f | Base rola "3 + nível" (core) × "3 + ativo" (módulo) | **3 + nível do ativo** usado | Módulo completo é explícito | Painel da Base |
| 10g | Domínio sobe por Expandir × 4 XP + ativo | **Ambos**: Expandir pode subir o Poder na ficção; 4 XP compra a subida e concede +1 num ativo | As duas fontes coexistem sem se anular | Loja de XP na ficha |
| 11 | Faixas de Estresse somam ou substituem | **Somam entre escopos**: −1 social (1+) soma com −1 em tudo (2–3) ou −2 em tudo (4+, substitui o −1) | "Os efeitos se sobrepõem (o nível 3 inclui os do 1 e 2)" | `penalidades()` em `src/lib/rules.ts` |
| 12 | Pool de Pontos de Laço nunca definido | **Cada Laço tem pontos próprios, teto = nível do Laço**; gastar não baixa o nível; recupera 1 ponto por Laço por sessão/descanso com o aliado | É a leitura que usa todos os números que o livro dá (0–3, gasto 1, volta 1) | `Loaco.points` + painel de Laços |
| 13 | Numeração core × módulos | Numeração dos **módulos completos** (1 Magia … 15 Sangue) | É a dos arquivos canônicos | `src/data/modules.ts` |
| 14 | 3ª desvantagem não rende vantagem (teto 5) | App **avisa** na criação e na ficha; regra mantida | Não inventar destino para o ponto que sobra | Assistente de criação |
| 15 | Lacunas do interlúdio (Módulo 8) | Tabela 1d6 implementada com os efeitos escritos; onde o livro não dá Dif, o app mostra a pergunta e deixa o narrador definir | Não inventar número | Compêndio/Sessão |
| 16 | Marca, sucesso comprado, gasto de tesouro | Marca = −1 social até ser limpa na ficção; baixar 1 nível de Riqueza (base ou temporária) compra **1 sucesso automático**; gastar tesouro consome o nível inteiro gasto; Riqueza não desce de 0 | Leitura mínima que fecha a conta | Ficha/Mesa |
| 17 | Lacunas do Módulo 10 | Estoque 0 no consumo diário: +1 Fadiga para o grupo; Gasto Arriscado só com Estoque 1 (como escrito); curar com Estoque é ação de cena, não instantâneo | Fecha sem mudar o texto | Painel de Sobrevivência/Mesa |
| 18 | Defesa veicular 10 (fora da escala 1–5) | **Defesa do veículo = 3 + Manobrabilidade** (piloto pode rolar Conduzir como Defesa ativa) | Traz para a escala do sistema mantendo o piloto relevante | Painel de Veículos |
| 19 | Perseguição com seta invertida | Trilha de distância: **Colado → Perto → Longe → Fugiu**; Aproximar anda para Colado, Escapar para Fugiu | Direção óbvia da ficção | Painel de Veículos |
| 20 | Mutações: gatilho ambíguo | A cada **2 níveis de Foco** comprados, 1 mutação obrigatória; não conta no teto de desvantagens da criação | "Níveis de Poder" mais próximo é o Foco | Painel de Poderes |
| 21 | Quadro de Dedução sem teste | **Julgamento do narrador** com registro no app (teoria + veredito); sem rolagem inventada | O texto manda o mestre decidir | Painel de Investigação |
| 22 | Eureka cobra "1 ponto de Vontade" | Custo vira **+1 Estresse** (a alternativa que o próprio texto dá) ou gastar 1 ponto de Laço | Vontade é derivado, não recurso | Painel de Investigação |
| 24 | Atributo 1→2 sem custo; trauma 3 × 5 XP | **1→2 = 4 XP**; desvantagem comum sai por 3 XP, **trauma de Sanidade por 5 XP** | Extrapola a escada 6/8/12; módulo específico vence tabela geral | `attrXpCost()` + loja |
| 25 | Legenda (disfarce) com dupla porta | **Uma porta**: teste oposto contra a Percepção do guarda; qualidade do disfarce vira modificador (−2 a +2) | Evita rolar duas vezes pela mesma coisa | Resumo do módulo 14 |
| 26 | Golpe: matemática do barulho impossível | Dif 3: **sucesso = consegue**; 0 excedentes = com barulho (+1 Alarme); 1–2 excedentes = limpo; 3+ excedentes = sem rastros | Mantém os três desfechos do texto com limiares alcançáveis | Resumo do módulo 14 |
| 27 | Extração: buraco no Alarme 4; "Atletismo" | Alarme **0–3 fuga limpa, 4 fuga tensa (teste), 5–6 fuga suja**; Atletismo = Acrobacia | Fecha o buraco no meio da escala | Resumo do módulo 14 |
| 28 | Magia de Sangue: custo fixo × à escolha | Feitiços prontos têm **custo fixo**; magia improvisada escolhe o pagamento; +1 da Corrupção soma também nos prontos | Tabela concreta vence regra geral (mesmo critério de 10a) | Compêndio/painel |
| 29 | Ajudar +1 × equipe +2 | Em combate, Ajudar dá **+1 por aliado até +2** (mesma exceção da equipe) | Uma regra só para ajudar | Compêndio/Combate |
| 1–2 | §§13–17 e §§40–42 não existem no corebook | App usa o catálogo de vantagens **nomeadas nos livros** (7) + texto livre; nada foi inventado como "oficial" | Não dá para implementar o que não existe | Quando os capítulos existirem, trocar o catálogo |
| 7 | §35 × VI-B (calibragem/truques) | **VI-B manda** (é o suplemento detalhado) | Mais completo e recente | `src/data/rules.ts` |
| 8 | Economia sem conta fechada | "Automático (1×)" = 1 item daquele degrau **por Período**; investir: juntar tesouros cuja soma ≥ próximo nível e gastar todos sobe a base; vender Acesso 3+ = +1 Riqueza Temporária, Acesso 1–2 = troco narrativo | Fecha com os exemplos do §20.1 | Mercado/ficha |
| 9 | Cenários: tabela × "Ligados" | Pacotes seguem o texto **"Ligados"** de cada cenário; Laços só onde o texto liga | Texto específico vence tabela-resumo | `CENARIOS` em `src/data/rules.ts` |
| 53/55 | Base/Domínio: livro × app | **Livro**: teto por ativo (nível+1) e 1 ação de Domínio por Período | Pedido foi alinhar ao livro | Painéis |
| 52/57 | Reserva/Estoque/relógios por ficha × grupo | **Estado da mesa** (`pulso.party.v1`), semeado dos painéis antigos sem apagar fichas | Livro trata como do grupo | `migrateParty()` |
| 75/76 | Penalidades/modificadores automáticos? | **Automáticos e visíveis**: o rolador mostra cada desconto; modificador situacional é campo +/− com empilhamento do §11.3 | Era a maior lacuna mecânica | `penalidades()` + tela de Dados |
| 84/85 | Combate rastreador × ataque ligado | **Ataque ligado** (pool contra Defesa, dano com excedentes) mantendo o rastreador; Caído/Morrendo pedem o teste do turno | Conta central do combate não pode ser de cabeça | Tela de Combate |
| 122 | Especialização: teto/custo | Teto **2**, gratuita, exige nome e perícia ≥ 1 para valer | §15 não existe; mantém o que o app já fazia sem o abuso de perícia 0 | Ficha/criação |
| 124 | "Ataque em grupo" inventado | **Removido** do app | Não está nos livros | Compêndio/Combate |
| 132 | Módulos por personagem × mesa | Módulo pode ser ligado **na mesa** (vale para todos) ou na ficha; painéis de grupo vivem no estado da mesa | Livro trata como escolha de cenário | Mesa/ficha |

## O que continua pendente (e por quê)

- **§§13–17 e §§40–42**: não existem no arquivo do corebook. O app não pode
  ficar fiel a capítulos ausentes; quando existirem, catálogo de
  vantagens/desvantagens, especialização e personagens exemplo devem ser
  revistos contra eles.
- **Sincronização entre aparelhos**: o app continua local (localStorage) com
  export/import e snapshot LAN; conta/servidor é redesenho, fora do escopo.
  A conexão LAN continua 1-para-1 (#129/#141/#149 parcial: payload agora é
  validado e pede confirmação, mas "mesa" com 3+ aparelhos não existe).
- **Statblocks/encontros prontos (#92 parcial)**: os livros citam 10
  statblocks e 5 encontros prontos sem dar os números nos arquivos
  enviados; o app lista os nomes citados e gera pelos arquétipos, sem
  inventar estatística.
- **Nomes sorteados de inimigo (#140)**: mantidos como ferramenta do app
  (sem fonte nos livros), comentados no código.
- **Marcadores "1×" de tela**: ação da Base por Período, tratamento
  1×/ferimento, automático do mercado 1×/Período, Laço 3 1×/sessão e
  tratamento de Estresse 1×/dia são estado da tela e resetam ao trocar de
  aba (o Domínio, esse sim, persiste no estado da mesa). Mover para o
  estado da mesa é o próximo passo natural.
- **Iniciativa de NPC**: os livros não definem; o app usa o pool como
  aproximação declarada no código e na ficha do inimigo.
