# Guia Editorial para Agentes — Galeria -2048

Este documento define como agentes de IA devem pesquisar, escrever, editar e implementar conteúdo na Galeria -2048.

Ele complementa o `AGENTS.md` da raiz. O `AGENTS.md` continua sendo a orientação principal do repositório.

---

# 1. Regra de idioma

As instruções de trabalho, prompts, READMEs técnicos e materiais de apoio podem estar em inglês ou português.

O conteúdo público da Galeria deve ser escrito em **português do Brasil**, salvo solicitação explícita em contrário.

Isso inclui:

- títulos;
- subtítulos;
- legendas;
- textos editoriais;
- botões;
- labels visíveis;
- explicações técnicas;
- metadados destinados ao visitante.

Não traduzir nomes próprios, nomes oficiais de projetos, nomes de bibliotecas, protocolos, comandos, registradores ou termos técnicos quando a tradução prejudicar precisão.

---

# 2. O agente não é o autor da história

A Galeria documenta a trajetória real de akioShaolin.

O agente deve:

- organizar;
- comparar fontes;
- estruturar;
- revisar;
- explicar;
- implementar;
- melhorar clareza;
- apontar inconsistências antes da publicação.

O agente não deve:

- inventar acontecimentos;
- completar lacunas narrativas por plausibilidade;
- criar datas;
- fabricar medições;
- atribuir motivações que não foram relatadas;
- criar causalidade onde só existe coincidência ou hipótese;
- transformar uma possibilidade em fato;
- criar relações entre projetos sem confirmação histórica.

Quando houver material antigo, preservar a história real mesmo que ela seja confusa, improvisada ou tecnicamente imperfeita.

---

# 3. Hierarquia prática das fontes

Antes de escrever, identificar quais fontes realmente existem para a tarefa.

Em geral, considerar:

1. instruções explícitas do autor para a tarefa atual;
2. arquivos e evidências primárias do projeto;
3. código-fonte, logs, esquemas, medições, fotos e vídeos;
4. README e documentação produzida durante ou depois do projeto;
5. páginas já publicadas na Galeria;
6. históricos de conversa e resumos históricos;
7. fontes externas, quando realmente necessárias.

Não substituir uma fonte primária por conhecimento genérico.

Quando duas fontes internas divergem de forma relevante, não escolher silenciosamente a versão mais conveniente.

Perguntar ao autor antes de publicar a divergência, salvo quando uma fonte posterior claramente documenta uma correção factual.

---

# 4. Preflight obrigatório

Antes de editar uma página ou criar uma nova:

- ler a página atual, quando existir;
- ler o item correspondente em `src/data/`;
- verificar componentes reutilizáveis;
- verificar relações existentes em `src/data/relationships.ts`;
- examinar os arquivos fornecidos para a tarefa;
- examinar fotos e vídeos relevantes;
- verificar links internos relacionados;
- verificar se há README ou documentação específica daquele projeto/feature.

Não começar a reescrever uma história depois de olhar apenas uma foto, um snippet ou a descrição do prompt.

Se uma feature possuir documentação própria, lê-la antes de alterar a feature.

Exemplo:

```text
docs/monster-hub/README.md
```

deve ser lido antes de mudanças estruturais no Monster Hub.

---

# 5. Não inventar — mas também não escrever como auditor

Esta regra é central.

## 5.1 Se um fato importante estiver incerto

Perguntar ao autor **antes de publicar**.

Exemplos:

- origem exata de um circuito;
- qual equipamento aparece em uma imagem;
- qual versão foi realmente utilizada;
- relação histórica entre dois projetos;
- causa de uma falha quando há mais de uma hipótese relevante.

## 5.2 Se o detalhe incerto não for necessário

Omitir.

Não criar uma ressalva apenas para mencionar algo que a página não precisava dizer.

## 5.3 Se a incerteza fizer parte da própria história

Escrever de forma natural e histórica.

Preferir:

> Na época, a principal hipótese era falha no pickup.

> A causa definitiva daquele travamento não chegou a ser determinada.

> O teste sugeriu essa possibilidade, então a investigação seguiu por esse caminho.

Evitar linguagem metadiscursiva de IA ou auditoria.

### Não publicar frases como:

> Com base nas evidências disponíveis...

> Minha impressão é...

> Os fatos não são suficientes para afirmar...

> Não foi possível confirmar...

> Segundo os relatos fornecidos...

> De acordo com as imagens enviadas...

> A evidência disponível sugere...

> Com base no README...

> Segundo o usuário...

> Não há informações suficientes para concluir...

Essas frases podem ser úteis durante a análise privada ou no relatório de planejamento, mas normalmente **não pertencem ao texto público da Galeria**.

A Galeria deve contar a história, não explicar o processo interno de verificação do agente.

---

# 6. Distinguir fato, hipótese e retrospectiva sem poluir o texto

A precisão deve aparecer na formulação.

### Fato observado

> O pickup apresentou resistência infinita.

### Hipótese da época

> Isso reforçou a hipótese de que a bobina impulsora estava aberta.

### Resultado

> A substituição do pickup resolveu a falha de partida.

### Reflexão atual

> Hoje eu faria a medição e a validação de outra forma.

Não transformar reflexões atuais em conhecimento que o autor supostamente tinha na época.

Quando houver aprendizado posterior, deixar explícita a distância temporal:

> Na época eu não considerei...

> Hoje eu também verificaria...

Isso é parte importante da identidade da Galeria.

---

# 7. Preservar a voz de akioShaolin

O texto deve parecer escrito por uma pessoa que realmente viveu o projeto.

Características desejadas:

- primeira pessoa quando a história for pessoal;
- técnica quando necessário;
- curiosidade;
- investigação;
- humor natural;
- reconhecimento de erros;
- reflexão posterior;
- linguagem compreensível sem perder precisão.

Evitar:

- voz corporativa;
- marketing;
- “case de sucesso”;
- frases motivacionais genéricas;
- excesso de adjetivos;
- elogios artificiais ao autor;
- linguagem excessivamente formal;
- jargão usado apenas para parecer técnico.

Expressões espontâneas e humor podem permanecer quando ajudam a contar a história.

Não transformar toda frase engraçada do autor em título ou bordão.

## 7.1 Entrevista com o autor

Código, logs e fotos podem mostrar o que foi construído, medido ou testado. Eles não dizem, por si só, o que o autor sabia na época, por que escolheu um caminho, quando conheceu uma técnica ou qual resultado o fez mudar de ideia. Não deduza memória, intenção, sentimento ou cronologia pessoal a partir de nomes de arquivos, comentários, datas ou do resultado final.

Quando as fontes explicarem o que foi feito, mas deixarem de fora uma experiência pessoal que muda a compreensão da história, **entreviste o autor**:

1. Leia primeiro os arquivos e o histórico acessível. Não repita perguntas já respondidas.
2. Faça uma ou duas perguntas abertas por vez, sobre o que faz falta. Não sugira uma resposta nem presuma um acontecimento.
3. Espere a resposta antes de fechar o trecho que depende dela. Ao incorporar o relato, preserve os termos e o ponto de vista do autor e separe o que ele sabia na época do que entendeu depois.

Pergunte, por exemplo: “O que estava acontecendo quando você resolveu começar?” ou “O que aconteceu naquele teste que fez você mudar de ideia?”. Se o autor não lembrar, registre a lacuna internamente. Omita o detalhe dispensável; se ele for indispensável, não dê o trecho por concluído com uma explicação inventada.

Se o autor trouxer um relato organizado em conversa separada com o ChatGPT, trate-o como seu relato: preserve a sequência e a voz, e confronte as afirmações técnicas com fontes primárias quando couber. Só faça novas perguntas se faltar algo essencial. Não substitua essa história por um resumo genérico da implementação.

## 7.2 Sensibilidade editorial: preservar o que torna a experiência humana

Precisão editorial inclui representar a experiência do autor, não só conferir os fatos técnicos. Leia o relato pessoal inteiro antes de decidir o que encurtar. Uma frustração, uma pergunta, uma surpresa ou uma satisfação pode explicar por que um teste importou. Preserve essas passagens, o humor e o vocabulário que realmente aparecem na fonte, sem inventar lembranças ou antecipar o que o autor só descobriu depois. Experimentos longos ou difíceis podem merecer espaço: melhore a ordem e as transições antes de cortar etapas substantivas. Ao omitir algo importante, tenha um motivo concreto.

Leia os registros, as anotações e as fotografias pertinentes, não apenas seus nomes. Em vez de dizer que o autor «encontrou padrões», mostre uma comparação verificável e conte a pergunta que ela respondeu ou abriu. Preserve modelos, valores e endereços quando fizerem diferença; use fotos autênticas com função narrativa e recortes quando puderem proteger dados de terceiros. Omitir por privacidade é legítimo; omitir todas as evidências por conveniência empobrece o relato.

Posicione uma ressalva onde ela muda a interpretação ou é necessária para a segurança. Distinguir o que se viu, o que se pensou na época e o que se entendeu depois costuma funcionar melhor do que defender cada frase. O comprimento deve seguir a experiência e a evidência, sem resumo automático, repetição ou enchimento.

## 7.3 Relato pessoal do autor (`MYPOV.md`)

`MYPOV.md` é o nome reservado, na pasta de materiais de um projeto, para o relato em primeira mão do autor: lembranças, experiências, motivações, perguntas, erros, descobertas e reflexões. É uma convenção explícita, não uma regra para renomear arquivos antigos nem para presumir que todo Markdown seja um depoimento. Um relato histórico em outro arquivo continua válido quando o autor o identifica como tal.

Quando houver um `MYPOV.md`, leia-o por inteiro **antes de redigir ou revisar** a página da Galeria. Ele é a fonte narrativa principal: diz o que a experiência significou e como o autor raciocinou. Use código, logs, fotografias e documentos técnicos para verificar os detalhes, distinguindo o que o autor entendia na época do que foi esclarecido depois.

Preserve a voz, a personalidade, a curiosidade, o humor e as etapas que levaram aos experimentos e às descobertas importantes. Organize o texto e melhore a leitura sem apagar detalhes pessoais que dão sentido à história ou reduzi-la automaticamente a um relatório impessoal. Não invente sentimentos, lembranças, motivações ou acontecimentos. Se faltar um detalhe pessoal que mude o relato, consulte o autor em vez de preencher a lacuna.

O arquivo de origem pode ser privado: o nome não concede autorização para reproduzi-lo ou divulgar dados de terceiros. Preserve o original. Se houver uma versão para publicação, revise a privacidade separadamente e ligue-a pelo README técnico quando fizer sentido, como o `MYPOV.md` do SERIAL SAVER.

---

# 8. O processo importa tanto quanto o resultado

Não comprimir automaticamente:

```text
problema -> solução final
```

quando a trajetória relevante foi:

```text
problema
-> hipótese
-> tentativa
-> falha
-> nova hipótese
-> ferramenta improvisada
-> medição
-> correção
-> resultado
```

Preservar:

- versões intermediárias;
- caminhos abandonados relevantes;
- erros úteis;
- descobertas;
- improvisações;
- mudanças de estratégia.

Não reescrever o passado como se a solução final fosse óbvia desde o início.

## 8.1 Dar contexto antes de apresentar a solução

Conte a história na ordem em que as decisões fizeram sentido para o autor: **situação → problema → o que ele sabia ou supunha → ideia → recursos à mão → tentativa → observação → aprendizado ou mudança de rumo**. É um roteiro flexível: combine ou omita etapas conforme o caso, respeite as que ocorreram em paralelo e nunca invente as que faltam.

Antes de citar um microcontrolador, uma versão de firmware, um registrador, uma ferramenta de diagnóstico ou uma medição, mostre por que aquilo entrou na história. Uma frase de transição costuma bastar: ligue a pergunta que ficou do teste anterior ao motivo da tentativa seguinte. Introduza um conceito principal por vez e explique termos novos quando eles começarem a importar. Ao revisar um trecho brusco, tente primeiro mudar a ordem e a redação, sem repetir o contexto, aumentar muito o texto ou diluir o detalhe técnico.

**Exemplo apressado:**

> Para resolver o problema de comunicação, usei dois ESP8266 e implementei um túnel RTU sobre TCP.

**Exemplo com a sequência relatada pelo autor:**

> Eu precisava interligar um medidor e um controlador que nem sempre ficavam próximos. Como já havia uma infraestrutura de rede disponível, comecei a pensar em substituir o trecho longo de RS485 por uma comunicação sem fio. Foi pesquisando essa possibilidade que conheci o conceito de túnel serial. Depois, percebi que tinha dois SolarView uBox que poderiam servir para os primeiros testes.

O segundo trecho dá ao leitor o motivo, a ideia inicial e a descoberta antes de apresentar o equipamento. O exemplo pertence à história do túnel; não é uma fórmula a repetir em outros projetos.

---

# 9. Cronologia

Quando houver datas ou arquivos datados:

- respeitar a ordem real;
- não reorganizar eventos apenas para a narrativa ficar mais “limpa”;
- permitir processos paralelos quando foi assim que aconteceram;
- evitar fórmulas simplificadoras como “primeiro X, depois Y” quando X e Y aconteceram simultaneamente.

Se a cronologia for essencial e estiver ambígua, perguntar ao autor antes da publicação.

Se o autor imaginou uma solução física antes de aprender o nome da arquitetura, conte nessa ordem. Não antecipe ao primeiro teste uma correção que só entrou depois, nem trate uma falha como prevista sem confirmação. Preserve a hipótese da época e os caminhos abandonados que ajudam a entender como o projeto mudou.

---

# 10. Profundidade técnica

Explicar o suficiente para o visitante entender por que uma decisão ou observação importa.

Não transformar toda página em:

- tutorial completo;
- documentação de API;
- datasheet reescrito;
- curso de eletrônica;
- listagem exaustiva de código.

Quando o repositório já contém a implementação detalhada:

- a Galeria conta a história e explica os pontos técnicos relevantes;
- o GitHub pode guardar a referência completa.

Código longo deve ser reduzido a trechos realmente editoriais.

---

# 11. Correções técnicas de material histórico

É permitido corrigir explicações antigas tecnicamente erradas.

Porém:

- não esconder que o entendimento antigo existiu quando isso fizer parte do aprendizado;
- não atribuir ao autor conhecimento que ele adquiriu depois;
- não ridicularizar a solução antiga.

Uma boa abordagem é:

> Na época tratei X dessa forma. Hoje eu faria Y, porque...

A evolução do conhecimento é conteúdo da Galeria.

---

# 12. Fotos e vídeos são evidências e narrativa

Antes de adicionar mídia:

- comparar com o que já está publicado;
- identificar o papel editorial de cada arquivo;
- evitar imagens repetitivas;
- preferir fotografia histórica real a imagem genérica quando ambas cumprem a mesma função;
- preservar imagens técnicas que expliquem algo que a fotografia não explica.

Classificações úteis durante a revisão:

```text
REPLACE
ADD
SUPPORTING
SKIP
REDACT/EDIT FIRST
```

Não publicar todo arquivo simplesmente porque ele existe.

---

# 13. Privacidade

Antes de publicar imagem, vídeo, log ou screenshot, revisar:

- senhas;
- SSIDs;
- IPs;
- MAC addresses;
- tokens;
- documentos;
- placas de veículos;
- endereços;
- números de série;
- nomes;
- dados de clientes;
- telas ao fundo;
- etiquetas e QR codes.

Uma informação visível no arquivo-fonte **não é automaticamente autorizada para publicação**.

Usar apenas o que foi explicitamente permitido ou que já é claramente público e apropriado.

Quando o autor tiver censurado uma parte da imagem, não tentar recuperar, inferir ou reproduzir o conteúdo censurado.

---

# 14. Pessoas e terceiros

Nomes de terceiros só devem ser usados quando:

- já forem públicos no contexto;
- ou o autor tiver autorizado seu uso para aquela publicação.

Não inferir informações pessoais sobre terceiros.

Ao falar de criadores, fontes ou inspirações, focar na relação deles com a trajetória da Galeria, não em biografias especulativas.

---

# 15. Git e publicação — regra inegociável

Sem autorização explícita no prompt atual:

- **NÃO fazer commit**;
- **NÃO fazer push**;
- **NÃO abrir pull request**;
- **NÃO criar tag ou release**;
- **NÃO fazer deploy**;
- **NÃO alterar repositório remoto**;
- **NÃO publicar automaticamente**.

É permitido editar a working tree local quando isso fizer parte da tarefa solicitada.

Ao terminar, relatar os arquivos modificados e testes realizados.

A autorização para editar arquivos localmente **não** implica autorização para commit, push ou deploy.

Uma autorização dada em uma tarefa anterior não deve ser presumida para uma tarefa nova.

## Numeração dos commits da Galeria

O título de todo novo commit da Galeria -2048 deve seguir o formato `N - Descrição em português`, inclusive em commits de merge. A sequência é única para o repositório, independentemente da branch, do número do projeto ou da versão do software.

Antes de sugerir a mensagem e novamente antes de criar um commit autorizado, consulte `git log --all --format="%s"`. Identifique o maior número já usado no início de um título nesse formato e some um. Ignore mensagens antigas sem numeração: elas não reiniciam nem avançam a sequência. Por exemplo, depois de `55 - Descrição anterior`, use `56 - Descrição da alteração`.

Não pule nem reutilize números. Se o histórico mudar durante o trabalho, confira a sequência novamente. Não reescreva commits antigos para adequá-los à regra.

---

# 16. Aprovação antes de escrever

Nem toda tarefa exige uma rodada extra de aprovação.

Seguir estas regras:

- se o prompt pedir explicitamente planejamento/proposta antes da edição, parar e aguardar aprovação;
- se o prompt trouxer um `approval gate`, respeitá-lo;
- se houver ambiguidade histórica importante, perguntar antes de publicar;
- se a tarefa for claramente “implemente isto agora”, implementar sem inventar uma nova etapa burocrática.

Não pedir confirmação apenas por hábito.

---

# 17. Preservar trabalho existente

Não alterar arquivos não relacionados só para:

- reformatar;
- “limpar”;
- modernizar;
- reorganizar;
- aplicar preferências pessoais do agente.

Não reverter alterações recentes do autor.

Antes de grandes refactors, verificar se eles são realmente necessários para a tarefa.

---

# 18. Dependências

Não instalar bibliotecas por conveniência quando HTML, CSS, Astro ou JavaScript simples resolvem.

Dependência nova deve ter justificativa clara.

Quando uma dependência for realmente adequada — por exemplo Cytoscape.js para o Monster Hub — usar o gerenciador de pacotes normalmente e atualizar o lockfile corretamente.

Não editar `package-lock.json` manualmente.

---

# 19. Build e verificação

Depois de mudanças implementadas, quando aplicável:

```bash
npm run build
```

Também revisar:

- rota alterada;
- desktop;
- mobile;
- links internos;
- mídia;
- console do navegador quando houver JavaScript;
- acessibilidade básica;
- ausência de placeholders quebrados.

Não declarar que algo foi testado se o teste não foi executado.

Se uma validação não puder ser executada, relatar isso no resumo técnico — não inserir essa limitação na narrativa pública.

---

# 20. Metadados e banco central

Antes de duplicar informação dentro de páginas, verificar as fontes centrais em:

```text
src/data/projects.ts
src/data/articles.ts
src/data/workshop.ts
src/data/archive.ts
src/data/areas.ts
src/data/relationships.ts
```

Título, código, categorias, status, imagens e relações devem preferencialmente ter uma única fonte de verdade.

Não criar bancos paralelos para resolver uma tarefa local sem justificar a arquitetura.

---

# 21. Relações entre projetos

Não inventar parentesco, influência ou paralelismo.

Compartilhar:

- ESP32;
- RS485;
- Python;
- uma época;
- uma área técnica;

não cria automaticamente uma relação histórica.

O Monster Hub deve representar a trajetória real do autor.

Quando trabalhar nele, ler também:

```text
docs/monster-hub/README.md
```

se o arquivo existir.

---

# 22. Links externos e pesquisa

Quando uma tarefa depender de um site, repositório, datasheet, canal ou documentação externa:

- abrir a fonte real;
- não inventar conteúdo porque a URL parece indicar algo;
- preferir documentação oficial e fonte primária;
- não tornar estatísticas voláteis parte essencial da narrativa sem necessidade.

Se a página externa não estiver acessível e o detalhe for indispensável, pedir material ao autor.

---

# 23. Antes de finalizar qualquer tarefa

Perguntar internamente:

1. Li os arquivos realmente relevantes?
2. Inventei algum fato?
3. Transformei uma hipótese em certeza?
4. Acrescentei ressalvas de IA que poderiam simplesmente ser omitidas?
5. Preservei a voz da Galeria?
6. Preservei a cronologia?
7. Revelei algum dado que não precisava ser público?
8. Dupliquei informação que deveria vir de `src/data/`?
9. Alterei algo fora do escopo?
10. Fiz commit, push ou deploy sem autorização?
11. Testei o que digo ter testado?
12. O texto público conta a história ou parece um relatório de auditoria?

Se a resposta a 2, 3, 7, 8, 9 ou 10 for “sim”, corrigir antes de encerrar.

## 23.1 Revisão narrativa de textos históricos

- A abertura explica por que o projeto existiu, mesmo para quem não leu o projeto anterior?
- Cada ferramenta, medição ou conceito aparece quando o leitor já entende por que ele importa?
- Os parágrafos se encadeiam? Dá para resolver um salto com uma transição curta?
- A ordem das descobertas, os erros e as mudanças de rumo foram preservados?
- As motivações e lembranças vêm do relato do autor ou o agente completou alguma lacuna por conta própria?
- O texto soa como a história do autor, em vez de um relatório técnico ou um resumo genérico?

# 24 Classificação

## 24.1 Matemática Aplicada

A categoria **MATEMÁTICA APLICADA** deve identificar conteúdos nos quais a matemática desempenha um papel relevante na investigação, modelagem ou solução de um problema concreto.

A presença de cálculos, fórmulas, conversões de unidades, operações aritméticas ou bibliotecas matemáticas não é, isoladamente, suficiente para justificar a classificação.

Para receber a categoria, o conteúdo deve:

- Apresentar um problema cuja compreensão ou solução dependa significativamente de um conceito, modelo ou método matemático.
- Explicar como o problema real foi representado matematicamente.
- Desenvolver as equações, algoritmos ou raciocínios relevantes, esclarecendo suas variáveis, hipóteses e limitações.
- Relacionar a fundamentação matemática à implementação ou aos resultados do projeto.

A dificuldade formal da matemática não é um requisito. Conceitos elementares podem justificar a classificação quando constituem parte central da investigação.

Sempre que contribuir para a compreensão, utilizar exemplos numéricos, demonstrações, gráficos interativos e representações geométricas.

Não acrescentar fundamentação matemática artificialmente apenas para justificar a categoria. A exploração deve decorrer naturalmente da história e do propósito do projeto.

Distinguir o raciocínio utilizado durante o desenvolvimento original das explicações e análises acrescentadas posteriormente.

A classificação não representa um nível de qualidade, importância ou dificuldade do projeto. Representa uma característica do seu conteúdo técnico e editorial.

A inclusão da categoria deve ser acompanhada de fundamentação matemática adequada na página correspondente.

## 25. Notas de glossário

O [Studio -4096](studio-4096/README.md) é uma ferramenta de edição, não uma fonte narrativa. Validação de sintaxe não confirma fatos, datas nem direitos sobre mídia. Ao adicionar um componente compartilhado, avalie um adaptador no registro de blocos quando apropriado e autorizado pelo escopo. Demonstrações específicas não precisam de adaptador genérico. Rascunho, prévia e aplicação de um diff não são publicação.

Quando uma sigla ou um conceito pedir uma explicação curta, marque de preferência a primeira ocorrência relevante com `GlossaryTerm`. Consulte o [cadastro e as convenções](glossary/README.md) antes de definir um termo; não repita definições nem crie tooltips isolados. Preserve o nome original em inglês quando aplicável e confira a definição na fonte técnica. Novas entradas e marcações seguem a direção editorial do autor, sem substituição automática. O parágrafo deve fazer sentido fechado: raciocínios essenciais, derivações e avisos de segurança ficam no texto.

## 26. Cor editorial dos rótulos de seção

Historicamente, a cor do rótulo era uma escolha no CSS da página, não uma regra de ordenação de tags. Em **A caixa ligada em 220 V**, `.section-label` usava ÁUDIO (`#ff20c7`); no **Horwin QBD1 CAN**, DIAGNÓSTICO (`#38e6b0`); no **Serial Saver**, o seletor `.signal` usava PROGRAMAÇÃO (`#00d9ff`). Não reorganize as tags para reproduzir essas cores.

Nas páginas novas do Studio e nessas três páginas migradas, use `sectionAccent` de `src/data/section-accent.mjs` e a variável local `--section-accent`. Uma escolha explícita por rota prevalece sobre a primeira área reconhecida do cadastro. Na ausência de ambas, o padrão é PROGRAMAÇÃO. O resolvedor usa as áreas de `src/data/areas.ts` e os tokens globais; não define a cor do menu, de todas as tags ou de todos os links. Páginas legadas conservam seu CSS até uma migração editorial deliberada. Veja [o guia da bancada](studio-4096/README.md).
